// Keeping a library and its copy in Google Drive the same: reads the library,
// asks drivePlan.js what to do, and does it. One run at a time.
//
// A backup in Drive is an ordinary Cue Backup file, except that its PDFs are
// separate files beside it, named in `drivePdfs` by fingerprint: a PDF goes up
// once however many backups mention it.
import { APP_VERSION, isNewerVersion } from '../utils/appVersion.js';
import { loadSongs, loadSets, loadBooks, loadPdfBlob, listPdfIds, holdPdf, heldPdfs, loadHeldPdf, placePdf, placedPdfs, canWrite, stuck, replaceLibrary, SCHEMA_VERSION } from '../utils/storage.js';
import { loadAllAnnotations, flushAllAnnotationQueues } from '../utils/annotations.js';
import { chordLibrarySnapshot, TRANSFER_INSTRUMENTS } from '../utils/fileIO.js';
import { loadCustomChords, saveCustomChords, saveHiddenChords } from '../utils/chordStorage.js';
import { loadSavedShares, persistSavedShares } from '../utils/sharedBookmarks.js';
import { noteBackup } from '../utils/backupReminder.js';
import { combine } from '../utils/combine.js';
import { lostSongs, putBack } from '../utils/getBack.js';
import { decide, toPrune, guessDevice, shortName } from '../utils/drivePlan.js';
import { driveState, setDrive, signedIn, whoAmI, listBackups, listPdfs, checkFolders, createBackup, createPdf, readJson, readBytes, trash, DriveError, noteLoad, openedHow } from './drive.js';

// ---- What is going on, for the screen -------------------------------------------
// { doing: null|'checking'|'saving'|'loading', progress: {done,total}|null,
//   placing: true once everything has come and is being put in the library,
//   error: null|DriveError, ask: null|{ newest, songs, sets }, askLater, loaded: null|backup,
//   stuck: true while the library here can't be written to; chosen: true when the
//   run going on, or the last one, carries out what you chose of two libraries,
//   clashes: null|[songs changed on both, to choose between before combining] }
let status = { doing: null, placing: false, progress: null, error: null, ask: null, askLater: false, loaded: null, clashes: null, stuck: false, chosen: false };
const listeners = new Set();
export const driveStatus = () => status;
export const setStatus = (patch) => { status = { ...status, ...patch }; listeners.forEach(l => l()); };
export const onDriveStatus = (l) => { listeners.add(l); return () => listeners.delete(l); };

// Set by App: whether the library can be swapped now (nothing open, nothing
// playing; `asked` when you pressed for it, so an open Settings is no bar), and
// what to do once it has been. `reload` starts Cue again if this is a moment
// for it, and says whether it did.
let host = { mayLoad: () => false, presenting: () => false, loaded: async () => {}, reload: () => false };
export const setDriveHost = (h) => { host = { ...host, ...h }; };

// ---- Reading the library ----------------------------------------------------------

async function sha256(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  return [...new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))].map(b => b.toString(16).padStart(2, '0')).join('');
}

// Fingerprints of the PDFs, kept so they aren't all read again on every look.
// storage.js drops a song's when its PDF is replaced (cue:pdf-changed).
globalThis.addEventListener?.('cue:pdf-changed', (e) => {
  const known = driveState().pdfPrints;
  if (known?.[e.detail]) { const next = { ...known }; delete next[e.detail]; setDrive({ pdfPrints: next }); }
});

// Songs deleted since the last save, so toPrune keeps the backup before it.
globalThis.addEventListener?.('cue:songs-deleted', (e) => { if (driveState().on) setDrive({ gone: (driveState().gone || 0) + e.detail }); });

