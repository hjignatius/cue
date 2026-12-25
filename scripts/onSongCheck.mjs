// Reading OnSong's files: a chart, a set (.onsong), and a library backup
// (onSong.js), whose database is read by sqliteRead.js. The backup here is made
// on the spot by a real SQLite, with invented songs.
//
// Run: node scripts/onSongCheck.mjs
//      node scripts/onSongCheck.mjs some.backup   (lists a real one's sets)
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { zipSync, strToU8 } from 'fflate';
import { columnsOf, openSqlite } from '../src/utils/sqliteRead.js';
import { isOnSong, isOnSongBackup, keyIn, onSongSet, onSongToCue, readOnSongBackup, readOnSongChart, readOnSongText, sameSongs, songsOf } from '../src/utils/onSong.js';

if (process.argv[2]) {
  const lib = readOnSongBackup(readFileSync(process.argv[2]));
  for (const s of lib.sets) console.log(`${s.name} | ${s.items.length} songs | ${s.missing} gone`);
  console.log(`${lib.songs.size} songs`);
  process.exit(0);
}

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

// ---- A chart ---------------------------------------------------------------
const one = readOnSongChart('Red Boat\r\nThe Oars\r\nKey: F#m\r\nTempo:93\r\nTime: 3/4\r\nCapo: 0\r\nCopyright: 1901\r\n\r\nVerse:\r\n   F#m      A\r\nRow the red boat\r\n\r\n\r\n>\r\n');
check('header', one.metadata, { title: 'Red Boat', artist: 'The Oars', key: 'F#m', tempo: '93', timeSig: '3/4' });
check('body, less what became metadata', one.text, 'Copyright: 1901\n\nVerse:\n   F#m      A\nRow the red boat');
const bare = readOnSongChart('Red Boat\n\n      G    C\nRow the red boat');
check('no artist', bare.metadata, { title: 'Red Boat' });
check('a first line keeps its indent, which places its chords', bare.text, '      G    C\nRow the red boat');
check('no artist, straight into a section', readOnSongChart('Red Boat\nIntro:\nC').metadata, { title: 'Red Boat' });
check('the blank form’s artist is not one', readOnSongChart('Red Boat\nArtist Name\nKey: D\n\nD').metadata, { title: 'Red Boat', key: 'D' });
check('a key it can’t read stays in the song', readOnSongChart('Red Boat\nThe Oars\nKey: D or E\n\nD').text, 'Key: D or E\n\nD');
check('ChordPro', readOnSongChart('{t:Red Boat}\n{st:The Oars}\n{key:G}\n[G]Row').metadata, { title: 'Red Boat', artist: 'The Oars', key: 'G' });
check('known title: a first line that isn’t it stays', readOnSongChart('Sung low\n[G]Row', { title: 'Red Boat', artist: '' }).text, 'Sung low\n[G]Row');
check('a > in the song is left', readOnSongChart('Red Boat\n\nC > Bb\nRow\n>loud\nRow').text, 'C > Bb\nRow\n>loud\nRow');
check('empty', readOnSongChart('').text, '');

// ---- As Cue keeps it -------------------------------------------------------
const plain = onSongToCue({ metadata: { title: 'A', key: 'F#m' }, text: 'F#m   A\nRow the boat' }, 'Em');
check('shown in OnSong’s key, the chart as typed', [plain.displayKey, plain.text, plain.chordStyle], ['Em', 'F#m   A\nRow the boat', 'over']);
check('the same key asks for nothing', 'displayKey' in onSongToCue({ metadata: { key: 'G' }, text: '[G]a' }, 'G'), false);
check('no key, nothing to move from', 'displayKey' in onSongToCue({ metadata: {}, text: '[G]a' }, 'A'), false);
const capo = onSongToCue({ metadata: { key: 'D', capo: '1' }, text: 'D     G\nRow the boat' }, 'D');
check('capo: kept as it sounds', [capo.metadata.key, capo.metadata.capo, capo.text, 'displayKey' in capo], ['Eb', '1', '[Eb]Row th[Ab]e boat', false]);
check('capo and another key', onSongToCue({ metadata: { key: 'D', capo: '1' }, text: '[D]Row' }, 'C').displayKey, 'Db');

