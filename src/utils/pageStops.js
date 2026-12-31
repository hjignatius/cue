// Stops set by hand on a PDF song: where a pedal press lands on a page that is
// too big for the screen, for someone who wants to turn somewhere Cue wouldn't.
//
// song.pdfStops is { 1: [0.44, 0.68] }: by page number, how far down the page as
// it is shown, 0 to 1, each one the top of the screen after a press. A song with
// none pages as Cue finds best (pdfStops.js).

const NEAR = 0.012;     // two stops closer than this are one

export function cleanStops(stops) {
  const out = {};
  for (const k of Object.keys(stops || {})) {
    if (!(Number.isInteger(Number(k)) && Number(k) > 0) || !Array.isArray(stops[k])) continue;
    const list = stops[k].filter(f => typeof f === 'number' && f > 0 && f < 1).sort((a, b) => a - b)
      .filter((f, i, all) => !i || f - all[i - 1] >= 0.0005);
    if (list.length) out[k] = list;
  }
  return out;
}

export const stopCount = (stops) => Object.values(cleanStops(stops)).reduce((n, l) => n + l.length, 0);

const round = (f) => Math.round(Math.min(0.999, Math.max(0.001, f)) * 10000) / 10000;
const withPage = (stops, page, list) => {
  const { [page]: _old, ...rest } = cleanStops(stops);
  return cleanStops({ ...rest, [page]: list });
};

/** One more stop on `page`; the same stops when there is one there already. */
export function addStop(stops, page, at) {
  const list = cleanStops(stops)[page] || [], f = round(at);
  return withPage(stops, page, list.some(s => Math.abs(s - f) < NEAR) ? list : [...list, f]);
}

export const removeStop = (stops, page, i) =>
  withPage(stops, page, (cleanStops(stops)[page] || []).filter((_, n) => n !== i));

export const moveStop = (stops, page, i, at) =>
  withPage(stops, page, (cleanStops(stops)[page] || []).map((f, n) => (n === i ? round(at) : f)));

// The least gap that is between two lines of music rather than inside one: where
// the gaps on the page, smallest first, jump the most. Lines of plain words are
// all about as far apart, with no such jump, and each is a line of its own.
function between(bands) {
  const gaps = bands.slice(1).map((b, n) => Math.max(0.004, b.top - bands[n].bottom)).sort((a, b) => a - b);
  let most = 1.8, least = 0;
  for (let i = 1; i < gaps.length; i++) {
    if (gaps[i] / gaps[i - 1] >= most) { most = gaps[i] / gaps[i - 1]; least = gaps[i]; }
  }
  return least;
}

/**
 * Where a tap at `at` (0–1 down the page) puts a stop: just above the line of
 * music tapped, or the next one down when the tap is between two. A line is all
 * of it, its staffs, words and tab, which have only small gaps between them.
 * `bands` is what is on the page (inkBands); with none, right where it was tapped.
 */
export function snapStop(bands, at) {
  if (!bands?.length) return at;
  let i = bands.findIndex(b => b.bottom >= at);
  if (i < 0) return at;
  const gap = (n) => bands[n].top - bands[n - 1].bottom;
  while (i > 0 && gap(i) < between(bands)) i--;
  return Math.max(0, bands[i].top - Math.min(0.008, i ? gap(i) / 2 : bands[0].top / 2));
}
