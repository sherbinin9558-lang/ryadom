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

test('keyboard: primary controls can be reached and show a visible focus indicator', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  const favorites = page.getByRole('button', { name: /Избранное/ });
  await page.keyboard.press('Tab');
  await expect(favorites).toBeFocused();
  await expect.poll(() => favorites.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe('3px');

  const firstAgeOption = page.getByRole('button', { name: /0–1 год/ });
  await page.keyboard.press('Tab');
  await expect(firstAgeOption).toBeFocused();
  await page.keyboard.press('Space');
  await expect(firstAgeOption).toHaveAttribute('aria-pressed', 'true');

  await expect(page.getByRole('group', { name: 'Возраст ребёнка' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Ситуация' })).toBeVisible();
  await expect(page.getByRole('combobox', { name: 'Где вы сейчас?' })).toBeVisible();
});

test('keyboard: select filter keeps a visible high-contrast focus outline', async ({ page }) => {
  await page.goto('/');
  const situation = page.getByRole('combobox', { name: 'Ситуация' });

  for (let index = 0; index < 12; index += 1) {
    await page.keyboard.press('Tab');
    if (await situation.evaluate((element) => element === document.activeElement)) break;
  }

  await expect(situation).toBeFocused();
  await expect.poll(() => situation.evaluate((element) => getComputedStyle(element).outlineWidth)).toBe('3px');
  await expect.poll(() => situation.evaluate((element) => getComputedStyle(element).outlineColor)).toBe('rgb(118, 98, 135)');
});

test('reflow: 640 CSS pixels (200% desktop-zoom equivalent) and 320px have no horizontal overflow', async ({ page }) => {
  for (const width of [640, 320]) {
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');

    await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Подбор занятий' })).toBeVisible();
    await expect(page.getByRole('group', { name: 'Возраст ребёнка' })).toBeVisible();
    await expect(page.getByRole('combobox', { name: 'Ситуация' })).toBeVisible();

    const dimensions = await page.evaluate(() => ({
      viewport: document.documentElement.clientWidth,
      document: document.documentElement.scrollWidth,
    }));
    expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
  }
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
