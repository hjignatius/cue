// Where a pedal press stops on a scrolling PDF (pdfStops.js): between lines of
// music, never past a line that hasn't been shown whole.
//
// Run: node scripts/pdfStopsCheck.mjs

import { inkBands, nextStop, previousStop } from '../src/utils/pdfStops.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);
}

// --- Telling ink from paper
const W = 200, H = 400;
function picture(paper, ink, rows, { edge = false, specks = false, foot = null, foot2 = null } = {}) {
  const d = new Uint8ClampedArray(W * H * 4).fill(255);
  const put = (x, y, v) => { for (let c = 0; c < 3; c++) d[(y * W + x) * 4 + c] = v; };
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) put(x, y, paper);
  for (const [a, b] of rows) for (let y = a; y < b; y++) for (let x = 40; x < 150; x += 3) put(x, y, ink);
  if (foot) for (let y = foot[0]; y < foot[1]; y++) for (let x = 95; x < 95 + foot[2]; x += 2) put(x, y, ink);
  if (foot2) for (let y = foot2[0]; y < foot2[1]; y++) for (let x = 95; x < 95 + foot2[2]; x += 2) put(x, y, ink);
  if (edge) for (let y = 0; y < H; y++) for (let x = 0; x < 6; x++) put(x, y, ink);
  if (specks) for (let y = 0; y < H; y += 9) put(77, y, ink);
  return inkBands(d, W, H).map(b => [Math.round(b.top * H), Math.round(b.bottom * H)]);
}
const rows = [[50, 90], [130, 170], [300, 340]];
check('black on white', picture(255, 0, rows), rows);
check('white on black', picture(0, 255, rows), rows);
check('grey paper', picture(190, 40, rows), rows);
check('a shadow down the edge', picture(240, 20, rows, { edge: true }), rows);
check('specks from a scanner', picture(240, 20, rows, { specks: true }), rows);
check('a page number at the foot is left out', picture(255, 0, rows, { foot: [370, 376, 10] }), rows);
check('nor in pieces', picture(255, 0, [...rows], { foot: [370, 372, 10], foot2: [375, 377, 10] }), rows);
check('a last line of words there is not', picture(255, 0, rows, { foot: [370, 376, 90] }), [...rows, [370, 376]]);
check('nor a short mark close under the music', picture(255, 0, [[50, 90], [330, 362]], { foot: [368, 374, 10] }), [[50, 90], [330, 362], [368, 374]]);
check('an empty page', picture(255, 0, []), []);

// --- Stopping. A sheet of systems 200 high, each a staff, a 10 gap, its words;
// 50 between systems. Page two starts after 150 of margins.
const system = (top, page = 0) => [{ top, bottom: top + 120, page }, { top: top + 130, bottom: top + 200, page }];
const sheet = [...[100, 350, 600, 850, 1100].flatMap(t => system(t)), ...[1450, 1700, 1950, 2200].flatMap(t => system(t, 1))];
const view = 700, max = 2500 - view;
const run = (o = {}) => {
  const stops = [0];
  for (let i = 0; i < 50; i++) {
    const s = nextStop(sheet, { at: stops[stops.length - 1], view, max, ...o });
    if (s === 'end' || s === null) return stops;
    stops.push(s);
  }
  return 'never ends';
};
const starts = sheet.filter((_, i) => i % 2 === 0).map(b => b.top);
const stops = run();
check('starts each screen on a system, not on its words', stops.slice(1).every(s => starts.some(t => t - s >= 0 && t - s <= 12)), true);
check('always moves on', stops.every((s, i) => !i || s > stops[i - 1]), true);
const unseen = (list, v) => sheet.filter(b => !list.some(s => b.top >= s && b.bottom <= s + v)).length;
check('every line is shown whole', unseen(stops, view), 0);
for (const share of [0.75, 0.5]) {
  const some = run({ reach: view * share });
  check(`${share} of a screen: every line shown whole`, unseen(some, view), 0);
  check(`${share} of a screen: no fewer stops than a whole one`, some.length >= stops.length, true);
}
// Set to a part of a screen, each press goes about that far, never just a line.
const mixed = [0, 90, 260, 300, 560, 640, 700, 1010, 1100, 1390, 1500, 1800, 1850, 2100].flatMap(t => [{ top: t + 40, bottom: t + 78, page: 0 }]);
for (const share of [0.75, 0.5]) for (const [name, bands] of [['a sheet', sheet], ['uneven lines', mixed]]) {
  const end = Math.max(...bands.map(b => b.bottom)) + 60 - view, at = [0];
  for (let i = 0; i < 50; i++) {
    const here = at[at.length - 1], s = nextStop(bands, { at: here, view, reach: view * share, max: end });
    if (s === 'end') break;
    at.push(s ?? Math.min(end, here + view * share));
  }
  const moves = at.slice(1).map((s, i) => (s - at[i]) / (view * share));
  check(`${name}, ${share}: each press about that far`, moves.slice(0, -1).filter(m => m < 0.69 || m > 1.31), []);
  check(`${name}, ${share}: the last no further`, moves.at(-1) <= 1.31, true);
  const up = [];
  for (let y = at.at(-1); y > 0 && up.length < 50;) { y = previousStop(bands, { at: y, view, reach: view * share, max: end, step: view * share }); up.push(y); }
  check(`${name}, ${share}: back the same way`, up, at.slice(0, -1).reverse());
}
check('the last line needs no press of its own', stops, [0, 588, 1088, 1700]);
check('last line showing is the end', nextStop(sheet, { at: 1750, view, max }), 'end');
check('a song that fits is at its end', nextStop(system(20), { at: 0, view, max: 0 }), 'end');
check('nothing read yet: the usual distance', nextStop(null, { at: 0, view, max }), null);
check('no gap to stop in: the usual distance', nextStop([{ top: 0, bottom: 3000, page: 0 }], { at: 0, view, max }), null);

// --- Going back
const back = [];
for (let at = stops[stops.length - 1]; at > 0 && back.length < 50;) { at = previousStop(sheet, { at, view, max }); back.push(at); }
check('back through the same places', back, stops.slice(0, -1).reverse());
const nudged = previousStop(sheet, { at: stops[2] + 30, view, max });
check('nudged by a finger, back still moves', stops.includes(nudged) && nudged < stops[2] + 30, true);
check('back with nothing read', previousStop(null, { at: 500, view, max }), null);
const photo = [{ top: 0, bottom: 1500, page: 0 }, ...system(1600), ...system(1850)];
check('back over a picture: by the usual distance', previousStop(photo, { at: 630, view, max: 1400, step: 630 }), 0);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
