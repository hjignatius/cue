// Band sync: the leader's place in a song, read on one screen and found again
// on another laid out differently (src/utils/bandPosition.js).
//
// Run: node scripts/bandPositionCheck.mjs

import { PDF_LINE, framed, placeAt, topOf, songIndexFor, speedOf, strayed, messageClock, holdFor, stretched, leaderMoved } from '../src/utils/bandPosition.js';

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

// The leader's messages, simulated: the leader's place every 100ms as the
// app looks at it, a message whenever it has strayed from what followers
// predict, and the 2s heartbeat. Returns the messages sent and the furthest a
// follower predicting from them was from the leader (in lines).
function simulate(path, secs, line = 1) {
  let sent = null, trail = [], msgs = 0, worst = 0, beat = 0;
  for (let now = 0; now <= secs * 1000; now += 100) {
    const at = path(now / 1000);
    trail.push({ at, when: now });
    while (now - trail[0].when > 1000) trail.shift();
    const send = () => { sent = { at, v: speedOf(trail, at, now, line), when: now }; msgs++; };
    if (strayed(sent, at, now, line)) send();
    else if (now - beat >= 2000) { beat = now; send(); }
    const predicted = sent.at + sent.v * Math.min(4, (now - sent.when) / 1000);
    worst = Math.max(worst, Math.abs(predicted - at));
  }
  return { msgs, worst };
}

// Auto-scroll: 100 lines in 3 minutes.
const auto = simulate(t => t * 100 / 180, 180);
check('auto-scroll: no more than the heartbeat, about 30 a minute', auto.msgs <= 95, true);
check('auto-scroll: a follower is never off by more than a fifth of a line', auto.worst < 0.2, true);
console.log(`  auto-scroll, 3 min: ${auto.msgs} messages (was ~1800), off by at most ${auto.worst.toFixed(3)} lines`);

// Auto-scroll that stops at 60s and starts again at 70s.
const stop = simulate(t => (t < 60 ? t : t < 70 ? 60 : t - 10) * 100 / 180, 120);
check('a stop: a follower overshoots by under a third of a line', stop.worst < 0.33, true);
console.log(`  stop and start, 2 min: ${stop.msgs} messages, off by at most ${stop.worst.toFixed(3)} lines`);

// A finger: a flick from line 10 to line 30 that slows over 1.5s, then still.
const flick = simulate(t => (t < 1 ? 10 : t < 2.5 ? 10 + 20 * (1 - (1 - (t - 1) / 1.5) ** 2) : 30), 10);
check('a flick: at most ten a second while it moves, then quiet', flick.msgs <= 10 * 2 + 5, true);
check('a flick: a follower is never more than 3 lines behind', flick.worst < 3, true);
console.log(`  flick, 10 s: ${flick.msgs} messages, off by at most ${flick.worst.toFixed(2)} lines while moving`);

// A PDF, whose place is in pages: auto-scroll through 3 pages in 3 minutes.
// Measured in pages, its speed read as zero and followers stepped every 2s.
const PAGE_PX = 1100;   // an iPad's page, about
const pdfAuto = simulate(t => t * 3 / 180, 180, PDF_LINE);
check('PDF auto-scroll: no more than the heartbeat', pdfAuto.msgs <= 95, true);
check('PDF auto-scroll: a follower is never off by more than 5px', pdfAuto.worst * PAGE_PX < 5, true);
console.log(`  PDF auto-scroll, 3 min: ${pdfAuto.msgs} messages, off by at most ${(pdfAuto.worst * PAGE_PX).toFixed(1)}px`);
const slow = simulate(t => t * 1 / 180, 180, PDF_LINE);
check('PDF slow scroll (a page in 3 min): never off by more than 5px', slow.worst * PAGE_PX < 5, true);
console.log(`  PDF slow scroll, 3 min: ${slow.msgs} messages, off by at most ${(slow.worst * PAGE_PX).toFixed(1)}px`);