async function pdfPrintsOf(songs) {
  const known = driveState().pdfPrints || {};
  const here = new Set(await listPdfIds());
  const out = {};
  for (const s of songs) {
    if (s.type !== 'pdf') continue;
    // One whose file this device never got still has its place in the backup.
    if (known[s.id]) { out[s.id] = known[s.id]; continue; }
    if (!here.has(s.id)) continue;
    const blob = await loadPdfBlob(s.id);
    if (blob) out[s.id] = await sha256(await blob.arrayBuffer());
  }
  // Compared with what is remembered NOW: a PDF replaced during this must not
  // be given back its old fingerprint.
  const now = driveState().pdfPrints || {};
  for (const id of Object.keys(out)) if (known[id] && !now[id]) return pdfPrintsOf(songs);
  if (JSON.stringify(now) !== JSON.stringify(out)) setDrive({ pdfPrints: out });
  return out;
}

export async function snapshot() {
  const gone = driveState().gone || 0;
  const [songs, sets, books, annotations] = await Promise.all([loadSongs(), loadSets(), loadBooks(), loadAllAnnotations()]);
  // Read again: a book being removed as this began is only counted once done.
  const goneNow = driveState().gone || 0;
  const exportedAt = new Date().toISOString();
  const chords = chordLibrarySnapshot();
  const sharedWithMe = loadSavedShares();
  const drivePdfs = await pdfPrintsOf(songs);
  // When a shared set was last looked at isn't a change to the library.
  const shares = sharedWithMe.map(s => [s.token, s.setName]);
  const print = `v1:${await sha256(JSON.stringify([songs, sets, books, annotations, chords, shares, drivePdfs]))}`;
  return {
    print, gone, goneNow, empty: !songs.length && !sets.length, songs: songs.length, sets: sets.length,
    data: { type: 'cue-backup', version: 3, appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt, songs, sets, books, customChords: loadCustomChords(), ...chords, annotations, sharedWithMe, drivePdfs },
  };
}

// ---- Where a library came from ------------------------------------------------------
// Backups are numbered, and each says the latest it has in it from every device
// (`driveSeen`, { deviceId: number }); this device remembers the same of its
// library. A later number alone can't tell a backup made from ours from one made
// beside it by a device that hadn't seen ours, and loading that one would drop
// what ours had.
const joined = (...all) => {
  const out = {};
  for (const seen of all) for (const [id, seq] of Object.entries(seen || {})) out[id] = Math.max(out[id] || 0, seq);
  return out;
};
const only = (b) => (b?.deviceId ? { [b.deviceId]: b.seq } : {});
const seenNow = () => joined(driveState().seen, only(driveState().base));
const has = (seen, b) => !!b.deviceId && (seen?.[b.deviceId] || 0) >= b.seq;
const newestOf = (backups) => backups.find(b => !b.aside) || null;

// Not a library to trust over the last one saved: more songs missing than were
// deleted in Cue, or a restore that never finished. Once in doubt it stays so
// until you choose, whatever is added meanwhile.
const inDoubt = (songs, gone) => {
  const { base, doubt } = driveState();
  if (base && !doubt && base.songs - songs > gone) setDrive({ doubt: true });
  return !!base && !!driveState().doubt;
};
const suspect = (snap) => inDoubt(snap.songs, snap.goneNow);
/** As Cue opens, before anything can be added: is the library all here? */
export async function lookOver() {
  if (driveState().on) noteLoad(`Cue ${openedHow()}`);
  // Stuck when Cue was last open: see whether that is over before relying on it.
  // It takes a while, so it says so meanwhile, and offers no Reload until it is
  // known to be needed: one tapped 3 seconds in cut the check short (2026-12-28).
  if (driveState().on && driveState().stuckOpen) {
    setStatus({ stuck: true, freeing: true });
    if (!(await freeOrRestart())) return false;
    setStatus({ freeing: false });
  }
  if (driveState().on && !held) inDoubt((await loadSongs()).length, driveState().gone || 0);
}
// What was deleted up to this look is dealt with; anything since still counts.
const settled = (snap) => ({ gone: Math.max(0, (driveState().gone || 0) - snap.gone), ...(held ? {} : { doubt: null }) });

// Import → Replace library empties the library and fills it song by song. No
// look, load or reload in the middle; and if Cue is closed part way, the mark
// stays, so what is left is asked about rather than sent to every device.
let held = false;
export const libraryHeld = () => held;
export async function replacing(job) {
  held = true;
  if (driveState().on) setDrive({ doubt: true });
  try {
    const out = await job();
    if (driveState().doubt) setDrive({ doubt: null });
    return out;
  } finally { held = false; }
}

