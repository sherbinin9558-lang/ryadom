import { expect, test } from '@playwright/test';

test('desktop: filters are usable and expose their selected state', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Подбор занятий' })).toBeVisible();

  const age = page.getByRole('button', { name: /1–3 года/ });
  await age.click();
  await expect(age).toHaveAttribute('aria-pressed', 'true');

  const time = page.getByRole('button', { name: '5 минут' });
  await time.click();
  await expect(time).toHaveAttribute('aria-pressed', 'true');

  const unlimitedTime = page.getByRole('button', { name: 'Без ограничения' });
  await unlimitedTime.click();
  await expect(unlimitedTime).toHaveAttribute('aria-pressed', 'true');
  await expect(time).toHaveAttribute('aria-pressed', 'false');

  const paper = page.getByRole('checkbox', { name: 'Бумага' });
  await paper.check();
  await expect(paper).toBeChecked();

  await page.getByRole('combobox', { name: 'Ситуация' }).selectOption('bored');
  await expect(page.getByRole('combobox', { name: 'Ситуация' })).toHaveValue('bored');

  const favorites = page.getByRole('button', { name: /Избранное/ });
  await favorites.click();
  await expect(favorites).toHaveAttribute('aria-pressed', 'true');
});

test('mobile 320px: page has no horizontal overflow and controls remain visible', async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 844 });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
  await expect(page.getByRole('group', { name: 'Возраст ребёнка' })).toBeVisible();
  await expect(page.getByRole('button', { name: /0–1 год/ })).toBeVisible();
  await expect(page.getByRole('button', { name: '40 минут' })).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('mobile 375px: filters fit and can be changed by touch-style click', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');

  const age = page.getByRole('button', { name: /3–6 лет/ });
  await age.click();
  await expect(age).toHaveAttribute('aria-pressed', 'true');

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});


test('PWA: app shell opens after the browser goes offline', async ({ page, context }) => {
  await page.goto('/');
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready;
  });

  await page.reload();
  await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => Boolean(navigator.serviceWorker.controller))).toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Подбор занятий' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});


test('accessibility: small interface text meets 4.5:1 contrast against white', async ({ page }) => {
  await page.goto('/');
  const contrastResults = await page.evaluate(() => {
    const selectors = [
      '.eyebrow',
      '.subtitle',
      '.material-filter > p',
      '.choice-card small',
      '.welcome-strip p',
      '.empty-kicker',
      'footer',
    ];
    const luminance = (r: number, g: number, b: number) => {
      const channels = [r, g, b].map((value) => {
        const channel = value / 255;
        return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
      });
      return 0.2126 * channels[0] + 0.7152 * channels[1] + 0.0722 * channels[2];
    };
    return selectors.map((selector) => {
      const element = document.querySelector(selector);
      if (!element) return { selector, ratio: 0 };
      const values = [...getComputedStyle(element).color.matchAll(/[0-9.]+/g)].slice(0, 3).map((match) => Number(match[0]));
      if (values.length !== 3) return { selector, ratio: 0 };
      const foreground = luminance(values[0], values[1], values[2]);
      const background = luminance(255, 255, 255);
      return { selector, ratio: (background + 0.05) / (foreground + 0.05) };
    });
  });
  for (const result of contrastResults) {
    expect(result.ratio, result.selector).toBeGreaterThanOrEqual(4.5);
  }
});
