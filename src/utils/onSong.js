// Reads what OnSong writes, so songs and sets made there come into Cue:
//
//   .onsong   one song as text, or a set: the songs one after another with a
//             line of --- between them. A set's file has its songs but not its
//             name, which is the file's.
//   .backup   the whole library: a zip holding an SQLite database, and the PDFs.
//
// Worked out from Howard's own two files (December 2026). A chart is text with
// the title and artist on its first lines, then Key:, Tempo:, Capo: and the
// like, then the song, its chords above the words or in brackets.
//
// Not brought in: drawings, whose place on OnSong's page isn't Cue's; audio and
// pictures; and a key per set, since a Cue song has one key everywhere (keyIn).
import { unzipSync } from 'fflate';
import { openSqlite } from './sqliteRead.js';
import { normalizeTitle } from './contentHash.js';
import { parseCho } from './fileIO.js';
import { asSounding } from './printedCapo.js';
import { convertToBrackets, detectChordStyle } from './chordStyle.js';
import { isChordLine } from './visualImport.js';
import { capoInLine } from './readChart.js';
import { mmss } from './duration.js';
import { timeSigOrEmpty } from './timeSig.js';
import { KEY_NAMES, capoFrets, semitonesBetween, transposeKey } from './transpose.js';

export const isOnSong = (name = '') => /\.onsong$/i.test(name);
export const isOnSongBackup = (name = '') => /\.(?:backup|archive|onsongarchive|onsongbackup|zip)$/i.test(name);

export const LIBRARY = 'OnSong.sqlite3';
const keyOf = (v) => { const k = String(v ?? '').trim(); return KEY_NAMES.includes(k) ? k : ''; };
const tempoOf = (v) => { const n = Math.round(parseFloat(v)); return n > 0 && n < 1000 ? String(n) : ''; };

// What a header line fills in. One it can't read whole stays in the song.
const HEADERS = {
  title: (v) => ({ title: v }), artist: (v) => ({ artist: v }),
  key: (v) => ({ key: keyOf(v) }),
  tempo: (v) => ({ tempo: /^\d{1,3}(?:\.\d+)?\s*(?:bpm)?$/i.test(v) ? tempoOf(v) : '' }),
  time: (v) => ({ timeSig: timeSigOrEmpty(v) }), 'time signature': (v) => ({ timeSig: timeSigOrEmpty(v) }),
  capo: (v) => ({ capo: capoInLine(`capo ${v}`) }),
  duration: (v) => ({ duration: /^\d{1,2}:[0-5]\d$/.test(v) ? v : '' }),
};

/**
 * One OnSong chart → { metadata, text }, text as it was typed less the lines
 * that became metadata. `known` is what the library says of it: { title,
 * artist }. With it, only lines that repeat it are taken off; without, the
 * first line is the title and the second the artist.
 */