// ---- Saving -------------------------------------------------------------------------

export function deviceName() {
  return driveState().device || guessDevice(navigator.userAgent, navigator.maxTouchPoints);
}
function deviceId() {
  if (!driveState().deviceId) setDrive({ deviceId: crypto.randomUUID() });
  return driveState().deviceId;
}

// A few at a time: one by one is slow for a big library, all at once is refused.
async function eachOf(items, work) {
  let next = 0, done = 0;
  setStatus({ progress: items.length ? { done, total: items.length } : null });
  const lane = async () => {
    while (next < items.length) {
      const item = items[next++];
      await work(item);
      setStatus({ progress: { done: ++done, total: items.length } });
    }
  };
  try { await Promise.all(Array.from({ length: Math.min(4, items.length) }, lane)); }
  finally { setStatus({ progress: null }); }
}

// `keep` has the backup before this one kept too (drivePlan.js, toPrune).
async function save(snap, backups, { aside = false, keep = false, seen = seenNow() } = {}) {
  setStatus({ doing: 'saving' });
  await checkFolders();
  const wanted = Object.entries(snap.data.drivePdfs);
  if (wanted.length) {
    const there = await listPdfs();
    const title = new Map(snap.data.songs.map(s => [s.id, s.metadata?.title || 'Untitled']));
    const send = new Map(wanted.filter(([, print]) => !there.has(print)).map(([id, print]) => [print, id]));
    await eachOf([...send], async ([print, id]) => {
      const blob = await loadPdfBlob(id);
      if (!blob) return;             // this device never had the file
      const bytes = await blob.arrayBuffer();
      if (await sha256(bytes) !== print) throw new DriveError('A PDF changed while it was being saved.', 'changed');
      await createPdf(`${title.get(id)}.pdf`, print, bytes);
    });
  }
  // Sending the PDFs can take minutes. If another device saved meanwhile, this
  // would go on top of what it never saw: look again instead.
  if (!aside && newestOf(await listBackups())?.id !== newestOf(backups)?.id) throw new DriveError('Another device saved meanwhile.', 'changed');
  const device = shortName(deviceName());
  const d = new Date();
  const two = (n) => String(n).padStart(2, '0');
  const name = `Cue backup ${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())} ${two(d.getHours())}.${two(d.getMinutes())} ${device}${aside ? ' (set aside)' : ''}.json`;
  const seq = Math.max(0, driveState().base?.seq || 0, ...backups.filter(b => !b.aside).map(b => b.seq)) + 1;
  const made = await createBackup(name, {
    print: snap.print, seq: String(seq), device, deviceId: deviceId(), app: APP_VERSION,
    songs: String(snap.songs), sets: String(snap.sets), ...(aside ? { aside: '1' } : snap.gone || keep ? { lost: '1' } : {}),
  }, JSON.stringify({ ...snap.data, driveSeen: seen }));
  if (!aside) {
    // The very first, from the first device: said until OK, since it is also
    // where to learn that other devices can have the library too.
    if (!backups.length && !driveState().savedAt) setDrive({ firstSaved: snap.songs });
    setDrive({ base: { id: made.id, print: snap.print, seq, at: made.at, songs: snap.songs, deviceId: deviceId() }, seen: joined(seen, only({ deviceId: deviceId(), seq })), savedAt: Date.now(), ...settled(snap) });
    noteBackup(snap.data.exportedAt);
  }
  // Tidying up can wait for next time if it fails.
  for (const id of toPrune([made, ...backups])) await trash(id).catch(() => {});
  return made;
}

// ---- Loading ------------------------------------------------------------------------

