import { KEY_MARK, withoutKeyMark } from './keyMark.js';
import { zipSync } from 'fflate';
import { saveFilePicker } from './filePicker.js';
import { loadSongs, loadSets, loadBooks, collectPdfBackups, SCHEMA_VERSION } from './storage.js';
import { APP_VERSION } from './appVersion.js';
import { noteBackup } from './backupReminder.js';
import { loadAllAnnotations, inkFor } from './annotations.js';
import { loadSavedShares } from './sharedBookmarks.js';
import { convertToBrackets, detectChordStyle } from './chordStyle.js';
import { stripStyling } from './chordPro.js';
import { normalizeTimeSig, timeSigOrEmpty } from './timeSig.js';
import { DIRECTIVES, DIRECTIVE_RE, youtubeLineInfo } from './readChart.js';
import { detectChords } from './chordDetect.js';
// INK: annotations live in their own store and are never part of a song object.
// A backup carries them all; a song or set .json carries its songs' ink only when
// that export was asked to (`ink: true`, the menu's "Include my ink"); .cho, .zip
// and .csv never do.
const inkPart = async (ink, songs) => {
  const annotations = ink ? await inkFor(songs) : [];
  return annotations.length ? { annotations } : {};
};

// ---- Custom chord library (per-instrument, localStorage) --------------------
//
// The .cho/.json/backup transfer format carries a flat, untagged customs array
// (historically all ukulele). Per the PR2 decision, this channel is PINNED to
// ukulele on both export and import: legacy backups always round-trip correctly,
// and non-ukulele customs wait for an instrument-tagged format (deferred, 6ii).
// So these default to the ukulele scope; only customChordsForSong takes the
// active instrument (the publish embed, point 7).

import {
  loadCustomChords as loadScopedCustom,
  saveCustomChords as saveScopedCustom,
  mutateCustomChords,
  loadHiddenChords as loadScopedHidden,
  saveHiddenChords as saveScopedHidden,
  mutateHiddenChords,
} from './chordStorage.js';
import { DEFAULT_INSTRUMENT, CHORD_LIBRARIES } from '../data/chordLibraries.js';

export function loadCustomChords(instrument = DEFAULT_INSTRUMENT) {
  return loadScopedCustom(instrument);
}

export function mergeCustomChords(incoming = [], instrument = DEFAULT_INSTRUMENT) {
  let added = 0;
  mutateCustomChords(instrument, existing => {
    const next = [...existing];
    for (const chord of incoming) {
      if (!Array.isArray(chord.frets)) continue;
      const isDupe = next.some(c => c.name === chord.name && c.frets.join(',') === chord.frets.join(','));
      if (!isDupe) { next.push(chord); added++; }
    }
    return next;
  });
  return added;
}

export function replaceCustomChords(chords = [], instrument = DEFAULT_INSTRUMENT) {
  saveScopedCustom(instrument, chords);
}

// The custom chord shapes a song might display — those whose name matches a chord
// in the song. Embedded in a song's published content so another device can
// render them after pulling, since the custom-chord library is otherwise
// device-local (localStorage) and never travels through publish/pull.
//
// KNOWN LIMITATION (multi-instrument): these embed the ACTIVE instrument's custom
// shapes, but the published payload is NOT tagged with which instrument they are.
// A puller on a different instrument would see wrong-tuning fingerings. Deferred
// (finding 6ii): tag embedded customs by instrument and match the puller's active
// one. PR2 embeds the active instrument's customs so newly added shapes travel.
export function customChordsForSong(song, instrument = DEFAULT_INSTRUMENT) {
  const names = new Set(detectChords(convertToBrackets(song?.text || '')));
  return loadScopedCustom(instrument).filter(c => names.has(c.name));
}

// ---- Tagged chord libraries (all instruments) -------------------------------
//
// The flat array above is ukulele-only in both directions, which was fine while
// ukulele was the only library anyone had. It is not fine now that Settings
// offers Baritone and Guitar: a shape added on guitar lived on one device and
// appeared in no backup, with nothing on screen to say so — the same silent loss
// as a chord erased by a stale panel write, but structural. And hidden built-ins
// travelled nowhere at all, on any instrument, so a restore quietly brought back
// every built-in shape you had deleted.
//
// Exports therefore carry a TAGGED block as well, keyed by instrument id. The
// flat `customChords` array stays byte-for-byte as it was, so a new file still
// restores into an older Cue, and a restore that finds no tagged block falls
// through to the old ukulele-pinned path unchanged. That is what keeps every
// backup already on his disk working.

