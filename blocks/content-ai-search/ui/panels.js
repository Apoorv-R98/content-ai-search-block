import { element } from './safe-dom.js';
import { renderResult } from './results.js';

let sequence = 0;
export const legacy = (name, tag = 'div', text = '') => element(tag, `cmp-content-ai-search__${name} cai-${name}`, text);

export function createControls({ config, actions, signal }) {
  const prefix = `cai-${sequence += 1}`;
  const form = legacy('form', 'form'); form.setAttribute('role', 'search');
  const field = legacy('field');
  const input = legacy('input', 'input'); input.type = 'text'; input.id = `${prefix}-input`;
  input.placeholder = config.placeholder; input.setAttribute('aria-label', config.placeholder);
  const clear = legacy('clear', 'button', '×'); clear.type = 'button'; clear.hidden = true;
  clear.setAttribute('aria-label', 'Clear');
  field.append(input, clear); form.append(field);
  form.addEventListener('submit', (event) => { event.preventDefault(); actions.search(input.value.trim()); }, { signal });
  input.addEventListener('input', () => { clear.hidden = !input.value; if (!input.value) actions.clear(); }, { signal });
  clear.addEventListener('click', () => { input.value = ''; clear.hidden = true; actions.clear(); input.focus(); }, { signal });
  return { form, input, prefix };
}

export function createResultsPanel({ actions, signal }) {
  const panel = legacy('panel');
  const loading = legacy('results-loading', 'div', 'Searching…'); loading.setAttribute('role', 'status');
  const section = legacy('results-section');
  const toolbar = legacy('results-toolbar');
  const toggle = legacy('layout-toggle'); toggle.setAttribute('role', 'group'); toggle.setAttribute('aria-label', 'Results layout');
  const buttons = ['card', 'list'].map((value) => {
    const button = legacy('layout-btn', 'button', value === 'card' ? 'Cards' : 'List'); button.type = 'button';
    button.addEventListener('click', () => actions.setResultsLayout(value), { signal }); toggle.append(button);
    return button;
  });
  toolbar.append(toggle);
  const list = legacy('results', 'ul'); list.setAttribute('aria-label', 'Search results');
  const message = legacy('empty', 'p'); message.setAttribute('role', 'status');
  const loadError = legacy('load-more-error', 'p'); loadError.setAttribute('role', 'status');
  const more = legacy('load-more', 'button', 'Load more results'); more.type = 'button';
  more.addEventListener('click', actions.loadMore, { signal });
  section.append(toolbar, message, list, loadError, more); panel.append(loading, section);
  let items = new Map();
  return {
    panel,
    update(state) {
      const { results } = state;
      loading.hidden = results.status !== 'loading';
      section.hidden = ['idle', 'loading'].includes(results.status);
      buttons.forEach((button, i) => button.setAttribute('aria-pressed', String(state.resultsLayout === (i ? 'list' : 'card'))));
      const next = new Map();
      results.items.forEach((item, index) => {
        const signature = JSON.stringify([item, state.resultsLayout]);
        const previous = items.get(item.key);
        const node = previous?.signature === signature
          ? previous.node : renderResult(item, state.resultsLayout);
        if (list.children[index] !== node) list.insertBefore(node, list.children[index] || null);
        next.set(item.key, { node, signature });
      });
      [...list.children].slice(results.items.length).forEach((node) => node.remove()); items = next;
      message.textContent = results.error || (results.status === 'empty' ? 'No results found.' : '');
      message.hidden = !message.textContent;
      loadError.textContent = results.loadMoreError; loadError.hidden = !results.loadMoreError;
      more.hidden = !results.hasMore; more.disabled = results.isLoadingMore;
    },
  };
}
