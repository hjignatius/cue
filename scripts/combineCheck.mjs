// Two changed libraries put together (src/utils/combine.js).
//
// Run: node scripts/combineCheck.mjs
import { combine, mergeList } from '../src/utils/combine.js';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const D = (d) => `2026-12-${String(d).padStart(2, '0')}T12:00:00.000Z`;
const song = (id, text = 'la', extra = {}) => ({ id, metadata: { title: id }, text, type: 'text', createdAt: D(1), updatedAt: D(1), ...extra });
const set = (id, songIds, extra = {}) => ({ id, name: id, songIds, sortMode: 'custom', createdAt: D(1), updatedAt: D(1), ...extra });
const ink = (songId, n = 1, day = 1) => ({ songId, strokes: [{ id: n }], updatedAt: D(day) });
const lib = (o = {}) => ({ songs: [], sets: [], books: [], annotations: [], sharedWithMe: [], drivePdfs: {}, ...o });
const run = (base, mine, theirs, picks) => combine({ base: base && lib(base), mine: lib(mine), theirs: lib(theirs), picks });
const texts = (r) => Object.fromEntries(r.data.songs.map(s => [s.id, s.text]).sort());
const ids = (r) => r.data.songs.map(s => s.id).sort();

// Lists.
check('added on each side', mergeList(['a', 'b'], ['a', 'x', 'b'], ['a', 'b', 'y']), ['a', 'x', 'b', 'y']);
check('removed on each side', mergeList(['a', 'b', 'c'], ['b', 'c'], ['a', 'b']), ['b']);
check('first’s order holds', mergeList(['a', 'b', 'c'], ['c', 'b', 'a'], ['a', 'b', 'c', 'd']), ['c', 'd', 'b', 'a']);
check('added at the top', mergeList(['a'], ['a'], ['n', 'a']), ['n', 'a']);

// Songs.
const three = { songs: [song('a'), song('b'), song('c')] };
let r = run(three, { songs: [song('a', 'MAC', { updatedAt: D(5) }), song('b'), song('c'), song('new1')] }, { songs: [song('a'), song('b', 'PAD', { updatedAt: D(6) }), song('c'), song('new2')] });
check('different songs changed: both kept', [texts(r), r.clashes.length, r.fromTheirs], [{ a: 'MAC', b: 'PAD', c: 'la', new1: 'la', new2: 'la' }, 0, 2]);
r = run(three, { songs: [song('a'), song('b')] }, { songs: [song('b'), song('c')] });
check('deletions on both sides hold', ids(r), ['b']);
r = run(three, { songs: [song('b'), song('c')] }, { songs: [song('a', 'edited'), song('b'), song('c')] });
check('deleted here, edited there: kept', texts(r), { a: 'edited', b: 'la', c: 'la' });
r = run(three, { songs: [song('b'), song('c')] }, { ...three, annotations: [ink('a')] });
check('deleted here, drawn on there: kept', [ids(r), r.data.annotations.length], [['a', 'b', 'c'], 1]);
r = run(three, { songs: [song('b'), song('c')] }, { songs: [song('a', 'la', { updatedAt: D(9) }), song('b'), song('c')] });
check('deleted here, only re-saved there: deleted', ids(r), ['b', 'c']);
r = run(three, { songs: [{ text: 'la', type: 'text', updatedAt: D(1), createdAt: D(1), metadata: { title: 'a' }, id: 'a' }, song('b'), song('c')] }, { songs: [song('a', 'x'), song('b'), song('c')] });
check('fields in another order is no change', [texts(r).a, r.clashes.length], ['x', 0]);

