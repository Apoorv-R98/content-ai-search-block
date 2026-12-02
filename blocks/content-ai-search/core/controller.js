import { deduplicateResults } from '../integrations/normalize.js';

function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function wait(ms, signal) {
  return new Promise((resolve) => {
    if (signal.aborted) { resolve(); return; }
    let timer;
    const done = () => { clearTimeout(timer); signal.removeEventListener('abort', done); resolve(); };
    timer = setTimeout(done, Math.max(0, ms));
    signal.addEventListener('abort', done, { once: true });
  });
}

export function createSearchController({ config, adapter }) {
  const listeners = new Set();
  let generation = 0;
  let disposed = false;
  let request;
  let answerRequest;
  let cursor = null;
  let pageSize = 0;
  let all = [];
  let state;
  const emptyResults = () => ({
    status: 'idle', items: [], hasMore: false, isLoadingMore: false, error: '', loadMoreError: '',
  });
  const emptyAnswer = () => ({
    status: 'idle', text: '', sources: [], error: '',
  });
  state = {
    query: '', resultsLayout: config.resultsLayout, results: emptyResults(), answer: emptyAnswer(), capabilities: { ai: config.aiEnabled, retryAnswer: config.retryAnswerVisible },
  };
  const getState = () => freeze(structuredClone(state));
  const emit = () => {
    if (!disposed) {
      const snapshot = getState();
      listeners.forEach((fn) => fn(snapshot));
    }
  };
  const current = (version) => !disposed && generation === version;

  async function results(append = false) {
    if (disposed || !state.query || state.results.isLoadingMore || state.results.status === 'loading') return;
    const version = generation;
    request?.abort();
    request = new AbortController();
    const { signal } = request;
    const { query } = state;
    const appendTarget = state.results.items.length + pageSize;
    if (append) {
      // Buffered items must remain available even if the network is now offline.
      state.results = {
        ...state.results,
        items: all.slice(0, appendTarget),
        hasMore: !!cursor || all.length > appendTarget,
        loadMoreError: '',
      };
      if (all.length >= appendTarget || !cursor) { emit(); return; }
    }
    if (append) state.results = { ...state.results, isLoadingMore: true, loadMoreError: '' };
    else state.results = { ...emptyResults(), status: 'loading' };
    emit();
    if (!current(version) || signal.aborted) return;
    try {
      let next = append ? cursor : null;
      const response = await adapter.search({
        query, limit: config.resultsSize, cursor: next, signal,
      });
      if (!current(version)) return;
      const previous = append ? all : [];
      all = deduplicateResults([...previous, ...response.results]);
      if (!append) pageSize = response.rawCount;
      const target = append ? appendTarget : pageSize;
      cursor = response.cursor && response.cursor !== next ? response.cursor : null;
      // Deduplication may leave a short page. Bound all follow-up work.
      for (let count = 0; count < 3 && cursor && all.length < target; count += 1) {
        next = cursor;
        let extra;
        try {
          // eslint-disable-next-line no-await-in-loop
          extra = await adapter.search({
            query, limit: config.resultsSize, cursor: next, signal,
          });
        } catch { break; }
        if (!current(version)) return;
        const before = all.length;
        all = deduplicateResults([...all, ...extra.results]);
        cursor = extra.cursor && extra.cursor !== next && all.length > before ? extra.cursor : null;
      }
      if (!current(version) || signal.aborted) return;
      state.results = {
        ...emptyResults(), status: all.length ? 'success' : 'empty', items: all.slice(0, target || all.length), hasMore: !!cursor || all.length > target,
      };
    } catch {
      if (!current(version)) return;
      if (append) state.results = { ...state.results, isLoadingMore: false, loadMoreError: 'Could not load more results. Please try again.' };
      else state.results = { ...emptyResults(), status: 'error', error: 'Something went wrong loading results. Please try again.' };
    }
    if (current(version)) emit();
  }

  async function answer() {
    if (disposed || !state.query || !config.aiEnabled || state.answer.status === 'loading') return;
    const version = generation;
    answerRequest?.abort();
    answerRequest = new AbortController();
    const { signal } = answerRequest;
    const start = Date.now();
    state.answer = { ...emptyAnswer(), status: 'loading' };
    emit();
    let response;
    try {
      response = await adapter.answer({ query: state.query, signal });
    } catch { response = null; }
    await wait(300 - (Date.now() - start), signal);
    if (!current(version) || signal.aborted) return;
    state.answer = response
      ? {
        status: response.text ? 'success' : 'empty', text: response.text, sources: response.sources, error: '',
      }
      : { ...emptyAnswer(), status: 'error', error: 'Something went wrong generating the summary.' };
    emit();
  }

  const clear = () => {
    generation += 1;
    request?.abort(); answerRequest?.abort();
    cursor = null; all = []; pageSize = 0;
    state = {
      ...state, query: '', results: emptyResults(), answer: emptyAnswer(),
    };
    emit();
  };
  return {
    getState,
    subscribe(fn) { listeners.add(fn); fn(getState()); return () => listeners.delete(fn); },
    actions: {
      async search(query) {
        if (disposed) return;
        clear();
        state.query = String(query || '').trim();
        if (!state.query) return;
        await Promise.all([results(), answer()]);
      },
      clear: () => { if (!disposed) clear(); },
      retryResults: () => results(),
      retryAnswer: () => answer(),
      loadMore: () => (state.results.hasMore ? results(true) : Promise.resolve()),
      setResultsLayout(value) {
        if (!disposed && ['card', 'list'].includes(value)) { state.resultsLayout = value; emit(); }
      },
    },
    destroy() { if (!disposed) { listeners.clear(); clear(); disposed = true; } },
  };
}
