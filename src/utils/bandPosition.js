// Where the band is in a song, the same on every screen.
//
// The leader's tablet says which LINE of the song is at the top of its screen,
// not how far it has scrolled: a small tablet with large text wraps and spaces
// the song differently from an iPad, so the same scroll distance lands in a
// different verse. Every follower has the same lines, so "line 23 and a third
// at the top" puts each of them in the same place whatever their screen.
//
// A place is a number: 23.33 is a third of the way from line 23 to line 24. A
// PDF's pages are its lines (page 2 is 1, and 1.4 is 40% down page 2), since a
// page shrinks or grows evenly with the screen.
//
// An anchor is { line, top }: a line of the song and how far down the scrolled
// content it starts. The functions here are plain arithmetic on anchors, so
// they can be checked without a screen (scripts/bandPositionCheck.mjs).

/**
 * The anchors to measure between: the song's own, with one before the first
 * (the title, at the very top) and one after the last (the end of the content).
 * Anchors must be in order down the page.
 */
export function framed(anchors, contentHeight) {
  if (!anchors.length) return [];
  const first = anchors[0], last = anchors[anchors.length - 1];
  const out = [];
  if (first.top > 0) out.push({ line: first.line - 1, top: 0 });
  out.push(...anchors);
  if (contentHeight > last.top) out.push({ line: last.line + 1, top: contentHeight });
  return out;
}

/** The place at `y` down the content: between the anchors either side. */
export function placeAt(anchors, y) {
  if (!anchors.length) return 0;
  if (y <= anchors[0].top) return anchors[0].line;
  for (let k = 1; k < anchors.length; k++) {
    const a = anchors[k - 1], b = anchors[k];
    if (y < b.top) return a.line + (b.line - a.line) * (y - a.top) / Math.max(1, b.top - a.top);
  }
  return anchors[anchors.length - 1].line;
}

/** How far down the content a place is: the other way round from placeAt. */
export function topOf(anchors, place) {
  if (!anchors.length) return 0;
  if (place <= anchors[0].line) return anchors[0].top;
  for (let k = 1; k < anchors.length; k++) {
    const a = anchors[k - 1], b = anchors[k];
    if (place < b.line) return a.top + (b.top - a.top) * (place - a.line) / Math.max(1e-9, b.line - a.line);
  }
  return anchors[anchors.length - 1].top;
}

/**
 * The leader's place, stretched to this screen. A screen that shows fewer
 * lines than the leader's (an Android tablet is shorter in landscape than an
 * iPad's 4:3) has further to scroll: with the leader's top line at its top it
 * stopped short of the end, the last lines out of reach (Howard, 2026-12-05).
 * So the place goes the same share of the way from the top (`start`) to the
 * furthest this screen scrolls (`ownEnd`) as the leader is from the top to the
 * furthest theirs does (`leaderEnd`): both at the top together, both at the
 * end together, and in between the leader's screen is about centred on this
 * one. A leader whose song fits without scrolling, or an older leader that
 * sends no end, gives the place as it is.
 */
export function stretched(place, leaderEnd, start, ownEnd) {
  if (!Number.isFinite(leaderEnd) || !Number.isFinite(ownEnd) || leaderEnd - start < 0.01) return place;
  const share = Math.max(0, Math.min(1, (place - start) / (leaderEnd - start)));
  return start + share * Math.max(0, ownEnd - start);
}

/**
 * Has the leader moved since a follower scrolled to look for themselves
 * (`peek`, the leader's place then)? A follower may scroll by finger to see
 * the rest of a song that fits the leader's screen but not theirs; the
 * leader's next move takes them back. A quarter of a line
 * is a move, less is the same place measured again.
 */
export function leaderMoved(peek, pos, line = 1) {
  if (!peek || !pos) return true;
  if (peek.songId !== pos.songId) return true;
  if (Number.isFinite(pos.v) && pos.v !== 0) return true;
  return !(Math.abs((pos.at ?? 0) - (peek.at ?? 0)) < 0.25 * line);
}

/**
 * Which of this tablet's songs the leader is on. A follower playing their own
 * copy of a song has it under another id, so `shareOf` (their id -> the shared
 * one) is asked first. Falls back to the leader's position in the set, then -1.
 */
export function songIndexFor(songs, songId, index, shareOf) {
  const at = songs.findIndex(s => (shareOf?.get?.(s.id) ?? s.id) === songId);
  if (at >= 0) return at;
  return Number.isInteger(index) && index >= 0 && index < songs.length ? index : -1;
}

