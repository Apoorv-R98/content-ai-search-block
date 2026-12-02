export const layoutRegistry = Object.freeze([Object.freeze({
  id: 'default',
  metadataUrl: new URL('./default/metadata.json', import.meta.url).href,
  cssUrl: new URL('./default/layout.css', import.meta.url).href,
  load: () => import('./default/index.js'),
}), Object.freeze({
  id: 'answer-first',
  metadataUrl: new URL('./answer-first/metadata.json', import.meta.url).href,
  cssUrl: new URL('./answer-first/layout.css', import.meta.url).href,
  load: () => import('./answer-first/index.js'),
})]);
