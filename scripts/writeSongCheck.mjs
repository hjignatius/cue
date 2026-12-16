// Write a song: the parts Cue does itself around the one AI call.
//
// The request each way in asks for, reading the reply, moving it into the key
// the player chose, and checking that "My words" kept every word. The AI half
// (lib/ai.js writeSong) is not exercised here.
//
// Run: node scripts/writeSongCheck.mjs
const {
  MODES, TUNES, WRITE_KEYS, missing, expectedSections, buildRequest, parseReply, intoKey,
  wordsOf, sameWords, toSong, chordsIn, instrumentWord,
} = await import('../src/utils/writeSong.js');

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const has = (label, text, bit) => check(label, String(text).includes(bit), true);
const hasNot = (label, text, bit) => check(label, String(text).includes(bit), false);

// ── The choices ──
check('three ways in', MODES.map(m => m.id), ['tune', 'write', 'chords']);
check('a good list of tunes', TUNES.length >= 20, true);
for (const t of ['Happy Birthday', 'You Are My Sunshine', 'Goodnight Irene', 'This Land'])
  check(`no copyrighted tune: ${t}`, TUNES.some(x => x.startsWith(t)), false);
check('instrument words', ['ukulele_gcea', 'baritone_dgbe', 'guitar', 'none'].map(instrumentWord),
  ['ukulele', 'baritone ukulele', 'guitar', 'ukulele']);

// ── Enough to go on ──
const base = { mode: 'tune', tune: TUNES[0], about: 'Marge turns 80', key: '', chords: 'easy', verses: 3, chorus: false, length: 'full', lyrics: '', style: '', title: '' };
check('a tune with a subject is enough', missing(base), '');
check('a tune needs a tune', missing({ ...base, tune: '' }), 'Choose a tune.');
check('a made-up tune is not on the list', missing({ ...base, tune: 'Yesterday' }), 'Choose a tune.');
check('a new song needs a subject', missing({ ...base, mode: 'write', about: '  ' }), 'Say what the song is about.');
check('my words needs words', missing({ ...base, mode: 'chords', about: '' }), 'Paste or type your words first.');
check('and that is all it needs', missing({ ...base, mode: 'chords', about: '', lyrics: 'some words' }), '');

check('sections expected: tune verses', expectedSections(base), 3);
check('tune verses and a chorus', expectedSections({ ...base, chorus: true }), 4);
check('a short new song', expectedSections({ ...base, mode: 'write', length: 'short' }), 3);
check('my words: one per block', expectedSections({ ...base, mode: 'chords', lyrics: 'a\nb\n\nc\n\n\nd' }), 3);

// ── The request ──
const tune = buildRequest({ ...base, key: 'G' }, { instrument: 'ukulele' });
has('tune: names the tune in the chart', tune.system, '(To the tune of Oh My Darling, Clementine)');
has('tune: entirely new words', tune.system, 'ENTIRELY NEW words');
has('tune: fits the syllables', tune.system, 'same syllables per line');
has('tune: in the key asked for', tune.system, 'key of G');
has('tune: easy chords on the instrument', tune.system, 'easy chords on ukulele');
has('tune: three verses', tune.system, 'Write 3 verses.');
has('tune: the subject goes in the message', tune.user, 'Marge turns 80');
hasNot('tune: no chorus unless asked', tune.system, 'chorus to the tune');
has('tune with chorus', buildRequest({ ...base, chorus: true }).system, 'only the line "# Chorus"');
has('no key: an easy one for the instrument', buildRequest(base, { instrument: 'guitar' }).system, 'G, C, D, A or E');
has('any chords: no limit of five', buildRequest({ ...base, chords: 'any' }).system, 'whatever chords suit');
has('a key not offered is ignored', buildRequest({ ...base, key: 'Q#' }).system, 'Choose a key');
has('a title given is used', buildRequest({ ...base, title: 'Marge at 80' }).system, 'The title is "Marge at 80"');

const write = buildRequest({ ...base, mode: 'write', length: 'short', style: 'folk waltz' });
has('write: original', write.system, 'never borrow lines');
has('write: no artist imitation', write.system, 'do not imitate any particular artist');
has('write: short shape', write.system, 'two verses and a chorus');
has('write: style goes in the message', write.user, 'folk waltz');

const lyrics = 'Down by the harbour\nthe gulls are crying\n\nChorus:\nOh my love';
const chords = buildRequest({ ...base, mode: 'chords', lyrics });
has('chords: every word kept', chords.system, 'keep EVERY word exactly as given');
has('chords: repeats written out', chords.system, 'write it out twice');
has('chords: the words go in the message', chords.user, 'the gulls are crying');
check('chords: nothing about a subject', chords.user.includes("What it's about"), false);
check('every way asks for the same reply shape', [tune, write, chords].every(r => r.system.includes('TITLE: <title>') && r.system.includes('---')), true);

