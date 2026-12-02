import { readBlockConfig } from '../../../scripts/aem.js';
import { normalizeConfig } from './config.js';
import { createSearchController } from './controller.js';
import { createDefaultAdapter } from '../integrations/default.js';
import { layoutRegistry } from '../layouts/registry.js';
import { themeRegistry } from '../themes/registry.js';
import { resolveDesign } from './registry.js';
import { loadStylesheet } from './assets.js';
import { element } from '../ui/safe-dom.js';

const instances = new WeakMap();

export function destroySearchBlock(block) { instances.get(block)?.destroy(); }

export async function mountSearchBlock(block, options = {}) {
  const config = normalizeConfig(readBlockConfig(block));
  destroySearchBlock(block);
  const adapter = (options.adapterFactory || createDefaultAdapter)(config);
  const controller = createSearchController({ config, adapter });
  let disposed = false;
  let attempt;
  let unsubscribe;
  let view;
  let cleanups = [];
  const cleanup = () => {
    attempt?.abort();
    const pending = cleanups; cleanups = [];
    pending.reverse().forEach((fn) => {
      try { fn(); } catch { /* Continue cleanup of remaining resources. */ }
    });
    try { view?.destroy(); } catch { /* Cleanup must not prevent controller disposal. */ }
    view = null;
    block.classList.remove('cmp-content-ai-search', 'cmp-content-ai-search--card', 'cmp-content-ai-search--list');
    delete block.dataset.caiLayout; delete block.dataset.caiTheme;
    block.replaceChildren();
  };
  const handle = {
    destroy() {
      if (disposed) return;
      disposed = true; unsubscribe?.(); controller.destroy(); cleanup();
      if (instances.get(block) === handle) instances.delete(block);
    },
  };
  const unavailable = () => {
    handle.destroy();
    const message = element('p', 'cai-unavailable', 'Search is currently unavailable. Please try again later.');
    message.setAttribute('role', 'alert'); block.replaceChildren(message);
  };
  instances.set(block, handle);
  if (config.id) block.id = config.id;
  const registries = {
    layoutRegistry: options.layoutRegistry || layoutRegistry,
    themeRegistry: options.themeRegistry || themeRegistry,
  };
  async function initialize(fallback = false) {
    try {
      let design = await resolveDesign({ ...registries, layoutId: fallback ? 'default' : config.layoutId, themeId: fallback ? 'default' : config.themeId });
      const base = new URL('../content-ai-search.css', import.meta.url).href;
      await Promise.all([loadStylesheet(base), loadStylesheet(design.layout.cssUrl)]);
      try { await loadStylesheet(design.theme.cssUrl); } catch {
        design = await resolveDesign({ ...registries, layoutId: design.layoutId, themeId: 'default' });
        await loadStylesheet(design.theme.cssUrl);
      }
      const module = await design.layout.load();
      if (disposed) return handle;
      cleanup(); attempt = new AbortController();
      const mountSignal = attempt.signal;
      const mountCleanups = cleanups;
      let mounted = false;
      const asyncActions = new Set(['search', 'retryResults', 'retryAnswer', 'loadMore']);
      const entries = Object.entries(controller.actions);
      const actions = Object.fromEntries(entries.map(([name, action]) => [
        name, (...args) => {
          if (!mounted || disposed || mountSignal.aborted) {
            return asyncActions.has(name) ? Promise.resolve() : undefined;
          }
          return action(...args);
        },
      ]));
      block.dataset.caiLayout = design.layoutId; block.dataset.caiTheme = design.themeId;
      view = module.mount({
        root: block,
        config,
        state: controller.getState(),
        actions,
        signal: mountSignal,
        onCleanup: (fn) => {
          if (mountSignal.aborted) fn();
          else mountCleanups.push(fn);
        },
      });
      unsubscribe = controller.subscribe((state) => {
        if (disposed) return;
        try { view.update(state); } catch { unavailable(); }
      });
      mounted = !disposed;
      return handle;
    } catch {
      if (disposed) return handle;
      cleanup();
      if (!fallback) return initialize(true);
      unavailable();
      return handle;
    }
  }
  return initialize();
}
