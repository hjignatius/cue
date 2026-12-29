// Present's floating buttons keep to their edges when the screen changes shape.
//
// Run: node scripts/panelPlaceCheck.mjs
import { placeFromHome } from '../src/utils/panelPlace.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${g}\n      want: ${w}`);
}
const UP = { vw: 390, vh: 800 }, SIDE = { vw: 844, vh: 390 };
const pill = { w: 52, h: 90 }, open = { w: 140, h: 380 };

check('bottom right stays bottom right', placeFromHome({ x: 322, y: 694, ...pill, ...UP }, { ...pill, ...SIDE }), { x: 776, y: 284 });
check('bottom left stays bottom left', placeFromHome({ x: 16, y: 694, ...pill, ...UP }, { ...pill, ...SIDE }), { x: 16, y: 284 });
check('top right stays top right', placeFromHome({ x: 322, y: 16, ...pill, ...UP }, { ...pill, ...SIDE }), { x: 776, y: 16 });
check('top left stays top left', placeFromHome({ x: 16, y: 16, ...pill, ...UP }, { ...pill, ...SIDE }), { x: 16, y: 16 });
check('sideways to upright too', placeFromHome({ x: 776, y: 284, ...pill, ...SIDE }, { ...pill, ...UP }), { x: 322, y: 694 });
check('back on its own screen, exactly', placeFromHome({ x: 201, y: 333, ...pill, ...UP }, { ...pill, ...UP }, 'right'), { x: 201, y: 333 });
check('folded meanwhile: the right edge stands', placeFromHome({ x: 234, y: 404, ...open, ...UP }, { ...pill, ...UP }, 'right'), { x: 322, y: 404 });
check('folded meanwhile, anchored left', placeFromHome({ x: 16, y: 404, ...open, ...UP }, { ...pill, ...UP }), { x: 16, y: 404 });
check('folded, then turned: still at the right edge', placeFromHome({ x: 234, y: 404, ...open, ...UP }, { ...pill, ...SIDE }, 'right'), { x: 776, y: 284 });
// Any edge gap survives any change of screen, for a panel that fits.
for (const vw of [320, 390, 768, 1366]) for (const vh of [390, 700, 1024]) for (const gap of [0, 16, 60]) {
  const home = { x: 390 - 52 - gap, y: 800 - 90 - gap, ...pill, ...UP };
  const p = placeFromHome(home, { ...pill, vw, vh }, 'right');
  check(`gap ${gap} on ${vw}x${vh}`, [vw - p.x - 52, vh - p.y - 90], [gap, gap]);
}
console.log(`${pass} passed, ${fail} failed`);
if (fail) process.exit(1);
