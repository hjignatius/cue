// Splitting a songbook PDF into songs.
//
// Load as text takes ONE chart out of a PDF. A songbook is many charts in one
// file, so the new question is where each song starts and ends — everything
// else (rebuilding lines, putting back the blank lines a PDF never stored) is
// pdfText.js, unchanged.
//
// There are two ways to find where a song starts, and the book decides which:
//
//  1. ITS BOOKMARKS. Every real songbook on hand has one per song — DUS (37),
//     Jim's Christmas (165), the Delmarvalous book (281), the USGB book (1,636),
//     Jim's Ukulele Songbook (4,705). A bookmark is the book's own statement of
//     "a song called this starts here", so when a book has them they win.
//
//     A contents page whose lines are LINKS says the same, and is read the
//     same way (contentsLinks.js): for a book without bookmarks, and for the
//     songs the bookmarks left out.
//
//  2. TITLE TYPE, for a book without either. Surveyed on "DUS modified.pdf" (36
//     pages, 2026-10-28): every title is set in larger type than anything else
//     on its page — 16pt against 12pt lyrics — and nothing else is.
//
//  3. THE "BY" LINE, for a book whose titles are no bigger than its lyrics.
//     Brighton's songbooks set every title in bold 12pt over 12pt lyrics, and
//     the only larger type is the chord diagrams' names — so title type found
//     "C#m" and "Dsus4". What every song there does have is its title at the
//     top of a page with "by George Harrison, 1969" under it, or "Mister
//     Sandman by Pat Ballard, 1954" as one line. Both 2 and 3 are tried, and
//     the one that finds more songs with chords and sensible titles is used.
//
// Title type alone is NOT enough for a big book, which is why bookmarks come
// first. Those books are gathered from many sources, so the type changes from
// song to song: in the Delmarvalous book "500 Miles" is 16pt title over 16pt
// lyrics, the next song 14pt lyrics. Measured against one size for the whole
// book, every lyric line of the larger songs read as title, and ran together
// into one title the length of the song (2026-10-28: 291 pages came out as 3
// songs). Sizes are now measured page by page, but a page whose title is no
// bigger than its lyrics still has nothing to find.
//
// Either way a song runs until the next one starts — across page breaks, which
// is what makes a two-page song come out whole. Lines that repeat on most pages
// are the book's furniture and are dropped. NO AI is involved, and as with Load
// as text, every line that survives is the PDF's own line, character for
// character.

import { textFromLines } from './pdfText.js';
import { nameWithoutCapo, printedCapo, withoutCapo } from './printedCapo.js';

// Title type has to stand clearly above the lyric type. 16pt over 12pt is 1.33;
// 1.2 leaves room for a book that is less emphatic without catching the odd
// line set a point larger for a heading.
const TITLE_RATIO = 1.2;
// …except a line shaped "Song – Artist", which is how a lot of books head a
// song and which a lyric line almost never is. Ukulele Wednesdays sets it 14pt
// over 12pt lyrics (1.17) and Moogly 16 over 14 (1.14): bigger, but not by 1.2.
const TITLE_ARTIST_RATIO = 1.1;
// Moogly's second half writes it with a bare hyphen, "Spirit In The Sky-Norman
// Greenbaum": a lower-case letter, a hyphen, a capital. "Brown-Eyed Girl" is
// that shape too, but at 1.1× the lyrics it is a title either way.
const TITLE_ARTIST_LINE = /\S\s*(?:\s[-–—]\s|—|–)\s*\S|\p{Ll}-\p{Lu}/u;
// A title that wraps runs to two lines, not more. Anything longer in title type
// is a song set large, not a title.
const TITLE_MAX_LINES = 2;

// A line is furniture when it turns up on at least this share of the pages…
const FURNITURE_SHARE = 0.5;
// …nearly always at the top or bottom edge of the page…
const FURNITURE_EDGE_SHARE = 0.8;
// …and the book has enough pages for "most of them" to mean anything.
const FURNITURE_MIN_PAGES = 4;
// Share alone is not enough. A "CHORUS" label or an "INTRO: [C] ////" line can
// be in most songs of a book, and they are the song; the footer is also at the
// foot of every page and has no chords in it. All three conditions, or it stays.

// Bookmarks are trusted when there are enough of them to be one a song. A book
// bookmarked only by chapter ("A", "B", "Christmas") would otherwise come out
// as a handful of enormous songs; every real book measured has one for at least
// 88% of its pages.
export const MARKS_PER_PAGE = 0.25;

// The writer's line: "by X", "By: X", "Written by: X", "Words and music by X".
const BY_PREFIX = /^(?:(?:written|words|music|lyrics)(?:\s+(?:and|&)\s+\w+)*\s+)?by\s*:?\s*/i;
// Jim's books: "artist:Clyde McLennan writer:James Montgomery, Henry Smart".
// The artist is the one Cue wants; a song with none ("artist: writer:Peter
// Wood", or just "writer:Traditional") falls back to the writer. Jim often
// leaves a stray comma after a name.
const ARTIST_FIELD = /^(?=artist\s*:|writer\s*:)(?:artist\s*:(.*?))?(?:\bwriter\s*:(.*))?$/i;
// The trailing "-" or ":" is where a name ran into a link, "The Carpenters - https://…".
const fieldValue = (s) => (s || '').replace(/[\s,;:\-–—]+$/, '').replace(/\s{2,}/g, ' ').trim();
const URL_RE = /(?:https?:\/\/|www\.)[^\s"'<>]+/gi;
// Any YouTube host, including regional ones (au.youtube.com) that Cue's own
// pattern does not accept; they are rewritten to www on the way out.
const YOUTUBE_URL = /^https?:\/\/(?:[a-z]+\.)?(?:youtube\.com\/watch\?v=|youtu\.be\/)/i;
const CHORD = /\[[^\]\s][^\]]*\]/;

// What a line has to look like to be the same furniture on every page: the
// letters only, so "Updated: August 9, 2026" and "Updated: August11, 2026" are
// one line — and no month names, so Jim's "Date Created - Jul-22 ,2026" is the
// same line in August.
const MONTH = /(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)/;
const MONTH_WORD = new RegExp(`\\b${MONTH.source}\\b`, 'g');
function furnitureKey(text) {
  return text.toLowerCase().replace(/[^a-z]+/g, ' ').replace(MONTH_WORD, '').replace(/ +/g, '');
}
// What a title has to look like to be the same title: letters AND digits,
// since "9 to 5" and "500 Miles" are mostly digits.
function titleKey(text) {
  return String(text).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');
}
// A bookmark list sorts "Christmas Song, The"; the page says "The Christmas Song".
function uninvert(title) {
  const m = /^(.*\S),\s*(the|a|an)$/i.exec(title.trim());
  return m ? `${m[2]} ${m[1]}` : title.trim();
}

