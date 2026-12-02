export const scenarios = Object.freeze(['initial', 'loading', 'success', 'empty', 'results-error', 'answer-error', 'pagination-retry', 'long-content', 'missing-metadata', 'ai-disabled', 'two-instances']);

const item = (key, title) => ({
  key, title, url: 'https://example.test/content-ai', description: 'Synthetic content for comparing reusable designs.', image: '', score: 1, metadata: {},
});

async function delay(signal, ms) {
  await new Promise((resolve) => {
    if (signal?.aborted) { resolve(); return; }
    let timer;
    const done = () => { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); };
    timer = setTimeout(done, ms); signal?.addEventListener('abort', done, { once: true });
  });
}

export function createFixtureAdapter(scenarioId) {
  const scenario = scenarios.includes(scenarioId) ? scenarioId : 'initial';
  let pageAttempts = 0;
  let answerAttempts = 0;
  return {
    async search({ cursor, signal }) {
      await delay(signal, scenario === 'loading' ? 2000 : 50);
      if (scenario === 'results-error') throw new Error('Synthetic results failure');
      if (scenario === 'empty') return { results: [], rawCount: 0, cursor: null };
      if (scenario === 'pagination-retry' && cursor) {
        pageAttempts += 1;
        if (pageAttempts === 1) throw new Error('Synthetic pagination failure');
      }
      const results = [item(cursor ? 'second' : 'first', cursor ? 'Second synthetic result' : 'First synthetic result')];
      if (scenario === 'long-content') {
        results[0].title = 'A long synthetic title '.repeat(30);
        results[0].description = 'Long content must wrap within its own block. '.repeat(40);
      }
      if (scenario === 'missing-metadata') {
        results[0] = {
          key: 'missing', title: 'Untitled', url: '', description: '', image: '', score: 0, metadata: {},
        };
      }
      return { results, rawCount: results.length, cursor: scenario === 'pagination-retry' && !cursor ? 'second' : null };
    },
    async answer({ signal }) {
      await delay(signal, scenario === 'loading' ? 2000 : 150);
      if (scenario === 'answer-error') {
        answerAttempts += 1;
        if (answerAttempts === 1) throw new Error('Synthetic answer failure');
      }
      if (scenario === 'empty') return { text: '', sources: [] };
      return { text: scenario === 'long-content' ? 'A complete synthetic answer with long content. '.repeat(50) : 'Synthetic answer for Content AI contributors.', sources: [{ key: 'source', title: 'Synthetic reference', url: 'https://example.test/reference' }] };
    },
  };
}
