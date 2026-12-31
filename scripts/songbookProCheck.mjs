// Reading a SongbookPro backup (songbookPro.js), made here with invented songs.
//
// Run: node scripts/songbookProCheck.mjs
import { zipSync, strToU8 } from 'fflate';
import { chordsOver, isOneSet, isSongbookPro, readSongbookPro, songbookProChart, songbookProKey, typedCapo, withCapo } from '../src/utils/songbookPro.js';
import { displaySemitones, flatsForKey, spellingKey, transposeText } from '../src/utils/transpose.js';
import { drawnSongs, keyIn, onSongToCue, sameSongs, songsOf } from '../src/utils/onSong.js';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

check('file names', ['A.SBPBACKUP', 'a.sbp', 'a.backup', 'sbp.txt'].map(isSongbookPro), [true, true, false, false]);

// ---- A chart ---------------------------------------------------------------
check('headings', songbookProChart('\n{c: Verse 1}\n[G]Row the boat\n{comment:Chorus}\n[C]Row'), '[Verse 1]\n[G]Row the boat\n[Chorus]\n[C]Row');
check('a comment that is a chord isn’t made one', songbookProChart('{c: G}\nRow'), 'G\nRow');
check('tab marks go, the tab stays', songbookProChart('{sot}\ne|--0--|\n{eot}\nRow'), 'e|--0--|\nRow');
check('two headings with nothing between', songbookProChart('{c: Intro}\n\n{c: Verse}\nRow'), 'Intro\n\n[Verse]\nRow');
check('a heading at the end', songbookProChart('Row\n{c: Solo}'), 'Row\nSolo');
check('an empty comment', songbookProChart('Row\n{c: }\nBoat'), 'Row\nBoat');
check('words above a line', songbookProChart('[*x2] [G]Row'), '[x2] [G]Row');
check('sharps, odd spaces and line ends', songbookProChart('[F♯m]Row\u00a0on\u2028R&amp;B\r\nend'), '[F#m]Row on\nR&B\nend');
check('nothing', songbookProChart(undefined), '');

// ---- Its key ---------------------------------------------------------------
check('counted from A', [3, 5, 10].map((k) => songbookProKey(k, '')), ['C', 'D', 'G']);
check('a minor song by its own name', songbookProKey(3, '[Am]a [F]b [G]c [Am]d'), 'Am');
check('major at one end stays major', songbookProKey(0, '[A]a [E]b [F#m]c [C#]d [D]e [F#m]f'), 'A');
check('A that nobody set', [songbookProKey(0, 'words'), songbookProKey(0, '[G]a [C]b [D]c [G]d')], ['', '']);
check('A that is A', [songbookProKey(0, '[A]a [D]b [E]c [A]d'), songbookProKey(0, 'words', true)], ['A', 'A']);
check('no key', songbookProKey(-1, '[G]a'), '');

// ---- Its capo, typed into the song -----------------------------------------
check('a line that is only the capo', ['Capo 3\nRow', 'Row\nCAPO: 1st FRET', '(Capo 2)', '[capo 2]', 'Capo II', 'Capo III *', 'Capo on 3rd.'].map(typedCapo), ['3', '1', '2', '2', '2', '3', '3']);
check('one that says more, or isn’t sure', ['capo 2??', 'Capo 3 (Dana)', 'Capo 2nd fret (F#m)', 'Sharon plays in A on capo 5', 'Open or Capo I', 'capo 5 or 6?', 'CAPO: NONE', 'Row'].map(typedCapo), ['', '', '', '', '', '', '', '']);
check('two different ones', typedCapo('Capo 2\nRow\nCapo 4'), '');

// ---- A backup --------------------------------------------------------------
const song = (Id, name, more = {}) => ({ Id, SyncId: `s${Id}`, name, author: '', content: '[G]Row [C]a [G]boat', key: 10, KeyShift: 0, type: 1, Deleted: false, TempoInt: 0, Duration: 0, ...more });
const set = (Id, name, date, ids) => ({ details: { Id, SyncId: `t${Id}`, name, date, Deleted: 0 }, contents: ids.map(([SongId, keyOfset = 0, drawingPathsBackup = null], i) => ({ SongId, keyOfset, drawingPathsBackup, Order: ids.length - i, Deleted: 0 })) });
const file = (songs, sets) => zipSync({
  'dataFile.txt': strToU8(`1.0\n${JSON.stringify({ songs, sets, folders: [] })}`), 'pdf/a.pdf': strToU8('%PDF-1.4 x'),
});
const lib = readSongbookPro(file([
  song(1, ' Red   Boat ', { author: 'The Oars', TempoInt: 93, Duration: 195, KeyShift: 2 }),
  song(2, 'Blue Boat', { drawingPathsBackup: 'EAEaCg0AYoJDFQAAmEI=' }), song(3, 'Gone', { Deleted: true }),
  song(4, 'Page', { type: 2, content: 'a.pdf', key: -1, drawingPathsBackup: 'Ct0BCmTFuPRD' }), song(5, 'Lost page', { type: 2, content: 'b.pdf', key: -1 }),
  song(6, 'Blue Boat'), song(7, 'Capo Boat', { content: 'Capo 2\n[G]Row' }), song(8, 'Moved Boat', { content: 'Capo 2\n[G]Row', KeyShift: 2 }),
], [
  set(1, 'Barn', '2026-01-05T10:00:00', [[2], [1, 5, 'CtUBCmDrnhFE']]), set(2, 'Barn', '2026-03-09T10:00:00', [[1, 5], [3], [4]]), set(3, 'Fair', '2025-07-01T10:00:00', [[1]]), set(4, 'Nothing in it', '2026-04-01T10:00:00', []),
]));
const get = (id) => lib.songs.get(id);
check('songs, less the deleted', [...lib.songs.keys()], ['s1', 's2', 's4', 's5', 's6', 's7', 's8']);
check('what it says of a song', get('s1').chart().metadata, { title: 'Red Boat', artist: 'The Oars', key: 'G', tempo: '93', duration: '3:15' });
check('sets newest first, one name told apart by date', lib.sets.map(s => [s.name, s.items.map(i => i.id), s.missing]),
  [['Barn (Mar 9, 2026)', ['s4', 's1'], 1], ['Barn (Jan 5, 2026)', ['s1', 's2'], 0], ['Fair', ['s1'], 0]]);
