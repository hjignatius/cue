// Where a pedal press stops on a scrolling PDF: in the white space between two
// lines of music, so no line is cut in half at the top of the screen, and none
// is passed without having been shown whole.
//
// It looks at the picture of the page, not its text, so a scan works as well as
// a printed sheet. Each page is read once, as it is drawn (readBands), into the
// strips that have something on them. Paging then works in the scroll area's own
// pixels (bandsIn), with nothing left to read.

import { cleanStops } from './pageStops.js';

const drawn = new WeakMap();        // a page's canvas → its strips, 0–1 down the page
const SCAN_W = 480, SCAN_H = 1400;  // plenty to tell ink from paper
let scratch = null;

/**
 * The strips of a page that have something on them, top to bottom, as
 * [{ top, bottom }] from 0 to 1. `data` is RGBA pixels. A row is blank when
 * almost nothing on it differs from the paper; the outer edges don't count,
 * where a scan has shadows and a page its border. A page number alone at the
 * foot is left out.
 */
export function inkBands(data, w, h) {
  const lum = (i) => (data[i] * 3 + data[i + 1] * 6 + data[i + 2]) / 10;
  // The paper: the commonest shade, whatever colour the page is.
  const shades = new Uint32Array(16);
  for (let i = 0; i < data.length; i += 4 * 7) shades[Math.min(15, lum(i) >> 4)]++;
  const paper = shades.indexOf(Math.max(...shades)) * 16 + 8;
  const from = Math.round(w * 0.04), to = Math.round(w * 0.96);
  const allowed = Math.max(1, Math.round((to - from) * 0.004));
  const least = Math.max(2, Math.round(h * 0.003));   // a thinner gap is inside a line
  const bands = [];
  for (let y = 0; y < h; y++) {
    let ink = 0, left = w, right = 0;
    for (let x = from; x < to; x++) {
      if (Math.abs(lum((y * w + x) * 4) - paper) <= 56) continue;
      ink++;
      if (x < left) left = x;
      right = x;
    }
    if (ink <= allowed) continue;
    const last = bands[bands.length - 1];
    if (last && y - last.bottom < least) {
      last.bottom = y + 1;
      last.left = Math.min(last.left, left);
      last.right = Math.max(last.right, right);
    } else bands.push({ top: y, bottom: y + 1, left, right });
  }
  // A page number by itself at the foot of the page isn't worth a press: a
  // short mark, right at the bottom, with a clear space above it. A thin one is
  // read as two or three pieces.
  let foot = bands.length;
  while (foot > 0 && bands[foot - 1].right - bands[foot - 1].left < w * 0.08 && bands[foot - 1].top > h * 0.88) foot--;
  if (foot > 0 && foot < bands.length && bands[foot].top - bands[foot - 1].bottom > h * 0.03) bands.length = foot;
  return bands.map(b => ({ top: b.top / h, bottom: b.bottom / h }));
}

/** Read a page that has just been drawn. Failing only means paging as before. */
export function readBands(canvas) {
  drawn.delete(canvas);
  try {
    scratch ||= document.createElement('canvas');
    const w = scratch.width = Math.min(SCAN_W, canvas.width);
    const h = scratch.height = Math.min(SCAN_H, canvas.height);
    const ctx = scratch.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(canvas, 0, 0, w, h);
    drawn.set(canvas, inkBands(ctx.getImageData(0, 0, w, h).data, w, h));
  } catch { /* paged as before */ }
}

/** About to be redrawn: what was read no longer holds. */
export const forgetBands = (canvas) => { drawn.delete(canvas); };

/**
 * Every strip in a scroll area, in its own pixels, with the page each is on.
 * Null until every page has been read: a page still being drawn looks blank,
 * and would be paged straight past.
 */
export function bandsIn(el) {
  const pages = [...el.querySelectorAll('canvas[data-page]')];
  if (!pages.length) return null;
  const zero = el.getBoundingClientRect().top - el.scrollTop;
  const out = [];
  for (const [page, canvas] of pages.entries()) {
    const bands = drawn.get(canvas);
    if (!bands) return null;
    const r = canvas.getBoundingClientRect();
    for (const b of bands) out.push({ top: r.top - zero + b.top * r.height, bottom: r.top - zero + b.bottom * r.height, page });
  }
  return out;
}

const PAD = 12;      // white left above the line a screen starts with