// A backup's contents, checked.
const fits = (backup) => {
  if (isNewerVersion(backup.app, APP_VERSION)) throw new DriveError(`The library in Google Drive was saved by a newer Cue (${backup.app}). Update Cue on this device first.`, 'old-cue');
};
async function read(backup) {
  fits(backup);
  setStatus({ doing: 'loading' });
  return checked(await readJson(backup.id));
}
function checked(data) {
  if (data?.type !== 'cue-backup' || !['songs', 'sets', 'books', 'annotations'].every(k => Array.isArray(data[k]))
    || !data.songs.every(s => s?.id) || !data.sets.every(s => s?.id)) throw new DriveError('That version can’t be read. Nothing here was changed.', 'failed');
  if (data.schemaVersion > SCHEMA_VERSION) throw new DriveError('The library in Google Drive was saved by a newer Cue. Update Cue on this device first.', 'old-cue');
  return data;
}

/** What was in the way of the library, in words. */
export const stuckWhy = ({ by, others, how, freed }) => (by ? `it was still ${by}`
  : others ? `${others === 1 ? 'another Cue tab or window is' : `${others} other Cue tabs or windows are`} open`
    : `nothing in Cue was using it${others === 0 ? ', and no other Cue is open' : ''}`) + (how && !freed ? `; ${how}` : '');
const stuckError = () => new DriveError(`Cue can’t get into the library on this device: ${stuckWhy(stuck)}. ${stuck.others ? 'Close the other Cue, then reload this one' : 'Reload Cue to carry on'}; your songs are safe.`, 'stuck');

// Whether the library can be written to, freeing it if need be. What was in the
// way is remembered for Settings, with how long it lasted, reloads included
// (`stuckOpen`: not over yet). One look at a time, since each may change the
// connection. While it can't be, Cue keeps looking and carries on by itself: on
// an iPhone it came free after a couple of minutes (2026-12-28).
export const retrying = { ms: 20000 };
let freeing = null, again = null, failed = false;   // `failed`: since Cue opened
export function libraryFree() {
  freeing ||= (async () => {
    clearTimeout(again);
    const from = Date.now(), was = stuck.at, waited = failed, ok = await canWrite();
    const { stuckOpen, stuckAt } = driveState();
    if (stuckOpen) { if (ok) setDrive({ stuckOpen: false, stuckFor: Date.now() - stuckAt, stuckEnd: waited ? 'waited' : 'reloaded' }); }
    else if (stuck.at !== was) setDrive({ stuckAt: stuck.at, stuckWhy: stuckWhy(stuck), stuckFreed: ok, stuckFor: null, stuckEnd: null, stuckOpen: !ok });
    if (status.stuck === ok) setStatus({ stuck: !ok });
    // Once a page: whether a restart cleared it is what this is to show.
    if (!ok && !waited) noteLoad(`${stuckOpen ? 'Still stuck' : 'Stuck'}: ${stuckWhy(stuck)}`, { begin: true });
    else if (ok && (stuckOpen || waited)) noteLoad(`Free again: that check took ${Math.round((Date.now() - from) / 1000)} s`);
    else if (ok && stuck.at !== was) noteLoad('Stuck, and Cue freed it');
    failed = !ok;
    if (ok) jammed = false;
    else {
      again = setTimeout(async () => { if (await libraryFree()) sync(); else if (host.reload()) clearTimeout(again); }, retrying.ms);
      again.unref?.();
    }
    return ok;
  })().finally(() => { freeing = null; });
  return freeing;
}

/** Back from a pause: free the library, or else start Cue again, or say so if
 *  this isn't the moment. Whether it can be carried on with. */
export async function freeOrRestart() {
  if (await libraryFree()) return true;
  jammed = true;
  setStatus({ error: stuckError() });
  return !host.reload();
}

