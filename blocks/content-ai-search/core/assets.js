const documents = new WeakMap();

/** Deduplicate readiness, not just link presence. Failed loads never count as success. */
export function loadStylesheet(value) {
  const url = new URL(value, document.baseURI).href;
  if (!documents.has(document)) documents.set(document, new Map());
  const cache = documents.get(document);
  if (cache.has(url)) return cache.get(url);
  const promise = new Promise((resolve, reject) => {
    let link = [...document.querySelectorAll('link[rel="stylesheet"]')].find((item) => item.href === url);
    if (link?.sheet) { resolve(); return; }
    const owned = !link;
    if (!link) { link = document.createElement('link'); link.rel = 'stylesheet'; link.href = url; }
    let timer;
    let loaded;
    let failed;
    function clean() {
      clearTimeout(timer);
      link.removeEventListener('load', loaded);
      link.removeEventListener('error', failed);
    }
    loaded = () => { clean(); resolve(); };
    failed = () => { clean(); if (owned) link.remove(); reject(new Error('Design stylesheet unavailable')); };
    timer = setTimeout(failed, 10000);
    link.addEventListener('load', loaded, { once: true });
    link.addEventListener('error', failed, { once: true });
    if (owned) document.head.append(link);
  });
  cache.set(url, promise);
  promise.catch(() => { if (cache.get(url) === promise) cache.delete(url); });
  return promise;
}
