// Splitting a songbook PDF into songs.
//
// The pages here are built by hand in the shape pdfText's linesFromItems gives
// back, from what the first real book ("DUS modified.pdf") measured: 16pt
// titles, 12pt lyrics, a 10pt footer on every page. Each case is one of the
// ways a book can be laid out.
//
// Run: node scripts/songbookCheck.mjs
import { splitSongbook, roundBracketChords, titleWorthy, headerFields, chartFromPages, readSongbook, bookHeads, bookLook, pagesLike, withoutDiagramText } from '../src/utils/songbook.js';
import { tidySong, bookReport, sheetInfo, sheetChart, sheetsReport, reportLines, pageTitle, pickerStart, songsFromMarks, isBook, pageChances, pickedCharts, sheetPickerStart, stepWords, overPages, chartSongs, switchChart, songsMatching, pagesMatching, songAround, songsFound, onlyThese, tapMark, setMark, songsToKeep, chartScore, pageDoubts } from '../src/utils/bookReport.js';
import { contentsEntries, songMarks } from '../src/utils/contentsLinks.js';
import { printedCapo, nameWithoutCapo } from '../src/utils/printedCapo.js';
import { openBook } from '../src/utils/pdfCut.js';
import { linesFromItems } from '../src/utils/pdfText.js';
import { PDFDocument } from 'pdf-lib';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

// One page from a list of [text, height?, gapBefore?]. y runs down the page.
function page(rows, links = []) {
  let y = 741;
  const lines = rows.map(([text, height = 12, gap = 15], i) => {
    if (i) y -= gap;
    return { text, x: 36, y, height, gapBefore: i ? gap : 0 };
  });
  return { lines, links };
}
const T = (text) => [text, 16];
const FOOT = (date = 'August 11, 2026') => [`Table of Contents Updated: ${date}`, 10, 60];
const VERSE = ['[C] All I want for [F] Christmas', 'Is my [G7] two front [C] teeth', 'Gee, if I could [D7] only have'];

// ---- 1. one song a page, the DUS layout ---------------------------------------
const book = [
  page([T('All I Want for Christmas'), ['by Donald Yetter Gardner'], ['https://www.youtube.com/watch?v=WI02_UJ1C6I'],
        ['INTRO: [C] //// ////', 12, 30], [VERSE[0], 12, 30], [VERSE[1]], [VERSE[2]], FOOT()]),
  page([T('Auld Lang Syne'), ['By: Robbie Burns'], ['INTRO: [G] ///', 12, 30], ['[D7] Should [G] auld acquaintance'], FOOT('August 9, 2026')]),
  page([T('Chipmunk Song'), ['by Ross Bagdasarian Sr.'], ['The Chipmunk Song'], ['¾ time', 12, 30], ['[C] Christmas, Christmas [G7] time is near'], FOOT('August11, 2026')],
       [{ url: 'https://www.google.com/search?q=chipmunks', top: 715, bottom: 705 }]),
  page([T('Mele Kalikimaka'), ['By R. Alex Anderson', 12, 28], ['http://au.youtube.com/watch?v=rdGnBt7Txy8'], ['INTRO: [C] ////', 12, 30], FOOT()]),
];
const songs = splitSongbook(book);
check('four songs', songs.map(s => s.title), ['All I Want for Christmas', 'Auld Lang Syne', 'Chipmunk Song', 'Mele Kalikimaka']);
check('writers, with "by" / "By:" taken off', songs.map(s => s.artist), ['Donald Yetter Gardner', 'Robbie Burns', 'Ross Bagdasarian Sr.', 'R. Alex Anderson']);
check('video from a printed link', songs[0].youtubeUrl, 'https://www.youtube.com/watch?v=WI02_UJ1C6I');
check('a regional YouTube host comes back as www', songs[3].youtubeUrl, 'https://www.youtube.com/watch?v=rdGnBt7Txy8');
check('a link that is not a video sets nothing', songs[2].youtubeUrl, '');
check('the chart, with its blank lines put back', songs[0].text, `INTRO: [C] //// ////\n\n${VERSE.join('\n')}`);
check('the footer is gone, whatever its date', songs.some(s => /Table of Contents|Updated/.test(s.text)), false);
check('a link caption is not a lyric', songs[2].text.includes('The Chipmunk Song'), false);
check('a note under the writer stays in the chart', songs[2].text.startsWith('¾ time'), true);
check('pages recorded', songs.map(s => [s.firstPage, s.lastPage]), [[1, 1], [2, 2], [3, 3], [4, 4]]);

// ---- 2. every line that survives is the PDF's own line --------------------------
const source = new Set(book.flatMap(p => p.lines.map(l => l.text)));
check('no line is invented or altered', songs.every(s => s.text.split('\n').every(l => l === '' || source.has(l))), true);

// ---- 3. a song over two pages, two songs on one ---------------------------------
const turn = splitSongbook([
  page([T('Long Song'), ['Traditional'], [VERSE[0], 12, 30], [VERSE[1]], FOOT()]),
  page([['[F] Second page, same [C] song'], ['And [G7] on it [C] goes'], FOOT()]),
  page([T('Short One'), ['by Someone'], ['[G] One [D7] line', 12, 30], T('Short Two'), ['by Someone Else'], ['[C] Another [G7] line', 12, 30], FOOT()]),
  page([T('Last'), ['[C] End', 12, 30], FOOT()]),
]);
check('the second page joins the song it continues', turn.map(s => s.title), ['Long Song', 'Short One', 'Short Two', 'Last']);
check('…with the page turn read as a blank line', turn[0].text, `${VERSE[0]}\n${VERSE[1]}\n\n[F] Second page, same [C] song\nAnd [G7] on it [C] goes`);
check('…and both pages recorded', [turn[0].firstPage, turn[0].lastPage], [1, 2]);
check('two songs on one page split at the second title', [turn[1].text, turn[2].text], ['[G] One [D7] line', '[C] Another [G7] line']);
check('a bare name under the title is the writer', turn[0].artist, 'Traditional');
check('a chord line under the title is not a writer', [turn[3].artist, turn[3].text], ['', '[C] End']);

// ---- 4. titles and writers in their other shapes ---------------------------------
const odd = splitSongbook([
  page([['My Songbook', 20], ['Compiled 2026'], FOOT()]),                                    // a cover
  page([T('A Title So Long'), T('It Wraps'), ['Written by: Benjamin Hanby (1865) www.example.ca'], ['[G] Up on the [C] housetop', 12, 30], FOOT()]),
  page([T('Rudolph'), ['(Single strum)', 12, 139], ['You know [Dm] Dasher', 12, 15], FOOT()]),
  page([T('Grinch'), ['Albert Hague / Theodor S. Geisel https://www.youtube.com/watch?v=moF9ZXsPKGI'], ['[Gm] Mean one', 12, 30], FOOT()],
       [{ url: 'https://www.youtube.com/watch?v=moF9ZXsPKGI', top: 730, bottom: 722 }]),
]);
check('a cover page before the first song is skipped', odd[0].title, 'A Title So Long It Wraps');
check('"Written by:" and a web address come off the writer', odd[0].artist, 'Benjamin Hanby (1865)');
check('a song with a picture under its title has no writer', [odd[1].artist, odd[1].text], ['', '(Single strum)\nYou know [Dm] Dasher']);
check('writer and video on one line', [odd[2].artist, odd[2].youtubeUrl], ['Albert Hague / Theodor S. Geisel', 'https://www.youtube.com/watch?v=moF9ZXsPKGI']);

// ---- 5. what is NOT furniture ------------------------------------------------------
const chorus = '[C] Jingle bells, [F] jingle bells';
const rep = splitSongbook([
  page([T('One'), [chorus, 12, 30], [chorus], [chorus], FOOT()]),
  page([T('Two'), ['[G] Merry Christmas', 12, 30], FOOT()]),
  page([T('Three'), ['[G] Merry Christmas', 12, 30], FOOT()]),
  page([T('Four'), ['[D] Something else', 12, 30], FOOT()]),
  page([T('Five'), ['[A] And more', 12, 30], FOOT()]),
]);
check('a chorus repeated within one song stays', rep[0].text.split('\n').length, 3);
check('a line in two songs of five stays', rep[1].text, '[G] Merry Christmas');
const labels = splitSongbook([1, 2, 3, 4].map(n => page([T(`Song ${n}`), ['INTRO: [C] ////', 12, 30], ['CHORUS', 12, 30], ['[F] words', 12, 15], FOOT()])));
check('a CHORUS label in every song stays', labels.every(s => s.text.includes('CHORUS')), true);
check('an INTRO line in every song stays', labels.every(s => s.text.startsWith('INTRO: [C] ////')), true);
check('…while the footer still goes', labels.some(s => /Updated/.test(s.text)), false);
const marks = splitSongbook([
  page([T('Strums'), ['//// ////', 12, 30], ['['], ['[C] words'], ['12', 10, 60]]),
  page([T('Numbers'), ['[G] words', 12, 30], ['- 13 -', 10, 60]]),
  page([T('More'), ['[D] words', 12, 30], ['Page 14', 10, 60]]),
]);
check('strum marks and a stray bracket are not page numbers', marks[0].text, '//// ////\n[\n[C] words');
check('a time signature under the title is not a writer',
  splitSongbook([page([T('Waltz'), ['¾ time'], ['[C] words', 12, 30]])])[0].artist, '');
check('page numbers go', [marks[1].text, marks[2].text], ['[G] words', '[D] words']);

// ---- 6. a book with no title type ----------------------------------------------------
const plain = splitSongbook([
  page([['[C] First song [G] line'], ['[F] more']]),
  page([['Second Song'], ['[G] words']]),
]);
check('one song a page, titled from its first line', plain.map(s => s.title), ['First song line', 'Second Song']);
check('empty input', splitSongbook([]), []);

// ---- 7. a book with bookmarks ----------------------------------------------------------
// The big books: gathered from many sources, so each song is set in its own
// size — the Delmarvalous "500 Miles" has a 16pt title over 16pt lyrics, which
// by type size alone ran every song into one title. Jim's pages open with a
// date line and a contents link above the title; his header is "artist:… writer:…".
const HEAD = [['Date Created - Jul-22 ,2026', 10], ['Go To Contents', 10]];
const big = [
  page([['Cover page'], ['Put together by Jim']]),
  page([['Ukulele Songbook Table of Contents'], ['500 Miles ......... 3'], ['900 Miles ......... 4']]),
  page([...HEAD, ['500 Miles', 16, 30], ['By: Peter Paul and Mary', 16], [VERSE[0], 16, 30], [VERSE[1], 16], ['Page 3 of 9', 10, 60]]),
  page([...HEAD, ['900 Miles', 16, 30], ['artist:Wham , writer:Dan Lindfors', 14], [VERSE[1], 14, 30], [VERSE[2], 14], ['Page 4 of 9', 10, 60]]),
  page([...HEAD, ['[F] Second page of [C] 900', 14, 30], ['[G] and on', 14], ['Page 5 of 9', 10, 60]]),
  page([...HEAD, ['Christmas Song, The', 18, 30], ['artist: writer:Traditional', 12], ['[G] Chestnuts', 12, 30],
        ['Banks Of The Ohio [D]', 18, 40], ['[D] I asked my love', 12, 30], ['Page 6 of 9', 10, 60]]),
  page([...HEAD, ['Que Sera Sera', 16, 30], ['By: Jay Livingston and Ray Evans', 12], ['Page 7 of 9', 10, 600]]),
  page([...HEAD, ['Last Song', 16, 30], ['[C] The end', 12, 30], ['Page 8 of 9', 10, 60]]),
  page([...HEAD, ['Lyric Only', 16, 30], ['[C] More end', 12, 30], ['Page 9 of 9', 10, 60]]),
];
const bm = splitSongbook(big, [
  { title: 'Ukulele Songbook Table of Contents', page: 2, top: 763 },
  { title: '500 Miles', page: 3, top: 763 },
  { title: '900 Miles', page: 4, top: null },
  { title: 'Christmas Song, The', page: 6, top: null },
  { title: 'Banks Of The Ohio [D]', page: 6, top: null },
  { title: 'Que Sera Sera', page: 7, top: 763 },
  { title: 'Last Song', page: 8, top: null },
  { title: 'Lyric Only', page: 9, top: null },
]);
check('bookmarks: one song each, wherever the type size', bm.map(s => s.title),
  ['Ukulele Songbook Table of Contents', '500 Miles', '900 Miles', 'Christmas Song, The', 'Banks Of The Ohio [D]', 'Que Sera Sera', 'Last Song', 'Lyric Only']);