// All or nothing. Everything, PDFs included, is on this device before anything
// here changes, and then it changes in one step (storage.js, replaceLibrary).
// `expect` is this library's print when loading was decided: if you changed
// something while it was coming down, nothing is replaced.
async function putInPlace(data, expect, asked) {
  const wanted = data.drivePdfs || {};
  const known = driveState().pdfPrints || {};
  const here = new Set(await listPdfIds());
  // Already in place for a song still to come, from a load cut short.
  const songsHere = new Set((await loadSongs()).map(x => x.id));
  const placed = await placedPdfs();
  const inPlace = ([id, print]) => !songsHere.has(id) && here.has(id) && placed.get(id) === print;
  const need = Object.entries(wanted).filter(([id, print]) => !inPlace([id, print]) && (!here.has(id) || known[id] !== print));
  const got = await heldPdfs();
  const users = new Map();         // fingerprint: the songs to put it in place for
  for (const [id, print] of need) users.set(print, [...(users.get(print) || []), ...(songsHere.has(id) ? [] : [id])]);
  const done = new Set();          // songs whose PDF is in place now
  const fetching = [...users].filter(([print, ids]) => ids.length || !got.has(print));
  const all = Object.keys(wanted).length;
  noteLoad(`Loading ${data.songs.length} songs. PDFs: ${all - need.length} of ${all} here already, ${fetching.length} to get`, { begin: true });
  if (fetching.length) {
    const there = fetching.some(([print]) => !got.has(print)) ? await listPdfs() : new Map();
    // Several come at once, but they are written one at a time: on an iPhone and
    // an iPad the library stuck right after four at a time had gone in, and only
    // a reload cleared it (2026-12-28).
    let last = Promise.resolve(), slow = false;
    // One that never ends would leave no other sign of where it stopped.
    const timed = async (write) => {
      const t = setTimeout(() => { if (!slow) noteLoad(`A PDF is taking over 10 seconds to save, after ${done.size} saved`); slow = true; }, 10000);
      t.unref?.();
      try { return await write(); } finally { clearTimeout(t); }
    };
    const inTurn = (write) => { const mine = last.then(() => timed(write)); last = mine.catch(() => {}); return mine; };
    // One deleted from Drive by hand can't be had; the song still comes.
    await eachOf(fetching.filter(([print]) => got.has(print) || there.has(print)), async ([print, ids]) => {
      let bytes = got.has(print) ? await loadHeldPdf(print) : null;
      if (!bytes) {
        bytes = await readBytes(there.get(print));
        if (await sha256(bytes) !== print) throw new DriveError('A PDF didn’t arrive whole. Nothing here was changed.', 'failed');
      }
      if (ids.length) { await inTurn(() => placePdf(ids, print, bytes)); ids.forEach(id => done.add(id)); }
      if (!got.has(print) && need.some(([id, p]) => p === print && songsHere.has(id))) { await inTurn(() => holdPdf(print, bytes)); got.add(print); }
    });
  }
  if (fetching.length) noteLoad(`PDFs in: ${done.size}`);
  const arrived = new Map(need.filter(([id, print]) => songsHere.has(id) && got.has(print)));
  // A PDF here that isn't the one the backup means, and couldn't be had.
  const stale = need.map(([id]) => id).filter(id => here.has(id) && !arrived.has(id) && !done.has(id));

  setStatus({ placing: true });
  // Before anything is changed: if Cue can't free it, starting again is the cure.
  if (!(await libraryFree())) throw stuckError();
  await flushAllAnnotationQueues();
  if ((await snapshot()).print !== expect) throw new DriveError('Your library changed while the other was loading.', 'changed');
  if (held || !host.mayLoad(asked)) throw new DriveError('Waiting until you’re back in the Library.', 'busy');
  noteLoad('Putting songs and sets in place');
  await replaceLibrary({ songs: data.songs, sets: data.sets, books: data.books, annotations: data.annotations, held: arrived, dropPdfs: stale });
  noteLoad('Songs and sets in place');
  // These live outside the database. An instrument the backup doesn't name had
  // nothing in it, so it has nothing here either.
  for (const inst of TRANSFER_INSTRUMENTS) {
    saveCustomChords(inst, data.customChordsByInstrument?.[inst] || []);
    saveHiddenChords(inst, data.hiddenChordsByInstrument?.[inst] || []);
  }
  if (Array.isArray(data.sharedWithMe)) persistSavedShares(data.sharedWithMe);
  setDrive({ pdfPrints: wanted });
  const { print } = await snapshot();
  await host.loaded();
  return print;
}