/** The strips read on one page's canvas, 0–1 down it. */
export const bandsOn = (canvas) => drawn.get(canvas) || null;

/**
 * Where the first page in a scroll area begins: at what is printed on it, not
 * the white above, which can push the first line of music off the screen
 * (a tester's songs, 2026-12-31). 0 until it has been read.
 */
export function pageStart(el) {
  const canvas = el?.querySelector('canvas[data-page]'), first = drawn.get(canvas)?.[0];
  if (!first) return 0;
  const r = canvas.getBoundingClientRect(), top = r.top - el.getBoundingClientRect().top + el.scrollTop;
  return Math.max(0, Math.floor(top + first.top * r.height - PAD));
}

/** The stops set by hand (pageStops.js) on the pages in a scroll area, in its pixels. */
export function marksIn(el, stops) {
  const byPage = cleanStops(stops), zero = el.getBoundingClientRect().top - el.scrollTop, out = [];
  for (const canvas of el.querySelectorAll('canvas[data-page]')) {
    const r = canvas.getBoundingClientRect();
    for (const f of byPage[canvas.dataset.page] || []) out.push(Math.floor(r.top - zero + f * r.height));
  }
  return out;
}

/**
 * How much white to add under a song `height` tall so that its last stop can be
 * reached. Without it the last screen can't start where it should: it backed up
 * into the line before.
 */
export function roomBelow(bands, { view, height, start = 0, ...how }) {
  let at = start;
  for (let i = 0; i < 1000; i++) {
    const next = nextStop(bands, { ...how, at, view, max: Infinity }) ?? at + (how.step || view * 0.9);
    if (next === 'end' || next <= at) break;
    at = next;
  }
  return Math.max(0, Math.ceil(at + view - height));
}

/** Give a scroll area that room, on `box`, and return how far it scrolls then. */
export function makeRoom(el, box, bands, how) {
  const had = Number(box.dataset.room) || 0, view = el.clientHeight, height = el.scrollHeight - had;
  const room = bands && height - view > 1 ? roomBelow(bands, { ...how, view, height }) : 0;
  if (room !== had) {
    box.style.paddingBottom = room ? `${(parseFloat(getComputedStyle(box).paddingBottom) || 0) - had + room}px` : '';
    box.dataset.room = room;
  }
  return el.scrollHeight - view;
}
export function clearRoom(box) {
  if (!box?.dataset.room) return;
  box.style.paddingBottom = '';
  delete box.dataset.room;
}

// The gaps, and how wide one between two lines of music is on this PDF: the
// narrower ones, from a staff to its words or a chord to its lyric, don't
// count unless there is nothing better.
function gapsOf(bands) {
  const gaps = [];
  for (let i = 1; i < bands.length; i++) {
    const a = bands[i - 1], b = bands[i];
    gaps.push({ from: a.bottom, to: b.top, size: b.top - a.bottom, turn: a.page !== b.page });
  }
  const inside = gaps.filter(g => !g.turn).map(g => g.size).sort((x, y) => x - y);
  return { gaps, wide: inside.length ? inside[Math.floor((inside.length - 1) * 0.8)] : 0 };
}

// Whole pixels, as the browser scrolls, so going back finds the same places.
const stopAt = (g) => Math.max(0, Math.floor(g.to - Math.min(PAD, g.size / 2)));

// Of the gaps offered, the last that is about as wide as the widest. Between
// two pages always counts.
function lastGood(offered) {
  const best = Math.max(0, ...offered.filter(g => !g.turn).map(g => g.size));
  return { best, gap: offered.filter(g => g.turn || g.size >= best * 0.65).pop() };
}

/**
 * The next stop down from `at`, or 'end' when the last line is already on
 * screen, or null when there's no clear gap (the caller moves its usual
 * distance). `view` is the height of the screen, `reach` how far down it a press
 * may go (all of it, three quarters, half), `max` the furthest it scrolls,
 * `marks` the stops set by hand (marksIn).
 */
export function nextStop(bands, how) {
  const { at, view, max, marks = [] } = how;
  // A stop set by hand comes before any of Cue's own, however near it is, unless
  // something above it hasn't been shown whole yet, as on a smaller screen: then
  // Cue's stops, up to it.
  const mark = marks.find(m => m > at + 2);
  if (mark === undefined || mark > max) return ownStop(bands, how);
  const unseen = bands?.some(b => b.top < mark - 1 && b.bottom > at + view * 1.02);
  if (!unseen) return mark;
  const own = ownStop(bands, how);
  if (own === null) return at + view * 0.9 < mark ? null : mark;
  return own === 'end' ? mark : Math.min(own, mark);
}

