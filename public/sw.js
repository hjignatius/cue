// Hand-written service worker for Cue — offline launch + user-controlled updates.
// No libraries. Bump CACHE on each deploy to trigger the update flow. A new
// worker WAITS after install; it activates only when the page posts SKIP_WAITING
// (a user tap on "Update Cue"), so a live performance is never reloaded — and the
// old cache is evicted only then, so a running session never loses a lazy chunk.

const CACHE = 'cue-v259';

// App shell + icons + the startup check (it must load offline, or a failed
// start is a white screen again). NOT cue-icon-square.svg or
// cue-icon-maskable.svg (sources for the PNGs, unreferenced).
const PRECACHE_URLS = [
  '/',
  '/index.html',
  '/boot-check.js',
  '/manifest.webmanifest',
  '/cue-192.png',
  '/cue-512.png',
  '/cue-maskable-512.png',
  '/apple-touch-icon.png',
  '/favicon-64.png',
  '/cue-icon.svg',
];

// The lazy pdfjs chunk + its worker are hashed assets whose names aren't known
// in this hand-written file, so they are INJECTED AT BUILD TIME by
// scripts/inject-sw-precache.mjs (it rewrites the array literal below using the
// real dist filenames). Precaching them means a PDF song renders with the
// network fully off even if no PDF was ever opened online first — the gig case.
// The array stays empty in dev (fine: runtime cache-fill still covers online use).
const PDF_PRECACHE = [];

// The app itself: the hashed JS and CSS that index.html loads, INJECTED AT
// BUILD TIME like PDF_PRECACHE. Without them Cue opened white offline
// (2026-11-25): they were only cached as a page used them, in the cache of
// the worker running then, so an offline launch after a single visit had
// nothing, and an update that downloaded but wasn't tapped deleted them with
// the old cache when it took over on the next launch. Must-have: an install
// that can't get them fails, and the worker before it carries on.
const APP_PRECACHE = [];

// The app's other code, loaded only when a feature needs it (export, import,
// the QR scanner). Best-effort, like PDF_PRECACHE. Fonts are left out (about
// 2.6 MB, for exported PDFs only): they're cached the first time they're used.
const MORE_PRECACHE = [];

// Fetched past the browser's own cache, so a fresh install never stores an
// index.html from before this release beside this release's code.
const fresh = (urls) => urls.map((u) => new Request(u, { cache: 'reload' }));

self.addEventListener('install', (event) => {
  // No skipWaiting here — an update must wait for the user's tap.
  // PDF assets are best-effort: if a hashed name drifts, addAll would reject the
  // whole precache — so add the shell (must-have) first, then the pdfjs assets
  // in a catch-guarded pass so one stale name can't break offline launch.
  event.waitUntil(caches.open(CACHE).then(async (cache) => {
    await cache.addAll(fresh([...PRECACHE_URLS, ...APP_PRECACHE]));
    for (const extra of [PDF_PRECACHE, MORE_PRECACHE]) {
      if (!extra.length) continue;
      try { await cache.addAll(extra); } catch (e) { /* runtime cache-fill still covers it */ }
    }
  }));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((names) => Promise.all(names.filter((n) => n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim())
  );
});

// SKIP_WAITING is the only path to activating a real update: the page posts it
// on user tap — or silently, when GET_VERSION shows the "update" is this same
// release (Safari reports a fresh worker on update checks when nothing changed).
self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting();
  if (event.data?.type === 'GET_VERSION') event.ports[0]?.postMessage(CACHE);
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;             // never touch writes / auth
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;  // Supabase, YouTube, etc. → network
  if (url.pathname.startsWith('/api/')) return;      // future serverless fns → never cache

  // The privacy and about pages are pages of their own: kept as the shell, one
  // of them would be what Cue opened to offline.
  if (/\.html$/.test(url.pathname) && url.pathname !== '/index.html') return;

  const isNavigation = request.mode === 'navigate'
    || (request.headers.get('accept') || '').includes('text/html');

  if (isNavigation) {
    // Network-first so a fresh index.html wins online; the cached shell serves
    // offline. Covers every SPA route, including /shared/:token, when offline.
    // On a successful online fetch, refresh the cached shell so the NEXT launch
    // (including offline) serves the latest version last seen online — the update
    // lands on next launch, never mid-session, so a running set is undisturbed.
    event.respondWith(
      fetch(request)
        .then((response) => {
          if (response && response.ok) {
            const copy = response.clone();
            caches.open(CACHE).then((cache) => cache.put('/index.html', copy));
          }
          return response;
        })
        .catch(() => caches.match('/index.html', { ignoreVary: true }))
    );
    return;
  }

  // Static assets (hashed JS/CSS, fonts, images): cache-first, then fill the
  // cache on first fetch so one online launch makes everything offline-ready.
  // ignoreVary: the server stamps files "Vary: Origin", and Cue's own script
  // and stylesheet are asked for WITH an Origin (crossorigin), the precache
  // without one, so a strict match missed them and Cue opened offline to
  // nothing (found testing 2026-12-02). A hashed file is the same whoever asks.
  event.respondWith(
    caches.match(request, { ignoreVary: true }).then((cached) => cached || fetch(request).then((response) => {
      // Never keep a web page as a file: a missing file once came back as
      // index.html, and a cached page-for-a-script can't run.
      const page = (response?.headers.get('content-type') || '').includes('text/html');
      if (response && response.ok && response.type === 'basic' && !page) {
        const copy = response.clone();
        caches.open(CACHE).then((cache) => cache.put(request, copy));
      }
      return response;
    }))
  );
});