// ---- The run --------------------------------------------------------------------------

// Something was open, or you were in the middle of a change: look again soon.
let retry = null;
function lookAgain(ms = 20000) {
  clearTimeout(retry);
  retry = setTimeout(() => { if (host.presenting()) lookAgain(); else sync(); }, ms);
  retry.unref?.();
}

let running = null, looking = false, missed = false;
// The library can't be written to until Cue starts again (canWrite).
let jammed = false;
async function run(job, { wait = false, look = false, chosen = false } = {}) {
  // If it isn't the moment, carry on: saving only reads the library.
  if (jammed) { if (host.reload()) return false; jammed = false; }
  // What you pressed waits its turn; a routine look needn't if one is under way.
  // The save made as you leave Cue isn't one: an iPad freezes it, and coming
  // back used to find it "busy" and never look (2026-12-27).
  while (running) { if (!wait && (looking || !look)) { missed = true; return running; } await running; }
  looking = look;
  const locked = () => (navigator.locks
    // One tab at a time: two would each save the same change.
    ? navigator.locks.request('cue-drive', { ifAvailable: true }, (lock) => { if (lock) return job(); lookAgain(); return null; })
    : job());
  running = (async () => {
    setStatus({ doing: 'checking', error: null, chosen });
    try { await locked(); return true; } catch (err) {
      // Trying again the same way would only end the same way.
      if (['failed', 'full', 'old-cue', 'gone'].includes(err?.code) || !(err instanceof DriveError)) forget();
      // Changed or busy: the next look settles it. The rest is worth saying.
      if (err?.code !== 'stuck') noteLoad(`Stopped: ${err?.message || err}`);
      if (['changed', 'busy'].includes(err?.code)) lookAgain();
      // Cut off by the device pausing Cue: straight on from there.
      else if (err?.code === 'paused' && !wait) lookAgain(500);
      else {
        if (!(err instanceof DriveError)) console.error('[drive]', err);
        // A dropped connection is retried, but not so often as to be felt.
        if (['offline', 'paused'].includes(err?.code)) lookAgain(120000);
        if (err?.code === 'stuck') {
          jammed = true;
          // Not the moment: it asks again, and the line has a button meanwhile.
          if (host.reload()) return false;
          lookAgain();
        }
        setStatus({ error: err instanceof DriveError ? err : new DriveError(`Something went wrong: ${err?.message || err}`, 'failed') });
      }
      return false;
    } finally {
      setStatus({ doing: null, placing: false, progress: null });
      running = null;
      // Something was changed while this was going, too late to be in it.
      if (missed) { missed = false; const t = setTimeout(() => sync({ look: false }), 1000); t.unref?.(); }
    }
  })();
  return running;
}

async function rightAccount() {
  const { who, checkWho } = driveState();
  if (who && !checkWho) return;
  const now = await whoAmI();
  // Another account's Drive: nothing remembered about the last one applies.
  setDrive({ who: now, checkWho: false, ...(who && who !== now ? { base: null, folders: null, seen: null, gone: 0, doubt: null } : {}) });
}

// The library here is what that backup holds, so it is backed up.
const remember = (backup, print, snap, seen = {}, songs = backup.songs) => {
  setDrive({ base: { id: backup.id, print, seq: backup.seq, at: backup.at, songs, deviceId: backup.deviceId }, seen: joined(seen, only(backup)), ...settled(snap) });
  noteBackup(new Date(backup.at).toISOString());
};

/** Whether anything here isn't in Drive yet. */
export const unsaved = async () => (await snapshot()).print !== driveState().base?.print;

/** Look, and save or load as needed. `look: false` asks Drive nothing when
 *  nothing has changed here. */
