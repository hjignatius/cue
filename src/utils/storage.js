import { openDB, unwrap, wrap } from 'idb';
import { sanitizeMetadata } from './songMetadata.js';
import { bookNamed, booksFromSources, removeBookPlan, booksOf, inBook, placeIn } from './books.js';

const DB_NAME    = 'cue-db';
const DB_VERSION = 5;
// The EXPORT format's version, written into backups — deliberately NOT bumped
// with DB_VERSION here. v4 only adds a local cache store; nothing about what a
// backup contains changed, and bumping this would make older Cue refuse files
// it can read perfectly well.
export const SCHEMA_VERSION = 3;

// Singleton — opened once, reused everywhere
let _db = null;

// ANOTHER COPY OF CUE IN THE WAY. An upgrade to the library can't start while an
// older Cue still has it open in another tab or window, and the browser simply
// waits — a blank Cue with no reason given. So both sides say so (DbNotice):
// 'blocked' here, waiting on the other copy; 'blocking' there, the older copy
// asked to step aside. Never a reload without a tap, as with Update Cue.
//
// The browser says 'blocked' only once. Reload a waiting Cue and the new page
// queues behind the old page's request and hears nothing, so a library that
// still hasn't opened after a few seconds says the same thing. Opening it
// normally takes well under one.
const SLOW_OPEN_MS = 4000;
let _dbWait = null;
export const dbWait = () => _dbWait;
function setDbWait(v) {
  if (_dbWait === v) return;
  _dbWait = v;
  window.dispatchEvent(new Event('cue:db-wait'));
}

// Every read and write under way, oldest first, so that one which never ends can
// be told apart and let go (canWrite).
const _going = new Set();
function watch(database) {
  const raw = unwrap(database), start = raw.transaction;
  raw.transaction = (...args) => {
    const tx = start.apply(raw, args);
    const since = Date.now(), over = () => _going.delete(entry);
    const entry = { tx, since };
    _going.add(entry);
    tx.addEventListener('complete', over);
    tx.addEventListener('abort', over);
    return tx;
  };
  return database;
}

// Each Cue open on this device holds a share of this for as long as it is open,
// frozen in the background or not, so they can be counted (canWrite).
const locks = globalThis.navigator?.locks;
const OPEN = 'cue-open';
locks?.request(OPEN, { mode: 'shared' }, () => new Promise(() => {}))?.catch(() => {});
async function otherCues() {
  try { return Math.max(0, (await locks.query()).held.filter(l => l.name === OPEN).length - 1); } catch { return null; }
}

// What every connection answers to.
const manners = {
  blocked() { setDbWait('blocked'); },
  blocking() { setDbWait('blocking'); },
  // The browser dropped the connection: the next use opens another.
  terminated() { _db = null; _going.clear(); },
};

// LEAVING FOR ANOTHER SITE. Safari keeps the page you leave, asleep, and a read
// it had begun stays begun: everything that wants the same part of the library
// afterwards waits for it, with nothing to see in the Cue that is open. Cue
// itself began one as it left, for the ink marks in the Library, so after the
// trip to Google PDFs went in and then the songs, sets and ink never could
// (Howard's iPhone, iPad and Mac, 2026-12-28).
//
// So before it leaves Cue finishes what it is doing, closes the library, and
// asks nothing more of it unless it turns out to be staying.
let _stay = null, _staying = null;
export function backIn() { _staying?.(); _stay = _staying = null; }
function shut() {
  _stay ||= new Promise(done => { _staying = done; });
  for (const g of [..._going]) {
    if (g.tx.mode !== 'readonly') continue;      // a write is let finish
    _going.delete(g);
    wrap(g.tx).done.catch(() => {});
    try { g.tx.abort(); } catch { /* already over */ }
  }
  _db?.close();
  _db = null;
}
export async function letGo(ms = 3000) {
  const until = Date.now() + ms;
  while (_going.size && Date.now() < until) await new Promise(done => setTimeout(done, 50));
  shut();
  // Still here: it never left.
  setTimeout(backIn, 10000);
}
if (typeof window !== 'undefined' && window.addEventListener) {
  window.addEventListener('pagehide', (e) => { if (e.persisted) shut(); });
  window.addEventListener('pageshow', (e) => { if (e.persisted) backIn(); });
}

// Exported so that annotation utilities (annotations.js) can share the same
// connection rather than opening a competing one at a different version.
export async function getDB() {
  if (_stay) await _stay;
  if (!_db) {
    const slow = setTimeout(() => setDbWait('blocked'), SLOW_OPEN_MS);
    _db = watch(await openDB(DB_NAME, DB_VERSION, {
      upgrade(database) {
        if (!database.objectStoreNames.contains('songs')) {
          database.createObjectStore('songs', { keyPath: 'id' });
        }
        if (!database.objectStoreNames.contains('sets')) {
          database.createObjectStore('sets', { keyPath: 'id' });
        }
        // v2: local-only ink annotations, keyed by song ID.
        // Never published; exported only when asked, or in a backup — see annotations.js.
        if (!database.objectStoreNames.contains('annotations')) {
          database.createObjectStore('annotations', { keyPath: 'songId' });
        }
        // v3: raw PDF blobs for pdf-type songs, keyed by song ID. Synced to cloud
        // Storage on publish / pull (see pdfSync.js: upload/downloadPdfBlob).
        if (!database.objectStoreNames.contains('pdfs')) {
          database.createObjectStore('pdfs', { keyPath: 'songId' });
        }
        // v4: the last-loaded content of a shared set, keyed by share token, so
        // a share opens without the network. Purely a cache — it is never a
        // source of truth, never exported, and losing it costs nothing but a
        // round trip.
        if (!database.objectStoreNames.contains('sharedSets')) {
          database.createObjectStore('sharedSets', { keyPath: 'token' });
        }
        // v5: books and the shelves they sit on, one record each, told apart
        // by `kind` (books.js). Backed up with the songs.
        if (!database.objectStoreNames.contains('books')) {
          database.createObjectStore('books', { keyPath: 'id' });
        }
      },
      ...manners,
    }).finally(() => clearTimeout(slow)));
    if (_dbWait === 'blocked') setDbWait(null);
    await migrateFromLocalStorage(_db);
    await runMigrations(_db);
    await migrateBooks(_db);
    // Not awaited: PDFs can be large and Cue shouldn't wait on them to open.
    convertOldPdfs(_db).catch(err => console.warn('[storage] converting old PDFs stopped', err));
  }
  return _db;
}

