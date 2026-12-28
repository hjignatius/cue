// THE CAPO A BOOK PRINTS. "Capo 2" over a chart in G means put the capo on and
// play these G shapes; it sounds in A. Cue's own Capo field works from the
// other end: a song is written as it SOUNDS, and the capo brings the drawn
// chords down to the shapes (transpose.js). So a chart imported as printed with
// its capo filled in was drawn two frets too low, in F: shapes the book never
// meant, sounding in G (Howard, 2026-12-19).
//
// So an imported chart is moved UP by its capo as it is saved, chords and key
// both. Cue then draws exactly the shapes on the page, says the capo beside
// them, and knows what the song sounds like. Taking the capo off shows the
// chords it sounds in.
//
// For imports only. The editor's Read the chart finds a capo in a song that is
// already yours, and leaves the song's text alone (readChart.js).
import { MAX_CAPO, capoFrets, flatsForKey, spellingKey, transposeKey, transposeText } from './transpose.js';

// "capo 3", "Capo: 2nd fret", "capo on 5". "Capo on 2fret", with no space, is
// how Jim's and the MCCR Folk Jam books print half of theirs.
const LINK = String.raw`\W*(?:(?:on|in|at|the|fret)\b\W*){0,3}`;
const FRET = new RegExp(String.raw`\bcapo\b${LINK}(\d{1,2})(?:st|nd|rd|th)?(?=fret|\b)(?:\s*fret\b)?`, 'i');
// Guitar books count frets in Roman numerals: "CAPO II to play with …" (JBTS
// and MCCR Folk Jam). Capitals only, and not the "I" of "capo I use".
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI', 'XII'];
const ROMAN_FRET = new RegExp(String.raw`\b(?:[Cc]apo|CAPO)\b${LINK}([IVX]{1,4})\b(?!['’]|\s+(?:use|used|put|think|like|prefer|find|found|have|am|was|would|can|play)\b)`);
// A capo you may use or not, or one of two, is a note and not the song's capo:
// "Optional Capo on III or IV", "Open or Capo I", "could use Capo on 4fret".
// Nor is one for another key than the page's: "transpose to D and add capo 3".
const MAYBE = /\b(?:transpose|change key)\b.*\bcapo\b|\b(?:optional(?:ly)?|could|alternate|open or)\b.*\bcapo\b|\bcapo\b.*\boptional(?:ly)?\b|\bcapo\b[^.;,]{0,12}?\b(?:\d{1,2}|[IVX]{1,4})(?:st|nd|rd|th)?\s+or\s+(?:\d|[IVX]{1,4}\b)/i;

// The capo a printed line gives, as a fret, or ''.
export function printedCapo(line) {
  const text = String(line ?? '');
  if (MAYBE.test(text)) return '';
  const n = Number(FRET.exec(text)?.[1]) || ROMAN.indexOf(ROMAN_FRET.exec(text)?.[1]) + 1;
  return n > 0 && n <= MAX_CAPO ? String(n) : '';
}

// The line with that capo taken out of it: "Fifth Dimension: Capo on 3rd fret"
// is "Fifth Dimension:".
export function withoutCapo(line) {
  return String(line ?? '').replace(FRET, '').replace(ROMAN_FRET, '').replace(/[\s–—-]+\)/g, ')').replace(/\(\s*\)/g, '').trim();
}

// An artist's name without the capo beside it: "Paul Simon - Capo on 2nd fret",
// "Sam Cooke: (but in A – capo on 2)". One in the middle of a sentence stays:
// "Recorded in Bb with CAPO III by Dolly Parton".
export function nameWithoutCapo(line) {
  const text = String(line ?? '');
  const noted = text.replace(/\s*\([^()]*\)/g, (b) => (printedCapo(b) ? '' : b));
  const at = noted.search(/\bcapo\b/i);
  const bare = at < 0 || !printedCapo(noted) ? noted
    : !/\w/.test(noted.slice(0, at)) || /[-–—:,;([]\s*$/.test(noted.slice(0, at)) || !/\p{L}{2}/u.test(withoutCapo(noted.slice(at))) ? withoutCapo(noted) : noted;
  return bare === text ? text : bare.replace(/[\s:;,–—-]+[\s?!)]*$/, '').replace(/\s+/g, ' ').trim();
}

// An imported song, { metadata, text } as the page prints it, written as it
// sounds. Without a capo it is the same song.
//
// The shapes come back the same whatever the spelling, but B♭ as A♯ is not the
// chord on the page. So when Cue's own guess would spell them another way, the
// song remembers how the book did, as "2b" or "2#": the capo it goes with, and
// flats or sharps (spellingKey, transpose.js). Change the capo and it no longer
// counts.
export function asSounding({ metadata, text }) {
  const frets = capoFrets(metadata);
  if (!frets) return { metadata, text };
  const key = transposeKey(metadata.key, frets);
  const up = transposeText(text, frets, flatsForKey('auto', key));
  const sounding = key ? { ...metadata, key } : { ...metadata };
  const printed = text.match(CHORDS) || [];
  const wrong = (spelling) => {
    const drawn = transposeText(up, -frets, spelling).match(CHORDS) || [];
    return printed.filter((c, i) => c !== drawn[i]).length;
  };
  const guess = flatsForKey('auto', spellingKey(sounding, ''));
  const best = [[guess, ''], ['F', 'b'], [false, '#']].reduce((a, b) => (wrong(b[0]) < wrong(a[0]) ? b : a));
  if (best[1]) sounding.capoSpelling = `${frets}${best[1]}`;
  return { metadata: sounding, text: up };
}
const CHORDS = /\[[^\]]+\]/g;