// 'none' is excluded: it is "diagrams off", not an instrument with a library.
export const TRANSFER_INSTRUMENTS = Object.keys(CHORD_LIBRARIES).filter(id => id !== 'none');

// Snapshot of every instrument's library, for an export. Empty scopes are left
// out rather than written as empty objects, so a ukulele-only device's backup
// does not grow keys describing instruments it has never used.
export function chordLibrarySnapshot() {
  const customs = {};
  const hidden  = {};
  for (const inst of TRANSFER_INSTRUMENTS) {
    const c = loadScopedCustom(inst);
    if (Array.isArray(c) && c.length) customs[inst] = c;
    const h = loadScopedHidden(inst);
    if (Array.isArray(h) && h.length) hidden[inst] = h;
  }
  return {
    ...(Object.keys(customs).length ? { customChordsByInstrument: customs } : {}),
    ...(Object.keys(hidden).length  ? { hiddenChordsByInstrument: hidden }  : {}),
  };
}

// Merge the shapes a pulled song or set carried, each into the scope it was
// published FOR rather than into the puller's default. A guitar publisher's
// fingerings used to land in the puller's ukulele library and render as wrong
// shapes for the wrong instrument; now they land in the guitar scope, where a
// ukulele player simply does not see them — which is the right answer.
//
// Content published before this carries no tag and is treated as ukulele, exactly
// as it was. Returns the number of shapes actually added.
export function mergeTaggedSongCustoms(songs = []) {
  const byInstrument = new Map();
  for (const s of songs) {
    const chords = s?.customChords;
    if (!Array.isArray(chords) || !chords.length) continue;
    const tag  = s.customChordsInstrument;
    const inst = typeof tag === 'string' && TRANSFER_INSTRUMENTS.includes(tag) ? tag : DEFAULT_INSTRUMENT;
    if (!byInstrument.has(inst)) byInstrument.set(inst, []);
    byInstrument.get(inst).push(...chords);
  }
  let added = 0;
  for (const [inst, chords] of byInstrument) added += mergeCustomChords(chords, inst);
  return added;
}

function plainObject(v) {
  return v != null && typeof v === 'object' && !Array.isArray(v);
}

// True when a bundle carries the tagged block, i.e. when the caller should use
// restoreChordLibraries instead of the flat `customChords` array.
export function hasTaggedChordLibraries(data) {
  return plainObject(data?.customChordsByInstrument) || plainObject(data?.hiddenChordsByInstrument);
}

// Restore side. `mode` is 'merge' or 'replace', matching the backup dialog.
// Returns { customs: {inst: addedCount}, hidden: {inst: addedCount} } or null
// when there is no tagged block to read.
//
// Only scopes PRESENT in the file are touched, including under 'replace'. An
// instrument missing from the block means the exporting device had nothing for
// it, which is not the same statement as "delete what you have" — and a restore
// is the wrong place to guess at the difference.
export function restoreChordLibraries(data, mode = 'merge') {
  if (!hasTaggedChordLibraries(data)) return null;
  const customs = data.customChordsByInstrument;
  const hidden  = data.hiddenChordsByInstrument;
  const result  = { customs: {}, hidden: {} };

  for (const inst of TRANSFER_INSTRUMENTS) {
    const inCustoms = plainObject(customs) && Array.isArray(customs[inst]) ? customs[inst] : null;
    if (inCustoms) {
      const valid = inCustoms.filter(c => c && typeof c.name === 'string' && Array.isArray(c.frets));
      if (mode === 'replace') {
        replaceCustomChords(valid, inst);
        result.customs[inst] = valid.length;
      } else {
        result.customs[inst] = mergeCustomChords(valid, inst);
      }
    }

    const inHidden = plainObject(hidden) && Array.isArray(hidden[inst])
      ? hidden[inst].filter(k => typeof k === 'string')
      : null;
    if (inHidden) {
      if (mode === 'replace') {
        const next = [...new Set(inHidden)];
        saveScopedHidden(inst, next);
        result.hidden[inst] = next.length;
      } else {
        const before = loadScopedHidden(inst).length;
        const after  = mutateHiddenChords(inst, cur => [...new Set([...cur, ...inHidden])]).length;
        result.hidden[inst] = after - before;
      }
    }
  }
  return result;
}

