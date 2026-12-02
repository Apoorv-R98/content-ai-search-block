export const themeRegistry = Object.freeze([Object.freeze({
  id: 'default',
  metadataUrl: new URL('./default/metadata.json', import.meta.url).href,
  cssUrl: new URL('./default/theme.css', import.meta.url).href,
}), Object.freeze({
  id: 'clean',
  metadataUrl: new URL('./clean/metadata.json', import.meta.url).href,
  cssUrl: new URL('./clean/theme.css', import.meta.url).href,
})]);