// One-time migration: copy localStorage songs and sets into IndexedDB.
// The old localStorage keys are left in place but never read again.
async function migrateFromLocalStorage(database) {
  if (localStorage.getItem('cue:idb_migrated')) return;

  try {
    const songsJson = localStorage.getItem('cue:songs');
    if (songsJson) {
      const songs = JSON.parse(songsJson);
      const tx = database.transaction('songs', 'readwrite');
      await Promise.all(songs.map(s => tx.store.put(s)));
      await tx.done;
    }

    const setsJson = localStorage.getItem('cue:setlists');
    if (setsJson) {
      const sets = JSON.parse(setsJson);
      const tx = database.transaction('sets', 'readwrite');
      await Promise.all(sets.map(s => tx.store.put(s)));
      await tx.done;
    }
  } catch (err) {
    console.error('Cue: localStorage migration failed', err);
  }

  localStorage.setItem('cue:idb_migrated', '1');
}

// A2 seed: existing songs (and new text songs) take their pedalActive from the
// user's prior GLOBAL pedal preference (cue_prefs.pedalPaging, default OFF), so
// nobody's behavior changes when the per-song control replaces the global one.
export function seedPedalActive() {
  try {
    const prefs = JSON.parse(localStorage.getItem('cue_prefs') || '{}');
    return prefs.pedalPaging === true;
  } catch {
    return false;
  }
}

// Schema migrations — guarded by cue:schema_version in localStorage.
// Each version block is idempotent: safe to re-run if the version flag is lost.
async function runMigrations(database) {
  const v = parseInt(localStorage.getItem('cue:schema_version') || '0', 10);
  if (v >= SCHEMA_VERSION) return;

  if (v < 2) {
    // v2: add createdAt / updatedAt ISO strings to every record that lacks them.
    const now = new Date().toISOString();

    const songs = await database.getAll('songs');
    if (songs.length) {
      const tx = database.transaction('songs', 'readwrite');
      for (const song of songs) {
        if (!song.createdAt) {
          const t = song.savedAt ? new Date(song.savedAt).toISOString() : now;
          tx.store.put({ ...song, createdAt: t, updatedAt: t });
        }
      }
      await tx.done;
    }

    const sets = await database.getAll('sets');
    if (sets.length) {
      const tx = database.transaction('sets', 'readwrite');
      for (const set of sets) {
        if (!set.createdAt) {
          const t = set.savedAt ? new Date(set.savedAt).toISOString() : now;
          tx.store.put({ ...set, createdAt: t, updatedAt: t });
        }
      }
      await tx.done;
    }
  }

  if (v < 3) {
    // v3: introduce the song `type` discriminator and per-song `pedalActive`.
    // ADDITIVE and IDEMPOTENT — only fills a field that is missing, never
    // overwrites one already set, so a re-run (or a lost version flag) is safe.
    // Existing songs are all 'text'; pedalActive is seeded from the prior global
    // pref so behavior is preserved. Nothing here deletes or rewrites data.
    const seed = seedPedalActive();
    const songs = await database.getAll('songs');
    if (songs.length) {
      const tx = database.transaction('songs', 'readwrite');
      for (const song of songs) {
        const patch = {};
        if (song.type === undefined)        patch.type = 'text';
        if (song.pedalActive === undefined) patch.pedalActive = seed;
        if (Object.keys(patch).length) tx.store.put({ ...song, ...patch });
      }
      await tx.done;
    }
  }

  localStorage.setItem('cue:schema_version', String(SCHEMA_VERSION));
}

// Songs imported from a book before books existed: one book per book file,
// and the songs already in a set or inked are yours (books.js,
// booksFromSources). Once — every import since gives its songs a book.
const BOOKS_MIGRATED = 'cue:books_v1';
async function migrateBooks(database) {
  if (localStorage.getItem(BOOKS_MIGRATED)) return;
  try {
    const [songs, sets, inked] = await Promise.all([
      database.getAll('songs'), database.getAll('sets'), database.getAll('annotations'),
    ]);
    const used = new Set([
      ...sets.flatMap(s => s.songIds || []),
      ...inked.filter(a => a.strokes?.length).map(a => a.songId),
    ]);
    const { books, patches } = booksFromSources(songs, used);
    if (patches.length) {
      const byId = new Map(songs.map(s => [s.id, s]));
      const tx = database.transaction(['songs', 'books'], 'readwrite');
      for (const b of books) tx.objectStore('books').put(b);
      for (const p of patches) tx.objectStore('songs').put({ ...byId.get(p.id), bookId: p.bookId, mine: p.mine });
      await tx.done;
    }
    localStorage.setItem(BOOKS_MIGRATED, '1');
  } catch (err) {
    console.error('Cue: sorting songs into books failed', err);
  }
}

