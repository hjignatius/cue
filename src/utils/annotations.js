// ANNOTATION STORAGE — ink strokes keyed by song ID.
//
// Data lives exclusively in the 'annotations' IndexedDB store, and leaves the
// device only when its owner says so:
//   - a full backup always carries it (loadAllAnnotations)
//   - a song or set .json, and a PDF song exported as PDF, carry it when
//     "Include my ink" is ticked for that export (inkFor)
//   - publishing never does: publishSet / getSharedSet (cloud.js) serialise song
//     objects from the 'songs' store, which has no annotation key
//
// Do not add annotation data to song objects. Keep this store separate.

import { getDB, markSongsUsed } from './storage.js';

// ---------------------------------------------------------------------------
// Write queue — one promise chain per song.
//
// Ordering: every enqueue() call chains onto the existing tail promise so
// writes execute strictly in call order; a slow earlier write can never
// overwrite a faster later one.
//
// Coalescing: if a write is queued but has not yet started, subsequent
// enqueue() calls for the same song only update the payload slot — they do
// not add another link to the chain. The single queued write reads the
// latest payload when it actually runs, so rapid undo / stroke / clear
// sequences collapse to one idb operation instead of stacking N.
//
// Deletes route through the same queue (DELETE sentinel) so a delete that
// races an in-flight save always wins if it was enqueued later.
// ---------------------------------------------------------------------------

const writeQueues   = new Map(); // songId → tail of promise chain
const pendingPayload = new Map(); // songId → strokes[] | DELETE (latest staged)
const hasPending    = new Map(); // songId → bool (write queued, not yet started)

const DELETE = Symbol('delete');

function enqueue(songId, payload) {
  // Always update the payload slot so the next write picks up the latest.
  pendingPayload.set(songId, payload);

  if (hasPending.get(songId)) {
    // A write is already waiting in the chain. It will read the updated
    // payload when it runs — no need to add another chain link.
    return;
  }

  hasPending.set(songId, true);
  const chain = writeQueues.get(songId) ?? Promise.resolve();

  writeQueues.set(songId, chain.then(async () => {
    // Transition: pending → running. New enqueues after this point will
    // chain a fresh write rather than coalescing into this one.
    hasPending.set(songId, false);

    const p = pendingPayload.get(songId);
    pendingPayload.delete(songId);
    if (p === undefined) return;

    try {
      const db = await getDB();
      if (p === DELETE) {
        await db.delete('annotations', songId);
      } else {
        await db.put('annotations', {
          songId,
          strokes:   p,
          updatedAt: new Date().toISOString(),
        });
      }
    } catch (err) {
      // Swallow so one failed write does not wedge the queue for this song.
      console.error('[annotations] write error:', err);
    }
  }));
}

// Returns the tail promise of the write queue for a song. Resolves once all
// writes enqueued up to this point have completed (or errored). Call on
// unmount / visibilitychange so fast exits do not drop the last mutation.
export function flushAnnotationQueue(songId) {
  return writeQueues.get(songId) ?? Promise.resolve();
}

// Every song's queue at once, for a reader that must not see a stale answer.
//
// WHY A READER NEEDS THIS. Ink is written through a queue, so drawing a stroke
// and asking "which songs have ink?" a moment later can race: the canvas has
// unmounted and started its write, and the query runs before it lands. The
// Library's ink badge is exactly that reader — it refreshes when you come back
// from Present, which is the instant the last write is still in flight.
export function flushAllAnnotationQueues() {
  return Promise.allSettled([...writeQueues.values()]);
}

// Load the annotation record for a song. Returns null if none exists.
export async function loadAnnotation(songId) {
  if (!songId) return null;
  return (await getDB()).get('annotations', songId);
}

// Enqueue a full strokes-array write for a song. Synchronous — the actual
// idb operation runs in the background queue.
// strokes: Array<{ id, color, width, tool, captureWidth, points: [{nx, y}] }>
export function saveAnnotation(songId, strokes) {
  if (!songId) return;
  enqueue(songId, strokes);
  // Ink on a song from a book makes it yours (books.js).
  if (strokes?.length) markSongsUsed([songId]).catch(() => { /* stays in its book */ });
}