check('…a title the size of its lyrics is still taken off the chart', bm[1].text, `${VERSE[0]}\n${VERSE[1]}`);
check('…a song over a page turn stays whole', [bm[2].text, bm[2].firstPage, bm[2].lastPage], [`${VERSE[1]}\n${VERSE[2]}\n\n[F] Second page of [C] 900\n[G] and on`, 4, 5]);
check('…the heading above a title joins neither song', bm.some(s => /Date Created|Go To Contents/.test(s.text)), false);
check('…two songs on one page split at the second title', [bm[3].text, bm[4].text], ['[G] Chestnuts', '[D] I asked my love']);
check('…a title with its key in it is found', bm[4].text.includes('Banks'), false);
check('artist: field, stray comma gone; writer: when there is no artist', [bm[2].artist, bm[3].artist], ['Wham', 'Traditional']);
check('"By:" still read under a bookmarked title', bm[1].artist, 'Peter Paul and Mary');
check('a contents page is flagged as no chords', [bm[0].noChords, bm[1].noChords], [true, false]);
check('a song whose chart is a picture is kept, flagged', [bm[5].pictureOnly, bm[5].text, bm[5].artist], [true, '', 'Jay Livingston and Ray Evans']);
check('the cover, before the first bookmark, is no song', bm.some(s => /Cover/.test(s.text)), false);
const bmSource = new Set(big.flatMap(p => p.lines.map(l => l.text)));
check('bookmarks: no line is invented or altered', bm.every(s => s.text.split('\n').every(l => l === '' || bmSource.has(l))), true);

// A book bookmarked by chapter only is not split by its bookmarks: one mark for
// every few dozen pages would make songs dozens of pages long.
const chapters = splitSongbook(book, [{ title: 'Christmas', page: 1, top: null }]);
check('chapter bookmarks alone fall back to title type', chapters.map(s => s.title),
  ['All I Want for Christmas', 'Auld Lang Syne', 'Chipmunk Song', 'Mele Kalikimaka']);
check('a bookmark to a page the book no longer has is ignored',
  splitSongbook(book, [{ title: 'Gone', page: 99, top: null }]).length, 4);


// ---- 8. the book report: tidying titles ---------------------------------------
// Measured on 36 songbooks found online (2026-10-29).
const t = (title, artist = '') => { const r = tidySong({ title, artist }); return [r.title, r.artist, r.key]; };
check('version number dropped', t('Ripple - v7d'), ['Ripple', '', '']);
check('…with "web" after it', t('Blue Hawaii - v5a  web'), ['Blue Hawaii', '', '']);
check('…but a title ending in a digit keeps it', t('9 to 5'), ['9 to 5', '', '']);
check('"(Key of C)" moves to the key', t('Aloha Week Hula (Key of C)- v4b'), ['Aloha Week Hula', '', 'C']);
check('Moselele: difficulty dropped, the artist after it kept', t('Shake It Off Difficulty = a Taylor Swift'), ['Shake It Off', 'Taylor Swift', '']);
check('"Song – Artist" splits', t('Video Killed the Radio Star – The Buggles*'), ['Video Killed the Radio Star', 'The Buggles', '']);
check('…and "Song—Artist"', t('Merry Xmas Everybody—Slade'), ['Merry Xmas Everybody', 'Slade', '']);
check('…but a hyphenated title stays whole', t('Brown-Eyed Girl'), ['Brown-Eyed Girl', '', '']);
check('…and an arrangement note is not an artist', t('Proud Mary - shorter'), ['Proud Mary - shorter', '', '']);
check('…and a song with an artist already keeps its title', t('Ob-La-Di – Ob-La-Da', 'The Beatles'), ['Ob-La-Di – Ob-La-Da', 'The Beatles', '']);
check('a year after the writer goes, a bracket stays closed',
  [t('X', 'Jack Pitman (~ 1950)')[1], t('X', 'Reg Presley (the Troggs 1967)')[1], t('X', 'Meredith Wilson ,')[1]],
  ['Jack Pitman', 'Reg Presley (the Troggs 1967)', 'Meredith Wilson']);
check('a list of chord names is not an artist', t('X', 'Am F C G E7')[1], '');
check('", Key of D" at the end moves to the key', [t('OVER THE RIVER, Key of D'), t('LITTLE DRUMMER BOY,.Key of G'), t('The Key of Life')],
  [['OVER THE RIVER', '', 'D'], ['LITTLE DRUMMER BOY', '', 'G'], ['The Key of Life', '', '']]);
check('"[G]" at the end of a title moves to the key', [t('Desperado [G]'), t('Ghost Riders in the Sky [Am]'), t("Don't Fence Me In [ G ]")],
  [['Desperado', '', 'G'], ['Ghost Riders in the Sky', '', 'Am'], ["Don't Fence Me In", '', 'G']]);
check('…but not a chord inside the title, nor a bracket that is all there is', [t('Love [C] Me Do'), t('[G]')],
  [['Love [C] Me Do', '', ''], ['[G]', '', '']]);

// The Cowboy Songs book (2026-12-12): the key in brackets after the title, and
// the chord diagrams' names, in small type, run together under it as "CD7".
const cowboy = [
  page([T('Cattle Call'), ['CD7', 8], ['https://www.youtube.com/watch?v=iK2A0mca5dc'], ['[C] The cattle are prowling the [F] coyotes are howling', 12, 30], ['Way [G7] out where the doggies [C] bawl']]),
  page([T('Desperado [G]'), ['A7Am', 8], ['Cover - https://www.youtube.com/watch?v=Rfq2u37SaFQ'], ['Despe-[G]rado [G7] why don’t you [C] come to your [Cm] senses', 12, 30], ['You’ve been [G] out ridin’ [Em] fences']]),
  page([T('Don’t Fence Me In [G]'), ['Am7C', 8], ['Cole Porter, Roy Rodgers - https://www.youtube.com/watch?v=WLoYFvbR0XY'], ['[G] Wildcat [G7] Willy looking [G] mighty pale', 12, 30], ['Was standing by the sheriff’s [Am7] side']]),
  page([T('Ghost Riders in the Sky [Am]'), ['AmC', 8], ['Marty Robbins'], ['[Am] An old cowpoke went riding out', 12, 30], ['Upon a [C] ridge he rested']]),
];
const cowboySongs = splitSongbook(cowboy);
check('a title with its key in brackets starts a song', cowboySongs.map(s => s.title),
  ['Cattle Call', 'Desperado [G]', 'Don’t Fence Me In [G]', 'Ghost Riders in the Sky [Am]']);
const cowboyReport = bookReport(cowboy);
check('…and the report takes the key out of it', cowboyReport.songs.map(s => [s.title, s.key]),
  [['Cattle Call', ''], ['Desperado', 'G'], ['Don’t Fence Me In', 'G'], ['Ghost Riders in the Sky', 'Am']]);
check('diagram names run together are not the artist; the line under them is', cowboySongs.map(s => s.artist), ['', '', 'Cole Porter, Roy Rodgers', 'Marty Robbins']);
check('"Cover - " before a video is not an artist', cowboySongs[1].artist, '');
const desperado = chartFromPages([cowboy[1]], 'Desperado');
check('a chart from a page whose title has a key in it leaves the title out', [desperado.text.includes('Desperado [G]'), desperado.text.includes('Despe-[G]rado')], [false, true]);
check('…nor part of the chart', cowboySongs.some(s => /^(?:CD7|A7Am|Am7C|AmC)$/m.test(s.text)), false);
check('…with a slash chord or a second shape among them', splitSongbook([
  page([T('All My Loving [C]'), ['AmAm/C', 8], ['The Beatles: https://www.youtube.com/watch?v=uXdGOYo_fsE'], ['[NC] Close your [Dm] eyes', 12, 30], ['To-[C]morrow I\u2019ll [Am] miss you']]),
  page([T('God Only Knows'), ['Am-altAm/C', 8], ['The Beach Boys'], ['[D] I may not always [A] love you', 12, 30], ['But [Bm] long as']]),
]).map(s => s.artist), ['The Beatles', 'The Beach Boys']);
check('the picker starts a song on every page', pickerStart(cowboyReport, cowboy).marks, ['start', 'start', 'start', 'start']);
check('…titled without the key, the key beside it', [2, 4].map(p => { const x = pickerStart(cowboyReport, cowboy).titles[p]; return [x.title, x.key]; }),
  [['Desperado', 'G'], ['Ghost Riders in the Sky', 'Am']]);
check('a band in small type under a title is still the artist', splitSongbook([
  page([T('Dancing Queen'), ['ABBA', 8], ['[A] You can dance', 12, 30], ['[D] You can jive']]),
  page([T('Highway to Hell'), ['AC/DC', 8], ['[A] Living easy', 12, 30], ['[D] Living free']]),
  page([T('The Look of Love'), ['ABC', 8], ['[A] When your world', 12, 30], ['[D] is full of strange']]),
]).map(s => s.artist), ['ABBA', 'AC/DC', 'ABC']);
check('a short title in capitals is still a title', splitSongbook([
  page([T('BAD'), ['by Michael Jackson'], ['[Am] Your butt is mine', 12, 30], ['Gonna [C] tell you right']]),
  page([T('ACE'), ['by Somebody'], ['[G] Ace of spades', 12, 30], ['[D] the ace']]),
]).map(s => s.title), ['BAD', 'ACE']);
check('diagram names larger than the lyrics, run together, stay (a title is never dropped)', splitSongbook([
  page([['CD', 16], ['[C] A line', 12, 30], ['[G] Another']]),
]).some(s => s.title === 'CD' || s.text.includes('CD')), true);
// A lyric line ending on a chord is a chord before the title, however it ends.
const late = chartFromPages([page([['Way out where the doggies [C]'], ['Big Title', 16, 30], ['by Someone'], ['[G] the song goes on', 12, 30], ['and [C] on']])]);
check('…so a title found under it is a guess, and every line is kept', late.text.split('\n')[0], 'Way out where the doggies [C]');
check('a key before an article moved to the end', t('Hard Days Night [C], A'), ['Hard Days Night, A', '', 'C']);

// ---- A book's look (bookLook, pagesLike) --------------------------------------
// Ken Walker's layout: a 17pt title, tiny diagram names, a YouTube link, 14pt
// lyrics. One song's title ("Money") set barely larger than its page of tab.
const yt = (id) => `https://www.youtube.com/watch?v=${id}`;
const kw = (title, id, size = 17) => page([[title, size], ['A7 Am', 8], [yt(id), 12], ['[C] One line of the song', 14, 30], ['and [G] another line', 14]]);
const kwMore = () => page([['[F] more of the song', 14], ['and [C] on it goes', 14]]);
const kwBook = [
  kw('Across The Universe', 'a1'), kwMore(), kw('All Together Now', 'a2'), kw('Blackbird', 'a3'), kwMore(),
  kw('Dear Prudence', 'a4'), kw('Eleanor Rigby', 'a5'), kw('Girl', 'a6'), kwMore(),
  page([['Money', 15.3], ['A7B7', 7.5], [yt('m1'), 11], ['T A B', 13], ['[A7] The best things in life are free', 13, 30], ['but you can [D] give them', 13]]),
  kw('Michelle', 'a7'), kw('Penny Lane', 'a8'),
];
const kwRead = readSongbook(kwBook);
check('a song whose title is barely larger than its page starts by the book’s look', kwRead.songs.map(s => s.title),
  ['Across The Universe', 'All Together Now', 'Blackbird', 'Dear Prudence', 'Eleanor Rigby', 'Girl', 'Money', 'Michelle', 'Penny Lane']);
check('…and says so', kwRead.songs.filter(s => s.byLook).map(s => s.title), ['Money']);
check('…with its video, as any song', kwRead.songs.find(s => s.title === 'Money').youtubeUrl, yt('m1'));
check('…and the report counts it', bookReport(kwBook).byLook, 1);
check('the book’s look: diagram names and a link under a title of its size', (({ look, size }) => [look, size])(bookLook(kwBook, [])
  ?? bookLook(kwBook, kwRead.songs.map(s => ({ ...s, lines: [{ text: '[C] x' }] })))), [['link', 'labels'], 17]);
