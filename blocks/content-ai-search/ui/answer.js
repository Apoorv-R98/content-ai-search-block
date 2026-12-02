import { element, safeLink } from './safe-dom.js';

function inline(parent, text) {
  const pattern = /\*\*([^*]+)\*\*|\[([^\]]+)\]\(([^)]+)\)|(https?:\/\/[^\s<>]+)/g;
  let end = 0;
  Array.from(text.matchAll(pattern)).forEach((match) => {
    parent.append(document.createTextNode(text.slice(end, match.index)));
    if (match[1]) parent.append(element('strong', '', match[1]));
    else if (match[4]) {
      const trailing = match[4].match(/[).,;:!?]+$/)?.[0] || '';
      const url = trailing ? match[4].slice(0, -trailing.length) : match[4];
      parent.append(safeLink(url, url), document.createTextNode(trailing));
    } else parent.append(safeLink(match[2], match[3]));
    end = match.index + match[0].length;
  });
  parent.append(document.createTextNode(text.slice(end)));
}

/** Restricted formatting builds DOM nodes; raw HTML is always text. */
export function renderAnswer(text) {
  const fragment = document.createDocumentFragment();
  let list;
  String(text || '').split(/\r?\n/).forEach((line) => {
    const value = line.trim();
    if (!value) return;
    const bullet = /^[-*]\s+/.test(value);
    const node = element(bullet ? 'li' : 'p');
    inline(node, bullet ? value.replace(/^[-*]\s+/, '') : value);
    if (bullet) {
      if (!list) { list = element('ul'); fragment.append(list); }
      list.append(node);
    } else { list = null; fragment.append(node); }
  });
  return fragment;
}
