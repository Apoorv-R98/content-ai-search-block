import { element, safeLink, safeUrl } from './safe-dom.js';

export function renderResult(item, presentation) {
  const type = presentation === 'list' ? 'row' : 'card';
  const row = element('li', 'cmp-content-ai-search__item cai-result');
  row.dataset.caiResultLayout = presentation;
  const link = safeLink('', item.url);
  link.removeAttribute('target');
  link.className = `cmp-content-ai-search__${type} cai-result-link`;
  const image = safeUrl(item.image);
  if (image) {
    const img = element('img', `cmp-content-ai-search__${type}-image cai-result-image`);
    img.src = image; img.alt = ''; img.loading = 'lazy';
    link.append(img);
  }
  const body = element('div', `cmp-content-ai-search__${type}-body cai-result-body`);
  body.append(element('h3', `cmp-content-ai-search__${type}-title cai-result-title`, item.title || 'Untitled'));
  if (item.description) body.append(element('p', `cmp-content-ai-search__${type}-description cai-result-description`, item.description));
  link.append(body); row.append(link);
  return row;
}

export function renderSources(items) {
  const list = element('ul', 'cmp-content-ai-search__sources cai-sources');
  items.forEach((source) => {
    const item = element('li');
    const link = safeLink(source.title, source.url);
    link.className = 'cmp-content-ai-search__source-chip cai-source';
    item.append(link); list.append(item);
  });
  return list;
}