// PDFs saved before they were stored as bytes (see savePdfBlob) are still Blobs,
// the form Mac Safari can lose, so they are rewritten as bytes while they can
// still be read. Only the 'pdfs' store is touched: no song changes, so no set
// reads SEND CHANGES. A PDF that won't read keeps its record and is tried again
// next launch; the flag goes up only once none is left. One at a time, so a big
// library is never all in memory at once.
const PDFS_CONVERTED = 'cue:pdf_bytes_v1';
export async function convertOldPdfs(database) {
  if (localStorage.getItem(PDFS_CONVERTED)) return { converted: 0, failed: 0 };
  let converted = 0, failed = 0;
  for (const songId of await database.getAllKeys('pdfs')) {
    try {
      const rec = await database.get('pdfs', songId);
      if (!rec?.blob || rec.bytes) continue;
      const bytes = await rec.blob.arrayBuffer();
      if (!bytes.byteLength) { failed++; continue; }
      // Read again inside the write: a PDF replaced while the old one was being
      // read must not be overwritten with the old one.
      const tx = database.transaction('pdfs', 'readwrite');
      const now = await tx.store.get(songId);
      const stillOld = now?.blob && !now.bytes;
      if (stillOld) await tx.store.put({ songId, bytes, type: rec.blob.type || 'application/pdf' });
      await tx.done;
      if (stillOld) converted++;
    } catch (err) {
      failed++;
      console.warn('[storage] could not convert a PDF; it stays as it was', songId, err);
    }
  }
  if (!failed) localStorage.setItem(PDFS_CONVERTED, '1');
  return { converted, failed };
}

// ---- Songs ------------------------------------------------------------------

export async function loadSongs() {
  return (await getDB()).getAll('songs');
}

export async function loadSong(id) {
  return (await getDB()).get('songs', id);
}

// createdAt / updatedAt may be passed explicitly when importing backup data so
// that original edit times are preserved rather than reset to import time.
// The KNOWN fields saveSong manages explicitly. Any OTHER field already present
// on the stored row is carried forward untouched (forward-compat: a future
// bundle may persist fields this one doesn't know — never strip them). Note this
// preserves only fields already in STORED data, it does not blanket-accept
// arbitrary caller input, which is why the whitelist shape is kept.
const KNOWN_SONG_FIELDS = new Set([
  'id', 'metadata', 'text', 'createdAt', 'updatedAt',
  'chordStyle', 'previewMode', 'diagramScale', 'chordPrefs', 'displayKey',
  'copiedFrom', 'type', 'pedalActive', 'pdf', 'fullPage', 'embed', 'condensed',
]);

// When a song or PDF was last written: an import in progress mustn't be cut
// short by the reload that renews Google's permission.
let _lastWrite = 0;
export const lastWriteAt = () => _lastWrite;

export async function saveSong({ id, metadata, text, chordStyle, previewMode, diagramScale, chordPrefs, displayKey, createdAt: givenCreatedAt, updatedAt: givenUpdatedAt, copiedFrom, type, pedalActive, pdf, fullPage, embed, condensed, source, bookId, moreBooks, mine, pdfRotate, pdfPageTurns, pdfStops }) {
  const d = await getDB();
  _lastWrite = Date.now();
  const songId = id || crypto.randomUUID();
  const now = new Date().toISOString();
  const existing = id ? await d.get('songs', id) : null;

  // Carry forward any persisted fields this version doesn't recognize.
  const preserved = {};
  if (existing) for (const k in existing) if (!KNOWN_SONG_FIELDS.has(k)) preserved[k] = existing[k];

  const entry = {
    ...preserved,
    id: songId,
    // Here rather than at each importer: this is the one door every song goes
    // through — the editor, .json and backup imports, a share copy, a cloud
    // pull. It also means a song carrying a bad value from before this existed
    // is corrected the next time it is saved.
    metadata: sanitizeMetadata(metadata),
    text,
    createdAt: existing?.createdAt ?? givenCreatedAt ?? now,
    updatedAt: givenUpdatedAt ?? now,
  };
  // Where an imported song came from: { book, page }. Given only when a
  // songbook import creates the song, and deliberately NOT a known field, so
  // every later save (the editor's included, which never passes it) carries it
  // forward through `preserved` above instead of dropping it.
  if (source       !== undefined) entry.source       = source;
  // The book it is in, and whether it is yours (books.js). Like `source`, given
  // by an import or a restore and otherwise carried forward untouched.
  if (bookId       !== undefined) entry.bookId       = bookId;
  // The other books it is in (books.js, booksOf). Named here so a backup restore
  // of a NEW song keeps it: `preserved` only carries fields of a song already saved.
  if (moreBooks    !== undefined) entry.moreBooks    = moreBooks;
  if (mine         !== undefined) entry.mine         = mine;
  // A pdf song's quarter turns clockwise (0/90/180/270) — for a sheet that was
  // scanned upside down or sideways. Given by the editor; otherwise carried
  // forward through `preserved` like `source`.
  if (pdfRotate    !== undefined) entry.pdfRotate    = pdfRotate;
  // Turns for single pages, on top of that (pageTurns.js). Carried the same way.
  if (pdfPageTurns !== undefined) entry.pdfPageTurns = pdfPageTurns;
  // Where the pedal stops on its pages, set by hand (pageStops.js). The same.
  if (pdfStops     !== undefined) entry.pdfStops     = pdfStops;
  if (chordStyle   !== undefined) entry.chordStyle   = chordStyle;
  if (previewMode  !== undefined) entry.previewMode  = previewMode;
  if (diagramScale !== undefined) entry.diagramScale = diagramScale;
  if (chordPrefs   !== undefined) entry.chordPrefs   = chordPrefs;
  if (displayKey   !== undefined) entry.displayKey   = displayKey;
  // copiedFrom provenance — set it, or keep the existing link. Editing a
  // copied song must NOT sever its tie to the shared original (that link is
  // what lets "Follow along with your copy" and Update-from-share find it).
  if (copiedFrom !== undefined)          entry.copiedFrom = copiedFrom;
  else if (existing?.copiedFrom != null) entry.copiedFrom = existing.copiedFrom;
  // type / pedalActive are always present on a saved song: take the caller's
  // value, else keep the existing one, else default (a new song seeds
  // pedalActive from the prior global pref; type defaults to 'text').
  entry.type        = type        ?? existing?.type        ?? 'text';
  entry.pedalActive = pedalActive ?? existing?.pedalActive ?? seedPedalActive();
  // pdf reference (storage-ref placeholder) — set it, keep it, or leave it off.
  if (pdf !== undefined)          entry.pdf = pdf;
  else if (existing?.pdf != null) entry.pdf = existing.pdf;
  // fullPage (scroll vs page mode) — default false (scroll). Preserve on edit.
  entry.fullPage = (fullPage ?? existing?.fullPage) === true;
  // embed — over-lyrics "chords as diagrams" (Imbed). Default false. Preserve.
  entry.embed = (embed ?? existing?.embed) === true;
  // condensed: display the song verbatim (skip section-reference expansion) so a
  // compact, page-fitting source actually prints compact. Set by the Condense tool.
  entry.condensed = (condensed ?? existing?.condensed) === true;

  await d.put('songs', entry);
  return songId;
}

