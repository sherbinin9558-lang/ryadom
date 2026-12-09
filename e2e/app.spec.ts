import { expect, test } from '@playwright/test';

test('desktop: filters are usable and expose their selected state', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 900 });
  await page.goto('/');

  await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
  await expect(page.getByRole('region', { name: 'Подбор занятий' })).toBeVisible();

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
  await expect(page.getByRole('button', { name: '40 минут' })).toBeVisible();

  const dimensions = await page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }));
  expect(dimensions.document).toBeLessThanOrEqual(dimensions.viewport);
});

test('mobile 375px: filters fit without horizontal overflow', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');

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

  const cachedShell = await page.evaluate(async () => {
    const cache = await caches.open('ryadom-shell-v2');
    const response = await cache.match('/index.html');
    const requests = await cache.keys();
    return {
      status: response?.status ?? null,
      contentType: response?.headers.get('content-type') ?? '',
      allSameOrigin: requests.every((request) => new URL(request.url).origin === location.origin),
    };
  });
  expect(cachedShell.status).toBe(200);
  expect(cachedShell.contentType).toContain('text/html');
  expect(cachedShell.allSameOrigin).toBe(true);

  await context.setOffline(true);
  try {
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Рядом.' })).toBeVisible();
    await expect(page.getByRole('region', { name: 'Подбор занятий' })).toBeVisible();
  } finally {
    await context.setOffline(false);
  }
});


test('privacy: child data is not collected, persisted, or sent to third-party origins', async ({ page, context }) => {
  const requestedUrls: string[] = [];
  const requestMethods: string[] = [];
  page.on('request', (request) => {
    requestedUrls.push(request.url());
    requestMethods.push(request.method());
  });

  await page.goto('/');
  await page.getByRole('combobox', { name: 'Ситуация' }).selectOption('bored');
  await page.getByRole('combobox', { name: 'Возраст ребёнка' }).selectOption('1-3');

  const storage = await page.evaluate(async () => ({
    localStorageKeys: Object.keys(localStorage),
    favoriteIds: localStorage.getItem('ryadom:favorites:v1'),
    sessionStorageKeys: Object.keys(sessionStorage),
    indexedDb: await indexedDB.databases(),
    personalInputCount: document.querySelectorAll(
      'input[type="text"], input[type="email"], input[type="tel"], input[type="date"], input[type="file"], textarea',
    ).length,
    visibleNameOrBirthDateLabels: [...document.querySelectorAll('label, legend, input, select')]
      .map((element) => element.textContent ?? element.getAttribute('aria-label') ?? '')
      .filter((text) => /имя ребёнка|дата рождения|телефон/i.test(text)).length,
    ageFilterCount: document.querySelectorAll('select[name="ageRange"]').length,
    ageSelection: (document.querySelector('select[name="ageRange"]') as HTMLSelectElement | null)?.value ?? null,
  }));

  const origin = new URL(page.url()).origin;
  const externalRequests = requestedUrls.filter((url) => new URL(url).origin !== origin);
  const nonGetRequests = requestMethods.filter((method) => method !== 'GET');
  const cookies = await context.cookies();

  expect(storage.localStorageKeys.every((key) => key === 'ryadom:favorites:v1')).toBe(true);
  if (storage.favoriteIds !== null) {
    const ids: unknown = JSON.parse(storage.favoriteIds);
    expect(Array.isArray(ids)).toBe(true);
    expect(ids.every((id) => typeof id === 'string')).toBe(true);
  }
  expect(storage.sessionStorageKeys).toEqual([]);
  expect(storage.indexedDb).toEqual([]);
  expect(storage.personalInputCount).toBe(0);
  expect(storage.visibleNameOrBirthDateLabels).toBe(0);
  expect(storage.ageFilterCount).toBe(1);
  expect(storage.ageSelection).toBe('1-3');
  expect(cookies).toEqual([]);
  expect(externalRequests).toEqual([]);
  expect(nonGetRequests).toEqual([]);

  await page.reload();
  await expect(page.getByRole('combobox', { name: 'Ситуация' })).toHaveValue('calm');
  await expect(page.getByRole('combobox', { name: 'Возраст ребёнка' })).toHaveValue('any');
});



test('age filter: selected band shows only approved cards; no selection remains strict', async ({ page }) => {
  await page.goto('/');
  const age = page.getByRole('combobox', { name: 'Возраст ребёнка' });
  const book = page.getByRole('heading', { name: 'Рассматривание прочной детской книги' });

  await expect(age).toHaveValue('any');
  await expect(book).toHaveCount(0);

  await age.selectOption('1-3');
  await expect(book).toBeVisible();

  await age.selectOption('0-1');
  await expect(book).toHaveCount(0);
  await expect(page.getByText('Пока нет занятий, проверенных для возрастной группы 0–1 год.')).toBeVisible();

  await age.selectOption('3-6');
  await expect(book).toBeVisible();

  await age.selectOption('any');
  await expect(book).toHaveCount(0);
  await expect(page.getByText('Пока нет занятий, проверенных для всех возрастных групп 0–6 лет.')).toBeVisible();
});

