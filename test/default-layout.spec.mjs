import { test, expect } from '@playwright/test';
import { mountBlock, submit, offline } from './helpers.mjs';
import { searchResponse, answerResponse } from './fixtures/data.mjs';

test.beforeEach(async ({ page }) => offline(page));

test('default runtime preserves drafts, keyboard tabs, disclaimer and result presentation', async ({ page }) => {
  const block = await mountBlock(page, [['Disclaimer Text', 'Verify sources.']]);
  await expect(block).toHaveAttribute('data-cai-layout', 'default');
  await submit(block, 'coffee');
  const input = block.locator('input');
  await input.fill('draft remains');
  await input.evaluate((node) => node.setSelectionRange(2, 5));
  await expect(block.locator('.cmp-content-ai-search__summary')).toBeHidden();
  await block.getByRole('tab', { name: 'Search Results' }).focus();
  await page.keyboard.press('ArrowRight');
  await expect(block.getByRole('tab', { name: 'AI Mode' })).toBeFocused();
  await expect(block.getByText('Verify sources.')).toBeVisible();
  await expect(input).toHaveValue('draft remains');
  await page.keyboard.press('ArrowLeft');
  await block.getByRole('button', { name: 'List', exact: true }).click();
  await expect(block).toHaveClass(/cmp-content-ai-search--list/);
  expect(await block.locator('.cai-result-link').first().getAttribute('target')).toBeNull();
});

test('two authored duplicate IDs still get independent control IDs', async ({ page }) => {
  await mountBlock(page, [['Id', 'same']]);
  await mountBlock(page, [['Id', 'same']]);
  const ids = await page.locator('[role="tab"]').evaluateAll((nodes) => nodes.map((node) => node.id));
  expect(new Set(ids).size).toBe(4);
});

test('default design preserves host accent and narrow viewport layout', async ({ page }) => {
  await page.route('**/mock-results.json', (route) => route.fulfill({ json: searchResponse }));
  await page.route('**/mock-answer.json', (route) => route.fulfill({ json: answerResponse }));
  const block = await mountBlock(page, []);
  await page.evaluate(() => document.documentElement.style.setProperty('--link-color', '#123456'));
  await submit(block, 'synthetic');
  await expect(block.getByText('First result')).toBeVisible();
  await expect(block.getByRole('button', { name: 'Cards', exact: true })).toHaveCSS('background-color', 'rgb(18, 52, 86)');
  if (process.env.CAPTURE_DESIGNS === '1') {
    await block.screenshot({ path: 'blocks/content-ai-search/layouts/default/preview.png' });
    await block.screenshot({ path: 'blocks/content-ai-search/themes/default/preview.png' });
  }
  await page.setViewportSize({ width: 390, height: 844 });
  expect(await block.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
});