export function readOnSongChart(content = '', known = null) {
  const lines = String(content).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n').split('\n');
  const found = { title: known?.title || '', artist: known?.artist || '' };
  const blank = () => { while (lines.length && !lines[0].trim()) lines.shift(); };
  const plain = (l) => l?.trim() && !/^\s*\{/.test(l) && !/^[^:]{1,30}:/.test(l) && !isChordLine(l) && !/\[[A-G]/.test(l);
  blank();
  if (known ? normalizeTitle(lines[0]) === normalizeTitle(known.title) : plain(lines[0])) {
    const title = lines.shift().trim();
    found.title ||= title;
    if (known?.artist ? normalizeTitle(lines[0]) === normalizeTitle(known.artist) : !known && plain(lines[0])) {
      const artist = lines.shift().trim();
      found.artist ||= artist;
    }
  }
  if (/^artist name$/i.test(found.artist)) found.artist = '';        // OnSong's own blank form
  // The header is the lines up to the first empty one, or the first that is song.
  const kept = [];
  while (lines[0]?.trim() && !isChordLine(lines[0])) {
    const m = lines[0].match(/^\s*([A-Za-z][A-Za-z ]{0,20}?)\s*:\s*(\S.*?)\s*$/);
    if (!m) break;
    const [field, value] = Object.entries(HEADERS[m[1].toLowerCase()]?.(m[2]) || {})[0] || [];
    if (value) found[field] ||= value; else if (!/^capo\s*:\s*0$/i.test(lines[0].trim())) kept.push(lines[0]);
    lines.shift();
  }
  // The dot keeps the first line's indent, which places its chords: parseCho
  // trims what it gives back.
  const cho = parseCho(['.', ...kept, ...lines].join('\n'));
  for (const [f, v] of Object.entries(cho.metadata)) if (v) found[f] ||= v;
  found.key = keyOf(found.key) || '';
  // A > or < alone at the very end, after a run of empty lines, only holds the
  // page open in OnSong; in Cue it would be printed as a line of the song.
  const text = cho.text.slice(1).replace(/^(?:[ \t]*\n)+/, '').replace(/(?:\n\s*[<>]?[ \t]*)+$/, '');
  return { metadata: Object.fromEntries(Object.entries(found).filter(([, v]) => v)), text };
}

/**
 * What to save: the chart as Cue keeps it, shown in `shownKey` when OnSong had
 * it transposed. A chart with a capo is typed as the shapes you play, and Cue
 * keeps a song as it sounds (printedCapo.js), so both keys go up by the capo.
 */
export function onSongToCue({ metadata, text }, shownKey = '') {
  const frets = capoFrets(metadata);
  if (frets && detectChordStyle(text) === 'over') text = convertToBrackets(text);
  const chart = asSounding({ metadata, text });
  const shown = keyOf(shownKey) && metadata.key ? transposeKey(shownKey, frets) || '' : '';
  const style = detectChordStyle(chart.text);
  return { ...chart, ...(style ? { chordStyle: style } : {}), ...(shown && semitonesBetween(chart.metadata.key, shown) ? { displayKey: shown } : {}) };
}

/** A .onsong file → its charts, one or, for a set, several. */
export function readOnSongText(content = '') {
  const text = String(content).replace(/^\uFEFF/, '').replace(/\r\n?/g, '\n');
  return text.split(/^---[ \t]*\n(?=[ \t]*[^\s-])/m).filter(p => p.trim()).map(p => readOnSongChart(p));
}

// A song's settings in OnSong are JSON, or in older songs an Apple property list.
function setting(notes, name) {
  const s = String(notes ?? '').trim();
  if (s.startsWith('{')) { try { return JSON.parse(s)[name] ?? ''; } catch { return ''; } }
  return s.match(new RegExp(`<key>${name}</key>\\s*<(?:integer|real|string)>([^<]*)<`))?.[1] ?? '';
}

/**
 * An OnSong backup's bytes → { songs, sets, books, pdf }. Throws when it isn't one.
 *
 * songs: Map of id → { id, title, artist, kind: 'text'|'pdf'|'other', file,
 *   shownKey, chart() → { metadata, text } }
 * sets, newest first: { id, name, made (Date or null), byTitle, missing,
 *   items: [{ id, shownKey }] }. `missing` counts songs no longer in OnSong.
 * books, by name: { id, name, items: [{ id }] }, in no order OnSong gives. A
 *   song can be in several.
 * pdf(song): its bytes, or null when the backup hasn't got them.
 */
export function readOnSongBackup(data) {
  const zip = data instanceof Uint8Array ? data : new Uint8Array(data);
  const take = (name) => unzipSync(zip, { filter: (f) => f.name.normalize() === name.normalize() });
  const bytes = Object.values(take(LIBRARY))[0];
  if (!bytes) throw new Error('not an OnSong backup');
  const db = openSqlite(bytes);
  if (!db.tables.includes('Song')) throw new Error('not an OnSong library');

  const songs = new Map();
  for (const r of db.rows('Song')) {
    if (r.deleted) continue;
    const file = r.usefile ? String(r.filepath || '') : '';
    songs.set(r.ID, {
      id: r.ID, title: String(r.title || '').trim() || 'Untitled', artist: String(r.byline || '').trim(), file,
      kind: !r.usefile ? 'text' : /\.pdf$/i.test(file) ? 'pdf' : 'other',
      shownKey: keyOf(r.transposedKey), content: String(r.content || ''),
      chart() {
        const own = { title: this.title, artist: this.artist };
        const { metadata, text } = this.kind === 'text' ? readOnSongChart(r.content || '', own) : { metadata: Object.fromEntries(Object.entries(own).filter(([, v]) => v)), text: '' };
        const said = {
          key: keyOf(r.key), capo: Number(r.capo) > 0 ? String(r.capo) : '', tempo: tempoOf(setting(r.notes, 'tempo')),
          timeSig: timeSigOrEmpty(setting(r.notes, 'timeSignature')), duration: Number(r.duration) > 0 ? mmss(Number(r.duration)) : '',
        };
        // The song's own title and artist are the library's; the rest is what
        // OnSong is using, which can have moved on from what the chart says.
        for (const [f, v] of Object.entries(said)) if (v) metadata[f] = v;
        return { metadata, text };
      },
    });
  }

  const listed = new Map();
  for (const r of db.rows('SongSetItem')) listed.set(r.setID, [...(listed.get(r.setID) || []), r]);
  const sets = db.rows('SongSet').map(r => {
    const all = (listed.get(r.ID) || []).filter(i => i.songID).sort((a, z) => a.orderIndex - z.orderIndex);
    const items = all.filter(i => songs.has(i.songID)).map(i => ({ id: i.songID, shownKey: keyOf(i.transposedKey) }));
    const at = Number(r.created) * 1000;
    return { id: r.ID, name: String(r.title || '').trim() || 'Untitled Set', made: at > 0 ? new Date(at) : null, byTitle: r.orderMethod === 'title', items, missing: all.length - items.length };
  }).sort((a, z) => (z.made || 0) - (a.made || 0));

  const shelved = new Map();
  for (const r of db.rows('CollectionSong')) if (songs.has(r.songID)) shelved.set(r.collectionID, [...(shelved.get(r.collectionID) || []), { id: r.songID }]);
  const books = db.rows('Collection').map(r => ({ id: r.ID, name: String(r.name || '').trim() || 'Untitled Book', items: shelved.get(r.ID) || [] }))
    .filter(b => b.items.length).sort((a, z) => a.name.localeCompare(z.name, undefined, { numeric: true }));

  return { songs, sets, books, pdf: (song) => (song.kind === 'pdf' ? Object.values(take(song.file))[0] || null : null) };
}

/** A .onsong set as the same kind of library as a backup's: one set of its songs. */
export function onSongSet(charts, name) {
  const songs = new Map(charts.map((c, i) => [`${i}`, {
    id: `${i}`, title: c.metadata.title || `Song ${i + 1}`, artist: c.metadata.artist || '', kind: 'text', file: '', shownKey: '', content: c.text, chart: () => c,
  }]));
  return { songs, books: [], sets: [{ id: 'set', name, made: null, byTitle: false, missing: 0, items: [...songs.keys()].map(id => ({ id, shownKey: '' })) }], pdf: () => null };
}

/**
 * The key to show a song in, coming in with `sets`. OnSong has one for the song
 * and one for it in each set. When the sets agree, theirs is the one it is
 * played in; when they differ, or it is in none, it is the song's own.
 * Returns { key, differ }.
 */
export function keyIn(song, sets) {
  const keys = new Set(sets.flatMap(s => s.items).filter(i => i.id === song.id && i.shownKey).map(i => i.shownKey));
  return keys.size === 1 ? { key: [...keys][0], differ: false } : { key: song.shownKey, differ: keys.size > 1 };
}

/** The songs a choice of sets and books brings in, each once, or every song there is. */
export function songsOf(library, sets, everything = false) {
  const ids = new Set(sets.flatMap(s => s.items.map(i => i.id)));
  if (everything) for (const id of library.songs.keys()) ids.add(id);
  return [...ids].map(id => library.songs.get(id));
}

/**
 * The songs, A to Z, that had drawings, which stay behind: on the song itself,
 * or on it in one of `sets`. Only SongbookPro's say (songbookPro.js).
 */
export function drawnSongs(songs, sets) {
  const inSets = new Set(sets.flatMap(s => s.items).filter(i => i.drawn).map(i => i.id));
  return songs.filter(s => s.drawn || inSets.has(s.id)).sort((a, z) => a.title.localeCompare(z.title, undefined, { numeric: true }));
}

/** Songs that are the same twice over in OnSong → id to the first one's id. */
export function sameSongs(songs) {
  const first = new Map(), same = new Map();
  for (const s of songs) {
    if (s.kind !== 'text') continue;
    const k = JSON.stringify([normalizeTitle(s.title), normalizeTitle(s.artist), s.content.replace(/\s+/g, ' ').trim()]);
    if (first.has(k)) same.set(s.id, first.get(k)); else first.set(k, s.id);
  }
  return same;
}

