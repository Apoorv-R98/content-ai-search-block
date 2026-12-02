export async function offline(page) {
  await page.route('**/*', (route) => {
    if (new URL(route.request().url()).origin === 'http://127.0.0.1:4173') return route.continue();
    return route.abort();
  });
}

export async function mountBlock(page, rows = []) {
  if (!page.url().includes('/test/fixtures/block.html')) await page.goto('/test/fixtures/block.html');
  const index = await page.evaluate(async (config) => {
    window.hlx = { codeBasePath: '' };
    const block = document.createElement('div');
    block.className = 'content-ai-search';
    config.forEach(([key, value]) => {
      const row = document.createElement('div');
      [key, value].forEach((text) => {
        const cell = document.createElement('div');
        cell.textContent = text;
        row.append(cell);
      });
      block.append(row);
    });
    document.querySelector('main').append(block);
    const moduleUrl = '/blocks/content-ai-search/content-ai-search.js';
    const { default: decorate } = await import(moduleUrl);
    await decorate(block);
    return [...document.querySelectorAll('.content-ai-search')].indexOf(block);
  }, rows);
  return page.locator('.content-ai-search').nth(index);
}

export async function submit(block, query) {
  const input = block.locator('input').first();
  await input.fill(query);
  await input.press('Enter');
}

export async function auditContributions(page, registries) {
  await page.goto('/test/fixtures/block.html');
  await page.evaluate(async (overrides) => {
    const root = '/blocks/content-ai-search';
    const { layoutRegistry } = await import(`${root}/layouts/registry.js`);
    const { themeRegistry } = await import(`${root}/themes/registry.js`);
    const { validateMetadata } = await import(`${root}/core/registry.js`);
    const layouts = overrides?.layouts || layoutRegistry;
    const themes = overrides?.themes || themeRegistry;
    [layouts, themes].forEach((entries) => {
      if (new Set(entries.map((entry) => entry.id)).size !== entries.length) throw new Error('Invalid duplicate IDs');
    });
    const inspect = async (entry, kind) => {
      const response = await fetch(entry.metadataUrl);
      if (!response.ok) throw new Error('Missing metadata');
      const meta = await response.json(); validateMetadata(meta, entry.id, kind);
      const base = new URL('.', entry.metadataUrl);
      const docs = await fetch(new URL('README.md', base));
      if (!docs.ok || !(await docs.text()).trim()) throw new Error('Missing documentation asset');
      const preview = await fetch(new URL(meta.preview, base));
      if (!preview.ok) throw new Error('Missing preview asset');
      const bytes = [...new Uint8Array(await preview.arrayBuffer()).slice(0, 8)];
      if (bytes.join(',') !== '137,80,78,71,13,10,26,10') throw new Error('Invalid preview image');
      const css = await fetch(entry.cssUrl);
      if (!css.ok || !(await css.text()).trim()) throw new Error('Missing stylesheet');
      if (kind === 'layout' && typeof (await entry.load()).mount !== 'function') throw new Error('Missing mount contract');
      return meta;
    };
    const [layoutMeta, themeMeta] = await Promise.all([
      Promise.all(layouts.map((entry) => inspect(entry, 'layout'))),
      Promise.all(themes.map((entry) => inspect(entry, 'theme'))),
    ]);
    const themeMap = new Map(themeMeta.map((meta) => [meta.id, meta]));
    const supports = (theme, id) => theme && (theme.supportedLayouts === '*' || theme.supportedLayouts.includes(id));
    layoutMeta.forEach((meta) => {
      if (!supports(themeMap.get(meta.defaultTheme), meta.id)) throw new Error('Invalid default theme reference');
      if (!supports(themeMap.get('default'), meta.id)) throw new Error('Missing baseline theme support');
    });
  }, registries);
}
