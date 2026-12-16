// Write a song — the parts Cue does itself, around one AI call (lib/ai.js
// writeSong).
//
// Asked for by Howard, 2026-12-16, for two kinds of player and as a choice
// between them: club members making a song for an occasion, and someone
// writing their own. Three ways in:
//
//   tune   New words to a tune everyone already knows. A Cue chart has no
//          melody in it, so an invented song arrives with nobody knowing how
//          it goes; a known tune is the melody. The tunes are a fixed list of
//          public-domain ones, so the new words never lean on anybody's
//          copyrighted lyrics.
//   write  A new song from the player's ideas.
//   chords Chords for words the player wrote. Their words are theirs: Cue
//          checks every one came back, in order (sameWords).
//
// What is NOT left to the model: the key (a song that comes back in another
// key is transposed to the one asked for), the time signature (must be one Cue
// knows), and which chords are hard on the player's instrument (reported from
// Cue's own chord shapes, recommendSet.js).

import { semitonesBetween, transposeText, flatsForKey, keyPitch } from './transpose.js';
import { TIME_SIGNATURES } from './timeSig.js';

export const MODES = [
  { id: 'tune',   label: 'Known tune',  hint: 'New words to a tune everyone knows — good for a birthday, a holiday or a club occasion.' },
  { id: 'write',  label: 'New song',    hint: 'A song of your own, written from your ideas.' },
  { id: 'chords', label: 'My words',    hint: 'You have the words. Cue adds chords, a key and a strum, and keeps every word as you wrote it.' },
];

// Public domain in the US: traditional, or published before 1931. Only tunes a
// room of people can be expected to know without the music in front of them.
export const TUNES = [
  'Oh My Darling, Clementine',
  'Red River Valley',
  'Oh! Susanna',
  'She’ll Be Coming ’Round the Mountain',
  'When the Saints Go Marching In',
  'Home on the Range',
  'Camptown Races',
  'My Bonnie Lies over the Ocean',
  'I’ve Been Working on the Railroad',
  'Down in the Valley',
  'Skip to My Lou',
  'For He’s a Jolly Good Fellow',
  'Auld Lang Syne',
  'Daisy Bell (Bicycle Built for Two)',
  'In the Good Old Summertime',
  'Take Me Out to the Ball Game',
  'Let Me Call You Sweetheart',
  'Shine On, Harvest Moon',
  'Bill Bailey, Won’t You Please Come Home',
  'Five Foot Two, Eyes of Blue',
  'Yes Sir, That’s My Baby',
  'Bye Bye Blackbird',
  'Ain’t She Sweet',
  'Jingle Bells',
  'Deck the Halls',
  'We Wish You a Merry Christmas',
];

// Keys offered. "Let Cue choose" is '' — the model picks one that is easy on
// the player's instrument.
export const WRITE_KEYS = ['C', 'G', 'D', 'A', 'E', 'F', 'Bb', 'Am', 'Em', 'Dm'];

// Keys that are kind to each instrument, for "Let Cue choose" with easy chords.
const EASY_KEYS = {
  ukulele: 'C, G, F, A or D',
  'baritone ukulele': 'G, C, D or A',
  guitar: 'G, C, D, A or E',
};

export const LIMITS = { about: 600, style: 120, title: 80, lyrics: 6000 };

const clip = (s, n) => String(s || '').trim().slice(0, n);

// 'ukulele_gcea' etc. → the word the model is told.
export function instrumentWord(id) {
  if (id === 'ukulele_gcea') return 'ukulele';
  if (id === 'baritone_dgbe') return 'baritone ukulele';
  if (id === 'guitar') return 'guitar';
  return 'ukulele';
}

// Whether there is enough to go on. Returns the reason there is not, or ''.
export function missing(form) {
  if (form.mode === 'tune' && !TUNES.includes(form.tune)) return 'Choose a tune.';
  if (form.mode === 'chords' && !clip(form.lyrics, LIMITS.lyrics)) return 'Paste or type your words first.';
  if (form.mode !== 'chords' && !clip(form.about, LIMITS.about)) return 'Say what the song is about.';
  return '';
}

// How many sections the reply should have, for the progress bar. A guess for
// "write" — the model decides — and a count of the player's own blocks for
// "chords".
export function expectedSections(form) {
  if (form.mode === 'tune') return Math.max(1, Number(form.verses) || 3) + (form.chorus ? 1 : 0);
  if (form.mode === 'write') return form.length === 'short' ? 3 : 6;
  return Math.max(1, clip(form.lyrics, LIMITS.lyrics).split(/\n\s*\n/).filter(b => b.trim()).length);
}

const FORMAT = `Reply in EXACTLY this shape, plain text, no Markdown, no code fence, nothing before or after:

TITLE: <title>
KEY: <the key the chart is written in, e.g. G or Em>
TIME: <time signature, e.g. 4/4 or 3/4>
TEMPO: <beats per minute, a whole number>
STRUM: <one simple strum pattern, written with D and U, e.g. D DU UDU>
---
<the chart>

THE CHART uses inline chords in square brackets, each placed hard against the syllable where the chord changes, with no space between: "[G]Happy [C]birthday to [G]you". A chord at the start of a line goes first on the line. Section labels go on their own line as "# Verse 1", "# Verse 2", "# Chorus", "# Bridge", with one blank line before each. Every line of words that has a chord change carries its chords.`;