// Tells the Google Drive backup to keep the copy from just before this.
// `n` is how many: more missing than that, and the browser lost them.
const songsDeleted = (n) => globalThis.dispatchEvent?.(new CustomEvent('cue:songs-deleted', { detail: n }));

export async function deleteSong(id) {
  const d = await getDB();
  const tx = d.transaction(['songs', 'pdfs'], 'readwrite');
  tx.objectStore('songs').delete(id);
  tx.objectStore('pdfs').delete(id); // no-op if the song has no stored PDF
  await tx.done;
  songsDeleted(1);
}

// ---- PDF blobs (local-only; keyed by songId) --------------------------------
// Raw PDF bytes for pdf-type songs. Stage 1a keeps these PURELY LOCAL — nothing
// uploads or fetches them (see pdfSync.js). A missing blob is a normal state the
// renderer must handle softly, never a crash.
// In-memory fallback for PDF blobs. Safari Private Browsing (and other restricted
// contexts) can refuse or under-quota IndexedDB writes for a large Blob, which
// would break both publishing (loadPdfBlob returns nothing → "didn't upload") and
// the shared viewer (a downloaded PDF can't be cached → placeholder). Every write
// also lands here, and reads fall back here, so a PDF works for the whole session
// even when IndexedDB won't take it. Session-scoped (lost on reload), which is
// fine — a shared viewer re-downloads, and an owner still has the durable copy
// wherever IndexedDB does work.
const _pdfMemCache = new Map();

// Tells the Google Drive backup its fingerprint of this PDF is out of date.
const pdfChanged = (songId) => globalThis.dispatchEvent?.(new CustomEvent('cue:pdf-changed', { detail: songId }));

// Stored as raw bytes ({ songId, bytes, type }), not as the Blob itself: Mac
// Safari kept the song records of a book import but not their Blobs, so the
// PDFs opened until the next reload (the memory copy) and then were "not
// available on this device". Bytes are stored inline, as text songs are.
// Records written before this hold { songId, blob }; both are read, and
// convertOldPdfs rewrites the old ones.
// Returns true when the PDF is stored for good, false when only in memory.
export async function savePdfBlob(songId, blob) {
  _lastWrite = Date.now();
  _pdfMemCache.set(songId, blob);
  try {
    const bytes = await blob.arrayBuffer();
    await (await getDB()).put('pdfs', { songId, bytes, type: blob.type || 'application/pdf' });
    return true;
  } catch (err) {
    console.warn('[storage] savePdfBlob: IndexedDB write failed; kept in memory', err);
    return false;
  } finally { pdfChanged(songId); }
}
export async function loadPdfBlob(songId) {
  try {
    const rec = await (await getDB()).get('pdfs', songId);
    if (rec?.bytes) return new Blob([rec.bytes], { type: rec.type || 'application/pdf' });
    if (rec?.blob) return rec.blob;
  } catch (err) {
    console.warn('[storage] loadPdfBlob: IndexedDB read failed; trying memory', err);
  }
  return _pdfMemCache.get(songId) ?? null;
}
export async function hasPdfBlob(songId) {
  if (_pdfMemCache.has(songId)) return true;
  try {
    return !!(await (await getDB()).get('pdfs', songId));
  } catch {
    return false;
  }
}
export async function deletePdfBlob(songId) {
  _pdfMemCache.delete(songId);
  pdfChanged(songId);
  try {
    return await (await getDB()).delete('pdfs', songId);
  } catch { /* ignore — nothing durable to delete */ }
}

