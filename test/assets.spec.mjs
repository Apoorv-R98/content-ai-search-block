import { test, expect } from '@playwright/test';

test('two callers await the same pending stylesheet and loaded resources are reused', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  let release;
  let calls = 0;
  await page.route('**/test/fixtures/shared.css', async (route) => {
    calls += 1;
    await new Promise((resolve) => { release = resolve; });
    await route.fulfill({ contentType: 'text/css', body: '.asset-ready { color: red; }' });
  });
  await page.evaluate(async () => {
    const path = '/blocks/content-ai-search/core/assets.js';
    const { loadStylesheet } = await import(path);
    window.assetCompletions = 0;
    window.pendingAssets = Promise.all([loadStylesheet('/test/fixtures/shared.css'), loadStylesheet('/test/fixtures/shared.css')]).then(() => { window.assetCompletions += 1; });
  });
  await expect.poll(() => calls).toBe(1);
  expect(await page.evaluate(() => window.assetCompletions)).toBe(0);
  release();
  await page.evaluate(() => window.pendingAssets);
  await page.evaluate(async () => {
    const path = '/blocks/content-ai-search/core/assets.js';
    const { loadStylesheet } = await import(path);
    await loadStylesheet('/test/fixtures/shared.css');
  });
  expect(calls).toBe(1);
});

test('failed CSS is not cached as success', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  let calls = 0;
  await page.route('**/test/fixtures/fail.css', (route) => {
    calls += 1;
    return route.fulfill({ status: calls === 1 ? 404 : 200, contentType: 'text/css', body: '' });
  });
  const value = await page.evaluate(async () => {
    const path = '/blocks/content-ai-search/core/assets.js';
    const { loadStylesheet } = await import(path);
    let rejected = false;
    try { await loadStylesheet('/test/fixtures/fail.css'); } catch { rejected = true; }
    await loadStylesheet('/test/fixtures/fail.css');
    return rejected;
  });
  expect(value).toBe(true);
  expect(calls).toBe(2);
});

test('existing pending link is awaited and a hanging load times out', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.clock.install();
  await page.route('**/test/fixtures/hang.css', () => {});
  await page.evaluate(async () => {
    const link = document.createElement('link');
    link.rel = 'stylesheet'; link.href = '/test/fixtures/hang.css'; document.head.append(link);
    const path = '/blocks/content-ai-search/core/assets.js';
    const { loadStylesheet } = await import(path);
    window.assetState = 'pending';
    window.assetWait = loadStylesheet(link.href).then(() => { window.assetState = 'success'; }, () => { window.assetState = 'failed'; });
  });
  expect(await page.evaluate(() => window.assetState)).toBe('pending');
  await page.clock.runFor(10001);
  await page.evaluate(() => window.assetWait);
  expect(await page.evaluate(() => window.assetState)).toBe('failed');
});
