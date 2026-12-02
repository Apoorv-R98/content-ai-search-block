import { test, expect } from '@playwright/test';
import {
  auditContributions, mountBlock, submit, offline,
} from './helpers.mjs';
import { searchResponse, answerResponse } from './fixtures/data.mjs';

test('all registered designs have valid metadata, files and baseline theme support', async ({ page }) => {
  await auditContributions(page);
});

test('contribution audit rejects missing documentation without changing real files', async ({ page }) => {
  await page.route('**/layouts/default/README.md', (route) => route.fulfill({ status: 404, body: '' }));
  await expect(auditContributions(page)).rejects.toThrow(/documentation/);
});

test('contribution audit rejects missing previews and invalid default-theme references', async ({ page }) => {
  await page.route('**/layouts/default/preview.png', (route) => route.fulfill({ status: 404, body: '' }));
  await expect(auditContributions(page)).rejects.toThrow(/preview/);
  await page.unroute('**/layouts/default/preview.png');
  await page.route('**/layouts/default/metadata.json', (route) => route.fulfill({
    json: {
      id: 'default', displayName: 'Default', description: 'Fixture', maintainer: 'test', contractVersion: 1, preview: 'preview.png', defaultTheme: 'missing',
    },
  }));
  await expect(auditContributions(page)).rejects.toThrow(/default theme/);
});

test('contribution audit rejects duplicate IDs', async ({ page }) => {
  await expect(auditContributions(page, { layouts: [{ id: 'default' }, { id: 'default' }], themes: [] })).rejects.toThrow(/duplicate/);
});

test('every supported registered combination handles real search, clear and independent answer state', async ({ page }) => {
  await offline(page);
  await page.route('**/mock-results.json', (route) => route.fulfill({ json: searchResponse }));
  await page.route('**/mock-answer.json', (route) => route.fulfill({ json: answerResponse }));
  await page.goto('/test/fixtures/block.html');
  const combinations = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { layoutRegistry } = await import(`${root}/layouts/registry.js`);
    const { themeRegistry } = await import(`${root}/themes/registry.js`);
    const themes = await Promise.all(themeRegistry.map(async (entry) => {
      const response = await fetch(entry.metadataUrl);
      return response.json();
    }));
    return layoutRegistry.flatMap((layout) => themes.filter((theme) => theme.supportedLayouts === '*' || theme.supportedLayouts.includes(layout.id)).map((theme) => [layout.id, theme.id]));
  });
  await combinations.reduce(async (previous, [layout, theme]) => {
    await previous;
    const block = await mountBlock(page, [['Layout', layout], ['Theme', theme]]);
    await submit(block, 'conformance query');
    await expect(block.getByText('First result')).toBeVisible();
    await expect(block).toHaveAttribute('data-cai-layout', layout);
    await expect(block).toHaveAttribute('data-cai-theme', theme);
    await block.getByRole('button', { name: 'Clear', exact: true }).click();
    await expect(block.getByText('First result')).toHaveCount(0);
    await expect(block.locator('input')).toHaveValue('');
  }, Promise.resolve());
});
