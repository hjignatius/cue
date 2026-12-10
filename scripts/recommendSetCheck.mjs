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
  shapeIsHard, chordIsHard, rateSong, shapeLookup, chordJudge, filterCandidates, sampleCandidates, defaultLimits,
  CHORD_LIMIT, HARD_LIMIT, moveLabel, themeWords, mentionsTheme, keyFromTitle, keyFromChords, keyForSong,
  spareCount, strikeOff, keepOrder,
} = await import('../src/utils/recommendSet.js');
const { transposeKey, keyPitch } = await import('../src/utils/transpose.js');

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

// ── Keys ──
check('Bb up 2 is C', transposeKey('Bb', 2), 'C');
check('A up 1 is Bb, not A#', transposeKey('A', 1), 'Bb');
check('Em up 3 is Gm', transposeKey('Em', 3), 'Gm');
check('no key stays no key', transposeKey('', 2), '');
check('A# and Bb are one key', JSON.stringify(keyPitch('A#')) === JSON.stringify(keyPitch('Bb')), true);
check('G and Gm are not', keyPitch('G').minor === keyPitch('Gm').minor, false);

// ── Songs ──
const judge = chordJudge('ukulele_gcea');
const song = (id, text, extra = {}) => ({ id, text, ...extra, metadata: { title: id, key: 'C', ...(extra.metadata || {}) } });
const easy   = song('easy',   '[C]one [F]two [G]three [Am]four [G7]five');
const medium = song('medium', '[C]a [F]b [G]c [Bb]d [E]e [Am]f');
const many   = song('many',   '[C]a [D]b [Em]c [F]d [G]e [Am]f [A7]g [Dm]h [E7]i');
const words  = song('words',  'just words\nno chords at all');
const pdf    = song('pdf',    '', { type: 'pdf' });
// Bb Eb F: two barres on ukulele; down 3 (up 9) it is G C D, all open.
const inBb   = song('inBb',   '[Bb]a [Eb]b [F]c', { metadata: { key: 'Bb' } });
const r = (s) => rateSong(s, judge);
check('easy: five chords, none hard', [r(easy).chords, r(easy).hard], [5, 0]);
check('medium: Bb and E are hard', r(medium).hard, 2);
check('nine chords', r(many).chords, 9);
check('words only: no rating', r(words), null);
check('pdf: no rating', r(pdf), null);
check('a section label in brackets is not a chord', [r(song('lbl', '[Chorus]\n[C]la [G]la')).chords, r(song('lbl', '[Chorus]\n[C]la [G]la')).hard], [2, 0]);
check('Bb Eb F: two hard as written', r(inBb).hard, 2);
check('… and none up 9 (G C D)', r(inBb).hardAt[9], 0);
check('hardAt covers all twelve', r(inBb).hardAt.length, 12);

check('chords written above the words are read', [r(song('above', 'C        F       G\nSome words go here\nAm       F\nMore words here'))?.chords, r(song('above', 'C        F       G\nSome words go here\nAm       F\nMore words here'))?.hard], [4, 0]);
check('… with a hard one among them', r(song('above2', 'Bb       F       C\nSome words go here'))?.hard, 1);

// ── Shapes, not names ──
check('C and C/G are one shape', r(song('slash', '[C]a [C/G]b [F]c')).chords, 2);
check('a bass walk under Am is one shape', r(song('walk', '[Am]a [Am/G]b [Am/F#]c [F]d')).chords, 2);
check('A# and Bb are one shape', r(song('enh', '[A#]a [Bb]b [F]c')).chords, 2);
check('… and one hard chord, not two', r(song('enh', '[A#]a [Bb]b [F]c')).hard, 1);
check('C6 and Am7 share 0000 on ukulele', r(song('same', '[C6]a [Am7]b')).chords, 1);
check('no instrument: C and C/G still one', rateSong(song('slash', '[C]a [C/G]b [F]c'), chordJudge('none')).chords, 2);
check('no instrument: A# and Bb still one', rateSong(song('enh', '[A#]a [Bb]b'), chordJudge('none')).chords, 1);
check('a View Key is what you play', r({ ...inBb, displayKey: 'G' }).hard, 0);
check('so is a capo: C F G with capo 3 is fingered A D E', r(song('capo', '[C]a [F]b [G]c', { metadata: { capo: 3 } })).hard, 1);

