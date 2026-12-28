import { isBracketWord } from './chordWord.js';
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const LETTERS = 'CDEFGAB', LETTER_AT = [0, 2, 4, 5, 7, 9, 11];

// Any note as a pitch, 0 to 11: C♭ is B, and "B♭" is "Bb". -1 for no note.
function noteIndex(note) {
  const m = /^([A-G])([#♯b♭]?)$/u.exec(note || '');
  if (!m) return -1;
  return (LETTER_AT[LETTERS.indexOf(m[1])] + (m[2] ? (/[#♯]/u.test(m[2]) ? 1 : -1) : 0) + 12) % 12;
}

// The note at pitch `pc`, written with the letter `steps` above `from`'s: a third
// above A is some kind of C, so C# and never Db. The seven naturals keep their
// own names whatever the theory (E# is written F).
function byLetter(pc, from, steps) {
  if (SHARPS[pc].length === 1) return SHARPS[pc];
  const at = LETTER_AT[(LETTERS.indexOf(from[0]) + steps) % 7];
  if ((at + 1) % 12 === pc) return SHARPS[pc];
  if ((at + 11) % 12 === pc) return FLATS[pc];
  return from[1] === 'b' ? FLATS[pc] : SHARPS[pc];
}

// Letters up for each semitone up. In a key: ♭2, ♭3, ♯4, ♭6, ♭7, so F's place in
// G is taken by B♭ in C, not A♯. Over a chord's root it is the same, but the
// fifth below a minor chord's is flat (Dm/A♭).
const STEPS = [0, 1, 1, 2, 2, 3, 3, 4, 5, 5, 6, 6];

// A chord's root, in a key. Diminished and minor chords just above the first and
// fifth of a major key lead upwards: C, C#dim, Dm.
function rootInKey(pc, key, suffix) {
  const minorKey = /m$/.test(key), tonic = key.replace(/m$/, '').replace('♯', '#').replace('♭', 'b');
  const up = (pc - noteIndex(tonic) + 12) % 12;
  const small = /^(?:m(?!aj)|dim|°|ø|o(?!m))/.test(suffix);
  const steps = !minorKey && small && (up === 1 || up === 8) ? STEPS[up] - 1 : STEPS[up];
  return byLetter(pc, tonic, steps);
}
function bassUnder(pc, root, suffix) {
  const up = (pc - noteIndex(root) + 12) % 12;
  return byLetter(pc, root, up === 6 && /^(?:m(?!aj)|dim|°|ø)/.test(suffix) ? 4 : STEPS[up]);
}

/**
 * Transpose a full chord symbol by `semitones`.
 * Handles: G, Gm, G7, Gmaj7, G/B, Gsus4, etc.
 *
 * `spelling` is what flatsForKey gives: true for flats, false for sharps, or the
 * key the chord is in, and then it takes the name a musician would write there.
 */
export function transposeChord(chord, semitones, spelling = false) {
  if (!chord || semitones === 0) return chord;
  // [Chorus] is a label, not a C chord to move: see chordWord.js.
  if (isBracketWord(chord)) return chord;

  // Match root note (1-2 chars) + optional modifier + optional bass note
  const match = chord.match(/^([A-G][#♯b♭]?)(.*)$/u);
  if (!match) return chord;
  const [, root, suffix] = match;
  const key = typeof spelling === 'string' && noteIndex(spelling.replace(/m$/, '')) !== -1 ? spelling : null;
  const scale = spelling === true ? FLATS : SHARPS;
  const moved = (note) => ((noteIndex(note) + semitones) % 12 + 12) % 12;
  const newRoot = key ? rootInKey(moved(root), key, suffix) : scale[moved(root)];

  // Handle slash chords: G/B → transpose the bass too. A bass printed in lower
  // case ("F/c") moves and stays in lower case: "G/d".
  const slashMatch = suffix.match(/^(.*)\/([A-Ga-g][#♯b♭]?)(.*)$/u);
  if (slashMatch) {
    const bass = slashMatch[2];
    const small = bass[0] !== bass[0].toUpperCase();
    const at = moved(bass[0].toUpperCase() + bass.slice(1));
    let newBass = key ? bassUnder(at, newRoot, suffix) : scale[at];
    if (small) newBass = newBass[0].toLowerCase() + newBass.slice(1);
    return newRoot + slashMatch[1] + '/' + newBass + slashMatch[3];
  }

  return newRoot + suffix;
}

// The same chord however its notes are named: A# and Bb, A/C# and A/Db.
export function chordId(name) {
  const m = String(name || '').match(/^([A-G][#♯b♭]?)(.*?)(?:\/([A-G][#♯b♭]?))?$/u);
  return m ? `${noteIndex(m[1])}|${m[2]}|${m[3] ? noteIndex(m[3]) : ''}` : String(name || '');
}

/**
 * Transpose all chords in a ChordPro text string.
 */
export function transposeText(text, semitones, spelling = false) {
  if (semitones === 0) return text;
  return text.replace(/\[([^\]]+)\]/g, (_, chord) => {
    return '[' + transposeChord(chord, semitones, spelling) + ']';
  });
}

export const NOTE_NAMES = SHARPS;

/**
 * How transposed chords are to be spelled: transposeChord's third argument.
 * @param {'auto'|'flats'|'sharps'} mode  the Accidentals setting
 * @param {string} targetKey  the key the chords are drawn in (used only in auto)
 *
 * true is flats, false is sharps, and a key is each chord by its place in that
 * key. It used to be flats or sharps for the whole song in auto as well, which
 * wrote B♭ in C as A♯, and A/C♯ in Dm as A/D♭ (2026-12-28). With no key to go
 * by, sharps. Only the five ambiguous notes are ever affected.
 */
export function flatsForKey(mode, targetKey) {
  if (mode === 'flats')  return true;
  if (mode === 'sharps') return false;
  const k = (targetKey || '').trim();
  return keyPitch(k) ? k : false;
}

// Full key list: major and minor, including common flat enharmonics.
export const KEY_NAMES = [
  'C', 'Cm',
  'C#', 'C#m', 'Db', 'Dbm',
  'D', 'Dm',
  'D#', 'D#m', 'Eb', 'Ebm',
  'E', 'Em',
  'F', 'Fm',
  'F#', 'F#m',
  'G', 'Gm',
  'G#', 'G#m', 'Ab', 'Abm',
  'A', 'Am',
  'A#', 'A#m', 'Bb', 'Bbm',
  'B', 'Bm',
];

// Semitone distance between two key names (strips minor suffix, checks sharps then flats).
export function semitonesBetween(from, to) {
  if (!from || !to || from === to) return 0;
  const fromRoot = from.replace(/m$/, '');
  const toRoot   = to.replace(/m$/, '');
  const fi = noteIndex(fromRoot), ti = noteIndex(toRoot);
  if (fi === -1 || ti === -1) return 0;
  return ((ti - fi) + 12) % 12;
}

// ---- Capo --------------------------------------------------------------
//
// A capo changes what you FINGER, not what you sound. A song in D played with a
// capo on 2 is fingered in C and still sounds in D — so the song's key stays D
// and only the chords DRAWN move down, one semitone per fret.
//
// That is the whole difference from Transpose, which changes what you sound. The
// two stack: transpose to the View Key, then come down by the capo.

export const MAX_CAPO = 12;

// The capo as a number of frets, 0 when there is none. Tolerant of the string a
// form control hands back, and of the junk a hand-edited file might carry.
export function capoFrets(metadata) {
  const n = Math.trunc(Number(metadata?.capo));
  return Number.isFinite(n) && n > 0 && n <= MAX_CAPO ? n : 0;
}

// THE number of semitones to shift a song's chords by when drawing it: the View
// Key, then the capo. Every surface that renders chords uses this one, so the
// Preview, Present, the PDF and the chord diagrams can never disagree about what
// you are being asked to play.
//
// NOT for transposeSource, which bakes a transposition into the song text: a
// capo is not a key change and must never be written into the chart.
export function displaySemitones(metadata, displayKey) {
  return semitonesBetween(metadata?.key, displayKey) - capoFrets(metadata);
}

// Each key by its usual name, so the key a capo leaves you fingering in is
// spelled the way its signature is: B♭, not A♯.
const MAJOR_KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const MINOR_KEYS = ['Cm', 'C#m', 'Dm', 'Ebm', 'Em', 'Fm', 'F#m', 'Gm', 'G#m', 'Am', 'Bbm', 'Bm'];

// THE key to spell drawn chords by (flatsForKey's second argument): the key
// you finger in. With no capo that is the View Key, as it always was; with a
// capo it is the View Key, or the song's Key, brought down by the capo. A song
// in C with a capo on 2 is fingered in B♭, so its shapes are E♭ and B♭, not
// D♯ and A♯ (Howard's Feliz Navidad, 2026-12-01).
export function spellingKey(metadata, displayKey) {
  const capo = capoFrets(metadata);
  // A chart imported with its capo is spelled as its book spells it, B♭ or A♯
  // (asSounding, printedCapo.js): for that capo, and in its own key. F stands
  // for flats here; 'sharps' is no key, so it is sharps throughout.
  const printed = String(metadata?.capoSpelling || '');
  if (capo && (printed === `${capo}b` || printed === `${capo}#`) && !semitonesBetween(metadata?.key, displayKey)) {
    return printed.endsWith('b') ? 'F' : 'sharps';
  }
  const key = (displayKey || metadata?.key || '').trim();
  if (!capo || !key) return displayKey;
  const minor = /m$/.test(key);
  const at = noteIndex(key.replace(/m$/, ''));
  if (at === -1) return displayKey;
  const fingered = ((at - capo) % 12 + 12) % 12;
  return (minor ? MINOR_KEYS : MAJOR_KEYS)[fingered];
}

// A key as a pitch (0–11) and a mode, so "Bb" and "A#" are the same key and
// "Gm" is not "G". null for anything that isn't a key.
export function keyPitch(key) {
  const k = String(key || '').trim();
  const minor = /m$/.test(k);
  const at = noteIndex(k.replace(/m$/, ''));
  return at === -1 ? null : { pc: at, minor };
}

// A key moved up by `semitones`, by its usual name (Bb up 2 is C, A up 1 is
// Bb, not A#). '' when the key isn't one Cue can read.
export function transposeKey(key, semitones) {
  const p = keyPitch(key);
  if (!p) return '';
  const at = ((p.pc + semitones) % 12 + 12) % 12;
  return (p.minor ? MINOR_KEYS : MAJOR_KEYS)[at];
}
