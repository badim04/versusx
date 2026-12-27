// Keeps the app on the phone, so it opens on a weak line (or none) and a game's table never has to be downloaded twice.
// The page itself is always asked for first, so a new version shows up as soon as the line allows. Nothing about a player,
// a match or money is kept here: that all travels over the live connection to the game server.
const PAGE = 'cbm-page-1', FILES = 'cbm-files-1', SOFT = 'cbm-soft-1', HOME = new URL('./', self.location).href;
const keep = async (name, req, res, max) => {
  if (!res || !(res.ok || res.type === 'opaque')) return;
  const c = await caches.open(name);
  await c.put(req, res);
  if (max) { const all = await c.keys(); for (const k of all.slice(0, Math.max(0, all.length - max))) await c.delete(k); }
};
self.addEventListener('install', (e) => { self.skipWaiting(); e.waitUntil(fetch(HOME, { cache: 'no-cache' }).then((r) => keep(PAGE, HOME, r)).catch(() => {})); });
self.addEventListener('activate', (e) => e.waitUntil((async () => {
  for (const k of await caches.keys()) if (k.startsWith('cbm-') && ![PAGE, FILES, SOFT].includes(k)) await caches.delete(k);
  await self.clients.claim();
})()));
// files the page had already loaded before this was running
self.addEventListener('message', (e) => e.waitUntil(Promise.all((e.data?.keep || []).slice(0, 60).map(async (u) => {
  if (await caches.match(u)) return;
  await fetch(u).then((r) => keep(u.includes('/versusx/b/') ? FILES : SOFT, u, r)).catch(() => {});
}))));
self.addEventListener('fetch', (e) => {
  const req = e.request, url = new URL(req.url);
  if (req.method !== 'GET') return;
  const own = url.origin === self.location.origin;
  if (req.mode === 'navigate' && own) {
    e.respondWith((async () => {
      const live = fetch(req).then((r) => { if (r.ok && (r.headers.get('content-type') || '').includes('html') && new URL(r.url).href.split('?')[0] === HOME) e.waitUntil(keep(PAGE, HOME, r.clone())); return r; });
      e.waitUntil(live.catch(() => {}));
      const kept = await caches.match(HOME);
      if (!kept) return live;
      return Promise.race([live.catch(() => kept), new Promise((r) => setTimeout(() => r(kept), 2500))]); // too slow: open what we have
    })());
  } else if (own && url.pathname.startsWith('/versusx/b/')) { // the name changes whenever the contents do: kept for good
    e.respondWith(caches.match(req).then((hit) => hit || fetch(req).then((r) => { if (r.ok) e.waitUntil(keep(FILES, req, r.clone(), 120)); return r; })));
  } else if ((own && /\.(js|svg|png|jpe?g|webp|webmanifest|woff2?)$/.test(url.pathname) && !/\/sw\.js$/.test(url.pathname)) || /^fonts\.(googleapis|gstatic)\.com$/.test(url.hostname)) {
    e.respondWith(caches.match(req).then((hit) => { // what we have now, and a fresh copy for next time
      const live = fetch(req).then((r) => { e.waitUntil(keep(SOFT, req, r.clone(), 120)); return r; });
      if (!hit) return live;
      e.waitUntil(live.catch(() => {}));
      return hit;
    }));
  }
});