// The same song on both.
const both = [three, { songs: [song('a', 'MAC', { updatedAt: D(5) }), song('b'), song('c')] }, { songs: [song('a', 'PAD', { updatedAt: D(6) }), song('b', 'P2'), song('c')] }];
r = run(...both);
check('changed on both: asked', r.clashes, [{ id: 'a', title: 'a', mine: D(5), theirs: D(6), inkOnly: false }]);
check('picked theirs', [texts(run(...both, { a: 'theirs' })), run(...both, { a: 'theirs' }).clashes], [{ a: 'PAD', b: 'P2', c: 'la' }, []]);
check('picked mine, the rest still combined', texts(run(...both, { a: 'mine' })), { a: 'MAC', b: 'P2', c: 'la' });
r = run(three, { songs: [song('a', 'SAME', { updatedAt: D(5) })] }, { songs: [song('a', 'SAME', { updatedAt: D(6) })] });
check('changed alike: nothing to ask', [texts(r), r.clashes.length], [{ a: 'SAME' }, 0]);
const key = (k) => song('a', 'la', { displayKey: k });
check('the key it is shown in counts', run({ songs: [song('a')] }, { songs: [key('G')] }, { songs: [key('D')] }).clashes.length, 1);

// Ink.
r = run(three, { ...three, annotations: [ink('a', 1)] }, { ...three, annotations: [ink('b', 2)] });
check('ink on different songs', r.data.annotations.map(a => a.songId), ['a', 'b']);
r = run({ ...three, annotations: [ink('a', 1)] }, { ...three, annotations: [ink('a', 2, 5)] }, { ...three, annotations: [ink('a', 3, 6)] });
check('ink on the same song: asked', [r.clashes[0]?.inkOnly, r.clashes[0]?.theirs], [true, D(6)]);
r = run({ ...three, annotations: [ink('a', 1)] }, { ...three, annotations: [] }, { ...three, annotations: [ink('a', 1)] });
check('ink rubbed out stays out', r.data.annotations, []);
r = run(three, { songs: [song('a', 'NEW'), song('b'), song('c')] }, { ...three, annotations: [ink('a')] });
check('words here, ink there: both', [texts(r).a, r.data.annotations.length, r.clashes.length], ['NEW', 1, 0]);

// PDFs go with their song.
const pdfSong = song('p', '', { type: 'pdf', pdf: { filename: 'p.pdf' } });
r = run({ songs: [pdfSong], drivePdfs: { p: '1' } }, { songs: [pdfSong], drivePdfs: { p: '1' } }, { songs: [pdfSong], drivePdfs: { p: '2' } });
check('a PDF replaced there', r.data.drivePdfs, { p: '2' });
r = run({ songs: [pdfSong], drivePdfs: { p: '1' } }, { songs: [{ ...pdfSong, pdf: { filename: 'p.pdf', uploaded: true } }], drivePdfs: { p: '1' } }, { songs: [pdfSong], drivePdfs: { p: '2' } });
check('publishing isn’t an edit', [r.clashes.length, r.data.drivePdfs], [0, { p: '2' }]);

// Sets.
const gig = { ...three, sets: [set('g', ['a', 'b'])] };
r = run(gig, { ...three, sets: [set('g', ['a', 'b', 'c'], { updatedAt: D(5) })] }, { songs: [...three.songs, song('n')], sets: [set('g', ['n', 'a', 'b'], { name: 'Gig 2', updatedAt: D(6) })] });
check('a set changed on both', [r.data.sets[0].songIds, r.data.sets[0].name], [['n', 'a', 'b', 'c'], 'Gig 2']);
r = run(gig, { songs: [song('b'), song('c')], sets: [set('g', ['b'], { updatedAt: D(5) })] }, gig);
check('a deleted song leaves its set', r.data.sets[0].songIds, ['b']);
check('a set deleted there', run(gig, gig, { ...three }).data.sets, []);
check('a set deleted there but changed here', run(gig, { ...three, sets: [set('g', ['a'])] }, { ...three }).data.sets.length, 1);

