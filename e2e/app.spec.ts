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
  await page.getByRole('button', { name: /0–1 год/ }).click();
  await page.getByRole('combobox', { name: 'Ситуация' }).selectOption('bored');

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
  expect(cookies).toEqual([]);
  expect(externalRequests).toEqual([]);
  expect(nonGetRequests).toEqual([]);

  await page.reload();
  await expect(page.getByRole('button', { name: /3–6 лет/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('combobox', { name: 'Ситуация' })).toHaveValue('calm');
});
