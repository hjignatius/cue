// Two libraries into one, for when this device and Google Drive have both
// changed (driveSync.js). Plain values in and out: each library is a backup's
// contents, { songs, sets, books, annotations, customChordsByInstrument,
// hiddenChordsByInstrument, sharedWithMe, drivePdfs }.
//
// `base` is the copy both started from. It is what tells a song you deleted from
// one the other device added, so with it a deletion holds; without it (the first
// time a device connects) nothing is ever taken as deleted.
//
// Only a song changed on BOTH sides is asked about, whole: its words, key and
// chords belong together, and half of each could be neither. Which books it is
// in, sets, books and chord shapes are put together without asking.
import { books as onlyBooks, booksOf, placeIn } from './books.js';
import { contentHash, normalizeTitle } from './contentHash.js';

// The same whatever order the fields come in: two devices write them differently.
const say = (v) => JSON.stringify(v, (_k, x) => (x && typeof x === 'object' && !Array.isArray(x)
  ? Object.fromEntries(Object.keys(x).sort().map(k => [k, x[k]])) : x)) ?? 'none';
const same = (a, b) => say(a) === say(b);
const byId = (rows = [], key = 'id') => new Map(rows.map(r => [r[key], r]));
const time = (v) => Date.parse(v || '') || 0;
const later = (a, b) => (time(a) >= time(b) ? a : b);

// What isn't the song itself: when, whose, where from, which books.
const ASIDE = ['updatedAt', 'createdAt', 'bookId', 'moreBooks', 'mine', 'copiedFrom', 'source'];
function content(song) {
  if (!song) return null;
  const out = { ...song };
  for (const k of ASIDE) delete out[k];
  // Whether its PDF has been published is this account's business, not an edit.
  if (out.pdf) { out.pdf = { ...out.pdf }; delete out.pdf.uploaded; }
  return out;
}

// One value both could have changed: 'mine', 'theirs', or 'both' when they
// differ and neither is as it was.
function who(base, mine, theirs, hasBase) {
  if (same(mine, theirs)) return 'mine';
  if (hasBase && same(mine, base)) return 'theirs';
  if (hasBase && same(theirs, base)) return 'mine';
  return 'both';
}

// A list with no order worth asking about: what either added, less what either
// removed, in `first`'s order. Something added goes after what it came after.
export function mergeList(base, first, second, key = (x) => x) {
  const b = new Set((base || []).map(key)), s = new Set(second.map(key));
  const out = first.filter(x => s.has(key(x)) || !b.has(key(x)));
  const have = new Set(first.map(key));
  second.forEach((x, i) => {
    const k = key(x);
    if (have.has(k) || b.has(k)) return;
    have.add(k);
    let at = -1;
    for (let j = i - 1; j >= 0 && at < 0; j--) at = out.findIndex(y => key(y) === key(second[j]));
    out.splice(at < 0 ? (i === 0 ? 0 : out.length) : at + 1, 0, x);
  });
  return out;
}

// What makes two songs, or two books, the same one under different ids.
export const songMark = (s, lib) => `${normalizeTitle(s.metadata?.title)}|${contentHash(s)}|${lib.drivePdfs?.[s.id] || ''}`;
export const bookMark = (r) => `${r.kind}|${String(r.name || '').trim().replace(/\s+/g, ' ').toLowerCase()}`;

