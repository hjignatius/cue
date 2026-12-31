// Stops set by hand on a PDF (pageStops.js), how they are kept, and how a press
// uses them with Cue's own (pdfStops.js).
//
// Run: node scripts/pageStopsCheck.mjs

import { cleanStops, stopCount, addStop, removeStop, moveStop, snapStop } from '../src/utils/pageStops.js';
import { nextStop, previousStop, roomBelow } from '../src/utils/pdfStops.js';
import { contentSig, contentDiffFields } from '../src/utils/contentHash.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);
}

// --- Keeping them
check('junk is dropped, the rest in order', cleanStops({ 1: [0.6, 0.2, 2, 'x', 0.2], 0: [0.5], a: [0.5], 3: [] }), { 1: [0.2, 0.6] });
check('nothing there', [cleanStops(undefined), stopCount(null)], [{}, 0]);
check('add', addStop({ 1: [0.5] }, 1, 0.2), { 1: [0.2, 0.5] });
check('add to another page', addStop({ 1: [0.5] }, 2, 0.2), { 1: [0.5], 2: [0.2] });
check('not two in one place', addStop({ 1: [0.5] }, 1, 0.505), { 1: [0.5] });
check('remove, and an empty page goes', [removeStop({ 1: [0.2, 0.5] }, 1, 0), removeStop({ 1: [0.2] }, 1, 0)], [{ 1: [0.5] }, {}]);
check('move past another stays in order', moveStop({ 1: [0.2, 0.5] }, 1, 0, 0.7), { 1: [0.5, 0.7] });

// --- Where a tap goes. Two lines of music, each a staff, its words and its tab.
const line = (t) => [{ top: t, bottom: t + 0.06 }, { top: t + 0.07, bottom: t + 0.08 }, { top: t + 0.09, bottom: t + 0.19 }];
const page = [{ top: 0.1, bottom: 0.12 }, ...line(0.22), ...line(0.45), ...line(0.7)];
for (const [what, at] of [['the staff', 0.47], ['its words', 0.525], ['its tab', 0.6], ['just above it', 0.43]]) {
  check(`a tap on ${what}: above the whole line`, Math.round(snapStop(page, at) * 1000), 442);
}
const words = [0.1, 0.13, 0.16, 0.19].map(t => ({ top: t, bottom: t + 0.02 }));
check('lines of words are each their own', Math.round(snapStop(words, 0.17) * 1000), 155);
check('below everything, or nothing read: where tapped', [snapStop(page, 0.95), snapStop(null, 0.3), snapStop([], 0.3)], [0.95, 0.3, 0.3]);

// --- Pressing. Three lines on a page, as on a tester's sheet (2026-12-31): the
// title, then lines at 217, 442 and 685, on a screen 402 high.
const H = 984, view = 402, start = 82;
const sheet = [[95, 143], [217, 404], [442, 645], [685, 885]].map(([top, bottom]) => ({ top, bottom, page: 0 }));
function walk(o = {}) {
  const how = { view, start, marks: [], ...o };
  const max = H + (o.noRoom ? 0 : roomBelow(sheet, { ...how, height: H })) - how.view, at = [start];
  for (let i = 0; i < 30; i++) {
    const s = nextStop(sheet, { ...how, at: at.at(-1), max });
    if (typeof s !== 'number') break;
    at.push(s);
  }
  const back = [];
  for (let y = at.at(-1); y > start && back.length < 30;) back.push(y = previousStop(sheet, { ...how, at: y, max }));
  check(`back the same way ${JSON.stringify(o)}`, back, at.slice(0, -1).reverse());
  return at;
}
check('a line at each press, the last one whole', walk(), [82, 430, 673]);
check('own stops are where it stops', walk({ marks: [300, 600] }), [82, 300, 600]);
check('a stop with the end already showing still counts', walk({ view: 480, marks: [673] }), [82, 430, 673]);
check('and near ones', walk({ marks: [120, 160] }).slice(0, 3), [82, 120, 160]);
const small = walk({ view: 230, marks: [673] });
check('on a smaller screen nothing is passed unseen', sheet.every(b => small.some(s => b.top >= s && b.bottom <= s + 230)) && small.includes(673), true);
check('half-screen presses still use them', walk({ reach: view / 2, marks: [430] }).includes(430), true);
check('no room needed for a page that ends well', roomBelow(sheet, { view: 480, start, height: H }), 0);

// --- Told apart from another version of the song
const song = { text: '', type: 'pdf', metadata: { title: 'A' } };
check('none: hash unchanged', contentSig({ ...song, pdfStops: {} }), contentSig(song));
check('a stop changes it', contentSig({ ...song, pdfStops: { 1: [0.5] } }) !== contentSig(song), true);
check('named', contentDiffFields(song, { ...song, pdfStops: { 1: [0.5] } }), ['the page stops']);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
