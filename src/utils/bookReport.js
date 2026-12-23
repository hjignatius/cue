// The book report: what Cue says about a songbook BEFORE anything is imported.
//
// Surveyed on 36 songbooks found online (2026-10-29). About half split cleanly;
// the rest are charts with chords above the lyrics, pictures of pages, or books
// whose titles look like everything else. Importing those anyway made junk —
// one book came out as 271 "songs" titled with chord names. So the report says
// plainly what the book is, how the songs were found, how they will come in,
// what was tidied on the way, and one of three verdicts:
//
//   ok     Looks right      — import as listed
//   check  Check the list   — something looks off, and the report says what
//   cant   Can't split this book — no list at all, only "keep it as one PDF"
//
// All of it is measured from the split itself (songbook.js). No AI.
//
// Also here: tidying titles (version numbers, "Difficulty = a", "(Key of C)",
// "Song – Artist"), and reading the title off a single PDF sheet, for a batch
// of separate PDFs imported together.

import { isChordLine } from './visualImport.js';
import { readSongbook, roundBracketChords, chordNamesOnly, titleWorthy, bookContent, chartFromPages, printedByBrowser, KEY_MARK, withoutKeyMark, bookHeads } from './songbook.js';
import { KEY_LAST } from './keyMark.js';

// A page with less text than this is a picture of a page (or blank).
const TEXT_PAGE_MIN = 40;
// A book whose pages are mostly pictures cannot be split at all.
const PICTURE_BOOK_SHARE = 0.8;
// Under half the songs with chords Cue can read: the split has gone wrong, or
// the book writes chords some other way.
const CHORDED_MIN = 0.5;
// Under this share, some songs without chords are worth a word in the report
// (they start unticked either way).
const CHORDED_GOOD = 0.85;
// Found by title type and averaging more pages than this per song: songs have
// probably run together because titles were not bigger than the lyrics.
const PAGES_PER_SONG_MAX = 3.5;
// Found by title type or "by" line, ONE song this many pages long has probably
// swallowed the songs after it. Moogly's averaged 1.6 pages a song, so the
// average said all was well, while "I Will Survive" ran on for 11.
const SONG_PAGES_MAX = 4;
// More than this share of titles that are chord names, a page long, or one
// character: titles were not found properly.
const ODD_TITLES_MAX = 0.1;
// More than this share, and the list is not worth checking: Brighton's
// songbooks set titles no bigger than the lyrics, and 10 of the 11 "titles"
// found were chords or lyric lines.
const ODD_TITLES_CANT = 0.5;
const oddTitle = (s) => looksLikeChord(s.title) || s.title.length > 70 || s.title.trim().length < 2;
// A book this long gets a report even when nothing in it splits — it is plainly
// a book, and saying why it can't be split beats a silent one-PDF import. A
// short PDF that is one chart still goes straight in, as it always has.
export const REPORT_PAGES_MIN = 13;
// …and a shorter PDF is a book too when songs start on this many different
// pages, or it has a contents page. "Beginning Ukulele Songbook" is 10 pages:
// an index, then a song a page, chords above the lyrics — it can't be split as
// charts, but it is plainly not one song, and the picker can take it apart.
const BOOK_START_PAGES = 3;

/** Whether a PDF gets the report at all, rather than going in as one song. */
export function isBook(report) {
  if (report.pages >= REPORT_PAGES_MIN) return true;
  // One song printed twice over, every copy under the same title, is a sheet
  // (sheetCopies).
  if (report.songs.length > 1 && report.songs.every(s => sameTitle(s.title, report.songs[0].title))) return false;
  if (report.verdict !== 'cant' && report.songs.length >= 2) return true;
  if (report.kind === 'pictures' || report.kind === 'none') return false;
  const starts = new Set(report.songs.map(s => s.firstPage));
  return starts.size >= BOOK_START_PAGES || report.songs.some(s => NOT_A_SONG.test(s.title));
}

// ---- Titles -----------------------------------------------------------------

