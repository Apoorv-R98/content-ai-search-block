import { test, expect } from '@playwright/test';
import { mountBlock, submit, offline } from './helpers.mjs';
import { searchResponse, answerResponse } from './fixtures/data.mjs';

test.beforeEach(async ({ page }) => {
  await offline(page);
  await page.route('**/mock-results.json', (route) => route.fulfill({ json: searchResponse }));
  await page.route('**/mock-answer.json', (route) => route.fulfill({ json: answerResponse }));
});

test('answer and results are visible together; disclosure and draft survive presentation updates', async ({ page }) => {
  let answers = 0;
  page.on('request', (r) => { if (r.url().includes('mock-answer')) answers += 1; });
  const block = await mountBlock(page, [['Layout', 'answer-first'], ['Disclaimer Text', 'Verify sources.']]);
  await submit(block, 'question');
  await expect(block.getByText('Synthetic answer', { exact: true })).toBeVisible();
  await expect(block.getByRole('heading', { name: 'AI Search Results' })).toBeVisible();
  await expect(block.getByRole('heading', { name: 'All Results' })).toBeVisible();
  await expect(block.locator('details')).not.toHaveAttribute('open');
  await block.locator('summary').click();
  await block.getByRole('button', { name: 'List', exact: true }).click();
  await expect(block.locator('details')).toHaveAttribute('open');
  await expect(block.getByText('Verify sources.')).toBeVisible();
  expect(answers).toBe(1);
});

test('copy reports success and failure without exposing exception details', async ({ page }) => {
  const block = await mountBlock(page, [['Layout', 'answer-first']]);
  await page.evaluate(() => {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        async writeText(text) {
          if (window.clipboardFails) throw new Error('private clipboard failure');
          window.copiedText = text;
        },
      },
    });
  });
  await submit(block, 'question');
  await block.getByRole('button', { name: 'Copy answer' }).click();
  await expect(block.getByText('Answer copied.')).toBeVisible();
  expect(await page.evaluate(() => window.copiedText)).toContain('Synthetic answer');
  await page.evaluate(() => { window.clipboardFails = true; });
  await block.getByRole('button', { name: 'Copy answer' }).click();
  await expect(block.getByText('Could not copy. Select the answer text to copy it.')).toBeVisible();
  await expect(block).not.toContainText('private clipboard failure');
});

test('AI disabled removes answer controls', async ({ page }) => {
  const block = await mountBlock(page, [['Layout', 'answer-first'], ['AI Search Mode Enabled', 'false']]);
  await submit(block, 'question');
  await expect(block.getByText('First result')).toBeVisible();
  await expect(block.getByRole('heading', { name: 'AI Search Results' })).toHaveCount(0);
  await expect(block.getByRole('button', { name: 'Copy answer' })).toHaveCount(0);
});

['search', 'gensearch'].forEach((endpoint) => {
  test(`answer-first keeps the other panel usable when ${endpoint} fails`, async ({ page }) => {
    await page.route('**/api/**', (route) => (route.request().url().endsWith(`/${endpoint}`)
      ? route.fulfill({ status: 503, body: '{}' })
      : route.fulfill({ json: route.request().url().endsWith('/gensearch') ? answerResponse : searchResponse })));
    const block = await mountBlock(page, [['Layout', 'answer-first'], ['Base URL', '/api']]);
    await submit(block, 'question');
    await expect(block.getByText(endpoint === 'search' ? 'Synthetic answer' : 'First result', { exact: true })).toBeVisible();
    await expect(block.getByText(endpoint === 'search' ? 'Something went wrong loading results. Please try again.' : 'Something went wrong generating the summary.')).toBeVisible();
  });
});
