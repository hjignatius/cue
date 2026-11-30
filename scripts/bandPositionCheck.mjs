// Band sync: the leader's place in a song, read on one screen and found again
// on another laid out differently (src/utils/bandPosition.js).
//
// Run: node scripts/bandPositionCheck.mjs

import { framed, placeAt, topOf, songIndexFor } from '../src/utils/bandPosition.js';

let passed = 0, failed = 0;
function check(name, got, want) {
  const ok = typeof want === 'number' ? Math.abs(got - want) < 1e-6 : JSON.stringify(got) === JSON.stringify(want);
  if (ok) passed++;
  else { failed++; console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
}

// An iPad: a 100px title, then 100 lines 40px apart.
const ipad = framed(Array.from({ length: 100 }, (_, i) => ({ line: i, top: 100 + 40 * i })), 100 + 40 * 100 + 200);
// A small tablet with bigger text: 60px lines, and lines 10-19 wrap to two rows.
const small = (() => {
  const out = []; let top = 150;
  for (let i = 0; i < 100; i++) { out.push({ line: i, top }); top += i >= 10 && i < 20 ? 120 : 60; }
  return framed(out, top + 200);
})();

check('the top of the screen is the title', placeAt(ipad, 0), -1);
check('half way down the title', placeAt(ipad, 50), -0.5);
check('line 10 at the top', placeAt(ipad, 500), 10);
check('a third of the way to line 24', placeAt(ipad, 100 + 40 * 23 + 40 / 3), 23 + 1 / 3);
check('past the last line is the end', placeAt(ipad, 999999), 100);

check('line 10 on the small tablet', topOf(small, 10), 150 + 600);
check('line 15, after five wrapped lines', topOf(small, 15), 150 + 600 + 5 * 120);
check('line 30, past all the wrapped lines', topOf(small, 30), 150 + 600 + 10 * 120 + 10 * 60);
check('the title on the small tablet', topOf(small, -0.5), 75);

// The point of it: the iPad's place, found on the small tablet, is the same line.
for (const y of [0, 333, 1000, 2345, 4000]) {
  const place = placeAt(ipad, y);
  check(`iPad at ${y}px is the same line on the small tablet`, placeAt(small, topOf(small, place)), place);
}

// A PDF: pages 1-3, each 800px tall with a 12px gap; "page 2, 40% down".
const pdf = framed([0, 1, 2].map(p => ({ line: p, top: 16 + 812 * p })), 16 + 812 * 3);
check('40% down page 2', placeAt(pdf, 16 + 812 + 0.4 * 812), 1.4);
const pdfBig = framed([0, 1, 2].map(p => ({ line: p, top: 16 + 1212 * p })), 16 + 1212 * 3);
check('40% down page 2 on a bigger screen', topOf(pdfBig, 1.4), 16 + 1212 + 0.4 * 1212);

check('no anchors reads as the top', placeAt([], 500), 0);
check('a song with no title has no anchor before it', framed([{ line: 0, top: 0 }], 100)[0], { line: 0, top: 0 });

const songs = [{ id: 'a' }, { id: 'mine-b' }, { id: 'c' }];
const shareOf = new Map([['mine-b', 'b']]);
check('the leader\'s song by id', songIndexFor(songs, 'c', 0, shareOf), 2);
check('the follower\'s own copy of it', songIndexFor(songs, 'b', 0, shareOf), 1);
check('a song the follower lacks: the same place in the set', songIndexFor(songs, 'zz', 1, shareOf), 1);
check('a song they lack, past their set', songIndexFor(songs, 'zz', 7, shareOf), -1);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
