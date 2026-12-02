import { test, expect } from '@playwright/test';
import { mountBlock, submit, offline } from './helpers.mjs';
import { searchResponse, answerResponse } from './fixtures/data.mjs';

['default', 'answer-first'].forEach((layout) => ['default', 'clean'].forEach((theme) => {
  test(`${layout} supports ${theme} without changing a sibling or host page`, async ({ page }) => {
    await offline(page);
    await page.route('**/mock-results.json', (route) => route.fulfill({ json: searchResponse }));
    await page.route('**/mock-answer.json', (route) => route.fulfill({ json: answerResponse }));
    const sibling = await mountBlock(page, []);
    const before = await sibling.locator('input').evaluate((node) => getComputedStyle(node).borderColor);
    const hostBefore = await page.locator('body').evaluate((node) => getComputedStyle(node).backgroundColor);
    const block = await mountBlock(page, [['Layout', layout], ['Theme', theme]]);
    await submit(block, 'question');
    await expect(block.getByText('First result')).toBeVisible();
    await expect(block).toHaveAttribute('data-cai-layout', layout);
    await expect(block).toHaveAttribute('data-cai-theme', theme);
    expect(await sibling.locator('input').evaluate((node) => getComputedStyle(node).borderColor)).toBe(before);
    expect(await page.locator('body').evaluate((node) => getComputedStyle(node).backgroundColor)).toBe(hostBefore);
    if (process.env.CAPTURE_DESIGNS === '1') {
      if (layout === 'answer-first' && theme === 'default') {
        await expect(block.getByText('Synthetic answer', { exact: true })).toBeVisible();
        await block.screenshot({ path: 'blocks/content-ai-search/layouts/answer-first/preview.png' });
      }
      if (layout === 'default' && theme === 'clean') await block.screenshot({ path: 'blocks/content-ai-search/themes/clean/preview.png' });
    }
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.setViewportSize({ width: 390, height: 844 });
    expect(await block.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
  });
}));
