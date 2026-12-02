import { mountSearchBlock } from '../../blocks/content-ai-search/core/runtime.js';
import { layoutRegistry } from '../../blocks/content-ai-search/layouts/registry.js';
import { themeRegistry } from '../../blocks/content-ai-search/themes/registry.js';
import { resolveDesign, validateMetadata } from '../../blocks/content-ai-search/core/registry.js';
import { createFixtureAdapter, scenarios } from './fixtures.js';

const selects = Object.fromEntries(['layout', 'theme', 'results-layout', 'scenario'].map((id) => [id, document.getElementById(id)]));
const main = document.querySelector('main');
const status = document.getElementById('status');
let handles = [];
let generation = 0;

function option(value, text = value) {
  const node = document.createElement('option'); node.value = value; node.textContent = text; return node;
}
layoutRegistry.forEach((entry) => selects.layout.append(option(entry.id)));
scenarios.forEach((id) => selects.scenario.append(option(id)));
themeRegistry.forEach((entry) => selects.theme.append(option(entry.id)));
const params = new URLSearchParams(window.location.search);
const initial = { layoutId: params.get('layout') || 'default', themeId: params.get('theme') || 'default' };
selects['results-layout'].value = params.get('results-layout') === 'list' ? 'list' : 'card';
selects.scenario.value = scenarios.includes(params.get('scenario')) ? params.get('scenario') : 'initial';

function authored(rows) {
  const block = document.createElement('div'); block.className = 'content-ai-search';
  rows.forEach(([key, value]) => {
    const row = document.createElement('div');
    [key, value].forEach((text) => { const cell = document.createElement('div'); cell.textContent = text; row.append(cell); });
    block.append(row);
  });
  return block;
}

async function render(requested) {
  generation += 1;
  const version = generation;
  handles.forEach((handle) => handle.destroy()); handles = []; main.replaceChildren();
  status.textContent = 'Preparing playground…';
  const design = await resolveDesign({ layoutRegistry, themeRegistry, ...requested });
  const compatible = await Promise.all(themeRegistry.map(async (entry) => {
    const response = await fetch(entry.metadataUrl); const meta = await response.json();
    validateMetadata(meta, entry.id, 'theme');
    return meta.supportedLayouts === '*' || meta.supportedLayouts.includes(design.layoutId) ? entry : null;
  }));
  if (version !== generation) return;
  selects.layout.value = design.layoutId;
  selects.theme.replaceChildren(...compatible.filter(Boolean).map((entry) => option(entry.id)));
  selects.theme.value = design.themeId;
  const scenario = selects.scenario.value;
  const url = new URL(window.location.href); url.search = '';
  Object.entries({
    layout: design.layoutId, theme: design.themeId, 'results-layout': selects['results-layout'].value, scenario,
  }).forEach(([key, value]) => url.searchParams.set(key, value));
  window.history.replaceState(null, '', url);
  await Promise.all(Array.from({ length: scenario === 'two-instances' ? 2 : 1 }, async (_, index) => {
    const otherLayout = design.layoutId === 'default' ? 'answer-first' : 'default';
    const layout = index ? otherLayout : design.layoutId;
    const block = authored([['Layout', layout], ['Theme', design.themeId], ['Results Layout', selects['results-layout'].value], ['AI Search Mode Enabled', scenario === 'ai-disabled' ? 'false' : 'true'], ['Disclaimer Text', 'Synthetic data. Verify source information.']]);
    main.append(block);
    const handle = await mountSearchBlock(block, {
      adapterFactory: () => createFixtureAdapter(scenario),
    });
    if (version !== generation) { handle.destroy(); return; }
    handles.push(handle);
    if (scenario !== 'initial') {
      const input = block.querySelector('input');
      input.value = 'Content AI examples';
      input.dispatchEvent(new Event('input', { bubbles: true }));
      block.querySelector('form').requestSubmit();
    }
  }));
  if (version === generation) status.textContent = `Scenario: ${scenario}. All results and answers are synthetic.`;
}

const report = () => { status.textContent = 'Playground could not initialize. Check the registered design assets.'; };
Object.values(selects).forEach((select) => select.addEventListener('change', () => {
  render({ layoutId: selects.layout.value, themeId: selects.theme.value }).catch(report);
}));
render(initial).catch(report);