// ── The reply ──
const reply = `TITLE: Marge at Eighty
KEY: G major
TIME: 3/4
TEMPO: 104 bpm
STRUM: D DU DU
---
(To the tune of Oh My Darling, Clementine)

# Verse 1
In her [G]garden, by the [G]roses,
lived our [G]Marge for eighty [D7]years`;
const parsed = parseReply(reply);
check('title', parsed.title, 'Marge at Eighty');
check('key read as a key', parsed.key, 'G');
check('time signature', parsed.timeSig, '3/4');
check('tempo, the number only', parsed.tempo, '104');
check('strum', parsed.strum, 'D DU DU');
check('the chart starts after the line', parsed.text.split('\n')[0], '(To the tune of Oh My Darling, Clementine)');
check('a code fence is tolerated', parseReply('```\n' + reply + '\n```')?.title, 'Marge at Eighty');
check('E minor is Em', parseReply(reply.replace('G major', 'E minor'))?.key, 'Em');
check('a time Cue does not know is dropped', parseReply(reply.replace('3/4', '11/4'))?.timeSig, '');
check('a silly tempo is dropped', parseReply(reply.replace('104 bpm', '900'))?.tempo, '');
// Forgiving about the shape (Howard, 2026-12-16: "came back incomplete").
const noLine = parseReply(reply.replace('---\n', ''));
check('no --- line: the chart starts at the tune line', noLine?.text.split('\n')[0], '(To the tune of Oh My Darling, Clementine)');
check('no --- line: the header is still read', [noLine?.title, noLine?.key, noLine?.timeSig], ['Marge at Eighty', 'G', '3/4']);
const bold = parseReply(reply.replace('TITLE:', '**TITLE:**').replace('KEY:', '**Key:**').replace('---', '***'));
check('bolded header names and a *** line', [bold?.title, bold?.key, bold?.text.startsWith('(To the tune')], ['Marge at Eighty', 'G', true]);
const bare = parseReply('TITLE: Bare\nKEY: C\n\n[C]Just a [G7]line');
check('no line and no sections: starts at the first chord line', [bare?.title, bare?.text], ['Bare', '[C]Just a [G7]line']);
check('starts at a section when there is no line', parseReply('TITLE: S\n# Verse 1\n[C]la')?.text, '# Verse 1\n[C]la');
check('a header with nothing after it is no song', parseReply('TITLE: X\nKEY: C\nTIME: 4/4'), null);
check('nothing is no song', parseReply(''), null);
check('no chords is no song', parseReply('TITLE: X\n---\njust words'), null);

// ── The key ──
const inF = intoKey({ ...parsed, key: 'G' }, 'F');
check('moved down to F', inF.key, 'F');
check('by ten semitones up', inF.moved, 10);
has('chords moved, spelled for F', inF.text, '[C7]');
has('G became F', inF.text, '[F]garden');
check('already in the key: untouched', intoKey(parsed, 'G'), { ...parsed, moved: 0 });
check('no key asked: untouched', intoKey(parsed, '').text, parsed.text);
check('minor asked of a major song: not forced', intoKey(parsed, 'Am').moved, 0);
check('an unreadable key from the model: the asked key, chords left', intoKey({ ...parsed, key: '' }, 'C').key, 'C');
check('Bb from A', intoKey({ key: 'A', text: '[A]a [E7]b' }, 'Bb').text, '[Bb]a [F7]b');

// ── My words ──
const lyr = 'Down by the harbour,\nthe gulls are crying\n\nChorus:\nOh my love';
const good = '# Verse 1\n[C]Down by the [F]harbour,\nthe [G]gulls are crying\n\n# Chorus\n[Am]Oh my [F]love';
check('the same words come back', sameWords(lyr, good), { same: true, firstDifference: '' });
check('a changed word is caught', sameWords(lyr, good.replace('gulls', 'birds')), { same: false, firstDifference: 'gulls' });
check('a dropped word is caught', sameWords(lyr, good.replace('Oh my', 'my')).same, false);
check('an added word is caught', sameWords(lyr, good + ' tonight').same, false);
check('a repeat replaced by a label is caught', sameWords(`${lyr}\n\nOh my love`, `${good}\n\n# Chorus`).same, false);
check('curly and straight apostrophes are one', sameWords("don't go", '[C]don’t [G]go').same, true);
check('labels and directives are not words', wordsOf('{c: soft}\n[Verse 2]\n# Bridge\n[G]la'), ['la']);

// ── The song ──
const song = toSong(parsed, base);
check('title from the reply', song.metadata.title, 'Marge at Eighty');
check('the title asked for wins', toSong(parsed, { ...base, title: 'Happy 80th' }).metadata.title, 'Happy 80th');
check('metadata', [song.metadata.key, song.metadata.timeSig, song.metadata.tempo, song.metadata.artist], ['G', '3/4', '104', '']);
check('strum on the first line', song.text.split('\n')[0], '(Strum: D DU DU)');
check('no strum, no line', toSong({ ...parsed, strum: '' }, base).text.startsWith('(To the tune'), true);
check('4/4 when the reply gave none', toSong({ ...parsed, timeSig: '' }, base).metadata.timeSig, '4/4');
check('chords in order of use', chordsIn(parsed.text), ['G', 'D7']);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
