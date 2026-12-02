const SKIP_ANCHORS = new Set(['#main-content', '#main', '#content', '#maincontent', '#skip-to-content']);
const text = (value) => (typeof value === 'string' ? value : '');

export function safeUrl(value) {
  if (!text(value).trim()) return '';
  try {
    const url = new URL(value, window.location.origin);
    return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password ? url.href : '';
  } catch { return ''; }
}

function label(url) {
  try {
    const segments = new URL(url).pathname.split('/').filter(Boolean);
    const document = [...segments].reverse().find((part) => /\.(pdf|docx?|pptx?|xlsx?)$/i.test(part));
    const name = decodeURIComponent((document || segments.pop() || url).replace(/\+/g, ' '))
      .replace(/\.(pdf|docx?|pptx?|xlsx?|html?|php|aspx?)$/i, '').replace(/^\(\w+\)\s*/, '')
      .replace(/[-_]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
    return document ? name : name.replace(/\S+/g, (word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase());
  } catch { return url; }
}

function fields(raw) {
  const data = raw?.data || {};
  const meta = data.metadata || {};
  const nested = meta.meta || {};
  return {
    data,
    meta,
    identity: safeUrl(meta.canonicalUrl || meta.canonical || nested.canonical || nested['og:url'] || meta.url || meta.source || data.source),
    image: safeUrl(meta.image || nested.image),
  };
}

export function resultKey(raw, index = 0) {
  const { identity, image, meta } = fields(raw);
  const suffix = image ? '' : `|${`${meta.title || identity || raw?.id || ''}|${meta.description || ''}`.replace(/\s+/g, ' ').trim().toLowerCase()}`;
  if (!identity) return image ? `content-image:${image}` : `image-less:${suffix || index}`;
  const url = new URL(identity);
  if (!image || SKIP_ANCHORS.has(url.hash.toLowerCase())) url.hash = '';
  url.pathname = url.pathname.replace(/\/+$/, '') || '/';
  return `${image ? 'content' : 'image-less'}:${url.href}${suffix}`;
}

export function normalizeResult(raw = {}, index = 0) {
  const { data, meta, image } = fields(raw);
  const url = safeUrl(data.source || meta.url || meta.source);
  const displayUrl = url ? new URL(url) : null;
  if (displayUrl && SKIP_ANCHORS.has(displayUrl.hash.toLowerCase())) displayUrl.hash = '';
  const title = text(meta.title) || (url && label(url)) || text(raw.id) || 'Untitled';
  const lines = text(data.text).split(/\r?\n/).map((line) => line.replace(/[#*_`]/g, '').trim());
  const excerpt = lines.find((line) => line.length >= 40 && line.toLowerCase() !== title.toLowerCase()) || '';
  const description = text(meta.description).trim() || (excerpt.length > 160 ? `${excerpt.slice(0, 157)}...` : excerpt);
  return {
    key: resultKey(raw, index),
    title,
    url: displayUrl?.href || '',
    description,
    image,
    score: Number.isFinite(Number(raw.score)) ? Number(raw.score) : 0,
    metadata: structuredClone(meta),
  };
}

export function normalizeSource(raw = {}, index = 0) {
  const meta = raw.metadata || {};
  const url = safeUrl(meta.url || meta.source);
  return { key: text(raw.id) || url || `source-${index}`, title: text(meta.title) || (url && label(url)) || text(raw.id) || 'Source', url };
}

export function deduplicateResults(items) {
  const unique = new Map();
  items.forEach((item) => {
    const prior = unique.get(item.key);
    if (!prior || (item.image && !prior.image)
      || (!!item.image === !!prior.image && item.score > prior.score)) unique.set(item.key, item);
  });
  return [...unique.values()];
}
