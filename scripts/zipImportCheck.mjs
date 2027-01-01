// A ZIP of songs in Import (zipImport.js).
//
// Run: node scripts/zipImportCheck.mjs
import { zipSync, strToU8, strFromU8 } from 'fflate';
import { openZips, readZip } from '../src/utils/zipImport.js';
import { LIBRARY } from '../src/utils/onSong.js';
import { parseCho } from '../src/utils/fileIO.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);
}
console.error = () => {};
const zip = (o) => zipSync(Object.fromEntries(Object.entries(o).map(([k, v]) => [k, strToU8(v)])));
const names = (r) => r.songs.map(s => s.name);
const SONG = '{title: Red River Valley}\n{key: G}\n\nFrom this [G]valley';

const many = readZip(zip({ 'a.cho': SONG, 'Folder/b.CHOPRO': SONG, 'Folder/Deep/c.txt': SONG, 'd.pro': SONG, 'e.crd': SONG, 'f.pdf': '%PDF', 'g.onsong': SONG, 'h.json': '{}' }));
check('every kind of song, in any folder', names(many), ['a.cho', 'b.CHOPRO', 'c.txt', 'd.pro', 'e.crd', 'f.pdf', 'g.onsong', 'h.json']);
check('nothing left out', many.left, 0);
check('the words survive', parseCho(strFromU8(many.songs[0].bytes)).metadata.title, 'Red River Valley');

const messy = readZip(zip({ 'a.cho': SONG, '__MACOSX/._a.cho': 'x', '.DS_Store': 'x', 'In/.hidden.txt': 'x', 'In/Thumbs.db': 'x', 'In/song.mp3': 'x', 'cover.jpg': 'x', 'more.zip': 'x' }));
check('hidden files ignored', names(messy), ['a.cho']);
check('other files counted', messy.left, 3);

check('same name in two folders', names(readZip(zip({ 'A/x.cho': SONG, 'B/x.cho': SONG }))), ['x.cho', 'x.cho']);
check('Windows folders', names(readZip(zip({ 'A\\x.cho': SONG }))), ['x.cho']);
check('OnSong backup left whole', readZip(zip({ 'a.txt': SONG, [LIBRARY]: 'db' })), null);

// A Mac's ZIP: the name is UTF-8 and doesn't say so.
const unmark = (z) => { const c = z.slice(); for (let i = 0; i < c.length - 10; i++) if (c[i] === 0x50 && c[i + 1] === 0x4b) { if (c[i + 2] === 3) c[i + 7] &= ~8; if (c[i + 2] === 1) c[i + 9] &= ~8; } return c; };
check('accents, marked', names(readZip(zip({ 'Café.txt': SONG }))), ['Café.txt']);
check('accents, unmarked', names(readZip(unmark(zip({ 'Café.txt': SONG })))), ['Café.txt']);

const locked = zip({ 'a.cho': SONG }); locked[6] |= 1;
const F = (name, bytes) => new File([bytes], name);
const r = await openZips([F('one.cho', SONG), F('Gig.ZIP', zip({ 'a.cho': SONG, 'b.cho': SONG, 'x.mp3': 'x' })), F('two.cho', SONG)]);
check('songs take the ZIP’s place', r.files.map(f => f.name), ['one.cho', 'a.cho', 'b.cho', 'two.cho']);
check('which ZIP', r.zips, ['Gig.ZIP']);
check('left out is said', r.notes, ['1 file in “Gig.ZIP” isn’t a song Cue can read, and was left out.']);
check('read as text', await r.files[1].text(), SONG);
check('locked', (await openZips([F('l.zip', locked)])).notes[0].includes('password'), true);
check('damaged', (await openZips([F('d.zip', strToU8('not a zip'))])).notes[0].includes('damaged'), true);
check('no songs', (await openZips([F('n.zip', zip({ 'a.mp3': 'x' }))])).notes, ['There are no songs Cue can read in “n.zip”.']);
const ob = await openZips([F('OnSong.zip', zip({ [LIBRARY]: 'db' }))]);
check('OnSong backup goes on as it was', [ob.files.map(f => f.name), ob.zips, ob.notes], [['OnSong.zip'], [], []]);
const plain = await openZips([F('a.cho', SONG)]);
check('no ZIP, no change', [plain.files.length, plain.zips, plain.notes], [1, [], []]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
