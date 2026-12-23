// Reads a MobileSheets set list export (.msf), so a set made there comes into
// Cue: the set's name and order, each song's title, artist and key, and its
// file — a PDF, or a ChordPro or text chart — with the pages it uses.
//
// The format isn't published. This is worked out from three exports made in
// December 2026 (Mac and iPad), so it reads only what it recognises and says
// what it couldn't. Numbers are big-endian; a string is a 16-bit length and
// UTF-8. The file is a run of records, each opening FF FF and two bytes:
//
//   01 01  a set:   name, then how many songs it has (32 bits)
//   01 20  a song:  title, 10 bytes, a list of artists, 26 bytes, a list of keys
//                   (a list is a 32-bit count, then the strings)
//   05 01  a file:  8 bytes, the pages used ("47", "176-178"), the file's name,
//                   22 bytes, its size (32 bits), its path, then its bytes
//
// A file several songs use is written out once, at the first of them. For the
// rest the next record follows the path at once, and the path says which file.
// Ink made in MobileSheets isn't in the export at all.

const MAGIC = [0xff, 0x0f, 0x98, 0x34];
const SET = 0x0101, SONG = 0x0120, FILE = 0x0501;
const utf8 = new TextDecoder('utf-8', { fatal: true });

export const isMsf = (name = '') => /\.msf$/i.test(name);
// The set list as titles and file names only (.mss), and a whole-library
// backup (.msb). Cue can't bring in either.
export const isOtherMobileSheets = (name = '') => /\.ms[sb]$/i.test(name);

/** "10-11", "47", "1-2,5" → [10, 11], [47], [1, 2, 5]. Null if it isn't pages. */
export function pageList(text = '') {
  const pages = [];
  for (const part of String(text).split(',')) {
    const m = part.trim().match(/^(\d{1,5})(?:\s*-\s*(\d{1,5}))?$/);
    if (!m) return null;
    const from = Number(m[1]), to = Number(m[2] ?? m[1]);
    if (from < 1 || to < from) return null;
    for (let p = from; p <= to; p++) pages.push(p);
  }
  return pages;
}

const kindOf = (name) => (/\.pdf$/i.test(name) ? 'pdf' : /\.(cho|chopro|chordpro|crd|pro|txt)$/i.test(name) ? 'text' : 'other');

/**
 * Read an .msf file's bytes. Returns { sets: [{ name, declared, songs }] },
 * each song { title, artist, key, pages, pageText, fileName, kind, bytes }:
 * `kind` 'pdf' | 'text' | 'other', `bytes` null when the file isn't there.
 * `declared` is how many songs the set says it has. Throws when it isn't one.
 */
export function readMsf(data) {
  const b = data instanceof Uint8Array ? data : new Uint8Array(data);
  if (!MAGIC.every((v, i) => b[i] === v)) throw new Error('not a MobileSheets set');
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);

  // Strings read at `pos`; anything that runs off the end throws, and the
  // record it was in is passed over.
  let pos = 0;
  const u32 = () => { const v = view.getUint32(pos); pos += 4; return v; };
  const str = () => {
    const n = view.getUint16(pos);
    if (pos + 2 + n > b.length) throw new RangeError('past the end');
    const s = utf8.decode(b.subarray(pos + 2, pos + 2 + n));
    pos += 2 + n;
    return s;
  };
  const list = () => {
    const n = u32();
    if (n > 50) throw new RangeError('not a list');
    return Array.from({ length: n }, str);
  };
  const attempt = (read) => { const at = pos; try { return read(); } catch { pos = at; return null; } };

  const sets = [];
  const files = new Map();      // path and size → bytes
  let song = null;

  let at = 0;
  while (at + 4 <= b.length) {
    if (b[at] !== 0xff || b[at + 1] !== 0xff) { at++; continue; }
    const type = view.getUint16(at + 2);
    pos = at + 4;
    if (type === SET) {
      const set = attempt(() => ({ name: str().trim(), declared: u32(), songs: [] }));
      if (set) { sets.push(set); song = null; at = pos; continue; }
    } else if (type === SONG) {
      const title = attempt(str);
      if (title !== null) {
        at = pos;
        song = { title: title.trim(), artist: '', key: '', parts: 0 };
        pos += 10;
        const artists = attempt(list);
        if (artists) {
          song.artist = artists.join(', ').trim();
          pos += 26;
          const key = attempt(list)?.[0]?.trim() || '';
          if (/^[A-G][#b♯♭]?m?$/.test(key)) song.key = key.replace('♯', '#').replace('♭', 'b');
        }
        if (!sets.length) sets.push({ name: '', declared: 0, songs: [] });
        continue;
      }
    } else if (type === FILE && song) {
      const file = attempt(() => {
        pos += 8;
        const pageText = str(), fileName = str();
        pos += 22;
        const size = u32();
        return { pageText, fileName, size, path: str() };
      });
      if (file?.fileName) {
        const id = `${file.path}|${file.size}`;
        const again = b[pos] === 0xff && b[pos + 1] === 0xff;
        if (!again && file.size && pos + file.size <= b.length) {
          files.set(id, b.subarray(pos, pos + file.size));
          pos += file.size;
        }
        // A song made of several files comes in as one song for each.
        song.parts++;
        const { title, artist, key, parts } = song;
        sets[sets.length - 1].songs.push({
          title: `${title || file.fileName.replace(/\.[^.]+$/, '')}${parts > 1 ? ` (part ${parts})` : ''}`,
          artist, key, pages: pageList(file.pageText), pageText: file.pageText,
          fileName: file.fileName, kind: kindOf(file.fileName), id, bytes: null,
        });
        at = pos;
        continue;
      }
    }
    at += 1;
  }

  for (const set of sets) for (const s of set.songs) { s.bytes = files.get(s.id) || null; }
  const found = sets.filter(s => s.songs.length || s.name);
  if (!found.length) throw new Error('no songs found');
  return { sets: found };
}
