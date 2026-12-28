// Sharps and flats when a song changes key: that every chord moves to the right
// pitch, and has the name a musician would write in the new key (transpose.js).
//
// Run: node scripts/spellingCheck.mjs

import { transposeChord, transposeText, flatsForKey, semitonesBetween, chordId, KEY_NAMES } from '../src/utils/transpose.js';
import { notePitchClass as pc } from '../src/utils/notes.js';
import { transposePrinted } from '../src/utils/pdfChordSpots.js';
import { shapesForName, chordPref, resolveChordShape } from '../src/utils/chordLookup.js';
import { getActiveChords } from '../src/data/chordLibraries.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${g}\n      want: ${w}`);
}
const root = (c) => /^[A-G][#b♯♭]*/u.exec(c)[0], bass = (c) => /\/([A-Ga-g][#b♯♭]*)$/u.exec(c)?.[1];
const middle = (c) => c.replace(/^[A-G][#b♯♭]*/u, '').replace(/\/.*/, '');

// ---- 1. Every chord, every key to every key, each setting --------------------
const roots = ['C', 'D', 'E', 'F', 'G', 'A', 'B'].flatMap(l => ['', '#', 'b', '♯', '♭'].map(a => l + a));
const kinds = ['', 'm', '7', 'maj7', 'm7b5', '7#9', '7b9', 'sus4', 'dim7', 'add9', '/B', '/Bb', '/F#', '/Cb', '/E#', 'm/G', '/c'];
for (const mode of ['auto', 'flats', 'sharps']) {
  const wrong = [], odd = [];
  for (const from of KEY_NAMES) for (const to of KEY_NAMES) {
    const by = semitonesBetween(from, to), how = flatsForKey(mode, to);
    if (!by) continue;
    for (const r of roots) for (const k of kinds) {
      const out = transposeChord(r + k, by, how), b = bass(r + k);
      if ((pc(root(r + k)) + by) % 12 !== pc(root(out)) || (b && (pc(b) + by) % 12 !== pc(bass(out))) || middle(out) !== middle(r + k)) wrong.push(`${r + k} ${from}>${to} ${out}`);
      // No C♭, F♭, E♯ or B♯, and nothing doubled: no chart or shape is named so.
      if (/^(Cb|Fb|E#|B#)|\/([CFcf]b|[EBeb]#)|♭|♯|##|[A-G]bb/u.test(out)) odd.push(`${r + k} ${from}>${to} ${out}`);
      if ((mode === 'flats' && /^[A-G]#|\/[A-Ga-g]#/.test(out)) || (mode === 'sharps' && /^[A-G]b|\/[A-Ga-g]b/.test(out))) odd.push(out);
    }
  }
  check(`${mode}: every chord moves to the right pitch`, wrong.slice(0, 5), []);
  check(`${mode}: none has an odd name`, odd.slice(0, 5), []);
}

// ---- 2. Names, by key ---------------------------------------------------------
const move = (text, from, to) => transposeText(text.replace(/\S+/g, '[$&]'), semitonesBetween(from, to), flatsForKey('auto', to)).replace(/[[\]]/g, '');
for (const [text, from, to, want] of [
  ['G F C D', 'G', 'C', 'C Bb F G'],
  ['D C Bb', 'D', 'C', 'C Bb Ab'],
  ['D F G Bb C', 'D', 'G', 'G Bb C Eb F'],
  ['Em B/D# E7/G# Am', 'Em', 'Gm', 'Gm D/F# G7/B Cm'],
  ['Em B/D#', 'Em', 'Dm', 'Dm A/C#'],
  ['G B/D# Em', 'G', 'F', 'F A/C# Dm'],
  ['Gb Cb Db', 'Gb', 'G', 'G C D'],
  ['B♭ E♭ F', 'Bb', 'C', 'C F G'],
  ['C F G Am Dm Em', 'C', 'Eb', 'Eb Ab Bb Cm Fm Gm'],
  ['C F G Am Dm Em', 'C', 'E', 'E A B C#m F#m G#m'],
  ['C F G Am Dm Em', 'C', 'F#', 'F# B C# D#m G#m A#m'],
  ['C F G Am', 'C', 'Db', 'Db Gb Ab Bbm'],
  ['G G#dim7 Am D', 'G', 'C', 'C C#dim7 Dm G'],
  ['G G#dim7 Am C#dim7 D', 'G', 'F', 'F F#dim7 Gm B' + 'dim7 C'],
  ['Am G F E7', 'Am', 'Dm', 'Dm C Bb A7'],
  ['Am G F E7', 'Am', 'Cm', 'Cm Bb Ab G7'],
  ['Am G F E7', 'Am', 'F#m', 'F#m E D C#7'],
  ['G/F# Em7/D', 'G', 'A', 'A/G# F#m7/E'],
  ['C7/Bb F/A', 'C', 'F', 'F7/Eb Bb/D'],
]) check(`${from} to ${to}: ${text}`, move(text, from, to), want);
check('no key to go by: sharps, as before', transposeChord('A', 1, flatsForKey('auto', '')), 'A#');
check('shown as written, nothing is renamed', transposeText('[A#] [Cb]', 0, 'C'), '[A#] [Cb]');

// ---- 3. On a PDF, and the shapes ----------------------------------------------
check('a PDF chord is named by its key', ['F', 'G/B', 'B♭7'].map(c => transposePrinted(c, 5, 'C')), ['Bb', 'C/E', 'E♭7']);
check('...its bass too', [transposePrinted('B/D♯', 10, 'Dm'), transposePrinted('F/c', 5, 'C')], ['A/C♯', 'Bb/f']);
check('one chord, two names', [chordId('A#m7') === chordId('Bbm7'), chordId('A/C#') === chordId('A/Db'), chordId('A') === chordId('Am')], [true, true, false]);
const inst = 'ukulele_gcea', mine = [{ name: 'A#', frets: [9, 9, 9, 9], type: 'custom' }];
const names = (n, hidden = new Set()) => shapesForName(n, inst, mine, hidden).map(s => s.frets.join(','));
check('a shape made for A# is there for Bb', names('Bb').includes('9,9,9,9'), true);
const first = getActiveChords(inst).find(c => c.name === 'A#').frets.join(',');
check('one hidden for A# is hidden for Bb', [names('Bb').includes(first), names('Bb', new Set([`A#:${first}`])).includes(first)], [true, false]);
check('a shape chosen for A# is chosen for Bb', resolveChordShape('Bb', { 'A#': '9,9,9,9' }, inst, mine, new Set()).frets, [9, 9, 9, 9]);
check('...and its own choice comes first', chordPref({ 'A#': 'a', Bb: 'b' }, inst, 'Bb'), 'b');
check('...kept apart by instrument', [chordPref({ 'guitar:A#': 'g' }, 'guitar', 'Bb'), chordPref({ 'guitar:A#': 'g' }, inst, 'Bb')], ['g', undefined]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