// ── Filtering ──
const inG = song('inG', '[G]x [C]y [D]z', { metadata: { key: 'G' } });
const all = [easy, medium, words, pdf, inG, inBb, many];
const look = new Map(all.map(s => [s.id, r(s)]));
const opts = (o) => ({ keyOf: s => s.metadata.key, ratingOf: s => look.get(s.id), ...o });
const ids = (x) => x.songs.map(s => s.id);
const ANY = { maxChords: CHORD_LIMIT.max, maxHard: HARD_LIMIT.max };
check('both sliders on Any keeps unrated songs', ids(filterCandidates(all, opts(ANY))), ['easy', 'medium', 'words', 'pdf', 'inG', 'inBb', 'many']);
check('5 chords, 0 hard', ids(filterCandidates(all, opts({ maxChords: 5, maxHard: 0 }))), ['easy', 'inG']);
check('… leaves out the two it cannot rate', filterCandidates(all, opts({ maxChords: 5, maxHard: 0 })).unrated, 2);
check('6 chords, 2 hard', ids(filterCandidates(all, opts({ maxChords: 6, maxHard: 2 }))), ['easy', 'medium', 'inG', 'inBb']);
check('any number of chords, 0 hard (all nine of "many" are open)', ids(filterCandidates(all, opts({ maxChords: CHORD_LIMIT.max, maxHard: 0 }))), ['easy', 'inG', 'many']);
check('key G only', ids(filterCandidates(all, opts({ keys: ['G'], ...ANY }))), ['inG']);
check('key A# finds the song in Bb', ids(filterCandidates(all, opts({ keys: ['A#'], ...ANY }))), ['inBb']);

// ── Transposing ──
const easyT = filterCandidates(all, opts({ maxChords: 5, maxHard: 0, transpose: true }));
check('transposing lets Bb in', ids(easyT), ['easy', 'inG', 'inBb']);
check('… moved up 2 to C (C F G), nearer than down 3 to G', easyT.moves.get('inBb'), { shift: 2, key: 'C' });
check('down is chosen when it is the nearer move', filterCandidates([inBb], opts({ keys: ['G'], maxChords: 5, maxHard: 0, transpose: true })).moves.get('inBb'), { shift: 9, key: 'G' });
check('… and only that one moved', [...easyT.moves.keys()], ['inBb']);
check('a song that fits is never moved', easyT.moves.has('easy'), false);
check('it reads Bb → G · down 3', moveLabel('Bb', { shift: 9, key: 'G' }), 'Bb → G · down 3');
check('it reads Bb → C · up 2', moveLabel('Bb', easyT.moves.get('inBb')), 'Bb → C · up 2');
check('with no key it reads as a move', moveLabel('', { shift: 2, key: '' }), 'up 2');
const intoC = filterCandidates(all, opts({ keys: ['C'], maxChords: 5, maxHard: 0, transpose: true }));
check('key C: G and Bb songs move into C', ids(intoC), ['easy', 'inG', 'inBb']);
check('… Bb up 2 to C', intoC.moves.get('inBb'), { shift: 2, key: 'C' });
check('… G up 5 to C', intoC.moves.get('inG'), { shift: 5, key: 'C' });
check('transposing never moves a song Cue cannot rate', filterCandidates([words], opts({ keys: ['G'], ...ANY, transpose: true })).songs.length, 0);
check('transposing does not add chords: nine is still nine', ids(filterCandidates([many], opts({ maxChords: 8, maxHard: HARD_LIMIT.max, transpose: true }))), []);