// A link on every page still leaves a look when only song starts have the
// diagram names under the title…
const withLink = (pg) => ({ ...pg, lines: [...pg.lines.slice(0, 1), { ...pg.lines[0], text: yt('zQ9xLp'), height: 12, y: pg.lines[0].y - 14 }, ...pg.lines.slice(1)] });
check('a link on every page, names only on starts: still a look', readSongbook(kwBook.map((pg, i) => (pg.lines[0].text.startsWith('[') ? withLink(pg) : pg))).songs.filter(s => s.byLook).map(s => s.title), ['Money']);
// …but a book whose middle pages begin with the whole look has none to go on.
const withAll = (pg) => ({ ...pg, lines: [...pg.lines.slice(0, 1), { ...pg.lines[0], text: 'A7 Am', height: 8, y: pg.lines[0].y - 10 }, { ...pg.lines[0], text: yt('zQ9xLp'), height: 12, y: pg.lines[0].y - 24 }, ...pg.lines.slice(1)] });
check('middles that begin like starts: no look', readSongbook(kwBook.map(pg => (pg.lines[0].text.startsWith('[') ? withAll(pg) : pg))).songs.some(s => s.byLook), false);
// A middle page that opens on a chorus label in about the titles' size (too
// small for title type alone), then the link, is not a song.
const chorusBook = kwBook.map((pg, i) => (i === 1 ? page([['CHORUS', 16], ['A7 Am', 8], [yt('c'), 12], ['[F] la la', 14, 30], ['[C] la', 14]]) : pg));
check('a section label in title type is never a title by the look', readSongbook(chorusBook).songs.some(s => /CHORUS/.test(s.title)), false);
// Without the look (no links, no diagram names), nothing is started by it.
const plainBook = kwBook.map(pg => ({ ...pg, lines: pg.lines.filter(l => !/youtube|^A7 ?Am$|^A7B7$/.test(l.text)) }));
check('no look, no songs found by it', readSongbook(plainBook).songs.some(s => s.byLook), false);

// pagesLike: you make page p a new song; pages that begin like it are offered.
const heads = bookHeads(kwBook);
const likeMarks = ['start', 'same', 'same', 'same', 'same', 'start', 'start', 'start', 'same', 'same', 'start', 'start'];
check('pages that begin like the one you made a new song', pagesLike(heads, 3, likeMarks), [4]);
check('…not a page in the middle of a song', pagesLike(heads, 2, likeMarks), []);
check('…not a page that begins at another size (Money)', pagesLike(heads, 3, likeMarks).includes(10), false);
check('…and nothing from a page that could not be a title', pagesLike(heads, 9, likeMarks), []);

// A Same song page's first line, set a little larger than its lyrics, is
// offered as its title only if it reads as one (Jim's Ukulele Songbook).
const headOf = (first) => bookHeads([page([[first, 13.3], ['[C] a line of the [G] song', 11.4, 20], ['and [F] on it [C] goes', 11.4]])])[0];
check('a first line that reads as a title is one', ['Hickory Dickory Dock', 'Sing a Song of Six Pence', 'L.O.V.E.', 'Help!'].map(t => headOf(t).titleCase), [true, true, true, true]);
check('a sentence, a note or a label is not', ['And then we had another drink, before we sat to eat.', 'A couple of extra verses not on the YouTube', 'Key change', 'Spoken:'].map(t => headOf(t).titleCase && headOf(t).worthy), [false, false, false, false]);

// ---- Chord diagrams' text (withoutDiagramText) ------------------------------
// Text runs as pdf.js gives them. Ken Walker's layout: 14pt lyrics, diagram
// names at 8.3pt and finger numbers at 5.3pt in a column at the right.
const dRun = (str, x, y, h, w = str.length * h * 0.5) => ({ str, transform: [1, 0, 0, 1, x, y], width: w, height: h });
const kwItems = [
  dRun('El Paso', 36, 810, 16.8),
  dRun('A7', 511, 769.4, 8.3, 9.5), dRun('D', 568.6, 769.4, 8.3, 4.5),
  dRun('Marty Robbins:https://www.youtube.com/watch?v=R-y3DB0wLh4', 36, 765.6, 11.9, 300),
  dRun('1', 508.8, 749.2, 5.3, 2.9), dRun('1', 551.3, 739.6, 5.3, 2.9), dRun('1', 563.5, 739.6, 5.3, 2.9), dRun('1', 575.8, 739.6, 5.3, 2.9),
  dRun('[D] Out in the West Texas [Em] town of El Paso', 36, 724.4, 14, 280),
  dRun('[A7] I fell in love with a Mexican [D] girl', 36, 707.9, 14, 260),
  dRun('As [C] I was a-[F]walkin\' one [G7] mornin\' for [C] pleasure', 36, 690.6, 14, 330),
  dRun('3', 563.5, 690.6, 5.3, 2.9),
  dRun('Let me straddle my old saddle', 36, 674.1, 14, 200),
  dRun('E7', 511.3, 674.1, 8.3, 9.5), dRun('F', 568.6, 674.1, 8.3, 4.5),
  dRun('Am-alt', 501.4, 650, 8.3, 29.3), dRun('2', 520, 630, 5.3, 2.9), dRun('3', 540, 630, 5.3, 2.9),
  dRun('CHORUS', 36, 655, 7.6, 40),
];
const kwBare = withoutDiagramText(kwItems);
check('diagram names and finger numbers come out of the lines', linesFromItems(kwBare.items).map(l => l.text), [
  'El Paso', 'Marty Robbins:https://www.youtube.com/watch?v=R-y3DB0wLh4',
  '[D] Out in the West Texas [Em] town of El Paso', '[A7] I fell in love with a Mexican [D] girl',
  "As [C] I was a-[F]walkin' one [G7] mornin' for [C] pleasure", 'Let me straddle my old saddle', 'CHORUS']);
check('…and where the names were is kept', kwBare.names.length, 5);
const kwPage = { lines: linesFromItems(kwBare.items), links: [], diagrams: kwBare.names };
// Each page its own song: lines on every page are the book's furniture.
const kwTitles = ['El Paso', 'Big Iron', 'Rawhide', 'Cool Water'];
const kwWriters = ['Marty Robbins', 'Johnny Cash', 'Frankie Laine', 'Sons of the Pioneers'];
const kwAs = (n) => ({ ...kwPage, lines: kwPage.lines.map(l => ({ ...l, text: l.text.replace(/^El Paso$/, kwTitles[n - 1]).replace('Marty Robbins', kwWriters[n - 1]).replace('West Texas', `West Texas ${kwTitles[n - 1]}`) })) });
const kwSongs = readSongbook([kwAs(1), kwAs(2), kwAs(3), kwAs(4)]).songs;
check('the writer across the diagrams’ gap is still the writer', kwSongs.map(x => x.artist), kwWriters);
check('…and stays out of the chart', chartFromPages([kwPage], 'El Paso').text.split('\n')[0], '[D] Out in the West Texas [Em] town of El Paso');
check('…as the picker makes it too', pickedCharts([kwPage], [{ title: 'El Paso', pages: [1] }])[0].text.split('\n')[0], '[D] Out in the West Texas [Em] town of El Paso');
const unrestricted = { ...kwPage, lines: kwPage.lines.map(l => (l.text.startsWith('Marty') ? { ...l, text: 'unrestricted:https://www.youtube.com/watch?v=R4ZE4arxJwc' } : l)) };
const unAs = (n) => ({ ...unrestricted, lines: unrestricted.lines.map(l => ({ ...l, text: l.text.replace(/^El Paso$/, kwTitles[n - 1]).replace('West Texas', `West Texas ${kwTitles[n - 1]}`) })) });
const unSongs = readSongbook([unAs(1), unAs(2), unAs(3)]).songs;
check('a caption over a video, “unrestricted:”, is no writer', [unSongs.map(x => x.title), unSongs.map(x => x.artist)], [kwTitles.slice(0, 3), ['', '', '']]);
// A small capital that runs on into its word is part of it: "By: Jim Messina".
const byItems = [dRun('Thinking of You', 28.8, 748.2, 16), dRun('B', 28.8, 735.5, 10, 6.7), dRun('y', 35.5, 735.5, 10, 5), dRun(': Jim Messina', 40.5, 735.5, 10, 60),
  dRun('[D] Thinking of you', 28.8, 700, 15, 120), dRun('[G] all the time', 28.8, 680, 15, 100), dRun('1', 500, 720, 5, 3), dRun('2', 520, 720, 5, 3), dRun('G', 505, 730, 8, 5)];
check('a small capital touching its word stays', linesFromItems(withoutDiagramText(byItems).items)[1].text, 'By: Jim Messina');
// Small chord names with no finger numbers are a chart's own: a chord row
// over tab. And a tab's fret numbers, touching its dashes, are no fingers.
const tabItems = [dRun('[G] Here comes the [C] sun', 28.8, 700, 15, 200), dRun('[D7] du du du', 28.8, 680, 15, 100),
  dRun('G', 40, 660, 10, 6), dRun('C', 80, 660, 10, 6), dRun('D7', 120, 660, 10, 12),
  dRun('A|-', 28.8, 645, 10, 15), dRun('2', 43.8, 645, 10, 5), dRun('--', 48.8, 645, 10, 10), dRun('0', 58.8, 645, 10, 5), dRun('--', 63.8, 645, 10, 10)];
check('chord names over tab, and its fret numbers, stay', linesFromItems(withoutDiagramText(tabItems).items).map(l => l.text), ['[G] Here comes the [C] sun', '[D7] du du du', 'GCD7', 'A|-2--0--']);
// A contents page has no chords to measure by: its page numbers stay.
const contentsItems = [dRun('Contents', 36, 800, 18), dRun('El Paso', 36, 760, 12, 60), dRun('14', 300, 760, 6, 8), dRun('Rawhide', 36, 740, 12, 60), dRun('30', 300, 740, 6, 8), dRun('G', 320, 740, 6, 4)];
check('a page with no chords keeps everything', withoutDiagramText(contentsItems).items.length, contentsItems.length);

check('a cover page is no song', tidySong({ title: 'HOLIDAY SONGS, Cover Page' }).noChords, true);
check('ukulele sizes stuck to a title go', t('Bye Bye LoveSopranoBaritone'), ['Bye Bye Love', '', '']);
check('a contents page is no song', tidySong({ title: 'Ukulele Songbook Table of Contents' }).noChords, true);

// ---- 9. round brackets --------------------------------------------------------
const roundPage = () => page([['(Am) She leads a (G) lonely life'], ['Oh (x4) whey (Bb C7)'], ['(C) (Dm7) (G7/B)'], ['and (F#m) more (Bbmaj7) words'], ['the (A) end (Dsus4) here']]);
const rb = roundBracketChords([roundPage(), roundPage(), roundPage(), roundPage()]);
check('a book of (G) chords becomes [G]', [rb.converted, rb.pages[0].lines.map(l => l.text)], [true,
  ['[Am] She leads a [G] lonely life', 'Oh (x4) whey (Bb C7)', '[C] [Dm7] [G7/B]', 'and [F#m] more [Bbmaj7] words', 'the [A] end [Dsus4] here']]);
const strayPage = () => page([['Sing it (G) again'], ['and once (Am) more'], ['[C] the rest is square']]);
check('…but a stray bracket or two is left alone', roundBracketChords([...book, strayPage()]).converted, false);
check('…and a square-bracket book is left alone', roundBracketChords(book).converted, false);
// TUSC: "Yellow" in [G], "Faith" in (C). The book as a whole doesn't qualify,
// so each page is decided on its own.
const mixed = roundBracketChords([...book, roundPage()]);
check('a mixed book converts its round pages only', [mixed.converted, mixed.mixed, mixed.pages[0] === book[0], mixed.pages[4].lines[0].text],
  [true, true, true, '[Am] She leads a [G] lonely life']);

