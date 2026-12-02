import { test, expect } from '@playwright/test';
import { symlink, unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { mountBlock, submit, offline } from './helpers.mjs';

test.beforeEach(async ({ page }) => offline(page));

test('legacy defaults show cards and results tab', async ({ page }) => {
  const block = await mountBlock(page, []);
  await expect(block.getByRole('tab', { name: 'Search Results' })).toHaveAttribute('aria-selected', 'true');
  await submit(block, 'coffee');
  await expect(block.getByRole('button', { name: 'Cards', exact: true })).toHaveAttribute('aria-pressed', 'true');
  if (process.env.CAPTURE_BASELINE === '1') await block.screenshot({ path: 'test/fixtures/reference/default.png' });
});

test('missing base-url uses bundled mocks', async ({ page }) => {
  const block = await mountBlock(page, []);
  await submit(block, 'coffee');
  await expect(block.locator('li').first()).toBeVisible();
  await block.getByRole('tab', { name: 'AI Mode' }).click();
  await expect(block.locator('.cmp-content-ai-search__summary')).toBeVisible();
});

test('AI disabled makes no answer request', async ({ page }) => {
  const answers = [];
  page.on('request', (r) => { if (r.url().includes('mock-answer')) answers.push(r.url()); });
  const block = await mountBlock(page, [['AI Search Mode Enabled', 'false']]);
  await submit(block, 'coffee');
  await expect(block.locator('li').first()).toBeVisible();
  await expect(block.getByRole('tab')).toHaveCount(0);
  expect(answers).toEqual([]);
});

test('configured failures never load mocks', async ({ page }) => {
  const mocks = [];
  page.on('request', (r) => { if (/mock-(answer|results)/.test(r.url())) mocks.push(r.url()); });
  await page.route('**/api/**', (route) => route.fulfill({ status: 503, body: '{}' }));
  const block = await mountBlock(page, [['Base URL', '/api']]);
  await submit(block, 'failure');
  await expect(block.getByText('Something went wrong loading results. Please try again.')).toBeVisible();
  await block.getByRole('tab', { name: 'AI Mode' }).click();
  await expect(block.getByText('Something went wrong generating the summary.')).toBeVisible();
  expect(mocks).toEqual([]);
});

test('static server refuses secrets, traversal and writes', async ({ request }) => {
  await Promise.all(['/.git/config', '/package.json', '/blocks/%2e%2e/%2e%2e/.git/config'].map(async (path) => {
    expect((await request.get(`http://127.0.0.1:4173${path}`)).ok()).toBe(false);
  }));
  expect((await request.post('http://127.0.0.1:4173/test/fixtures/block.html')).status()).toBe(405);
});

test('static server rejects symlinks into non-public files inside the repository', async ({ request }) => {
  const link = resolve('test/fixtures/non-public-link.json');
  await symlink(resolve('package.json'), link);
  try {
    expect((await request.get('http://127.0.0.1:4173/test/fixtures/non-public-link.json')).status()).toBe(403);
  } finally { await unlink(link); }
});
