// Reading what forScore shares (.4ss, .4sc, forScore.js), and printing its
// markings on the pages.
//
// The files here are built by hand in the layout of the real ones: a binary
// property list, archived for a setlist, gzipped, with a PDF and its markings.
//
// Run: node scripts/forScoreCheck.mjs
//      node scripts/forScoreCheck.mjs some.4ss   (lists a real one)
import { readFileSync } from 'node:fs';
import { deflateSync, gzipSync, inflateSync } from 'node:zlib';
import { PDFDocument, degrees } from 'pdf-lib';
import { readBplist, unarchive } from '../src/utils/bplist.js';
import { isForScoreScore, isForScoreSet, isOtherForScore, laidOn, openScores, printMarks, readForScoreScore, readForScoreSet, strips } from '../src/utils/forScore.js';

if (process.argv[2]) {
  const data = readFileSync(process.argv[2]);
  const songs = isForScoreScore(process.argv[2]) ? [readForScoreScore(data)] : readForScoreSet(data).sets[0].songs;
  for (const s of songs) console.log(`${s.title} | ${s.artist} | ${s.fileName || ''} | ${s.bytes?.length ?? 'MISSING'} | marked: ${s.marked ? [...s.marked.pictures.keys(), ...s.marked.notes.keys()] : 'no'}`);
  process.exit(0);
}

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const near = (label, got, want, by = 0.02) => check(label, got.map((v, i) => (Math.abs(v - want[i]) <= by ? want[i] : v)), want);

// ---- Writing a binary property list, small but whole ----
class Uid { constructor(n) { this.n = n; } }
function bplist(top) {
  const objects = [], add = (v) => { const n = objects.length; objects.push(null); objects[n] = make(v); return n; };
  const head = (kind, n) => (n < 15 ? Buffer.from([kind << 4 | n]) : Buffer.from([kind << 4 | 15, 0x12, n >>> 24, n >> 16 & 255, n >> 8 & 255, n & 255]));
  const refs = (list) => Buffer.concat(list.map(n => Buffer.from([n >> 8, n & 255])));
  const make = (v) => {
    if (v === null) return Buffer.from([0]);
    if (v === true || v === false) return Buffer.from([v ? 9 : 8]);
    if (v instanceof Uid) return Buffer.from([0x80, v.n]);
    if (typeof v === 'number' && Number.isInteger(v)) { const b = Buffer.alloc(5); b[0] = 0x12; b.writeUInt32BE(v, 1); return b; }
    if (typeof v === 'number') { const b = Buffer.alloc(9); b[0] = 0x23; b.writeDoubleBE(v, 1); return b; }
    if (v instanceof Uint8Array) return Buffer.concat([head(4, v.length), v]);
    if (typeof v === 'string') return /^[\x00-\x7f]*$/.test(v) ? Buffer.concat([head(5, v.length), Buffer.from(v)]) : Buffer.concat([head(6, v.length), Buffer.from(v, 'utf16le').swap16()]);
    if (Array.isArray(v)) return Buffer.concat([head(10, v.length), refs(v.map(add))]);
    const keys = Object.keys(v).map(add), vals = Object.values(v).map(add);
    return Buffer.concat([head(13, keys.length), refs(keys), refs(vals)]);
  };
  add(top);
  let at = 8;
  const table = Buffer.concat(objects.map(o => { const b = Buffer.alloc(4); b.writeUInt32BE(at); at += o.length; return b; }));
  const tail = Buffer.alloc(32);
  tail[6] = 4; tail[7] = 2;
  tail.writeUInt32BE(objects.length, 12); tail.writeUInt32BE(at, 28);
  return Buffer.concat([Buffer.from('bplist00'), ...objects, table, tail]);
}
// As NSKeyedArchiver flattens it.
function archive(top) {
  const objects = ['$null'];
  const put = (v) => {
    if (v === null) return new Uid(0);
    const n = objects.length;
    objects.push(null);
    objects[n] = Array.isArray(v) ? { 'NS.objects': v.map(put), $class: new Uid(0) }
      : v instanceof Uint8Array ? { 'NS.data': v, $class: new Uid(0) }
      : typeof v === 'object' ? { 'NS.keys': Object.keys(v).map(put), 'NS.objects': Object.values(v).map(put), $class: new Uid(0) } : v;
    return new Uid(n);
  };
  const $top = Object.fromEntries(Object.entries(top).map(([k, v]) => [k, put(v)]));
  return { $version: 100000, $archiver: 'NSKeyedArchiver', $top, $objects: objects };
}