// ---- 10. verdicts -------------------------------------------------------------
check('a good book looks right', [bookReport(book).verdict, bookReport(book).kind, bookReport(book).how], ['ok', 'square', 'titles']);
const pictures = Array.from({ length: 15 }, () => page([['12']]));
check('pages of pictures can’t be split', [bookReport(pictures).verdict, bookReport(pictures).kind], ['cant', 'pictures']);
const overPage = (title) => page([T(title), ['C        G       Am'], ['Some lyric words here'], ['F        C'], ['More of the words now']]);
const over = bookReport([overPage('One'), overPage('Two'), overPage('Three'), overPage('Four')]);
check('chords above the lyrics can’t be split yet', [over.verdict, over.kind], ['cant', 'over']);
check('…and a book that can’t be split says no more than its reason', reportLines(over), []);
const verses = () => Array.from({ length: 4 }, () => page([[VERSE[0]], [VERSE[1]]]));
const runTogether = bookReport([book[0], ...verses(), book[1], ...verses()]);
check('songs many pages long: check the list', [runTogether.verdict, /run together/.test(runTogether.reasons.join(' '))], ['check', true]);
check('the report says it in order', reportLines(bookReport(book), 2), [
  'Charts with chords in [square brackets].',
  'Cue found 4 songs by the large title at the top of each.',
  'They come in as charts you can edit and transpose.',
  '2 are already in your library and left unticked.',
]);

// ---- 12. titles no bigger than the lyrics: the "by" line ----------------------
// Brighton: a header on every page, the title in the lyric size with "by …"
// under it or beside it, and chord diagrams whose names are the largest type.
const BRIGHTON_HEAD = ['Brighton Ukulele Sundays – Songbook', 12];
const DIAGRAM = (name) => [name, 20, 2];
const brighton = bookReport([
  page([BRIGHTON_HEAD, ['Here Comes The Sun'], ['by George Harrison, 1969'], DIAGRAM('Cmaj7'), ['[G] Here comes the sun'], ['[Cmaj7] Here comes the [A7] sun'], ['22/04/2009 5', 11, 300]]),
  page([BRIGHTON_HEAD, ['Mister Sandman by Pat Ballard, 1954'], DIAGRAM('C7+5'), ['[C7]Mister [F]Sandman'], ['[A7]Make him the cutest'], ['22/04/2009 6', 11, 300]]),
  page([BRIGHTON_HEAD, ['[D7]Sandman, I’m so alone'], ['Don’t have [G7]nobody'], ['22/04/2009 7', 11, 300]]),
  page([BRIGHTON_HEAD, ['Dance Tonight'], ['By Paul McCartney'], ['Recorded by Paul McCartney, 2007'], DIAGRAM('Dsus4'), ['[G] Everybody gonna dance tonight'], ['22/04/2009 8', 11, 300]]),
]);
check('a "by" line under the title finds the song', [brighton.how, brighton.verdict], ['bylines', 'ok']);
check('…titles and writers, from either layout', brighton.songs.map(s => [s.title, s.artist, s.firstPage, s.lastPage]), [
  ['Here Comes The Sun', 'George Harrison', 1, 1],
  ['Mister Sandman', 'Pat Ballard', 2, 3],
  ['Dance Tonight', 'Paul McCartney', 4, 4],
]);
check('…and neither the diagram names nor a second credit get into the chart',
  brighton.songs.some(s => /^(?:Cmaj7|C7\+5|Dsus4)$|Recorded by/m.test(s.text)), false);
check('the report says how', reportLines(brighton)[1], 'Cue found 3 songs by the title and “by …” line at the top of each.');
const subtitled = bookReport([
  page([BRIGHTON_HEAD, ['Dance Tonight'], ['by Paul McCartney'], ['[G] Everybody gonna dance tonight'], ['22/04/2009 8', 11, 300]]),
  page([BRIGHTON_HEAD, ['Everybody’s Talkin’'], ['(Theme from Midnight Cowboy) by Harry Nilsson'], ['[F] Everybody’s [Am] talking at me'], ['22/04/2009 9', 11, 300]]),
  page([BRIGHTON_HEAD, ['Do Re Mi'], ['from the Sound of Music (sung by Julie Andrews)'], ['[C] Doe, a deer'], ['22/04/2009 10', 11, 300]]),
  page([BRIGHTON_HEAD, ['L-O-V-E'], ['Words & Music by Milt Gabler & Bert Kaempfert'], ['Recorded by Nat "King" Cole, 1964'], ['[G] L is for the [Am] way'], ['22/04/2009 11', 11, 300]]),
  page([BRIGHTON_HEAD, ['Sweet Georgia Brown Words by A. Ken Casey'], ['[A7] No gal made has got a shade'], ['22/04/2009 12', 11, 300]]),
]);
check('…a title’s second line, and credits in any case', subtitled.songs.map(s => [s.title, s.artist]), [
  ['Dance Tonight', 'Paul McCartney'], ['Everybody’s Talkin’ (Theme from Midnight Cowboy)', 'Harry Nilsson'],
  ['Do Re Mi', 'Julie Andrews'], ['L-O-V-E', 'Milt Gabler & Bert Kaempfert'], ['Sweet Georgia Brown', 'A. Ken Casey']]);

// A chord name or a lone letter in large type is no title; TUSC runs a song's
// name down its margin one 48pt capital at a time.
const margin = splitSongbook([
  page([T('Yellow'), ['[G]Look at the stars'], ['L', 48], ['Look how they shine for [D]you'], ['C#m', 20], ['And everything you [C]do']]),
  page([T('Faith'), ['Well I guess it would be [C] nice']]),
]);
check('lone letters and chord names are not titles', margin.map(s => s.title), ['Yellow', 'Faith']);

// A "by" line in title type straight under its title is the writer…
const lady = splitSongbook([
  page([T('Mellow Yellow'), ['[C]I’m just mad about [F]Saffron']]),
  page([['"Ukulele Lady"', 23], ['by Richard Whiting and Gus Kahn', 28], ['[F]I used to linger'], ['on Hona[Db7]lu[C7]lu [F]bay']]),
  page([T('Faith'), ['by George Michael', 20], ['Well I guess it would be [C] nice']]),
]);
check('a big "by" line is the writer of the line above it', lady.map(s => [s.title, s.artist]),
  [['Mellow Yellow', ''], ['"Ukulele Lady"', 'Richard Whiting and Gus Kahn'], ['Faith', 'George Michael']]);
check('…but a song can be called "By Your Hand"', splitSongbook([
  page([T('Faith'), ['Well I guess it would be [C] nice'], T('By Your Hand'), ['[G] By your hand']]),
]).map(s => s.title), ['Faith', 'By Your Hand']);

// ---- 13. the book's habits ---------------------------------------------------
// Moogly: "Spirit In The Sky-Norman Greenbaum", and the page number run into
// the title, "Father Figure — George Michael24", on the PDF's 26th page.
const moogly = (titles) => titles.map((title, i) => page([['' + (i + 1), 10], T(title), ['(A)When I die and they (D)lay me to rest'], ['Gonna (E)go to the place that’s the (A)best']]));
const habit = bookReport([page([['Moogly’s Songbook', 30]]), ...moogly(['Spirit In The Sky-Norman Greenbaum', 'Red Red Wine-UB40',
  'Brown-Eyed Girl', 'Seasons In The Sun-Terry Jacks', 'Father Figure — George Michael5'])]);
check('a bare-hyphen artist splits in a book that does it', habit.songs.map(s => [s.title, s.artist]), [
  ['Spirit In The Sky', 'Norman Greenbaum'], ['Red Red Wine', 'UB40'], ['Brown-Eyed Girl', ''],
  ['Seasons In The Sun', 'Terry Jacks'], ['Father Figure', 'George Michael']]);
check('…but not in a book where it is rare', bookReport(moogly(['A Hard Rain’s A-Gonna Fall', 'Hound Dog-Shake Rattle and Roll',
  'Bye Bye Blackbird-Side by Side', ...Array.from({ length: 30 }, (_, i) => `Tune ${'abcdefghijklmnopqrstuvwxyzABCD'[i]}x`)])).songs[0].title, 'A Hard Rain’s A-Gonna Fall');
check('a page number keeps a band’s digits', tidySong({ title: 'Harder To Breathe', artist: 'Maroon 5' }, { printedPage: 12 }).artist, 'Maroon 5');
const tusc = bookReport(moogly(['People are Strange (The Doors)', 'JAMMIN’ (Bob Marley)', 'I Wanna Be Like You (from The Jungle Book)',
  'Love Me Like You (Magic Numbers)', '"Pennies From Heaven"']));
check('an artist in brackets, in a book that does it', tusc.songs.map(s => [s.title, s.artist]), [
  ['People are Strange', 'The Doors'], ['JAMMIN’', 'Bob Marley'], ['I Wanna Be Like You (from The Jungle Book)', ''],
  ['Love Me Like You', 'Magic Numbers'], ['Pennies From Heaven', '']]);

// One song much longer than the rest has swallowed the ones after it, even
// when the average is fine.
const swallowed = bookReport([...moogly(['Yellow', 'Hello', 'Imagine', 'Jolene', 'Respect', 'Wonderwall']), ...verses(), page([['more words [C] here']])]);
check('one song running long: check the list', [swallowed.verdict, swallowed.reasons.join(' ')],
  ['check', '1 song runs longer than 4 pages — “Wonderwall” is 6 — so songs after it may have run together.']);

// ---- 11. a sheet from a batch of separate PDFs --------------------------------
// Farmers Market: a 24pt title, the writer under it, chord diagrams drawn in a
// symbol font at 80pt, then the chart with chords above the lyrics.
const sheet = [page([['Ain’t She Sweet?', 24], ['by Milton Ager and Jack Yellen (1927)', 10], ['CLH a KN%df', 80],
  ['Intro: C . E7 . | A7 . A7+5 |', 14], ['C . C#dim7 . | Dm . G7', 14], ['Ain’t she sweet? See her com-in’ down the street', 14]])];
const info = sheetInfo(sheet, [], "Ain't She Sweet - v2d.pdf");
check('a sheet’s title and writer come off the page', [info.title, info.artist, info.fromPage], ['Ain’t She Sweet?', 'Milton Ager and Jack Yellen', true]);
const noted = sheetInfo(sheet, [], "z Ain't She Sweet - shorter - (key of C) - v5.pdf");
check('…the file name adds its note and key, not its sort prefix or version', [noted.title, noted.key], ['Ain’t She Sweet? (shorter)', 'C']);
const untitled = sheetInfo([page([['ripple chart', 12], ['[G] words', 12]])], [], 'Ripple - v7d.pdf');
check('…and with no title on the page, the file name is the title', [untitled.title, untitled.fromPage], ['Ripple', false]);
check('a batch of sheets looks right when titles were read', sheetsReport([info, noted]).verdict, 'ok');
check('…and says to check when many were not', sheetsReport([info, untitled]).verdict, 'check');
check('a long PDF is a book, not a sheet', sheetInfo(Array.from({ length: 13 }, () => sheet[0]), [], 'x.pdf'), null);

// The same sheet as a chart, once its chords above the lyrics are in them
// (chordsAbove.js), for Library Import's "Load as text".
const readSheet = [page([['Ain’t She Sweet?', 24], ['by Milton Ager and Jack Yellen (1927)', 10],
  ['[C]Ain’t she [C#dim7]sweet? See her [Dm]com-in’ down the [G7]street', 14], ['Now I [C]ask you [E7]very confidentially', 14]])];
const asChart = sheetChart(readSheet, "Ain't She Sweet - v2d.pdf");
check('a sheet that reads as a chart comes as one, its title and writer off the page and out of the text',
  asChart && [asChart.title, asChart.artist, asChart.text],
  ['Ain’t She Sweet?', 'Milton Ager and Jack Yellen', '[C]Ain’t she [C#dim7]sweet? See her [Dm]com-in’ down the [G7]street\nNow I [C]ask you [E7]very confidentially']);
check('…a sheet with its chords still over the lyrics is a page', sheetChart(sheet, "Ain't She Sweet - v2d.pdf"), null);
const chartLine = (sheets) => reportLines(sheetsReport(sheets))[2];
check('a batch says how many of its sheets come in as charts',
  [chartLine([info, { ...noted, chart: asChart }]), chartLine([{ ...info, chart: asChart }, { ...noted, chart: asChart }]), chartLine([info, noted])],
  ['Cue can read 1 of them as a chart you can edit and transpose. The rest come in as PDF pages, exactly as printed.',
    'Cue can read every one as a chart, so they come in as charts you can edit and transpose.',
    'They come in as PDF pages, exactly as printed.']);
check('…as is a book', sheetChart(Array.from({ length: 13 }, () => readSheet[0]), 'x.pdf'), null);
const web = sheetChart([page([['There’s a [D]man in the funny papers we all know', 12], ['He [D]lives way back a [A7]long time ago', 12]])],
  'Alley-Oop | Audio & Ukulele Chords | By Doctor Uke.pdf');
