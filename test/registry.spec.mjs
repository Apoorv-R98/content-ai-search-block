import { test, expect } from '@playwright/test';

test('registry selection falls back without turning authored IDs into paths', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.route('**/test/fixtures/*-metadata.json', (route) => {
    const name = new URL(route.request().url()).pathname.split('/').pop().replace('-metadata.json', '');
    const [kind, id] = name.split('_');
    return route.fulfill({
      json: {
        id, displayName: id, description: 'Synthetic design', maintainer: 'test', contractVersion: 1, preview: 'preview.png', ...(kind === 'layout' ? { defaultTheme: 'default' } : { supportedLayouts: id === 'exclusive' ? ['other'] : '*' }),
      },
    });
  });
  const value = await page.evaluate(async () => {
    const path = '/blocks/content-ai-search/core/registry.js';
    const { resolveDesign, validateMetadata } = await import(path);
    const entry = (kind, id) => ({
      id, metadataUrl: `/test/fixtures/${kind}_${id}-metadata.json`, cssUrl: `/test/fixtures/${id}.css`, load: async () => ({}),
    });
    const config = {
      layoutId: '../../secret', themeId: 'exclusive', layoutRegistry: [entry('layout', 'default')], themeRegistry: [entry('theme', 'default'), entry('theme', 'exclusive')],
    };
    const selected = await resolveDesign(config);
    let duplicate = false;
    let version = false;
    try { await resolveDesign({ ...config, layoutRegistry: [entry('layout', 'default'), entry('layout', 'default')] }); } catch { duplicate = true; }
    try { validateMetadata({ contractVersion: 99 }, 'default', 'layout'); } catch { version = true; }
    return {
      layoutId: selected.layoutId, themeId: selected.themeId, duplicate, version,
    };
  });
  expect(value).toEqual({
    layoutId: 'default', themeId: 'default', duplicate: true, version: true,
  });
});
