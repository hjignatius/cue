// Single songs got back from an earlier backup (src/utils/getBack.js).
//
// Run: node scripts/getBackCheck.mjs
import { lostSongs, putBack } from '../src/utils/getBack.js';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  if (JSON.stringify(got) === JSON.stringify(want)) pass++;
  else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const song = (id, extra = {}) => ({ id, metadata: { title: id }, text: `la ${id}`, type: 'text', ...extra });
const lib = (o = {}) => ({ songs: [], sets: [], books: [], annotations: [], drivePdfs: {}, ...o });
const set = (id, songIds) => ({ id, name: id, songIds, updatedAt: 'then' });

const then = lib({
  songs: [song('a'), song('b', { bookId: 'bk', moreBooks: ['bk2'] }), song('c'), song('p', { type: 'pdf', text: '' })],
  sets: [set('gig', ['a', 'b', 'c', 'p']), set('old', ['b'])],
  books: [{ id: 'sh', kind: 'shelf', name: 'Shelf' }, { id: 'bk', kind: 'book', name: 'Club', shelfId: 'sh' }, { id: 'bk2', kind: 'book', name: 'Extra' }],
  annotations: [{ songId: 'b', strokes: [1] }, { songId: 'a', strokes: ['old'] }], drivePdfs: { p: 'P1' },
});
const now = lib({
  songs: [song('a', { text: 'changed' }), song('c'), song('new')],
  sets: [set('gig', ['c', 'new', 'a']), set('other', ['a'])],
  books: [{ id: 'x2', kind: 'book', name: 'extra' }],
  annotations: [{ songId: 'a', strokes: ['new'] }],
});
check('what is missing', lostSongs(now, then).map(s => s.id), ['b', 'p']);
check('back under another id: not missing', lostSongs({ ...now, songs: [...now.songs, { ...song('b'), id: 'b-again' }] }, then).map(s => s.id), ['p']);

const r = putBack(now, then, ['b', 'p'], 'NOW');
check('the songs, and nothing else changed', r.songs.map(s => `${s.id}:${s.text}`), ['a:changed', 'c:la c', 'new:la new', 'b:la b', 'p:']);
check('into the set, after what each used to follow', r.sets.map(s => [s.id, s.songIds, s.updatedAt]), [['gig', ['c', 'p', 'new', 'a', 'b'], 'NOW'], ['other', ['a'], 'then']]);
check('its book and shelf come back; one of the same name is used', [r.books.map(b => b.id).sort(), r.songs[3].bookId, r.songs[3].moreBooks], [['bk', 'sh', 'x2'], 'bk', ['x2']]);
check('ink: theirs for the song, yours untouched', r.annotations.map(a => [a.songId, a.strokes[0]]), [['a', 'new'], ['b', 1]]);
check('its PDF', r.drivePdfs, { p: 'P1' });
const one = putBack(now, then, ['p'], 'NOW');
check('only what was ticked', [one.songs.length, one.books.length, one.annotations.length], [4, 1, 1]);
check('one already here is left alone', putBack(now, then, ['a'], 'NOW').songs.length, 3);
check('a first song goes back first', putBack(lib({ songs: [song('c')], sets: [set('gig', ['c'])] }), then, ['a'], 'NOW').sets[0].songIds, ['a', 'c']);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
