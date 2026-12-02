import { safeUrl } from '../integrations/normalize.js';

export { safeUrl };

export function element(tag, classes = '', text = '') {
  const node = document.createElement(tag);
  node.className = classes;
  node.textContent = text;
  return node;
}

export function safeLink(title, value) {
  const url = safeUrl(value);
  const node = element(url ? 'a' : 'span', '', title);
  if (url) {
    node.href = url;
    node.target = '_blank';
    node.rel = 'noopener noreferrer';
  }
  return node;
}