// A PDF's place is in pages, not lines, and the limits below are in lines.
// A page of a song sheet is about forty lines, so on a PDF a "line" is a
// fortieth of a page. Measured in whole pages, a slow scroll (a few hundredths
// of a page a second) read as standing still: the leader sent no speed, and
// followers moved only on the 2s heartbeat, a step at a time (Howard,
// 2026-12-01: "moves about an 1/8 inch at a time").
export const PDF_LINE = 1 / 40;

/**
 * The leader's speed in places a second, from `trail` (their recent places,
 * { at, when } in ms, oldest first) and where they are now. Still for the last
 * 0.2s is stopped, whatever came before, so a follower doesn't carry on past
 * where the leader stopped. `line` is one line in the place's units (1 for a
 * song's text, PDF_LINE for a PDF).
 */
export function speedOf(trail, at, now, line = 1) {
  const back = (ms) => trail.find(s => now - s.when <= ms);
  const recent = back(200);
  if (!recent || Math.abs(at - recent.at) < 0.005 * line) return 0;
  const from = back(600) || trail[0];
  const secs = (now - from.when) / 1000;
  return secs >= 0.15 ? (at - from.at) / secs : 0;
}

// A place a follower may be off by before the leader says where they are:
// an eighth of a line. And the most often the leader says it: four a second,
// or ten while they're off by more than a line (a flick, a jump).
export const STRAY_LINES = 0.12;
export const STRAY_EVERY_MS = 250;
export const FAR_LINES = 1;
export const FAR_EVERY_MS = 100;

/**
 * Has the leader strayed from where followers will be predicting, given the
 * last place `sent` ({ at, v, when })? Nothing sent yet is strayed.
 */
export function strayed(sent, at, now, line = 1) {
  if (!sent) return true;
  const predicted = sent.at + sent.v * (now - sent.when) / 1000;
  const off = Math.abs(at - predicted);
  const since = now - sent.when;
  return off > FAR_LINES * line ? since >= FAR_EVERY_MS : off > STRAY_LINES * line && since >= STRAY_EVERY_MS;
}

/**
 * How late each of the leader's messages is, in ms, compared with the
 * quickest one lately. A follower guesses where the leader is now from where
 * they were when the message was SENT; timing that from when it arrived made
 * a message slower than the one before look older than it was, so the guess
 * ran ahead and the next message pulled it back (Howard, 2026-12-01: "goes
 * back a 1/16 inch and continues on", Mac leading an iPad). The leader's
 * clock and the follower's differ, so they're never compared directly: each
 * message's (arrival - sent stamp) is the clock gap plus its delay, and the
 * smallest of the last `keep` is the gap plus the quickest delay. A message
 * more than 1.5s later than that is a new leader or a reset clock: start again.
 *
 * Returns late(sentStamp, arrivedStamp) -> ms to take off the arrival time.
 */
export function messageClock(keep = 20) {
  let gaps = [];
  return (sent, arrived) => {
    if (!Number.isFinite(sent)) return 0;
    const gap = arrived - sent;
    if (gaps.length && gap - Math.min(...gaps) > 1500) gaps = [];
    gaps.push(gap);
    if (gaps.length > keep) gaps.shift();
    return gap - Math.min(...gaps);
  };
}

/**
 * Should a follower hold still rather than move back to `place`? Only for a
 * small step back while the leader is moving forward: they'll catch up within
 * a moment, and a screen that steps back and carries on looks wrong. A bigger
 * gap, a leader going back up, or a leader who's stopped still moves it.
 */
export function holdFor(place, current, v, line = 1) {
  return v > 0 && current > place && current - place < line;
}

/**
 * Can `scroller` show every element matching `selector` (a song's lines, a
 * PDF's pages) at once, from the top of the first to the bottom of the last?
 */
export function seesWhole(scroller, selector) {
  if (!scroller) return false;
  const all = scroller.querySelectorAll(selector);
  if (!all.length) return false;
  const box = scroller.getBoundingClientRect();
  const top = all[0].getBoundingClientRect().top, bottom = all[all.length - 1].getBoundingClientRect().bottom;
  return top >= box.top - 1 && bottom <= box.bottom + 1;
}

/**
 * Read a scroller's anchors from the page: every element matching `selector`,
 * its line from `attr` (less `base`, so PDF page 1 is 0), measured from the top
 * of the scrolled content.
 */
export function anchorsOf(scroller, selector, attr, base = 0) {
  if (!scroller) return [];
  const origin = scroller.getBoundingClientRect().top - scroller.scrollTop;
  const out = [];
  for (const el of scroller.querySelectorAll(selector)) {
    const line = Number(el.getAttribute(attr)) - base;
    if (!Number.isFinite(line)) continue;
    out.push({ line, top: el.getBoundingClientRect().top - origin });
  }
  out.sort((a, b) => a.top - b.top || a.line - b.line);
  return framed(out, scroller.scrollHeight);
}