check('a chord website’s file name: the song is the part before the bar', web?.title, 'Alley-Oop');
const uke = sheetChart([page([['ALLEY OOP-D. Frazier', 16], ['4/4 1…2…1234', 12], ['There’s a [D]man in the funny papers we all know', 12], ['He [D]lives way back a [A7]long time ago', 12]])],
  'Alley-Oop | Audio & Ukulele Chords | By Doctor Uke.pdf');
check('…its page’s title, set in capitals with the writer glued on, gives the writer and keeps the file’s spelling',
  uke && [uke.title, uke.artist, uke.text.split('\n')[0]], ['Alley-Oop', 'D. Frazier', '4/4 1…2…1234']);
// "April Come She Will", printed from Safari: the browser's own header and
// footer round it, and an intro in bars under the title.
const april = sheetChart([page([['April Come She Will | Audio & Ukulele Chords | By Doctor Uke 10/30/26, 6:50 PM', 8],
  ['APRIL COME SHE WILL-Paul Simon', 16], ['Intro: | D | G D | (X3) | A7 | D | Dsus D | D | Dsus D |', 14],
  ['[D]A - [D]pril [Dsus]come she [D]will', 12], ['[Em]When streams are [Bm]ripe and [C]swelled with [Bm]rain', 12],
  ['https://www.doctoruke.com/_player/aprilcomeshewill.html Page 1 of 1', 8], ['[G]May, [A]she will [D]stay', 12]])],
  'April Come She Will | Audio & Ukulele Chords | By Doctor Uke.pdf');
check('an intro in bars under a sheet’s title is not a second song’s title',
  april && [april.title, april.artist, april.text.split('\n')[0]], ['April Come She Will', 'Paul Simon', 'Intro: | D | G D | (X3) | A7 | D | Dsus D | D | Dsus D |']);
check('…and what the browser printed round the page is not in the chart', april && /https|6:50/.test(april.text), false);
check('a line of chords to play is never a title; a song named for one still is',
  ['Intro: | D | G D | (X3) | A7 |', 'Outro: C G (x2)', 'Solo', 'Break Up', 'Tag, You’re It'].map(titleWorthy), [false, false, true, true, true]);
check('…nor is one whose chords were drawn as diagrams, leaving only its bars',
  ['Intro: | | | (X3) | | |', 'Outro: ( ) (X3)'].map(titleWorthy), [false, false]);

// Most of Doctor Uke's PDFs have the song twice: with chord diagrams over the
// words (drawings — no chord names in the text), then with the names over them.
const twice = [
  page([['APRIL COME SHE WILL-Paul Simon', 16], ['Intro: | | | (X3) | | |', 14], ['A - pril come she will', 12], ['When streams are ripe and swelled with rain', 12]]),
  page([['p.2. April Come She Will', 12], ['Au - gust, die she must', 12], ['The autumn winds blow chilly and cold', 12]]),
  page([['APRIL COME SHE WILL-Paul Simon', 16], ['Intro: | D | G D | (X3) | A7 |', 14],
    ['[D]A - [D]pril [Dsus]come she [D]will', 12], ['[Em]When streams are [Bm]ripe and [C]swelled with [Bm]rain', 12], ['[D]Au - [D]gust, [Dsus]die she [D]must', 12]]),
];
const twiceName = 'April Come She Will | Audio & Ukulele Chords | By Doctor Uke.pdf';
const both = sheetChart(twice, twiceName);
check('a song printed twice is one sheet, not a book', isBook(bookReport(twice, [])), false);
check('…its chart is the copy Cue can read, and the other copy is offered as its pages',
  both && [both.title, both.artist, both.pages, both.copies, both.text.split('\n').at(-1)],
  ['April Come She Will', 'Paul Simon', [3], [{ pages: [1, 2], chart: false }, { pages: [3], chart: true }], '[D]Au - [D]gust, [Dsus]die she [D]must']);
check('…a sheet there once has no copies', 'copies' in (april || {}), false);
const twicePick = sheetPickerStart(twice, twiceName);
check('…and the page picker starts with each copy a song of its own, under the song’s title, in no new set',
  twicePick && [twicePick.marks, twicePick.chances, twicePick.titles[3], twicePick.makeSet],
  [['start', 'same', 'start'], [false, false, true], { title: 'April Come She Will', artist: 'Paul Simon', key: '' }, false]);
check('…a sheet there once starts the picker the usual way', sheetPickerStart([twice[2]], twiceName), null);
check('…and when neither copy reads, it is a page', sheetChart([twice[0], twice[1], twice[0]], twiceName), null);
// Jim's Ukulele Songbook starts all 5,155 pages with the date it was made: a
// running head, not the one song 5,155 times under the book's name.
const dated = (title) => page([['Date Created - Jul-22 ,2026', 9], [title, 16], ['[C] Pearly shells from the [G] ocean'], ['[F] Shining in the [C] sun']]);
const datedBook = ['Pearly Shells', 'Edelweiss', 'Tiny Bubbles', 'Happy Days', 'Ripple', 'Blue Moon', 'Moon River', 'Stand By Me', 'Let It Be', 'Yesterday', 'Hey Jude', 'Imagine', 'Daydream', 'Sloop John B'].map(dated);
const datedName = "Jim's Ukulele Songbook (pCEA Tuning).pdf";
check('a book with one line atop every page is not one song printed over and over', sheetPickerStart(datedBook, datedName), null);
check('…nor is a short one', sheetPickerStart(datedBook.slice(0, 6), datedName), null);
check('…and the picker keeps its titles, not the file name',
  [1, 2, 14].map(p => pickerStart(bookReport(datedBook), datedBook).titles[p].title), ['Pearly Shells', 'Edelweiss', 'Sloop John B']);

// ---- 14. the page picker ------------------------------------------------------
check('marks make songs: a left-out page is in none, a page turn joins',
  songsFromMarks(['skip', 'same', 'same', 'start', 'skip', 'same', 'start'], { 4: { title: 'Four', artist: 'A', key: '' } })
    .map(s => [s.title, s.pages, s.firstPage, s.lastPage]),
  [['Page 2', [2, 3], 2, 3], ['Four', [4, 6], 4, 6], ['Page 7', [7], 7, 7]]);
check('a page’s title: the largest line near the top, its "by" line the artist',
  pageTitle(page([['BOOM CHICKA BOOM', 16], ['by Traditional', 10], ['I said a boom chicka boom'], ['I said a boom chicka boom']]).lines),
  { title: 'BOOM CHICKA BOOM', artist: 'Traditional', key: '' });
check('…a version number and key tidied as in the report',
  pageTitle(page([['Feliz Navidad (Key of D) v2', 16], ['Feliz Navidad, prospero año'], ['y felicidad']]).lines),
  { title: 'Feliz Navidad', artist: '', key: 'D' });
check('…but no title when nothing stands out, or the text is garbled', [
  pageTitle(page([['Feliz Navidad, prospero año'], ['y felicidad'], ['I wanna wish you']]).lines),
  pageTitle(page([['ĐƌŽƐƐƚŚĞhŶŝǀĞƌƐĞ', 16], ['words'], ['more words']]).lines),
  pageTitle(page([['OFGauld', 16], ['words'], ['more words']]).lines)], [null, null, null]);
// A book the report could split starts from its split; one it couldn't starts
// with every page a song.
const fromSplit = pickerStart(bookReport(book), book);
check('the picker starts from the report’s songs', [fromSplit.marks, fromSplit.titles[2].title], [['start', 'start', 'start', 'start'], 'Auld Lang Syne']);
const overBook = [overPage('One'), overPage('Two'), overPage('Three'), overPage('Four')];
const fromNothing = pickerStart(bookReport(overBook), overBook);
check('…and a book it couldn’t, with every page a song, titled from the page',
  [fromNothing.marks, songsFromMarks(fromNothing.marks, fromNothing.titles).map(s => s.title)],
  [['start', 'start', 'start', 'start'], ['One', 'Two', 'Three', 'Four']]);
// Farmers Market: chords above the lyrics, but a bookmark for every song.
const sheetOf = (title, words) => page([T(title), ['C        G       Am'], [`${words} in the morning`], ['F        C'], [`and ${words} at night`]]);
const marked = [sheetOf('Aloha Week Hula', 'hula'), page([['G     C'], ['more of it']]), sheetOf('Blue Hawaii', 'moon'), page([['Contents', 16], ['Aloha Week Hula 1']])];
const fromMarks = pickerStart(bookReport(marked, [
  { title: 'Aloha Week Hula', page: 1, top: null }, { title: 'Blue Hawaii', page: 3, top: null }, { title: 'Contents', page: 4, top: null }]), marked);
check('…or from its bookmarks, leaving the contents out', fromMarks.marks, ['start', 'same', 'start', 'skip']);

// "Beginning Ukulele Songbook": ten pages, chords above the lyrics, a song a
// page. Not one song, though it can't be split as charts.
const shortBook = [page([['Index', 16], ['1. Pearly Shells'], ['2. Edelweiss']]), overPage('Pearly Shells'), sheetOf('Edelweiss', 'blossom'), sheetOf('Tiny Bubbles', 'wine')];
check('a short PDF with songs on several pages is a book', isBook(bookReport(shortBook)), true);
check('…and the picker leaves its index out', pickerStart(bookReport(shortBook), shortBook).marks, ['skip', 'start', 'start', 'start']);
// The Happy Ukulele Songbook ends with two pictures of chord diagrams, then
// thanks, a page about its author and one for notes: none of them a song.
const thanks = page([['Thanks to these Amazing people...', 30], ['Many thanks to all the awesome ukulele lovers listed below for their work'], ['Doctor Uke: very complete arrangements, often at a more advanced level']]);
const about = page([['About Satya', 30], ['Satya Colombo is a writer, artist, healer and consultant']]);
const notes = page([['Notes:', 30]]);
const startOf = (pages) => pickerStart(bookReport(pages), pages).marks;
check('the picker leaves out the pages after the last song',
  startOf([overPage('One'), overPage('Two'), overPage('Three'), page([]), page([]), thanks, about, notes]),
  ['start', 'start', 'start', 'skip', 'skip', 'skip', 'skip', 'skip']);
check('…and a chord chart there, read or not',
  startOf([overPage('One'), overPage('Two'), overPage('Three'), page([['Ukulele Chord Chart', 30], ['C     G     Am    F'], ['D     A     Em    Bb']])]),
  ['start', 'start', 'start', 'skip']);
check('…but not pictures alone at the end: they may be songs',
  startOf([overPage('One'), overPage('Two'), overPage('Three'), page([])]), ['start', 'start', 'start', 'start']);
check('…nor a song called Thank You, with its chords',
  startOf([overPage('One'), overPage('Two'), page([T('Thank You'), ['D        A       Bm'], ['My tea is gone cold'], ['G        D'], ['I wonder why']]), notes]),
  ['start', 'start', 'start', 'skip']);
check('…nor the same heading before the last song',
  startOf([overPage('One'), thanks, overPage('Two'), overPage('Three')]), ['start', 'start', 'start', 'start']);
check('…one song over two pages is not', isBook(bookReport([overPage('Ripple'), page([['G     C'], ['more of it']])])), false);
check('…nor is one song with a picture page', isBook(bookReport([overPage('Ripple'), page([])])), false);

// Which pages read as charts, and the charts made of the songs picked.
// A book of chords above the lyrics: the report keeps to the page as printed,
// and the picker gets `over`, the same page with the chords in the lyrics.
const withOver = (title) => ({ ...overPage(title), over: page([T(title), ['[C]Some [G]lyric [Am]words here'], ['[F]More of [C]the words now']]).lines });
const overRead = [withOver('One'), withOver('Two'), withOver('Three'), overPage('Index')];
const overReport = bookReport(overRead);
check('the report still can\u2019t split a book of chords above the lyrics', [overReport.verdict, overReport.kind], ['cant', 'over']);
check('…says so, and counts the pages it can make charts of', [overReport.reasons, overReport.chartPages],
  [['Its chords sit above the lyrics, so Cue can\u2019t tell where each song starts.'], 3]);