check('a set’s key counts from the song’s first one', keyIn(get('s1'), lib.sets.slice(0, 2)), { key: 'C', differ: false });
check('sets that differ: the song’s own', keyIn(get('s1'), lib.sets), { key: 'A', differ: true });
check('as Cue keeps it', onSongToCue(get('s1').chart(), 'A'), { metadata: { title: 'Red Boat', artist: 'The Oars', key: 'G', tempo: '93', duration: '3:15' }, text: '[G]Row [C]a [G]boat', chordStyle: 'brackets', displayKey: 'A' });
check('its capo, and written as it sounds', onSongToCue(get('s7').chart(), 'G'), { metadata: { title: 'Capo Boat', key: 'A', capo: '2' }, text: 'Capo 2\n[A]Row', chordStyle: 'brackets' });
check('no capo for a song moved to another key', get('s8').chart().metadata.capo, undefined);
check('chords shown over, the text left alone', ['[AM-G-F-G]I guess', 'No chords'].map(text => chordsOver(onSongToCue({ metadata: {}, text }))), [{ metadata: {}, text: '[AM-G-F-G]I guess', chordStyle: 'over', previewMode: 'over' }, { metadata: {}, text: 'No chords' }]);
check('songs with drawings: their own, or in a set you chose', [[], [lib.sets[1]]].map(s => drawnSongs(songsOf(lib, [], true), s).map(d => d.title)), [['Page'], ['Page', 'Red Boat']]);
check('PDFs, there and not', [lib.pdf(get('s4'))?.length, lib.pdf(get('s5')), lib.pdf(get('s1'))], [10, null, null]);
check('the same song twice', [...sameSongs(songsOf(lib, [], true))], [['s6', 's2']]);

// ---- What Howard's own test song held (2026-12-31) --------------------------
const full = song(9, 'Capo Test', { SyncId: null, Capo: 2, content: '[G]Row the [C]boat [D]home', Duration: 90, Duration2: 60, timeSig: '3/4', TempoInt: 93, Url: 'https://youtu.be/VVmBNPqrxv8?si=x' });
const mine = (more = {}, itemCapos = [2]) => readSongbookPro(file([{ ...full, ...more }], itemCapos.map((Capo, i) => ({ details: { Id: i, name: '', date: '2026-12-31T18:10:22Z' }, contents: [{ SongId: 9, Order: 0, keyOfset: more.KeyShift || 0, Capo }] }))), 'From the file');
const cue = (l) => { const s = [...l.songs.values()][0]; return withCapo(s, l.sets, c => onSongToCue(c, keyIn(s, l.sets).key)); };
const shows = (c) => transposeText(c.text, displaySemitones(c.metadata, c.displayKey || ''), flatsForKey('auto', spellingKey(c.metadata, c.displayKey || '')));
check('length typed in, time, link', [mine()].map(l => { const { duration, timeSig, youtubeUrl, tempo } = [...l.songs.values()][0].chart().metadata; return [duration, timeSig, /VVmBNPqrxv8/.test(youtubeUrl), tempo]; })[0], ['1:00', '3/4', true, '93']);
check('a link to somewhere else isn’t one', [...mine({ Url: 'https://example.com/a' }).songs.values()][0].chart().metadata.youtubeUrl, undefined);
check('capo setting: sounds in G, shows F', [cue(mine()).metadata.key, cue(mine()).metadata.capo, shows(cue(mine()))], ['G', '2', '[F]Row the [Bb]boat [C]home']);
check('and in another key', shows(cue(mine({ KeyShift: 2 }))), '[G]Row the [C]boat [D]home');
check('the set’s own capo, and sets that differ', [cue(mine({}, [3])).metadata.capo, cue(mine({}, [3, 4])).metadata.capo, cue(mine({}, [0])).metadata.capo], ['3', '2', undefined]);
check('the setting beats a typed one', [cue(mine({ content: 'Capo 4\n[G]Row' })).metadata.capo, cue(mine({ content: 'Capo 4\n[G]Row' })).text], ['2', 'Capo 4\n[G]Row']);
check('a set with no name has the file’s', mine().sets[0].name, 'From the file');
check('no lasting id', [[...mine().songs.values()][0].passing, get('s1').passing], [true, false]);

const shared = (ids) => readSongbookPro(file([song(1, 'A'), song(2, 'B')], [set(1, 'Barn', '2026-01-05', ids)]));
check('one set and nothing else, or not', [isOneSet(shared([[1], [2], [1]])), isOneSet(shared([[1]])), isOneSet(lib)], [true, false, false]);

const refuses = (f) => { try { f(); return false; } catch { return true; } };
check('refuses another zip, and what isn’t one', [refuses(() => readSongbookPro(zipSync({ 'a.txt': strToU8('a') }))), refuses(() => readSongbookPro(strToU8('hello')))], [true, true]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
