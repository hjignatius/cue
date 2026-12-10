import { parseChordPro } from './chordPro.js';
import { isBracketWord } from './chordWord.js';

// Chord names always start with a note letter A-G.
// Strumming markers (↑↓ etc.) start with non-letter — exclude them.
const IS_CHORD = /^[A-G]/;
// Strip trailing strum markers from a chord token (handles "G↓" bracket tokens).
const STRUM_SUFFIX = /[^a-zA-Z0-9#b\/]+$/;
// Normalize uppercase-M major shorthand: BbM7 → Bbmaj7, GM9 → Gmaj9
const MAJOR_M = /^([A-G][b#]?)M(\d+)/;

// Canonicalize the alternate spellings a chord can be written in, so lookup /
// grouping always uses one form (and finds the built-in shape). Instrument-
// agnostic — names are the same across ukulele/baritone/guitar.
//   BbM7    → Bbmaj7   (uppercase-M major)
//   Am7(b5) → Am7b5    (parenthesised alterations)
//   Am7-5   → Am7b5    (dash = flat, jazz shorthand; only between digits so
//                       "A-7"/"F-150"/"B-52" are untouched)
//   C7+5    → C7#5     (plus = sharp)
//   A7aug   → A7#5     (aug after a degree = raised 5th)
//   A+      → Aaug     (plus symbol on a bare triad = augmented)
//   A°/A°7  → Adim/Adim7 (degree symbol = diminished)
export function normalizeChordName(name) {
  if (!name) return name;
  return name
    // BEAT SLASHES. Musicians write "F////" to say how many beats a chord gets,
    // inline, over lyrics, or on a line of its own. STRUM_SUFFIX strips trailing
    // decoration but deliberately keeps "/", because a slash chord needs it —
    // strip it there and F/A loses its bass.
    //
    // A TRAILING run of slashes is safe to drop, because no real chord ends in
    // one: a slash chord always names a bass note after it. So F//// and F/
    // become F, C/G/ becomes C/G, and F/A is untouched.
    //
    // Without this, "F////" stayed a chord NAME: the panel labelled a tile with
    // it, the slash-chord fallback reported dropping a "///" bass, and Add
    // missing chord shapes sent it to the model as an undefined chord.
    .replace(/\/+$/, '')
    // A bass printed small, "F/c", is the note C: the shapes are looked up by it.
    .replace(/\/([a-g])([b#]?)$/, (_, n, acc) => `/${n.toUpperCase()}${acc}`)
    .replace(MAJOR_M, '$1maj$2')
    .replace(/\(([^)]*)\)/g, '$1')    // strip parens around alterations
    .replace(/(\d)-(\d)/g, '$1b$2')   // 7-5 → 7b5  (dash only between digits)
    .replace(/(\d)\+(\d)/g, '$1#$2')  // 7+5 → 7#5
    .replace(/°/g, 'dim')             // A° → Adim, A°7 → Adim7
    .replace(/(\d)aug/g, '$1#5')      // 7aug → 7#5 (aug raising the 5th)
    .replace(/(\d)\+(?!\d)/g, '$1#5') // 7+ → 7#5 (trailing plus)
    .replace(/^([A-G][b#]?)\+/, '$1aug'); // A+ → Aaug (bare augmented triad)
}

// Back-compat alias — this used to only fold uppercase-M.
export const normalizeMajorSuffix = normalizeChordName;

// Returns unique chord names in order of first appearance in the song.
// Strum decorations are stripped and major-M shorthand is normalized so
// chord panel lookup always uses the canonical form.
export function detectChords(text) {
  const lines = parseChordPro(text || '');
  const seen  = new Set();
  const out   = [];
  for (const line of lines) {
    if (line.type !== 'chords') continue;
    for (const seg of line.segments) {
      // A parenthesised performance note — "(Trill for 5 beats)" — rides in the
      // chord row but is not a chord. It has to be judged BEFORE
      // normalizeChordName, which strips parentheses to fold alterations and
      // would otherwise turn "(Fast)" into a chord named F and send the panel
      // looking for a fingering for it. "Am7(b5)" is unaffected: it opens with a
      // note letter, not a bracket.
      if (typeof seg.chord === 'string' && seg.chord.trimStart().startsWith('(')) continue;
      // A section label in brackets, [Chorus] or [Bridge], is not a chord either:
      // see chordWord.js.
      if (isBracketWord(seg.chord)) continue;
      // Canonicalize first (folds parens/dash/plus alterations), THEN strip any
      // trailing strum glyph — so "Am7(b5)"'s ")" isn't stripped before the
      // parens are folded away.
      const norm  = normalizeChordName(seg.chord);
      const chord = norm ? norm.replace(STRUM_SUFFIX, '') : norm;
      if (chord && IS_CHORD.test(chord) && !seen.has(chord)) {
        seen.add(chord);
        out.push(chord);
      }
    }
  }
  return out;
}
