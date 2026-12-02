import { normalizeResult, normalizeSource, safeUrl } from './normalize.js';

const RESULT_FIELDS = ['text', 'source', 'title', 'name', 'metadata.url', 'metadata.source', 'metadata.title', 'metadata.description', 'metadata.image', 'metadata.meta.image'];

export function createDefaultAdapter(config) {
  async function request(endpoint, body, signal) {
    const mock = !config.baseUrl;
    const url = mock
      ? `${window.hlx?.codeBasePath || ''}/blocks/content-ai-search/mock-${endpoint === 'search' ? 'results' : 'answer'}.json`
      : `${config.baseUrl}/${endpoint}`;
    if (!safeUrl(url)) throw new Error('Invalid service configuration');
    const response = await fetch(url, mock ? { signal } : {
      method: 'POST',
      signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contentSource: { name: config.contentSource, type: config.contentSourceType }, ...body,
      }),
      redirect: 'error',
    });
    if (!response.ok) throw new Error('Request unavailable');
    return response.json();
  }
  return {
    async search({
      query, limit, cursor, signal,
    }) {
      const tokens = query.trim().split(/\s+/).length;
      const data = await request('search', {
        query: {
          type: 'composite',
          operator: 'OR',
          queries: [
            { type: 'vector', text: query, options: { numCandidates: 50, boost: 1 } },
            { type: 'fulltext', text: query, options: { boost: tokens > 1 ? 1 / (5 * tokens) : 1, operator: 'AND', matchStrategy: 'COMBINED_FIELDS' } },
          ],
        },
        queryOptions: {
          resultFields: { includes: RESULT_FIELDS },
          pagination: { limit, ...(cursor ? { cursor } : {}) },
        },
      }, signal);
      const results = Array.isArray(data.results) ? data.results.filter((item) => item && typeof item === 'object') : [];
      return { results: results.map(normalizeResult), rawCount: results.length, cursor: typeof data.cursor === 'string' ? data.cursor : null };
    },
    async answer({ query, signal }) {
      const data = await request('gensearch', { query }, signal);
      return { text: typeof data.result === 'string' ? data.result : '', sources: Array.isArray(data.hits) ? data.hits.filter(Boolean).map(normalizeSource) : [] };
    },
  };
}
