import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => page.goto('/test/fixtures/block.html'));

test('default adapter preserves request contract and configured failure never selects mocks', async ({ page }) => {
  const bodies = [];
  const mocks = [];
  page.on('request', (r) => { if (/mock-/.test(r.url())) mocks.push(r.url()); });
  await page.route('**/api/**', (route) => {
    bodies.push(route.request().postDataJSON());
    return route.fulfill({ status: 503, body: '{}' });
  });
  await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createDefaultAdapter } = await import(`${root}/integrations/default.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    const adapter = createDefaultAdapter(normalizeConfig({ 'base-url': '/api', 'content-source': 'demo' }));
    await Promise.allSettled([adapter.search({ query: 'two words', limit: 10, cursor: 'next' }), adapter.answer({ query: 'two words' })]);
  });
  expect(mocks).toEqual([]);
  expect(bodies[0].contentSource).toEqual({ name: 'demo', type: 'AEM_PUBLISH' });
  expect(bodies[0].queryOptions.pagination).toEqual({ limit: 10, cursor: 'next' });
  expect(bodies[0].query.queries[0]).toEqual({ type: 'vector', text: 'two words', options: { numCandidates: 50, boost: 1 } });
  expect(bodies[0].query.queries[1].options.boost).toBe(0.1);
  expect(bodies[0].queryOptions.resultFields.includes).toContain('metadata.meta.image');
});

test('normalization preserves identity, excerpts, score preference and safe URLs', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { normalizeResult, deduplicateResults } = await import(`${root}/integrations/normalize.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    const raw = { data: { source: 'https://example.test/a/#main-content', text: 'A useful synthetic description that is longer than forty characters.', metadata: { title: 'Title' } } };
    const a = normalizeResult({ ...raw, score: 1 }, 0);
    const b = normalizeResult({ ...raw, score: 5 }, 1);
    // eslint-disable-next-line no-script-url -- hostile input must remain inert
    const bad = normalizeResult({ data: { source: 'javascript:alert(1)', metadata: { image: 'data:text/html,hi' } } }, 2);
    return { items: deduplicateResults([a, b]), bad, sizes: ['0', '-1', 'invalid', '100', '10'].map((n) => normalizeConfig({ 'results-size': n }).resultsSize) };
  });
  expect(value.items).toHaveLength(1);
  expect(value.items[0].score).toBe(5);
  expect(value.items[0].description).toContain('synthetic description');
  expect(value.items[0].url).toBe('https://example.test/a/');
  expect(value.bad.url).toBe('');
  expect(value.bad.image).toBe('');
  expect(value.sizes).toEqual([10, 10, 10, 50, 10]);
});

test('omitted base-url uses only legacy mocks', async ({ page }) => {
  const urls = [];
  page.on('request', (r) => { if (r.url().includes('mock-')) urls.push(r.url()); });
  const value = await page.evaluate(async () => {
    window.hlx = { codeBasePath: '' };
    const root = '/blocks/content-ai-search';
    const { createDefaultAdapter } = await import(`${root}/integrations/default.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    const adapter = createDefaultAdapter(normalizeConfig({}));
    return Promise.all([adapter.search({ query: 'q', limit: 10 }), adapter.answer({ query: 'q' })]);
  });
  expect(value[0].results.length).toBeGreaterThan(0);
  expect(value[1].text).toBeTruthy();
  expect(urls.map((u) => u.split('/').pop()).sort()).toEqual(['mock-answer.json', 'mock-results.json']);
});
