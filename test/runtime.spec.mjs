import { test, expect } from '@playwright/test';

test('partial mount failure cleans up before one default fallback; redecorate and destroy dispose', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.route('**/test/fixtures/bad-metadata.json', (route) => route.fulfill({
    json: {
      id: 'bad', displayName: 'Bad', description: 'Failure fixture', maintainer: 'test', contractVersion: 1, preview: 'preview.png', defaultTheme: 'default',
    },
  }));
  const value = await page.evaluate(async () => {
    window.hlx = { codeBasePath: '' };
    const root = '/blocks/content-ai-search';
    const { mountSearchBlock, destroySearchBlock } = await import(`${root}/core/runtime.js`);
    const { layoutRegistry } = await import(`${root}/layouts/registry.js`);
    const block = document.createElement('div'); block.className = 'content-ai-search'; document.querySelector('main').append(block);
    const row = document.createElement('div');
    ['Layout', 'bad'].forEach((text) => { const cell = document.createElement('div'); cell.textContent = text; row.append(cell); });
    block.append(row);
    let cleanups = 0;
    let requests = 0;
    const adapterFactory = () => ({ search: async () => { requests += 1; return { results: [], rawCount: 0, cursor: null }; }, answer: async () => ({ text: '', sources: [] }) });
    const bad = {
      id: 'bad', metadataUrl: '/test/fixtures/bad-metadata.json', cssUrl: layoutRegistry[0].cssUrl, load: async () => ({ mount(ctx) { ctx.onCleanup(() => { cleanups += 1; }); throw new Error('private data'); } }),
    };
    const handle = await mountSearchBlock(block, {
      layoutRegistry: [...layoutRegistry, bad], adapterFactory,
    });
    const selected = block.dataset.caiLayout;
    const input = block.querySelector('input'); input.value = 'query'; block.querySelector('form').requestSubmit();
    await new Promise((resolve) => { setTimeout(resolve, 350); });
    handle.destroy(); destroySearchBlock(block);
    return {
      selected, cleanups, requests, inputs: block.querySelectorAll('input').length,
    };
  });
  expect(value).toEqual({
    selected: 'default', cleanups: 1, requests: 1, inputs: 0,
  });
});

test('default initialization failure shows an accessible unavailable message', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { mountSearchBlock } = await import(`${root}/core/runtime.js`);
    const block = document.createElement('div'); block.className = 'content-ai-search'; document.querySelector('main').append(block);
    await mountSearchBlock(block, { layoutRegistry: [] });
  });
  await expect(page.getByRole('alert')).toContainText('unavailable');
});

test('EDS loadBlock awaits async decoration and shared styles', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.evaluate(async () => {
    window.hlx = { codeBasePath: '' };
    const url = '/scripts/aem.js';
    const { loadBlock } = await import(url);
    const block = document.createElement('div'); block.className = 'content-ai-search'; block.dataset.blockName = 'content-ai-search';
    document.querySelector('main').append(block); await loadBlock(block);
  });
  await expect(page.locator('.content-ai-search')).toHaveAttribute('data-block-status', 'loaded');
  await expect(page.locator('.content-ai-search')).toHaveAttribute('data-cai-theme', 'default');
});

test('later update failure disposes presentation without leaking private errors', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  const cleanupCount = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { mountSearchBlock } = await import(`${root}/core/runtime.js`);
    const { layoutRegistry } = await import(`${root}/layouts/registry.js`);
    const original = layoutRegistry[0];
    let cleanups = 0;
    const broken = {
      ...original,
      load: async () => ({
        mount(ctx) {
          ctx.onCleanup(() => { cleanups += 1; });
          const input = document.createElement('button'); input.textContent = 'Trigger';
          input.addEventListener('click', () => ctx.actions.search('private query'), { signal: ctx.signal });
          ctx.root.append(input);
          let updates = 0;
          return { update() { updates += 1; if (updates > 1) throw new Error('private response'); }, destroy() {} };
        },
      }),
    };
    const block = document.createElement('div'); block.className = 'content-ai-search'; document.querySelector('main').append(block);
    await mountSearchBlock(block, { layoutRegistry: [broken] }); block.querySelector('button').click();
    return cleanups;
  });
  expect(cleanupCount).toBe(1);
  await expect(page.getByRole('alert')).toContainText('unavailable');
  await expect(page.locator('main')).not.toContainText('private response');
});

test('redecorating disposes old instance without allowing its handle to clear the replacement', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  const count = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { mountSearchBlock, destroySearchBlock } = await import(`${root}/core/runtime.js`);
    const block = document.createElement('div'); block.className = 'content-ai-search'; document.querySelector('main').append(block);
    const first = await mountSearchBlock(block);
    await mountSearchBlock(block); first.destroy();
    const inputs = block.querySelectorAll('input').length;
    destroySearchBlock(block);
    return inputs;
  });
  expect(count).toBe(1);
});

test('mount actions are fenced until success and an abandoned mount cannot dispatch later', async ({ page }) => {
  await page.goto('/test/fixtures/block.html');
  await page.route('**/test/fixtures/early-metadata.json', (route) => route.fulfill({
    json: {
      id: 'early', displayName: 'Early', description: 'Early action fixture', maintainer: 'test', contractVersion: 1, preview: 'preview.png', defaultTheme: 'default',
    },
  }));
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { mountSearchBlock } = await import(`${root}/core/runtime.js`);
    const { layoutRegistry } = await import(`${root}/layouts/registry.js`);
    const block = document.createElement('div'); block.className = 'content-ai-search'; document.querySelector('main').append(block);
    const row = document.createElement('div');
    ['Layout', 'early'].forEach((text) => { const cell = document.createElement('div'); cell.textContent = text; row.append(cell); }); block.append(row);
    let abandonedActions;
    let calls = 0;
    const early = {
      id: 'early',
      metadataUrl: '/test/fixtures/early-metadata.json',
      cssUrl: layoutRegistry[0].cssUrl,
      load: async () => ({
        mount(ctx) {
          abandonedActions = ctx.actions; ctx.actions.search('not mounted'); throw new Error('initialization failed');
        },
      }),
    };
    await mountSearchBlock(block, {
      layoutRegistry: [...layoutRegistry, early],
      adapterFactory: () => ({
        search: async () => { calls += 1; return { results: [], rawCount: 0, cursor: null }; },
        answer: async () => ({ text: '', sources: [] }),
      }),
    });
    await abandonedActions.search('after fallback');
    return { calls, layout: block.dataset.caiLayout, loading: !block.querySelector('.cai-results-loading').hidden };
  });
  expect(value).toEqual({ calls: 0, layout: 'default', loading: false });
});
