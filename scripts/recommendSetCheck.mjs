// Recommend a set: the checks Cue makes itself before any AI is asked.
//
// Difficulty is read from a chart's chords on the player's instrument, keys and
// difficulty narrow the list, and a big book is sampled rather than cut at the
// letter A. The AI half (lib/ai.js recommendSet) is not exercised here.
//
// Run: node scripts/recommendSetCheck.mjs
globalThis.localStorage = {
  _: {}, getItem(k) { return this._[k] ?? null; }, setItem(k, v) { this._[k] = String(v); }, removeItem(k) { delete this._[k]; },
};
const {
  shapeIsHard, chordIsHard, rateSong, shapeLookup, filterCandidates, sampleCandidates, defaultDifficulties, DIFFICULTIES,
  themeWords, mentionsTheme,
} = await import('../src/utils/recommendSet.js');

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

// ── Shapes ──
check('ukulele C 0003 is open', shapeIsHard([0, 0, 0, 3]), false);
check('ukulele Em 0432 is open', shapeIsHard([0, 4, 3, 2]), false);
check('ukulele Bb 3211 is a barre', shapeIsHard([3, 2, 1, 1]), true);
check('ukulele B 4322 is a barre', shapeIsHard([4, 3, 2, 2]), true);
check('ukulele Eb 3331 holds three at one fret', shapeIsHard([3, 3, 3, 1]), true);
check('ukulele E 4442 is a stretch', shapeIsHard([4, 4, 4, 2]), true);
check('guitar F 133211 is a barre', shapeIsHard([1, 3, 3, 2, 1, 1]), true);
check('guitar Bm x24432 is a barre', shapeIsHard([-1, 2, 4, 4, 3, 2]), true);
check('guitar C x32010 is open', shapeIsHard([-1, 3, 2, 0, 1, 0]), false);
check('up the neck at the 5th fret', shapeIsHard([0, 5, 0, 0]), true);

// ── Chords on the real libraries ──
const uke = shapeLookup('ukulele_gcea');
const hardOnUke = ['C', 'F', 'G', 'Am', 'G7', 'Bb', 'E', 'Ddim', 'E9', 'Xyz7'].filter(c => chordIsHard(c, uke));
check('ukulele: hard ones among C F G Am G7 Bb E Ddim E9', hardOnUke, ['Bb', 'E', 'Ddim', 'E9', 'Xyz7']);
const gtr = shapeLookup('guitar');
check('guitar: F is hard, E is not', [chordIsHard('F', gtr), chordIsHard('E', gtr)], [true, false]);
check('no instrument: only the family counts', [chordIsHard('Bb', null), chordIsHard('Bdim', null)], [false, true]);
check('instrument "none" has no lookup', shapeLookup('none'), null);

// ── Songs ──
const song = (id, text, extra = {}) => ({ id, text, metadata: { title: id, key: extra.key || 'C' }, ...extra });
const easy   = song('easy',   '[C]one [F]two [G]three [Am]four [G7]five');
const medium = song('medium', '[C]a [F]b [G]c [Bb]d [E]e [Am]f');
const harder = song('harder', '[C]a [Bb]b [E]c [Ddim]d [F]e');
const many   = song('many',   '[C]a [D]b [Em]c [F]d [G]e [Am]f [A7]g [Dm]h [E7]i');
const words  = song('words',  'just words\nno chords at all');
const pdf    = song('pdf',    '', { type: 'pdf' });
check('easy: five common open chords', rateSong(easy, uke), { level: 'easy', chords: 5, hard: 0 });
check('medium: two hard chords', rateSong(medium, uke)?.level, 'medium');
check('harder: three hard chords', rateSong(harder, uke)?.level, 'harder');
check('harder: nine chords, all easy', rateSong(many, uke)?.level, 'harder');
check('words only: no rating', rateSong(words, uke), null);
check('pdf: no rating', rateSong(pdf, uke), null);
check('a section label in brackets is not a chord', rateSong(song('lbl', '[Chorus]\n[C]la [G]la'), uke), { level: 'easy', chords: 2, hard: 0 });

// ── Filtering ──
const all = [easy, medium, harder, words, pdf, song('inG', '[G]x [C]y [D]z', { key: 'G' })];
const look = new Map(all.map(s => [s.id, rateSong(s, uke)]));
const opts = (o) => ({ keyOf: s => s.metadata.key, ratingOf: s => look.get(s.id), ...o });
const ids = (r) => r.songs.map(s => s.id);
const ALL = DIFFICULTIES.map(d => d.id);
check('every level ticked keeps unrated songs', ids(filterCandidates(all, opts({ levels: ALL }))), ['easy', 'medium', 'harder', 'words', 'pdf', 'inG']);
check('Easy only', ids(filterCandidates(all, opts({ levels: ['easy'] }))), ['easy', 'inG']);
check('Easy only leaves out the two it cannot rate', filterCandidates(all, opts({ levels: ['easy'] })).unrated, 2);
check('key G only', ids(filterCandidates(all, opts({ keys: ['G'], levels: ALL }))), ['inG']);
check('key C, Medium and Harder', ids(filterCandidates(all, opts({ keys: ['C'], levels: ['medium', 'harder'] }))), ['medium', 'harder']);
check('nothing ticked under difficulty finds nothing rated', ids(filterCandidates(all, opts({ levels: [] }))), []);

// ── Level defaults ──
check('beginner starts on Easy', defaultDifficulties('beginner'), ['easy']);
check('intermediate starts on Easy + Medium', defaultDifficulties('intermediate'), ['easy', 'medium']);
check('advanced starts on all three', defaultDifficulties('advanced'), ['easy', 'medium', 'harder']);

// ── Sampling ──
const big = Array.from({ length: 50 }, (_, i) => ({ id: i }));
check('a short list is sent whole', sampleCandidates(big, 60), big);
let seed = 1; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
const sample = sampleCandidates(big, 10, rnd);
check('a long list is cut to the cap', sample.length, 10);
check('no song twice', new Set(sample.map(s => s.id)).size, 10);
check('not simply the first ten', sample.map(s => s.id).every(n => n < 10), false);

// ── Theme ──
check('"love songs" looks for love', themeWords('Love songs'), ['love']);
check('"the Beatles" looks for beatles', themeWords('the Beatles'), ['beatles']);
check('"Rock \'n\' roll" keeps both words', themeWords("Rock 'n' roll"), ['rock', 'roll']);
check('no theme, no words', themeWords('  '), []);
check('no words, no preference', mentionsTheme([]), null);
const named = mentionsTheme(themeWords('Beatles'));
check('names the theme in the artist', named({ metadata: { title: 'Help', artist: 'The Beatles' } }), true);
check('names the theme in the title', mentionsTheme(['love'])({ metadata: { title: 'Love Me Do' } }), true);
check('does not name it', named({ metadata: { title: 'Jolene', artist: 'Dolly Parton' } }), false);
const book = Array.from({ length: 100 }, (_, i) => ({ id: i, metadata: { title: `Song ${i}`, artist: i % 25 === 0 ? 'The Beatles' : 'Someone' } }));
seed = 7;
const themed = sampleCandidates(book, 10, rnd, named);
check('a big book keeps every song naming the theme', [0, 25, 50, 75].every(id => themed.some(s => s.id === id)), true);
check('and fills up to the cap', themed.length, 10);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
