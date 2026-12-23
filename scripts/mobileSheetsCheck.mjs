// Reading a MobileSheets set list export (.msf, mobileSheets.js).
//
// The file here is built by hand in the layout found in real exports: records,
// a book written out once and pointed back to by later songs, and page ranges.
//
// Run: node scripts/mobileSheetsCheck.mjs
//      node scripts/mobileSheetsCheck.mjs some.msf   (lists a real one)
import { readFileSync } from 'node:fs';
import { readMsf, pageList, isMsf, isOtherMobileSheets } from '../src/utils/mobileSheets.js';

if (process.argv[2]) {
  for (const set of readMsf(readFileSync(process.argv[2])).sets) {
    console.log(`${set.name} (${set.songs.length} of ${set.declared})`);
    for (const s of set.songs) console.log(`  ${s.title} | ${s.artist} | ${s.key} | ${s.pageText} of ${s.fileName} | ${s.kind} ${s.bytes?.length ?? 'MISSING'}`);
  }
  process.exit(0);
}

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

const zeros = (n) => Buffer.alloc(n);
const u32 = (n) => { const b = Buffer.alloc(4); b.writeUInt32BE(n); return b; };
const str = (s) => { const t = Buffer.from(s); const n = Buffer.alloc(2); n.writeUInt16BE(t.length); return Buffer.concat([n, t]); };
const list = (...items) => Buffer.concat([u32(items.length), ...items.map(str)]);
const rec = (type, ...body) => Buffer.concat([Buffer.from([0xff, 0xff, type >> 8, type & 255]), ...body]);
const HEAD = Buffer.from([0xff, 0x0f, 0x98, 0x34]);
const set = (name, count) => rec(0x0101, str(name), u32(count), zeros(12));
const song = (title, { artist, key } = {}) => Buffer.concat([
  rec(0x0120, str(title), zeros(10), artist ? list(artist) : u32(0), zeros(26), key ? list(key) : u32(0), zeros(60)),
  rec(0x0121, zeros(48)), rec(0x0179),
]);
const file = (pages, name, bytes, embedded = true) => Buffer.concat([
  rec(0x0501, u32(1), u32(1), str(pages), str(name), zeros(10), Buffer.alloc(8, 0xff), zeros(4), u32(bytes.length), str(`/docs/${name}`), embedded ? bytes : zeros(0)),
  rec(0x0529), rec(0x0999),
]);
const END = Buffer.concat([rec(0x0119), rec(0x5000)]);

// A book whose bytes hold what looks like a song record: it must be passed over whole.
const BOOK = Buffer.concat([Buffer.from('%PDF-1.6 '), song('Not a song'), file('1', 'no.pdf', Buffer.from('x')), Buffer.from('%%EOF')]);
const CHO = Buffer.from('{title: Mi Burrito}\n[C]nero mañana');
const msf = Buffer.concat([
  HEAD, rec(0x0001, u32(29), zeros(4)), rec(0x0099), rec(0x0100, u32(2), u32(1)), set('Café Set', 5), rec(0x0103),
  song('I’ll Fly Away'), file('47', 'Book.pdf', BOOK),
  song('Mi Burrito', { artist: 'La Rondallita', key: 'G' }), file('1-1', 'Mi Burrito.cho', CHO),
  song('White Christmas', { key: 'Bbm' }), file('176-178', 'Book.pdf', BOOK, false),
  song('A Photo'), file('1-1', 'photo.jpg', Buffer.from('jpeg')),
  song('Gone'), file('2', 'Elsewhere.pdf', Buffer.from('nope'), false),
  END,
]);

const { sets } = readMsf(msf);
check('one set', sets.length, 1);
check('its name and count', [sets[0].name, sets[0].declared], ['Café Set', 5]);
const songs = sets[0].songs;
check('songs, in order', songs.map(s => s.title), ['I’ll Fly Away', 'Mi Burrito', 'White Christmas', 'A Photo', 'Gone']);
check('pages', songs.map(s => s.pages), [[47], [1], [176, 177, 178], [1], [2]]);
check('kinds', songs.map(s => s.kind), ['pdf', 'text', 'pdf', 'other', 'pdf']);
check('artist and key', songs.map(s => [s.artist, s.key]), [['', ''], ['La Rondallita', 'G'], ['', 'Bbm'], ['', ''], ['', '']]);
check('the book is exactly its bytes', Buffer.from(songs[0].bytes).equals(BOOK), true);
check('a later song finds the same book', songs[2].bytes === songs[0].bytes, true);
check('the chart is exactly its text', Buffer.from(songs[1].bytes).toString(), CHO.toString());
check('a file that isn’t there', songs[4].bytes, null);

const parts = readMsf(Buffer.concat([HEAD, set('S', 1), song('Long One'), file('1', 'a.pdf', BOOK), file('2', 'b.pdf', CHO), END])).sets[0].songs;
check('a song of two files', parts.map(s => s.title), ['Long One', 'Long One (part 2)']);

const two = readMsf(Buffer.concat([HEAD, set('One', 1), song('A'), file('1', 'a.pdf', BOOK), set('Two', 1), song('B'), file('2', 'a.pdf', BOOK, false), END])).sets;
check('two sets', two.map(s => [s.name, s.songs.map(x => x.title)]), [['One', ['A']], ['Two', ['B']]]);

const cutShort = readMsf(msf.subarray(0, msf.indexOf('Mi Burrito'))).sets[0];
check('cut short: keeps what is whole', [cutShort.songs.length, cutShort.declared], [1, 5]);

const refuses = (b) => { try { readMsf(b); return false; } catch { return true; } };
check('refuses another kind of file', refuses(Buffer.from('<?xml version="1.0"?>')), true);
check('refuses an empty one', refuses(Buffer.alloc(0)), true);
check('refuses one with nothing in it', refuses(HEAD), true);

check('page lists', ['47', '10-11', '1-2,5', '', 'x', '5-3', '0'].map(pageList), [[47], [10, 11], [1, 2, 5], null, null, null, null]);
check('file names', [isMsf('A.MSF'), isMsf('a.mss'), isOtherMobileSheets('a.mss'), isOtherMobileSheets('a.msb')], [true, false, true, true]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
