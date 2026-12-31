// Reads what SongbookPro writes, a backup (.sbpbackup) or a set it shares
// (.sbp), into the same kind of library as an OnSong backup's (onSong.js), so
// the same window and import take it from there.
//
// The file is a zip: dataFile.txt, a version line and then JSON holding every
// song and set, and the PDFs in pdf/. Worked out from one real backup (December
// 2026: 1,121 songs, 361 sets) and one shared set, which is the same with fewer in it.
//
//   key        half steps up from A, always the major name, even of a minor
//              song. 0, which is A, is also what it says when nobody set one.
//   KeyShift   the song's transposing. A set's keyOfset is that set's, counted
//              from the original key too, not on top of KeyShift.
//   Capo       a chart is written as it sounds and the capo brings the chords
//              down to the shapes, just as in Cue: G with capo 2 shows F. A set
//              has its own, as with the key.
//   Duration2  the length typed in. Duration is the auto-scroll's time, which
//              stands in when there is no other.
//   SyncId     empty in a shared set, where Id is only that device's count and
//              another device's song can have the same.
//   Deleted    a deleted song stays in the file, and in the sets it was in.
//
// Not brought in: drawings, whose strokes are placed on SongbookPro's own page
// and not by the words, so only which songs had them (`drawn`); tags,
// notes, section order, song number and copyright, which Cue has no place for.
// Most people type the capo into the song instead of setting it, and that is
// read too (typedCapo).
import { unzipSync, strFromU8 } from 'fflate';
import { normalizeTitle } from './contentHash.js';
import { parseChordPro } from './chordPro.js';
import { mmss } from './duration.js';
import { printedCapo, withoutCapo } from './printedCapo.js';
import { keyFromChords } from './recommendSet.js';
import { youtubeLineInfo } from './readChart.js';
import { timeSigOrEmpty } from './timeSig.js';
import { MAX_CAPO, keyPitch, transposeKey } from './transpose.js';
import { sectionLabelOf } from './visualImport.js';

export const isSongbookPro = (name = '') => /\.sbp(?:backup)?$/i.test(name);

/** Does the library read from a file hold one set and no song outside it? */
export const isOneSet = ({ sets, songs }) => sets.length === 1 && new Set(sets[0].items.map(i => i.id)).size === songs.size;

const NOTHING = /^\s*\{\s*(?:sot|eot|sog|eog|(?:start|end)_of_(?:tab|grid))\s*\}\s*$/i;
const COMMENT = /^\s*\{\s*(?:c|comment)\s*:\s*(.*?)\s*\}\s*$/i;

/** A SongbookPro chart as Cue writes one: no word of it lost, only its marks. */
export function songbookProChart(content = '') {
  const lines = [];
  const source = String(content).replace(/\r\n?|[\u2028\u2029]/g, '\n').replace(/[\u200b\ufeff]/g, '').replace(/[\u00a0\u2005]/g, ' ')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')
    .replace(/\[\*([^\]\n]+)\]/g, '[$1]')       // [*x2]: words above the line, not a chord
    .replace(/\[[A-G][^\]\n]*\]/g, (m) => m.replace(/♯/g, '#').replace(/♭/g, 'b'));
  for (const line of source.split('\n')) {
    if (NOTHING.test(line)) continue;
    // {c: Chorus} is how it writes its headings, and Cue doesn't show a {c:}.
    const said = line.match(COMMENT);
    if (!said) lines.push(line);
    else if (said[1]) lines.push(sectionLabelOf(`[${said[1]}]`) === said[1] ? `[${said[1]}]` : said[1]);
  }
  while (lines.length && !lines[0].trim()) lines.shift();
  while (lines.length && !lines.at(-1).trim()) lines.pop();
  // Cue puts a heading on the line after it, so of two with nothing between
  // only the last would show, and one at the very end not at all: those become
  // plain lines.
  let held = -1;
  const plain = () => { if (held >= 0) lines[held] = lines[held].trim().slice(1, -1); };
  lines.forEach((line, i) => {
    if (!line.trim()) return;
    if (sectionLabelOf(line)) { plain(); held = i; } else held = -1;
  });
  plain();
  return lines.join('\n');
}

