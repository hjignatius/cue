// Inline chords pushed off their words for easier reading, put back.
//
// People loosen a bracket chart so the chords stand clear of the words when
// playing (Howard, 2026-12-10): a space after the chord, "back[C] home" or
// "back  [C] home" for "back [C]home", and a hyphen where a chord falls inside
// a word, "Cali-[C]fornia" or "Cali-[C]-fornia" for "Cali[C]fornia". Read as
// written, the chord then lands on the space or the hyphen, not the syllable,
// and over lyrics it sits in the wrong place. Clean up formatting runs this
// before the chart goes to the model, so it is exact, not a model's judgement.
//
// But some words are hyphenated: "well-[C]known" must not become "wellknown"
// (Howard, 2026-12-11). Every hyphen at a chord is first put in one form,
// "word-[C]word", then the hyphen goes only where realHyphens.js is sure it is
// a split. Where it is sure the hyphen is real it stays, and restoreHyphens
// puts it back if the model takes it out. Where it can't be sure, it stays for
// the model to judge.
//
// Only real chords move: "[Chorus]", "[N.C.]" and other bracketed words are
// left alone, as are a chord followed by another chord ("[C] [G]"), a repeat
// mark ("[C] x2"), and ChordPro directives and # labels. A chord before strum
// or beat slashes is tightened onto them: "[A] \\\\" is "[A]\\\\".
import { parseChord } from './chordFormula.js';
import { normalizeChordName } from './chordDetect.js';
import { realHyphen, songWords } from './realHyphens.js';

