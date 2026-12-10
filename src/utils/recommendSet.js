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
import { convertToBrackets } from './chordStyle.js';
import { parseChord } from './chordFormula.js';
import { shapesForName } from './chordLookup.js';
import { loadCustomChords, loadHiddenChords } from './chordStorage.js';
import { isNoneInstrument } from '../data/chordLibraries.js';
import { transposeChord, transposeKey, keyPitch, displaySemitones } from './transpose.js';

// How hard a set may be, as two limits the player slides (Howard, 2026-12-10:
// Easy/Medium/Harder chips were too coarse, and a chord that is hard in one key
// is easy in another). The top of each slider is "Any": no limit at all.
export const CHORD_LIMIT = { min: 3, max: 12 };   // most different chords in a song
export const HARD_LIMIT  = { min: 0, max: 4 };    // most of them that are hard

// Where the sliders start for a player at each AI level. Only the starting
// point: the player moves them freely.
export function defaultLimits(level) {
  if (level === 'beginner') return { maxChords: 5, maxHard: 0 };
  if (level === 'intermediate') return { maxChords: 8, maxHard: 2 };
  return { maxChords: CHORD_LIMIT.max, maxHard: HARD_LIMIT.max };
}

export function noLimits({ maxChords, maxHard }) {
  return maxChords >= CHORD_LIMIT.max && maxHard >= HARD_LIMIT.max;
}

function fits(chords, hard, { maxChords, maxHard }) {
  return (maxChords >= CHORD_LIMIT.max || chords <= maxChords)
      && (maxHard >= HARD_LIMIT.max || hard <= maxHard);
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

// { chords, hard, chordsAt, hardAt } — or null when the song has no chords
// Cue can read: a PDF song, or words only.
//
// Counted in SHAPES, not names (Howard, 2026-12-10): C and C/G are one shape
// on a ukulele, so are A# and Bb, and a bass walk Am, Am/G, Am/F# under one Am
// is one thing to play, not three. Each shape counts once however often it is
// played.
//   chordsAt[d], hardAt[d]: different shapes, and how many of them are hard,
//     if the song is played d semitones up from how it is played now (d =
//     0…11) — "now" being the song's View Key and capo, the chords you
//     actually finger. A count can differ by key: two chords may share a shape
//     in one key and not another.
//   chords, hard: the same, as played now.
// `judge(name)` → { hard, id }: see chordJudge().
export function rateSong(song, judge) {
  if (song?.type === 'pdf') return null;
  // Charts written with the chords on the line above the words are read the
  // way the chord panel reads them: converted to brackets first. Without
  // this, most imported songs had no chords and could only come in at
  // Any/Any (Howard, 2026-12-10: the count went from 3 to over 1,000).
  const chart = convertToBrackets(song?.text || '');
  const names = detectChords(chart);
  if (!names.length) return null;
  const base = displaySemitones(song?.metadata, song?.displayKey);
  const chordsAt = [], hardAt = [];
  for (let d = 0; d < 12; d++) {
    const shapes = new Map();   // id → hard
    for (const n of names) {
      const { hard, id } = judge(transposeChord(n, base + d));
      if (!shapes.has(id)) shapes.set(id, hard);
    }
    chordsAt.push(shapes.size);
    hardAt.push([...shapes.values()].filter(Boolean).length);
  }
  return { chords: chordsAt[0], hard: hardAt[0], chordsAt, hardAt, guess: keyFromChords(names, lastChord(chart)) };
}

// The last chord played: the last bracket that holds a chord. Not the last
// NEW chord on the line, which in "act natura-[C]lly [G7] [C]" is G7.
function lastChord(chart) {
  const tokens = chart.match(/\[[^\]\n]+\]/g) || [];
  for (let i = tokens.length - 1; i >= 0; i--) {
    const found = detectChords(tokens[i]);
    if (found.length) return found[0];
  }
  return null;
}