// -----------------------------------------------------------------------------

function sanitizeFilename(name) {
  return ((name || 'Untitled').replace(/[/\\:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)) || 'Untitled';
}

async function download(filename, content, mimeType, opts) {
  const blob = new Blob([content], { type: mimeType });
  return saveFilePicker(blob, filename, opts); // { ok, method, location? } — for caller feedback
}

function readFile(accept) {
  return new Promise((resolve, reject) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    // Attach before .click() — a detached input can be GC'd before its change
    // event fires on iOS Safari, silently dropping the first import attempt.
    input.style.display = 'none';
    document.body.appendChild(input);
    input.oncancel = () => { input.remove(); reject(new Error('No file selected')); };
    input.onchange = () => {
      input.remove();
      const file = input.files?.[0];
      if (!file) return reject(new Error('No file selected'));
      const reader = new FileReader();
      reader.onload = e => resolve({ name: file.name, content: e.target.result });
      reader.onerror = () => reject(new Error('Failed to read file'));
      reader.readAsText(file);
    };
    input.click();
  });
}

// ---- ChordPro (.cho / .chopro) ----------------------------------------------

// The title a song file's NAME gives it, for a file that doesn't say one: a
// plain text chart (chords above the words, as song sites show them) has no
// {title:} line, and came in untitled. "Red_River_Valley.txt" → "Red River
// Valley". Only the extension goes, and underscores, which stand in for spaces;
// hyphens stay, since titles have them ("Ob-La-Di, Ob-La-Da").
export function titleFromFileName(name = '') {
  return String(name).replace(/\.[a-z0-9]{1,6}$/i, '').replace(/_+/g, ' ').replace(/\s+/g, ' ').trim();
}

export function parseCho(content) {
  // Normalize line endings (OnSong and other apps export \r\n)
  const lines = content.replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
  const metadata = { title: '', artist: '', key: '', tempo: '', duration: '', youtubeUrl: '' };
  const bodyLines = [];
  let markKey = '';

  for (const line of lines) {
    const m = line.trim().match(DIRECTIVE_RE);
    // ONE directive table, shared with the paste reader (utils/readChart.js), so
    // a .cho file and a pasted song understand the same spellings.
    //
    // THE BUG THIS FIXES: the long forms were listed by hand and the SHORT ones
    // were missing, so "{t: Ain't It Funny How Time Slips Away}" — the form most
    // ChordPro in the wild uses — left the title unset and the directive sitting
    // in the body, to be printed and presented as a lyric.
    const field = m && DIRECTIVES[m[1].toLowerCase()];
    if (field) {
      const value = m[2].trim();
      if (!value) continue;                          // "{c: }" and friends
      if (field === 'timeSig') {
        // timeSigOrEmpty, not normalizeTimeSig: a signature the file got wrong
        // must arrive unset, never wearing 4/4 as though it had been chosen.
        const sig = timeSigOrEmpty(value);
        if (sig) metadata.timeSig = sig; else bodyLines.push(line);
      } else if (field === 'title' && KEY_MARK.test(value) && withoutKeyMark(value).trim()) {
        // "{t: Hey Jude [F]}": the key after the title is the song's key, not
        // part of its name (keyMark.js). A {key:} line, before or after, wins.
        if (!metadata.title) metadata.title = withoutKeyMark(value).trim();
        if (!metadata.key) markKey = markKey || KEY_MARK.exec(value)[1];
      } else if (!metadata[field]) {
        metadata[field] = value;
      }
      continue;
    }

    // A video link, bare or wrapped in the anchor tag a browser brings along.
    // Same rule as a pasted song: read it wherever it appears, but only take the
    // LINE out when it holds nothing else — a URL inside a lyric is a lyric.
    const link = youtubeLineInfo(line);
    if (link) {
      if (!metadata.youtubeUrl) metadata.youtubeUrl = link.url;
      if (link.isOnly) continue;
    }

    bodyLines.push(line); // unknown directives, and everything else, stay in body
  }

  if (markKey && !metadata.key) metadata.key = markKey;
  return { metadata, text: bodyLines.join('\n').trim() };
}

