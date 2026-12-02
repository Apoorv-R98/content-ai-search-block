import { test, expect } from '@playwright/test';

test.beforeEach(async ({ page }) => page.goto('/test/fixtures/block.html'));

test('search and answer settle independently; snapshots are immutable', async ({ page }) => {
  const state = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createSearchController } = await import(`${root}/core/controller.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    const c = createSearchController({
      config: normalizeConfig({}),
      adapter: {
        search: async () => { throw new Error('private service detail'); },
        answer: async () => ({ text: 'Good answer', sources: [] }),
      },
    });
    await c.actions.search('question');
    const snapshot = c.getState();
    try { snapshot.answer.text = 'mutated'; } catch { /* immutable by contract */ }
    return c.getState();
  });
  expect(state.results.status).toBe('error');
  expect(state.results.error).not.toContain('private service detail');
  expect(state.answer.text).toBe('Good answer');
});

test('clear and destroy reject stale completion and preserve siblings', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createSearchController } = await import(`${root}/core/controller.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    let finish;
    const c = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: () => new Promise((resolve) => { finish = resolve; }),
      },
    });
    const pending = c.actions.search('old');
    c.actions.clear();
    finish({ results: [{ key: 'old', title: 'old' }], rawCount: 1, cursor: null });
    await pending;
    const cleared = c.getState();
    const again = c.actions.search('old');
    c.destroy();
    finish({ results: [{ key: 'old', title: 'old' }], rawCount: 1, cursor: null });
    await again;
    const sibling = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: async () => ({ results: [{ key: 'new', title: 'sibling' }], rawCount: 1, cursor: null }),
      },
    });
    await sibling.actions.search('new');
    return { cleared, destroyed: c.getState(), sibling: sibling.getState() };
  });
  expect(value.cleared.query).toBe('');
  expect(value.cleared.results.items).toEqual([]);
  expect(value.destroyed.results.items).toEqual([]);
  expect(value.sibling.results.items[0].title).toBe('sibling');
});

test('new query ignores old load-more; duplicate pagination and presentation do not fetch', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createSearchController } = await import(`${root}/core/controller.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    let complete;
    let moreCalls = 0;
    let calls = 0;
    const c = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: async ({ query, cursor }) => {
          calls += 1;
          if (cursor) {
            moreCalls += 1;
            return new Promise((resolve) => { complete = resolve; });
          }
          return { results: [{ key: query, title: query }], rawCount: 1, cursor: query === 'first' ? 'next' : null };
        },
      },
    });
    await c.actions.search('first');
    const pending = c.actions.loadMore();
    await c.actions.loadMore();
    await c.actions.search('second');
    complete({ results: [{ key: 'old', title: 'stale' }], rawCount: 1, cursor: null });
    await pending;
    const before = calls;
    c.actions.setResultsLayout('list');
    return { state: c.getState(), moreCalls, noPresentationFetch: before === calls };
  });
  expect(value.state.query).toBe('second');
  expect(value.state.results.items.map((item) => item.title)).toEqual(['second']);
  expect(value.state.resultsLayout).toBe('list');
  expect(value.moreCalls).toBe(1);
  expect(value.noPresentationFetch).toBe(true);
});

test('load-more preserves results on failure; repeated cursor and top-ups are bounded', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createSearchController } = await import(`${root}/core/controller.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    let calls = 0;
    const c = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: async ({ cursor }) => {
          calls += 1;
          if (cursor) throw new Error('failure');
          return { results: [{ key: 'one', title: 'kept' }], rawCount: 2, cursor: 'next' };
        },
      },
    });
    await c.actions.search('q');
    await c.actions.loadMore();
    const kept = c.getState();
    const repeated = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: async () => { calls += 1; return { results: [{ key: 'one' }], rawCount: 2, cursor: 'same' }; },
      },
    });
    await repeated.actions.search('q');
    return { kept, calls, repeated: repeated.getState() };
  });
  expect(value.kept.results.items[0].title).toBe('kept');
  expect(value.kept.results.loadMoreError).toBeTruthy();
  expect(value.repeated.results.hasMore).toBe(false);
  expect(value.calls).toBeLessThanOrEqual(6);
});

['clear', 'search'].forEach((operation) => {
  test(`aborted top-up cannot overwrite ${operation} state`, async ({ page }) => {
    const value = await page.evaluate(async (action) => {
      const root = '/blocks/content-ai-search';
      const { createSearchController } = await import(`${root}/core/controller.js`);
      const { normalizeConfig } = await import(`${root}/core/config.js`);
      let entered;
      let finishNew;
      const topUpStarted = new Promise((resolve) => { entered = resolve; });
      const c = createSearchController({
        config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
        adapter: {
          search: async ({ query, cursor, signal }) => {
            if (query === 'new') return new Promise((resolve) => { finishNew = resolve; });
            if (cursor) {
              return new Promise((resolve, reject) => {
                signal.addEventListener('abort', () => reject(new DOMException('Aborted', 'AbortError')), { once: true }); entered();
              });
            }
            return { results: [{ key: 'old', title: 'old' }], rawCount: 2, cursor: 'next' };
          },
        },
      });
      const old = c.actions.search('old'); await topUpStarted;
      const next = action === 'clear' ? c.actions.clear() : c.actions.search('new');
      await old;
      const snapshot = c.getState();
      if (finishNew) finishNew({ results: [{ key: 'new', title: 'new' }], rawCount: 1, cursor: null });
      await next; c.destroy();
      return snapshot;
    }, operation);
    expect(value.query).toBe(operation === 'clear' ? '' : 'new');
    expect(value.results.status).toBe(operation === 'clear' ? 'idle' : 'loading');
    expect(value.results.items).toEqual([]);
  });
});

test('load more reveals buffered results after cursor exhaustion without another request', async ({ page }) => {
  const value = await page.evaluate(async () => {
    const root = '/blocks/content-ai-search';
    const { createSearchController } = await import(`${root}/core/controller.js`);
    const { normalizeConfig } = await import(`${root}/core/config.js`);
    const cursors = [];
    const c = createSearchController({
      config: normalizeConfig({ 'ai-search-mode-enabled': 'false' }),
      adapter: {
        search: async ({ cursor }) => {
          cursors.push(cursor);
          if (cursors.length > 2) throw new Error('network is no longer available');
          return cursor
            ? { results: [{ key: 'b', title: 'B' }, { key: 'c', title: 'C' }], rawCount: 2, cursor: null }
            : { results: [{ key: 'a', title: 'A' }, { key: 'a', title: 'A' }], rawCount: 2, cursor: 'page2' };
        },
      },
    });
    await c.actions.search('q');
    const initial = c.getState(); await c.actions.loadMore();
    return { initial, state: c.getState(), cursors };
  });
  expect(value.initial.results.items.map((item) => item.title)).toEqual(['A', 'B']);
  expect(value.state.results.items.map((item) => item.title)).toEqual(['A', 'B', 'C']);
  expect(value.state.results.hasMore).toBe(false);
  expect(value.cursors).toEqual([null, 'page2']);
});
