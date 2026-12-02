const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function validateMetadata(metadata, entryId, kind) {
  if (!metadata || metadata.id !== entryId || !ID.test(entryId)
    || metadata.contractVersion !== 1 || metadata.preview !== 'preview.png'
    || ['displayName', 'description', 'maintainer'].some((key) => typeof metadata[key] !== 'string' || !metadata[key].trim())) throw new Error('Invalid design metadata');
  if (kind === 'layout' && !ID.test(metadata.defaultTheme || '')) throw new Error('Invalid default theme');
  if (kind === 'theme' && metadata.supportedLayouts !== '*'
    && (!Array.isArray(metadata.supportedLayouts) || !metadata.supportedLayouts.length
      || metadata.supportedLayouts.some((id) => !ID.test(id)))) throw new Error('Invalid compatibility');
}

function index(entries) {
  const map = new Map();
  entries.forEach((entry) => {
    if (!ID.test(entry.id) || map.has(entry.id)) throw new Error('Invalid or duplicate design ID');
    map.set(entry.id, entry);
  });
  return map;
}

async function fetchMetadata(entry, kind) {
  if (!entry) throw new Error('Missing default design');
  const response = await fetch(entry.metadataUrl, { signal: AbortSignal.timeout(10000), redirect: 'error' });
  if (!response.ok) throw new Error('Design metadata unavailable');
  const value = await response.json();
  validateMetadata(value, entry.id, kind);
  return value;
}

export async function resolveDesign({
  layoutId, themeId, layoutRegistry, themeRegistry,
}) {
  const layouts = index(layoutRegistry);
  const themes = index(themeRegistry);
  let layout = layouts.get(layoutId) || layouts.get('default');
  let layoutMetadata;
  try { layoutMetadata = await fetchMetadata(layout, 'layout'); } catch {
    if (layout?.id === 'default') throw new Error('Default layout unavailable');
    layout = layouts.get('default'); layoutMetadata = await fetchMetadata(layout, 'layout');
  }
  const candidates = [...new Set([themeId || 'default', layoutMetadata.defaultTheme, 'default'])];
  let theme;
  let themeMetadata;
  // Only explicit registry entries are looked up; authored IDs never become URLs.
  for (let i = 0; i < candidates.length; i += 1) {
    const entry = themes.get(candidates[i]);
    if (entry) {
      try {
        // eslint-disable-next-line no-await-in-loop
        const value = await fetchMetadata(entry, 'theme');
        if (value.supportedLayouts === '*' || value.supportedLayouts.includes(layout.id)) {
          theme = entry; themeMetadata = value; break;
        }
      } catch { /* Continue the bounded, explicit fallback chain. */ }
    }
  }
  if (!theme) throw new Error('Default theme unavailable');
  return {
    layoutId: layout.id,
    themeId: theme.id,
    layout,
    theme,
    layoutMetadata,
    themeMetadata,
    cssUrls: [layout.cssUrl, theme.cssUrl],
  };
}
