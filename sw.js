// Guarda o jogo no aparelho: com internet pega sempre a versão nova; sem internet usa a guardada.
const NAME = 'reta-final-v3';
const FILES = ["./", "index.html", "manifest.webmanifest", "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png", "css/style.css", "fonts/barlow-condensed-latin-700-normal.woff2", "fonts/barlow-condensed-latin-800-italic.woff2", "fonts/barlow-latin-500-normal.woff2", "fonts/barlow-latin-700-normal.woff2", "js/audio.js", "js/data.js", "js/fx.js", "js/ghost.js", "js/hud.js", "js/input.js", "js/layout.js", "js/main.js", "js/mesh.js", "js/net.js", "js/room.js", "js/missions.js", "js/models.js", "js/music.js", "js/pad.js", "js/radio.js", "js/replay.js", "js/skills.js", "js/career.js", "js/sim.js", "js/store.js", "js/themes.js", "js/tilt.js", "js/track.js", "js/world.js", "vendor/LICENSE", "vendor/peerjs.min.js", "vendor/qrcode.js", "vendor/three.core.min.js", "vendor/three.module.min.js"];
self.addEventListener('install', (e) => e.waitUntil(caches.open(NAME).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys().then((k) => Promise.all(k.filter((n) => n.startsWith('reta-final-') && n !== NAME).map((n) => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) { const k = r.clone(); e.waitUntil(caches.open(NAME).then((c) => c.put(e.request, k))); } return r; }).catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || (e.request.mode === 'navigate' ? caches.match("./") : null)).then((r) => r || Response.error())));
});
