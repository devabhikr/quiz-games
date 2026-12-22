/* Quiz Games service worker: lets the app open with no internet after the first visit.
 * The page: network first, skipping the browser's own cache (so a new version
 * shows the moment it is published), cached copy when offline.
 * Files: cached copy first, refreshed in the background.
 * Caches are shared by every app on devabhikr.github.io, so this one only ever
 * deletes its own old caches (names starting with "quiz-games-"). */
const PREFIX = 'quiz-games-';
const CACHE = PREFIX + 'v4';
const MUSIC = ['calm-harp', 'cartoon-march', 'playful-pizzicato', 'sleepy-music-box', 'sunny-marimba'].map((n) => `./sounds/music/${n}.mp3`);

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(['./', './manifest.webmanifest', './favicon.svg', ...MUSIC])).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith(PREFIX) && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.mode === 'navigate') {
    // Each page (the quiz studio, Cup Shuffle, Spot the Odd One) is kept under its own address.
    const key = url.pathname.endsWith('.html') ? url.pathname : './';
    e.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          const copy = res.clone();
          if (res.ok) caches.open(CACHE).then((c) => c.put(key, copy));
          return res;
        })
        .catch(() => caches.match(key).then((hit) => hit || caches.match('./'))),
    );
    return;
  }
  e.respondWith(
    caches.match(req).then((hit) => {
      const net = fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || net;
    }),
  );
});