function chordsLine({ chords, instrument }) {
  return chords === 'any'
    ? `Use whatever chords suit the song, but keep them playable on ${instrument}.`
    : `Use ONLY easy chords on ${instrument}: open shapes with no barre, nothing above the 3rd fret, and no more than five different chords in the whole song. Major, minor and dominant 7th chords only.`;
}

function keyLine({ key, chords, instrument }) {
  if (key) return `Write it in the key of ${key}.`;
  return chords === 'any'
    ? 'Choose a key that suits the song.'
    : `Choose a key that is easy on ${instrument}: ${EASY_KEYS[instrument] || EASY_KEYS.ukulele}.`;
}

// The request, as { system, user }. Pure, so the tests can read it.
export function buildRequest(form, { instrument = 'ukulele' } = {}) {
  const key = WRITE_KEYS.includes(form.key) ? form.key : '';
  const chords = form.chords === 'any' ? 'any' : 'easy';
  const about = clip(form.about, LIMITS.about);
  const style = clip(form.style, LIMITS.style);
  const title = clip(form.title, LIMITS.title);
  const titleLine = title ? `The title is "${title}".` : 'Give it a short title of your own.';
  const common = [keyLine({ key, chords, instrument }), chordsLine({ chords, instrument }), titleLine].join('\n');

  if (form.mode === 'tune') {
    const verses = Math.min(6, Math.max(1, Number(form.verses) || 3));
    const system = `You write new words to a well-known tune, for a ${instrument} group to sing together — a birthday, a holiday, a club occasion. The tune is in the public domain.

The new words must fit the tune exactly: the same number of lines, the same syllables per line and the same stresses, so the room can sing them to the tune they already know without stumbling. Rhyme where the original rhymes. Use the tune's own chord progression, in the key asked for.

Write ENTIRELY NEW words. Do not reuse the original lyrics, except that the tune's best-known hook line may be echoed if the new words twist it. Make it specific to what you are told — names, places, the jokes — not greeting-card filler. Keep it warm and kind: it will be sung in front of the person it is about.

Write ${verses} ${verses === 1 ? 'verse' : 'verses'}${form.chorus ? ', and a chorus to the tune’s chorus (or refrain) that is sung after each verse' : ''}.${form.chorus ? ' Write the chorus out in full the first time; after each later verse put only the line "# Chorus".' : ''}

The first line of the chart, before the first section, is "(To the tune of ${form.tune})".

${common}

${FORMAT}`;
    const user = `Tune: ${form.tune}\nWhat it's about: ${about}${style ? `\nMood: ${style}` : ''}`;
    return { system, user };
  }

  if (form.mode === 'write') {
    const shape = form.length === 'short'
      ? 'two verses and a chorus'
      : 'three verses, a chorus and a bridge';
    const system = `You write an original song for a ${instrument} player to sing and play: words and chords. It must be entirely your own — never borrow lines from existing songs, and do not imitate any particular artist.

Write ${shape}. Make the words concrete and singable: real images and plain speech rather than clichés, lines of an even length that sit on a steady beat, and rhymes that sound natural rather than forced. The chorus says the heart of the song and is easy to remember.

Write the chorus out in full the first time; after each later verse put only the line "# Chorus".

${common}

${FORMAT}`;
    const user = `What it's about: ${about}${style ? `\nStyle or mood: ${style}` : ''}`;
    return { system, user };
  }

  // chords
  const system = `You put chords to words a songwriter has written, for them to play on ${instrument}. The words are theirs.

ABSOLUTE RULE: keep EVERY word exactly as given, in the same order, spelled the same, with the same line breaks. Do not add, remove, fix, or tidy a single word. If a section is written out twice, write it out twice — never replace it with a label. You only ADD chords in square brackets, and section labels.

Choose a progression that suits the words' mood and the natural stresses of the lines, with chord changes on the stressed syllables. Give each section its own label ("# Verse 1", "# Chorus" …); if the writer already labelled a section, keep their label as a "# " line.

${common}

${FORMAT}`;
  const user = `${style ? `Style or mood: ${style}\n\n` : ''}The words:\n\n${clip(form.lyrics, LIMITS.lyrics)}`;
  return { system, user };
}

// The reply → { title, key, timeSig, tempo, strum, text }, or null when there
// is no chart in it.
//
// Forgiving about the shape, because the model is not always exact about it:
// the dividing line may be missing or drawn with *** or ___, and the header
// names may come bolded ("**TITLE:**"). Without the dividing line the chart
// starts at the first line that is plainly chart — a "# " section, the
// "(To the tune of …)" line, or a line with a chord in it. What it will not do
// is call words with no chords a song.
const DIVIDER = /^\s*(-{3,}|\*{3,}|_{3,}|—{2,})\s*$/;
const HEADER = /^\s*[*_]*\s*(TITLE|KEY|TIME|TEMPO|STRUM)\s*[*_]*\s*:/i;