// "v4b", "- v2 web", "Version 3", "v1_6", "rev 2" — at the END of a title only.
const VERSION_TAG = /\s*[-–—(]?\s*\b(?:v|ver\.?|version|rev\.?)\s*\d+(?:[._]\d+)*[a-z]?\b\)?(?:\s+web)?\s*$/i;
// Moselele: "Shake It Off Difficulty = a" over "Taylor Swift", both in title
// type, so they arrive as one title. What follows the rating is the artist.
const DIFFICULTY = /\s*\bdifficulty\s*[=:]\s*(?:[a-z]{1,4}|\d+(?:\/\d+)?)\b\s*(.*)$/i;
// A contents page found as if it were a song.
const NOT_A_SONG = /(?:^|\s)(?:table of )?contents(?: page)?$|^(?:song )?index$|^song list$|(?:^|[\s,])cover(?: page)?$/i;
// Moselele's Spookelele book sets every title over its artist in the same
// type, "Bad Moon Rising" / "Creedence Clearwater Revival", so the two arrive as
// one title. When most songs in a book do that it is the book's layout, not
// titles that happened to wrap, and the second line is the artist.
const TWO_LINE_LAYOUT = 0.6;
// "(Key of C)", "( key of Dm)".
const KEY_OF = /\s*\(\s*key\s+of\s+([A-G][#b♯♭]?m?)\s*\)/i;
// "OVER THE RIVER, Key of D", "LITTLE DRUMMER BOY,.Key of G" — at the end only.
const KEY_OF_END = /\s*[,.;:\-–—]+\s*key\s+of\s+([A-G][#b♯♭]?m?)\s*$/i;
// "Song – Artist", "Song—Artist", "Song - Artist". A plain hyphen only with a
// space either side, so "Brown-Eyed Girl" and "Ob-La-Di" are left whole.
const TITLE_ARTIST = /^(.+?)\s*(?:\s[-–—]\s|—|–)\s*([^-–—]+)$/;
// What follows a dash and is a note on the arrangement, not an artist.
const NOT_AN_ARTIST = /^(?:shorter|longer|easier|easy|harder|tab|with tab|instr|instrumental|web|live|lyrics|chords|version|copy|draft)\b/i;
// "(~ 1950)", "(1927)", " 1965" after a writer's name.
// A whole bracket or a bare year only: "Reg Presley (the Troggs 1967)" keeps
// its bracket closed.
const TRAILING_YEAR = /\s*(?:\(\s*~?\s*\d{4}s?\s*\)|~?\s*\d{4}s?)\s*$/;
const looksLikeChord = (t) => /^[A-G][#b♯♭]?\S{0,6}$/.test(t.trim());
// Chord diagrams labelled for each size of ukulele, printed beside the title
// and read into it: "Bye Bye LoveSopranoBaritone".
const UKE_SIZES = /(?<=\p{Ll})(?:Soprano|Concert|Tenor|Baritone)+$/u;
// Moogly: "Spirit In The Sky-Norman Greenbaum", a bare hyphen. Split only in a
// book where it is the habit — 14 of Moogly's 40 titles, against 3 of USGB's
// 1,622, which are "A Hard Rain's A-Gonna Fall" and medleys — and only with
// two words or more before the hyphen, which "Brown-Eyed Girl" does not have.
// After it, a capital: "Red Red Wine-UB40", "Be My Baby-Ronettes".
const GLUED_ARTIST = /^(\S+(?:\s+\S+)+?)-(\p{Lu}\S*(?:\s+\S+)*)$/u;
const GLUED_BOOK_MIN = 3;
const GLUED_BOOK_SHARE = 0.1;
// TUSC: "People are Strange (The Doors)", "JAMMIN’ (Bob Marley)". The same
// test of habit, and a capital inside — "(from The Jungle Book)", "(x2)" and a
// year are not artists.
const BRACKET_ARTIST = /^(.*\S)\s*\(\s*(\p{Lu}[^()]{1,40}?)\s*\)$/u;
const NOT_A_BRACKET_ARTIST = /^(?:from|live|reprise|part|key|capo|version|instrumental|medley|slow|fast)\b|^\d/i;
const bracketArtist = (title) => {
  const m = BRACKET_ARTIST.exec(title);
  return m && !NOT_A_BRACKET_ARTIST.test(m[2]) && !TRAILING_YEAR.test(`(${m[2]})`) ? m : null;
};
// A page number run into the end of a title: "Father Figure — George
// Michael24", "Britney Spears 11". Only the number this page is printed as, so
// "Maroon 5" and "Blink-182" keep theirs.
const TRAILING_NUMBER = /\s*(\d{1,4})\s*$/;

// Tidy one song's title, and fill the artist and key it gives away. Returns the
// song with its new fields and `tidied`: which kinds of tidying happened, so
// the report can say so ONCE rather than on every row.
export function tidySong(song, { secondLineIsArtist = false, printedPage = null, gluedArtist = false, bracketedArtist = false } = {}) {
  const tidied = new Set();
  const unnumbered = (t) => {
    const m = TRAILING_NUMBER.exec(t);
    return m && printedPage != null && +m[1] === printedPage && t.slice(0, m.index).trim() ? t.slice(0, m.index) : t;
  };
  let title = unnumbered(String(song.title || '')).replace(UKE_SIZES, '').replace(/\s*\*+\s*$/, '').trim();
  let artist = chordNamesOnly(song.artist || '') ? '' : unnumbered(song.artist || '');
  if (secondLineIsArtist && song.titleParts?.length === 2 && !artist && !DIFFICULTY.test(song.titleParts[0])) {
    [title, artist] = song.titleParts;
    tidied.add('artist');
  }
  let key = song.key || '';

  const d = DIFFICULTY.exec(title);
  if (d) {
    title = title.slice(0, d.index);
    if (!artist && d[1].trim()) artist = d[1].trim();
    tidied.add('difficulty');
  }

  const k = KEY_OF.exec(title) || KEY_OF_END.exec(title) || (withoutKeyMark(title).trim() ? KEY_MARK.exec(title) : null);
  if (k) {
    title = title.replace(k[0], ' ').replace(/\s+,/g, ',').trim();
    if (!key) key = k[1];
    tidied.add('key');
  }

  for (let v = title.replace(VERSION_TAG, ''); v !== title && v.trim(); v = title.replace(VERSION_TAG, '')) {
    // "(G-v2)": the bracket closes after what's left in it.
    title = /\([^)]*$/.test(v) && /\)\s*$/.test(title) ? `${v})` : v;
    tidied.add('version');
  }

  // "Get Together - A" and "Annie's Song (C)", as MCCR Folk Jam tells one key of
  // a song from another.
  const last = KEY_LAST.exec(title);
  if (last && /\p{L}{2}/u.test(title.slice(0, last.index))) {
    title = title.slice(0, last.index);
    if (!key) key = last[1] || last[2];
    tidied.add('key');
  }

  if (!artist) {
    const m = TITLE_ARTIST.exec(title);
    // Not a dash inside a bracket: "If You Could Read My Mind (G - capo 1)".
    if (m && m[1].trim().length > 1 && !/\([^)]*$/.test(m[1]) && !NOT_AN_ARTIST.test(m[2].trim()) && m[2].trim().split(/\s+/).length <= 6) {
      title = m[1];
      artist = m[2];
      tidied.add('artist');
    }
  }
  if (!artist && bracketedArtist) {
    const m = bracketArtist(title);
    if (m) {
      title = m[1];
      artist = m[2];
      tidied.add('artist');
    }
  }
  if (!artist && gluedArtist) {
    const m = GLUED_ARTIST.exec(title);
    if (m) {
      title = m[1];
      artist = m[2];
      tidied.add('artist');
    }
  }
  if (artist) {
    const a = artist.replace(/\s*\*+\s*$/, '').replace(TRAILING_YEAR, '').replace(/[\s,;:\-–—]+$/, '').trim();
    artist = a || artist;
  }

  title = title.replace(/[\s\-–—:,]+$/, '').replace(/\s{2,}/g, ' ').trim() || song.title;
  // TUSC quotes some titles whole: "\"Pennies From Heaven\"".
  title = title.replace(/^["“”](.+)["“”]$/u, '$1');
  const noChords = song.noChords || NOT_A_SONG.test(title);
  const out = { ...song, title, artist, key, noChords, tidied };
  delete out.titleParts;
  return out;
}

// ---- A whole book -------------------------------------------------------------

// What a book prints as its page numbers, as an offset from the PDF's own: a
// page of nothing but "25" on the PDF's 27th page is 2. Taken only when most
// of the numbered pages agree, so a stray "12" in a chart decides nothing.
function pageOffset(pages) {
  const counts = new Map();
  pages.forEach((p, i) => {
    for (const l of p.lines) {
      const m = /^\s*(\d{1,4})\s*$/.exec(l.text);
      if (m) { const off = i + 1 - +m[1]; counts.set(off, (counts.get(off) || 0) + 1); }
    }
  });
  let best = null, most = 0, all = 0;
  for (const [off, n] of counts) { all += n; if (n > most) { best = off; most = n; } }
  return most >= 3 && most >= all / 2 ? best : null;
}

/**
 * pages, marks: as extractSongbookPages returns them.
 * Returns { kind, how, verdict, reasons, tidied, songs, pages: n, chartPages, score }.
 *   kind     'square' | 'round' | 'mixed' | 'over' | 'pictures' | 'none'
 *   how      'bookmarks' | 'contents' | 'titles' | 'bylines' | 'pages'
 *   verdict  'ok' | 'check' | 'cant'
 *   reasons  plain sentences: why it is 'check' or 'cant'
 *   tidied   { version, difficulty, key, artist } — how many titles each
 *   songs    split and tidied, each with `tidied` removed
 *   byPages  true when each song comes in its own way, chart or PDF: they then
 *            carry `pages`, `chart` and `doubt` (byPages, below)
 *   fromContents  true when the contents page filled in songs the bookmarks left out
 */
export function bookReport(pages = [], marks = []) {
  const report = reportOf(pages, pages, marks);
  // BOOKMARKS AND CONTENTS LINKS SAY WHERE THE SONGS START whatever the book's
  // chords look like. So a book with them is never one Cue "can't split": with
  // its chords above the lyrics, or pages that are sheet music or pictures,
  // each song comes in the best way it can — a chart where Cue can read every
  // page of it, its own pages of the PDF where it can't (JBTS and MCCR Folk
  // Jam, 2026-12-19). A book of bracket charts stays as it was.
  const listed = report.how === 'bookmarks' || report.how === 'contents';
  if (!listed || report.songs.length < 2) return report;
  if (report.verdict !== 'cant' && report.chartPages < pages.length * OVER_PAGES_MIN) return report;
  return { ...byPages(reportOf(overPages(pages), pages, marks), pages), kind: report.kind };
}

// This share of a book's pages with chords above the lyrics, and it is read as
// a book of them rather than a bracket book with the odd one.
const OVER_PAGES_MIN = 0.1;

// The report of a book whose songs come in each their own way: every song with
// its `pages`, whether it comes in as a `chart`, and whether that chart is
// worth a look (`doubt`). Its text is only kept for a chart.
function byPages(report, pages) {
  const over = overPages(pages);
  const chances = pageChances(over), doubts = pageDoubts(over);
  const blank = pages.map(p => !p.lines.length);
  const starts = new Set(report.songs.map(s => s.firstPage));
  const songs = report.songs.map((s, i) => {
    let last = s.lastPage;
    // A page with no text after it is more of the same song, up to where the
    // next one starts. Not after the last song: that's the back of the book.
    if (i < report.songs.length - 1) while (blank[last] && !starts.has(last + 1)) last++;
    const nums = Array.from({ length: last - s.firstPage + 1 }, (_, k) => s.firstPage + k);
    const chart = !s.noChords && !s.pictureOnly && nums.every(p => chances[p - 1]);
    const notASong = Boolean(s.front) || NOT_A_SONG.test(s.title);
    // Over a page Cue can't read, a name that only its place gives away is as
    // often the first line of the song ("Amen, amen / Amen, amen, amen").
    const artist = !chart && (s.artistGuessed || /\b(?:chorus|verse|intro|bridge|outro)\b/i.test(s.artist || '')) ? '' : s.artist;
    const { artistGuessed, front, ...rest } = s;
    return { ...rest, artist, lastPage: last, pages: nums, chart, doubt: chart && nums.some(p => doubts[p - 1]), noChords: notASong, pictureOnly: false, ...(chart ? {} : { text: '', capo: '' }) };
  });
  const reasons = [];
  const long = songs.filter(s => s.pages.length > SONG_PAGES_MAX && !s.noChords);
  if (long.length) reasons.push(longSongs(long));
  return { ...report, songs, reasons, verdict: reasons.length ? 'check' : 'ok', byPages: true };
}

const longSongs = (long) => `${plural(long.length, 'song')} ${long.length === 1 ? 'runs' : 'run'} longer than ${SONG_PAGES_MAX} pages — “${long[0].title}” is ${long[0].lastPage - long[0].firstPage + 1} — so songs after ${long.length === 1 ? 'it' : 'them'} may have run together.`;

// The report of `pages` split as they are. `printed` is the pages as the book
// prints them, where `pages` has had chords put into the lyrics (overPages).
function reportOf(pages, printed, marks) {
  const n = pages.length;
  const textPages = pages.filter(p => p.lines.map(l => l.text).join('').trim().length >= TEXT_PAGE_MIN).length;
  const round = roundBracketChords(pages);
  const { songs: split, how } = readSongbook(round.pages, marks);

  const tidied = { version: 0, difficulty: 0, key: 0, artist: 0 };
  const chorded = split.filter(s => !s.noChords && !s.pictureOnly);
  const secondLineIsArtist = chorded.filter(s => s.titleParts?.length === 2).length >= chorded.length * TWO_LINE_LAYOUT;
  const glued = chorded.filter(s => !s.artist && GLUED_ARTIST.test(s.title)).length;
  const gluedArtist = glued >= GLUED_BOOK_MIN && glued >= chorded.length * GLUED_BOOK_SHARE;
  const bracketed = chorded.filter(s => !s.artist && bracketArtist(s.title)).length;
  const bracketedArtist = bracketed >= GLUED_BOOK_MIN && bracketed >= chorded.length * GLUED_BOOK_SHARE;
  const offset = pageOffset(pages);
  const songs = split.map(s => {
    const printedPage = offset == null ? null : s.firstPage - offset;
    const t = tidySong(s, { secondLineIsArtist, gluedArtist, bracketedArtist, printedPage });
    for (const kind of t.tidied) tidied[kind]++;
    delete t.tidied;
    return t;
  });

  // Chords written above the lyrics: whole lines of nothing but chord names.
  let over = 0, square = 0;
  for (const p of round.pages) for (const l of p.lines) {
    if (/\[[^\]\s][^\]]*\]/.test(l.text)) square++;
    else if (/^\s*(?:[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add)?\d{0,2}(?:\/[A-G][#b♯♭]?)?\s+){1,}[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add)?\d{0,2}(?:\/[A-G][#b♯♭]?)?\s*$/.test(l.text)) over++;
  }

  const kind = textPages < n * (1 - PICTURE_BOOK_SHARE) ? 'pictures'
    : round.converted && !round.mixed ? 'round'
    : square >= over && square > 0 ? (round.mixed ? 'mixed' : 'square')
    : over > 0 ? 'over' : 'none';

  const real = songs.filter(s => !s.noChords && !s.pictureOnly);
  const reasons = [];
  let verdict = 'ok';
  const cant = (why) => { verdict = 'cant'; reasons.push(why); };
  // Pages whose chords above the lyrics Cue can put into them (overPages).
  const chartPages = printed.filter(p => p.over).length;

  if (kind === 'pictures') cant('Its pages are pictures, not text, so there is nothing for Cue to read.');
  else if ((kind === 'over' || kind === 'none') && chartPages) cant('Its chords sit above the lyrics, so Cue can’t tell where each song starts.');
  else if (kind === 'over') cant('Its chords sit above the lyrics. Cue can’t turn that kind of book into charts yet.');
  else if (kind === 'none') cant('Its chords aren’t written in a way Cue can read.');
  else if (songs.length < 2) cant('Cue couldn’t find separate songs in it.');
  else if (real.length < songs.length * CHORDED_MIN) cant(`Only ${real.length} of the ${songs.length} songs Cue found have chords it can read, so the split has gone wrong.`);
  else if (real.filter(oddTitle).length > real.length * ODD_TITLES_CANT) cant('Most of the titles Cue found are chords or lyrics, so it can’t tell where the songs start.');

  if (verdict !== 'cant') {
    if (how === 'pages') reasons.push('Cue couldn’t find the song titles, so each page is a song.');
    const odd = real.filter(oddTitle).length;
    if (odd > real.length * ODD_TITLES_MAX) reasons.push(`${odd} titles look wrong — they may be chords or lyrics.`);
    if (how === 'titles' && n / real.length > PAGES_PER_SONG_MAX) reasons.push(`The songs average ${Math.round(n / real.length)} pages each. Its titles are no bigger than the lyrics, so some songs have probably run together.`);
    else if (how === 'titles' || how === 'bylines') {
      const long = real.filter(s => s.lastPage - s.firstPage + 1 > SONG_PAGES_MAX);
      if (long.length) reasons.push(longSongs(long));
    }
    const bare = songs.length - real.length;
    if (real.length < songs.length * CHORDED_GOOD) reasons.push(`${bare} ${bare === 1 ? 'has' : 'have'} no chords and ${bare === 1 ? 'is' : 'are'} left unticked.`);
    if (reasons.length) verdict = 'check';
  }

  const byLook = songs.filter(s => s.byLook).length;
  return { kind, how, verdict, reasons, tidied, songs, pages: n, chartPages, score: chartScore(overPages(printed)), byLook, ...(how === 'bookmarks' && marks.some(m => m.from === 'contents') ? { fromContents: true } : {}) };
}

// ---- One PDF sheet, from a batch of separate PDFs ---------------------------

// A club's sheets carry notes in their file names: "Fun  Fun  Fun - shorter -
// v5.pdf", "Lovely Hula Hands - instr - low g tab - v2d.pdf", and sort
// prefixes — "1 Aloha Week Hula", "z White Sandy Beach". The title is read
// off the page where the page has one (it is the club's own spelling, with
// its punctuation); the file name adds its notes and key.
//
// A chord website names its PDFs after the page they were printed from:
// "Alley-Oop | Audio & Ukulele Chords | By Doctor Uke". The song is the part
// before the first bar.
function fromFileName(fileName) {
  let name = fileName.replace(/\.pdf$/i, '').split(/\s+\|\s+/)[0].replace(/_/g, ' ').replace(/\s{2,}/g, ' ').trim();
  let key = '';
  const k = KEY_OF.exec(name);
  if (k) { key = k[1]; name = name.replace(KEY_OF, ' '); }
  for (let v = name.replace(VERSION_TAG, ''); v !== name && v.trim(); v = name.replace(VERSION_TAG, '')) name = v;
  const parts = name.split(/\s+-\s*|\s*-\s+/).map(p => p.replace(/^\(|\)$/g, '').trim()).filter(p => p && !/^web$/i.test(p));
  return { title: parts[0] || name.trim(), notes: parts.slice(1), key };
}

const sameTitle = (a, b) => {
  const k = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
  const x = k(a), y = k(b);
  return x.length >= 3 && y.length >= 3 && (x.includes(y) || y.includes(x));
};

// The title at the top of a sheet's first page, and the "by" line under it.
//
// Read directly rather than by splitting the page as a book: a club's sheet
// draws its chord diagrams in a symbol font at 80pt, under the title, and the
// splitter took that row for a second title — so the real one, with nothing
// under it but its writer, came out empty and was dropped. The title is the
// FIRST line in large type, which is above the diagrams on every sheet seen.
const SHEET_TITLE_RATIO = 1.2;
const SHEET_TOP_LINES = 3;
const BY_LINE = /^\s*(?:(?:written|words|music|lyrics)(?:\s+(?:and|&)\s+\w+)*\s+)?by\s*:?\s*/i;
function sheetTitle(lines = []) {
  const counts = new Map();
  for (const l of lines) { const h = Math.round(l.height); if (h > 0) counts.set(h, (counts.get(h) || 0) + 1); }
  let body = 0, most = -1;
  for (const [h, c] of counts) if (c > most) { body = h; most = c; }
  const top = lines.slice(0, SHEET_TOP_LINES);
  const i = top.findIndex(l => body > 0 && l.height >= body * SHEET_TITLE_RATIO && /\p{L}{3}/u.test(l.text) && !withoutKeyMark(l.text).includes('['));
  if (i < 0) return null;
  const by = lines[i + 1] && BY_LINE.test(lines[i + 1].text) ? lines[i + 1].text.replace(BY_LINE, '').trim() : '';
  return { title: lines[i].text.trim(), artist: by };
}

/**
 * One PDF that is one song. Returns { title, artist, key, text, lastPage }, or
 * null when it is not one song (a book: it gets a report of its own).
 */
export function sheetInfo(pages = [], marks = [], fileName = '') {
  const file = fromFileName(fileName);
  if (pages.length >= REPORT_PAGES_MIN) return null;
  const { songs } = readSongbook(roundBracketChords(pages).pages, marks);
  // Every song found under the same title is one song printed twice over
  // (sheetCopies), not a book.
  const twice = songs.length > 1 && songs.every(s => sameTitle(s.title, songs[0].title));
  if ((!twice && songs.filter(s => !s.noChords).length > 1) || isBook(bookReport(pages, marks))) return null;
  const head = sheetTitle(pages[0]?.lines);
  // A chord website heads its sheet "ALLEY OOP-D. Frazier", the writer glued
  // to the title. Split there when what comes before the hyphen is the song
  // the file name names.
  const glued = head && !head.artist && GLUED_ARTIST.exec(head.title);
  const onPage = head ? tidySong(head, { gluedArtist: !!glued && sameTitle(glued[1], file.title) }) : null;
  // The page's title wins when it is the same song as the file name says —
  // "Ain’t She Sweet?" over "Ain't She Sweet". A sort prefix ("z White Sandy
  // Beach") goes with it. Not when the page shouts it: "ALLEY OOP" is the
  // file's "Alley-Oop".
  const shouted = onPage?.title && onPage.title === onPage.title.toUpperCase() && file.title !== file.title.toUpperCase();
  const title = onPage?.title && !shouted && (sameTitle(onPage.title, file.title) || !file.title) ? onPage.title : file.title;
  const notes = file.notes.filter(n => !sameTitle(n, title));
  return {
    title: notes.length ? `${title} (${notes.join(', ')})` : title,
    fromPage: title === onPage?.title,
    notes,
    artist: onPage?.artist || '',
    key: onPage?.key || file.key,
    text: songs.map(s => s.text).join('\n\n'),
    firstPage: 1,
    lastPage: Math.max(1, pages.length),
  };
}

/**
 * One PDF that is one song, as a chart: when every page of it with words on
 * reads as one (readsAsChart, below). `pages` as extractSheetPages reads them,
 * with any chords drawn above the lyrics already put into them. Returns
 * { title, artist, key, youtubeUrl, capo, text }, or null — not one song, or not a
 * chart Cue can read throughout, and it comes in as the PDF.
 */
export function sheetChart(pages = [], fileName = '') {
  const info = sheetInfo(pages, [], fileName);
  if (!info) return null;
  const round = roundBracketChords(pages).pages
    .map(p => ({ ...p, lines: p.lines.filter(l => !printedByBrowser(l.text)) }));
  const reads = (some) => { const worded = some.filter(p => p.lines.length); return worded.length > 0 && worded.every(readsAsChart); };
  let read = round, copies = null, from = null;
  if (!reads(round)) {
    // The song twice over, and one copy reads: that one is the chart, and the
    // copies go to the page picker to choose between (sheetPickerStart).
    const found = sheetCopies(round).map(nums => ({ pages: nums, chart: reads(nums.map(n => round[n - 1])) }));
    from = found.find(c => c.chart)?.pages;
    if (!from) return null;
    copies = found;
    read = from.map(n => round[n - 1]);
  }
  const chart = chartFromPages(read, info.title);
  if (!chart?.text.trim()) return null;
  return {
    title: info.title, artist: info.artist || chart.artist, key: info.key || chart.key || '', youtubeUrl: chart.youtubeUrl, capo: chart.capo, text: chart.text,
    ...(copies ? { copies, pages: from } : {}),
  };
}

// A chord website's PDF often has the song twice: Doctor Uke's has it with
// chord diagrams over the words, then again with the chord names over them —
// and the diagrams are drawings, with no names in the text to read. Each copy
// starts with the heading the first page starts with ("APRIL COME SHE
// WILL-Paul Simon"); a page that goes on with the same song heads itself
// otherwise ("p.2. April Come She Will"). Returns each copy's page numbers,
// from 1, or [] when the song is there once.
//
// A sheet, not a book: a book can start every page with the same line — Jim's
// has "Date Created - Jul-22 ,2026" on all 5,155 — and that is a running head,
// not 5,155 copies of one song. Doctor Uke's has two copies; COPIES_MAX allows
// for a third and a fourth.
const COPIES_MAX = 4;
function sheetCopies(pages) {
  if (pages.length >= REPORT_PAGES_MIN) return [];
  const head = (p) => p.lines[0]?.text.replace(/\s+/g, ' ').trim().toLowerCase() || null;
  const first = head(pages[0] || { lines: [] });
  if (!first || !titleWorthy(first)) return [];
  const starts = pages.map((p, i) => (head(p) === first ? i : -1)).filter(i => i >= 0);
  if (starts.length < 2 || starts.length > COPIES_MAX) return [];
  return starts.map((s, k) => Array.from({ length: (starts[k + 1] ?? pages.length) - s }, (_, j) => s + j + 1));
}

// ---- What the report says ---------------------------------------------------

/**
 * Where you are in several PDFs picked together, which come up one book at a
 * time: "PDF 2 of 3 · 1 more after this". `from` to `to` are the PDFs on screen,
 * counted from 1 — more than one for the sheets, which share a list.
 */
export function stepWords({ from, to, total }) {
  const one = from === to;
  const where = one ? `PDF ${from} of ${total}` : `PDFs ${from}–${to} of ${total}`;
  const left = total - to;
  return `${where} · ${left ? `${left} more after ${one ? 'this' : 'these'}` : `the last ${one ? 'one' : 'of them'}`}`;
}

export const VERDICT_WORDS = { ok: 'Looks right', check: 'Check the list', cant: 'Can’t split this book' };

const plural = (n, one, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

// A batch of separate PDFs, one song each, as a report the same dialog can show.
// `sheets` are sheetInfo results with `fromPage` (title read off the page) and
// `notes` (notes kept from the file name).
export function sheetsReport(sheets) {
  const fromFile = sheets.filter(s => !s.fromPage).length;
  const reasons = fromFile > sheets.length * ODD_TITLES_MAX
    ? [`For ${plural(fromFile, 'PDF')}, Cue couldn’t read a title on the page and used the file name.`] : [];
  return {
    kind: 'sheets', how: 'sheets', verdict: reasons.length ? 'check' : 'ok', reasons,
    tidied: { notes: sheets.filter(s => s.notes?.length).length },
    songs: sheets, pages: sheets.length,
  };
}

/**
 * The report's sentences, in the order the design settled: what the book is,
 * how the songs were found, how they come in, what was tidied — once, as a
 * summary, never per row — and what is already in the library.
 */
export function reportLines(report, inLibrary = 0) {
  const n = report.songs.length;
  const lines = [];
  lines.push({
    square: 'Charts with chords in [square brackets].',
    round: 'Charts with chords in (round brackets). They become [square brackets], the way Cue writes them.',
    mixed: 'Charts with chords in [square brackets], and some in (round brackets). The round ones become square, the way Cue writes them.',
    over: 'Charts with the chords written above the lyrics.',
    none: 'Sheets whose chords aren’t written in brackets.',
    pictures: 'Pictures of pages, not text.',
    sheets: `${plural(n, 'PDF')}, one song each.`,
  }[report.kind] || '');
  if (report.byPages) return byPagesLines(report, inLibrary);
  // How well it reads, where that's news: not for a book of charts that all read.
  const { score } = report;
  const scored = score?.read > 0 && (score.level !== 'high' || report.chartPages > 0);
  const scoreLine = !scored ? null
    : score.level === 'low' ? `Cue can read only ${score.read} of its ${plural(score.songs, 'song page')}, so they start as PDFs.`
    : score.level === 'shaky' ? `Cue can read ${score.read} of its ${plural(score.songs, 'song page')}, but many need checking. To bring them all in as PDFs, tick Make all PDFs when you pick the songs.`
    : score.level === 'mid' ? `Cue can read ${score.read} of its ${plural(score.songs, 'song page')}. Look them over as you pick, because some may have chords out of place.`
    : `Cue can read ${score.read} of its ${plural(score.songs, 'song page')}.`;
  if (scoreLine && report.verdict === 'cant') return [...(['square', 'round', 'mixed'].includes(report.kind) ? lines : []), scoreLine];
  // The reason already says what a book of pictures or of chords-above-lyrics
  // is; the kind is only worth adding where the reason is about the split.
  if (report.verdict === 'cant') return ['square', 'round', 'mixed'].includes(report.kind) ? lines : [];

  lines.push({
    bookmarks: report.fromContents ? `Cue found ${plural(n, 'song')} from the book’s bookmarks and its contents page.` : `Cue found ${plural(n, 'song')} from the book’s bookmarks.`,
    contents: `Cue found ${plural(n, 'song')} from the links on its contents page.`,
    titles: report.byLook
      ? `Cue found ${plural(n, 'song')} by the large title at the top of each, ${report.byLook === 1 ? 'one of them' : `${report.byLook} of them`} by ${report.byLook === 1 ? 'its page beginning' : 'their pages beginning'} the way the book’s songs do.`
      : `Cue found ${plural(n, 'song')} by the large title at the top of each.`,
    bylines: `Cue found ${plural(n, 'song')} by the title and “by …” line at the top of each.`,
    pages: `Cue found ${plural(n, 'page')} and made each one a song.`,
    sheets: 'Titles, writers and keys are read from the top of each first page.',
  }[report.how]);
  const charts = report.kind === 'sheets' ? report.songs.filter(s => s.chart).length : 0;
  lines.push(report.kind !== 'sheets' ? 'They come in as charts you can edit and transpose.'
    : charts === n ? 'Cue can read every one as a chart, so they come in as charts you can edit and transpose.'
    : charts ? `Cue can read ${charts} of them as ${charts === 1 ? 'a chart' : 'charts'} you can edit and transpose. The rest come in as PDF pages, exactly as printed.`
    : 'They come in as PDF pages, exactly as printed.');
  if (scoreLine) lines.push(scoreLine);

  lines.push(...tidyLines(report, inLibrary));
  return lines;
}

// The same for a book whose songs come in each their own way (byPages).
function byPagesLines(report, inLibrary) {
  const songs = report.songs.filter(s => !s.noChords);
  const charts = songs.filter(s => s.chart).length, doubts = songs.filter(s => s.doubt).length;
  const { level } = report.score || {};
  return [
    report.kind === 'pictures' ? 'Pictures of pages, not text.'
      : report.kind === 'over' || report.kind === 'none' ? 'Charts with the chords written above the lyrics. Cue puts them into the lyrics in [square brackets].'
      : report.chartPages ? 'Charts of different kinds: some with chords in brackets, some with the chords above the lyrics. Cue puts them all in [square brackets].' : '',
    {
      bookmarks: report.fromContents ? `Cue found ${plural(songs.length, 'song')} from the book’s bookmarks and its contents page.` : `Cue found ${plural(songs.length, 'song')} from the book’s bookmarks.`,
      contents: `Cue found ${plural(songs.length, 'song')} from the links on its contents page.`,
    }[report.how],
    !charts ? 'They come in as PDF pages, exactly as printed.'
      : level === 'low' ? `Cue can read only ${charts} of them as charts, so they start as PDFs.`
      : charts === songs.length ? 'They come in as charts you can edit and transpose.'
      : `Cue can read ${charts} of them as charts you can edit and transpose. The rest come in as PDF pages, exactly as printed.`,
    level !== 'low' && doubts ? `${plural(doubts, 'chart')} ${doubts === 1 ? 'is' : 'are'} marked Check, because some chords may be out of place.` : '',
    ...tidyLines(report, inLibrary),
  ].filter(Boolean);
}

// What was tidied, and what you already have.
function tidyLines(report, inLibrary) {
  const lines = [];
  const t = report.tidied || {};
  const did = [
    t.version && `removed version numbers from ${plural(t.version, 'title')}`,
    t.difficulty && `removed “Difficulty” from ${plural(t.difficulty, 'title')}`,
    t.key && `moved the key out of ${plural(t.key, 'title')}`,
    t.artist && `took the artist from ${plural(t.artist, 'title')}`,
    t.notes && `kept the file name’s note, like “(shorter)”, on ${plural(t.notes, 'title')}`,
  ].filter(Boolean);
  if (did.length) lines.push(`Tidied: ${did.join('; ')}.`);
  if (inLibrary) lines.push(`${inLibrary} ${inLibrary === 1 ? 'is' : 'are'} already in your library and left unticked.`);
  return lines;
}

// ---- The page picker ----------------------------------------------------------
//
// For a book the report can't split — chords above the lyrics, pages that are
// pictures — or one whose split needs fixing, you mark the pages yourself:
// each is the start of a NEW song, more of the SAME song, or LEFT OUT. Each
// song then comes in as a chart when every one of its pages reads as one, and
// otherwise as its own PDF, exactly as printed (pdfCut.js).

// A title is looked for this far down a page.
const PAGE_TITLE_LINES = 4;
const STARTS_BY = /^\s*(?:(?:written|words|music|lyrics)(?:\s+(?:and|&)\s+\w+)*\s+)?by\s*:?\s+\p{L}/iu;
const TITLE_THEN_BY = /^(.*?\p{L}.*?)\s+by\s+(\p{Lu}.*)$/u;
const ROUND_CHORD = /\([A-G][#b♯♭]?[^)\s]{0,6}\)/;
// A title stands out from the page's ordinary text by at least this much.
const PAGE_TITLE_RATIO = 1.1;
// Text whose font has lost its letters comes out as other letters entirely —
// Happy Ukulele's "ĐƌŽƐƐƚŚĞ…" — and two pages printed side by side run their
// lines together, "OFGauld". Neither is a title; "Page 10" is better.
const GARBLED = /[\u0100-\u024F\u0370-\u03FF\u0400-\u04FF]/gu;
const RUN_TOGETHER = /\p{Lu}{2,}\p{Ll}{2,}|\p{Ll}{2,}\p{Lu}{2,}/u;
// A split whose songs average more pages than this has run songs together;
// the picker starts from one song a page instead.
const PICKER_PAGES_PER_SONG = 2.5;

// A book that sets every song's title over its artist in a font of their own
// (Stewart Greenhill's: "Africa" over "Toto", both in bold, the lyrics in
// Times) says so on nearly every page, and there the font is the surer sign:
// the sizes shrink to fit the column, and the artist is often set a point
// LARGER than the title. Nearly every: other books have a second font at the
// top of many pages too — Moselele's artist, a chord line, "[intro]" — but on
// no more than 60% of them, against Stewart Greenhill's 99%.
const TITLE_OVER_ARTIST_SHARE = 0.9;
const TITLE_OVER_ARTIST_MIN = 3;
// Lines from both columns come down the page together, so the artist can be
// the fifth line read.
const FONT_HEAD_LINES = 6;
// A page with no text at all in a book that is nearly all text is the song
// before it running on — Stewart Greenhill's put chord diagrams that didn't fit
// on a page of their own.
const TEXT_BOOK_SHARE = 0.8;

// The two lines at the top of a page set in one font that isn't the page's
// own: [title, artist] in a book that does that. A lyric from the second
// column can come first — it may sit a little higher than the title — so it
// is the top few lines, not the first two, and the left column of each. Empty
// when there aren't two such lines.
function fontHead(lines = []) {
  const counts = new Map();
  for (const l of lines) if (l.font) counts.set(l.font, (counts.get(l.font) || 0) + 1);
  if (counts.size < 2) return [];
  const body = [...counts].reduce((a, b) => (b[1] > a[1] ? b : a))[0];
  const head = lines.slice(0, FONT_HEAD_LINES).map(l => (l.pieces ? l.pieces[0] : l))
    .filter(x => x.font && x.font !== body && x.text.trim());
  return head.length >= 2 && head[0].font === head[1].font ? [head[0].text.trim(), head[1].text.trim()] : [];
}

// Could this line of a page be a song's title, going by its words alone?
function worthyTitle(t) {
  const letters = (t.match(/\p{L}/gu) || []).length;
  if (!titleWorthy(withoutKeyMark(t)) || !/\p{L}{3}/u.test(t) || withoutKeyMark(t).includes('[') || ROUND_CHORD.test(t) || STARTS_BY.test(t) || t.length > 70) return false;
  return (t.match(GARBLED) || []).length <= letters * 0.25 && !RUN_TOGETHER.test(t);
}

// The title on one page, read the way a reader would: the largest line with a
// word in it near the top, and a "by" line under it or after it for the artist.
// In a book of titles over artists (`titleOverArtist`), the first line in the
// heading font, and the one after it. `lines` are the page's own
// (bookContent). Null when nothing looks like one.
export function pageTitle(lines = [], { titleOverArtist = false } = {}) {
  if (titleOverArtist) {
    const [title, artist = ''] = fontHead(lines);
    if (title && titleWorthy(withoutKeyMark(title)) && /\p{L}{3}/u.test(title) && !withoutKeyMark(title).includes('[')) {
      const t = tidySong({ title, artist: artist.replace(BY_LINE, '') });
      return { title: t.title, artist: t.artist, key: t.key };
    }
  }
  const counts = new Map();
  for (const l of lines) { const h = Math.round(l.height); if (h > 0) counts.set(h, (counts.get(h) || 0) + 1); }
  let body = 0, most = -1;
  for (const [h, c] of counts) if (c > most || (c === most && h < body)) { body = h; most = c; }
  const top = lines.slice(0, PAGE_TITLE_LINES);
  let best = -1;
  top.forEach((l, i) => {
    if (!worthyTitle(l.text.trim())) return;
    if (lines.length > 1 && l.height < body * PAGE_TITLE_RATIO) return;
    if (best < 0 || l.height > top[best].height + 0.5) best = i;
  });
  // Set no larger than the lyrics, but with its "Words & Music by" under it.
  if (best < 0 && worthyTitle(top[0]?.text.trim() || '') && STARTS_BY.test(top[1]?.text || '')) best = 0;
  if (best < 0) return null;
  let title = top[best].text.trim(), artist = '';
  const next = lines[best + 1]?.text || '';
  const inline = TITLE_THEN_BY.exec(title);
  if (STARTS_BY.test(next)) artist = next.replace(BY_LINE, '');
  else if (inline) [, title, artist] = inline;
  const t = tidySong({ title, artist });
  return { title: t.title, artist: t.artist, key: t.key };
}

// Can Cue read this page as a chart? Yes when it has lyrics with chords in
// them, square or round brackets, at least as many as lines of chords alone
// over the lyrics, and its letters are letters. The picker marks each page with
// the answer, and a song whose every page says yes can come in as a chart.
const INLINE_CHORD = /\[[^\]\s][^\]]*\]/;
const CHORDS_ALONE = /^\s*(?:[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add)?\d{0,2}(?:\/[A-G][#b♯♭]?)?\s+){1,}[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add)?\d{0,2}(?:\/[A-G][#b♯♭]?)?\s*$/;
// SHEET MUSIC, SCANNED. The text layer over a page of staves holds the staves
// too, read as letters — "r Ir r r", "J IJ J IJ", "•••••" for the dots of its
// chord diagrams — or as the music font's own, "œ ˙". The chords and the words
// are there as well, so it passed for a chart (MCCR Folk Jam's hymns,
// 2026-12-19). Only a page Cue placed the chords on is asked: of 56 books'
// pages, the staves have 4 to 24 such lines and no other page has more than one.
const STAVES = /^[^\p{L}\p{N}\s]*(?:[rjJlœ˙ˇ]|[•~§]+|[IJrlFE]{2,4})[^\p{L}\p{N}\s]*$/u;
const STAVE_LINES = 4;
function sheetMusic(page) {
  let n = 0;
  for (const l of page.lines) {
    const t = l.text.replace(/\[[^\]]*\]/g, ' ').trim();
    // Tab is dashes; a line with a word on it is the song's.
    if (t && !/\p{L}{3}/u.test(t) && !t.includes('--') && t.split(/\s+/).some(w => STAVES.test(w)) && ++n >= STAVE_LINES) return true;
  }
  return false;
}
function readsAsChart(page) {
  if (page.placed && sheetMusic(page)) return false;
  let inline = 0, over = 0, letters = 0, garbled = 0;
  for (const l of page.lines) {
    const words = l.text.replace(/\[[^\]]*\]/g, '');
    if (INLINE_CHORD.test(l.text) && /\p{L}{3}/u.test(words)) {
      inline++;
      letters += (words.match(/\p{L}/gu) || []).length;
      garbled += (words.match(GARBLED) || []).length;
    } else if (CHORDS_ALONE.test(l.text)) over++;
  }
  return inline > 0 && inline >= over && garbled <= letters * 0.25;
}

/**
 * A book's pages for the page picker: each with any chords above its lyrics
 * already put into them (`over`, from extractSongbookPages). The report keeps
 * to the lines as printed, because a book's split goes wrong on these: with its
 * chords gone from the row above, a lyric can look like a title.
 */
export function overPages(pages = []) {
  return pages.map(({ over, ...p }) => (over ? { ...p, lines: over, placed: true } : p));
}

// HOW WELL A BOOK READS. The share of its song pages that read as charts sets
// where it starts: Campfire's 4% says its two pages that pass are luck, and a
// book like that is better as PDFs. Measured on 44 real books, 36 are at 89% or
// better, four at 68-87%, and only pictures, garbled text and Campfire below.
//
// Covers and contents don't count against a book, or a short one like School
// would look far worse than it is: 58% of its pages, 87% of its songs.
const SCORE_HIGH = 0.85;
const SCORE_LOW = 0.25;
// A book only partly read, and with this share of what it did read worth a look,
// is one where checking the charts may take longer than they're worth, so the
// report points to Make all PDFs. All three Santa Cruz books are (29-48%).
// Farmers Market's yellow is as common in places, but nine in ten of its pages
// read. It still starts with its marks: you can't choose by colours you can't see.
const DOUBT_SHARE = 0.25;
const LEADERS = /\.{6,}/;
const CONTENTS = /^\s*(?:contents|index|table of contents)\b/i;
const BRACKET_CHORD = /\[[^\]\s]+\]|\([A-G][#b♯♭]?m?\d?\)/;
const lyricWords = (t) => (t.replace(/\[[^\]]*\]/g, ' ').replace(/\([A-G][^)\s]{0,6}\)/g, ' ').match(/\p{L}{2,}/gu) || []).length;

// Has this page a song on it? Chords of some kind, and lines of words: a page
// of chord diagrams has the one and an index the other.
function songPage(page) {
  const lines = page.lines;
  if (lines.some(l => LEADERS.test(l.text)) || lines.slice(0, 5).some(l => CONTENTS.test(l.text))) return false;
  return lines.some(l => BRACKET_CHORD.test(l.text) || isChordLine(l.text)) && lines.filter(l => lyricWords(l.text) >= 2).length >= 4;
}

/**
 * How well a book reads: { songs, read, level }, `songs` its pages with a song
 * on them, `read` how many of those read as charts, and `level` 'high', 'mid',
 * 'shaky' (mid, with many of them worth a look) or 'low'. `pages` as overPages
 * gives them.
 */
export function chartScore(pages = []) {
  const chances = pageChances(pages);
  const songs = pages.filter(songPage).length;
  const read = pages.filter((p, i) => chances[i] && songPage(p)).length;
  const rate = songs ? read / songs : 0;
  const doubts = pageDoubts(pages).filter((d, i) => d && chances[i]).length;
  const level = rate >= SCORE_HIGH ? 'high' : rate < SCORE_LOW ? 'low' : doubts >= DOUBT_SHARE * read ? 'shaky' : 'mid';
  return { songs, read, level };
}

// A CHART TO LOOK OVER. A page in brackets has its chords where its author put
// them. On one with chords above the lyrics Cue placed them itself, so that's
// where a chart can be wrong though it passes. Not "wrong", then, but worth a
// look: rows of chords that reached no lyric, scraps of chords left on their
// own, or a page of lyrics with hardly a chord in it.
const CHORD_SCRAP = /^[A-G♭♯#b\d\s/m+-]*(?:dim|sus|maj|aug)?[\d\s]*$/;
const DOUBT_ROWS = 2;
const DOUBT_LYRICS = 6;
const DOUBT_CHORDED = 0.3;
function doubtful(lines) {
  let rows = 0, scraps = 0, lyrics = 0, chorded = 0;
  lines.forEach((l, i) => {
    const t = l.text.trim();
    const chord = BRACKET_CHORD.test(t);
    const words = lyricWords(t);
    const next = lines[i + 1];
    if (chord && !words && next && !BRACKET_CHORD.test(next.text) && lyricWords(next.text) >= 3) rows++;
    if (!chord && /[A-G\d]/.test(t) && (isChordLine(t) || (t.length <= 10 && /\s/.test(t) && CHORD_SCRAP.test(t)))) scraps++;
    if (words >= 3) { lyrics++; if (chord) chorded++; }
  });
  return rows >= DOUBT_ROWS || scraps >= DOUBT_ROWS || (lyrics >= DOUBT_LYRICS && chorded < lyrics * DOUBT_CHORDED);
}

/**
 * Every page's answer, in the order of the book: true for a page Cue placed the
 * chords on and thinks is worth a look. `pages` as overPages gives them.
 */
export function pageDoubts(pages = []) {
  return pages.map(p => !!p.placed && doubtful(p.lines));
}

/**
 * Every page's answer, in the order of the book: true when it reads as a chart.
 */
export function pageChances(pages = []) {
  return roundBracketChords(pages).pages.map(readsAsChart);
}

/**
 * The charts for the songs picked out by hand, one per song: { artist,
 * youtubeUrl, text }, or null for a song that comes in as PDF pages — any of
 * its pages that doesn't read as a chart, or `chart: false` on the song (you
 * asked for the pages).
 */
export function pickedCharts(pages = [], songs = []) {
  const round = roundBracketChords(pages).pages;
  const chances = round.map(readsAsChart);
  const content = bookContent(round);
  return songs.map(s => (s.chart !== false && s.pages.every(p => chances[p - 1])
    // Where chord diagrams were taken out (withoutDiagramText) goes too: the
    // writer's line under them is still close under the title.
    ? chartFromPages(s.pages.map(p => ({ lines: content[p - 1], links: round[p - 1].links || [], ...(round[p - 1].diagrams ? { diagrams: round[p - 1].diagrams } : {}) })), s.title)
    : null));
}

/**
 * Where the picker starts. From the split when the report could make one — the
 * report did the work, and the picker is for fixing it — or when the book's
 * bookmarks found its songs, with pages no song claimed (the cover, the
 * contents) left out. Otherwise every page is a song
 * of its own: most songs in these books fit on a page, and a page turn is one
 * tap to make "Same song".
 *
 * Returns { marks: ['start' | 'same' | 'skip', ...] one per page,
 *           titles: { [page]: { title, artist, key } } for every page,
 *           chances: [true | false, ...] one per page, from pageChances }.
 */
export function pickerStart(report, pages = []) {
  const n = pages.length;
  const content = bookContent(pages);
  const titles = {};
  const withText = content.filter(c => c.length).length;
  const titleOverArtist = content.filter(c => fontHead(c).length === 2).length
    >= Math.max(TITLE_OVER_ARTIST_MIN, withText * TITLE_OVER_ARTIST_SHARE);
  let marks;
  // A book's bookmarks say where its songs start even when its chords can't be
  // read — Farmers Market has one per song, chords above the lyrics.
  const split = (report.verdict !== 'cant' || report.how === 'bookmarks')
    && report.songs.length && n / report.songs.length <= PICKER_PAGES_PER_SONG;
  if (split) {
    marks = Array(n).fill('skip');
    for (const s of report.songs) {
      // "No chords" means no chords Cue can read — every song, in a book whose
      // chords sit above the lyrics. There, only a contents page is left out.
      const notASong = report.verdict === 'cant' ? NOT_A_SONG.test(s.title) : s.noChords && !s.pictureOnly;
      if (notASong) continue;
      for (let p = s.firstPage; p <= Math.min(s.lastPage, n); p++) if (marks[p - 1] === 'skip') marks[p - 1] = 'same';
      if (marks[s.firstPage - 1] !== 'start') {
        marks[s.firstPage - 1] = 'start';
        // Under a title in a book of chords above the lyrics, the "artist" Cue
        // found is as often a chord line or a label ("CCHORUS").
        const artist = report.verdict === 'cant' && /chorus|verse|intro|bridge|outro/i.test(s.artist || '') ? '' : s.artist || '';
        titles[s.firstPage] = { title: s.title, artist, key: s.key || '' };
      }
    }
  } else {
    marks = Array(n).fill('start');
    if (titleOverArtist && withText >= n * TEXT_BOOK_SHARE) for (let p = 2; p <= n; p++) if (!content[p - 1].length) marks[p - 1] = 'same';
  }
  const heads = bookHeads(pages);
  for (let p = 1; p <= n; p++) {
    if (titles[p]) continue;
    // A first line set a little larger than the lyrics, too little for
    // pageTitle, is still the page's title if you make it a song (heads).
    const h = heads[p - 1];
    const found = pageTitle(content[p - 1], { titleOverArtist })
      || (h?.worthy && h.big && h.titleCase ? (({ title, artist, key }) => ({ title, artist, key }))(tidySong({ title: h.text })) : null);
    // In a book that heads every song with its title and artist, a page with
    // neither is the song before it carried over.
    if (!found && titleOverArtist && !split && p > 1 && marks[p - 1] === 'start') marks[p - 1] = 'same';
    titles[p] = found || { title: `Page ${p}`, artist: '', key: '' };
  }
  // A contents or index page, wherever the report or the page itself names it,
  // and the pages after the last song.
  if (!split) {
    for (const s of report.songs) if (NOT_A_SONG.test(s.title)) marks[s.firstPage - 1] = 'skip';
    for (let p = 1; p <= n; p++) if (NOT_A_SONG.test(titles[p].title)) marks[p - 1] = 'skip';
    for (const p of backPages(content, titles)) marks[p - 1] = 'skip';
  }
  const chances = pageChances(pages);
  // A book that reads badly starts as PDFs, each one still a tap from a chart.
  const asPdf = report.score?.level === 'low' ? chances.flatMap((c, i) => (c ? [i + 1] : [])) : [];
  // How each page begins, for the picker to offer the pages like one you made
  // a new song (pagesLike), and the songs found by the book's look (bookLook).
  const looks = split ? report.songs.filter(s => s.byLook).map(s => s.firstPage) : [];
  return { marks, titles, chances, doubts: pageDoubts(pages), asPdf, heads, looks, texts: content.map(c => c.map(l => l.text.replace(/\[[^\]]*\]/g, '')).join(' ')) };
}

// THE BACK OF A BOOK. After its last song a book often has pages that are no
// song: thanks, a page about the author, one for notes, a chord chart. The Happy
// Ukulele Songbook ends with five (2026-11-16): two pages of chord diagrams,
// pictures with no text, then "Thanks to these Amazing people…", "About Satya"
// and "Notes:". Words-per-line can't tell its thanks from a lyric — some of its
// songs run longer lines — but a heading can.
//
// From the last page back: pages with such a heading and no chords, a chord
// chart's heading whatever is under it, and pages with no text at all, which
// can't be told from a chord chart. They're left out only when one of them is
// named: a book that ends in pictures alone may end in songs. A picture of a
// song just before a thank-you page is left out with it — the picker shows it,
// and one tap brings it back.
const BACK_MATTER = /^(?:notes?|(?:special |many |big )?thanks\b.*|thank you\b.*|acknowledge?ments?|credits|sources|afterword|glossary|about (?:the )?(?:authors?|editors?|compilers?|book|this book|us|me))\W*$/i;
const ABOUT_NAME = /^About \p{Lu}\p{Ll}+(?: \p{Lu}\p{Ll}+)?\W*$/u;
const CHORD_CHART = /^(?:(?:ukulele|uke|guitar) )?chord (?:charts?|choir|diagrams?|library|reference|dictionary|finder|fingerings?)\W*$/i;
function backPages(content, titles) {
  const out = [];
  let named = false;
  for (let p = content.length; p >= 1; p--) {
    const lines = content[p - 1];
    if (!lines.length) { out.push(p); continue; }
    const title = titles[p]?.title || '';
    const chords = lines.some(l => BRACKET_CHORD.test(l.text) || isChordLine(l.text));
    if (!CHORD_CHART.test(title) && (chords || !(BACK_MATTER.test(title) || ABOUT_NAME.test(title)))) break;
    out.push(p);
    named = true;
  }
  return named ? out : [];
}

/**
 * Where the picker starts for one song printed more than once (sheetCopies):
 * each copy a song of its own, all under the title read for the sheet, so you
 * choose between them — the copy that reads as a chart, the one with its
 * chord diagrams. Its heading on every copy would otherwise be taken for the
 * running head a book repeats on its pages, and left out. No new set: it is
 * one song. `pages` as extractSheetPages reads them. null when the song is
 * there once.
 */
export function sheetPickerStart(pages = [], fileName = '') {
  const clean = pages.map(p => ({ ...p, lines: p.lines.filter(l => !printedByBrowser(l.text)) }));
  const copies = sheetCopies(clean);
  if (!copies.length) return null;
  const info = sheetInfo(copies[0].map(n => pages[n - 1]), [], fileName);
  const song = { title: info?.title || fromFileName(fileName).title || 'Page 1', artist: info?.artist || '', key: info?.key || '' };
  const marks = pages.map(() => 'same');
  for (const c of copies) marks[c[0] - 1] = 'start';
  const titles = Object.fromEntries(pages.map((_, i) => [i + 1, song]));
  return { marks, titles, chances: pageChances(clean), makeSet: false };
}

/**
 * Which rows of the report's list a search keeps: the positions of the songs
 * with every word typed in their title or artist, in any order, whatever the
 * case or accents. `titles` are the titles fixed by hand, by position.
 */
export function songsMatching(songs = [], query = '', titles = {}) {
  const words = searchWords(query);
  return songs.map((_, i) => i).filter(i => hasWords(`${titles[i] ?? songs[i].title} ${songs[i].artist || ''}`, words));
}

const foldSearch = (t) => (t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[‘’ʼ′]/g, "'");
const searchWords = (query) => foldSearch(query).split(/\s+/).filter(Boolean);
const hasWords = (text, words) => { const t = foldSearch(text); return words.every(w => t.includes(w)); };
// Both screens find a song by its title or artist the same way: every word you
// type, in any order, anywhere in them (songsMatching). So the first screen and
// the page picker find the same songs and give the same count.
//
// The picker also looks in the words printed on each page, and there the search
// is an exact phrase: these words, whole and in this order. Words apart, or
// inside other words, don't count — "Hey Jude" isn't a song with "hey" in one
// line and "Jude" in another. Case, accents, punctuation and apostrophes don't
// matter.
const phraseOf = (t) => foldSearch(t).replace(/'/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
const hasPhrase = (text, phrase) => ` ${phraseOf(text)} `.includes(` ${phrase} `);

// The pages a search finds: `heads`, those whose title or artist has it, and
// `others`, those with it only in their words. null with nothing typed. A page
// keeps the title it started with as well as any fixed by hand (`titles`), so
// it can't vanish from the list while its title is being typed.
function pageHits(start = {}, titles = {}, query = '') {
  const words = searchWords(query);
  if (!words.length) return null;
  const phrase = phraseOf(query);
  const heads = [], others = [];
  for (let p = 1; p <= (start.marks || []).length; p++) {
    const own = [start.titles?.[p], titles[p]];
    if (own.some(t => t && hasWords(`${t.title || ''} ${t.artist || ''}`, words))) heads.push(p);
    else if (phrase && hasPhrase(start.texts?.[p - 1], phrase)) others.push(p);
  }
  return { heads, others };
}

/** The pages a search finds, those found by title or artist first. null with nothing typed. */
export function pagesMatching(start = {}, titles = {}, query = '') {
  const hits = pageHits(start, titles, query);
  return hits && [...hits.heads, ...hits.others];
}

// Is page `q` more of the song before it? So Cue marked it, or you did. Cue's
// mark counts even once you've left the page out, which is the point: after
// Leave out all, it still knows a song's second page from a new one.
const continues = (cue, marks, q) => cue[q - 1] === 'same' || marks[q - 1] === 'same';

/** Every page of the song page `p` is in: from its first page to its last. */
export function songAround(cue = [], marks = [], p = 1) {
  let first = p, last = p;
  while (first > 1 && continues(cue, marks, first)) first--;
  while (last < marks.length && continues(cue, marks, last + 1)) last++;
  return Array.from({ length: last - first + 1 }, (_, i) => first + i);
}

/**
 * What a search finds, each song with all its pages (songAround), in the order
 * found, a song found on two of its pages once:
 *   songs  the songs it counts, as lists of pages: those found by title or
 *          artist, the same songs the first screen finds. Only when there are
 *          none, the songs with it in their words.
 *   more   songs with it only in their words, shown after but not counted.
 *   pages  every page to show, the counted songs' first.
 * A page Cue left out that nobody has put back, the contents page that names
 * every song, is shown but isn't a song. null with nothing typed.
 */
export function songsFound(start = {}, titles = {}, query = '', marks = start.marks || []) {
  const hits = pageHits(start, titles, query);
  if (!hits) return null;
  const cue = start.marks || [];
  const seen = new Set();
  const group = (list) => {
    const groups = [];
    for (const p of list) {
      if (seen.has(p)) continue;
      const pages = songAround(cue, marks, p);
      pages.forEach(q => seen.add(q));
      groups.push(pages);
    }
    return groups;
  };
  const heads = group(hits.heads), others = group(hits.others);
  const leftOut = (pages) => cue[pages[0] - 1] === 'skip' && marks[pages[0] - 1] === 'skip';
  const counted = heads.length ? heads : others;
  const more = heads.length ? others : [];
  return { songs: counted.filter(g => !leftOut(g)), more, pages: [...counted, ...more].flat() };
}

/** Keep only these songs, each whole, and leave out every other page. */
export function onlyThese(marks = [], songs = []) {
  const out = marks.map(() => 'skip');
  for (const pages of songs) pages.forEach((p, i) => { out[p - 1] = i ? 'same' : 'start'; });
  return out;
}

/**
 * Mark page `p` as `m` ('start', 'same' or 'skip'), with the rest of its song:
 *  - a page left out that becomes New song brings back the pages Cue had as
 *    the rest of its song, if they're left out too: after Leave out all, one
 *    tap brings a song back whole;
 *  - a song's first page left out takes its Same song pages with it. Left
 *    behind, they'd join whichever song came before, or with none before them
 *    be a song on their own. A first page is one Cue had as New song, or one
 *    with nothing kept before it. A page left out from the middle of a song (an
 *    advert, say) leaves the rest as they are.
 * `cue` is Cue's own marks.
 */
export function setMark(marks = [], cue = [], p = 1, m = 'start') {
  const out = [...marks];
  const was = out[p - 1];
  out[p - 1] = m;
  if (m === 'start' && was === 'skip') {
    for (let q = p + 1; q <= out.length && cue[q - 1] === 'same' && out[q - 1] === 'skip'; q++) out[q - 1] = 'same';
  }
  const firstPage = cue[p - 1] === 'start' || p === 1 || out[p - 2] === 'skip';
  if (m === 'skip' && firstPage) {
    for (let q = p + 1; q <= out.length && out[q - 1] === 'same'; q++) out[q - 1] = 'skip';
  }
  return out;
}

/** A tap on page `p` moves it on: New song, Same song, Leave out (setMark). */
export function tapMark(marks = [], cue = [], p = 1) {
  const NEXT = { start: 'same', same: 'skip', skip: 'start' };
  return setMark(marks, cue, p, NEXT[marks[p - 1]]);
}

/**
 * The songs Just these keeps: those found that you haven't left out since. If
 * you've left them all out — after Leave out all, say — all of them.
 */
export function songsToKeep(songs = [], marks = []) {
  const kept = songs.filter(pages => pages.some(p => marks[p - 1] !== 'skip'));
  return kept.length ? kept : songs;
}

/**
 * The picker's songs with how each comes in: `reads` when every page reads as a
 * chart, and `chart` when it will come in as one, which it won't if any of its
 * pages is in `asPdf`, the pages of songs you switched to a PDF.
 */
export function chartSongs(songs = [], chances = [], asPdf = new Set()) {
  return songs.map(s => {
    const reads = s.pages.every(p => chances[p - 1]);
    return { ...s, reads, chart: reads && !s.pages.some(p => asPdf.has(p)) };
  });
}

/**
 * Tapping Chart or PDF on page `p`: the whole of its song changes, whichever
 * page was tapped. Returns the new `asPdf`. A song that can't be a chart, and a
 * page in no song, leave it as it was.
 */
export function switchChart(songs = [], asPdf = new Set(), p = 0) {
  const song = songs.find(s => s.pages.includes(p));
  if (!song?.reads) return asPdf;
  const next = new Set(asPdf);
  for (const n of song.pages) if (song.chart) next.add(n); else next.delete(n);
  return next;
}

/**
 * The songs the marks make: [{ title, artist, key, pages: [n…], firstPage,
 * lastPage }]. A "Same song" with no song before it starts one — there is
 * nothing for it to be the same as. A left-out page in the middle of a song
 * (an advert) is just not in it.
 */
export function songsFromMarks(marks = [], titles = {}) {
  const songs = [];
  let cur = null;
  marks.forEach((m, i) => {
    const p = i + 1;
    if (m === 'skip') return;
    if (m === 'start' || !cur) {
      cur = { title: `Page ${p}`, artist: '', key: '', ...titles[p], pages: [], firstPage: p };
      songs.push(cur);
    }
    cur.pages.push(p);
  });
  return songs.map(s => ({ ...s, lastPage: s.pages.at(-1) }));
}