// ---- PDF blobs in a JSON backup ---------------------------------------------
// The library backup is a single JSON file, so a PDF's binary bytes ride along
// as base64. FileReader (not btoa+spread) so large PDFs don't blow the stack.
function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload  = () => resolve(String(r.result).split(',')[1] || ''); // drop the data: prefix
    r.onerror = reject;
    r.readAsDataURL(blob);
  });
}
function base64ToBlob(base64, mime = 'application/pdf') {
  const bin = atob(base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return new Blob([bytes], { type: mime });
}
// Collect a { songId: base64 } map of every stored PDF among `songs` — for
// embedding in a backup. Songs whose bytes aren't on this device are skipped.
export async function collectPdfBackups(songs) {
  const out = {};
  for (const s of songs) {
    if (s?.type !== 'pdf') continue;
    const blob = await loadPdfBlob(s.id);
    if (blob) out[s.id] = await blobToBase64(blob);
  }
  return out;
}
// Restore one base64 PDF from a backup into the local store under songId.
export async function restorePdfBackup(songId, base64) {
  if (!base64) return;
  await savePdfBlob(songId, base64ToBlob(base64));
}

// Record whether a pdf song's bytes are uploaded to cloud Storage (Stage 1b's
// skip-if-unchanged guard). Written with a DIRECT put — NOT saveSong — so it does
// not bump updatedAt and re-float the set as "locally newer". A false value
// (upload attempted and failed) drives the loud "retry upload" state in the UI;
// a re-import that replaces the bytes must reset this to false.
export async function setPdfUploaded(songId, uploaded) {
  const d = await getDB();
  const song = await d.get('songs', songId);
  if (!song || !song.pdf) return;
  await d.put('songs', { ...song, pdf: { ...song.pdf, uploaded } });
}

// ---- Sets -------------------------------------------------------------------

export async function loadSets() {
  return (await getDB()).getAll('sets');
}

// Any save counts as a modification and bumps updatedAt to now, so editing a
// set's contents (add/remove/reorder songs, rename) re-floats it under the
// "Newest" sort. Edit callers commonly spread `{ ...set }`, which carries the
// stale updatedAt; that value is ignored unless preserveTimestamps is set.
// Backup/restore passes preserveTimestamps: true to keep original edit times.
export async function saveSet({ id, name, songIds, sortMode = 'custom', createdAt: givenCreatedAt, updatedAt: givenUpdatedAt, preserveTimestamps = false, copiedFrom, markUsed = true }) {
  const d   = await getDB();
  const sid = id || crypto.randomUUID();
  const now = new Date().toISOString();
  const existing = id ? await d.get('sets', id) : null;
  const entry = {
    id:      sid,
    name:    name?.trim() || 'Untitled Set',
    songIds: songIds || [],
    sortMode,
    createdAt: existing?.createdAt ?? givenCreatedAt ?? now,
    updatedAt: preserveTimestamps && givenUpdatedAt ? givenUpdatedAt : now,
  };
  // Provenance for a set copied from a shared link (its token) — lets the shared
  // viewer find the local copy and offer Update. Preserved across edits.
  const cf = copiedFrom ?? existing?.copiedFrom;
  if (cf) entry.copiedFrom = cf;
  await d.put('sets', entry);
  // A song from a book you put in a set is one you use: it is yours now. Only
  // the songs this save ADDS — reordering a friend's set, or taking its
  // update, doesn't make its songs yours. An import or a restore passes
  // markUsed: false, since the set came with the songs rather than you
  // choosing them.
  if (markUsed) {
    const had = new Set(existing?.songIds || []);
    await markSongsUsed(entry.songIds.filter(id => !had.has(id)));
  }
  return entry;
}

export async function deleteSet(id) {
  return (await getDB()).delete('sets', id);
}

// Newest local modification time across a set and its member songs, as an ISO
// string ('' when unknown). ISO strings sort chronologically, so a plain sort
// finds the newest. Shared by the publish "stale" dot and the pull staleness
// guard so both judge freshness the same way.
export function newestLocalAt(set, setSongs = []) {
  return [set?.updatedAt, ...setSongs.map(s => s?.updatedAt)]
    .filter(Boolean)
    .sort()
    .at(-1) ?? '';
}

// Published sets whose local copy has changes the cloud has not got.
//
// WHY IT LIVES HERE. Sign-out is in Settings, which knows nothing about sets —
// and the one moment this matters is the moment you hand the baton to another
// device. Reads the same published cache and the same newestLocalAt comparison
// the set rows use, so it can never disagree with the SEND CHANGES they show.
//
// Returns the set names, newest first by nothing in particular — a short list to
// put in a sentence, not a report.
export async function setsWithUnsentChanges() {
  let published = {};
  try { published = JSON.parse(localStorage.getItem('cue:published_sets') || '{}'); } catch { return []; }
  const ids = Object.keys(published);
  if (!ids.length) return [];
  const [sets, songs] = await Promise.all([loadSets(), loadSongs()]);
  const byId = new Map(songs.map((s) => [s.id, s]));
  return sets
    .filter((set) => {
      const publishedAt = published[set.id];
      if (!publishedAt) return false;
      const members = (set.songIds || []).map((id) => byId.get(id)).filter(Boolean);
      return newestLocalAt(set, members) > publishedAt;
    })
    .map((set) => set.name);
}

// Is this one of your published sets, as far as this device knows? The same
// cache the set rows read, refreshed from the cloud when you're signed in.
export function isPublishedSet(setId) {
  if (!setId) return false;
  try { return !!JSON.parse(localStorage.getItem('cue:published_sets') || '{}')[setId]; } catch { return false; }
}

// Per-share viewer state, cleared when the share goes.
//
// ONE PLACE THAT KNOWS THE KEY. The shared-set page writes it and two different
// screens remove bookmarks, so the name lived in whichever file happened to need
// it — which is how a share gets forgotten while its choices quietly outlive it.
export const sharePlayMineKey = (token) => `cue:share_play_mine:${token}`;

export function forgetShareState(token) {
  if (!token) return;
  try { localStorage.removeItem(sharePlayMineKey(token)); } catch { /* private mode */ }
}

// ---- Shared-set cache ------------------------------------------------------
//
// A shared set used to need the network EVERY time it was opened: the bookmark
// held only a token and a name, so at a venue with no signal a set you'd opened
// twenty times was simply gone. Everything else in Cue works offline; this was
// the exception, and it failed at the worst possible moment.
//
// Cache only. The cloud copy is always authoritative — this is what gets shown
// when the cloud can't be reached, clearly labelled as of its date.
const SHARED_CACHE_MAX = 20;

export async function cacheSharedSet(token, data) {
  if (!token || !data) return;
  try {
    const d = await getDB();
    await d.put('sharedSets', { token, data, cachedAt: new Date().toISOString() });
    // Keep it bounded — someone who opens a lot of one-off links shouldn't
    // accumulate them forever. Oldest first.
    const all = await d.getAll('sharedSets');
    if (all.length > SHARED_CACHE_MAX) {
      const stale = all.sort((a, b) => (a.cachedAt || '').localeCompare(b.cachedAt || ''))
                       .slice(0, all.length - SHARED_CACHE_MAX);
      for (const row of stale) await d.delete('sharedSets', row.token);
    }
  } catch (err) {
    console.warn('[storage] could not cache shared set', err);
  }
}

// { data, cachedAt } or null. Never throws — a missing cache is a normal state.
export async function loadCachedSharedSet(token) {
  if (!token) return null;
  try {
    const row = await (await getDB()).get('sharedSets', token);
    return row?.data ? { data: row.data, cachedAt: row.cachedAt } : null;
  } catch {
    return null;
  }
}

export async function clearLibrary() {
  const d = await getDB();
  const tx = d.transaction(['songs', 'sets', 'books'], 'readwrite');
  await Promise.all([tx.objectStore('songs').clear(), tx.objectStore('sets').clear(), tx.objectStore('books').clear()]);
  await tx.done;
  songsDeleted(1e9);
  _usedKnown.clear();
}

// PDFs coming from Google Drive, before the library they belong to is swapped in.
// One for a song that isn't here yet goes straight to its place, where nothing
// looks until its song comes, with a mark beside it saying which PDF it is: a
// load cut short carries on from there. One that would replace a PDF in use is
// held under its fingerprint instead, and copied over in the swap.
//
// They were all held at first, and all copied in the swap: hundreds of MB read
// and written in one step, with no count to show, and an iPad with a big
// library sat at a moving bar until Cue was reopened (2026-12-27).
const LIBRARY = ['songs', 'sets', 'books', 'annotations', 'pdfs'];
const HELD = 'held:', PLACED = 'placed:';
const isSong = (key) => !String(key).startsWith(HELD) && !String(key).startsWith(PLACED);
export async function holdPdf(print, bytes) {
  await (await getDB()).put('pdfs', { songId: HELD + print, bytes, type: 'application/pdf' });
}
export async function heldPdfs() {
  return new Set((await (await getDB()).getAllKeys('pdfs')).filter(k => String(k).startsWith(HELD)).map(k => k.slice(HELD.length)));
}
export const loadHeldPdf = async (print) => (await (await getDB()).get('pdfs', HELD + print))?.bytes;

// Each PDF and its mark in one step, so a mark is never without its PDF.
export async function placePdf(songIds, print, bytes) {
  const tx = (await getDB()).transaction('pdfs', 'readwrite');
  for (const songId of songIds) {
    tx.store.put({ songId, bytes, type: 'application/pdf' });
    tx.store.put({ songId: `${PLACED}${print}:${songId}` });
  }
  await tx.done;
}
// Song id to fingerprint. One with two marks (replaced between two loads cut
// short) can't be told, so it isn't counted and comes again.
export async function placedPdfs() {
  const out = new Map(), twice = new Set();
  for (const k of await (await getDB()).getAllKeys('pdfs')) {
    if (!String(k).startsWith(PLACED)) continue;
    const [print, ...rest] = k.slice(PLACED.length).split(':'), id = rest.join(':');
    if (out.has(id)) twice.add(id);
    out.set(id, print);
  }
  for (const id of twice) out.set(id, null);
  return out;
}

// The load they came for isn't going to happen.
export async function dropHeldPdfs() {
  const placed = [...(await placedPdfs()).keys()];
  const tx = (await getDB()).transaction(['songs', 'pdfs'], 'readwrite');
  const store = tx.objectStore('pdfs');
  for (const id of placed) if (!(await tx.objectStore('songs').getKey(id))) store.delete(id);
  for (const k of await store.getAllKeys()) if (!isSong(k)) store.delete(k);
  await tx.done;
}

// The ids of the songs whose PDF is on this device, without reading the PDFs.
export async function listPdfIds() {
  return (await (await getDB()).getAllKeys('pdfs')).filter(isSong);
}

// Whether the library can be written to. Safari can leave a read unfinished
// (Cue paused in the background, it seems), and every write after it then waits
// for ever, with nothing said: "Putting your library in place…" until Cue was
// reloaded (Howard's Mac, 2026-12-27). Counted in ticks, so time asleep is one.
//
// A read of ours that is in the way is let go, and then it can be. Only reads:
// a write given up is something lost. With nothing of ours in the way, the
// connection itself may be at fault, so a fresh one is tried and kept if it
// works. `stuck` says what was found: `by`, what of ours was in the way, or null;
// `others`, how many more Cues are open here (null if that can't be told);
// `how`, how far the cure got when it failed.
export const patience = { tick: 1000, ticks: 6 };
export const stuck = { at: null, by: null, others: null, how: null, freed: false };
export async function canWrite() {
  const db = await getDB();
  const before = [..._going];
  if (await tryWrite(db)) return true;
  const first = refused;
  const still = before.filter(g => _going.has(g));
  const what = ({ tx, since }) => `${tx.mode === 'readonly' ? 'reading' : 'writing'} ${[...tx.objectStoreNames].join(', ')} for ${Math.round((Date.now() - since) / 1000)} s`;
  Object.assign(stuck, { at: Date.now(), by: still.length ? what(still[0]) : null, others: await otherCues(), how: first, freed: false });
  // As far as the first write: what comes after that is only waiting for it.
  const write = still.findIndex(g => g.tx.mode !== 'readonly');
  const reads = write < 0 ? still : still.slice(0, write);
  for (const g of reads) {
    _going.delete(g);
    wrap(g.tx).done.catch(() => {});
    try { g.tx.abort(); } catch { /* already over */ }
  }
  stuck.freed = (reads.length > 0 && await tryWrite(db)) || (write < 0 && await freshConnection(db));
  return stuck.freed;
}
async function freshConnection(old) {
  const opening = openDB(DB_NAME, DB_VERSION, manners);
  const db = await Promise.race([opening.catch(() => null), new Promise(done => setTimeout(done, patience.tick * patience.ticks, null))]);
  if (!db) { opening.then(late => late.close(), () => {}); stuck.how = 'a new connection didn’t open'; return false; }
  const ok = await tryWrite(db);
  // Used from here on either way: it reads as well as the old one did, and what
  // holds things up may be the old one itself, which only closing lets go of
  // (an iPhone and an iPad, 2026-12-28, where the new one had to wait as well).
  _db = watch(db);
  old.close();
  if (ok || await tryWrite(db)) return true;
  stuck.how = `a new connection had to wait too${refused ? `, ${refused}` : ''}`;
  return false;
}
// Why the last try failed, when it was turned down and not just kept waiting.
let refused = null;
async function tryWrite(db) {
  refused = null;
  let tx;
  try { tx = db.transaction(LIBRARY, 'readwrite'); } catch (err) { refused = err?.name || 'refused'; return false; }
  tx.objectStore('songs').count().catch(() => {});
  let timer = null;
  const late = new Promise(done => {
    let n = 0;
    timer = setInterval(() => { if (++n >= patience.ticks) done(false); }, patience.tick);
  });
  const ok = await Promise.race([tx.done.then(() => true, (err) => { refused = err?.name || 'refused'; return false; }), late]);
  clearInterval(timer);
  // Out of the queue, so what comes after it isn't held up by it as well.
  if (!ok) { const why = refused; try { tx.abort(); } catch { /* already over */ } refused = why; }
  return ok;
}

// The whole library changed for another in ONE step (driveSync.js): either all
// of it is there afterwards or none of it is, and the old one stands. Records go
// in exactly as given, dates and all. `pdfs` is a Map of song id to the bytes of
// each PDF that is new here; one already here for a song that stays is left be,
// unless it is named in `dropPdfs`.
export async function replaceLibrary({ songs, sets, books, annotations, pdfs = new Map(), held = new Map(), dropPdfs = [] }) {
  const d = await getDB();
  const havePdfs = await d.getAllKeys('pdfs');
  const stay = new Set(songs.map(s => s.id));
  const drop = new Set(dropPdfs);
  const tx = d.transaction(LIBRARY, 'readwrite');
  const all = [];
  try {
    // Asked for together and waited for once, so nothing can come between them.
    const asked = { push: (p) => { p.catch(() => {}); all.push(p); } };
    for (const [name, rows] of [['songs', songs], ['sets', sets], ['books', books], ['annotations', annotations]]) {
      const store = tx.objectStore(name);
      asked.push(store.clear());
      for (const row of rows) asked.push(store.put(row));
    }
    const store = tx.objectStore('pdfs');
    // One at a time, each from its held copy (`held`: song id to fingerprint).
    for (const [songId, print] of held) {
      const rec = await store.get(HELD + print);
      if (!rec) throw new Error('A PDF that had arrived is missing.');
      await store.put({ ...rec, songId });
    }
    for (const id of havePdfs) if (!stay.has(id) || drop.has(id)) asked.push(store.delete(id));
    for (const [songId, bytes] of pdfs) asked.push(store.put({ songId, bytes, type: 'application/pdf' }));
    await Promise.all([...all, tx.done]);
  } catch (err) {
    try { tx.abort(); } catch { /* already over */ }
    await tx.done.catch(() => {});
    throw err;
  }
  _usedKnown.clear();
  _pdfMemCache.clear();
}

// ---- Books and shelves -----------------------------------------------------
// The records (books.js says what they are). Marking a song used is a DIRECT
// put, not saveSong: it must not bump updatedAt, or every song put in a
// published set would make that set read SEND CHANGES.

export async function loadBooks() {
  return (await getDB()).getAll('books');
}

export async function saveBookRecord(record) {
  const entry = { createdAt: new Date().toISOString(), ...record, id: record.id || crypto.randomUUID() };
  await (await getDB()).put('books', entry);
  return entry;
}

// Songs already known to be yours, or not from a book, so ink — saved stroke by
// stroke — doesn't read the song back every time.
const _usedKnown = new Set();

// The songs among `ids` that are in a book and not yet yours become yours.
// Returns how many changed.
export async function markSongsUsed(ids = []) {
  const todo = [...new Set(ids)].filter(id => id && !_usedKnown.has(id));
  if (!todo.length) return 0;
  const d = await getDB();
  const tx = d.transaction('songs', 'readwrite');
  let changed = 0;
  for (const id of todo) {
    const song = await tx.store.get(id);
    if (!song) continue;
    _usedKnown.add(id);
    if (song.bookId && song.mine !== true) { await tx.store.put({ ...song, mine: true }); changed++; }
  }
  await tx.done;
  return changed;
}

// Your choice, from a book song's ⋮ in the Library: one of My songs, or not.
// Like markSongsUsed, a direct put that leaves its edit time alone.
export async function setSongMine(id, mine) {
  const d = await getDB();
  const song = await d.get('songs', id);
  if (!song?.bookId) return;
  await d.put('songs', { ...song, mine });
  if (mine) _usedKnown.add(id); else _usedKnown.delete(id);
}

// A book made by an import, from BookChoice's bookChoice(): { name, shelfId,
// newShelf } — newShelf is the name of a shelf to make for it — or { bookId },
// one already there. Returns its id.
export async function saveBookChoice(book, file = null) {
  if (book.bookId) return book.bookId;
  // A book by this name is the book, so songs picked out of a songbook a few at
  // a time gather in one. It keeps its shelf, or takes the one chosen if it has none.
  const same = bookNamed(await loadBooks(), book.name);
  if (same?.shelfId || (same && !book.newShelf && !book.shelfId)) return same.id;
  const shelfId = book.newShelf ? (await saveBookRecord({ kind: 'shelf', name: book.newShelf })).id : book.shelfId;
  if (same) return (await saveBookRecord({ ...same, shelfId })).id;
  return (await saveBookRecord({ kind: 'book', name: book.name, shelfId: shelfId || null, file })).id;
}

// Add to Book (books.js, addToBookPlan): the songs as the plan has them, put
// straight in. Like setSongMine, it leaves their edit time alone — which books
// a song is in is not an edit, and must not read as changes to send.
export async function putSongsInBooks(patches = []) {
  if (!patches.length) return;
  const d = await getDB();
  const tx = d.transaction('songs', 'readwrite');
  for (const p of patches) {
    const song = await tx.store.get(p.id);
    if (!song) continue;
    const next = placeIn(song, booksOf(p));
    if (p.mine !== undefined) next.mine = p.mine; else delete next.mine;
    await tx.store.put(next);
    if (next.mine) _usedKnown.add(p.id); else _usedKnown.delete(p.id);
  }
  await tx.done;
}

// One book into another: every song of `fromId` moves to `intoId`, used or
// not, and `fromId` is gone. Returns the number of songs moved.
export async function mergeBooks(fromId, intoId) {
  if (!fromId || !intoId || fromId === intoId) return 0;
  const d = await getDB();
  const tx = d.transaction(['songs', 'books'], 'readwrite');
  let moved = 0;
  for (const song of await tx.objectStore('songs').getAll()) {
    if (inBook(song, fromId)) { tx.objectStore('songs').put(placeIn(song, booksOf(song).map(id => (id === fromId ? intoId : id)))); moved++; }
  }
  tx.objectStore('books').delete(fromId);
  await tx.done;
  return moved;
}

// A book away: its songs you never used go (with their PDFs), the ones you did
// stay, as My songs, and the ones in another book stay in that one. Returns
// { removed, kept } counts.
export async function removeBook(bookId) {
  const d = await getDB();
  const songs = await d.getAll('songs');
  const { remove, keep } = removeBookPlan(bookId, songs);
  const byId = new Map(songs.map(s => [s.id, s]));
  const tx = d.transaction(['songs', 'pdfs', 'annotations', 'books'], 'readwrite');
  for (const id of remove) {
    tx.objectStore('songs').delete(id);
    tx.objectStore('pdfs').delete(id);
    tx.objectStore('annotations').delete(id);
  }
  for (const id of keep) {
    const song = byId.get(id);
    tx.objectStore('songs').put(placeIn(song, booksOf(song).filter(b => b !== bookId)));
  }
  tx.objectStore('books').delete(bookId);
  await tx.done;
  if (remove.length) songsDeleted(remove.length);
  for (const id of remove) _pdfMemCache.delete(id);
  return { removed: remove.length, kept: keep.length };
}

// Books left with no songs go: Cue makes a book only to put songs in it, so one
// whose last song was deleted is of no use. Run after songs are deleted and
// once as Cue opens, never during an import (which makes its book before the
// songs). Shelves stay, even empty. Returns how many books went.
export async function dropEmptyBooks() {
  const d = await getDB();
  const used = new Set((await d.getAll('songs')).flatMap(booksOf));
  const tx = d.transaction('books', 'readwrite');
  let dropped = 0;
  for (const r of await tx.store.getAll()) {
    if (r.kind === 'book' && !used.has(r.id)) { await tx.store.delete(r.id); dropped++; }
  }
  await tx.done;
  return dropped;
}

// A shelf away: its books stay, on no shelf. Never a song.
export async function removeShelf(shelfId) {
  const d = await getDB();
  const tx = d.transaction('books', 'readwrite');
  for (const r of await tx.store.getAll()) {
    if (r.kind === 'book' && r.shelfId === shelfId) await tx.store.put({ ...r, shelfId: null });
  }
  await tx.store.delete(shelfId);
  await tx.done;
}

// Re-id a locally stored song: rewrite it under a new id, remap every set that
// references the old id, move its annotation record, and delete the old row.
// Copied/imported songs can carry an id that belongs to another user's cloud
// row; publishing then upsert-collides into an UPDATE the songs RLS policy
// rejects. Re-id'ing to a fresh (locally owned) id fixes that. All fields are
// preserved verbatim (including copiedFrom provenance); timestamps are untouched
// so this mechanical fix doesn't re-float the set under "Newest".
export async function reidSong(oldId, newId) {
  const d = await getDB();
  const song = await d.get('songs', oldId);
  if (!song) return;
  const tx    = d.transaction(['songs', 'sets', 'annotations', 'pdfs'], 'readwrite');
  const songs = tx.objectStore('songs');
  const sets  = tx.objectStore('sets');
  const anns  = tx.objectStore('annotations');
  const pdfs  = tx.objectStore('pdfs');
  // A re-id changes the songId, hence the Storage path ({owner}/{songId}.pdf), so
  // any prior upload no longer backs this song — reset pdf.uploaded to force a
  // re-upload on the next publish. The local blob is moved below.
  const movedPdf = song.pdf ? { ...song.pdf, uploaded: false } : song.pdf;
  songs.put({ ...song, id: newId, ...(song.pdf ? { pdf: movedPdf } : {}) });
  songs.delete(oldId);
  for (const s of await sets.getAll()) {
    if (s.songIds?.includes(oldId)) {
      sets.put({ ...s, songIds: s.songIds.map(id => (id === oldId ? newId : id)) });
    }
  }
  const ann = await anns.get(oldId);
  if (ann) { anns.put({ ...ann, songId: newId }); anns.delete(oldId); }
  const pdf = await pdfs.get(oldId);
  if (pdf) { pdfs.put({ ...pdf, songId: newId }); pdfs.delete(oldId); }
  await tx.done;
}

export async function removeSongFromAllSets(songId) {
  const d    = await getDB();
  const sets = await d.getAll('sets');
  const now  = new Date().toISOString();
  await Promise.all(
    sets
      .filter(s => s.songIds.includes(songId))
      .map(s => d.put('sets', { ...s, songIds: s.songIds.filter(id => id !== songId), updatedAt: now }))
  );
}

// ---- Draft (stays in localStorage — tiny, written on every keystroke) -------

const DRAFT_KEY = 'cue:draft';

export function loadDraft() {
  try { return JSON.parse(localStorage.getItem(DRAFT_KEY)); } catch { return null; }
}

export function saveDraft(draft) {
  localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
}

export function clearDraft() {
  localStorage.removeItem(DRAFT_KEY);
}