// Books.
const bk = (id, name) => ({ id, kind: 'book', name, shelfId: null });
const inB = (s, ...b) => ({ ...s, bookId: b[0], ...(b.length > 1 ? { moreBooks: b.slice(1) } : {}) });
r = run(three, { songs: [inB(song('a'), 'x'), song('b'), song('c')], books: [bk('x', 'Club')] }, { songs: [inB(song('a'), 'y'), inB(song('b'), 'y'), song('c')], books: [bk('y', 'club ')] });
check('one book of a name', [r.data.books.map(b => b.id), r.data.songs.filter(s => s.bookId).map(s => [s.id, s.bookId, s.moreBooks])], [['x'], [['a', 'x', null], ['b', 'x', null]]]);
r = run({ songs: [inB(song('a'), 'x')], books: [bk('x', 'Club')] }, { songs: [inB(song('a'), 'x', 'z')], books: [bk('x', 'Club'), bk('z', 'Other')] }, { songs: [song('a')], books: [] });
check('out of one book, into another', [r.data.songs[0].bookId, r.data.books.map(b => b.id)], ['z', ['z']]);
check('and never asked about', r.clashes.length, 0);

// Chords and shares.
const ch = (name) => ({ name, frets: [0] });
r = run({ customChordsByInstrument: { guitar: [ch('A'), ch('B')] }, sharedWithMe: [{ token: '1' }] }, { customChordsByInstrument: { guitar: [ch('A'), ch('B'), ch('C')] }, sharedWithMe: [] }, { customChordsByInstrument: { guitar: [ch('A')], ukulele_gcea: [ch('D')] }, sharedWithMe: [{ token: '1' }, { token: '2' }] });
check('chord shapes', Object.fromEntries(Object.entries(r.data.customChordsByInstrument).map(([k, v]) => [k, v.map(c => c.name)])), { guitar: ['A', 'C'], ukulele_gcea: ['D'] });
check('shares', r.data.sharedWithMe.map(s => s.token), ['2']);

// The first time: no copy both started from.
r = run(null, { songs: [song('a'), song('m1', 'same')], sets: [set('s1', ['m1'])] }, { songs: [song('b'), { ...song('t1', 'same'), metadata: { title: 'M1' } }], sets: [{ ...set('s9', ['t1']), name: 'S1' }], annotations: [ink('t1')] });
check('nothing is taken as deleted', ids(r).includes('a') && ids(r).includes('b'), true);
r = run(null, { songs: [song('m1', 'same')], sets: [set('s1', ['m1'])] }, { songs: [{ ...song('t1', 'same'), metadata: { title: 'm1' } }], sets: [{ ...set('s9', ['t1']), name: 's1' }], annotations: [ink('t1')] });
check('the same song and set brought in twice is one', [ids(r), r.data.sets.map(s => [s.id, s.songIds]), r.data.annotations.map(a => a.songId)], [['m1'], [['s1', ['m1']]], ['m1']]);
r = run(null, { songs: [song('a', 'x')] }, { songs: [song('a', 'y')] });
check('the same id, different words: asked', r.clashes.length, 1);

// Doing it the other way round gives the same library.
const L = [{ ...gig, songs: [song('a', 'M'), song('b'), song('m')], sets: [set('g', ['m', 'a'], { updatedAt: D(4) })] }, { ...gig, songs: [song('a'), song('b', 'T'), song('c'), song('t')], sets: [set('g', ['a', 'b', 't'], { updatedAt: D(5) })] }];
const one = run(gig, L[0], L[1]), two = run(gig, L[1], L[0]);
check('either device, the same result', [texts(one), one.data.sets[0].songIds], [texts(two), two.data.sets[0].songIds]);

// A real library's size.
const many = Array.from({ length: 5000 }, (_, i) => song(`s${i}`, '[G]la la '.repeat(150)));
const t0 = performance.now();
r = run({ songs: many }, { songs: many.map((s, i) => (i === 7 ? { ...s, text: 'x' } : s)) }, { songs: many.slice(1) });
check('5,000 songs', [r.data.songs.length, performance.now() - t0 < 5000], [4999, true]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
