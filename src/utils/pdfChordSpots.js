// Where the chords are printed on a PDF page, so a page can be shown in another
// key: each chord is covered and drawn again, transposed (pdfChordPaint.js).
//
// This is the free, exact half: a PDF that has real text (nearly every songbook
// made on a computer) says what each letter is and where it is drawn, so no
// reading by eye is needed. A scanned page has no text, finds nothing here, and
// stays in its printed key.
//
// What counts as a chord:
//  - every chord on a ROW OF CHORDS, the line above the lyrics (isChordLine
//    decides, the same test the importer uses, so "A long time ago" stays a
//    lyric);
//  - a chord in brackets in a lyric, "[G]Over the river" or "(C)Silent night".
// A superscript set as its own run ("F" with a raised "7") goes with its chord.
//
// Spots are in the page's own space (points, y up, baseline), unrotated, so one
// list serves every zoom and every quarter turn.

import { isChordLine, isTabLine, CHORD_PREFIX } from './visualImport.js';
import { transposeChord } from './transpose.js';
import { isBracketWord } from './chordWord.js';
import { withChordSigns } from './musicSigns.js';

// Runs this close in height are on one row.
const ROW_TOLERANCE = 0.3;      // of the text's size
// A gap this wide between runs, in sizes, is a space even if none was typed.
const SPACE_GAP = 0.2;
// A gap this wide parts two columns that happen to share a line: a box of
// chords beside the lyrics (the Green Bay Ukulele Club's "Simplified
// Progression" in Rudolph, whose rows of chords were read as part of the
// lyric line beside them, and left in the old key).
const COLUMN_GAP = 4;
const STEP_GAP = 1.5;
// A heading is set much larger than a page's chords and lyrics ("A" over the
// songs that start with it, in an index).
const HEADING = 1.6;
// A raised or lowered ending set as its own run: F + "7", Bb + "m".
const SUFFIX = /^(?:[#b♯♭]|[#b♯♭]?(?:m|min|dim|aug|maj\d*|sus\d*|add\d+|\d{1,2}|[b#♭♯]\d{1,2}|°7?|\+))$/u;

// The chord test reads plain b and #.
const plain = (s) => s.replace(/♭/g, 'b').replace(/♯/g, '#');
// CHORD_TOKEN, anchored at both ends, built from the importer's prefix so the
// two can't disagree about what a chord is.
const WHOLE_CHORD = new RegExp(`${CHORD_PREFIX.source}$`);
const upright = (it) => !it.transform?.[1] && !it.transform?.[2];
const sizeOf = (it) => Math.abs(it.transform?.[3] || 0) || it.height || 0;

/**
 * Where each letter of a run starts, in page units from the run's x, plus its
 * end. `measure(text, item)` gives a width in any unit (a canvas's), and the
 * run's own width scales it to the page; without one every letter gets an equal
 * share, which is close for chords and wrong for a long run of mixed letters.
 */
function letterEdges(it, measure) {
  const chars = [...it.str];
  const total = it.width > 0 ? it.width : sizeOf(it) * 0.55 * chars.length;
  // Each letter's own width, where the run says (text read from its glyphs,
  // pdfGlyphText.js): exact, as the font has it.
  const own = it.advances;
  if (own?.length === chars.length && own.some(w => w > 0)) {
    const sum = own.reduce((a, b) => a + b, 0);
    const edges = [0];
    let at = 0;
    for (const w of own) { at += w; edges.push((at / sum) * total); }
    return edges;
  }
  if (!measure || chars.length < 2) {
    const w = total / Math.max(chars.length, 1);
    return chars.map((_, k) => k * w).concat(total);
  }
  const full = measure(it.str, it) || 1;
  const edges = [0];
  let text = '';
  for (const ch of chars) { text += ch; edges.push((measure(text, it) / full) * total); }
  return edges;
}

/**
 * The page's text runs gathered into rows, each row as one string with every
 * letter's place: { text, size, y, letters: [{ ch, x, x1, item }] }.
 */
function rowsOf(items, measure) {
  const runs = items.filter(it => it?.str && it.str.trim() && upright(it));
  const rows = [];
  for (const it of runs) {
    const y = it.transform[5];
    const size = sizeOf(it);
    const row = rows.find(r => Math.abs(r.y - y) <= ROW_TOLERANCE * Math.max(size, r.size, 1));
    if (row) { row.items.push(it); row.size = Math.max(row.size, size); }
    else rows.push({ y, size, items: [it] });
  }
  // Each line parted into its columns.
  const parted = [];
  for (const row of rows) {
    row.items.sort((a, b) => a.transform[4] - b.transform[4]);
    let part = null, end = -Infinity, prev = null;
    for (const it of row.items) {
      const x = it.transform[4], gap = x - end, size = Math.max(row.size, 1);
      // A narrower gap parts them too where the line steps up or down between
      // two runs of one size: Rudolph's last row of chords and the shape box
      // beside it, set 3 points higher.
      const steps = prev && Math.abs(sizeOf(prev) - sizeOf(it)) < 0.1 * size
        && Math.abs(prev.transform[5] - it.transform[5]) > 0.1 * size;
      if (!part || gap > COLUMN_GAP * size || (steps && gap > STEP_GAP * size)) { part = { y: it.transform[5], size: 0, items: [] }; parted.push(part); }
      part.items.push(it);
      part.size = Math.max(part.size, sizeOf(it));
      end = Math.max(end, x + (it.width || 0));
      prev = it;
    }
  }
  rows.length = 0;
  rows.push(...parted);
  for (const row of rows) {
    row.items.sort((a, b) => a.transform[4] - b.transform[4]);
    const letters = [];
    const seen = [];
    let end = null;
    for (const it of row.items) {
      const x = it.transform[4];
      // The same run painted twice over itself (a link's text often is) is one.
      if (seen.some(s => s.str === it.str && Math.abs(s.transform[4] - x) < 1)) continue;
      seen.push(it);
      if (end !== null && x - end > SPACE_GAP * Math.max(sizeOf(it), 1) && letters.length && letters.at(-1).ch !== ' ') {
        letters.push({ ch: ' ', x: end, x1: x, item: null });
      }
      const edges = letterEdges(it, measure);
      [...it.str].forEach((ch, k) => letters.push({ ch, x: x + edges[k], x1: x + edges[k + 1], item: it }));
      end = x + edges.at(-1);
    }
    row.letters = letters;
    row.text = letters.map(l => l.ch).join('');
  }
  return rows.sort((a, b) => b.y - a.y);
}

// The chords in a row of chords, as letter ranges [from, to).
function chordsInRow(text) {
  const out = [];
  const flat = plain(text);
  for (const m of flat.matchAll(/\S+/g)) {
    const token = m[0];
    let i = 0;
    while (i < token.length) {
      // A chord starts a token or follows a separator: "G-D", "↓C", "(C)".
      const before = token[i - 1];
      if (/[A-G]/.test(token[i]) && (i === 0 || !/[\p{L}\p{N}#]/u.test(before))) {
        const c = token.slice(i).match(CHORD_PREFIX)?.[0];
        const after = token[i + (c?.length || 0)];
        if (c && WHOLE_CHORD.test(c) && (after === undefined || !/[\p{L}\p{N}]/u.test(after))) {
          out.push([m.index + i, m.index + i + c.length]);
          i += c.length;
          continue;
        }
      }
      i++;
    }
  }
  return out;
}

// A chord in a lyric is in brackets: "[G]Over", "(C)Silent". The name, and its
// closing bracket, which moves along when the new name is longer.
//
// A key named in a note is not a chord being played: "For original key (C#),
// capo first fret", "to play album key (C#)". It stays as printed, and out of
// the chord panel.
const NAMES_A_KEY = /\bkey(?:\s+of)?\s*$/i;
function chordsInLyric(text) {
  const out = [];
  const flat = plain(text);
  for (const m of flat.matchAll(/[[(]([A-G][^\])\s]*)[\])]/g)) {
    if (!WHOLE_CHORD.test(m[1]) || NAMES_A_KEY.test(flat.slice(0, m.index))) continue;
    out.push([m.index + 1, m.index + 1 + m[1].length, 1]);
  }
  return out;
}

// A section's name at the start of a row of chords: "V1:", "Chorus:", "Pre-
// Chorus:", "[Verse 2]". A name that is itself a chord ("A:") isn't one.
const SECTION = /^\s*(?:\[([^\]]{1,20})\]|([A-Za-z][\w .'’-]{0,18}?)\s*:)\s+/;

/**
 * A row with its section name blanked out (same length, so letters keep their
 * places), or null when it doesn't start with one.
 */
export function withoutSection(text) {
  const m = text.match(SECTION);
  if (!m) return null;
  const name = (m[1] || m[2]).trim();
  if (isChordLine(plain(name))) return null;
  return ' '.repeat(m[0].length) + text.slice(m[0].length);
}

// A word in square brackets that isn't a chord is a note on the row, like a
// note in parentheses: "C/ [stop]", "G [hold]". Blanked out (same length, so
// letters keep their places) before the row is judged. The importer's own rule
// is that brackets mean chords set inline ("[G]Over the river"), so a row of
// chords ending "[stop]" read as a lyric and stayed in the old key: Howard's
// Feliz Navidad, its intro and every verse's last chord (2026-12-01).
export function withoutBracketNotes(text) {
  return text.replace(/\[([^\][]*)\]/g, (m, inner) => (WHOLE_CHORD.test(plain(inner.trim())) ? m : ' '.repeat(m.length)));
}

const median = (xs) => {
  const s = xs.filter(x => x > 0).sort((a, b) => a - b);
  return s.length ? s[s.length >> 1] : 0;
};

/**
 * Every chord printed on a page, from pdf.js text content.
 * `styles` is textContent.styles (for ascent/descent); `measure` is optional
 * (see letterEdges).
 *
 * Returns [{ text, tail, x, x1, y, size, top, bottom, fontName, limit, inline, bold?, italic? }]:
 * `text` as printed, `tail` its closing bracket if it has one, x..x1 across
 * both, y the baseline, top/bottom the box to cover,
 * `limit` how far right a longer name may reach before it runs into the next
 * thing printed on its row, and `bold`/`italic` where only the font file says.
 */
export function chordSpots(items = [], { styles = {}, measure } = {}) {
  const rows = rowsOf(withChordSigns(items), measure);
  const usual = median(rows.map(r => r.size));
  const spots = [];
  const taken = new Set();
  rows.forEach((row) => {
    if (usual && row.size > HEADING * usual) return;
    // "V1:  C   F   G" is a row of chords once its section name is set aside.
    const bare = withoutBracketNotes(row.text);
    const rest = withoutSection(bare);
    const isRowOf = (t) => { const f = plain(t.trim()); return !!f && isChordLine(f) && !isTabLine(f); };
    const labelled = rest !== null && isRowOf(rest);
    const isRow = labelled || isRowOf(bare);
    const ranges = isRow ? chordsInRow(labelled ? rest : bare) : chordsInLyric(row.text);
    ranges.forEach(([from, to, tail = 0], k) => {
      const letters = row.letters.slice(from, to);
      const closing = row.letters.slice(to, to + tail);
      const first = letters[0], last = closing.at(-1) || letters.at(-1);
      if (!first?.item) return;
      const it = first.item;
      const size = sizeOf(it);
      const style = styles[it.fontName] || {};
      const ascent = style.ascent > 0 ? style.ascent : 0.8;
      const descent = style.descent < 0 ? style.descent : -0.22;
      // The next thing printed on the row, which a longer name must not cover.
      // A name in brackets may take the space after its bracket, not the word.
      const next = row.letters.slice(to + tail).find(l => l.ch.trim());
      const nextChord = ranges[k + 1] && row.letters[ranges[k + 1][0]];
      // Nothing after it: a few letters' room, which is plenty for any name.
      // Never Infinity, which canvas takes as a reason to draw nothing at all.
      // A name may take up to half the space before what follows it, where
      // that space is narrow (Til There Was You's "[C] bells").
      const until = Math.min(next?.x ?? Infinity, nextChord?.x ?? Infinity, last.x1 + 3 * size);
      const limit = Math.max(last.x1, until - Math.min(0.25 * size, 0.5 * (until - last.x1)));
      spots.push({
        text: letters.map(l => l.ch).join(''),
        tail: closing.map(l => l.ch).join(''),
        x: first.x, x1: last.x1, y: it.transform[5], size,
        top: it.transform[5] + ascent * size, bottom: it.transform[5] + descent * size,
        fontName: it.fontName, limit, inline: !isRow,
        ...(it.bold ? { bold: true } : {}), ...(it.italic ? { italic: true } : {}),
      });
      taken.add(row);
    });
  });
  // A raised or lowered ending set as its own run goes with the chord before it.
  for (const row of rows) {
    if (taken.has(row)) continue;
    for (const it of row.items) {
      const s = it.str.trim();
      if (!SUFFIX.test(s)) continue;
      const x = it.transform[4];
      const host = spots.find(sp => !sp.inline && Math.abs(x - sp.x1) < 0.5 * sp.size
        && it.transform[5] > sp.y - 0.5 * sp.size && it.transform[5] < sp.y + 0.8 * sp.size);
      if (!host) continue;
      const size = sizeOf(it);
      host.text += s;
      host.x1 = Math.max(host.x1, x + (it.width || size * 0.5 * s.length));
      host.top = Math.max(host.top, it.transform[5] + 0.8 * size);
      host.bottom = Math.min(host.bottom, it.transform[5] - 0.22 * size);
      host.limit = Math.max(host.limit, host.x1);
    }
  }
  return spots;
}

const ACCIDENTAL = /^([A-G])([b#♭♯]?)/u;

/**
 * A printed chord name moved by `semitones`, spelled with flats or sharps, and
 * written the way the page writes it: "B♭7" stays in ♭ glyphs, "Bb7" in b.
 * Everything after the root, but a slash bass, is kept as printed.
 */
export function transposePrinted(printed, semitones, useFlats) {
  if (!semitones || !ACCIDENTAL.test(printed)) return printed;
  const glyphs = /[♭♯]/u.test(printed);
  const spell = (note) => (glyphs ? note.replace('b', '♭').replace('#', '♯') : note);
  // Moved whole, since a chord's name in a key depends on all of it; then only
  // the root and the bass are taken from that.
  const whole = plain(printed);
  const [, root, bass] = transposeChord(isBracketWord(whole) ? whole.slice(0, printed.match(ACCIDENTAL)[0].length) : whole, semitones, useFlats)
    .match(/^([A-G][b#]?).*?(?:\/([A-Ga-g][b#]?))?$/);
  const [, letter, acc] = printed.match(ACCIDENTAL);
  let rest = printed.slice(letter.length + acc.length);
  // A bass printed small, "F/c", stays small: "G/d".
  if (bass) rest = rest.replace(/\/([A-Ga-g][b#♭♯]?)$/u, `/${spell(bass)}`);
  return spell(root) + rest;
}