function songToCho({ metadata, text, chordStyle }) {
  // ChordPro is inline-bracket notation by definition. A song stored in
  // over-lyrics style must be converted, or the .cho comes out in over-lyrics
  // layout — which no ChordPro reader (including Cue's own import) parses as
  // chords. Fall back to detecting the style for songs saved without one.
  const style = chordStyle || detectChordStyle(text);
  // Strip Cue's inline lyric-styling markup — a .cho is meant for other ChordPro
  // readers, which would render {c=#hex}/**/* as literal characters. Styling is
  // preserved in Cue's own JSON/backup exports, which re-import into Cue.
  const body = stripStyling(style === 'over' ? convertToBrackets(text) : text);
  const directives = [
    metadata.title    && `{title: ${metadata.title}}`,
    metadata.artist   && `{artist: ${metadata.artist}}`,
    metadata.key      && `{key: ${metadata.key}}`,
    metadata.tempo    && `{tempo: ${metadata.tempo}}`,
    metadata.duration && `{duration: ${metadata.duration}}`,
    metadata.timeSig && metadata.timeSig !== '4/4' && `{timesig: ${metadata.timeSig}}`,
  ].filter(Boolean).join('\n');
  return directives ? `${directives}\n\n${body}` : body;
}

export async function exportCho(song) {
  download(`${sanitizeFilename(song.metadata.title)}.cho`, songToCho(song), 'text/plain');
}

// Export a selection of songs as a ZIP of individual .cho files. `name` names
// the file when the selection is a book.
export async function exportSongsZip(songs, name = null) {
  const enc = new TextEncoder();
  const files = {};
  const usedNames = new Set();
  for (const song of songs) {
    let base = sanitizeFilename(song.metadata?.title);
    let name = `${base}.cho`;
    let n = 1;
    while (usedNames.has(name)) { name = `${base} (${++n}).cho`; }
    usedNames.add(name);
    files[name] = enc.encode(songToCho(song));
  }
  const zipped = zipSync(files, { level: 0 });
  const date = new Date().toISOString().slice(0, 10);
  await saveFilePicker(new Blob([zipped], { type: 'application/zip' }), `${name ? sanitizeFilename(name) : `cue-export-${date}`}.zip`);
}

// Export multiple sets (with all their referenced songs) as a single JSON bundle.
export async function exportSetsJson(sets, allSongs, { ink = false } = {}) {
  const fresh = await loadSongs();
  const songMap = new Map(fresh.map(s => [s.id, s]));
  const songs = [];
  const seen  = new Set();
  for (const set of sets) {
    for (const id of set.songIds) {
      if (!seen.has(id)) {
        const song = songMap.get(id) || allSongs.find(s => s.id === id);
        if (song) { songs.push(song); seen.add(id); }
      }
    }
  }
  const date = new Date().toISOString().slice(0, 10);
  const customChords = loadCustomChords();
  const pdfs = await collectPdfBackups(songs);
  const inked = await inkPart(ink, songs);
  const payload = JSON.stringify({ type: 'cue-sets', version: 2, appVersion: APP_VERSION, sets, songs, customChords, ...chordLibrarySnapshot(), pdfs, ...inked }, null, 2);
  download(`cue-sets-${date}.json`, payload, 'application/json');
}

// Export a selection of songs as a JSON bundle. Named after a book, the file
// offers that name again when it is imported.
export async function exportSongsJson(selectedSongs, name = null, { ink = false } = {}) {
  const fresh = await loadSongs();
  const songMap = new Map(fresh.map(s => [s.id, s]));
  const songs = selectedSongs.map(s => songMap.get(s.id) || s);
  const date = new Date().toISOString().slice(0, 10);
  const pdfs = await collectPdfBackups(songs);
  const inked = await inkPart(ink, songs);
  const payload = JSON.stringify({ type: 'cue-songs', version: 2, appVersion: APP_VERSION, songs, pdfs, ...inked }, null, 2);
  download(`${name ? sanitizeFilename(name) : `cue-export-${date}`}.json`, payload, 'application/json');
}

export async function importCho() {
  const { content } = await readFile('.cho,.chopro,.txt');
  return parseCho(content);
}

// ---- Share (Web Share Level 2, download fallback) ---------------------------

