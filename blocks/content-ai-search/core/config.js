/** Normalize authored values without allowing configuration to choose module paths. */
export function normalizeConfig(raw = {}) {
  const size = parseInt(raw['results-size'], 10);
  const id = (value) => (/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(String(value || '').trim()) ? String(value).trim() : 'default');
  return Object.freeze({
    layoutId: id(raw.layout),
    themeId: id(raw.theme),
    resultsLayout: raw['results-layout'] === 'list' ? 'list' : 'card',
    baseUrl: String(raw['base-url'] || '').replace(/\/+$/, ''),
    contentSource: raw['content-source'] || '',
    contentSourceType: raw['content-source-type'] || 'AEM_PUBLISH',
    resultsSize: size > 0 ? Math.min(size, 50) : 10,
    aiEnabled: raw['ai-search-mode-enabled'] !== 'false',
    retryAnswerVisible: raw['gen-search-error-retry-visible'] !== 'false',
    placeholder: raw.placeholder || 'Search…',
    id: raw.id || '',
    disclaimerText: raw['disclaimer-text'] || '',
  });
}