// ---- A set file ------------------------------------------------------------
const charts = readOnSongText('One\nA\nKey:C\n\nC\nla\n\n>\n---\nTwo\nB\n\nG\nla\n---\nThree\n\n---\n\nstill three\n');
check('songs of a set', charts.map(c => c.metadata.title), ['One', 'Two', 'Three']);
check('a rule inside a song', charts[2].text, '---\n\nstill three');
check('one song is one', readOnSongText('One\nA\n\nC\nla\n').length, 1);
const asSet = onSongSet(charts, 'Jam');
check('as a library', [asSet.sets[0].name, asSet.sets[0].items.length, songsOf(asSet, asSet.sets).map(s => s.title)], ['Jam', 3, ['One', 'Two', 'Three']]);

// ---- A backup --------------------------------------------------------------
check('column names', columnsOf('CREATE TABLE [T] (ID varchar NOT NULL PRIMARY KEY, "key" varchar, n DECIMAL(4,2) DEFAULT 1, [a b] int, UNIQUE (ID), PRIMARY KEY (ID))'), ['ID', 'key', 'n', 'a b']);
const { DatabaseSync } = await import('node:sqlite');
const dir = mkdtempSync(join(tmpdir(), 'onsong-'));
let zip, dbBytes;
const LONG = `Long One\nThe Oars\n\n${'[C]Row the red boat, [G7]né\n'.repeat(900)}`;      // several overflow pages
try {
  const path = join(dir, 'a.sqlite3');
  const db = new DatabaseSync(path);
  db.exec(`CREATE TABLE Song (ID varchar NOT NULL PRIMARY KEY, title varchar, byline varchar, content varchar, "key" varchar, usefile boolean, filepath varchar, transposedKey varchar, capo integer, duration integer, deleted boolean DEFAULT 0);
    CREATE TABLE [SongSet] (ID varchar PRIMARY KEY, title varchar, created date, orderMethod varchar);
    CREATE TABLE [Collection] (ID varchar, name varchar);
    CREATE TABLE [CollectionSong] (collectionID varchar, songID varchar, orderIndex integer);
    CREATE TABLE SongSetItem (setID varchar, songID varchar, orderIndex integer, transposedKey varchar);`);
  const song = db.prepare('INSERT INTO Song (ID,title,byline,content,"key",usefile,filepath,transposedKey,capo,duration,deleted) VALUES (?,?,?,?,?,?,?,?,?,?,?)');
  song.run('old', 'Old Row', null, 'Old Row', null, 0, null, null, null, null, 0);
  db.exec('ALTER TABLE Song ADD COLUMN notes varchar');
  song.run('s1', 'Red Boat', 'The Oars', 'Red Boat\nThe Oars\nKey: C\n\n[C]Row', 'C', 0, 'Red.txt', 'G', 0, 151, 0);
  song.run('s2', 'Long One', 'The Oars', LONG, 'C', null, null, 'C', null, 98.6, 0);
  song.run('s3', 'Sheet', '', 'Sheet', null, 1, 'Shéet.pdf', null, null, null, 0);
  song.run('s4', 'Lost Sheet', '', '', null, 1, 'Lost.pdf', null, null, null, 0);
  song.run('s5', 'Binned', '', 'x', null, 0, null, null, null, null, 1);
  song.run('s6', 'Red Boat', 'the oars', 'Red Boat\nThe Oars\nKey: C\n\n[C]Row\n', 'C', 0, null, 'D', 0, null, 0);
  song.run('s7', 'A Photo', '', '', null, 1, 'a.jpg', null, null, null, 0);
  db.prepare('UPDATE Song SET notes=? WHERE ID=?').run('{"tempo":104,"timeSignature":"6/8"}', 's1');
  db.prepare('UPDATE Song SET notes=? WHERE ID=?').run('<plist><dict><key>tempo</key><integer>88</integer></dict></plist>', 's2');
  for (let i = 0; i < 600; i++) song.run(`f${i}`, `Filler ${i}`, '', `Filler ${i}\n\n[C]la`, 'C', 0, null, 'C', 0, null, 0);     // a tree of pages
  const set = db.prepare('INSERT INTO SongSet VALUES (?,?,?,?)');
  set.run('a', 'First Jam', 1460880979.7, 'orderIndex');
  set.run('b', 'Second Jam', 1778549687.6, 'title');
  const item = db.prepare('INSERT INTO SongSetItem VALUES (?,?,?,?)');
  item.run('a', 's2', 1, 'C'); item.run('a', 's1', 0, 'A'); item.run('a', 'gone', 2, null); item.run('a', 's5', 3, null);
  item.run('b', 's1', 0, 'F'); item.run('b', 's3', 1, null); item.run('b', 's6', 2, 'D');
  db.exec(`INSERT INTO Collection VALUES ('k1','Winter'),('k2','Boats'),('k3','Empty');
    INSERT INTO CollectionSong VALUES ('k2','s2',0),('k2','s1',0),('k2','s5',0),('k1','s1',0);`);
  db.close();
  dbBytes = readFileSync(path);
  zip = zipSync({ 'OnSong.sqlite3': new Uint8Array(dbBytes), ['Shéet.pdf'.normalize('NFD')]: strToU8('%PDF-sheet'), 'OnSong.preferences': strToU8('no') });
} finally { rmSync(dir, { recursive: true, force: true }); }

