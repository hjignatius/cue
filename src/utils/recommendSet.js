// Recommend a set — the half that is NOT AI.
//
// Howard's idea (2026-12-10): ask for a number of songs, keys, difficulty and
// genres, and have the Library tick a set's worth of songs ready for Add to….
// Three of those four are facts Cue can check itself, exactly and for nothing,
// so they are checked here and only what survives goes to the model, whose job
// is the part that needs judgement: genre, and a set that hangs together.
//
// Difficulty is read from the chart's own chords on the player's instrument —
// songs carry no difficulty field, and a model guessing one from a title would
// be guessing about somebody else's arrangement, not this chart.

import { detectChords } from './chordDetect.js';
import { parseChord } from './chordFormula.js';
import { shapesForName } from './chordLookup.js';
import { loadCustomChords, loadHiddenChords } from './chordStorage.js';
import { isNoneInstrument } from '../data/chordLibraries.js';

export const DIFFICULTIES = [
  { id: 'easy',   label: 'Easy' },
  { id: 'medium', label: 'Medium' },
  { id: 'harder', label: 'Harder' },
];

// What a player at each level would ask for first. Only the starting ticks: the
// player changes them freely.
export function defaultDifficulties(level) {
  if (level === 'beginner') return ['easy'];
  if (level === 'intermediate') return ['easy', 'medium'];
  return ['easy', 'medium', 'harder'];
}

// The chord families any strummer meets in their first year. Anything else — a
// dim, an aug, a 9 or 13, a 7#9 — counts as a hard chord whatever its shape.
const COMMON = new Set(['', 'm', '7', 'm7', 'maj7', '6', 'm6', 'sus2', 'sus4', '7sus4', '5', 'add9']);

// A shape that asks for a barre or a reach. frets: 0 open, -1 muted.
//   * the 5th fret or past it is up the neck;
//   * a shape with an open string is an open chord, and fine (ukulele Em 0432);
//   * with none, the lowest fret held by two or more strings is a barre
//     (ukulele Bb 3211, B 4322, guitar F 133211, Bm x24432), so is three
//     strings held at one fret (ukulele Eb 3331), and a closed shape reaching
//     the 4th fret is a stretch (ukulele E 4442).
export function shapeIsHard(frets) {
  const played = (frets || []).filter(f => f != null && f >= 0);
  if (!played.length) return true;
  const max = Math.max(...played);
  if (max >= 5) return true;
  if (played.includes(0)) return false;
  const low = Math.min(...played);
  const most = Math.max(...played.map(f => played.filter(g => g === f).length));
  return played.filter(f => f === low).length >= 2 || most >= 3 || max >= 4;
}

// Is this chord hard to play on the instrument? `shapesOf(name)` returns the
// instrument's shapes, first = the one Cue draws. With no chord library at all
// (instrument "none") only the chord's family is judged.
export function chordIsHard(name, shapesOf) {
  const parsed = parseChord(name);
  if (!parsed || !COMMON.has(parsed.suffix)) return true;
  if (!shapesOf) return false;
  const shapes = shapesOf(name);
  if (!shapes?.length) return true;   // Cue can't even draw it
  return shapeIsHard(shapes[0].frets);
}

// { level: 'easy'|'medium'|'harder', chords, hard } — or null when the song has
// no chords Cue can read: a PDF song, or words only.
export function rateSong(song, shapesOf) {
  if (song?.type === 'pdf') return null;
  const chords = detectChords(song?.text || '');
  if (!chords.length) return null;
  const hard = chords.filter(c => chordIsHard(c, shapesOf)).length;
  const n = chords.length;
  const level = hard === 0 && n <= 5 ? 'easy'
    : hard <= 2 && n <= 8 ? 'medium'
    : 'harder';
  return { level, chords: n, hard };
}

// One shape lookup per chord NAME for a whole pass, not per song: a book of
// 4,600 songs shares a few hundred chord names, and shapesForName reads the
// custom and hidden lists from storage when it isn't handed them.
export function shapeLookup(instrument) {
  if (isNoneInstrument(instrument)) return null;
  const custom = loadCustomChords(instrument);
  const hidden = new Set(loadHiddenChords(instrument));
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) cache.set(name, shapesForName(name, instrument, custom, hidden));
    return cache.get(name);
  };
}

// The songs that pass the checks Cue makes itself.
//   keys:   [] = any key
//   levels: every level ticked = any difficulty, songs Cue can't rate included;
//           otherwise only rated songs at a ticked level.
export function filterCandidates(songs, { keys = [], levels = [], keyOf, ratingOf }) {
  const anyLevel = DIFFICULTIES.every(d => levels.includes(d.id));
  const keySet = new Set(keys);
  let unrated = 0;
  const out = songs.filter(s => {
    if (keySet.size && !keySet.has(keyOf(s))) return false;
    if (anyLevel) return true;
    const r = ratingOf(s);
    if (!r) { unrated++; return false; }
    return levels.includes(r.level);
  });
  return { songs: out, unrated };
}

// How many to send the model at most. A big book is thousands of songs and
// every one costs tokens; past this a random sample is fairer than the first N
// alphabetically, which would only ever offer songs starting with A.
export const MAX_CANDIDATES = 1200;

//
// `prefer` picks songs that must not be lost to the draw: with a theme of
// "Beatles", a random 1,200 of 4,600 would drop most of the Beatles songs before
// the model ever saw them. Preferred songs go in first, the rest fill up.
export function sampleCandidates(songs, max = MAX_CANDIDATES, random = Math.random, prefer = null) {
  if (songs.length <= max) return songs;
  const shuffle = (list) => {
    const pool = [...list];
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
    return pool;
  };
  if (!prefer) return shuffle(songs).slice(0, max);
  const first = songs.filter(prefer);
  const rest = songs.filter(s => !prefer(s));
  return [...shuffle(first), ...shuffle(rest)].slice(0, max);
}

// The words of a theme worth looking for in a title or an artist. "love songs"
// is "love"; "the Beatles" is "beatles". Words that only say what kind of list
// it is are dropped, or "songs" would match every "Songs of…" in a book.
const THEME_NOISE = new Set(['songs', 'song', 'the', 'and', 'about', 'for', 'with', 'from', 'music', 'tunes', 'tune', 'by', 'of', 'some', 'any', 'set']);
export function themeWords(theme) {
  return [...new Set(String(theme || '').toLowerCase().split(/[^\p{L}\p{N}']+/u)
    .map(w => w.replace(/^'+|'+$/g, ''))
    .filter(w => w.length >= 3 && !THEME_NOISE.has(w)))];
}

// Does a song's title or artist name one of the theme's words? Used only to
// decide what a big book's sample keeps, never to choose: "love" in a title is
// a hint, and the model still judges whether it is a love song.
export function mentionsTheme(words) {
  if (!words.length) return null;
  return (song) => {
    const hay = `${song?.metadata?.title || ''} ${song?.metadata?.artist || ''}`.toLowerCase();
    return words.some(w => hay.includes(w));
  };
}
