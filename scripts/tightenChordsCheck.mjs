// Clean up formatting: inline chords pushed off their words go back on them.
// Run: node scripts/tightenChordsCheck.mjs
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const { tightenLine, tightenInlineChords } = await import('../src/utils/tightenChords.js');
const { chordSequence } = await import('../src/utils/chordGuard.js');

let pass = 0, fail = 0;
const check = (label, got, want) => {
  if (got === want) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const t = tightenLine;

// ── A space after the chord ──
check('back[C] home', t('back[C] home'), 'back [C]home');
check('back  [C] home', t('back  [C] home'), 'back [C]home');
check('back [C] home', t('back [C] home'), 'back [C]home');
check('already tight is untouched', t('back [C]home'), 'back [C]home');
check('several spaces after', t('back[C]    home'), 'back [C]home');
check('at the start of a line', t('[C] Home on the range'), '[C]Home on the range');
check('indent kept', t('  [C] Home'), '  [C]Home');
check('after punctuation', t('home,[G7] now'), 'home, [G7]now');
check('a quote counts as a word', t('[C] "Hello"'), '[C]"Hello"');
check('a number counts as a word', t('[C] 4 times'), '[C]4 times');
check('every chord on the line', t('Oh[C] my[G] darling[Am] Clementine'), 'Oh [C]my [G]darling [Am]Clementine');
check('slash chord', t('back[C/G] home'), 'back [C/G]home');
check('strum mark kept', t('back[G↓] home'), 'back [G↓]home');

// ── Hyphens inside a word ──
check('Cali-[C]fornia', t('Cali-[C]fornia'), 'Cali[C]fornia');
check('Cali-[C]-fornia', t('Cali-[C]-fornia'), 'Cali[C]fornia');
check('Cali[C]-fornia', t('Cali[C]-fornia'), 'Cali[C]fornia');
check('Cali-[C] fornia', t('Cali-[C] fornia'), 'Cali[C]fornia');
check('Cali -[C]- fornia', t('Cali -[C]- fornia'), 'Cali[C]fornia');
check('two in one word', t('Hal-[C]le-[G]lu-[F]jah'), 'Hal[C]le[G]lu[F]jah');
check('hyphens and spaces on one line', t('Hotel Cali-[C]-fornia[G] such'), 'Hotel Cali[C]fornia [G]such');
check('a dash between words stays', t('home--[C]free'), 'home--[C]free');
check('a spaced dash stays', t('home - [C]free'), 'home - [C]free');

// ── Left alone ──
check('chord then chord', t('[C] [G] [Am]'), '[C] [G] [Am]');
check('chords then a word: only the last moves', t('[C] [G] home'), '[C] [G]home');
check('repeat mark', t('[C] [G] x2'), '[C] [G] x2');
check('a section label in brackets', t('[Chorus] Oh my'), '[Chorus] Oh my');
check('N.C.', t('[N.C.] Stop'), '[N.C.] Stop');
check('a bracketed word that is not a chord', t('Cali-[Coda]fornia'), 'Cali-[Coda]fornia');
check('chord at the end of a line', t('home [C]'), 'home [C]');
check('a directive', t('{c: [C] Slowly}'), '{c: [C] Slowly}');
check('a # label', t('# Verse [C] 1'), '# Verse [C] 1');
check('no chords', t('just words - here'), 'just words - here');
check('chords above lyrics', t('C       G\nHome on the range'), 'C       G\nHome on the range');

// ── Whole charts ──
const chart = '{title: Test}\n[C] Hotel Cali-[G]-fornia\nSuch a[Am] lovely[F] place\n\n[C] [G] x2';
const tidy = tightenInlineChords(chart);
check('a whole chart', tidy, '{title: Test}\n[C]Hotel Cali[G]fornia\nSuch a [Am]lovely [F]place\n\n[C] [G] x2');
check('no chord lost or changed', JSON.stringify(chordSequence(tidy)), JSON.stringify(chordSequence(chart)));
check('a chart with nothing to do comes back the same', tightenInlineChords('[C]Home [G]on'), '[C]Home [G]on');
check('run twice, nothing more changes', tightenInlineChords(tidy), tidy);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