check('…with none of them it says what it always did', over.reasons, ['Its chords sit above the lyrics. Cue can\u2019t turn that kind of book into charts yet.']);
const overPicked = overPages(overRead);
check('the picker\u2019s pages say Chart where Cue read them', pickerStart(overReport, overPicked).chances, [true, true, true, false]);
check('…and the book as read is left as printed', [overRead[0].lines[1].text, overPicked[0].over], ['C        G       Am', undefined]);
const overCharts = pickedCharts(overPicked, songsFromMarks(['start', 'start', 'same', 'start'], { 1: { title: 'One' }, 2: { title: 'Two' }, 4: { title: 'Index' } }));
check('a read song becomes a chart, and one with an unread page stays a PDF',
  [overCharts[0].text.split('\n')[0], overCharts[1].text.includes('[Am]'), overCharts[2]], ['[C]Some [G]lyric [Am]words here', true, null]);
check('a title no larger than the lyrics is known by the writers under it',
  pageTitle([{ text: 'The Christmas Song', height: 10 }, { text: 'Words & Music by Mel Torme', height: 10 }, { text: 'Chestnuts roasting', height: 10 }, { text: 'Jack Frost nipping', height: 10 }]).title, 'The Christmas Song');
check('…and a first line with no such line under it is not a title',
  pageTitle([{ text: 'And every mother\u2019s child', height: 10 }, { text: 'To see if reindeer', height: 10 }, { text: 'And so I offer', height: 10 }]), null);

// Tapping Chart or PDF in the picker: page 1 is one song, 2-3 another, 4 a song
// Cue can't read.
const switching = songsFromMarks(['start', 'start', 'same', 'start'], { 1: { title: 'One' }, 2: { title: 'Two' }, 4: { title: 'Three' } });
const switchChances = [true, true, true, false];
const switchOf = (asPdf) => chartSongs(switching, switchChances, asPdf);
const shape = (asPdf) => switchOf(asPdf).map(s => s.chart);
check('a song comes in as a chart when every page reads', shape(new Set()), [true, true, false]);
const twoOff = switchChart(switchOf(new Set()), new Set(), 3);
check('tapping one page of a song makes the whole song a PDF', [[...twoOff].sort(), shape(twoOff)], [[2, 3], [true, false, false]]);
check('…and tapping another page of it brings it back', [...switchChart(switchOf(twoOff), twoOff, 2)], []);
check('…a song that can\u2019t be read has no switch', switchChart(switchOf(new Set()), new Set(), 4).size, 0);
check('…nor has a page left out', switchChart(switchOf(new Set()), new Set(), 9).size, 0);
check('…and the switch gets as far as the picked charts',
  pickedCharts(overPages(overRead), chartSongs(songsFromMarks(['start', 'start', 'start', 'start'], { 1: { title: 'One' }, 2: { title: 'Two' }, 3: { title: 'Three' }, 4: { title: 'Index' } }), [true, true, true, false], new Set([2]))).map(Boolean),
  [true, false, true, false]);

// Finding one song in the report's list.
const found = [{ title: 'You Are My Sunshine', artist: 'Jimmie Davis' }, { title: 'Blue Bayou' }, { title: 'Beautiful Kaua\u2019i' }, { title: 'Moon River', artist: 'Andy Williams' }];
check('an empty search keeps every song', songsMatching(found, '  '), [0, 1, 2, 3]);
check('a search finds part of a title, whatever the case', songsMatching(found, 'SUNSH'), [0]);
check('…or the artist', songsMatching(found, 'williams'), [3]);
check('…with its words in any order', songsMatching(found, 'sunshine davis'), [0]);
check('…past an accent', songsMatching([{ title: 'P\u00e9pito' }], 'pepito'), [0]);
check('…and by a title fixed by hand', songsMatching(found, 'hanalei', { 1: 'Hanalei Moon' }), [1]);
check('…with a straight quote for a curly one', songsMatching(found, "kaua'i"), [2]);
check('…and nothing when nothing matches', songsMatching(found, 'zebra'), []);

// Finding a song among the picker's pages.
const pagesToFind = { marks: ['start', 'start', 'start', 'start'],
  titles: { 1: { title: 'Sunshine Day', artist: 'Bobby' }, 2: { title: 'Page 2' }, 3: { title: 'Moon River' }, 4: { title: 'Blue Moon', artist: 'Rodgers' } },
  texts: ['Sunshine Day a new day', 'You are my sunshine my only sunshine', 'Moon River wider than a mile', ''] };
check('nothing typed keeps every page', pagesMatching(pagesToFind, pagesToFind.titles, ' '), null);
check('a search finds a title, and then the pages with it in their words', pagesMatching(pagesToFind, pagesToFind.titles, 'sunshine'), [1, 2]);
check('…pages with it in their title come first, whatever their order',
  pagesMatching({ ...pagesToFind, texts: ['moon over the river', '', '', ''] }, pagesToFind.titles, 'moon'), [3, 4, 1]);
check('…finds the artist', pagesMatching(pagesToFind, pagesToFind.titles, 'rodgers'), [4]);
check('…and a title fixed by hand', pagesMatching(pagesToFind, { ...pagesToFind.titles, 2: { title: 'My Sunshine Song' } }, 'song'), [2]);
check('…and a page keeps its place while its title is being changed', pagesMatching(pagesToFind, { ...pagesToFind.titles, 3: { title: 'Moo' } }, 'river'), [3]);
check('…and a word no page has finds none', pagesMatching(pagesToFind, pagesToFind.titles, 'zebra'), []);
const judePages = { marks: ['start', 'start', 'start', 'start', 'start'],
  titles: { 1: { title: 'Hey Jude', artist: 'The Beatles' }, 2: { title: 'Hey Jude (in F)' }, 3: { title: 'Jude the Obscure' }, 4: { title: 'Don\u2019t Stop' }, 5: { title: 'Judea' } },
  texts: ['Hey Jude don\u2019t make it bad', 'Hey, Jude, don\u2019t be afraid', 'Hey there! Jude was here', 'Don\u2019t stop thinking about tomorrow', 'hey judean hills'] };
check('a title or artist is found as on the first screen: every word, anywhere', pagesMatching(judePages, judePages.titles, 'hey jude'), [1, 2]);
check('…past case and punctuation', pagesMatching(judePages, judePages.titles, 'HEY, JUDE!'), [1, 2]);
check('…in any order, and part of a word, as you type', [pagesMatching(judePages, judePages.titles, 'jude hey'), pagesMatching(judePages, judePages.titles, 'jud')], [[1, 2], [1, 2, 3, 5]]);
check('…an artist too, misspelt or not', pagesMatching({ ...judePages, titles: { ...judePages.titles, 3: { title: 'Help', artist: 'The Beatlesl' } } }, {}, 'the beatles'), [1, 3]);
// In the words on a page, a search is an exact phrase.
const wordsOnly = { ...judePages, titles: {} };
check('the words on a page need the exact phrase: whole words, in order', pagesMatching(wordsOnly, {}, 'hey jude'), [1, 2]);
check('…not words apart, or in another order', [pagesMatching(wordsOnly, {}, 'jude here'), pagesMatching(wordsOnly, {}, 'jude hey')], [[], []]);
check('…nor part of a word', pagesMatching(wordsOnly, {}, 'judea'), []);
check('…with or without the apostrophe', [pagesMatching(wordsOnly, {}, 'dont stop'), pagesMatching(wordsOnly, {}, "don't make")], [[4], [1]]);
// Songs over more than one page. Cue's marks: a cover, a two-page song, a
// one-page song, a three-page song.
const twoPage = { marks: ['skip', 'start', 'same', 'start', 'start', 'same', 'same'],
  titles: { 2: { title: 'Proud Mary' }, 4: { title: 'Hungry Wolf' }, 5: { title: 'Last Christmas' } },
  texts: ['Songbook', 'Proud Mary rollin', 'big wheel keep on turnin', 'hungry like the wolf', 'last christmas', 'I gave you my heart', 'the very next day'] };
check('a song is all its pages, from any of them', [songAround(twoPage.marks, twoPage.marks, 3), songAround(twoPage.marks, twoPage.marks, 5), songAround(twoPage.marks, twoPage.marks, 7)], [[2, 3], [5, 6, 7], [5, 6, 7]]);
check('…still, after every page is left out', songAround(twoPage.marks, twoPage.marks.map(() => 'skip'), 2), [2, 3]);
check('…and with a page you made Same song', songAround(twoPage.marks, ['skip', 'start', 'same', 'start', 'same', 'same', 'same'], 4), [4, 5, 6, 7]);
check('a search shows each song it finds with all its pages', songsFound(twoPage, twoPage.titles, 'proud'), { songs: [[2, 3]], more: [], pages: [2, 3] });
check('…a song found by its second page too, whole and once', songsFound(twoPage, twoPage.titles, 'heart'), { songs: [[5, 6, 7]], more: [], pages: [5, 6, 7] });
check('…found on two of its pages, listed once', songsFound(twoPage, twoPage.titles, 'day'), { songs: [[5, 6, 7]], more: [], pages: [5, 6, 7] });
check('…two songs, in the order found', songsFound(twoPage, twoPage.titles, 'wolf').songs, [[4]]);
check('…a page Cue left out is shown but isn\u2019t a song', songsFound(twoPage, twoPage.titles, 'songbook'), { songs: [], more: [], pages: [1] });
check('…unless you put it back', songsFound(twoPage, twoPage.titles, 'songbook', ['start', 'start', 'same', 'start', 'start', 'same', 'same']).songs, [[1]]);
check('…nothing typed is no search', songsFound(twoPage, twoPage.titles, ''), null);
// "The Beatles" in Jim's songbook: the first screen found 120, the picker 122,
// counting songs that only mention them. Now both count by title or artist.
const mention = { marks: ['start', 'start', 'start', 'same', 'start'],
  titles: { 1: { title: 'Help!', artist: 'The Beatles' }, 2: { title: 'Life In A Northern Town', artist: 'The Dream Academy' }, 3: { title: 'Yesterday', artist: 'The Beatles' }, 5: { title: 'Penny Lane', artist: 'The Beatlesl' } },
  texts: ['help', 'they played the beatles on the radio', 'yesterday', '', 'penny lane'] };
const mentionSongs = [1, 2, 3, 5].map(p => mention.titles[p]);
check('the picker counts the songs the first screen finds', songsFound(mention, {}, 'The Beatles').songs.length, songsMatching(mentionSongs, 'The Beatles').length);
check('…and shows one that only mentions it after them, not counted', songsFound(mention, {}, 'The Beatles'), { songs: [[1], [3, 4], [5]], more: [[2]], pages: [1, 3, 4, 5, 2] });
check('…which Just these leaves out', songsToKeep(songsFound(mention, {}, 'The Beatles').songs, mention.marks), [[1], [3, 4], [5]]);
check('…but with no title or artist found, the words find the songs', songsFound(mention, {}, 'on the radio'), { songs: [[2]], more: [], pages: [2] });
check('Just these: those songs whole, every other page left out',
  onlyThese(twoPage.marks, [[2, 3], [5, 6, 7]]), ['skip', 'start', 'same', 'skip', 'start', 'same', 'same']);
const allOut = twoPage.marks.map(() => 'skip');
check('after Leave out all, a tap on a first page brings its song back whole', tapMark(allOut, twoPage.marks, 5), ['skip', 'skip', 'skip', 'skip', 'start', 'same', 'same']);
check('…but not the next song', tapMark(allOut, twoPage.marks, 4), ['skip', 'skip', 'skip', 'start', 'skip', 'skip', 'skip']);
check('…and a page you kept stays as you had it', tapMark(['skip', 'skip', 'skip', 'skip', 'skip', 'start', 'skip'], twoPage.marks, 5), ['skip', 'skip', 'skip', 'skip', 'start', 'start', 'skip']);
check('leaving out a song\u2019s first page leaves out the rest of it', setMark(twoPage.marks, twoPage.marks, 5, 'skip'), ['skip', 'start', 'same', 'start', 'skip', 'skip', 'skip']);
check('…by taps too, through Same song', tapMark(tapMark(twoPage.marks, twoPage.marks, 5), twoPage.marks, 5), ['skip', 'start', 'same', 'start', 'skip', 'skip', 'skip']);
check('…so it no longer counts', songsFromMarks(setMark(twoPage.marks, twoPage.marks, 5, 'skip')).length, 2);
check('…and a page left out from a song\u2019s middle leaves the rest', setMark(twoPage.marks, twoPage.marks, 6, 'skip'), ['skip', 'start', 'same', 'start', 'start', 'skip', 'same']);
check('…a first page you made, with nothing kept before it, too', setMark(['skip', 'skip', 'skip', 'start', 'same', 'skip', 'skip'], ['skip', 'start', 'same', 'same', 'same', 'start', 'start'], 4, 'skip'), ['skip', 'skip', 'skip', 'skip', 'skip', 'skip', 'skip']);
check('Just these keeps the songs found that you haven\u2019t left out', songsToKeep([[2, 3], [4], [5, 6, 7]], setMark(twoPage.marks, twoPage.marks, 4, 'skip')), [[2, 3], [5, 6, 7]]);
check('…all of them, when you\u2019ve left them all out', songsToKeep([[2, 3], [4]], allOut), [[2, 3], [4]]);
check('a tap still goes New song, Same song, Leave out', [tapMark(twoPage.marks, twoPage.marks, 4)[3], tapMark(['same'], ['same'], 1)[0]], ['same', 'skip']);
check('the picker starts with each page\u2019s words, chords left out',
  pickerStart(bookReport([overPage('One'), overPage('Two')]), [page([T('One'), ['[C]Some [G]lyric words']])]).texts, ['One Some lyric words']);

