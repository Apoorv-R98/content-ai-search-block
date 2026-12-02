import { createControls, createResultsPanel } from '../../ui/panels.js';
import { element } from '../../ui/safe-dom.js';
import { renderAnswer } from '../../ui/answer.js';
import { renderSources } from '../../ui/results.js';

export function mount(ctx) {
  const { root, config, signal } = ctx;
  const controls = createControls(ctx);
  const results = createResultsPanel(ctx);
  const resultsHeading = element('h2', '', 'All Results'); resultsHeading.id = `${controls.prefix}-results`;
  results.panel.setAttribute('role', 'region'); results.panel.setAttribute('aria-labelledby', resultsHeading.id);
  results.panel.prepend(resultsHeading);
  const section = element('section', 'cai-answer-panel');
  const heading = element('h2', '', 'AI Search Results'); heading.id = `${controls.prefix}-answer`;
  section.setAttribute('aria-labelledby', heading.id);
  section.append(heading, element('p', 'cai-attribution', 'Powered by AEM Content AI'));
  if (config.disclaimerText) section.append(element('p', 'cai-disclaimer', config.disclaimerText));
  const status = element('p', 'cai-answer-status'); status.setAttribute('role', 'status');
  const text = element('div', 'cai-answer-text');
  const details = element('details', 'cai-source-disclosure');
  const summary = element('summary'); const sources = renderSources([]); details.append(summary, sources);
  const copy = element('button', 'cai-copy', 'Copy answer'); copy.type = 'button';
  const copied = element('p', 'cai-copy-status'); copied.setAttribute('role', 'status');
  const retry = element('button', 'cai-retry', 'Try again'); retry.type = 'button';
  retry.addEventListener('click', ctx.actions.retryAnswer, { signal });
  section.append(status, text, details, copy, copied);
  if (config.retryAnswerVisible) section.append(retry);
  root.replaceChildren(controls.form);
  if (config.aiEnabled) root.append(section);
  root.append(results.panel);
  let answerText = '';
  let query = '';
  let signature;
  let copying = false;
  ctx.onCleanup(() => { delete root.dataset.caiResultsLayout; });
  copy.addEventListener('click', async () => {
    if (copying || !answerText) return;
    const version = `${query}\n${answerText}`;
    copying = true; copy.disabled = true; copied.textContent = '';
    let message;
    try { await navigator.clipboard.writeText(text.innerText); message = 'Answer copied.'; } catch { message = 'Could not copy. Select the answer text to copy it.'; }
    if (!signal.aborted && version === `${query}\n${answerText}`) copied.textContent = message;
    copying = false;
    if (!signal.aborted) copy.disabled = !answerText;
  }, { signal });
  return {
    update(state) {
      root.dataset.caiResultsLayout = state.resultsLayout;
      results.update(state);
      if (query !== state.query) { details.open = false; copied.textContent = ''; query = state.query; }
      answerText = state.answer.text;
      text.hidden = !answerText;
      copy.hidden = !answerText; copy.disabled = copying || !answerText;
      retry.hidden = state.answer.status !== 'error';
      const messages = { idle: 'Enter a query to generate an answer.', loading: 'Generating answer…', empty: 'No answer found. Try another question.' };
      status.textContent = state.answer.error || messages[state.answer.status] || 'Answer ready.';
      status.classList.toggle('cai-visually-hidden', state.answer.status === 'success');
      details.hidden = !state.answer.sources.length;
      summary.textContent = `Sources (${state.answer.sources.length})`;
      const next = JSON.stringify([answerText, state.answer.sources]);
      if (signature !== next) {
        text.replaceChildren(renderAnswer(answerText));
        sources.replaceChildren(...renderSources(state.answer.sources).children); signature = next;
      }
    },
    destroy() {},
  };
}
