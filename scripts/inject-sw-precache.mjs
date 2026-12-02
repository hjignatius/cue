// Post-build: inject the hashed asset filenames into dist/sw.js: the app's
// own JS/CSS (APP_PRECACHE, must-have), its lazy chunks (MORE_PRECACHE) and
// the pdfjs chunk + worker (PDF_PRECACHE).
//
// The service worker is a hand-written file copied verbatim into dist, so it
// can't know Vite's content-hashed asset names. This resolves them from the
// actual build output and rewrites the `const PDF_PRECACHE = [];` placeholder,
// so those assets are precached at SW install and a PDF renders fully offline.
// (Not a CDN, not a static guess — the real dist filenames.)

import { readdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const dist = 'dist';
const assetsDir = join(dist, 'assets');
const swPath = join(dist, 'sw.js');

if (!existsSync(swPath)) {
  console.error('[inject-sw-precache] dist/sw.js not found — did vite build run?');
  process.exit(1);
}
if (!existsSync(assetsDir)) {
  console.error('[inject-sw-precache] dist/assets not found');
  process.exit(1);
}

// The pdfjs library chunk (pdf-<hash>.js) and its worker (pdf.worker.min-<hash>.mjs).
const files = readdirSync(assetsDir);
const pdfAssets = files.filter(f =>
  /^pdf-[^/]+\.js$/.test(f) || /^pdf\.worker\.min-[^/]+\.mjs$/.test(f)
);

if (pdfAssets.length === 0) {
  console.warn('[inject-sw-precache] no pdfjs assets found — leaving PDF_PRECACHE empty');
}

const urls = pdfAssets.map(f => `/assets/${f}`);

// The app: every /assets/ file index.html loads (entry JS, its preloads, CSS).
// Without these an offline launch is a white screen, so none found is an error.
const html = readFileSync(join(dist, 'index.html'), 'utf8');
const appUrls = [...new Set([...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map(m => m[1]))];
if (!appUrls.length) {
  console.error('[inject-sw-precache] index.html loads no /assets/ files: nothing to precache');
  process.exit(1);
}
for (const u of appUrls) {
  if (!existsSync(join(dist, u))) { console.error(`[inject-sw-precache] ${u} is in index.html but not in dist`); process.exit(1); }
}

// The rest of the app's code (lazy chunks), not fonts or pictures.
const taken = new Set([...urls, ...appUrls]);
const moreUrls = files
  .filter(f => /\.(js|mjs|css)$/.test(f))
  .map(f => `/assets/${f}`)
  .filter(u => !taken.has(u));

let sw = readFileSync(swPath, 'utf8');
for (const [name, list] of [['PDF_PRECACHE', urls], ['APP_PRECACHE', appUrls], ['MORE_PRECACHE', moreUrls]]) {
  const placeholder = `const ${name} = [];`;
  if (!sw.includes(placeholder)) {
    console.error(`[inject-sw-precache] placeholder "${placeholder}" not found in dist/sw.js`);
    process.exit(1);
  }
  sw = sw.replace(placeholder, `const ${name} = ${JSON.stringify(list)};`);
  console.log(`[inject-sw-precache] ${name}: ${list.length} file(s)`);
  for (const u of list) console.log('  ' + u);
}
writeFileSync(swPath, sw);