export function sync({ look = true, asked = false } = {}) {
  if (!driveState().on || !signedIn()) return Promise.resolve(false);
  return run(async () => {
    if (held) { lookAgain(); return; }
    const snap = await snapshot();
    if (!look && snap.print === driveState().base?.print) return;
    await rightAccount();
    const backups = await listBackups();
    const newest = newestOf(backups);
    const { base } = driveState();
    let what = decide({ base: base || null, here: snap.print, empty: snap.empty, newest, suspect: suspect(snap) });
    let data = null;
    if (what === 'load' && !host.mayLoad(asked)) { lookAgain(); return; }
    if (what === 'load' && base) {
      // Loaded unasked only if it was made from what is here.
      if (status.ask?.beside === newest.id) return;
      data = await read(newest);
      if (!has(data.driveSeen, base)) what = 'ask';
    }
    if (what === 'ask' && !snap.empty) {
      const { choice } = driveState();
      if (choice && choice.newest === newest.id && choice.print === snap.print && choice.tries < CHOICE_TRIES && Date.now() - choice.at < CHOICE_MS) {
        if (!host.mayLoad(asked)) { lookAgain(); return; }
        setStatus({ chosen: true, ask: { newest, songs: snap.songs, sets: snap.sets, beside: data ? newest.id : null }, askLater: true });
        setDrive({ choice: { ...choice, tries: choice.tries + 1 } });
        await (choice.which === 'both' ? bothOf(choice.picks || {}) : oneOf('drive'));
        return;
      }
    }
    if (what !== 'ask') setStatus({ ask: null, askLater: false, clashes: null });
    if (what === 'same') {
      // Connected again, say: what it was made from is only written inside it.
      const seen = newest.id === base?.id ? {} : (await read(newest)).driveSeen;
      remember(newest, snap.print, snap, joined(seenNow(), seen));
      setDrive({ savedAt: driveState().savedAt || newest.at });
    }
    if (what === 'save') await save(snap, backups);
    if (what === 'ask') setStatus({ ask: { newest, songs: snap.songs, sets: snap.sets, beside: data ? newest.id : null } });
    if (what === 'load') {
      data ||= await read(newest);
      remember(newest, await putInPlace(data, snap.print, asked), snap, data.driveSeen);
      setDrive({ savedAt: newest.at });
      setStatus({ loaded: newest });
    }
    // Looked, and the two are the same now, whether or not anything had to move.
    if (what !== 'ask') through();
  }, { wait: asked, look });
}

// The two are the same now. Whatever fresh starts it took are done with.
const through = () => {
  setDrive({ syncedAt: Date.now(), restarts: null, itself: null, waitingFor: null });
  noteLoad('Finished', { end: true });
};

/** Whether another device has saved since: one small question to Drive, without
 *  reading the library here. Any trouble is left for the next real look. */
export async function newerInDrive() {
  if (running || held || status.ask || !driveState().on || !signedIn()) return false;
  const newest = newestOf(await listBackups().catch(() => []));
  return !!newest && newest.id !== driveState().base?.id;
}

// What you chose, until it is done: a library that sticks, or Cue being closed,
// can stop it part way, and then it is carried on with rather than asked again
// (Howard's second iPad, 2026-12-28). Only while nothing on either side has
// changed since, and not for ever.
const CHOICE_MS = 15 * 60000, CHOICE_TRIES = 3;
function chose(which, print, newest, picks) {
  const { choice } = driveState();
  if (choice?.which === which && choice.print === print && choice.newest === newest.id && choice.tries) return;
  setDrive({ choice: { which, print, newest: newest.id, picks, at: Date.now(), tries: 0 } });
}
function forget() { if (driveState().choice) setDrive({ choice: null }); }

/** Both changed, and you chose. Whichever loses is still in Drive: theirs is
 *  there already, and this device's is put there, set aside, before it goes. */
export function choose(which) {
  forget();
  return run(() => oneOf(which), { wait: true, chosen: true });
}
async function oneOf(which) {
  const snap = await snapshot();
  const backups = await listBackups();
  const newest = newestOf(backups);
  // Kept over theirs on purpose, so it counts as made from it, and theirs stays.
  if (which === 'here' || !newest) {
    const theirs = newest ? await readJson(newest.id).catch(() => null) : null;
    await save(snap, backups, { keep: true, seen: joined(seenNow(), only(newest), theirs?.driveSeen) });
  }
  else {
    chose(which, snap.print, newest);
    // There already, if this was begun before and cut short.
    if (!snap.empty && !backups.some(b => b.aside && b.print === snap.print)) await save(snap, backups, { aside: true });
    const data = await read(newest);
    remember(newest, await putInPlace(data, snap.print, true), snap, data.driveSeen);
    setStatus({ loaded: newest });
    setDrive({ savedAt: newest.at });
  }
  setDrive({ choice: null });
  through();
  setStatus({ ask: null, askLater: false, clashes: null });
}