// ── A key for a song that has none ──
//
// Howard, 2026-12-10: of 4,661 songs in Jim's Ukulele Songbook only 4 had a
// key, so the Keys chips offered C 2 and F 2 and nothing else. A song with no
// key now gets one here, used only by this window and never saved:
//   1. a key in the title, as Jim names his arrangements: "Danny Boy [F]";
//   2. else the key its chords fit best: each chord that belongs to the key
//      scores 1, and the key's own chord scores 2 more as the first chord and
//      3 more as the last, the strongest single sign of a key.

export function keyFromTitle(title) {
  const all = [...String(title || '').matchAll(/\[\s*([A-G][#b]?m?)\s*\]/g)];
  const k = all.length ? all[all.length - 1][1] : '';
  return keyPitch(k) ? k : '';
}

const quality = (suffix) => /^(dim|aug|m7b5|o|\+)/.test(suffix) ? 'x' : /^m(?!aj)/.test(suffix) ? 'm' : 'M';
// The chords of a major key, by semitones above its tonic: I ii iii IV V vi.
const IN_MAJOR = { 0: 'M', 2: 'm', 4: 'm', 5: 'M', 7: 'M', 9: 'm' };

export function keyFromChords(names, last = null) {
  const parsed = names.map(n => parseChord(n)).filter(Boolean).map(c => ({ root: c.root, q: quality(c.suffix) }));
  if (!parsed.length) return '';
  const first = parsed[0];
  const end = last ? parseChord(last) : null;
  const lastC = end ? { root: end.root, q: quality(end.suffix) } : null;
  let best = null;
  for (let tonic = 0; tonic < 12; tonic++) {
    for (const minor of [false, true]) {
      const major = minor ? (tonic + 3) % 12 : tonic;   // a minor key shares its relative major's chords
      const tq = minor ? 'm' : 'M';
      let score = 0;
      for (const c of parsed) {
        const deg = (c.root - major + 12) % 12;
        if (IN_MAJOR[deg] === c.q) score += 1;
        // A minor key's V is usually major: E or E7 in A minor.
        else if (minor && (c.root - tonic + 12) % 12 === 7 && c.q === 'M') score += 1;
      }
      if (first.root === tonic && first.q === tq) score += 2;
      if (lastC && lastC.root === tonic && lastC.q === tq) score += 3;
      if (!best || score > best.score) best = { score, tonic, minor };
    }
  }
  return best.minor ? transposeKey('Am', best.tonic - 9) : transposeKey('C', best.tonic);
}

// The key the window goes by: the song's own, else the title's, else the
// chords'. `guessed` says it isn't the song's own.
export function keyForSong(song, ownKey, rating) {
  if (ownKey) return { key: ownKey, guessed: false };
  const k = keyFromTitle(song?.metadata?.title) || rating?.guess || '';
  return { key: k, guessed: !!k };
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

// One chord on one instrument, remembered per chord name: whether it is hard,
// and an id that is the same for every name played with the same shape — the
// frets of the shape Cue draws. With no shape (instrument "none", or one Cue
// can't draw) the id is the chord itself less any bass note, by pitch, so A#
// and Bb, and C and C/G, are still one.
export function chordJudge(instrument) {
  const look = shapeLookup(instrument);
  const cache = new Map();
  return (name) => {
    if (!cache.has(name)) {
      const shape = look?.(name)?.[0];
      const parsed = parseChord(name);
      const id = shape ? `f:${shape.frets.join(',')}`
        : parsed ? `c:${parsed.root}:${parsed.suffix}`
        : `n:${name}`;
      cache.set(name, { hard: chordIsHard(name, look), id });
    }
    return cache.get(name);
  };
}

// The songs that pass the checks Cue makes itself.
//   keys:      [] = any key. Matched as keys, so Bb finds A# and Gm is not G.
//   maxChords, maxHard: the sliders; both at the top = any difficulty, songs
//              Cue can't rate included.
//   transpose: a song may be moved to another key to fit. It is moved only
//              when it doesn't fit as it is; then to the key with the fewest
//              hard chords, the nearest of those, and with keys ticked only
//              into one of them. A song Cue can't rate is never moved.
// Returns { songs, unrated, moves }: moves is Map(id → { shift, key }), shift
// 1…11 semitones up, key the new key's name ('' when the song has no key).
export function filterCandidates(songs, { keys = [], maxChords = CHORD_LIMIT.max, maxHard = HARD_LIMIT.max, transpose = false, keyOf, ratingOf }) {
  const limits = { maxChords, maxHard };
  const any = noLimits(limits);
  const wanted = keys.map(keyPitch).filter(Boolean);
  const inKeys = (k) => {
    if (!wanted.length) return true;
    const p = keyPitch(k);
    return !!p && wanted.some(w => w.pc === p.pc && w.minor === p.minor);
  };
  let unrated = 0;
  const moves = new Map();
  const out = songs.filter(s => {
    const key = keyOf(s);
    const r = ratingOf(s);
    if (!r) {
      if (!inKeys(key)) return false;
      if (!any) { unrated++; return false; }
      return true;
    }
    if (inKeys(key) && fits(r.chords, r.hard, limits)) return true;
    if (!transpose) return false;
    let best = null;
    for (let d = 1; d < 12; d++) {
      const to = transposeKey(key, d);
      if (wanted.length && !inKeys(to)) continue;
      if (!fits(r.chordsAt[d], r.hardAt[d], limits)) continue;
      const far = Math.min(d, 12 - d);
      if (!best || r.hardAt[d] < best.hard || (r.hardAt[d] === best.hard && far < best.far)) {
        best = { shift: d, key: to, hard: r.hardAt[d], far };
      }
    }
    if (!best) return false;
    moves.set(s.id, { shift: best.shift, key: best.key });
    return true;
  });
  return { songs: out, unrated, moves };
}

// How a move reads in a list: "Bb → G · down 3", or "up 2" for a song with no
// key. Up to 6 semitones up reads as up, past that as down: the smaller jump
// for a singer.
export function moveLabel(fromKey, move) {
  const dir = move.shift <= 6 ? `up ${move.shift}` : `down ${12 - move.shift}`;
  return move.key && fromKey ? `${fromKey} → ${move.key} · ${dir}` : dir;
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

// ── Striking songs off ──
// The model is asked for the set plus a few runners-up, so a song struck off
// the answer can be replaced on the spot without asking again (Howard,
// 2026-12-10: "the list of 12 was okay but if I could eliminate a few others
// would show up"). About half the set, at least 3, at most 10.
export function spareCount(count) {
  return Math.min(10, Math.max(3, Math.ceil(count / 2)));
}

// Take one song out of the set. The next spare goes into the same place, so
// the set's order (an opener first, a closer last) is kept.
// Result: { picks, spares, added } — added is the spare that came in, or null.
export function strikeOff(picks, spares, id) {
  const at = picks.findIndex(s => s.id === id);
  if (at === -1) return { picks, spares: spares.filter(s => s.id !== id), added: null };
  const [added = null, ...rest] = spares;
  const next = [...picks];
  if (added) next.splice(at, 1, added); else next.splice(at, 1);
  return { picks: next, spares: rest, added };
}

// Find more: the model returns the whole set in a new order, the songs kept
// included. Never more than `want` new ones, and a kept song is never lost: if
// the model drops one, the kept songs go first in their old order and the new
// ones follow.
export function keepOrder(order, keep, want) {
  const kept = new Set(keep.map(s => s.id));
  const seen = new Set();
  const fresh = [];
  const out = [];
  for (const s of order) {
    if (!s || seen.has(s.id)) continue;
    seen.add(s.id);
    if (kept.has(s.id)) { out.push(s); continue; }
    if (fresh.length >= want) continue;
    fresh.push(s); out.push(s);
  }
  if (keep.some(s => !seen.has(s.id))) return [...keep, ...fresh];
  return out;
}