// Enqueue a delete for a song through the same queue as saveAnnotation so
// ordering is guaranteed regardless of which call site triggers the delete.
export function deleteAnnotation(songId) {
  if (!songId) return;
  enqueue(songId, DELETE);
}

// FULL BACKUPS — the one export that always carries ink. It stays out of
// publishing, because it is yours; a backup is yours too, and
// without it deleting the home-screen app (iOS wipes its storage) took every
// drawing with it. Records go as stored, keyed by song id: a backup restores
// songs under their own ids, so the ink lands back on the song it was drawn on.
export async function loadAllAnnotations() {
  await flushAllAnnotationQueues();
  return (await (await getDB()).getAll('annotations')).filter(a => a.strokes?.length);
}

// Written directly, not through saveAnnotation: a restore must not mark songs as
// used (the backup already says which are yours). 'replace' takes the backup's
// ink; 'merge' keeps this device's unless the backup's was drawn later.
export async function restoreAnnotations(records, mode = 'merge') {
  if (!Array.isArray(records) || !records.length) return 0;
  await flushAllAnnotationQueues();
  const d = await getDB();
  let n = 0;
  for (const r of records) {
    if (!r?.songId || !r.strokes?.length) continue;
    if (mode !== 'replace') {
      const here = await d.get('annotations', r.songId);
      if (here?.strokes?.length && (here.updatedAt || '') >= (r.updatedAt || '')) continue;
    }
    await d.put('annotations', { songId: r.songId, strokes: r.strokes, updatedAt: r.updatedAt || new Date().toISOString() });
    n++;
  }
  return n;
}

// "Include my ink": these songs' records, for a song or set file or a PDF.
export async function inkFor(songs) {
  await flushAllAnnotationQueues();
  const d = await getDB();
  const out = [];
  for (const id of new Set(songs.map(s => s?.id).filter(Boolean))) {
    const rec = await d.get('annotations', id);
    if (rec?.strokes?.length) out.push(rec);
  }
  return out;
}

// Whether this song's ink would sit in the right place on that one: the same
// words, laid out the same way. (Two PDFs are compared by their bytes, by the
// caller.)
export function sameSheet(a, b) {
  const kind = (s) => s.type || 'text';
  if (kind(a) !== kind(b)) return false;
  if (kind(a) === 'pdf') return true;
  return (a.text || '') === (b.text || '')
    && (a.previewMode || a.chordStyle || 'over') === (b.previewMode || b.chordStyle || 'over')
    && !!a.embed === !!b.embed && !!a.condensed === !!b.condensed;
}

// Ink that came in a song or set file. `made` maps an id in the file to the song
// it was saved as here; `reused` maps one to a song already here that the import
// left alone. Ink you drew is never replaced, except on the ids in `replace`:
// a reused song takes the file's ink only when it has none of its own and
// `fits(fileId, song)` says it is the same sheet. Returns how many songs got ink,
// and how many had ink in the file that was left out.
export async function importInk(records, { made = {}, reused = {}, replace = new Set(), fits = async () => false } = {}) {
  let inked = 0, left = 0;
  if (!Array.isArray(records)) return { inked, left };
  await flushAllAnnotationQueues();
  const d = await getDB();
  for (const r of records) {
    if (!r?.songId || !Array.isArray(r.strokes) || !r.strokes.length) continue;
    const id = made[r.songId] || reused[r.songId]?.id;
    if (!id) continue;
    const mine = !replace.has(id) && (await d.get('annotations', id))?.strokes?.length;
    if (mine || (!made[r.songId] && !(await fits(r.songId, reused[r.songId])))) { left++; continue; }
    await d.put('annotations', { songId: id, strokes: r.strokes, updatedAt: r.updatedAt || new Date().toISOString() });
    inked++;
  }
  return { inked, left };
}

// Return a Set of song IDs that have at least one stored stroke.
// Used by LibraryView to show the pencil badge.
export async function loadAnnotatedSongIds() {
  const all = await (await getDB()).getAll('annotations');
  return new Set(all.filter(a => a.strokes?.length > 0).map(a => a.songId));
}