// True when the OS share sheet can take a .json FILE (iOS Safari, Android
// Chrome, some desktop). Where false (Firefox, most desktop), callers fall back
// to a download. Used to show/hide the "Share…" export option.
// Desktop Chrome (as of 2026-10) says yes here, then refuses the real share
// with "NotAllowedError: Permission denied" — .json isn't on its list of
// shareable file types. Left showing on purpose, in the hope Chrome catches
// up; until then shareJsonFile's refusal message tells the user what happened.
export function canShareFiles() {
  try {
    const probe = new File(['{}'], 'probe.json', { type: 'application/json' });
    return typeof navigator !== 'undefined' && !!navigator.canShare && navigator.canShare({ files: [probe] });
  } catch { return false; }
}

// Hand a JSON payload to the OS share sheet as a file so the user can pick Mail
// (attachment + subject pre-filled from `title`, a note from `text`) or any other
// target. Falls back to a normal download. Returns 'shared' | 'cancelled' | 'downloaded'.
async function shareJsonFile(payload, filename, { title, text } = {}) {
  const file = new File([payload], filename, { type: 'application/json' });
  if (canShareFiles()) {
    try {
      await navigator.share({ files: [file], title, text });
      return 'shared';
    } catch (err) {
      if (err?.name === 'AbortError') return 'cancelled'; // user dismissed the sheet
      // any other share failure → fall through to a download. Logged, because
      // the download lands quietly in the saved export folder and otherwise
      // nothing says the share never happened, or why.
      console.warn('Share failed, saving the file instead:', err?.name, err?.message);
      await download(filename, payload, 'application/json', {
        note: 'Sharing didn’t work here, so Cue saved the file instead. Attach it to an email yourself.',
      });
      return 'downloaded';
    }
  }
  await download(filename, payload, 'application/json');
  return 'downloaded';
}

// Share the selected song(s) as a .json (single-song bundle when one is picked).
export async function shareSongsJson(selectedSongs, name = null, { ink = false } = {}) {
  const fresh = await loadSongs();
  const songMap = new Map(fresh.map(s => [s.id, s]));
  const songs = selectedSongs.map(s => songMap.get(s.id) || s);
  const one = songs.length === 1 ? songs[0] : null;
  const date = new Date().toISOString().slice(0, 10);
  const pdfs = await collectPdfBackups(songs);
  const inked = await inkPart(ink, songs);
  const payload = one
    ? JSON.stringify({ type: 'cue-song', version: 2, appVersion: APP_VERSION, song: one, pdfs, ...inked }, null, 2)
    : JSON.stringify({ type: 'cue-songs', version: 2, appVersion: APP_VERSION, songs, pdfs, ...inked }, null, 2);
  const filename = one ? `${sanitizeFilename(one.metadata?.title)}.json` : `${name ? sanitizeFilename(name) : `cue-songs-${date}`}.json`;
  const title = one ? `Cue song: ${one.metadata?.title || 'Untitled'}` : `Cue songs (${songs.length})`;
  const text  = `${one ? `"${one.metadata?.title || 'Untitled'}"` : `${songs.length} songs`} from Cue. Open in Cue: Import → pick this .json file.`;
  return shareJsonFile(payload, filename, { title, text });
}

// Share the selected set(s) + their songs as a .json (single-set bundle for one).
export async function shareSetsJson(sets, allSongs, { ink = false } = {}) {
  const fresh = await loadSongs();
  const songMap = new Map(fresh.map(s => [s.id, s]));
  const songs = [];
  const seen  = new Set();
  for (const set of sets) {
    for (const id of set.songIds) {
      if (!seen.has(id)) {
        const song = songMap.get(id) || allSongs.find(s => s.id === id);
        if (song) { songs.push(song); seen.add(id); }
      }
    }
  }
  const customChords = loadCustomChords();
  const pdfs = await collectPdfBackups(songs);
  const inked = await inkPart(ink, songs);
  const one = sets.length === 1 ? sets[0] : null;
  const date = new Date().toISOString().slice(0, 10);
  const tagged = chordLibrarySnapshot();
  const payload = one
    ? JSON.stringify({ type: 'cue-set', version: 2, appVersion: APP_VERSION, set: one, songs, customChords, ...tagged, pdfs, ...inked }, null, 2)
    : JSON.stringify({ type: 'cue-sets', version: 2, appVersion: APP_VERSION, sets, songs, customChords, ...tagged, pdfs, ...inked }, null, 2);
  const filename = one ? `${sanitizeFilename(one.name)}.json` : `cue-sets-${date}.json`;
  const title = one ? `Cue set: ${one.name}` : `Cue sets (${sets.length})`;
  const text  = `${one ? `"${one.name}"` : `${sets.length} sets`} from Cue. Open in Cue: Import → pick this .json file.`;
  return shareJsonFile(payload, filename, { title, text });
}

