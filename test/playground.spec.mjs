import { test, expect } from '@playwright/test';
import { offline, mountBlock, submit } from './helpers.mjs';

test.beforeEach(async ({ page }) => offline(page));

test('URL round-trips the chosen design without live requests', async ({ page }) => {
  const live = [];
  page.on('request', (r) => { if (!r.url().startsWith('http://127.0.0.1:4173/')) live.push(r.url()); });
  await page.goto('/tools/content-ai-playground/?layout=answer-first&theme=clean&results-layout=list&scenario=success');
  const block = page.locator('.content-ai-search');
  await expect(block).toHaveAttribute('data-cai-layout', 'answer-first');
  await expect(block).toHaveAttribute('data-cai-theme', 'clean');
  await expect(block.getByText('Synthetic answer for Content AI contributors.')).toBeVisible();
  await page.getByLabel('Theme', { exact: true }).selectOption('default');
  await expect(block).toHaveAttribute('data-cai-theme', 'default');
  expect(new URL(page.url()).searchParams.get('theme')).toBe('default');
  expect(live).toEqual([]);
});

test('invalid URL IDs use production fallback and unknown scenarios select initial', async ({ page }) => {
  await page.goto('/tools/content-ai-playground/?layout=../../bad&theme=not-real&scenario=../../bad');
  await expect(page.locator('.content-ai-search')).toHaveAttribute('data-cai-layout', 'default');
  await expect(page.getByLabel('Scenario', { exact: true })).toHaveValue('initial');
  await expect(page.locator('.cai-result')).toHaveCount(0);
});

test('scenario pagination retry changes state without network', async ({ page }) => {
  await page.goto('/tools/content-ai-playground/?layout=answer-first&scenario=pagination-retry');
  const block = page.locator('.content-ai-search');
  await expect(block.locator('.cai-result')).toHaveCount(1);
  await block.getByRole('button', { name: 'Load more results' }).click();
  await expect(block.getByText('Could not load more results. Please try again.')).toBeVisible();
  await block.getByRole('button', { name: 'Load more results' }).click();
  await expect(block.locator('.cai-result')).toHaveCount(2);
  await block.getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(block.locator('.cai-result')).toHaveCount(0);
});

test('two instances stay independent', async ({ page }) => {
  await page.goto('/tools/content-ai-playground/?scenario=two-instances');
  const blocks = page.locator('.content-ai-search');
  await expect(blocks).toHaveCount(2);
  await expect(blocks.nth(1).locator('.cai-result').first()).toBeVisible();
  await blocks.nth(0).getByRole('button', { name: 'Clear', exact: true }).click();
  await expect(blocks.nth(0).locator('.cai-result')).toHaveCount(0);
  await expect(blocks.nth(1).locator('.cai-result').first()).toBeVisible();
});

test('ordinary page ignores scenario URL and uses legacy mock data', async ({ page }) => {
  const fixtureRequests = [];
  page.on('request', (r) => { if (r.url().includes('content-ai-playground')) fixtureRequests.push(r.url()); });
  await page.goto('/test/fixtures/block.html?scenario=results-error');
  const block = await mountBlock(page, []);
  await submit(block, 'coffee');
  await expect(block.locator('.cai-result').first()).toBeVisible();
  expect(fixtureRequests).toEqual([]);
});

test('theme selector hides options incompatible with the effective layout', async ({ page }) => {
  await page.route('**/themes/clean/metadata.json', (route) => route.fulfill({
    json: {
      id: 'clean', displayName: 'Clean', description: 'Restricted fixture', maintainer: 'test', contractVersion: 1, preview: 'preview.png', supportedLayouts: ['answer-first'],
    },
  }));
  await page.goto('/tools/content-ai-playground/?layout=default');
  await expect(page.locator('.content-ai-search')).toHaveAttribute('data-cai-layout', 'default');
  await expect(page.locator('#theme option')).toHaveCount(1);
  await expect(page.locator('#theme option')).toHaveAttribute('value', 'default');
});

test('answer-error scenario retries through real controls', async ({ page }) => {
  await page.goto('/tools/content-ai-playground/?layout=answer-first&scenario=answer-error');
  await expect(page.getByText('Something went wrong generating the summary.')).toBeVisible();
  await page.getByRole('button', { name: 'Try again' }).click();
  await expect(page.getByText('Synthetic answer for Content AI contributors.')).toBeVisible();
});

['loading', 'empty', 'results-error', 'long-content', 'missing-metadata', 'ai-disabled'].forEach((scenario) => {
  test(`playground exercises ${scenario} with real layout state`, async ({ page }) => {
    await page.goto(`/tools/content-ai-playground/?layout=answer-first&scenario=${scenario}`);
    const block = page.locator('.content-ai-search');
    if (scenario === 'loading') await expect(block.getByText('Searching…')).toBeVisible();
    else if (scenario === 'empty') await expect(block.getByText('No results found.')).toBeVisible();
    else if (scenario === 'results-error') await expect(block.getByText('Something went wrong loading results. Please try again.')).toBeVisible();
    else if (scenario === 'ai-disabled') {
      await expect(block.locator('.cai-result')).toHaveCount(1);
      await expect(block.getByRole('heading', { name: 'AI Search Results' })).toHaveCount(0);
    } else {
      await expect(block.locator('.cai-result')).toHaveCount(1);
      if (scenario === 'missing-metadata') await expect(block.getByText('Untitled')).toBeVisible();
      await page.setViewportSize({ width: 390, height: 844 });
      expect(await block.evaluate((node) => node.scrollWidth <= node.clientWidth + 1)).toBe(true);
    }
  });
});
