// Clean up formatting: inline chords pushed off their words go back on them.
// Run: node scripts/tightenChordsCheck.mjs
globalThis.localStorage = { getItem() { return null; }, setItem() {}, removeItem() {} };
const { tightenLine, tightenInlineChords, restoreHyphens, tightenSlashes } = await import('../src/utils/tightenChords.js');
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
check('an opening quote at the line start', t('"[F] What now'), '"[F]What now');
check('an opening quote mid-line', t('he said "[F] What now'), 'he said "[F]What now');
check('a curly opening quote', t('said “[F] What'), 'said “[F]What');
check('an opening bracket', t('(\u200b[C] softly)'.replace('\u200b', '')), '([C]softly)');
check('a closing apostrophe still gets its space', t("lovin'[C] home"), "lovin' [C]home");
check('a closing quote still gets its space', t('"home"[C] now'), '"home" [C]now');
check('every chord on the line', t('Oh[C] my[G] darling[Am] Clementine'), 'Oh [C]my [G]darling [Am]Clementine');
check('slash chord', t('back[C/G] home'), 'back [C/G]home');
check('strum mark kept', t('back[G↓] home'), 'back [G↓]home');

// ── Hyphens inside a word: one form, "word-[C]word" ──
// On its own line Cue can't tell "Cali-" from "well-", so the hyphen stays
// for the model, in one form, chord after it.
check('Cali-[C]fornia, unsure: stays', t('Cali-[C]fornia'), 'Cali-[C]fornia');
check('Cali-[C]-fornia, unsure: one hyphen', t('Cali-[C]-fornia'), 'Cali-[C]fornia');
check('Cali[C]-fornia, unsure: chord after', t('Cali[C]-fornia'), 'Cali-[C]fornia');
check('Cali-[C] fornia, unsure', t('Cali-[C] fornia'), 'Cali-[C]fornia');
check('Cali -[C]- fornia, unsure', t('Cali -[C]- fornia'), 'Cali-[C]fornia');
check('a dash between words stays', t('home--[C]free'), 'home--[C]free');
check('a spaced dash stays', t('home - [C]free'), 'home - [C]free');

// ── Sure it is a split: joined ──
check('a suffix: lone-[C]ly', t('lone-[C]ly'), 'lone[C]ly');
check('a suffix: danc-[G]ing', t('danc-[G]ing'), 'danc[G]ing');
check('a suffix after the chord: na-[C]-tion', t('na-[C]-tion'), 'na[C]tion');
check('a lone letter: e-[C]ver', t('e-[C]ver'), 'e[C]ver');
check('no vowel: rhy-[C]thm', t('rhy-[C]thm'), 'rhy[C]thm');
check('a, i, o stand alone: o-[C]pen unsure', t('o-[C]pen'), 'o-[C]pen');
check('two in one word, sure and unsure', t('Hal-[C]le-[G]lu-[F]jah'), 'Hal-[C]le-[G]lu-[F]jah');
check('merry-go-[C]round', t('merry-go-[C]round'), 'merry-go-[C]round');

check('an everyday word: be-[C]hind', t('be-[C]hind'), 'be[C]hind');
check('an everyday word: a-[G7]way', t('a-[G7]way'), 'a[G7]way');
check('an everyday word: master-[C] mind', t('master-[C] mind'), 'master[C]mind');
check('an everyday word with s: sweet-[C]hearts', t('sweet-[C]hearts'), 'sweet[C]hearts');
check('to-[C]night', t('to-[C]night'), 'to[C]night');
check('a consonant and le: lit-[C]tle', t('lit-[C]tle'), 'lit[C]tle');
check('-low: fol-[C]low', t('fol-[C]low'), 'fol[C]low');
check('the old a- prefix stays: a-[C]changin\'', t("a-[C]changin'"), "a-[C]changin'");
check('a-[C]comin\'', t("a-[C]comin'"), "a-[C]comin'");
check('a-[C]gain is again, not a-', t('a-[C]gain'), 'a[C]gain');

// ── Sure it is a real hyphen: kept ──
check('well-[C]known', t('well-[C]known'), 'well-[C]known');
check('well[C]-known: chord after the hyphen', t('well[C]-known'), 'well-[C]known');
check('well-[C]-known', t('well-[C]-known'), 'well-[C]known');
check('twenty-[G]one', t('twenty-[G]one'), 'twenty-[G]one');
check('broken-[C]hearted', t('broken-[C]hearted'), 'broken-[C]hearted');
check('blue-[D]eyed', t('blue-[D]eyed'), 'blue-[D]eyed');
check('rock-a-[G]bye', t('rock-a-[G]bye'), 'rock-a-[G]bye');
check('rock-[C]a-bye', t('rock-[C]a-bye'), 'rock-[C]a-bye');
check('la-[C]la', t('la-[C]la'), 'la-[C]la');
check('a real hyphen with no chord is not touched', t('a well-known [C]tune'), 'a well-known [C]tune');