// How well a book reads, and what starts as a PDF.
const lyricLines = (n, chords = true) => Array.from({ length: n }, (_, i) => [`${chords ? '[C]' : ''}Some lyric words on line ${i}`]);
const readsWell = () => page([T('Good'), ...lyricLines(6)]);
const readsBadly = () => page([T('Bad'), ...Array.from({ length: 10 }, (_, i) => [i % 2 ? 'stray words here' : 'C  G'])]);
const cover = () => page([['A Songbook', 20], ['For the club']]);
const contents = () => page([['Contents', 16], ['Pearly Shells ............ 2'], ['Edelweiss ............ 3'], ['Sloop John B ............ 4'], ['Tiny Bubbles ............ 5']]);
check('a cover and contents don\u2019t count against a book',
  chartScore([cover(), contents(), readsWell(), readsWell(), readsWell(), readsWell()]), { songs: 4, read: 4, level: 'high' });
check('six in ten is a book to look over', chartScore([...Array(6)].map(readsWell).concat([...Array(4)].map(readsBadly))), { songs: 10, read: 6, level: 'mid' });
const lowBook = [readsWell(), ...[...Array(9)].map(readsBadly)];
check('one in ten is a book that reads badly', chartScore(lowBook), { songs: 10, read: 1, level: 'low' });
check('…whose pages Cue can read start as PDFs', pickerStart(bookReport(lowBook), lowBook).asPdf, [1]);
check('…and the report says so', reportLines(bookReport(lowBook)).at(-1), 'Cue can read only 1 of its 10 song pages, so they start as PDFs.');
check('a book that reads well starts as charts, with nothing said', [pickerStart(bookReport(book), book).asPdf, reportLines(bookReport(book)).some(l => /song page/.test(l))], [[], false]);

// A chart worth a look: only where Cue placed the chords.
const placed = (p) => ({ ...p, placed: true });
const clean = placed(page([T('Fine'), ...lyricLines(6)]));
const unplaced = placed(page([T('Rows'), ['[C] [G]'], ['Some lyric words here'], ['[F] [C]'], ['More of the words now'], ...lyricLines(4)]));
const scraps = placed(page([T('Scraps'), ...lyricLines(4), ['B\u266d dim B\u266d'], ['F 7'], ['C7 7']]));
const bare = placed(page([T('Bare'), ['[C]One line with a chord'], ...lyricLines(7, false)]));
check('a page with its chords in place is fine, and the rest are worth a look', pageDoubts([clean, unplaced, scraps, bare]), [false, true, true, true]);
const partly = (doubted, fine, bad) => [...Array(doubted).fill(unplaced), ...Array(fine).fill(clean), ...[...Array(bad)].map(readsBadly)];
check('partly read with many worth a look: a book that might do better as PDFs', chartScore(partly(2, 4, 4)), { songs: 10, read: 6, level: 'shaky' });
check('…but partly read with few of them stays a book to look over', chartScore(partly(1, 5, 4)), { songs: 10, read: 6, level: 'mid' });
check('…and a book that nearly all reads stays charts, however much yellow', chartScore(partly(4, 6, 0)), { songs: 10, read: 10, level: 'high' });
const shakyBook = partly(2, 4, 4).map(p => ({ lines: p.lines, links: [], ...(p.placed ? { over: p.lines } : {}) }));
const shakyStart = pickerStart(bookReport(shakyBook), overPages(shakyBook));
check('…but it keeps its marks, to choose by', [shakyStart.asPdf.length, shakyStart.chances.filter(Boolean).length, shakyStart.doubts.filter(Boolean).length], [0, 6, 2]);
check('…and the report says so', reportLines(bookReport(shakyBook)).at(-1),
  'Cue can read 6 of its 10 song pages, but many need checking. To bring them all in as PDFs, tick Make all PDFs when you pick the songs.');
check('…but a page Cue didn\u2019t place is never doubted', pageDoubts([page([T('Rows'), ['[C] [G]'], ['Some lyric words here'], ['[F] [C]'], ['More of the words now']])]), [false]);
check('…and chords on a line of their own with chords under them are fine',
  pageDoubts([placed(page([T('Intro'), ['[C] [G]'], ['[C]Some lyric words'], ['[F] [C]'], ['[G]More of the words'], ...lyricLines(4)]))]), [false]);

const mixedBook = [
  page([['Ukulele Lady', 16], ['by Richard Whiting'], ['[C] I saw the splendor of the [A7] moonlight'], ['CHORUS', 18], ['[F] Ukulele lady, [C] like a lady']]),
  page([['[G] if you like a ukulele [C] lady'], ['[C] she\'ll be true to you']]),
  overPage('Pearly Shells'),
  page([['Happy Days', 12], ['(C) Sunday Monday (G) happy days'], ['(F) Tuesday Wednesday (C) happy days'], ['(G) Thursday Friday (C) happy days']]),
];
check('a page reads as a chart with chords in its lyrics, square or round', pageChances(mixedBook), [true, true, false, true]);
const picked = songsFromMarks(['start', 'same', 'start', 'start'], { 1: { title: 'Ukulele Lady' }, 3: { title: 'Pearly Shells' }, 4: { title: 'Happy Days' } });
const charts = pickedCharts(mixedBook, picked);
check('a picked song is one chart over its pages, title and writer off the top, a big CHORUS kept',
  [charts[0].artist, charts[0].text.split('\n')],
  ['Richard Whiting', ['[C] I saw the splendor of the [A7] moonlight', 'CHORUS', '[F] Ukulele lady, [C] like a lady', '', '[G] if you like a ukulele [C] lady', '[C] she\'ll be true to you']]);
check('…a page of chords over lyrics stays a PDF', charts[1], null);
check('…round brackets become square, and a title in lyric size comes off too',
  charts[2].text.split('\n')[0], '[C] Sunday Monday [G] happy days');
check('…and a song asked for as pages stays pages', pickedCharts(mixedBook, [{ ...picked[0], chart: false }]), [null]);

// Stewart Greenhill's book: two columns, the title over the artist in a bold
// font of their own, the chords drawn as shapes (so no chords in the text at
// all). Built from pdf.js items, as the import reads it.
const run = (str, x, y, width, height, fontName) => ({ str, transform: [1, 0, 0, 1, x, y], width, height, fontName });
const lyric = (str, x, y) => run(str, x, y, 150, 12, 'f2');
const sgPage = (title, artist) => ({ links: [], lines: linesFromItems([
  run(title, 72, 799, 167, 15, 'f1'), lyric(`Nothing’s gonna change ${title}`, 311, 797),
  run(artist, 113, 781, 85, 16, 'f1'), lyric(`Words are flowing out like ${title}`, 28, 739),
  lyric(`Endless rain into ${title}`, 28, 719), lyric(`They slither wildly as ${title}`, 28, 700),
]) });
const merged = sgPage('Across The Universe', 'The Beatles').lines[0];
check('two columns level with each other are one line, kept in pieces',
  [merged.text, merged.pieces.map(pc => pc.text), merged.font],
  ['Across The UniverseNothing’s gonna change Across The Universe', ['Across The Universe', 'Nothing’s gonna change Across The Universe'], 'f1']);
check('…a line in one column has no pieces',
  linesFromItems([run('Words are ', 28, 739, 60, 12, 'f2'), run('flowing', 89, 739, 40, 12, 'f2')])[0].pieces, undefined);
const sgBook = [
  ...[['Africa', 'Toto'], ['Act Yr Age', 'Bluejuice'], ['Atomic', 'Blondie'], ['Babooshka', 'Kate Bush'], ['Baker Street', 'Gerry Rafferty'],
    ['Blue Bayou', 'Roy Orbison'], ['Big Yellow Taxi', 'Joni Mitchell'], ['Bad Habits', 'Billy Field'], ['Aquarius', 'Galt Macdermot'], ['Anything Goes', 'Cole Porter']]
    .map(([t, a]) => sgPage(t, a)),
  { links: [], lines: linesFromItems([lyric('Once upon a time I was falling in love', 28, 797), lyric('Nothing I can do', 28, 777)]) },
  { links: [], lines: [] },
];
const sgStart = pickerStart(bookReport(sgBook), sgBook);
check('a book of titles over artists: the first heading line is the title, the next the artist',
  [sgStart.titles[1], sgStart.titles[2].title], [{ title: 'Africa', artist: 'Toto', key: '' }, 'Act Yr Age']);
check('…a page with no title, or no text, is the song before it carried over',
  sgStart.marks.slice(9), ['start', 'same', 'same']);

// Several PDFs picked together come up one at a time, and say how far along.
check('a PDF of several says how many are left', stepWords({ from: 2, to: 2, total: 3 }), 'PDF 2 of 3 · 1 more after this');
check('…and when it is the last', stepWords({ from: 3, to: 3, total: 3 }), 'PDF 3 of 3 · the last one');
check('…sheets share a list, and count as what they are', stepWords({ from: 1, to: 4, total: 6 }), 'PDFs 1–4 of 6 · 2 more after these');

// A video and a capo over a chart, past anything takeHeader stops at.
const lazy = headerFields('(Thanks to San Jose Ukulele Club)\nhttps://www.youtube.com/watch?v=B2F2xDtgNdA capo 3\n\nIntro: [C] I like lazy wea-[G7]ther');
check('the link and the capo on one line are both read', [lazy.youtubeUrl, lazy.capo], ['https://www.youtube.com/watch?v=B2F2xDtgNdA', '3']);
check('…the line goes, and the credit over it stays', lazy.text, '(Thanks to San Jose Ukulele Club)\n\nIntro: [C] I like lazy wea-[G7]ther');
check('a capo with words beside it keeps the line', headerFields('Capo 2 for the recording\n[G] Hello').text, 'Capo 2 for the recording\n[G] Hello');
check('…and is still read', headerFields('Capo 2 for the recording\n[G] Hello').capo, '2');
check('"Capo: 2nd fret" alone goes', headerFields('Capo: 2nd fret\n[G] Hello'), { youtubeUrl: '', capo: '2', text: '[G] Hello' });
check('a regional YouTube host comes out as www', headerFields('https://au.youtube.com/watch?v=abc\n[G] Hi').youtubeUrl, 'https://www.youtube.com/watch?v=abc');
check('a capo below the first chord is the song\'s words', headerFields('[G] Hello\ncapo 3 in the lyric'), { youtubeUrl: '', capo: '', text: '[G] Hello\ncapo 3 in the lyric' });
check('a web page that isn\'t YouTube stays', headerFields('https://example.com/song\n[G] Hi'), { youtubeUrl: '', capo: '', text: 'https://example.com/song\n[G] Hi' });
check('a capo past the frets is not one', headerFields('capo 99\n[G] Hi').capo, '');
const lazyPages = [{ links: [], lines: [
  ['(Up a) Lazy River', 746, 25, 12], ['artist:Bobby Darin writer:Sidney Arodin', 713, 17, 33],
  ['(Thanks to San Jose Ukulele Club)', 680, 15, 33], ['https://www.youtube.com/watch?v=B2F2xDtgNdA capo 3', 658, 15, 22],
  ['Intro: [C] I like lazy wea-[G7]ther, [C] I like lazy [G7] days', 621, 15, 37],
  ['[C] Can\'t be blamed for [E7] having lazy [F] ways [A7]', 599, 15, 22],
  ['[Dm] Some old lazy [A7] river [Dm] sleeps beside my [A7] door', 578, 15, 22],
].map(([text, y, height, gapBefore]) => ({ text, x: 48, y, height, gapBefore })) }];
const lazyChart = sheetChart(lazyPages, 'lazy.pdf');
check('a one-song PDF carries its video and capo', [lazyChart?.youtubeUrl, lazyChart?.capo], ['https://www.youtube.com/watch?v=B2F2xDtgNdA', '3']);
check('a song in a book does too', (() => { const s = splitSongbook(lazyPages)[0]; return [s?.youtubeUrl, s?.capo]; })(), ['https://www.youtube.com/watch?v=B2F2xDtgNdA', '3']);

