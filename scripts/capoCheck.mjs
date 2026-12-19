// The capo.
//
// A capo changes what you FINGER, not what you sound. A song in D with a capo
// on 2 is fingered in C and still sounds in D — so the song's key stays D, and
// only the chords DRAWN come down, one semitone per fret.
//
// That is the whole difference from Transpose, which changes what you sound.
// These two must never be confused, because confusing them puts a chart on
// stage in a key the band is not playing in.
//
// Run: node scripts/capoCheck.mjs

import { capoFrets, displaySemitones, MAX_CAPO, transposeChord, semitonesBetween, spellingKey, flatsForKey, transposeText } from '../src/utils/transpose.js';
import { asSounding } from '../src/utils/printedCapo.js';
import { sanitizeMetadata } from '../src/utils/songMetadata.js';
import { contentHash } from '../src/utils/contentHash.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${g}\n      want: ${w}`);
}

// ---- 1. Howard's example ---------------------------------------------------
// "a song in the key of D would be C if the capo was added to the second fret"
const d2 = { key: 'D', capo: '2' };
check('D with a capo on 2 is fingered in C', transposeChord('D', displaySemitones(d2, ''), false), 'C');
check('...and every other chord comes down with it',
  ['D', 'G', 'A', 'Bm'].map(c => transposeChord(c, displaySemitones(d2, ''), false)),
  ['C', 'F', 'G', 'Am']);
check('the shift is one semitone per fret', displaySemitones(d2, ''), -2);
// The song is still in D. Nothing about the capo touches the key.
check('the key itself is untouched', d2.key, 'D');

// ---- 2. every fret ---------------------------------------------------------
for (let fret = 1; fret <= MAX_CAPO; fret++) {
  check(`capo ${fret} shifts by -${fret}`, displaySemitones({ key: 'C', capo: String(fret) }, ''), -fret);
}
check('no capo shifts nothing', displaySemitones({ key: 'C' }, ''), 0);
check('capo 0 is no capo', capoFrets({ capo: 0 }), 0);
check('a capo past the neck is no capo', capoFrets({ capo: 13 }), 0);
check('a negative capo is no capo', capoFrets({ capo: -2 }), 0);
check('nonsense is no capo', [capoFrets({ capo: 'yes' }), capoFrets({}), capoFrets(null)], [0, 0, 0]);
check('a number is as good as a string', capoFrets({ capo: 3 }), 3);

// ---- 3. stacking with Transpose -------------------------------------------
// Transpose changes what you SOUND; the capo changes what you FINGER. Both move
// the drawn chords, so they add — and the order does not matter.
const dToE = { key: 'D', capo: '2' };
check('View Key E, capo 2: play D shapes', transposeChord('D', displaySemitones(dToE, 'E'), false), 'D');
check('the two shifts add', displaySemitones(dToE, 'E'), semitonesBetween('D', 'E') - 2);
check('View Key alone is unaffected by a capo of none', displaySemitones({ key: 'D' }, 'E'), 2);
// A capo big enough to cross an octave still lands on a real chord.
check('capo 12 is an octave down, same letter', transposeChord('G', displaySemitones({ key: 'G', capo: '12' }, ''), false), 'G');

// ---- 3b. a chart imported with its capo --------------------------------------
// The page says "CAPO II" over G shapes: they are what you play, and it sounds
// in A. Saved as it sounds, it is drawn as printed (Howard, 2026-12-19).
const drawn = ({ metadata, text }, displayKey = '') => transposeText(text, displaySemitones(metadata, displayKey), flatsForKey('auto', spellingKey(metadata, displayKey)));
const printedG = '[G]If you could read my [F]mind [Chorus] [G/B]love [Bb]so';
const mind = asSounding({ metadata: { title: 'Mind', key: 'G', capo: '2' }, text: printedG });
check('imported with a capo: the key is the one it sounds in', [mind.metadata.key, mind.metadata.capo], ['A', '2']);
check('...the text is what it sounds like', mind.text.startsWith('[A]If you could read my [G]mind [Chorus] [A/C#]love'), true);
check('...and the chords drawn are the ones on the page, spelled as printed', drawn(mind), printedG);
check('...with the capo off, the chords it sounds in', drawn({ ...mind, metadata: { ...mind.metadata, capo: '' } }), mind.text);
for (let fret = 1; fret <= MAX_CAPO; fret++) for (const [key, text] of [['', '[C] [Bb7] [Eb/G] [Am7]'], ['', '[D] [F#m] [C#7] [B]'], ['F', '[F] [Bb] [C7sus4]'], ['Em', '[Em] [D#dim] [B7]']]) {
  check(`capo ${fret}, key ${key || 'unknown'}: drawn as printed`, drawn(asSounding({ metadata: { key, capo: String(fret) }, text })), text);
}
check('no capo: nothing changes', asSounding({ metadata: { key: 'G' }, text: printedG }), { metadata: { key: 'G' }, text: printedG });
check('a key nobody gave stays blank', 'key' in asSounding({ metadata: { capo: '2' }, text: printedG }).metadata, false);
check('the spelling is kept only when Cue would spell it another way', asSounding({ metadata: { key: 'G', capo: '2' }, text: '[G] [C]' }).metadata.capoSpelling, undefined);
const flatMind = { key: '', capo: '2', capoSpelling: '2b' };
check('...it counts for that capo', spellingKey(flatMind, ''), 'F');
check('...not for another', spellingKey({ ...flatMind, capo: '3' }, ''), '');
check('...nor for another key', spellingKey({ ...mind.metadata, capoSpelling: '2b' }, 'E'), 'D');
check('...and survives a save', sanitizeMetadata(flatMind).capoSpelling, '2b');