// ── The song spells it elsewhere ──
const song = (s) => tightenInlineChords(s);
check('California elsewhere: joined', song('Hotel Cali-[C]fornia\nWelcome to California'), 'Hotel Cali[C]fornia\nWelcome to California');
check('Cali[C]fornia elsewhere counts', song('Cali-[C]fornia\nsuch a Cali[G]fornia'), 'Cali[C]fornia\nsuch a Cali[G]fornia');
check('the word in another hyphen form counts', song('Hal-[C]le-[G]lu-[F]jah\nHallelujah'), 'Hal[C]le[G]lu[F]jah\nHallelujah');
check('well-known elsewhere: kept', song('a self-[C]made man\nthe self-made man'), 'a self-[C]made man\nthe self-made man');
check('its own hyphen is no evidence', song('a self-[C]made man'), 'a self-[C]made man');
check('evidence beats the suffix rule', song('lone-[C]ly\nthe lone-ly'), 'lone-[C]ly\nthe lone-ly');

// ── The model joined a word Cue was sure of: the hyphen comes back ──
const keep = [];
const sent = tightenInlineChords('a well-[C]known [G]tune\nbroken[D]-hearted', keep);
check('sure hyphens collected', JSON.stringify(keep), JSON.stringify(['well-[C]known', 'broken-[D]hearted']));
check('put back after the model', restoreHyphens('a well[C]known [G]tune\nbroken[D]hearted', keep), sent);
check('a model that kept them is untouched', restoreHyphens(sent, keep), sent);
check('only that word', restoreHyphens('farewell[C]known', ['well-[C]known']), 'farewell[C]known');
check('unsure ones are not collected', (() => { const k = []; tightenInlineChords('Cali-[C]fornia', k); return k.length; })(), 0);

// ── Left alone ──
check('chord then chord', t('[C] [G] [Am]'), '[C] [G] [Am]');
check('chords then a word: only the last moves', t('[C] [G] home'), '[C] [G]home');
check('repeat mark', t('[C] [G] x2'), '[C] [G] x2');
check('a section label in brackets', t('[Chorus] Oh my'), '[Chorus] Oh my');
check('N.C.', t('[N.C.] Stop'), '[N.C.] Stop');
check('a bracketed word that is not a chord', t('Cali-[Coda]fornia'), 'Cali-[Coda]fornia');
check('not a chord, even after the hyphen', t('Cali[Coda]-fornia'), 'Cali[Coda]-fornia');
check('chord at the end of a line', t('home [C]'), 'home [C]');
check('a directive', t('{c: [C] Slowly}'), '{c: [C] Slowly}');
check('a # label', t('# Verse [C] 1'), '# Verse [C] 1');
check('no chords', t('just words - here'), 'just words - here');
check('chords above lyrics', t('C       G\nHome on the range'), 'C       G\nHome on the range');

// ── Whole charts ──
const chart = '{title: Test}\n[C] Hotel Cali-[G]-fornia\nSuch a[Am] lovely[F] place\nWelcome to the Hotel California\n\n[C] [G] x2';
const tidy = tightenInlineChords(chart);
check('a whole chart', tidy, '{title: Test}\n[C]Hotel Cali[G]fornia\nSuch a [Am]lovely [F]place\nWelcome to the Hotel California\n\n[C] [G] x2');
check('no chord lost or changed', JSON.stringify(chordSequence(tidy)), JSON.stringify(chordSequence(chart)));
check('a chart with nothing to do comes back the same', tightenInlineChords('[C]Home [G]on'), '[C]Home [G]on');
check('run twice, nothing more changes', tightenInlineChords(tidy), tidy);

// Everyday words split after a prefix (Howard's pasted Hey Jude, 2026-12-12).
check('re-[Gm]frain, a-[C]fraid, per-[F]form are joined',
  tightenInlineChords("hey Jude re-[Gm]frain\ndon't be a-[C]fraid\nto per-[F]form with", []),
  "hey Jude re[Gm]frain\ndon't be a[C]fraid\nto per[F]form with");
check('…and their -ed, -ing and -s forms', ['re-[C]membered', 'be-[G]lieving', 'a-[D]rrives'].map(w => tightenInlineChords(w, [])).join(' '), 're[C]membered be[G]lieving a[D]rrives');
check('a hyphen that changes the meaning is still left to the AI', ['re-[C]cover', 're-[C]sign', 're-[C]form'].map(w => tightenInlineChords(w, [])).join(' '), 're-[C]cover re-[C]sign re-[C]form');

// Strum and beat slashes after a chord (Howard, 2026-12-13): no space between.
check('[A] \\\\ tightened onto the backslashes', tightenInlineChords('[A] \\\\\\\\ [G] \\\\ [D] \\\\', []), '[A]\\\\\\\\ [G]\\\\ [D]\\\\');
check('…and onto forward slashes', tightenInlineChords('[C]  //// [G] / / / /', []), '[C]//// [G]/ / / /');
check('…after a label too', tightenInlineChords('Intro: [C] / [G] /', []), 'Intro: [C]/ [G]/');
check('a section label before a slash stays', tightenInlineChords('[Chorus] /', []), '[Chorus] /');
check('a chord before another chord stays spaced', tightenInlineChords('[C] [G] /', []), '[C] [G]/');
check('after the model, a slash spaced again is tightened', tightenSlashes('[A] \\\\\\\\ [G] \\\\\n{c: [C] /}\nback [C]home'), '[A]\\\\\\\\ [G]\\\\\n{c: [C] /}\nback [C]home');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
