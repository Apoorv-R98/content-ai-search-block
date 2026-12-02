export const result = {
  id: 'one',
  score: 1,
  data: { source: 'https://example.test/one', metadata: { title: 'First result', description: 'Synthetic description' } },
};
export const searchResponse = { results: [result], cursor: null };
export const answerResponse = { result: 'Synthetic answer', hits: [{ id: 'one', metadata: { title: 'First source', url: 'https://example.test/one' } }] };