// ---- Bookmarks and contents links say where the songs start (2026-12-19) -------
// A page that is a picture keeps its own name, and the next song keeps its own.
const art = page([]);
const picBook = [withOver('One'), art, withOver('Two'), withOver('Three')];
const picMarks = [{ title: 'One', page: 1, top: 700 }, { title: 'Sheet Music', page: 2, top: 796 }, { title: 'Two', page: 3, top: 796 }, { title: 'Three', page: 4, top: 796 }];
check('a bookmarked picture page is a song on its own page', splitSongbook(overPages(picBook), picMarks).map(s => [s.title, s.firstPage, s.pictureOnly]),
  [['One', 1, false], ['Sheet Music', 2, true], ['Two', 3, false], ['Three', 4, false]]);
const picReport = bookReport(picBook, picMarks);
check('a bookmarked book of chords above the lyrics can be split', [picReport.verdict, picReport.kind, picReport.byPages], ['ok', 'over', true]);
check('…each song as a chart where Cue can read it, its pages where it can’t', picReport.songs.map(s => [s.title, s.chart, s.pages, s.noChords]),
  [['One', true, [1], false], ['Sheet Music', false, [2], false], ['Two', true, [3], false], ['Three', true, [4], false]]);
check('…with the chords in its lyrics', picReport.songs[0].text.split('\n')[0], '[C]Some [G]lyric [Am]words here');
// (Enough lyrics on a page for the score to count it as a song.)
const fullPage = (title) => { const l = page([T(title), ...Array(5).fill(['[C]Some [G]lyric [Am]words are here'])]).lines; return { links: [], lines: overPage(title).lines, over: l }; };
const bigBook = [...Array.from({ length: 19 }, (_, i) => fullPage(`Song ${i + 1}`)), art];
const bigReport = bookReport(bigBook, bigBook.map((_, i) => ({ title: i < 19 ? `Song ${i + 1}` : 'Sheet Music', page: i + 1, top: 796 })));
check('…and says so', reportLines(bigReport).slice(1, 3),
  ['Cue found 20 songs from the book’s bookmarks.', 'Cue can read 19 of them as charts you can edit and transpose. The rest come in as PDF pages, exactly as printed.']);
check('…one Cue can read little of starts as PDFs', reportLines(picReport)[2], 'Cue can read only 3 of them as charts, so they start as PDFs.');
check('…and the picker starts from the same songs', pickerStart(picReport, overPages(picBook)).marks, ['start', 'start', 'start', 'start']);
check('a bookmarked book of pictures comes in a PDF a song', (() => { const r = bookReport([art, art, art], picMarks.slice(0, 3)); return [r.verdict, r.songs.map(s => s.chart)]; })(), ['ok', [false, false, false]]);
check('a bookmarked book of bracket charts is as it was', bookReport(book, book.map((_, i) => ({ title: songs[i].title, page: i + 1, top: null }))).byPages, undefined);
const runOn = bookReport([withOver('One'), ...Array(5).fill(withOver('More')), withOver('Two'), withOver('Three')],
  [{ title: 'One', page: 1, top: null }, { title: 'Two', page: 7, top: null }, { title: 'Three', page: 8, top: null }]);
check('songs missing from the bookmarks: check the list', [runOn.verdict, /“One” is 6/.test(runOn.reasons[0])], ['check', true]);

// A contents page: each link is named by the line it sits on.
const word = (str, x, y, width = str.length * 6) => ({ str, transform: [12, 0, 0, 12, x, y], width, height: 12 });
const tocItems = [
  word('House', 70, 700), word('Rules', 106, 700), word('.............i', 140, 700), word('500 Miles.............002', 70, 686),
  word("Annie's Song (C) ....... 003", 70, 672), word('Back to Black', 70, 658), word('Right Column', 320, 658), word('Return to Index', 500, 10),
];
const link = (x, y, to, tall = 0) => ({ rect: [x, y - 3 - tall, x + 240, y + 10 + tall], to });
const entries = contentsEntries([link(70, 700, 2), link(70, 686, 3, 7), link(70, 672, 4), link(70, 658, 5), link(320, 658, 6), link(500, 10, 1)], tocItems);
check('a contents page’s links are named, without dots or page numbers', entries.map(e => [e.title, e.page]),
  [['House Rules', 2], ['500 Miles', 3], ["Annie's Song (C)", 4], ['Back to Black', 5], ['Right Column', 6]]);
check('…and one numbered "i" comes before the songs', entries.map(e => !!e.front), [true, false, false, false, false]);
const toc = entries.map(e => ({ ...e, on: 1 }));
check('with no bookmarks to speak of, the contents page is the list', songMarks([{ title: 'Untitled', page: 4, top: 1 }], toc, 6).map(m => m.title), toc.map(e => e.title));
check('…bookmarks come first, and it fills in the rest', songMarks([{ title: 'Miles', page: 3, top: 1 }, { title: 'Annie', page: 4, top: 1 }], toc, 6).map(m => m.title),
  ['Miles', 'Annie', 'House Rules', 'Back to Black', 'Right Column']);
check('…a handful of links is no list', songMarks([], toc.slice(0, 1), 6), []);
const tocBook = [page([['Contents']]), page([['Be kind']]), withOver('500 Miles'), withOver("Annie's Song (C)"), withOver('Back to Black'), art];
const tocReport = bookReport(tocBook, songMarks([], toc, 6));
check('a book read from its contents page', [tocReport.how, tocReport.verdict, tocReport.songs.map(s => [s.title, s.key, s.chart, s.noChords])],
  ['contents', 'ok', [['House Rules', '', false, true], ['500 Miles', '', true, false], ["Annie's Song", 'C', true, false], ['Back to Black', '', true, false], ['Right Column', '', false, false]]]);

// Sheet music scanned with a text layer passes for a chart, staves and all.
const staves = { placed: true, links: [], lines: page([T('Solid Rock'), ['[G]My hope is [D]built on'], ['r Ir r r'], ['J IJ J IJ'], ['•••••'], ["'#2 r r"], ['[C]nothing [G]less']]).lines };
check('scanned staves are not a chart', pageChances([staves, { ...staves, placed: false }]), [false, true]);
const tabbed = { placed: true, links: [], lines: page([T('Stand By Me'), ['e|-----0--|'], ['B|-----1--|'], ['G|--2-----|'], ['D|--2-----|'], ['A|--0-----|'], ['[A]When the night']]).lines };
check('…tab is', pageChances([tabbed]), [true]);

// The key of one version among several, however the book sets it off.
const keyOfTitle = (title) => { const t = tidySong({ title }); return [t.title, t.key, t.artist]; };
check('"Get Together - A" is a key, not an artist', keyOfTitle('Get Together - A'), ['Get Together', 'A', '']);
check('"(G v2)" is a version and a key', keyOfTitle('If You Could Read My Mind (G v2)'), ['If You Could Read My Mind', 'G', '']);
check('"(Day-O!) (C)" keeps the words', keyOfTitle('Banana Boat (Day-O!) (C)'), ['Banana Boat (Day-O!)', 'C', '']);
check('…and an artist is still one', keyOfTitle('Africa - Toto'), ['Africa', '', 'Toto']);

// A video printed under a chart with none above it is the song's.
const foot = '[G] Hi\nCAPO II to play with https://www.youtube.com/watch?v=OyYCClHDrmU';
check('a video under the chart is read, and its line stays', [headerFields(foot).youtubeUrl, headerFields(foot).text], ['https://www.youtube.com/watch?v=OyYCClHDrmU', foot]);
check('…a lesson is not the song', headerFields('[G] Hi\nSee https://www.youtube.com/watch?v=4ruyHtZd1wk for lesson').youtubeUrl, '');
check('a video later in the address is found', headerFields('http://www.youtube.com/watch?feature=player_detailpage&v=ogRfoZol7dM\n[G] Hi').youtubeUrl, 'https://www.youtube.com/watch?v=ogRfoZol7dM');

// The capo a page prints, however it says it. One that is optional, or one of
// two, or for another key than the page's, is a note.
for (const [line, fret] of [['Capo 3', '3'], ['Capo: 2nd fret', '2'], ['Capo on 2fret', '2'], ['Capo in 2nd fret', '2'], ['Capo on fret 1', '1'],
  ['CAPO II to play with the video', '2'], ['Capo IV', '4'], ['CAPO XII', '12'], ['capo 99', ''], ['capo I use', ''], ["Capo I'd use", ''],
  ['Optional Capo on III or IV', ''], ['OPTIONAL: Capo on 1st fret', ''], ['Open or Capo I', ''], ['Capo on II or III', ''], ['could use Capo on 4fret', ''],
  ['transpose to D and add capo 3 to play along', ''], ['no mention', '']]) check(`capo in “${line}”`, printedCapo(line), fret);
for (const [line, name] of [['Paul Simon - Capo on 2nd fret', 'Paul Simon'], ['Sam Cooke: (but in A – capo on 2)', 'Sam Cooke'], ['Beatles: (Capo on 4 to play along!)', 'Beatles'],
  ['Louis Armstrong: Capo on 1 ?', 'Louis Armstrong'], ['Dusty Springfield - (in B – Capo on 4th fret))', 'Dusty Springfield'], ['Beatles: Capo on 4th fret (in E)', 'Beatles: (in E)'],
  ['Simon & Garfunkel', 'Simon & Garfunkel']]) check(`name in “${line}”`, nameWithoutCapo(line), name);
check('a capo under the chart is read, and its line stays', headerFields('[G] Hi\nCAPO II to play with the video'), { youtubeUrl: '', capo: '2', text: '[G] Hi\nCAPO II to play with the video' });
// "Key: G" printed by the chart (Rockin' Around the Christmas Tree, 2026-12-23).
check('a key printed over the chart is read, and its line goes', headerFields('Key: G\n[G] Hi'), { youtubeUrl: '', capo: '', key: 'G', text: '[G] Hi' });
check('…written other ways', ['Key of D minor', 'KEY: Bb', 'Key = F#m', '(Key of C)', 'Key: E♭ major'].map(l => headerFields(`${l}\n[G] Hi`).key), ['Dm', 'Bb', 'F#m', 'C', 'Eb']);
check('…not another key, or no key', ['Original key: A', 'Key of C or G', 'Key change', 'Key: Good', 'Turn the key of Emma'].map(l => headerFields(`${l}\n[G] Hi`).key), Array(5).fill(undefined));
check('…words beside it keep the line', headerFields('Key: G  Tempo: 120\n[G] Hi').text, 'Key: G  Tempo: 120\n[G] Hi');
check('…nor beside a capo, which could mean either', headerFields('Key: A\nCapo 2\n[G] Hi'), { youtubeUrl: '', capo: '2', text: 'Key: A\n[G] Hi' });
check('…nor under the first chord', headerFields('[G] Hi\nKey: A').key, undefined);
const corner = sheetChart([page([['Key: G', 10], ['Rockin Around', 18], ['Brenda Lee', 12], ['[G]Rocking around the Christmas [D]tree', 12], ['[D]Mistletoe hung where you can [G]see', 12]])], 'Rockin Around.pdf');
check('a key in the corner over the title is the song\'s', [corner?.title, corner?.artist, corner?.key], ['Rockin Around', 'Brenda Lee', 'G']);
check('a "CAPO II" line over the chart goes', headerFields('CAPO II\n[G] Hi'), { youtubeUrl: '', capo: '2', text: '[G] Hi' });

// Cutting: the pages asked for, in that order, and nothing else.
const src = await PDFDocument.create();
for (const w of [100, 200, 300]) src.addPage([w, 400]);
const cutter = await openBook(await src.save());
const out = await PDFDocument.load(await cutter.cut([3, 1]));
check('a song cut from a book has just its pages', [cutter.pageCount, out.getPages().map(pg => pg.getWidth())], [3, [300, 100]]);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