function ownStop(bands, { at, view, reach = view, max }) {
  if (!bands?.length) return null;
  const last = bands[bands.length - 1].bottom;
  if (last <= at + view + 1 || at >= max - 1) return 'end';
  const { gaps, wide } = gapsOf(bands);
  if (reach < view) return partStop(bands, gaps, { at, view, reach, max, last });
  let pick = null;
  // Past the middle of the screen if there's a proper gap there, else a little
  // higher, before settling for a narrow one.
  for (const share of [0.5, 0.3]) {
    const { best, gap } = lastGood(gaps.filter(g => g.from <= at + reach && stopAt(g) > at + reach * share));
    if (!gap) continue;
    if (gap.turn || best >= wide * 0.6) { pick = gap; break; }
    pick ||= gap;
  }
  if (!pick) return null;
  let stop = stopAt(pick);
  // Less white above when that brings the last line on, not another press for it.
  if (last - view > stop && last - view <= pick.to) stop = Math.floor(last - view);
  if (stop <= max) return stop;
  // Past the end of the scroll. Start the last screen on a whole line too, if
  // one does that with the end of the song showing.
  const { gap } = lastGood(gaps.filter(g => stopAt(g) <= max && stopAt(g) > at + 1 && stopAt(g) + view >= last));
  return gap ? stopAt(gap) : max;
}

// Pages turn by set to half or three quarters: a press goes about that far every
// time, to the clear gap nearest it. It used to take any gap short of it, so a
// press set to half a screen could move by one line (Howard, 2026-12-28).
const NEAR = 0.3;    // how much shorter or longer than asked, at most
function partStop(bands, gaps, { at, view, reach, max, last }) {
  const least = at + reach * (1 - NEAR), most = Math.min(at + view, at + reach * (1 + NEAR), max);
  const shown = (g) => g.from <= at + view;        // nothing passed unseen
  // The end of the song within reach: all the way there, on a whole line if can be.
  if (last - view <= most) {
    const { gap } = lastGood(gaps.filter(g => stopAt(g) > at + 1 && stopAt(g) <= most && stopAt(g) + view >= last && shown(g)));
    return gap ? stopAt(gap) : Math.min(max, Math.ceil(last - view));
  }
  const near = gaps.filter(g => stopAt(g) >= least && stopAt(g) <= most && shown(g));
  const best = Math.max(0, ...near.filter(g => !g.turn).map(g => g.size));
  const off = (g) => Math.abs(stopAt(g) - at - reach);
  const [gap] = near.filter(g => g.turn || g.size >= best * 0.65).sort((a, b) => off(a) - off(b));
  if (gap) return stopAt(gap);
  // No gap there. The usual distance, unless that would pass the top of
  // something too tall to have been seen whole: then to its top.
  const tall = gaps.find(g => stopAt(g) > at + reach * 0.3 && stopAt(g) < least && shown(g)
    && bands.some(b => b.top === g.to && b.bottom > at + view));
  return tall ? stopAt(tall) : null;
}

/**
 * The stop before `at`: back through the places Next stops at from the top, so
 * Previous lands where you were. `step` is the usual distance, for the places
 * with no clear gap, `start` where the song begins (pageStart). Null when
 * there's nothing to go by.
 */
export function previousStop(bands, { at, view, reach = view, max, step = reach, marks, start = 0 }) {
  if (!bands?.length) return null;
  const stops = [start];
  for (;;) {
    const here = stops[stops.length - 1];
    const next = nextStop(bands, { at: here, view, reach, max, marks }) ?? Math.min(max, here + step);
    if (next !== 'end' && Math.abs(next - at) <= 2) return here;    // on a stop itself
    if (next === 'end' || next >= at - 2 || next <= here) break;
    stops.push(next);
  }
  // Moved by a finger to just past a stop: that would hardly move, so the one
  // before it, when that still leaves no line unseen.
  const [before, near] = [stops[stops.length - 2], stops[stops.length - 1]];
  if (reach < view) {   // whichever is nearer the distance asked for
    return before !== undefined && at - before <= view && Math.abs(at - before - reach) < Math.abs(at - near - reach) ? before : near;
  }
  return before !== undefined && at - near < reach * 0.2 && at - before <= view ? before : near;
}