test('favorites: a card remains available for the selected age band', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Возраст ребёнка' }).selectOption('1-3');
  await expect(page.getByRole('heading', { name: 'Рассматривание прочной детской книги' })).toBeVisible();
  await page.getByRole('button', { name: 'В избранное' }).click();
  await page.getByRole('button', { name: /Избранное/ }).click();
  await expect(page.getByRole('heading', { name: 'Рассматривание прочной детской книги' })).toBeVisible();
});

test('accessibility: small text color tokens meet 4.5:1 contrast against white', async ({ page }) => {
  await page.goto('/');
  // The unknown-age default is intentionally strict; select a context with no matching activity to expose the empty-state label.
  await page.locator('.filter-grid select').first().selectOption('move');
  const contrastResults = await page.evaluate(() => {
    const selectors = ['.eyebrow', '.subtitle', '.material-filter > p', '.welcome-strip p', '.empty-kicker', 'footer'];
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
      return { selector, ratio: 1.05 / (foreground + 0.05) };
    });
  });
  for (const result of contrastResults) {
    expect(result.ratio, result.selector).toBeGreaterThanOrEqual(4.5);
  }
});

test('empty results: explains the age-verification gate and never exposes an unverified card', async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: 'Готовим для вас хорошие идеи' })).toBeVisible();
  await expect(page.getByText('Пока нет занятий, проверенных для всех возрастных групп 0–6 лет.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Рассматривание прочной детской книги' })).toHaveCount(0);

  await page.getByRole('combobox', { name: 'Где вы сейчас?' }).selectOption('outdoor');
  await expect(page.getByRole('heading', { name: 'Готовим для вас хорошие идеи' })).toBeVisible();
  await expect(page.getByText('Пока нет занятий, проверенных для всех возрастных групп 0–6 лет.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Рассматривание прочной детской книги' })).toHaveCount(0);
});

test('favorites: empty state does not expose activities excluded by the age-verification gate', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');

  await page.getByRole('button', { name: /Избранное/ }).click();
  await expect(page.getByRole('heading', { name: 'Пока нечего добавить в избранное' })).toBeVisible();
  await expect(page.getByText('Пока нет проверенных и опубликованных занятий. Когда карточки появятся, вы сможете сохранять понравившиеся здесь.')).toBeVisible();
  await expect(page.getByRole('heading', { name: 'Рассматривание прочной детской книги' })).toHaveCount(0);
  await expect(page.locator('.favorite-number')).toHaveText('0');
});

test('mom-busy: safety warning remains visible and explicitly requires adult presence', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('combobox', { name: 'Ситуация' }).selectOption('mom-busy');
  await expect(page.getByText('Взрослый всегда рядом')).toBeVisible();
  await expect(page.getByText('Не оставляйте ребёнка одного. Даже если карточка не требует постоянного внимания, взрослый должен быть рядом и иметь возможность сразу вмешаться.')).toBeVisible();
});

test('mobile safe area: shell owns the insets once and viewport opts into safe-area support', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/');
  const viewport = await page.locator('meta[name="viewport"]').getAttribute('content');
  expect(viewport).toContain('viewport-fit=cover');

  const safeAreaRules = await page.evaluate(() => {
    const rules = [...document.styleSheets].flatMap((sheet) => {
      try { return [...sheet.cssRules]; } catch { return []; }
    });
    const bodyRule = rules.find((rule) => rule instanceof CSSStyleRule && rule.selectorText === 'body') as CSSStyleRule | undefined;
    const shellRule = rules.find((rule) => rule instanceof CSSStyleRule && rule.selectorText === '.app-shell') as CSSStyleRule | undefined;
    return {
      bodyLeft: bodyRule?.style.getPropertyValue('padding-left') ?? '',
      bodyRight: bodyRule?.style.getPropertyValue('padding-right') ?? '',
      shellLeft: shellRule?.style.getPropertyValue('padding-left') ?? '',
      shellRight: shellRule?.style.getPropertyValue('padding-right') ?? '',
      shellTop: shellRule?.style.getPropertyValue('padding-top') ?? '',
      shellBottom: shellRule?.style.getPropertyValue('padding-bottom') ?? '',
    };
  });
  expect(safeAreaRules.bodyLeft).toBe('');
  expect(safeAreaRules.bodyRight).toBe('');
  expect(safeAreaRules.shellLeft).toContain('env(safe-area-inset-left');
  expect(safeAreaRules.shellRight).toContain('env(safe-area-inset-right');
  expect(safeAreaRules.shellTop).toContain('env(safe-area-inset-top');
  expect(safeAreaRules.shellBottom).toContain('env(safe-area-inset-bottom');

  const padding = await page.locator('.app-shell').evaluate((element) => {
    const style = getComputedStyle(element);
    return { top: Number.parseFloat(style.paddingTop), bottom: Number.parseFloat(style.paddingBottom) };
  });
  expect(padding.top).toBeGreaterThanOrEqual(25);
  expect(padding.bottom).toBeGreaterThanOrEqual(26);
});
