import { isBracketWord } from './chordWord.js';
const SHARPS = ['C', 'C#', 'D', 'D#', 'E', 'F', 'F#', 'G', 'G#', 'A', 'A#', 'B'];
const FLATS  = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

const ENHARMONIC = {
  'Db': 'C#', 'Eb': 'D#', 'Gb': 'F#', 'Ab': 'G#', 'Bb': 'A#',
  'C#': 'Db', 'D#': 'Eb', 'F#': 'Gb', 'G#': 'Ab', 'A#': 'Bb',
};

function noteIndex(note) {
  const i = SHARPS.indexOf(note);
  if (i !== -1) return i;
  const j = FLATS.indexOf(note);
  return j;
}

function transposeNote(note, semitones, useFlats = false) {
  const scale = useFlats ? FLATS : SHARPS;
  const idx = noteIndex(note);
  if (idx === -1) return note;
  return scale[((idx + semitones) % 12 + 12) % 12];
}

/**
 * Transpose a full chord symbol by `semitones`.
 * Handles: G, Gm, G7, Gmaj7, G/B, Gsus4, etc.
 */
export function transposeChord(chord, semitones, useFlats = false) {
  if (!chord || semitones === 0) return chord;
  // [Chorus] is a label, not a C chord to move: see chordWord.js.
  if (isBracketWord(chord)) return chord;

  // Match root note (1-2 chars) + optional modifier + optional bass note
  const match = chord.match(/^([A-G][#b]?)(.*)$/);
  if (!match) return chord;

  let [, root, suffix] = match;
  const newRoot = transposeNote(root, semitones, useFlats);

  // Handle slash chords: G/B → transpose the bass too. A bass printed in lower
  // case ("F/c") moves and stays in lower case: "G/d".
  const slashMatch = suffix.match(/^(.*)\/([A-Ga-g][#b]?)(.*)$/);
  if (slashMatch) {
    const bass = slashMatch[2];
    const small = bass[0] !== bass[0].toUpperCase();
    let newBass = transposeNote(bass[0].toUpperCase() + bass.slice(1), semitones, useFlats);
    if (small) newBass = newBass[0].toLowerCase() + newBass.slice(1);
    return newRoot + slashMatch[1] + '/' + newBass + slashMatch[3];
  }

  return newRoot + suffix;
}

/**
 * Transpose all chords in a ChordPro text string.
 */
export function transposeText(text, semitones, useFlats = false) {
  if (semitones === 0) return text;
  return text.replace(/\[([^\]]+)\]/g, (_, chord) => {
    return '[' + transposeChord(chord, semitones, useFlats) + ']';
  });
}

export const NOTE_NAMES = SHARPS;

// Accidental spelling by key signature (only the five ambiguous pitch classes
// are ever affected; the seven naturals are never rewritten).
const FLAT_KEYS = new Set([
  'F', 'Bb', 'Eb', 'Ab', 'Db', 'Gb', 'Cb',
  'Dm', 'Gm', 'Cm', 'Fm', 'Bbm', 'Ebm', 'Abm',
]);
const SHARP_KEYS = new Set([
  'G', 'D', 'A', 'E', 'B', 'F#', 'C#',
  'Em', 'Bm', 'F#m', 'C#m', 'G#m', 'D#m', 'A#m',
]);

/**
 * Decide whether transposed accidentals should be spelled as flats.
 * @param {'auto'|'flats'|'sharps'} mode  the Accidentals setting
 * @param {string} targetKey  the View Key being transposed to (used only in auto)
 *
 * Auto classifies by the target key's signature; a key written with an
 * accidental honours it (F# → sharps, Gb → flats); C major / A minor and any
 * unclassified key default to sharps.
 */
export function flatsForKey(mode, targetKey) {
  if (mode === 'flats')  return true;
  if (mode === 'sharps') return false;
  const k = (targetKey || '').trim();
  if (FLAT_KEYS.has(k))  return true;
  if (SHARP_KEYS.has(k)) return false;
  if (k.includes('b'))   return true;   // enharmonic keys not in the tables (e.g. Dbm)
  if (k.includes('#'))   return false;
  return false; // C major / A minor / unknown → sharps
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
  const fi = SHARPS.indexOf(fromRoot) !== -1 ? SHARPS.indexOf(fromRoot) : FLATS.indexOf(fromRoot);
  const ti = SHARPS.indexOf(toRoot)   !== -1 ? SHARPS.indexOf(toRoot)   : FLATS.indexOf(toRoot);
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
  // for flats here, G for sharps.
  const printed = String(metadata?.capoSpelling || '');
  if (capo && (printed === `${capo}b` || printed === `${capo}#`) && !semitonesBetween(metadata?.key, displayKey)) {
    return printed.endsWith('b') ? 'F' : 'G';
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