const STRUM = /[^a-zA-Z0-9#b/]+$/;
const isChord = (inner) => {
  const name = normalizeChordName(inner.trim());
  return !!name && !!parseChord(name.replace(STRUM, ''));
};

const CH = String.raw`\[([^\]\n]+)\]`;
// "Cali -[C]- fornia": hyphens both sides is a split word, spaces or not.
const SPLIT_BOTH = new RegExp(String.raw`(\p{L})[ \t]*-+[ \t]*${CH}[ \t]*-+[ \t]*(?=\p{L})`, 'gu');
// "Cali-[C]fornia", "Cali-[C] fornia": one hyphen hard against the syllable
// before. One only: "home--[C]free" is a dash between words.
const SPLIT_BEFORE = new RegExp(String.raw`(\p{L})-(?!-)[ \t]*${CH}[ \t]*(?=\p{L})`, 'gu');
// "Cali[C]-fornia", "Cali[C] -fornia": one hyphen hard against the syllable after.
const SPLIT_AFTER = new RegExp(String.raw`(\p{L})${CH}[ \t]*-(?=\p{L})`, 'gu');
// "back[C] home": a chord with space between it and the word it is on. Not
// before a repeat mark, "x2".
const SPACED = new RegExp(String.raw`([ \t]*)${CH}[ \t]+(?=[\p{L}\p{N}'"‘“])(?![xX]\d)`, 'gu');

// "[A] \\\\ [G] \\": a chord pushed off the strum or beat slashes that follow
// it, "\" or "/" (Howard, 2026-12-13). Tight, it sits over the first slash.
const SLASHED = new RegExp(String.raw`${CH}[ \t]+(?=[\\/])`, 'g');

// A hyphen hard before a chord inside a word, as every split ends up.
const JOINT = new RegExp(String.raw`(\p{L})-${CH}(?=\p{L})`, 'gu');
const LETTER = /[\p{L}\p{M}'’]/u;

// The letters next to `at`, going `step` (−1 back, +1 on).
function lettersFrom(str, at, step) {
  let i = at;
  while (i >= 0 && i < str.length && LETTER.test(str[i])) i += step;
  return step < 0 ? str.slice(i + 1, at + 1) : str.slice(at, i);
}

// The whole word around a chord: letters, hyphens and chords, no spaces.
function wordAround(str, from, to) {
  let a = from, b = to;
  for (;;) {
    const c = str[a - 1];
    if (c && (LETTER.test(c) || c === '-')) a--;
    else if (c === ']') { const o = str.lastIndexOf('[', a - 1); if (o < 0) break; a = o; }
    else break;
  }
  for (;;) {
    const c = str[b];
    if (c && (LETTER.test(c) || c === '-')) b++;
    else if (c === '[') { const e = str.indexOf(']', b); if (e < 0) break; b = e + 1; }
    else break;
  }
  const raw = str.slice(a, b);
  const strip = (s) => s.replace(/\[[^\]\n]*\]/g, '').replace(/^[-'’]+|[-'’]+$/g, '');
  return { hyphened: strip(raw), joined: strip(raw.replace(/-(?=\[)/g, '')) };
}

// `ctx.words`: the song's own spellings (songWords). `ctx.keep`: where Cue is
// sure a hyphen is real, collected as "well-[C]known" for restoreHyphens.
export function tightenLine(line, ctx = {}) {
  if (!line.includes('[') || /^[ \t]*[{#]/.test(line)) return line;
  const joint = (all, a, c) => (isChord(c) ? `${a}-[${c}]` : all);
  let out = line
    .replace(SPLIT_BOTH, joint)
    .replace(SPLIT_BEFORE, joint)
    .replace(SPLIT_AFTER, joint);
  out = out.replace(JOINT, (all, a, c, at, str) => {
    if (!isChord(c)) return all;
    const end = at + all.length;
    const left = lettersFrom(str, at, -1);
    const right = lettersFrom(str, end, 1);
    const real = realHyphen({ left, right, ...wordAround(str, at + 1, end) }, ctx.words);
    if (real === false) return `${a}[${c}]`;
    if (real === true && ctx.keep) ctx.keep.push(`${left}-[${c}]${right}`);
    return all;
  });
  out = out.replace(SPACED, (all, lead, c, at, str) => {
    if (!isChord(c)) return all;
    const before = str[at - 1];
    // Line start (kept indented) or straight after another chord: the space
    // before is not between a word and this chord, so it stays as it is.
    // Otherwise one space parts the word before from the chord.
    if (at === 0 || before === ']') return `${lead}[${c}]`;
    // An opening quote or bracket belongs to the word after it: '"[F] What'
    // is '"[F]What', no space after the quote. A quote after a letter closes
    // a word ('lovin\'[C] home'), so that one still gets its space.
    const prev = str[at - 2];
    if (!lead && ('“‘([{'.includes(before) || (`"'`.includes(before) && (at === 1 || /\s/.test(prev))))) return `[${c}]`;
    return ` [${c}]`;
  });
  return slashesTight(out);
}

const slashesTight = (line) => line.replace(SLASHED, (all, c) => (isChord(c) ? `[${c}]` : all));

// After the model as well: it tends to space a chord off its slashes again.
export function tightenSlashes(text) {
  const src = String(text ?? '');
  const out = src.split('\n').map((l) => (!l.includes('[') || /^[ \t]*[{#]/.test(l) ? l : slashesTight(l))).join('\n');
  return out === src ? src : out;
}

export function tightenInlineChords(text, keep) {
  const src = String(text ?? '');
  const lines = src.split('\n');
  // The song's spellings come from the chart as written: songWords breaks it
  // at every hyphen beside a chord, whichever side the chord is on.
  const ctx = { keep, words: songWords(src) };
  const out = lines.map((l) => tightenLine(l, ctx)).join('\n');
  return out === src ? src : out;
}

// After the model: a hyphen Cue was sure of ("well-[C]known") comes back if
// the model joined the word ("well[C]known").
export function restoreHyphens(text, keep = []) {
  let out = String(text ?? '');
  for (const k of new Set(keep)) {
    const joined = k.replace('-[', '[');
    const esc = joined.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    out = out.replace(new RegExp(String.raw`(?<![\p{L}\p{M}'’-])${esc}(?![\p{L}\p{M}'’])`, 'gu'), k);
  }
  return out;
}