// The same song brought into two devices separately has two ids; so has a book
// of the same name. Theirs takes ours, so there is one of it and not two.
function matchUp(base, mine, theirs) {
  const known = byId(base?.songs), ours = byId(mine.songs), others = byId(theirs.songs);
  const songIds = new Map();
  const mark = songMark;
  // A PDF that isn't there can't be said to be the same one.
  const sure = (s, lib) => s.type !== 'pdf' || lib.drivePdfs?.[s.id];
  const free = new Map();
  for (const s of mine.songs) if (!others.has(s.id) && !known.has(s.id) && sure(s, mine)) free.set(mark(s, mine), s.id);
  for (const s of theirs.songs) {
    if (ours.has(s.id) || known.has(s.id) || !sure(s, theirs)) continue;
    const k = mark(s, theirs);
    if (free.has(k)) { songIds.set(s.id, free.get(k)); free.delete(k); }
  }
  const nameOf = bookMark;
  const theirBooks = byId(theirs.books), knownBooks = byId(base?.books), ourBooks = byId(mine.books);
  const named = new Map(mine.books.filter(r => !theirBooks.has(r.id)).map(r => [nameOf(r), r.id]));
  const bookIds = new Map();
  for (const r of theirs.books) {
    if (ourBooks.has(r.id) || knownBooks.has(r.id)) continue;
    const id = named.get(nameOf(r));
    if (id) bookIds.set(r.id, id);
  }
  const song = (id) => songIds.get(id) ?? id, book = (id) => bookIds.get(id) ?? id;
  const sets = theirs.sets.map(s => ({ ...s, songIds: (s.songIds || []).map(song) }));
  // And a set that is then the same set.
  const otherSets = byId(theirs.sets), knownSets = byId(base?.sets), ourSets = byId(mine.sets);
  const setKey = (s) => say([normalizeTitle(s.name), s.songIds]);
  const freeSets = new Map(mine.sets.filter(s => !otherSets.has(s.id) && !knownSets.has(s.id)).map(s => [setKey(s), s.id]));
  return {
    ...theirs,
    songs: theirs.songs.map(s => ({ ...(s.bookId ? placeIn(s, booksOf(s).map(book)) : s), id: song(s.id) })),
    sets: sets.map(s => {
      const id = !ourSets.has(s.id) && !knownSets.has(s.id) && freeSets.get(setKey(s));
      return id ? { ...s, id } : s;
    }),
    books: theirs.books.map(r => ({ ...r, id: book(r.id), ...(r.shelfId ? { shelfId: book(r.shelfId) } : {}) })),
    annotations: theirs.annotations.map(a => ({ ...a, songId: song(a.songId) })),
    drivePdfs: Object.fromEntries(Object.entries(theirs.drivePdfs || {}).map(([id, p]) => [song(id), p])),
  };
}

/**
 * Returns { data, clashes, counts }. `clashes` are the songs changed on both
 * sides that `picks` ({ songId: 'mine' | 'theirs' }) doesn't settle:
 * { id, title, mine: when, theirs: when, ink } — while there are any, `data`
 * holds this device's version of them and isn't to be used yet.
 */
