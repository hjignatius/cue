// Bracketed section labels are not chords: [Chorus] gets no chord tile and is
// never transposed into [Dhorus]. Every chord Cue knows is still a chord.
// Run: node scripts/chordWordCheck.mjs
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const { isBracketWord } = await import('../src/utils/chordWord.js');
const { detectChords } = await import('../src/utils/chordDetect.js');
const { transposeChord, transposeText } = await import('../src/utils/transpose.js');
const { CHORD_LIBRARIES } = await import('../src/data/chordLibraries.js');

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

for (const w of ['Chorus', 'Bridge', 'Coda', 'Fine', 'Ending', 'End', 'Break', 'Fade', 'Accent', 'Abbey', 'Chorus 2', 'Bridge:', 'Coda x2'])
  check(`[${w}] is a label`, isBracketWord(w), true);
for (const c of ['C', 'Am', 'Bb', 'Ebm', 'Cmaj7', 'Cmin7', 'Cmi7', 'Gsus4', 'Gsus', 'Cadd9', 'Cmadd9', 'Adim7', 'Faug', 'C7alt',
  'Dm7b5', 'Am7(b5)', 'E7#9', 'C6/9', 'C/G', 'F/c', 'Bbmaj9#11', 'Am x2', 'G↓', 'F////', 'C*', 'A°', 'Cø7', 'CΔ7', 'Cno3', 'G5', 'BbM7'])
  check(`[${c}] is a chord`, isBracketWord(c), false);

// Every chord name in every library.
const all = Object.values(CHORD_LIBRARIES).flatMap(l => l.chords.map(c => c.name));
const caught = [...new Set(all.filter(isBracketWord))];
check(`none of the ${all.length} library chords is taken for a label`, caught, []);

// The chord panel.
check('[Chorus] gets no tile', detectChords('[Chorus] la [C]la [Bridge] [Coda] [Am7]x [Fine]'), ['C', 'Am7']);
check('chords still found around labels', detectChords('[Bridge]\n[G]Oh my [D7]darling'), ['G', 'D7']);

// Transposing.
check('[Chorus] is not transposed', transposeChord('Chorus', 2), 'Chorus');
check('[Bridge] is not transposed', transposeChord('Bridge', 1), 'Bridge');
check('a chord still is', transposeChord('Cmaj7', 2), 'Dmaj7');
check('a slash chord still is', transposeChord('G/B', 2), 'A/C#');
check('a whole chart', transposeText('[Chorus] la [C]la [Bridge] [G]oh', 2), '[Chorus] la [D]la [Bridge] [A]oh');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