// The line under a title is the writer unless it is plainly part of the chart:
// a strum pattern, a time signature, a section label, a playing note.
const NOT_A_WRITER = /\/\/|^\(|[¼½¾]|\b\d+\/\d+\b|^(?:intro|verse|chorus|bridge|outro|tag|strum|capo|key|tempo|cover)\b/i;
// Nor is a line of nothing but chord names: Moselele lists "CHORDS USED IN
// THIS SONG" under each title, then "Am G C".
// "C7+5" is Brighton's: an augmented fifth after the seventh.
const CHORD_NAME = /^[A-G][#b♯♭]?(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+)?\d{0,2}(?:(?:sus|add|maj|b|#|-|\+)\d{1,2})*(?:\/[A-G][#b♯♭]?)?\*?$/;
export function chordNamesOnly(text) {
  const words = String(text).trim().split(/[\s,]+/).filter(Boolean);
  return words.length > 0 && words.every(w => CHORD_NAME.test(w));
}
// Nor a line of chords to play, counted out in bars under a section's name:
// "Intro: | D | G D | (X3) | A7 |", as Doctor Uke heads a song with it.
const PLAYED_LABEL = /^\s*(?:intro|outro|ending|interlude|instrumental|turnaround|vamp|tag|solo|break)\b\s*\d*\s*:?/i;
const REPEAT = /\(?\s*[x×]\s*\d+\s*\)?|\(?\s*\d+\s*[x×]\s*\)?/gi;
// The same line with its chords drawn as diagrams over it leaves only the
// bars in the text: "Intro: | | | (X3) | |".
function chordsPlayed(text) {
  const line = String(text);
  const bare = line.replace(PLAYED_LABEL, '').replace(REPEAT, ' ').replace(/[|()]/g, ' ');
  if (bare === line) return false;
  return chordNamesOnly(bare) || (PLAYED_LABEL.test(line) && /[|()]/.test(line) && !bare.trim());
}
// A song's key in square brackets at the end of its title (keyMark.js).
export { KEY_MARK, withoutKeyMark } from './keyMark.js';
import { KEY_LAST, printedKey, withoutKeyLine, withoutKeyMark } from './keyMark.js';

// A title has a word in it. Not a line of chord names — Brighton's chord
// diagrams print theirs larger than the lyrics — and not a single letter:
// TUSC runs a song's name down the margin in 48pt capitals, one to a line.
// "R.E.M.", "U2" and "L-O-V-E" are words.
export function titleWorthy(text) {
  return /\p{L}[\p{L}\p{N}.'’-]/u.test(text) && !chordNamesOnly(text) && !chordsPlayed(text);
}
function looksLikeWriter(text) {
  return /[a-z]{2,}/i.test(text) && !NOT_A_WRITER.test(text) && !/\bcapo\b/i.test(text) && !chordNamesOnly(text);
}

// A page number: "12", "- 12 -", "Page 12", "12 of 340". Digits, and only the
// few words page numbers use — so a strum line ("//// ////") or a stray "[" is
// never mistaken for one, as it would be by "no letters in it".
const PAGE_NUMBER = /^[\s\-–—]*(?:page\s+)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?[\s\-–—]*$/i;
// What a browser prints round a web page saved as a PDF: the page's name and
// when, along the top ("Alley-Oop | … | By Doctor Uke 10/30/26, 6:50 PM"), and
// its address and the page number along the foot. One sheet has no other pages
// for it to repeat on and be found as furniture.
const PRINTED_AT = /(?:^|\s)\d{1,2}\/\d{1,2}\/\d{2,4},?\s+\d{1,2}:\d{2}(?:\s*[AP]M)?(?:\s|$)/i;
const PRINTED_FROM = /^\s*https?:\/\/\S+\s+(?:page\s+)?\d{1,4}\s*(?:of|\/)\s*\d{1,4}\s*$/i;
export const printedByBrowser = (text) => PRINTED_AT.test(text) || PRINTED_FROM.test(text);

// The "by" line under a title: "by Bob Dylan", "By Frankie Lymon", "Words &
// Music by Milt Gabler". A space and a letter after "by", so "Bye Bye Love" is
// not one.
const BY_LINE = /^(?:(?:written|words|music|lyrics)(?:\s+(?:and|&)\s+\w+)*\s+)?by\s*:?\s+\p{L}/iu;
// A title and its writer on one line: "Mister Sandman by Pat Ballard, 1954",
// "Sweet Georgia Brown Words by A. Ken Casey". A lower-case "by" and a capital
// after it, which a title like "Stand By Me" never has.
const TITLE_BY = /^(.*?\p{L}.*?)\s+(?:(?:[Ww]ritten|[Ww]ords|[Mm]usic|[Ll]yrics)(?:\s+(?:and|&)\s+\w+)*\s+)?by\s+(\p{Lu}.*)$/u;
// What comes before "by" is the second line of a title when it opens with a
// bracket or a small letter — "Everybody's Talkin’" over "(Theme from Midnight
// Cowboy) by Harry Nilsson", "Do Re Mi" over "from the Sound of Music (sung by
// Julie Andrews)". The line above is the title.
const SUBTITLE = /^[(\p{Ll}]/u;
// More credits under the first: "Recorded by Nat "King" Cole, 1964",
// "Released by The Foundations".
const CREDIT_LINE = /^(?:[\p{L}&]+\s+){1,3}by\s+\p{L}/iu;
// A song starts near the top of a page — within its first few lines — or after
// a gap this many lyric lines tall.
const BY_TOP_LINES = 3;
const BY_GAP = 2.5;

// "youtube.com/watch?feature=player_detailpage&v=…": the video is not always the
// first thing after the question mark.
const YOUTUBE_LATER = /^https?:\/\/(?:[a-z]+\.)?youtube\.com\/watch\?\S*?&v=([\w-]{6,})/i;
function youtubeOf(url) {
  const later = YOUTUBE_LATER.exec(url || '');
  if (later) return `https://www.youtube.com/watch?v=${later[1]}`;
  if (!url || !YOUTUBE_URL.test(url)) return '';
  return url.replace(/^https?:\/\/(?:[a-z]+\.)?youtube\.com/i, 'https://www.youtube.com');
}

// The size of the lyric type on one page: the height carried by the most lines
// with chords in them, since those are lyrics whatever else is on the page. A
// page with no chords at all falls back to every line. On a tie the smaller
// size wins — a short last page ("Last" / "[C] End" / the footer) has one line
// of each, and the title must not be the one taken for the lyrics.
function bodyHeight(lines) {
  const chorded = lines.filter(l => l.text.includes('['));
  const counts = new Map();
  for (const l of chorded.length ? chorded : lines) {
    const h = Math.round(l.height);
    if (h > 0) counts.set(h, (counts.get(h) || 0) + 1);
  }
  let best = 0, bestN = -1;
  for (const [h, n] of counts) if (n > bestN || (n === bestN && h < best)) { best = h; bestN = n; }
  return best;
}

// The book's furniture, as furnitureKeys. A key counts once per page however
// often it appears there, so a chorus can never make itself furniture.
//
// "At the edge" means outside the chart: above the first line with a chord in
// it, or below the last. The first and last lines alone were too narrow — Jim's
// pages open with TWO lines of it, "Date Created" and then "Go To Contents" —
// and outside the chart is still where a CHORUS label never is.
function furniture(pages) {
  const out = new Set();
  if (pages.length < FURNITURE_MIN_PAGES) return out;
  const seen = new Map();      // key -> { pages, edge }
  for (const page of pages) {
    const n = page.lines.length;
    const chorded = page.lines.map((l, i) => (CHORD.test(l.text) ? i : -1)).filter(i => i >= 0);
    const first = chorded.length ? chorded[0] : n, last = chorded.length ? chorded.at(-1) : -1;
    const keys = new Map();    // key -> at an edge of this page?
    page.lines.forEach((l, i) => {
      if (l.text.includes('[')) return;
      const key = furnitureKey(l.text);
      keys.set(key, keys.get(key) || i === 0 || i === n - 1 || i < first || i > last);
    });
    for (const [key, edge] of keys) {
      const c = seen.get(key) || { pages: 0, edge: 0 };
      c.pages++; if (edge) c.edge++;
      seen.set(key, c);
    }
  }
  for (const [key, c] of seen) {
    if (key && c.pages / pages.length >= FURNITURE_SHARE && c.edge / c.pages >= FURNITURE_EDGE_SHARE) out.add(key);
  }
  return out;
}

// Does a link on the page sit over this line? `links` carry the rectangle's
// vertical extent in the same page units as the line's y.
function linkOver(line, links = []) {
  return links.find(k => line.y >= k.bottom - 2 && line.y <= k.top + 2) || null;
}

// Where each bookmark's song actually begins. A bookmark gives a page and, if
// the book was careful, a height on it — but every DUS bookmark points at the
// top of the page whatever is there, and Jim's give no height at all. So the
// title is looked for on the page itself; when it is found the song starts at
// that line, which is also what lets two songs share a page. When it is not,
// the song starts where the bookmark says.
//
// Returns [{ title, page, at, line }] in book order: `at` is the y the song
// starts at (null: the top of the page), `line` the title line found, if any.
function placeMarks(pages, marks) {
  const placed = [];
  for (const m of marks || []) {
    const lines = pages[m.page - 1]?.lines;
    if (!lines || !m.title?.trim()) continue;
    const name = uninvert(m.title);
    const keys = [titleKey(name), titleKey(m.title)].filter(Boolean);
    let line = null;
    for (const l of lines) {
      const k = titleKey(l.text);
      if (k.length < 2) continue;
      // A line with a chord in it is a lyric — unless it is the bookmark word
      // for word: the USGB book names its key in the title, "Banks Of The Ohio [D]".
      const exact = keys.includes(k);
      if (CHORD.test(l.text) && !exact) continue;
      if (exact || (k.length >= 4 && keys.some(t => t.startsWith(k) || k.startsWith(t)))) {
        // Nearest the bookmark's own height, when it gave one.
        if (!line || (m.top != null && Math.abs(l.y - m.top) < Math.abs(line.y - m.top))) line = l;
      }
    }
    placed.push({
      // The title as the page prints it when the line is the whole title,
      // which keeps "The" where the page puts it and the book's own capitals.
      title: line && keys.includes(titleKey(line.text)) ? line.text.trim() : name,
      page: m.page,
      at: line ? line.y : (m.top ?? null),
      line,
      ...(m.from ? { from: m.from } : {}),
      ...(m.front ? { front: true } : {}),
    });
  }
  const top = (x) => (x.at == null ? Infinity : x.at);
  placed.sort((a, b) => a.page - b.page || top(b) - top(a));
  // A song bookmarked twice (under two names, or once from a second list)
  // would come out as a second, empty song.
  return placed.filter((x, i) => !i || x.page !== placed[i - 1].page || top(x) !== top(placed[i - 1]));
}

// A video link and a capo above a chart's first chord, wherever they sit there:
// takeHeader only reads the first lines under a title, and stops at anything it
// doesn't know, like the "(Thanks to San Jose Ukulele Club)" over the link in
// (Up a) Lazy River. Often the two share a line, "https://youtu.be/… capo 3".
// A line that held nothing else goes, as it has become the song's details; one
// with words besides stays.
//
// Below the first chord it's the song's own words, and no line goes. But with
// nothing above the chart, a video printed under it is still the song's: the
// JBTS and MCCR Folk Jam books end a page "CAPO II to play with https://…"
// (2026-12-19). So is a capo, on a line that begins with it and a
// capital: "capo 3 in the lyric" is the lyric. Not a lesson's video.
//
// The key is read above the chart too ("Key: G"). Not with a capo beside it: the
// key may then be the one it sounds in or the one it's played in, so it stays
// on the page for you to see.
//
// Returns { youtubeUrl, capo, text }, and key when one is printed.
// `capo` is one already found by the title.
export function headerFields(text, capo = '') {
  const lines = String(text ?? '').split('\n');
  const first = lines.findIndex(l => CHORD.test(l));
  const fields = { youtubeUrl: '', capo: '' };
  const above = first < 0 ? [] : lines.slice(0, first);
  const key = capo || lines.some(l => printedCapo(l)) ? '' : above.map(printedKey).find(Boolean) || '';
  if (key) fields.key = key;
  const kept = lines.filter((line, i) => {
    if (first >= 0 && i >= first) return true;
    const video = (line.match(URL_RE) || []).map(youtubeOf).find(Boolean);
    const capo = printedCapo(line);
    if (video && !fields.youtubeUrl) fields.youtubeUrl = video;
    if (capo && !fields.capo) fields.capo = capo;
    const keyed = key && printedKey(line) === key;
    const rest = withoutCapo((keyed ? withoutKeyLine(line) : line).replace(URL_RE, ''));
    return !(video || capo || keyed) || /\w/.test(rest);
  });
  for (const line of first < 0 ? [] : lines.slice(first)) {
    if (!fields.capo && /^\W*(?:Capo|CAPO)\b/.test(line)) fields.capo = printedCapo(line);
    if (!fields.youtubeUrl && !/\b(?:lesson|tutorial)\b/i.test(line)) fields.youtubeUrl = (line.match(URL_RE) || []).map(youtubeOf).find(Boolean) || '';
  }
  return { ...fields, text: kept.join('\n').replace(/^\s*\n/, '') };
}

// The header that sits between a title and its chart: the writer, a video link,
// the link's caption. Shared by both ways of finding a song. Returns true when
// the line was header and is used up, false when it is the chart.
function takeHeader(cur, line, page, body) {
  const urls = line.text.match(URL_RE) || [];
  let rest = line.text.replace(URL_RE, '').trim();
  // "John Fogerty - https://… Capo on 2fret": the capo is not part of his name.
  // A line of its own for the capo is the chart's, for headerFields to read.
  const capo = printedCapo(rest);
  if (capo && (urls.length || !/^\W*capo\b/i.test(rest))) {
    if (!cur.capo) cur.capo = capo;
    rest = nameWithoutCapo(rest);
    if (!/\w/.test(rest)) rest = '';
  }
  const link = linkOver(line, page.links);
  const video = youtubeOf(urls[0]) || youtubeOf(link?.url);
  if (video && !cur.youtubeUrl) cur.youtubeUrl = video;
  const chords = line.text.includes('[');

  // The writer: "artist:" anywhere in the header, "by …" anywhere in it, or
  // anything writer-like close under a title that was found — a song with a
  // picture between title and chart (Rudolph) has no such line, and the gap
  // says so.
  if (!cur.artist && !chords) {
    const field = ARTIST_FIELD.exec(rest);
    if (field) { cur.artist = fieldValue(field[1]) || fieldValue(field[2]); return true; }
    const byLine = BY_PREFIX.test(rest) && /[a-z]{2,}/i.test(rest.replace(BY_PREFIX, ''));
    // Chord diagrams taken out of the lines (page.diagrams) leave a gap that
    // isn't one: the writer under them is still close under the title.
    const diagramsAbove = (page.diagrams || []).some(y => y > line.y && y < line.y + line.gapBefore);
    // A name, though, with a capital: not the "unrestricted:" over one of
    // Nowhere Man's two videos.
    const underTitle = cur.afterTitle === 1 && cur.titleSeen && looksLikeWriter(rest)
      && (line.gapBefore < body * 3 || (diagramsAbove && /^\p{Lu}/u.test(rest)));
    if ((byLine && !NOT_A_WRITER.test(rest)) || underTitle) {
      cur.artist = fieldValue(rest.replace(BY_PREFIX, ''));
      // Nothing but its place says it's a name. Over a chart it nearly always
      // is; over a page Cue can't read it may be the first line of the song.
      if (!byLine && !urls.length) cur.artistGuessed = true;
      return true;
    }
  }
  // A line that is nothing but a link (or a link's caption, like "The Chipmunk
  // Song" over a search URL) is not part of the chart.
  return Boolean((urls.length && !rest) || (link && !chords));
}

// Every page's lines that are the songs' own: no page numbers, no furniture,
// and no chord diagram's name. A diagram's name is a chord name on a line of
// its own in another size from the lyrics (Brighton's are larger); a line of
// chord names in the lyric size is the chart's own, an intro or a chord line.
const DIAGRAM_SIZE = 0.15;
// Several diagrams' names in a row can come out of the PDF run together, with
// no space: "CD7", "AmC", "A7Am", "AmAm/C", "Am-altAm/C", "AA7+5" (the Cowboy Songs
// and 30 Lovesongs books, 2026-12-12, where they sat under each title and
// were read as its artist). Only in type SMALLER than the lyrics, as diagram
// names are, so a title is never one. Capitals alone count only at two
// letters, "CD", "CF": ABBA, ABC and AC/DC are bands, BAD a song.
const GLUED_CHORDS = /^(?:[A-G][#b♯♭]?(?:maj|min|m|dim|aug|sus|add)?\d{0,2}(?:\+\d?)?(?:-(?:alt|\d))?(?:\/[A-G][#b♯♭]?)?){2,}$/;
const gluedChordNames = (t) => GLUED_CHORDS.test(t) && (/[a-z\d#♯♭]/.test(t) || t.length === 2);
// One diagram's name, in the spellings GLUED_CHORDS knows: "Am-alt", "G7+5".
const ONE_CHORD = new RegExp(GLUED_CHORDS.source.replace('{2,}', ''));
function contentLines(page, junk) {
  const body = bodyHeight(page.lines);
  return page.lines.filter(l => !PAGE_NUMBER.test(l.text) && !printedByBrowser(l.text)
    && (l.text.includes('[') || !junk.has(furnitureKey(l.text)))
    && !(body && !l.text.includes('[') && !/\s/.test(l.text.trim())
      && ((chordNamesOnly(l.text) && Math.abs(l.height - body) > body * DIAGRAM_SIZE)
        || (gluedChordNames(l.text.trim()) && l.height < body * (1 - DIAGRAM_SIZE)))));
}

/**
 * pages: [{ lines: [{ text, x, y, height, gapBefore }], links: [{ url, top, bottom }] }]
 * — the lines as pdfText's linesFromItems builds them, one entry per page.
 * marks: [{ title, page, top }] — the book's bookmarks, page numbered from 1,
 * `top` the height the bookmark points at (null when it gives none).
 *
 * Returns [{ title, artist, youtubeUrl, text, firstPage, lastPage, noChords,
 * pictureOnly }], in book order. `noChords` marks what a bookmark list also
 * points at — the contents, a thank-you page, a chord chart — so it can start
 * unticked. `pictureOnly` is a bookmarked song with no text under its title at
 * all: the chart is an image (five of them in the Delmarvalous book). It is
 * kept so the list can say so, rather than the song quietly not being there.
 */
export function splitSongbook(pages = [], marks = []) {
  return readSongbook(pages, marks).songs;
}

// The same, saying how the songs were found — 'bookmarks', 'contents', 'titles', 'bylines',
// or 'pages' when there was no title type to go on and each page is a song —
// which the book report (bookReport.js) needs to say how far to trust it.
export function readSongbook(pages = [], marks = []) {
  const placed = placeMarks(pages, marks);
  const withText = pages.filter(p => p.lines.length).length;
  // Marks read off the contents page (contentsLinks.js) count as bookmarks do,
  // and the report says which it was.
  let how = placed.length >= 2 && placed.length >= withText * MARKS_PER_PAGE
    ? (placed.every(m => m.from === 'contents') ? 'contents' : 'bookmarks') : 'titles';
  let found;
  if (how !== 'titles') found = byBookmarks(pages, placed);
  else {
    found = byTitleType(pages);
    const byLines = byByLines(pages);
    if (wellFound(byLines) > wellFound(found)) { found = byLines; how = 'bylines'; }
  }
  // Songs the title type missed, found by how the book begins its songs.
  const look = how === 'titles' && !found.onePerPage ? bookLook(pages, found) : null;
  if (look?.starts.size) {
    found = byTitleType(pages, look.starts);
    for (const f of found) if (look.starts.has(f.firstPage)) f.byLook = true;
  }
  const songs = found.map(s => ({ s, header: headerFields(textFromLines(s.lines), s.capo) })).map(({ s, header }) => ({
    title: s.title || (s.lines[0]?.text ?? '').replace(/\[[^\]]*\]/g, '').replace(/\s+/g, ' ').trim() || `Page ${s.firstPage}`,
    // The title-type lines one by one, when a title ran to two: a wrapped
    // title, or — in a book that does it for every song — title over artist.
    titleParts: s.titleParts?.length > 1 ? s.titleParts : undefined,
    artist: s.artist,
    youtubeUrl: s.youtubeUrl || header.youtubeUrl,
    capo: s.capo || header.capo,
    ...(header.key ? { key: header.key } : {}),
    text: header.text,
    firstPage: s.firstPage,
    lastPage: s.lastPage,
    noChords: !s.lines.some(l => CHORD.test(l.text)),
    pictureOnly: Boolean(s.marked) && !s.lines.length,
    ...(s.front ? { front: true } : {}),
    ...(s.artistGuessed ? { artistGuessed: true } : {}),
    ...(s.byLook ? { byLook: true } : {}),
  })).filter(s => s.text.trim() || s.pictureOnly);
  return { songs, how: how === 'titles' && found.onePerPage ? 'pages' : how };
}

function newSong(title, pageNo) {
  return { title, artist: '', youtubeUrl: '', lines: [], firstPage: pageNo, lastPage: pageNo, afterTitle: 0, titleSeen: false };
}

// One more line of the song. A song carried over a page turn: the turn reads
// as a blank line, as it does in Load as text — the PDF's own gap is measured
// from the top of the new page and says nothing about the old one. The first
// line's gap is to the header above it, which is gone; left in, it would count
// toward the song's usual line spacing.
function push(cur, line, pageNo) {
  const turned = cur.lines.length && pageNo !== cur.lastPage;
  cur.lastPage = pageNo;
  cur.lines.push(turned ? { ...line, gapBefore: Infinity }
    : cur.lines.length ? line : { ...line, gapBefore: 0 });
}

function byBookmarks(pages, placed) {
  const junk = furniture(pages);
  const songs = [];
  let next = 0, cur = null;
  const start = (pageNo) => {
    const mark = placed[next++];
    cur = newSong(mark.title, pageNo);
    cur.titleLine = mark.line;
    cur.key = titleKey(mark.title);
    cur.marked = true;
    if (mark.front) cur.front = true;
    songs.push(cur);
  };

  pages.forEach((page, i) => {
    const pageNo = i + 1;
    const body = bodyHeight(page.lines);
    let chartYet = false;
    const lines = contentLines(page, junk);
    lines.forEach((line, n) => {
      const mark = placed[next];
      // A heading above a song's title, at the very top of its page and before
      // anything with a chord, belongs to the page, not to the song that ended
      // on the page before. Only above the page's FIRST title: under it, the
      // lines are that song's header.
      if (mark?.page === pageNo && mark.line && line.y > mark.at + 1 && n < 3 && !chartYet
        && !CHORD.test(line.text) && cur?.firstPage !== pageNo) return;
      if (CHORD.test(line.text)) chartYet = true;
      // The next bookmark takes over at its line, or at the top of its page.
      while (next < placed.length && (placed[next].page < pageNo
        || (placed[next].page === pageNo && (placed[next].at == null || line.y <= placed[next].at + 1)))) start(pageNo);
      if (!cur) return;                 // a cover page, before the first song

      if (!cur.lines.length && cur.afterTitle < 4) {
        cur.afterTitle++;
        // The title itself, and the second line of one that wrapped.
        const k = titleKey(line.text);
        if (line === cur.titleLine
          || (!line.text.includes('[') && k.length >= 2 && cur.key.includes(k) && cur.afterTitle <= TITLE_MAX_LINES)) {
          cur.titleSeen = true;
          cur.afterTitle = 0;
          cur.lastPage = pageNo;
          return;
        }
        if (takeHeader(cur, line, page, body)) { cur.lastPage = pageNo; return; }
      }
      push(cur, line, pageNo);
    });
    // A page that is a picture has no line for its song to start at. Left for
    // the next line of text, the song landed on the NEXT page, which then went
    // by its name — JBTS had "A-Roving On a Winter's Night" as "A New Name in
    // Glory", and 52 more (2026-12-19). It starts here. On a page with text but
    // nothing under the mark, only when another song starts right after it:
    // otherwise the mark points at the foot of the page, and the song is over it.
    while (next < placed.length && placed[next].page <= pageNo
      && (!lines.length || placed[next + 1]?.page === pageNo + 1)) start(pageNo);
  });
  return songs;
}

// `starts`: pages whose first line is a song's title because the page begins
// the way the book's songs do (bookLook), however large it is set.
function byTitleType(pages, starts = null) {
  const junk = furniture(pages);
  const songs = [];
  let cur = null;

  pages.forEach((page, i) => {
    const pageNo = i + 1;
    // Measured on this page, not across the book: a book gathered from many
    // sources sets each song in its own size.
    const body = bodyHeight(page.lines);
    const lines = contentLines(page, junk);
    const isTitle = (l) => (starts?.has(pageNo) && l === lines[0]) || (body > 0 && !withoutKeyMark(l.text).includes('[') && titleWorthy(withoutKeyMark(l.text))
      && (l.height >= body * TITLE_RATIO || (l.height >= body * TITLE_ARTIST_RATIO && TITLE_ARTIST_LINE.test(l.text))));
    for (const line of lines) {
      // A "by" line straight under a title is its writer, however large it is
      // set: TUSC prints "by Richard Whiting and Gus Kahn" bigger than the
      // "Ukulele Lady" over it. Anywhere else it may be a title — Moselele has
      // a song called "By Your Hand".
      const writer = BY_LINE.test(line.text) && cur?.lastPage === pageNo && cur.titleSeen && !cur.lines.length && !cur.artist;
      // …and when the title over it was set a shade too small to be found
      // (TUSC's "Ukulele Lady", 24pt over 20pt lyrics), the "by" line in title
      // type gives it away: the plain line just above it, on this page, was the
      // title, not the last line of the song before.
      const before = cur?.lines.at(-1);
      if (isTitle(line) && !writer && BY_LINE.test(line.text) && before && cur.lastPage === pageNo
        && before.y > line.y && !CHORD.test(before.text) && titleWorthy(before.text)) {
        cur.lines.pop();
        cur = newSong(before.text.trim(), pageNo);
        cur.titleSeen = true;
        cur.titleLines = 1;
        cur.titleParts = [before.text.trim()];
        cur.artist = fieldValue(line.text.replace(BY_PREFIX, ''));
        songs.push(cur);
        continue;
      }
      if (isTitle(line) && !writer) {
        // Two title-type lines in a row are one title that wrapped.
        if (cur && cur.lastPage === pageNo && cur.afterTitle === 0 && !cur.lines.length && cur.titleLines < TITLE_MAX_LINES) {
          cur.title = `${cur.title} ${line.text}`.trim();
          cur.titleLines++;
          cur.titleParts.push(line.text.trim());
          continue;
        }
        cur = newSong(line.text, pageNo);
        cur.titleSeen = true;
        cur.titleLines = 1;
        cur.titleParts = [line.text.trim()];
        songs.push(cur);
        continue;
      }
      if (!cur) continue;               // a cover page, before the first song
      if (!cur.lines.length && cur.afterTitle < 3) {
        cur.afterTitle++;
        if (takeHeader(cur, line, page, body)) { cur.lastPage = pageNo; continue; }
      }
      push(cur, line, pageNo);
    }
  });

  // No title type anywhere: one song a page, rather than one unreadable song.
  if (!songs.length) {
    pages.forEach((page, i) => {
      const s = newSong('', i + 1);
      for (const line of contentLines(page, junk)) push(s, line, i + 1);
      songs.push(s);
    });
    songs.onePerPage = true;
  }
  return songs;
}

// A title, then "by …" under it — or both on one line — near the top of a page.
function byByLines(pages) {
  const junk = furniture(pages);
  const songs = [];
  let cur = null;

  pages.forEach((page, i) => {
    const pageNo = i + 1;
    const body = bodyHeight(page.lines);
    const lines = contentLines(page, junk);
    let skip = null;
    lines.forEach((line, n) => {
      if (line === skip) return;
      const text = line.text.trim();
      const top = n < BY_TOP_LINES || line.gapBefore >= body * BY_GAP;
      // Still in the header of a song that started on this page: "Recorded by
      // Nat "King" Cole" under the writer is a credit, not the next song.
      const inHeader = cur?.firstPage === pageNo && !cur.lines.length;
      if (top && !inHeader && !CHORD.test(text) && !BY_LINE.test(text)) {
        const next = lines[n + 1];
        const inline = TITLE_BY.exec(text);
        let start = null;
        if (next && BY_LINE.test(next.text) && !CHORD.test(next.text) && titleWorthy(text)) {
          start = { title: text, artist: next.text.replace(BY_PREFIX, '') };
          skip = next;
        } else if (inline && titleWorthy(inline[1])) {
          start = { title: inline[1], artist: inline[2] };
          const above = lines[n - 1];
          if (SUBTITLE.test(inline[1]) && above && cur?.lastPage === pageNo && cur.lines.at(-1)?.text === above.text
            && !CHORD.test(above.text) && titleWorthy(above.text)) {
            cur.lines.pop();
            start.title = inline[1].startsWith('(') ? `${above.text.trim()} ${inline[1]}` : above.text.trim();
          }
          // "(sung by Julie Andrews)": the bracket "by" opened closes after the name.
          if ((start.artist.match(/\)/g) || []).length > (start.artist.match(/\(/g) || []).length) start.artist = start.artist.replace(/\)\s*$/, '');
        }
        if (start) {
          cur = newSong(start.title.trim(), pageNo);
          cur.artist = fieldValue(start.artist);
          cur.titleSeen = true;
          songs.push(cur);
          return;
        }
      }
      if (!cur) return;                 // a cover page, before the first song
      if (!cur.lines.length && cur.afterTitle < 3) {
        cur.afterTitle++;
        if (CREDIT_LINE.test(text) && !CHORD.test(text)) { cur.lastPage = pageNo; return; }
        if (takeHeader(cur, line, page, body)) { cur.lastPage = pageNo; return; }
      }
      push(cur, line, pageNo);
    });
  });
  return songs;
}

// How many songs a way of splitting found that look like songs: chords in
// them, and a title with a word in it that is not a lyric's length.
function wellFound(songs) {
  return songs.filter(s => s.title && titleWorthy(s.title) && s.title.length <= 70
    && s.lines.some(l => CHORD.test(l.text))).length;
}

// ---- A BOOK'S LOOK ---------------------------------------------------------
//
// Most books begin every song the same way, and the way is the book's own:
// Ken Walker's (Cowboy Songs, 30 Lovesongs, Beatles Songs) put the title at
// the top, the chord diagrams' names in tiny type under it, then a YouTube
// link (Howard, 2026-12-12). Where the title is set barely larger than the
// lyrics — "Money", over a page of tab — title type alone misses the song,
// and it is read as the song before carried over. Its page still begins like
// every other song's.
//
// So once the titles are found, Cue looks at how the pages they start on
// begin: a video link near the top, a line of diagram names under the title.
// What nearly every song start has (LOOK_SHARE) is the book's look, so long
// as pages that are plainly the middle of a song — chords in their first line
// — almost never have it (LOOK_ELSEWHERE_MAX). Then a page inside a song whose
// first line could be a title, in about the titles' size, and which begins
// with the whole look, starts a song too. Size alone is not a look: it is
// what found the titles in the first place.
const LOOK_MIN_SONGS = 6;
const LOOK_SHARE = 0.85;
const LOOK_ELSEWHERE_MAX = 0.1;
const LOOK_TOP_LINES = 5;
const LOOK_SIZE = [0.85, 1.15];
const SECTION_LABEL = /^\s*(?:chorus|verse|bridge|intro|outro|refrain|tag|coda|pre-?chorus|instrumental|interlude|solo|ending|spoken|key change|repeat)\b/i;
const LOOKS = ['link', 'labels'];

// How one page begins: its first line, whether that could be a title, and
// what is round it.
function pageHead(page, junk) {
  const lines = contentLines(page, junk);
  const first = lines[0];
  if (!first) return null;
  const body = bodyHeight(page.lines);
  const text = withoutKeyMark(first.text).trim();
  // The page's own lines, not its content: a link printed on every page is
  // the book's furniture, but it is still there, and counts against a look.
  const firstAt = page.lines.indexOf(first);
  const top = page.lines.slice(firstAt, firstAt + LOOK_TOP_LINES);
  const lowest = Math.min(...top.map(l => l.y));
  const video = (t) => (t.match(URL_RE) || []).some(youtubeOf);
  // Set like a title, not a sentence: most of its longer words capitalised,
  // no closing full stop or comma, no colon to end a label ("Spoken:"). So
  // "Hickory Dickory Dock", not "And then we had another drink, before we
  // sat to eat." or "A couple of extra verses not on the YouTube" (Jim's
  // Ukulele Songbook).
  const long = text.split(/\s+/).filter(w => /\p{L}{4}/u.test(w));
  const capped = long.filter(w => /^\P{L}*\p{Lu}/u.test(w)).length;
  return {
    text,
    titleCase: (!long.length || capped >= long.length * 0.6) && !/(?:\p{Ll}[.,]|:)\s*$/u.test(text),
    size: first.height,
    // Set larger than the lyrics, if only a little.
    big: !!body && first.height > body * 1.02,
    chord: CHORD.test(first.text),
    worthy: !text.includes('[') && titleWorthy(text) && /\p{L}{3}/u.test(text) && text.length <= 70
      && !SECTION_LABEL.test(text) && !(body && first.height < body),
    link: top.some(l => video(l.text)) || (page.links || []).some(k => youtubeOf(k.url) && k.top >= lowest - 2),
    // Diagram names, in small type, just under the first line: still in the
    // lines, or taken out of them (page.diagrams, withoutDiagramText).
    labels: page.lines.slice(firstAt + 1, firstAt + 3).some(l => !l.text.includes('[') && body
      && l.height < body * (1 - DIAGRAM_SIZE) && (chordNamesOnly(l.text) || gluedChordNames(l.text.trim())))
      || (page.diagrams || []).some(y => y < first.y && y > (page.lines[firstAt + 2]?.y ?? -Infinity)),
  };
}

/** How every page of a book begins (pageHead), for the page picker. */
export function bookHeads(pages = []) {
  const junk = furniture(pages);
  return pages.map(p => pageHead(p, junk));
}

// Do two pages begin the same way? `look` is which features count.
function headsMatch(h, size, look) {
  return !!h && h.worthy && h.size >= size * LOOK_SIZE[0] && h.size <= size * LOOK_SIZE[1] && look.every(f => h[f]);
}

/**
 * The book's look, from the songs title type found: { size, look: ['link',
 * 'labels'], starts: Set of pages inside songs that begin that way }, or null
 * when the book has no look to go on.
 */
export function bookLook(pages = [], found = []) {
  const heads = bookHeads(pages);
  const starts = found.filter(s => s.lines.some(l => CHORD.test(l.text))).map(s => s.firstPage);
  if (starts.length < LOOK_MIN_SONGS) return null;
  const startHeads = starts.map(p => heads[p - 1]).filter(Boolean);
  const sizes = startHeads.map(h => h.size).sort((a, b) => a - b);
  const size = sizes[Math.floor(sizes.length / 2)];
  const look = LOOKS.filter(f => startHeads.filter(h => h[f]).length >= starts.length * LOOK_SHARE);
  if (!look.length) return null;
  const isStart = new Set(starts);
  const inSong = new Set(found.flatMap(s => (s.lastPage > s.firstPage ? Array.from({ length: s.lastPage - s.firstPage }, (_, i) => s.firstPage + 1 + i) : [])));
  // The middle of a song, for sure: its first line has chords in it.
  const middles = [...inSong].filter(p => heads[p - 1]?.chord);
  if (middles.length && middles.filter(p => look.every(f => heads[p - 1][f])).length > middles.length * LOOK_ELSEWHERE_MAX) return null;
  return { size, look, starts: new Set([...inSong].filter(p => !isStart.has(p) && headsMatch(heads[p - 1], size, look))) };
}

/**
 * Pages that begin the way page `p` does, among those marked Same song — for
 * the page picker to offer when you make `p` a new song. By the same features
 * as the book's look: the first line's size, a video link near the top, the
 * diagram names under it. A size alone is enough here: you've said what a
 * start looks like, and you're asked before anything changes.
 */
export function pagesLike(heads = [], p = 1, marks = []) {
  const h = heads[p - 1];
  if (!h?.worthy) return [];
  const look = LOOKS.filter(f => h[f]);
  const out = [];
  marks.forEach((m, i) => {
    const o = heads[i];
    if (i + 1 === p || m !== 'same' || !o) return;
    if (headsMatch(o, h.size, look) && Math.abs(o.size - h.size) <= h.size * 0.06 && LOOKS.every(f => !!o[f] === !!h[f])) out.push(i + 1);
  });
  return out;
}

// ---- Chord diagrams' text --------------------------------------------------
//
// Books that print a chord diagram for each chord (Ken Walker's: Cowboy Songs,
// 30 Lovesongs, Beatles Songs) leave the diagrams' text in the PDF: the chord
// names over them, at about 60% of the lyric size, and the finger numbers on
// the dots, at about 40%. Read as text they land in the chart as lines of
// their own ("Am C", "21 1 1") or on the end of a lyric, wherever a diagram
// sits beside it ("pleasure3", "do CDm"). Each is its own run of text, so
// they come out run by run, before the lines are put together: text this much
// smaller than the lyrics (DIAGRAM_TEXT) that is only digits, or only chord
// names, standing apart from other words. Only on a page with chords in
// brackets — the lyrics give the size to measure by, and a contents page keeps
// its page numbers — and with both kinds on it, names and finger numbers, as
// diagrams have. Section labels in small type ("CHORUS") are words, and stay.
const DIAGRAM_TEXT = 0.7;
// Finger numbers are smaller still; a tab's fret numbers are not.
const FINGER_TEXT = 0.5;
const DIGITS_ONLY = /^[\d\s]+$/;

/**
 * A page's text runs without its chord diagrams' names and finger numbers:
 * { items, names }, where `names` is the height up the page (y) of each chord
 * name taken out — where the diagrams were, which is part of a book's look
 * (pageHead).
 */
export function withoutDiagramText(items = []) {
  const none = { items, names: [] };
  const all = items.filter(it => it && typeof it.str === 'string');
  const chords = all.map(it => it.str).join(' ').match(/\[[A-G][^\]\s]{0,9}\]/g) || [];
  if (chords.length < 2) return none;
  // The lyrics' size: the height that carries the most letters.
  const weight = new Map();
  for (const it of all) {
    const letters = (it.str.match(/\p{L}/gu) || []).length;
    if (letters < 3 || !it.height) continue;
    const h = Math.round(it.height * 2) / 2;
    weight.set(h, (weight.get(h) || 0) + letters);
  }
  const body = [...weight].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0]?.[0];
  if (!body) return none;
  const kind = (it) => {
    const t = it?.str?.trim();
    if (!t || !it.height || it.height >= body * DIAGRAM_TEXT || t.includes('[')) return null;
    if (DIGITS_ONLY.test(t)) return it.height < body * FINGER_TEXT ? 'finger' : null;
    return chordNamesOnly(t) || gluedChordNames(t) || ONE_CHORD.test(t) ? 'name' : null;
  };
  const kinds = items.map(kind);
  const at = (it) => ({ x: it.transform?.[4] ?? 0, y: it.transform?.[5] ?? 0, w: it.width || 0 });
  // Small type that runs straight on from a word is part of it, as the small
  // capital B of "By: Jim Messina" (Rock.n.Ukes) is, or a tab's fret number
  // from its dashes. A diagram's text stands apart.
  const touches = (it) => {
    const a = at(it);
    const near = Math.max(1, it.height * 0.3);
    return items.some((o, j) => {
      if (o === it || kinds[j] || !o?.str?.trim()) return false;
      const b = at(o);
      return Math.abs(b.y - a.y) <= 2 && (Math.abs(b.x - (a.x + a.w)) < near || Math.abs(a.x - (b.x + b.w)) < near);
    });
  };
  const apart = items.map((it, i) => Boolean(kinds[i]) && !touches(it));
  // A diagram is its name AND the finger numbers on its dots. Small chord
  // names with no finger numbers are a chart's own — the chord row over the
  // tab in Here Comes the Sun (Rock.n.Ukes) — and small digits with no names
  // are something else again.
  const count = (k) => kinds.filter((x, i) => x === k && apart[i]).length;
  if (count('finger') < 2 || count('name') < 1) return none;
  const names = [];
  const kept = items.filter((it, i) => {
    if (!apart[i]) return true;
    if (kinds[i] === 'name') names.push(at(it).y);
    return false;
  });
  return { items: kept, names };
}

// Every page's own lines — no furniture, no page numbers, no diagram names —
// for the page picker, which reads a title off each page by itself.
export function bookContent(pages = []) {
  const junk = furniture(pages);
  return pages.map(p => contentLines(p, junk));
}

// One song picked out by hand in the page picker: its pages, in order, read as
// one chart. `pages` are the book's own lines for just those pages (bookContent,
// so the book's furniture is already gone) with their links.
//
// The pages are known to be one song, so nothing here may split it. The title
// and header are found the usual way, and everything from the first line of
// the chart on is kept, whatever else looks like a title further down — a
// CHORUS set large is still part of the song. When something with chords
// comes before what was taken for the title, the title was a guess too far
// down the page, and every line is kept.
//
// A "by" line counts for more here than in a whole book: on one song's page,
// Brighton's "Mr. Blue Sky / by Jeff Lynne" is the title whatever else on the
// page is set larger ("CHORDS", over its diagrams). When no title is found the
// picker's own — `title`, read off the page — is taken off the top if it's
// printed there.
//
// Returns { artist, youtubeUrl, text }, or null when there is no chart in it.
const bareTitle = (t) => titleKey(withoutKeyMark(t).replace(KEY_LAST, ''));
export function chartFromPages(pages = [], title = '') {
  const all = pages.flatMap((p, i) => p.lines.map(line => ({ line, page: i })));
  if (!all.some(x => CHORD.test(x.line.text))) return null;
  let found = byTitleType(pages);
  const byLines = byByLines(pages);
  if (wellFound(byLines) >= wellFound(found) && byLines.length) found = byLines;
  const at = found.onePerPage ? -1 : found.findIndex(s => s.lines.length);
  const head = at >= 0 ? found[at] : null;
  const first = head?.lines[0];
  let from = first ? all.findIndex(x => x.page >= head.firstPage - 1 && x.line.text === first.text && x.line.y === first.y) : -1;
  // A key after a title, "Desperado [G]", is no chord before the chart: only
  // on a line in title type, so a lyric ending on a chord is still one.
  const body0 = bodyHeight(pages[0]?.lines || []);
  const chordAbove = (x) => CHORD.test(body0 && x.line.height >= body0 * TITLE_ARTIST_RATIO ? withoutKeyMark(x.line.text) : x.line.text);
  if (from < 0 || all.slice(0, from).some(chordAbove)) from = 0;
  let artist = from > 0 ? found.slice(0, at + 1).map(s => s.artist).find(Boolean) || '' : '';
  let youtubeUrl = from > 0 ? head.youtubeUrl || '' : '';
  let capo = from > 0 ? head.capo || '' : '';
  if (!from && title) {
    const n = all.slice(0, TITLE_MAX_LINES + 1).findIndex(x => bareTitle(x.line.text) === bareTitle(title));
    if (n >= 0 && !all.slice(0, n).some(chordAbove)) {
      // …and the header under it, as under any title: the writer, a video.
      const cur = newSong(title, 1);
      cur.titleSeen = true;
      const body = bodyHeight(pages[0].lines);
      for (from = n + 1; from < all.length && cur.afterTitle < 3 && !all[from].page; from++) {
        cur.afterTitle++;
        if (!takeHeader(cur, all[from].line, pages[0], body)) break;
      }
      artist = cur.artist;
      youtubeUrl = cur.youtubeUrl;
      capo = cur.capo || '';
    }
  }
  const lines = all.slice(from).map((x, i, kept) => (
    !i ? { ...x.line, gapBefore: 0 } : x.page !== kept[i - 1].page ? { ...x.line, gapBefore: Infinity } : x.line));
  const header = headerFields(textFromLines(lines), capo);
  capo ||= header.capo;
  // Often in the corner, over the title, so outside the chart's own lines.
  const key = capo ? '' : header.key || all.slice(0, from).map(x => printedKey(x.line.text)).find(Boolean) || '';
  return { artist, youtubeUrl: youtubeUrl || header.youtubeUrl, capo, ...(key ? { key } : {}), text: header.text };
}

// ROUND BRACKETS. A common way to write a chart without ChordPro: "(Am) She
// leads a (G) lonely life" — Ukulele Wednesdays, Moogly, the Christmas Ukulele
// Song Book. Each "(Am)" is exactly a "[Am]", so turning one into the other
// keeps the chart as the book wrote it and lets the rest of the splitter read it.
//
// Only for a book that writes its charts that way. Lyrics have brackets of
// their own — "(x4)", "(oh whey oh)", "(Bb C7)" over a chord line — so a book
// qualifies only when lines with lyrics AND a bracketed chord name are common,
// and outnumber the square-bracket ones. Inside it, only a bracket holding one
// chord name and nothing else changes.
//
// A book can also mix the two: TUSC writes "Yellow" with [G] and "Faith" with
// (C), and decided for the whole book, Faith lost its chords. When the book as
// a whole does not qualify, each page is decided on its own, by the same test.
const PAREN_CHORD = /\(([A-G][#b♯♭]?(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+)?\d{0,2}(?:(?:sus|add|maj|b|#|-)\d{1,2})*(?:\/[A-G][#b♯♭]?)?)\)/g;
const PAREN_BOOK_MIN = 10;
const PAREN_PAGE_MIN = 3;

export function roundBracketChords(pages = []) {
  const counts = pages.map(p => {
    let inline = 0, square = 0;
    for (const l of p.lines) {
      if (CHORD.test(l.text)) { square++; continue; }
      PAREN_CHORD.lastIndex = 0;
      if (PAREN_CHORD.test(l.text) && /[a-z]{3}/i.test(l.text.replace(PAREN_CHORD, ''))) inline++;
    }
    return { inline, square };
  });
  const inline = counts.reduce((n, c) => n + c.inline, 0);
  const square = counts.reduce((n, c) => n + c.square, 0);
  const swap = (p) => ({ ...p, lines: p.lines.map(l => (l.text.includes('(') ? { ...l, text: l.text.replace(PAREN_CHORD, '[$1]') } : l)) });
  if (inline >= PAREN_BOOK_MIN && inline > square) return { pages: pages.map(swap), converted: true, mixed: false };
  const own = counts.map(c => c.inline >= PAREN_PAGE_MIN && c.inline > c.square);
  if (!own.some(Boolean)) return { pages, converted: false, mixed: false };
  return { pages: pages.map((p, i) => (own[i] ? swap(p) : p)), converted: true, mixed: true };
}