// A see-through PNG, each row written `how` (PNG's five ways), with boxes of color on it.
function png(width, height, boxes, how = 0) {
  const row = width * 4, px = Buffer.alloc(row * height);
  for (const [x, y, w, h, rgba] of boxes) for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) px.set(rgba, j * row + i * 4);
  const out = Buffer.alloc((row + 1) * height);
  for (let y = 0; y < height; y++) {
    const f = how === 'all' ? y % 5 : how;
    out[y * (row + 1)] = f;
    for (let i = 0; i < row; i++) {
      const a = i >= 4 ? px[y * row + i - 4] : 0, b = y ? px[(y - 1) * row + i] : 0, c = i >= 4 && y ? px[(y - 1) * row + i - 4] : 0;
      const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
      out[y * (row + 1) + 1 + i] = px[y * row + i] - [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][f];
    }
  }
  const chunk = (type, data) => { const b = Buffer.alloc(12 + data.length); b.writeUInt32BE(data.length); b.write(type, 4); b.set(data, 8); return b; };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width); ihdr.writeUInt32BE(height, 4); ihdr[8] = 8; ihdr[9] = 6;
  const z = deflateSync(out), half = z.length >> 1;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', z.subarray(0, half)), chunk('IDAT', z.subarray(half)), chunk('IEND', Buffer.alloc(0))]);
}
async function pdf(...sizes) {
  const doc = await PDFDocument.create();
  for (const [w, h, turn] of sizes) { const p = doc.addPage([w, h]); p.drawText('x'); if (turn) p.setRotation(degrees(turn)); }
  return doc.save();
}

// ---- The list itself ----
const odd = { name: 'Café ♭', n: 70000, half: 0.5, yes: true, none: null, bytes: new Uint8Array([1, 2, 3]), long: 'x'.repeat(300), list: [1, 'two', [3]] };
const back = readBplist(bplist(odd));
check('a property list reads back', { ...back, bytes: [...back.bytes] }, { ...odd, bytes: [1, 2, 3] });
const opened = unarchive(readBplist(bplist(archive({ a: [{ b: 'c' }, null], d: new Uint8Array([9]) }))));
check('an archive is undone', { ...opened, d: [...opened.d] }, { a: [{ b: 'c' }, null], d: [9] });
for (const [what, bytes] of [['another file', Buffer.from('{title: x}'.repeat(9))], ['one cut short', bplist(odd).subarray(0, 90)]]) {
  let threw = false;
  try { readBplist(bytes); } catch { threw = true; }
  check(`${what} is refused`, threw, true);
}