export function parseReply(raw) {
  const s = String(raw || '').replace(/^```[a-zA-Z]*\n?|\n?```\s*$/g, '').trim();
  const lines = s.split('\n');
  let cut = lines.findIndex(l => DIVIDER.test(l));
  let bodyFrom = cut + 1;
  if (cut === -1) {
    cut = lines.findIndex(l => !HEADER.test(l) && (/^\s*#\s/.test(l) || /^\s*\(to the tune of/i.test(l) || /\[[^\]]+\]/.test(l)));
    if (cut === -1) return null;
    bodyFrom = cut;
  }
  const head = lines.slice(0, cut).map(l => l.replace(/[*_]/g, '')).join('\n');
  const text = lines.slice(bodyFrom).join('\n').replace(/^```[a-zA-Z]*\n?|\n?```\s*$/g, '').trim();
  if (!text || !/\[[^\]]+\]/.test(text)) return null;
  const field = (name) => (head.match(new RegExp(`^\\s*${name}\\s*:\\s*(.*)$`, 'mi'))?.[1] || '').trim();
  const timeSig = field('TIME');
  const tempo = field('TEMPO').match(/\d{2,3}/)?.[0] || '';
  return {
    title: field('TITLE').replace(/^["“]|["”]$/g, ''),
    key: field('KEY').replace(/\s*major$/i, '').replace(/\s*minor$/i, 'm').replace(/\s+/g, ''),
    timeSig: TIME_SIGNATURES.includes(timeSig) ? timeSig : '',
    tempo: tempo && Number(tempo) >= 40 && Number(tempo) <= 240 ? tempo : '',
    strum: field('STRUM').replace(/[^DUdu\s\-x()]/g, '').trim(),
    text,
  };
}

// Into the key asked for, if the model wrote it in another. Returns the song
// with `moved` set to the semitones it was moved by (0 when it was already
// there, or when either key cannot be read).
export function intoKey(song, wanted) {
  if (!wanted) return { ...song, moved: 0 };
  const from = song.key;
  const a = keyPitch(from), b = keyPitch(wanted);
  if (!a || !b || a.minor !== b.minor) return { ...song, key: from || wanted, moved: 0 };
  const steps = semitonesBetween(from, wanted);
  if (!steps) return { ...song, key: wanted, moved: 0 };
  return { ...song, key: wanted, text: transposeText(song.text, steps, flatsForKey('auto', wanted)), moved: steps };
}

// Section labels the player may have written in their own words ("Chorus:",
// "[Verse 2]"), which become "# " lines and so are not words to compare.
const LABEL_RE = /^\s*[[(]?\s*(intro|verse|pre-?chorus|chorus|refrain|bridge|outro|tag|ending|coda|instrumental|solo)\b[^\n]{0,12}?[\])]?\s*:?\s*$/i;

// The words of a chart or of plain lyrics, for comparing: chords, labels,
// directives and punctuation out, lower case.
export function wordsOf(text) {
  return String(text || '')
    .split('\n')
    .filter(l => !/^\s*#/.test(l) && !LABEL_RE.test(l) && !/^\s*\{.*\}\s*$/.test(l))
    .join('\n')
    .replace(/\[[^\]]*\]/g, '')
    .toLowerCase()
    .replace(/[‘’]/g, "'")
    .replace(/[^\p{L}\p{N}'\s]/gu, ' ')
    .split(/\s+/)
    .filter(w => w && w !== "'");
}

// Whether every one of the player's words came back, in order. Returns
// { same, firstDifference } — the first word that differs, for the message.
export function sameWords(lyrics, chart) {
  const a = wordsOf(lyrics), b = wordsOf(chart);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if (a[i] !== b[i]) return { same: false, firstDifference: a[i] ?? b[i] ?? '' };
  }
  return { same: true, firstDifference: '' };
}

// The finished song, ready for saveSong: metadata and text. The strum goes at
// the top of the chart as a line of its own, where the player will see it.
export function toSong(parsed, form) {
  const title = clip(form.title, LIMITS.title) || parsed.title || 'Untitled song';
  const lines = [];
  if (parsed.strum) lines.push(`(Strum: ${parsed.strum})`);
  const body = parsed.text;
  const text = lines.length ? `${lines.join('\n')}\n${body}` : body;
  return {
    metadata: {
      title,
      artist: '',
      key: parsed.key || '',
      tempo: parsed.tempo || '',
      duration: '',
      timeSig: parsed.timeSig || '4/4',
    },
    text,
  };
}

// The different chords a chart uses, in order of first appearance.
export function chordsIn(text) {
  const seen = [];
  for (const m of String(text || '').matchAll(/\[([^\]]+)\]/g)) {
    const c = m[1].trim();
    if (c && !seen.includes(c)) seen.push(c);
  }
  return seen;
}
