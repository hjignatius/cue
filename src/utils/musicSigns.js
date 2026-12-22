// The flat or sharp of a chord name, printed as a sign from a music font.
//
// Notation programs set a chord's letter in a text font and its ♭ or ♯ as a
// run of its own in their music font, under a code only that font knows. Cue
// dropped the sign, so Bb was read as B and F#m as Fm (the sheet music in a
// ukulele chord melody book, 2026-12-22).
//
// Only a sign standing right after a chord's letter on its line, or between
// its figures (A7♯5), is read: the same codes elsewhere are noteheads and the
// like, and are left alone.

const SIGNS = new Map([
  ['\ue0b4', '♭'], ['\ue0b2', '♯'],   // TTkStava
  ['\ue260', '♭'], ['\ue262', '♯'],   // SMuFL, the standard layout: accidentals
  ['\ued60', '♭'], ['\ued62', '♯'],   // SMuFL: accidentals for chord symbols
]);
const TYPED = { '♭': 'b', '♯': '#' };
const NOTE_LAST = /(?:^|[\s/(|[-])[A-G]$/;
const FIGURE_LAST = /(?:^|[a-z])(?:6|7|9|11|13)$/;
const ALTERED = /^(?:5|9|11|13)\b/;

/**
 * pdf.js text items with such signs as ♭ and ♯, or as b and # when `typed`.
 * The same array comes back when there are none.
 */
export function withChordSigns(items = [], { typed = false } = {}) {
  const sign = (it) => SIGNS.get(it?.str?.trim?.());
  if (!items.some(sign)) return items;
  const runs = items.filter(it => it?.str && it.transform);
  const notes = runs.filter(it => NOTE_LAST.test(it.str));
  const figures = runs.filter(it => FIGURE_LAST.test(it.str));
  const altered = runs.filter(it => ALTERED.test(it.str));
  return items.map((it) => {
    const s = sign(it);
    if (!s || !it.transform) return it;
    const size = Math.abs(it.transform[3]) || 1;
    const x = it.transform[4], y = it.transform[5];
    const level = (n) => Math.abs(n.transform[5] - y) < 0.4 * size;
    const endsHere = (n) => level(n) && Math.abs(n.transform[4] + (n.width || 0) - x) < 0.3 * size;
    const startsAfter = (n) => level(n) && Math.abs(n.transform[4] - x - (it.width || 0)) < 0.3 * size;
    const read = notes.some(endsHere) || (figures.some(endsHere) && altered.some(startsAfter));
    return read ? { ...it, str: typed ? TYPED[s] : s } : it;
  });
}