// ---- 4. the metadata gate --------------------------------------------------
check('a real fret survives', sanitizeMetadata({ capo: '3' }).capo, '3');
check('a number is normalised to a string', sanitizeMetadata({ capo: 3 }).capo, '3');
check('fret 13 is cleared', sanitizeMetadata({ capo: '13' }).capo, '');
check('a duration in the capo field is cleared', sanitizeMetadata({ capo: '2:24' }).capo, '');
check('prose is cleared', sanitizeMetadata({ capo: 'second fret' }).capo, '');
check('no capo is left alone', sanitizeMetadata({ capo: '' }), { capo: '' });
check('a clean song is still returned unchanged', (() => {
  const m = { key: 'D', capo: '2' };
  return sanitizeMetadata(m) === m;
})(), true);

// ---- 5. it counts as a change ----------------------------------------------
// Otherwise a capo added on one device would never reach a shared set.
const plain = { metadata: { title: 'X', key: 'D' }, text: 'C  Am\nwords' };
const capoed = { ...plain, metadata: { ...plain.metadata, capo: '2' } };
check('adding a capo changes the content hash', contentHash(plain) === contentHash(capoed), false);
check('the same capo twice hashes the same', contentHash(capoed), contentHash({ ...capoed, metadata: { ...capoed.metadata } }));


// ---- 6. reading a capo off a pasted chart ---------------------------------
//
// From Howard's America The Beautiful paste, where the capo is prose on the end
// of a link line rather than a directive. No model is needed for this: the word
// "capo" followed by a number is not a judgement call.
const { readChartMetadata } = await import('../src/utils/readChart.js');

const AMERICA = [
  '{t:America The Beautiful}',
  '{artist:Various}',
  '{key: G}',
  '<a title="YouTube Video" href="https://www.youtube.com/watch?v=iFtM8iHC_UM" target="_blank">https://www.youtube.com/watch?v=iFtM8iHC_UM</a> Bb so capo 3',
  '{c:The Youtube is the original lyrics - this is the more modern one}',
].join('\n');

const read = readChartMetadata(AMERICA);
check('the capo is read out of the prose', read.fields.capo, '3');
check('and the rest still comes through', [read.fields.title, read.fields.artist, read.fields.key], ['America The Beautiful', 'Various', 'G']);
// The line carries a note worth keeping, so it is NOT offered for removal.
check('a line that is more than a link is kept', read.remove.some(l => l.includes('<a ')), false);

// Both spellings, and the shapes charts actually use.
for (const [line, want] of [
  ['{capo: 3}', '3'],
  ['Capo 2', '2'],
  ['capo: 5', '5'],
  ['Capo on 4', '4'],
  ['CAPO 7th fret', '7'],
  ['Bb so capo 3', '3'],
  ['play with capo 1', '1'],
]) check(`read: ${JSON.stringify(line)}`, readChartMetadata(line).fields.capo, want);

// The word has to be there, and the fret has to be on the neck.
for (const line of ['3', 'fret 3', 'capotasto', 'capo', 'capo 0', 'capo 13', 'Capo: none']) {
  check(`not a capo: ${JSON.stringify(line)}`, readChartMetadata(line).fields.capo, undefined);
}
// A directive wins over prose later in the song, and the first one wins.
check('the directive is taken first', readChartMetadata('{capo: 2}\ncapo 9').fields.capo, '2');
check('a {capo:} line is offered for removal', readChartMetadata('{capo: 2}').remove, ['{capo: 2}']);


// ---- Spelling: the key you finger in ---------------------------------------
// Feliz Navidad in C with a capo on 2 is fingered in B♭: E♭ and B♭, not D♯ and A♯.
const c2 = { key: 'C', capo: '2' };
const shapes = (meta, view, chords) => chords.map(c => transposeChord(c, displaySemitones(meta, view), flatsForKey('auto', spellingKey(meta, view))));
check('C, capo 2: the shapes are in B♭', shapes(c2, '', ['C', 'F', 'G', 'Am']), ['Bb', 'Eb', 'F', 'Gm']);
check('...and the key to spell by is B♭', spellingKey(c2, ''), 'Bb');
check('D, capo 2: fingered in C', spellingKey(d2, ''), 'C');
check('a View Key with a capo: E, capo 1, is fingered in E♭', spellingKey({ key: 'C', capo: '1' }, 'E'), 'Eb');
check('a minor key: Am, capo 3, is fingered in F♯m', spellingKey({ key: 'Am', capo: '3' }, ''), 'F#m');
check('no capo: the View Key, as before', spellingKey({ key: 'C' }, 'D'), 'D');
check('no capo and no View Key: unchanged', spellingKey({ key: 'F' }, ''), '');
check('a capo but no key at all: unchanged', spellingKey({ capo: '2' }, ''), '');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