// ---- JSON bundles -----------------------------------------------------------

export async function exportSongJson(song, { ink = false } = {}) {
  const pdfs = await collectPdfBackups([song]);
  const inked = await inkPart(ink, [song]);
  const payload = JSON.stringify({ type: 'cue-song', version: 2, appVersion: APP_VERSION, song, pdfs, ...inked }, null, 2);
  download(`${sanitizeFilename(song.metadata.title)}.json`, payload, 'application/json');
}

// Exports a set + every song it references as a single portable bundle.
export async function exportSetJson(set, allSongs, { ink = false } = {}) {
  const fresh = await loadSongs();
  const songMap = new Map(fresh.map(s => [s.id, s]));
  const songs = set.songIds.map(id => songMap.get(id) || allSongs.find(s => s.id === id)).filter(Boolean);
  const customChords = loadCustomChords();
  const pdfs = await collectPdfBackups(songs);
  const inked = await inkPart(ink, songs);
  const payload = JSON.stringify({ type: 'cue-set', version: 2, appVersion: APP_VERSION, set, songs, customChords, ...chordLibrarySnapshot(), pdfs, ...inked }, null, 2);
  download(`${sanitizeFilename(set.name)}.json`, payload, 'application/json');
}

// Returns the parsed bundle — handles both old 'cue-setlist' and new 'cue-set' types.
export async function importJson() {
  const { content } = await readFile('.json');
  let data;
  try { data = JSON.parse(content); } catch { throw new Error('Invalid JSON file'); }
  if (!data.type || !data.version) throw new Error('Not a valid Cue file');
  // Normalise old bundle format
  if (data.type === 'cue-setlist' && data.setlist) {
    data = { ...data, type: 'cue-set', set: data.setlist };
  }
  return data;
}

// Full library backup — all songs + all sets + custom chords in one file. PDF
// songs' bytes ride along as base64 under `pdfs` (version 3) so a restore brings
// the lead sheets back; older v2 backups simply have no `pdfs`. Books and their
// shelves ride along under `books` (books.js); a backup without them restores
// every song as one of yours, as it always was. Ink (`annotations`) and the
// Shared with me list (`sharedWithMe`) ride along too, so a reinstalled app
// gets them back; a backup without them restores none, as before.
export async function exportBackup() {
  const exportedAt = new Date().toISOString();
  const [songs, sets, books, annotations] = await Promise.all([loadSongs(), loadSets(), loadBooks(), loadAllAnnotations()]);
  const sharedWithMe = loadSavedShares();
  const date = new Date().toISOString().slice(0, 10);
  const customChords = loadCustomChords();
  const pdfs = await collectPdfBackups(songs); // { songId: base64 }
  const payload = JSON.stringify({ type: 'cue-backup', version: 3, appVersion: APP_VERSION, schemaVersion: SCHEMA_VERSION, exportedAt, songs, sets, books, customChords, ...chordLibrarySnapshot(), pdfs, annotations, sharedWithMe }, null, 2);
  const saved = await download(`cue-backup-${date}.json`, payload, 'application/json');
  // Cancelled isn't a backup, so the reminder stays.
  if (saved?.ok) noteBackup(exportedAt);
  return saved;
}

// Plain-text set export — numbered song list for sharing via message/print.
export async function exportSetText(set, allSongs) {
  function csvField(val) {
    const s = String(val ?? '');
    return s.includes(',') || s.includes('"') || s.includes('\n') ? `"${s.replace(/"/g, '""')}"` : s;
  }
  const rows = [
    'Title,Artist,Key',
    ...set.songIds.map(id => {
      const song = allSongs.find(s => s.id === id);
      return [
        csvField(song?.metadata?.title || 'Untitled'),
        csvField(song?.metadata?.artist || ''),
        csvField(song?.metadata?.key || ''),
      ].join(',');
    }),
  ];
  download(`${sanitizeFilename(set.name)}.csv`, rows.join('\n'), 'text/csv');
}