const same = (a, b) => { const x = keyPitch(a), y = keyPitch(b); return !!x && !!y && x.pc === y.pc && x.minor === y.minor; };
const tonic = (chord = '') => { const m = chord.match(/^([A-G][#b]?)(m(?!aj))?/); return m ? m[1] + (m[2] || '') : ''; };

/**
 * The key to give a song. SongbookPro's, but by its minor name when the chart
 * starts or ends on that minor chord and on neither end on the major; and none
 * when it says A, never moved, and the chords don't.
 */
export function songbookProKey(key, text, moved = false) {
  const major = key >= 0 && key < 12 ? transposeKey('A', key) : '';
  if (!major) return '';
  const chords = parseChordPro(text).flatMap(l => (l.type === 'chords' ? l.segments : [])).map(s => s.chord).filter(c => /^[A-G]/.test(c || ''));
  const guess = chords.length ? keyFromChords(chords, chords.at(-1)) : '';
  const minor = transposeKey('F#m', key);
  const ends = [tonic(chords[0]), tonic(chords.at(-1))];
  if (same(guess, minor) && ends.some(e => same(e, minor)) && !ends.some(e => same(e, major))) return minor;
  return key === 0 && !moved && !same(guess, major) && !same(guess, minor) ? '' : major;
}

/**
 * The capo typed into a chart, as a fret, or ''. Only from a line that says
 * nothing else, "Capo 3" or "CAPO: 1st fret": "capo 2??", "Capo 3 (Dana)" and
 * "Capo 2nd fret (F#m)" may not be how the chart is played. Nor when the song
 * gives two different ones. The line stays in the song.
 */
export function typedCapo(text) {
  const lines = String(text).split('\n').filter(l => /capo/i.test(l));
  const all = new Set(lines.map(printedCapo).filter(Boolean));
  const clear = lines.some(l => printedCapo(l) && !/[\p{L}\d?]/u.test(withoutCapo(l)));
  return clear && all.size === 1 ? [...all][0] : '';
}

// Is there a stroke in a drawing? It is base64 of a list whose strokes come
// first, each marked 10; one drawn and rubbed out again is still kept, without.
const hasInk = (drawing) => { try { return !!drawing && atob(String(drawing).slice(0, 4)).charCodeAt(0) === 10; } catch { return false; } };

const fret = (n) => (n > 0 && n <= MAX_CAPO ? n : 0);

const day = (date) => {
  if (/T.*Z$/.test(date)) return new Date(date);        // by the world's clock: the day it was here
  const m = String(date || '').match(/^(\d{4})-(\d\d)-(\d\d)/); return m && Number(m[1]) > 1970 ? new Date(+m[1], m[2] - 1, +m[3]) : null; };

/**
 * A song's chart as Cue keeps it, coming in with `sets`. Its capo setting is
 * the sets' when they agree on one, else its own, as with the key (keyIn). It
 * goes on after onSongToCue, which is for a capo typed over the shapes.
 */
export function withCapo(song, sets, toCue) {
  const own = song.chart();
  if (song.capo === undefined) return toCue(own);
  const theirs = new Set(sets.flatMap(s => s.items).filter(i => i.id === song.id).map(i => i.capo));
  const capo = theirs.size === 1 ? [...theirs][0] : song.capo;
  if (!capo) return toCue(own);
  const { capo: _typed, ...metadata } = own.metadata;
  const cue = toCue({ ...own, metadata });
  return { ...cue, metadata: { ...cue.metadata, capo: String(capo) } };
}

/**
 * SongbookPro keeps chords in the words, in brackets, and shows them above. So
 * a song from it is set to Over. Its text stays in brackets, which Cue draws
 * above too: rewriting it, as the editor's switch does, spoils a chart with
 * more on a chord than its name ([AM-G-F-G], in one real library of seven).
 */
export const chordsOver = (cue) => (cue.chordStyle === 'brackets' ? { ...cue, chordStyle: 'over', previewMode: 'over' } : cue);

/**
 * The file's bytes → { songs, sets, books, pdf }, as readOnSongBackup. Throws
 * when it isn't one. `name` is for a set that hasn't got one. A song without a
 * lasting id is marked `passing`.
 */
export function readSongbookPro(data, name = 'Untitled Set') {
  const zip = data instanceof Uint8Array ? data : new Uint8Array(data);
  const take = (name) => Object.values(unzipSync(zip, { filter: (f) => f.name === name }))[0];
  const bytes = take('dataFile.txt');
  if (!bytes) throw new Error('not a SongbookPro file');
  const text = strFromU8(bytes);
  const read = JSON.parse(text.slice(text.indexOf('{')));
  if (!Array.isArray(read.songs)) throw new Error('no songs in it');
  const rawSets = (read.sets || []).filter(s => s?.details && !s.details.Deleted);
  const moved = new Set(rawSets.flatMap(s => s.contents || []).filter(i => i.keyOfset).map(i => i.SongId));

  const songs = new Map(), idOf = new Map(), keys = new Map();
  const tidy = (v) => String(v || '').replace(/\s+/g, ' ').trim();
  for (const r of read.songs) {
    if (r.Deleted) continue;
    const id = r.SyncId ? String(r.SyncId) : `#${r.Id}`;
    const kind = r.type === 2 ? 'pdf' : 'text';
    const content = kind === 'text' ? songbookProChart(r.content) : '';
    const elsewhere = !!r.KeyShift || moved.has(r.Id);
    const key = kind === 'text' ? songbookProKey(r.key, content, elsewhere) : '';
    const metadata = Object.fromEntries(Object.entries({
      title: tidy(r.name) || 'Untitled', artist: tidy(r.author), key,
      tempo: r.TempoInt > 0 && r.TempoInt < 1000 ? String(r.TempoInt) : '', duration: r.Duration2 > 0 ? mmss(r.Duration2) : r.Duration > 0 ? mmss(r.Duration) : '',
      timeSig: timeSigOrEmpty(r.timeSig), youtubeUrl: youtubeLineInfo(tidy(r.Url))?.url || '',
      // A song moved to another key was typed with the capo of the first one.
      capo: elsewhere || fret(r.Capo) ? '' : typedCapo(content),
    }).filter(([, v]) => v));
    keys.set(r.Id, key);
    idOf.set(r.Id, id);
    songs.set(id, {
      id, title: metadata.title, artist: metadata.artist || '', kind, file: kind === 'pdf' ? `pdf/${r.content}` : '',
      shownKey: key ? transposeKey(key, r.KeyShift || 0) : '', content, drawn: hasInk(r.drawingPathsBackup), capo: fret(r.Capo), passing: !r.SyncId, chart: () => ({ metadata: { ...metadata }, text: content }),
    });
  }

  // Sets are often one name over and over, the place it was played, told apart
  // in SongbookPro by the date beside it. Cue shows no date, so those say it.
  const count = new Map();
  for (const { details } of rawSets) { const n = normalizeTitle(details.name); count.set(n, (count.get(n) || 0) + 1); }
  const sets = rawSets.map(({ details, contents = [] }) => {
    const all = contents.filter(i => i.SongId && !i.Deleted).sort((a, z) => a.Order - z.Order);
    const items = all.filter(i => idOf.has(i.SongId)).map(i => ({ id: idOf.get(i.SongId), shownKey: keys.get(i.SongId) ? transposeKey(keys.get(i.SongId), i.keyOfset || 0) : '', drawn: hasInk(i.drawingPathsBackup), capo: fret(i.Capo) }));
    const made = day(details.date), called = tidy(details.name) || name;
    const dated = count.get(normalizeTitle(details.name)) > 1 && made ? ` (${made.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })})` : '';
    return { id: String(details.SyncId || details.Id), name: called + dated, made, at: String(details.date || ''), byTitle: false, items, missing: all.length - items.length };
  }).filter(s => s.items.length + s.missing).sort((a, z) => (a.at < z.at ? 1 : a.at > z.at ? -1 : 0));

  return { songs, sets, books: [], pdf: (song) => (song.kind === 'pdf' ? take(song.file) || null : null) };
}
