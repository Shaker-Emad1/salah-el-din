// صلاح الدين - service worker. Everything the game needs is cached on the
// first visit, so it opens and plays with no network at all.
const VERSION = 'salah-v11';
const SHELL = [
  "index.html",
  "manifest.webmanifest",
  "css/style.css",
  "assets/fonts/cairo-arabic.woff2",
  "assets/fonts/cairo-latin.woff2",
  "assets/fonts/aref-arabic.woff2",
  "src/artsprites.js",
  "src/art.js",
  "src/audio.js",
  "src/buildings_draw.js",
  "src/game.js",
  "src/main.js",
  "src/net.js",
  "src/render.js",
  "src/sprites.js",
  "src/ui.js",
  "src/util.js",
  "assets/sprites/01-castle-gate.webp",
  "assets/sprites/02-barracks.webp",
  "assets/sprites/03-farm-saqiya.webp",
  "assets/sprites/04-villager-house.webp",
  "assets/sprites/05-villager.webp",
  "assets/sprites/06-spearman.webp",
  "assets/sprites/07-archer.webp",
  "assets/sprites/08-porter.webp",
  "assets/sprites/09-villager-woman.webp",
  "assets/sprites/10-keep.webp",
  "assets/sprites/archer-attack.png",
  "assets/sprites/archer-spec.json",
  "assets/sprites/archer-walk.png",
  "assets/sprites/atlas.json",
  "assets/sprites/eu1-gatehouse.webp",
  "assets/sprites/eu2-barracks.webp",
  "assets/sprites/eu3-house.webp",
  "assets/sprites/eu4-wall-v2.webp",
  "assets/sprites/sc1-palm.webp",
  "assets/sprites/sc2-young-palms.webp",
  "assets/sprites/sc3-rock-cluster.webp",
  "assets/sprites/sc4-boulder.webp",
  "assets/sprites/sc5-dry-shrub.webp",
  "assets/sprites/spearman-attack.png",
  "assets/sprites/spearman-spec.json",
  "assets/sprites/spearman-walk.png",
  "assets/sprites/villager-walk.png",
  "assets/sprites/w1-wall-intact.webp",
  "assets/sprites/w2-wall-cracked.webp",
  "assets/sprites/w3-wall-breached.webp",
  "assets/sprites/w4-wall-rubble.webp",
  "assets/sprites/w5-gate-damaged.webp",
  "assets/tex_dirt.jpg",
  "assets/tex_grass.jpg",
  "assets/tex_roof.jpg",
  "assets/tex_stone.jpg",
  "assets/tex_water.jpg",
  "icons/apple-touch-icon.png",
  "icons/icon-192.png",
  "icons/icon-512.png",
  "icons/maskable-512.png"
];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    // add one by one: a single missing file must not fail the whole install
    await Promise.all(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' })).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin && !/fonts\.(googleapis|gstatic)\.com$/.test(url.host)) return;
  e.respondWith((async () => {
    // a page load goes to the network first: otherwise a fresh publish sits behind
    // the cached shell and the player keeps seeing last week's build
    if (req.mode === 'navigate') {
      try {
        const r = await fetch(req);
        if (r && r.ok) { caches.open(VERSION).then((c) => c.put(req, r.clone())); return r; }
      } catch (err) {
        const shell = await caches.match('index.html');
        if (shell) return shell;
        throw err;
      }
    }
    const hit = await caches.match(req);
    if (hit) {
      // refresh in the background, but serve the cached copy first: instant start
      fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) caches.open(VERSION).then((c) => c.put(req, r.clone())); }).catch(() => {});
      return hit;
    }
    try {
      const r = await fetch(req);
      if (r && (r.ok || r.type === 'opaque')) caches.open(VERSION).then((c) => c.put(req, r.clone()));
      return r;
    } catch (err) {
      if (req.mode === 'navigate') {
        const shell = await caches.match('index.html');
        if (shell) return shell;
      }
      throw err;
    }
  })());
});