const lib = readOnSongBackup(zip);
const get = (id) => lib.songs.get(id);
check('every song but the deleted', [lib.songs.size, lib.songs.has('s5')], [607, false]);
check('a tree of pages, in order', [...lib.songs.keys()].slice(-600).every((id, i) => id === `f${i}` && get(id).title === `Filler ${i}`), true);
check('a row that overflows its page, whole', get('s2').content === LONG, true);
check('settings in JSON', get('s1').chart().metadata, { title: 'Red Boat', artist: 'The Oars', key: 'C', tempo: '104', timeSig: '6/8', duration: '2:31' });
check('settings in a property list', get('s2').chart().metadata, { title: 'Long One', artist: 'The Oars', key: 'C', tempo: '88', duration: '1:39' });
check('kinds', ['s1', 's3', 's7'].map(id => get(id).kind), ['text', 'pdf', 'other']);
check('a PDF, whichever way its é is written', Buffer.from(lib.pdf(get('s3'))).toString(), '%PDF-sheet');
check('a PDF that isn’t there', [lib.pdf(get('s4')), lib.pdf(get('s1'))], [null, null]);
check('sets, newest first', lib.sets.map(s => [s.name, s.byTitle, s.missing, s.items.map(i => i.id)]), [['Second Jam', true, 0, ['s1', 's3', 's6']], ['First Jam', false, 2, ['s1', 's2']]]);
check('the key it has in the one set', keyIn(get('s1'), [lib.sets[1]]), { key: 'A', differ: false });
check('sets that differ: the song’s own', keyIn(get('s1'), lib.sets), { key: 'G', differ: true });
check('in no set: the song’s own', keyIn(get('s1'), []), { key: 'G', differ: false });
check('songs of two sets, each once', songsOf(lib, lib.sets).map(s => s.id), ['s1', 's3', 's6', 's2']);
check('books by name, without the deleted or the empty', lib.books.map(b => [b.name, b.items.map(i => i.id)]), [['Boats', ['s2', 's1']], ['Winter', ['s1']]]);
check('a set and a book, each song once', songsOf(lib, [lib.sets[1], ...lib.books]).map(s => s.id), ['s1', 's2']);
check('a set file has no books', asSet.books, []);
check('every song', songsOf(lib, [], true).length, 607);
check('the same song twice', [...sameSongs([get('s1'), get('s6'), get('s2')])], [['s6', 's1']]);

const refuses = (f) => { try { f(); return false; } catch { return true; } };
check('refuses another zip', refuses(() => readOnSongBackup(zipSync({ 'a.txt': strToU8('a') }))), true);
check('refuses what isn’t a zip', refuses(() => readOnSongBackup(strToU8('hello'))), true);
check('refuses another file as a database', refuses(() => openSqlite(strToU8('x'.repeat(200)))), true);
check('refuses a database cut short', refuses(() => openSqlite(new Uint8Array(dbBytes.subarray(0, 40000))).rows('Song')), true);
check('file names', ['a.ONSONG', 'a.backup', 'a.cho', 'a.json'].map(n => [isOnSong(n), isOnSongBackup(n)]), [[true, false], [false, true], [false, false], [false, false]]);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