// ---- A setlist ----
const RED = [200, 0, 0, 255], ink = png(200, 260, [[20, 10, 30, 20, RED], [100, 200, 10, 10, [255, 255, 255, 255]]], 'all');
const letter = await pdf([612, 792]), two = await pdf([595, 842], [595, 842]);
const item = (Title, FilePath, more = {}) => ({ Title, FilePath, Identifier: `id-${Title}`, ...more });
const setlist = gzipSync(bplist(archive({
  setlist: [
    item('Yesterday', 'Big Book.pdf', { Bookmark: 'YES', 'First Page': '420', 'Last Page': '420' }),
    item('Ball Game', 'Ball-Game.pdf'), item('Gone', 'Gone.pdf'), item('Café', 'Café.pdf'),
  ],
  files: [
    { pdfData: letter, 'Yesterday.pdf|title': 'Yesterday', 'Yesterday.pdf|composer': ' Lennon  McCartney ', 'Yesterday.pdf|1.png': gzipSync(ink) },
    { pdfData: two, 'Ball-Game.pdf|title': 'Ball Game', 'Ball-Game.pdf|2.png': ink, 'Ball-Game.pdf|1|croppedLandscape': 0 },
    {},
    { pdfData: letter, 'Café.pdf|title': 'Café' },
  ],
})));
const { sets } = readForScoreSet(setlist);
const songs = sets[0].songs;
check('one set of four', [sets.length, sets[0].declared], [1, 4]);
check('titles, in order', songs.map(s => s.title), ['Yesterday', 'Ball Game', 'Gone', 'Café']);
check('the composer', songs.map(s => s.artist), ['Lennon McCartney', '', '', '']);
check('the file each came from', songs[0].fileName, 'Big Book.pdf');
check('a bookmark is taken whole, already cut', songs[0].pages, null);
check('the right PDF for each', songs.map(s => s.bytes?.length ?? null), [letter.length, two.length, null, letter.length]);
check('which are marked', songs.map(s => (s.marked ? [...s.marked.pictures.keys()] : null)), [[1], [2], null, null]);
const shuffled = readForScoreSet(bplist(archive({
  setlist: [item('A', 'A.pdf'), item('B', 'B.pdf')],
  files: [{ pdfData: two, 'B.pdf|title': 'B' }, { pdfData: letter, 'A.pdf|title': 'A' }],
}))).sets[0].songs;
check('PDFs in another order go by name', shuffled.map(s => s.bytes.length), [letter.length, two.length]);
let refused = false;
try { readForScoreSet(gzipSync(bplist({ nothing: 1 }))); } catch { refused = true; }
check('some other list is refused', refused, true);

// ---- Where the markings go ----
near('a Letter page: as wide as the picture, from the top', Object.values(laidOn({ width: 2732, height: 3572 }, 612, 792)), [0.224, 0]);
near('an A4 page: as tall, and centered', Object.values(laidOn({ width: 2732, height: 3572 }, 595, 842)), [0.2357, -24.5], 0.05);
const empty = { width: 6, height: 100, px: new Uint8Array(6 * 100 * 4) };
check('nothing marked, no strips', strips(empty), []);
for (const [x, y] of [[1, 2], [3, 4], [5, 90]]) empty.px.set([9, 8, 7, 255], (y * 6 + x) * 4);
check('strips hold the markings and no more', strips(empty).map(s => [s.x, s.y, s.width, s.height]), [[1, 2, 3, 3], [5, 90, 1, 1]]);