/** Both changed, and you want both (utils/combine.js). Songs changed on both
 *  sides come up in `clashes` first; call again with a pick for each. Worked
 *  out afresh each time, so a change made meanwhile is never missed. */
export function combineBoth(picks = {}) {
  forget();
  return run(() => bothOf(picks), { wait: true, chosen: true });
}
async function bothOf(picks) {
  const snap = await snapshot();
  const backups = await listBackups();
  const newest = newestOf(backups);
  if (!newest) { await save(snap, backups); setStatus({ ask: null, askLater: false, clashes: null }); return; }
  const theirs = await read(newest);
  // The copy both came from: the latest that is behind each. Not simply the one
  // this device last saved, which theirs may never have seen, and then all that
  // was new in it would look deleted there. Tidied away, it is still in Drive's
  // trash for a month; gone for good, or if songs vanished from here by
  // themselves, nothing counts as deleted.
  const seen = seenNow(), theirSeen = joined(theirs.driveSeen, only(newest));
  const from = snap.empty || suspect(snap) ? null
    : (await listBackups({ trashed: true })).find(b => !b.aside && has(seen, b) && has(theirSeen, b));
  const base = from ? await readJson(from.id).then(checked).catch(err => { if (err.code === 'gone') return null; throw err; }) : null;
  const { data, clashes, fromTheirs } = combine({ base, mine: snap.data, theirs, picks });
  if (clashes.length) { forget(); setStatus({ clashes, askLater: false }); return; }
  chose('both', snap.print, newest, picks);
  if (!backups.some(b => b.aside && b.print === snap.print)) await save(snap, backups, { aside: true });
  await putInPlace(data, snap.print, true);
  // What is here now was made from the newest, and is saved as the next.
  remember(newest, newest.print, snap, joined(seen, theirs.driveSeen), data.songs.length);
  setStatus({ loaded: { ...newest, combined: true, fromTheirs }, ask: null, askLater: false, clashes: null });
  forget();
  await save(await snapshot(), await listBackups(), { keep: true });
  through();
}

/** An earlier backup, brought back. What is here now is set aside first unless
 *  Drive has it already, and what comes back is then saved as the newest. */
export function bringBack(backup) {
  return run(async () => {
    const snap = await snapshot();
    const backups = await listBackups();
    if (!snap.empty && !backups.some(b => b.aside && b.print === snap.print)) await save(snap, backups, { aside: true });
    await putInPlace(await read(backup), snap.print, true);
    // Fewer songs on purpose, should the save below not get through.
    setDrive({ gone: 1e9, doubt: null });
    setStatus({ loaded: backup, ask: null, askLater: false, clashes: null });
    await save(await snapshot(), await listBackups(), { keep: true });
  }, { wait: true });
}

/** What an earlier backup has that isn't here now: { then, songs }. Changes
 *  nothing, and throws a DriveError if it can't be read. */
export async function lostSince(backup) {
  fits(backup);
  const then = checked(await readJson(backup.id));
  return { then, songs: lostSongs((await snapshot()).data, then) };
}

/** Some of those songs, put back into the library as it is now. The run after
 *  sends the result to Drive in the ordinary way, so if another device saved
 *  meanwhile, Cue asks rather than saving over it. */
export async function getSongsBack(then, ids) {
  const ok = await run(async () => {
    setStatus({ doing: 'loading' });
    const snap = await snapshot();
    await putInPlace(putBack(snap.data, then, ids), snap.print, true);
  }, { wait: true });
  if (ok) sync();
  return ok;
}
