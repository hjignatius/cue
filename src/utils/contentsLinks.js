// A book's contents page, read by its LINKS.
//
// Plenty of songbooks have no bookmarks but a contents page you can tap: MCCR
// Folk Jam Volume 1 has none worth the name and 465 songs listed, each line a
// link to its song (Howard, 2026-12-19). Such a link says what a bookmark
// says — "a song called this starts on that page" — so it becomes one, and
// songbook.js needs to know nothing new. The printed page numbers alone
// wouldn't do: that book's own numbering drifts from the PDF's by three pages.
//
// Pure: the links and the page's text runs come in, names and pages go out.

// Fewer links than this on a page is a song with a "Return to index" on it.
export const CONTENTS_LINKS_MIN = 5;

// "Song ........ 012", "Song....iii": the dots, and the page after them.
const LEADERS = /\s*(?:\.\s?){3,}\s*([\divxlc]*)\s*\.*\s*$/i;
// A page number on its own after the name, with a gap and no dots.
const TRAILING_PAGE = /\s{2,}\d{1,4}\s*$/;
// Links about the book, not a song: the letters along the top, "Go To
// Contents", "TOP". Not "Back to Black".
const NAVIGATION = /^(?:top|back|next|previous|home|(?:.*\b(?:go|return|back) to )?(?:the )?(?:(?:table of )?contents|index|top|start|song ?list)(?: page)?|page \d+|\P{L}*\p{L}?\P{L}*)$/iu;
const ROMAN = /^[ivxlc]+$/i;

/**
 * The songs one contents page links to: [{ title, page, front }].
 *   links  [{ rect: [left, bottom, right, top], to }], `to` a page from 1
 *   items  the page's text runs, as pdf.js gives them
 *
 * A link's name is the line of text it sits on: the one whose baseline is
 * nearest its middle, since a link drawn two lines tall (MCCR Folk Jam) holds
 * the line below as well. Only the runs that start inside it, so the second
 * column of a contents page keeps its own names.
 *
 * `front` is an entry numbered "ii": before the songs, so house rules and
 * chord charts rather than a song.
 */
export function contentsEntries(links = [], items = []) {
  const runs = items.filter(i => i?.str?.trim()).map(i => ({ str: i.str, x: i.transform?.[4] ?? 0, y: i.transform?.[5] ?? 0, w: i.width || 0, h: i.height || 0 }));
  const out = [];
  for (const { rect, to } of links) {
    if (!to || !Array.isArray(rect)) continue;
    const left = Math.min(rect[0], rect[2]), right = Math.max(rect[0], rect[2]);
    const bottom = Math.min(rect[1], rect[3]), top = Math.max(rect[1], rect[3]);
    // A baseline sits below the middle of its letters.
    const middle = (r) => r.y + r.h * 0.3;
    const inside = runs.filter(r => r.x >= left - 3 && r.x < right && middle(r) >= bottom && middle(r) <= top);
    if (!inside.length) continue;
    const centre = (bottom + top) / 2;
    const y = inside.reduce((a, b) => (Math.abs(middle(b) - centre) < Math.abs(middle(a) - centre) ? b : a)).y;
    const row = inside.filter(r => Math.abs(r.y - y) <= 2).sort((a, b) => a.x - b.x);
    // Runs drawn a word at a time have no space between them but the gap.
    const text = row.map((r, i) => {
      const prev = row[i - 1];
      const gap = prev ? r.x - (prev.x + prev.w) : 0;
      return (prev && gap > Math.max(1, r.h * 0.15) && !/\s$/.test(prev.str) && !/^\s/.test(r.str) ? ' ' : '') + r.str;
    }).join('');
    const dots = LEADERS.exec(text);
    const title = text.replace(LEADERS, '').replace(TRAILING_PAGE, '').replace(/\s+/g, ' ').trim();
    // "Peter Paul and Mary:" is a heading in the list, not a song (USGB).
    if (NAVIGATION.test(title) || title.endsWith(':')) continue;
    out.push({ title, page: to, ...(dots && ROMAN.test(dots[1]) ? { front: true } : {}) });
  }
  return out;
}

// A bookmark nobody named.
const UNNAMED = /^(?:untitled|bookmark|\P{L}*)$/iu;
const nameKey = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/**
 * Where the book says its songs start, from its bookmarks and its contents
 * page together, as songbook.js takes them: [{ title, page, top, from?, front? }].
 *
 *   bookmarks  from readBookmarks (pdfjs.js)
 *   contents   [{ title, page, front, on }], `on` the contents page it was on
 *   count      pages in the book
 *   perPage    how many marks a page make a list of songs, not of chapters
 *
 * Bookmarks win where there are enough of them, and the contents fills in the
 * songs they left out (MCCR Folk Jam Volume 2: 460 bookmarks, 520 songs). With
 * only a few — chapters, "Untitled" — the contents page is the list.
 */
export function songMarks(bookmarks = [], contents = [], count = 0, perPage = 0.25) {
  const named = (b) => !UNNAMED.test(b.title.trim());
  const marked = new Set(bookmarks.filter(named).map(b => b.page));
  // One nobody named, on a page a named one points at, is a slip of the mouse
  // and not a second song there (JBTS has four).
  const kept = bookmarks.filter(b => named(b) || !marked.has(b.page));
  const on = new Set(contents.map(c => c.on));
  // The same page by the same name twice is one entry that wrapped, or a song
  // also listed under its other name's letter.
  const seen = new Set();
  const listed = contents.filter(c => {
    if (on.has(c.page)) return false;
    const k = `${c.page}|${nameKey(c.title)}`;
    return !seen.has(k) && seen.add(k);
  }).map(({ title, page, front }) => ({ title, page, top: null, from: 'contents', ...(front ? { front } : {}) }));
  if (listed.length < Math.max(2, count * perPage)) return kept;
  if (marked.size < count * perPage) return listed;
  return [...kept.filter(b => named(b) || !listed.some(c => c.page === b.page)), ...listed.filter(c => !marked.has(c.page))];
}