// Messages that take uneven time to arrive (a tenth to a third of a second,
// through the server's database), with the leader's clock 5s off. A follower
// timing its guess from ARRIVAL steps back whenever a message is slower than
// the one before (Howard, 2026-12-01: "goes back a 1/16 inch and continues
// on"); timed from when it was sent (messageClock) it doesn't.
function jittery(path, secs, { fromSent, hold }) {
  let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const SKEW = 5000, msgs = [];
  let sent = null, trail = [], beat = 0;
  for (let now = 0; now <= secs * 1000; now += 100) {
    const at = path(now / 1000);
    trail.push({ at, when: now });
    while (now - trail[0].when > 1000) trail.shift();
    const send = () => { sent = { at, v: speedOf(trail, at, now), when: now }; msgs.push({ ...sent, t: now + SKEW, arrive: now + 100 + 250 * rnd() }); };
    if (strayed(sent, at, now)) send();
    else if (now - beat >= 2000) { beat = now; send(); }
  }
  msgs.sort((a, b) => a.arrive - b.arrive);
  const late = messageClock();
  let p = null, k = 0, shown = null, back = 0;
  for (let now = 0; now <= secs * 1000; now += 16) {
    while (k < msgs.length && msgs[k].arrive <= now) {
      const m = msgs[k++];
      p = { ...m, got: m.arrive - (fromSent ? late(m.t, m.arrive) : 0) };
    }
    if (!p) continue;
    const place = p.at + p.v * Math.min(4, (now - p.got) / 1000);
    if (shown == null || !(hold && holdFor(place, shown, p.v))) {
      if (shown != null) back = Math.max(back, shown - place);
      shown = place;
    }
  }
  return back;
}
const steady = t => t * 100 / 180;
const oldBack = jittery(steady, 180, { fromSent: false, hold: false });
const newBack = jittery(steady, 180, { fromSent: true, hold: false });
const heldBack = jittery(steady, 180, { fromSent: true, hold: true });
check('uneven delay, timed from arrival: it did step back (the bug)', oldBack > 0.02, true);
check('uneven delay, timed from sending: steps back are tiny', newBack < oldBack / 3, true);
check('uneven delay, timed from sending and holding: never steps back', heldBack, 0);
console.log(`  uneven delay, 3 min: largest step back ${(oldBack * 40).toFixed(1)}px before, ${(newBack * 40).toFixed(1)}px timed from sending, ${(heldBack * 40).toFixed(1)}px holding (40px lines)`);
check('hold: a little ahead while the leader moves on', holdFor(10, 10.3, 0.5), true);
check('hold: not when the leader goes back up', holdFor(10, 10.3, -0.5), false);
check('hold: not when the leader has stopped', holdFor(10, 10.3, 0), false);
check('hold: not a line or more ahead', holdFor(10, 11.2, 0.5), false);
check('a message with no stamp (an older leader) counts as on time', messageClock()(undefined, 5), 0);
const lc = messageClock();
lc(1000, 6100); lc(2000, 7300);
check('late: compared with the quickest lately', lc(3000, 8250), 150);
check('late: a new leader with another clock starts again', lc(4000, 99000), 0);

// A shorter screen (an Android tablet in landscape) shows fewer lines than the
// leader's iPad, so it has further to scroll. Same 100-line song, 40px lines:
// the iPad shows 20 lines, the Android 14.
{
  const song = framed(Array.from({ length: 100 }, (_, i) => ({ line: i, top: 100 + 40 * i })), 100 + 40 * 100 + 128);
  const ipadEnd = placeAt(song, song.at(-1).top - 20 * 40), androidEnd = placeAt(song, song.at(-1).top - 14 * 40);
  const start = placeAt(song, 0);
  check('stretch: the top is the top on both', stretched(start, ipadEnd, start, androidEnd), start);
  check('stretch: the leader at their end puts the follower at its end', stretched(ipadEnd, ipadEnd, start, androidEnd), androidEnd);
  check('stretch: before, the follower stopped six lines short', +(androidEnd - ipadEnd).toFixed(2), 6);
  const mid = stretched(40, ipadEnd, start, androidEnd);
  check('stretch: half way, a few lines further down, inside the leader\'s view', mid > 40 && mid + 14 <= 40 + 20, true);
  check('stretch: a taller follower stops sooner', stretched(ipadEnd, ipadEnd, start, ipadEnd - 4), ipadEnd - 4);
  check('stretch: an older leader sends no end: the place as it is', stretched(40, undefined, start, androidEnd), 40);
  check('stretch: a song that fits the leader\'s screen: the place as it is', stretched(start, start, start, androidEnd), start);
  check('stretch: never past the follower\'s end', stretched(ipadEnd + 3, ipadEnd, start, androidEnd), androidEnd);
}
check('peek: the leader still in the same place', leaderMoved({ songId: 'a', at: 10 }, { songId: 'a', at: 10.1, v: 0 }), false);
check('peek: the leader scrolled on', leaderMoved({ songId: 'a', at: 10 }, { songId: 'a', at: 10.5, v: 0 }), true);
check('peek: the leader is moving', leaderMoved({ songId: 'a', at: 10 }, { songId: 'a', at: 10, v: 0.4 }), true);
check('peek: the leader went to another song', leaderMoved({ songId: 'a', at: 10 }, { songId: 'b', at: 10, v: 0 }), true);
check('peek: an older leader with no speed, still', leaderMoved({ songId: 'a', at: 3 }, { songId: 'a', at: 3 }), false);
check('peek: a PDF, a tenth of a page is a move', leaderMoved({ songId: 'a', at: 1.2 }, { songId: 'a', at: 1.3, v: 0 }, PDF_LINE), true);

console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