// ── A key for a song that has none ──
check('title key: Danny Boy [F]', keyFromTitle('Danny Boy [F]'), 'F');
check('title key: Delilah [Am]', keyFromTitle('Delilah [Am]'), 'Am');
check('title key: none', keyFromTitle('Daniel'), '');
check('title key: [Intro] is not a key', keyFromTitle('Song [Intro]'), '');
check('chords: C G7 F D G ending on C is C', keyFromChords(['C', 'G7', 'F', 'D', 'G'], 'C'), 'C');
check('chords: G C D7 Em ending on G is G', keyFromChords(['G', 'C', 'D7', 'Em'], 'G'), 'G');
check('chords: Am Dm E7 F ending on Am is Am', keyFromChords(['Am', 'Dm', 'E7', 'F'], 'Am'), 'Am');
check('chords: Bb F Eb C7 ending on F is F', keyFromChords(['F', 'Bb', 'C7', 'Eb'], 'F'), 'F');
check('the last chord is the last bracket, not the last new one', r(song('act', '[C]a [G7]b [F]c [D]d\n[G]all I gotta do is act natura-[C]lly [G7] [C]')).guess, 'C');
const titled = song('Danny Boy [F]', '[C]a [G]b');
titled.metadata.title = 'Danny Boy [F]'; delete titled.metadata.key;
check('own key wins', keyForSong(titled, 'G', r(titled)), { key: 'G', guessed: false });
check('then the title', keyForSong(titled, '', r(titled)), { key: 'F', guessed: true });
const plain = song('plain', '[G]a [C]b [D7]c [G]d'); delete plain.metadata.key;
check('then the chords', keyForSong(plain, '', r(plain)), { key: 'G', guessed: true });
check('no chords, no key', keyForSong(words, '', r(words)), { key: '', guessed: false });

// ── Slider starting points ──
check('beginner starts at 5 chords, 0 hard', defaultLimits('beginner'), { maxChords: 5, maxHard: 0 });
check('intermediate starts at 8 chords, 2 hard', defaultLimits('intermediate'), { maxChords: 8, maxHard: 2 });
check('advanced starts on Any', defaultLimits('advanced'), ANY);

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

// ── Striking songs off ──
check('12 songs get 6 spares', spareCount(12), 6);
check('a short set still gets 3', spareCount(2), 3);
check('a long set gets at most 10', spareCount(40), 10);
const S = (id) => ({ id });
const idsOf = (list) => list.map(s => s.id);
let st = strikeOff([S(1), S(2), S(3)], [S(8), S(9)], 2);
check('a spare takes the struck song\'s place', idsOf(st.picks), [1, 8, 3]);
check('and leaves the spares', idsOf(st.spares), [9]);
check('the spare that came in is named', st.added.id, 8);
st = strikeOff([S(1), S(2), S(3)], [], 1);
check('with no spares the set just gets shorter', idsOf(st.picks), [2, 3]);
check('and nothing came in', st.added, null);
check('a song not in the set changes nothing', idsOf(strikeOff([S(1)], [S(8)], 5).picks), [1]);
const keep = [S(1), S(2), S(3)];
check('Find more keeps the new order', idsOf(keepOrder([S(3), S(7), S(1), S(2), S(8)], keep, 2)), [3, 7, 1, 2, 8]);
check('never more new songs than wanted', idsOf(keepOrder([S(7), S(1), S(8), S(2), S(9), S(3)], keep, 2)), [7, 1, 8, 2, 3]);
check('a kept song the model dropped is not lost', idsOf(keepOrder([S(7), S(1), S(3)], keep, 2)), [1, 2, 3, 7]);
check('no song twice', idsOf(keepOrder([S(7), S(7), S(1), S(2), S(3)], keep, 2)), [7, 1, 2, 3]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
