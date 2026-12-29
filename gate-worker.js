// Only the password form, exactly as published. Never store a rendered DOM,
// password, unlocked application, or responses from other Pages projects.
const scope = new URL(self.registration.scope);
const prefix = 'sidewalk-v2-login-';
const build = '7a6f5d3d8749b6d8510e8ec57a7a1b2b8ef4a43172a94e11b997bec546cc0b5f';
const cacheName = prefix + build;
function entry(href) {
  const url = new URL(href);
  if (url.origin !== scope.origin ||
      (url.pathname !== scope.pathname && url.pathname !== scope.pathname+'index.html') ||
      (url.search && !/^\?v=[\da-f]{7,40}$/i.test(url.search))) return;
  url.hash = '';
  return url.href;
}
self.addEventListener('install', event => event.waitUntil(self.skipWaiting()));
self.addEventListener('activate', event => event.waitUntil((async () => {
  await self.clients.claim();
  const keys = await caches.keys();
  await Promise.all(keys.filter(k => k.startsWith(prefix) && k !== cacheName).map(k => caches.delete(k)));
})()));
// On first visit reuse the browser's HTTP cache. An exact digest check also
// excludes captive portal responses, redirects and older CDN versions.
self.addEventListener('message', event => {
  if (event.data !== 'remember-login' || !event.source?.url) return;
  const url = entry(event.source.url);
  if (!url) return;
  event.waitUntil((async () => {
    const cache = await caches.open(cacheName);
    if (await cache.match(url)) return;
    const response = await fetch(url, {cache:'force-cache', credentials:'omit', redirect:'error'});
    if (!response.ok) return;
    const hash = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
    if (Array.from(new Uint8Array(hash), b => b.toString(16).padStart(2,'0')).join('') !== build) return;
    await cache.put(url, response);
    // Retain the canonical link and at most one versioned link.
    for (const key of await cache.keys()) {
      if (key.url !== url && new URL(key.url).search) await cache.delete(key);
    }
  })().catch(()=>{}));
});
// A new version link always goes to the network. Browser worker updates are
// independent of this handler, and a new release invalidates the previous cache.
self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET' || req.mode !== 'navigate') return;
  const url = entry(req.url);
  if (!url || req.cache === 'no-store') return;
  event.respondWith(caches.match(url,{cacheName}).catch(()=>null).then(hit => hit || fetch(req)));
});
