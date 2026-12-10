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
// Only real chords move: "[Chorus]", "[N.C.]" and other bracketed words are
// left alone, as are a chord followed by another chord ("[C] [G]"), a repeat
// mark ("[C] x2"), and ChordPro directives and # labels.
import { parseChord } from './chordFormula.js';
import { normalizeChordName } from './chordDetect.js';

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

export function tightenLine(line) {
  if (!line.includes('[') || /^[ \t]*[{#]/.test(line)) return line;
  let out = line
    .replace(SPLIT_BOTH, (all, a, c) => (isChord(c) ? `${a}[${c}]` : all))
    .replace(SPLIT_BEFORE, (all, a, c) => (isChord(c) ? `${a}[${c}]` : all))
    .replace(SPLIT_AFTER, (all, a, c) => (isChord(c) ? `${a}[${c}]` : all));
  out = out.replace(SPACED, (all, lead, c, at, str) => {
    if (!isChord(c)) return all;
    const before = str[at - 1];
    // Line start (kept indented) or straight after another chord: the space
    // before is not between a word and this chord, so it stays as it is.
    // Otherwise one space parts the word before from the chord.
    if (at === 0 || before === ']') return `${lead}[${c}]`;
    return ` [${c}]`;
  });
  return out;
}

export function tightenInlineChords(text) {
  const src = String(text ?? '');
  const out = src.split('\n').map(tightenLine).join('\n');
  return out === src ? src : out;
}
