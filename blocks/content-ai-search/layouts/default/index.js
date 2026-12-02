import { createControls, createResultsPanel, legacy } from '../../ui/panels.js';
import { renderAnswer } from '../../ui/answer.js';
import { renderSources } from '../../ui/results.js';

export function mount(ctx) {
  const { root, config, signal } = ctx;
  const controls = createControls(ctx);
  const results = createResultsPanel(ctx);
  root.classList.add('cmp-content-ai-search');
  const aiPanel = legacy('panel');
  const tabs = legacy('tabs'); tabs.setAttribute('role', 'tablist'); tabs.setAttribute('aria-label', 'Search mode');
  let active = 0;
  const panels = [results.panel, aiPanel];
  const tabButtons = ['Search Results', 'AI Mode'].map((name, i) => {
    const button = legacy('tab', 'button', name); button.type = 'button'; button.id = `${controls.prefix}-tab-${i}`;
    button.setAttribute('role', 'tab'); button.setAttribute('aria-controls', `${controls.prefix}-panel-${i}`);
    panels[i].id = `${controls.prefix}-panel-${i}`; panels[i].setAttribute('role', 'tabpanel'); panels[i].setAttribute('aria-labelledby', button.id);
    tabs.append(button); return button;
  });
  function activate(index) {
    active = index;
    tabButtons.forEach((button, i) => {
      button.setAttribute('aria-selected', String(i === active)); button.tabIndex = i === active ? 0 : -1;
      panels[i].hidden = i !== active;
    });
  }
  tabButtons.forEach((button, i) => {
    button.addEventListener('click', () => activate(i), { signal });
    button.addEventListener('keydown', (event) => {
      if (['ArrowLeft', 'ArrowRight'].includes(event.key)) {
        event.preventDefault(); activate(active ? 0 : 1); tabButtons[active].focus();
      }
    }, { signal });
  });
  const loading = legacy('summary-loading', 'div', 'Generating answer…'); loading.setAttribute('role', 'status');
  const summary = legacy('summary'); summary.setAttribute('role', 'status'); summary.setAttribute('aria-live', 'polite');
  const card = legacy('summary-card');
  const header = legacy('summary-header');
  const icon = legacy('summary-icon', 'span'); icon.setAttribute('aria-hidden', 'true');
  const heading = legacy('summary-heading'); heading.append(legacy('summary-title', 'p', 'Generative answer'), legacy('summary-attribution', 'p', 'Powered by Content AI'));
  header.append(icon, heading);
  const answer = legacy('summary-text');
  const sources = legacy('sources-section'); sources.append(legacy('sources-label', 'p', 'Sources'));
  const sourceList = renderSources([]); sources.append(sourceList);
  card.append(header, answer, sources);
  if (config.disclaimerText) card.append(legacy('disclaimer', 'p', config.disclaimerText));
  summary.append(card);
  const error = legacy('error');
  const errorText = legacy('error-message', 'p'); error.append(errorText);
  const retry = legacy('retry', 'button', 'Try again'); retry.type = 'button';
  retry.addEventListener('click', ctx.actions.retryAnswer, { signal });
  if (config.retryAnswerVisible) error.append(retry);
  aiPanel.append(loading, summary, error);
  root.replaceChildren(controls.form);
  if (config.aiEnabled) {
    root.append(tabs, aiPanel, results.panel); activate(0);
  } else root.append(results.panel);
  let signature;
  return {
    update(state) {
      root.classList.toggle('cmp-content-ai-search--card', state.resultsLayout === 'card');
      root.classList.toggle('cmp-content-ai-search--list', state.resultsLayout === 'list');
      results.update(state);
      loading.hidden = state.answer.status !== 'loading';
      summary.hidden = !['success', 'empty'].includes(state.answer.status);
      error.hidden = state.answer.status !== 'error'; errorText.textContent = state.answer.error;
      const next = JSON.stringify([state.answer.text, state.answer.sources]);
      if (next !== signature) {
        answer.replaceChildren(renderAnswer(state.answer.text));
        sourceList.replaceChildren(...renderSources(state.answer.sources).children);
        signature = next;
      }
    },
    destroy() {},
  };
}