// What is drawn on a page: each picture's box in the page's own units, and its pixels.
async function drawn(bytes, n) {
  const doc = await PDFDocument.load(bytes), page = doc.getPage(n - 1), node = page.node;
  const { PDFName, decodePDFRawStream } = await import('pdf-lib');
  const text = [];
  for (let i = 0; i < node.Contents().size(); i++) { const s = node.Contents().lookup(i); text.push(Buffer.from(s.contentsCache ? s.getUnencodedContents() : decodePDFRawStream(s).decode()).toString('latin1')); }
  const code = text.join('\n');
  const images = [...code.matchAll(/([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) ([-\d.e]+) cm\s*\/(\S+) Do/g)].map(m => {
    const [a, b, c, d, e, f] = m.slice(1, 7).map(Number), pic = node.Resources().lookup(PDFName.of('XObject')).lookup(PDFName.of(m[7]));
    const xs = [e, e + a + c], ys = [f, f + b + d];
    const rgb = inflateSync(pic.contents), alpha = inflateSync(pic.dict.lookup(PDFName.of('SMask')).contents);
    return { box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], rgb: [...rgb.subarray(0, 3)], alpha: alpha[0] };
  });
  return { code, images };
}
for (const how of [0, 1, 2, 3, 4, 'all']) {
  const r = await printMarks({ bytes: letter, pictures: new Map([[1, png(200, 260, [[20, 10, 30, 20, RED]], how)]]), notes: new Map() });
  const { images } = await drawn(r.bytes, 1);
  // 200 across 612 is 3.06 a dot: 20 to 50 across, 10 to 30 down.
  near(`a mark on the page, PNG rows ${how}`, images[0].box, [61.2, 700.2, 153, 761.4]);
  check(`its color, PNG rows ${how}`, [images[0].rgb, images[0].alpha, r.lost], [[200, 0, 0], 255, false]);
}
{
  const r = await printMarks(songs[1].marked);
  check('only the marked page is changed', [(await drawn(r.bytes, 1)).images.length, (await drawn(r.bytes, 2)).images.length], [0, 2]);
  check('white-out stays white', (await drawn(r.bytes, 2)).images[1].rgb, [255, 255, 255]);
}
// A page printed sideways: shown 792 by 612, its top left is the paper's bottom left.
{
  const r = await printMarks({ bytes: await pdf([612, 792, 90]), pictures: new Map([[1, png(792, 612, [[10, 20, 100, 30, RED]])]]), notes: new Map() });
  near('a turned page', (await drawn(r.bytes, 1)).images[0].box, [20, 10, 50, 110]);
}
// Typed notes, against the place and size measured in forScore's own PDF.
const note = (text, more) => ({ text, 'origin.x': 0.40873, 'origin.y': 0.3044, 'size.x': 160, fontSize: 12, fontFace: 'Helvetica-Bold', fontColor: 'Red', layerVisible: 1, ...more });
{
  const typed = (notes) => printMarks({ bytes: letter, pictures: new Map(), notes: new Map([[1, notes]]) });
  // The first is the blank page's own "x".
  const at = (code) => [...code.matchAll(/([-\d.e]+) ([-\d.e]+) Tm/g)].slice(1).map(m => m.slice(1, 3).map(Number));
  const one = await drawn((await typed([note('4')])).bytes, 1);
  near('a typed note’s place', at(one.code)[0], [254.1, 792 - 258.6], 0.4);
  check('its color', /0\.8 0\.2 0\.2 rg/.test(one.code), true);
  const more = await typed([note('Play the last verse slowly and then stop♭ 日'), note('two\nlines', { 'origin.y': 0.6 })]);
  check('wraps, and keeps its own line breaks', [at((await drawn(more.bytes, 1)).code).length, more.lost], [4, false]);
}
{
  const warn = console.warn;
  console.warn = () => {};
  const r = await printMarks({ bytes: letter, pictures: new Map([[1, Buffer.from('not a picture, whatever it says')], [9, ink]]), notes: new Map() });
  check('markings that can’t be used are said to be lost, and the PDF is kept', [r.lost, (await PDFDocument.load(r.bytes)).getPageCount()], [true, 1]);
  const bad = Buffer.from('nothing like a PDF');
  check('a PDF that won’t open is handed back', await printMarks({ bytes: bad, pictures: new Map([[1, ink]]), notes: new Map() }), { bytes: bad, lost: true });
  console.warn = warn;
}

// ---- One score ----
const score = gzipSync(bplist({ pdfData: two, 'My: Book.pdf|title': 'My: Book', 'My: Book.pdf|composer': 'Someone', 'My: Book.pdf|1.png': ink, 'My: Book.pdf|2|textAnnotations': [note('hidden', { layerVisible: 0 })] }));
const read = readForScoreScore(score);
check('a score', [read.title, read.artist, [...read.marked.pictures.keys()], read.marked.notes.get(2)], ['My: Book', 'Someone', [1], []]);
{
  const told = [], log = console.error;
  console.error = () => {};
  const { files, notes } = await openScores([new File(['a'], 'a.cho'), new File([score], 'My Book.4sc'), new File(['junk'], 'Bad.4sc')], (...a) => told.push(a));
  console.error = log;
  check('a score becomes a PDF among the files', files.map(f => [f.name, f.type, f.saidArtist]), [['a.cho', '', undefined], ['My Book.pdf', 'application/pdf', 'Someone']]);
  check('with its markings', (await drawn(new Uint8Array(await files[1].arrayBuffer()), 1)).images.length, 2);
  check('one it can’t read is named', notes.length === 1 && notes[0].includes('Bad.4sc'), true);
  check('says how far it has got', told, [['My Book.4sc', 0, 1]]);
}
check('which files are which', ['a.4SS', 'a.4sc', 'a.4sb', 'a.pdf'].map(n => [isForScoreSet(n), isForScoreScore(n), isOtherForScore(n)]), [[true, false, false], [false, true, false], [false, false, true], [false, false, false]]);

console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