export function combine({ base = null, mine, theirs: given, picks = {} }) {
  const theirs = matchUp(base, mine, given);
  const hasBase = !!base;
  const B = byId(base?.songs), M = byId(mine.songs), T = byId(theirs.songs);
  const inkB = byId(base?.annotations, 'songId'), inkM = byId(mine.annotations, 'songId'), inkT = byId(theirs.annotations, 'songId');
  const pdf = (lib, id) => lib?.drivePdfs?.[id] || null;
  const strokes = (a) => a?.strokes || null;

  const songs = [], annotations = [], drivePdfs = {}, clashes = [];
  let fromTheirs = 0;
  for (const id of new Set([...M.keys(), ...T.keys()])) {
    const b = B.get(id), m = M.get(id), t = T.get(id);
    const whole = (s, lib) => (s ? [content(s), pdf(lib, id)] : null);
    if (!m || !t) {
      // Here on one side only: added there, or deleted on the other. A deletion
      // holds unless the song was changed after you both had it.
      const [one, lib, ink] = m ? [m, mine, inkM] : [t, theirs, inkT];
      const kept = !b || !same(whole(one, lib), whole(b, base)) || !same(strokes(ink.get(id)), strokes(inkB.get(id)));
      if (!kept) continue;
      songs.push(one);
      if (strokes(ink.get(id))) annotations.push(ink.get(id));
      if (pdf(lib, id)) drivePdfs[id] = pdf(lib, id);
      if (!m) fromTheirs++;
      continue;
    }
    let side = who(whole(b, base), whole(m, mine), whole(t, theirs), hasBase && !!b);
    let inkSide = who(strokes(inkB.get(id)), strokes(inkM.get(id)), strokes(inkT.get(id)), hasBase && !!b);
    // Never seen together before, and only one is drawn on: nothing to choose.
    if (inkSide === 'both' && !b && (!strokes(inkM.get(id)) || !strokes(inkT.get(id)))) inkSide = strokes(inkM.get(id)) ? 'mine' : 'theirs';
    if (side === 'both' || inkSide === 'both') {
      const pick = picks[id];
      if (!pick) {
        const at = (s, a) => later(s.updatedAt, inkSide === 'both' ? a?.updatedAt : null) || null;
        clashes.push({ id, title: m.metadata?.title || t.metadata?.title || 'Untitled', mine: at(m, inkM.get(id)), theirs: at(t, inkT.get(id)), inkOnly: side !== 'both' });
      }
      if (side === 'both') side = pick || 'mine';
      if (inkSide === 'both') inkSide = pick || 'mine';
    }
    const [from, lib] = side === 'theirs' ? [t, theirs] : [m, mine];
    let song = { ...from };
    // The rest of the record, each part by itself.
    for (const k of ['copiedFrom', 'source', 'mine', 'createdAt']) {
      const w = who(b?.[k], m[k], t[k], hasBase && !!b);
      const v = w === 'theirs' ? t[k] : w === 'mine' ? m[k] : k === 'mine' ? (m[k] === true || t[k] === true) : m[k] ?? t[k];
      if (v === undefined) delete song[k]; else song[k] = v;
    }
    const inBooks = mergeList(b ? booksOf(b) : [], booksOf(m), booksOf(t));
    song = placeIn(song, inBooks);
    songs.push(song);
    if (pdf(lib, id)) drivePdfs[id] = pdf(lib, id);
    const ink = (inkSide === 'theirs' ? inkT : inkM).get(id);
    if (strokes(ink)) annotations.push(ink);
    if (side === 'theirs' || inkSide === 'theirs') fromTheirs++;
  }
  const here = new Set(songs.map(s => s.id));

  // Sets: a song added on either side is in, one taken out on either is out, in
  // the order of whichever changed the order (the later, if both did).
  const sets = [];
  const sB = byId(base?.sets), sM = byId(mine.sets), sT = byId(theirs.sets);
  const setBody = (s) => (s ? [s.name, s.songIds, s.sortMode || 'custom'] : null);
  for (const id of new Set([...sM.keys(), ...sT.keys()])) {
    const b = sB.get(id), m = sM.get(id), t = sT.get(id);
    let set;
    if (!m || !t) {
      set = m || t;
      if (b && same(setBody(set), setBody(b))) continue;
    } else {
      const known = hasBase && !!b;
      const newer = time(m.updatedAt) >= time(t.updatedAt) ? 'mine' : 'theirs';
      const take = (k) => { const w = who(b?.[k], m[k], t[k], known); return (w === 'both' ? newer : w) === 'theirs' ? t[k] : m[k]; };
      const w = who(b?.songIds, m.songIds, t.songIds, known);
      const [first, second] = newer === 'mine' ? [m, t] : [t, m];
      set = { ...(newer === 'mine' ? m : t), name: take('name'), sortMode: take('sortMode'), updatedAt: later(m.updatedAt, t.updatedAt),
        songIds: w === 'mine' ? m.songIds : w === 'theirs' ? t.songIds : mergeList(b?.songIds, first.songIds, second.songIds) };
      if (set.sortMode === undefined) delete set.sortMode;
    }
    sets.push({ ...set, songIds: set.songIds.filter(x => here.has(x)) });
  }

  // Books and shelves. One a song is still in stays, even if deleted elsewhere;
  // one with no songs left goes, as it does everywhere in Cue.
  const used = new Set(songs.flatMap(booksOf));
  const rB = byId(base?.books), rM = byId(mine.books), rT = byId(theirs.books);
  let records = [];
  for (const id of new Set([...rM.keys(), ...rT.keys()])) {
    const b = rB.get(id), m = rM.get(id), t = rT.get(id);
    if (m && t) records.push(who(b, m, t, hasBase && !!b) === 'theirs' ? t : m);
    else if (!b || used.has(id) || !same(m || t, b)) records.push(m || t);
  }
  records = records.filter(r => r.kind !== 'book' || used.has(r.id));
  const shelfHere = new Set(records.filter(r => r.kind === 'shelf').map(r => r.id));
  records = records.map(r => (r.shelfId && !shelfHere.has(r.shelfId) ? { ...r, shelfId: null } : r));
  // A song in a book neither side has any more is simply yours.
  const bookHere = new Set(onlyBooks(records).map(r => r.id));
  const placed = songs.map(s => (booksOf(s).every(id => bookHere.has(id)) ? s : placeIn(s, booksOf(s).filter(id => bookHere.has(id)))));

  const perInstrument = (field) => {
    const out = {};
    for (const inst of new Set([...Object.keys(mine[field] || {}), ...Object.keys(theirs[field] || {})])) {
      const list = mergeList(base?.[field]?.[inst], mine[field]?.[inst] || [], theirs[field]?.[inst] || [], say);
      if (list.length) out[inst] = list;
    }
    return out;
  };
  return {
    clashes: clashes.sort((a, b) => a.title.localeCompare(b.title)),
    fromTheirs,
    data: {
      ...theirs, songs: placed, sets, books: records, annotations, drivePdfs,
      customChordsByInstrument: perInstrument('customChordsByInstrument'),
      hiddenChordsByInstrument: perInstrument('hiddenChordsByInstrument'),
      sharedWithMe: mergeList(base?.sharedWithMe, mine.sharedWithMe || [], theirs.sharedWithMe || [], (s) => s.token),
    },
  };
}
