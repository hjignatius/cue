// The Text panel without the style codes.
//
// THE SONG KEEPS ITS CODES. `**bold**` and `{c=#hex}…{/c}` stay in the text that
// is saved, previewed, shared, transposed and handed to the AI; nothing there
// knows this file exists. What changes is what the Text panel SHOWS: the same
// lines with the codes taken out. An edit made to that view is one splice, and
// it is carried back into the coded text here.
//
// Three rules hold it together, and scripts/styleHideCheck.mjs hammers on them:
//
//   1. What you typed is what you then see. If showing the result gave anything
//      else, the caret would jump and the iPhone keyboard would lose its place.
//   2. Lines the edit did not touch keep their coded text byte for byte.
//   3. A chord stays over the character it is over ON SCREEN. In the coded text
//      a chord line is padded past the codes in the words beneath it; the shown
//      line has that padding taken out, so chords sit on their words.
//
// ONLY A MATCHED PAIR IS HIDDEN. A lone `*` stays in sight, as something you
// typed; the moment its partner arrives both vanish and the words are italic.
// Lines whose stars are not styling (chord rows with strum marks, `# comments`,
// {directives}, section labels, tabs) are shown exactly as they are.

import { isChordLine, isTabLine, sectionLabelOf } from './visualImport.js';
import { emit } from './styleText.js';

const PLAIN = { bold: false, italic: false, color: null };
const same = (a, b) => a.bold === b.bold && a.italic === b.italic && a.color === b.color;
const isPlain = (s) => same(s, PLAIN);

// Lines chordPro.js never reads for styling.
function takesNoStyle(line) {
  return line.startsWith('#')
    || /^\{([a-zA-Z][\w-]*):\s*(.+?)\}$/.test(line)
    || isChordLine(line) || isTabLine(line.trim()) || !!sectionLabelOf(line);
}

const textOf = (cells) => cells.map(c => c.ch).join('');
const literal = (line) => [...Array(line.length).keys()].map(i => ({ ch: line[i], src: i, style: PLAIN }));

// One coded line -> the characters shown, each with its style and coded column.
function cellsOf(line) {
  if (!/[*{]/.test(line) || takesNoStyle(line)) return literal(line);
  const cells = readCells(line);
  // Codes around a "# Verse" or a lone "Am" are what stop it being a heading or
  // a chord row. Hidden, the panel would show one and the Preview another.
  return cells.length < line.length && takesNoStyle(textOf(cells)) ? literal(line) : cells;
}

function readCells(line) {
  const tokens = [];   // { at, len, kind, color?, on? }; `on` once it has a partner
  let bold = null, italic = null;
  const colors = [];
  for (let i = 0; i < line.length;) {
    let t = null;
    if (line[i] === '[') {   // a chord's name: "[G*]" is a strum mark, not styling
      const close = line.indexOf(']', i);
      if (close > i) { i = close + 1; continue; }
    } else if (line.startsWith('**', i)) {
      t = { at: i, len: 2, kind: 'bold' };
      if (bold) { bold.on = t.on = true; bold = null; } else bold = t;
    } else if (line[i] === '*') {
      t = { at: i, len: 1, kind: 'italic' };
      if (italic) { italic.on = t.on = true; italic = null; } else italic = t;
    } else if (line.startsWith('{/c}', i)) {
      t = { at: i, len: 4, kind: 'close' };
      const open = colors.pop();
      if (open) open.on = t.on = true;
    } else {
      const m = line[i] === '{' && /^\{c=([^}]+)\}/.exec(line.slice(i));
      if (m) { t = { at: i, len: m[0].length, kind: 'open', color: m[1].trim() }; colors.push(t); }
    }
    if (t) tokens.push(t);
    i += t ? t.len : 1;
  }
  const cells = [];
  const inForce = [];
  let style = PLAIN, next = 0;
  for (let i = 0; i < line.length;) {
    while (next < tokens.length && (tokens[next].at < i || !tokens[next].on)) next++;
    const t = tokens[next];
    if (t && t.at === i) {
      if (t.kind === 'open') inForce.push(t.color);
      if (t.kind === 'close') inForce.pop();
      style = {
        bold: t.kind === 'bold' ? !style.bold : style.bold,
        italic: t.kind === 'italic' ? !style.italic : style.italic,
        color: inForce[inForce.length - 1] ?? null,
      };
      i += t.len;
      continue;
    }
    cells.push({ ch: line[i], src: i, style });
    i += 1;
  }
  return cells;
}

// Column `col` through [from, to] pairs. A column with no character of its own
// (inside a code) goes to the character after it, and one past the end of the
// line keeps its distance from the end.
function through(col, pairs) {
  if (!pairs.length) return col;
  let lo = 0, hi = pairs.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (pairs[mid][0] < col) lo = mid + 1; else hi = mid; }
  if (lo < pairs.length) return pairs[lo][1];
  const [from, to] = pairs[pairs.length - 1];
  return to + (col - from);
}

// Move a chord line's chords to where their characters went, whole names only.
function moveChords(line, pairs) {
  let out = '';
  for (const t of line.matchAll(/\S+/g)) {
    const target = through(t.index, pairs);
    out = (out && out.length >= target ? out + ' ' : out.padEnd(target, ' ')) + t[0];
  }
  // The space just typed at the end has to survive, or it never appears.
  return line === line.trimEnd() ? out : out.padEnd(Math.max(through(line.length, pairs), out.length + 1), ' ');
}

const clean = (text) => (text || '').replace(/\r\n?/g, '\n');   // as a textarea does

function readLines(text) {
  const lines = clean(text).split('\n').map(coded => {
    const cells = cellsOf(coded);
    return { coded, cells, hidden: cells.length !== coded.length };
  });
  lines.forEach((l, i) => {
    const under = lines[i + 1];
    l.shown = under?.hidden && isChordLine(l.coded)
      ? moveChords(l.coded, [...under.cells.map((c, k) => [c.src, k]), [under.coded.length, under.cells.length]])
      : textOf(l.cells);
  });
  return lines;
}

/** The song as the Text panel shows it: no style codes. */
export function hideCodes(text) {
  if (!/[*{]/.test(text || '')) return clean(text);
  return readLines(text).map(l => l.shown).join('\n');
}

/** Each shown character's style, '\n' included, for carrying a copied passage. */
export function shownStyles(text) {
  const out = [];
  readLines(text).forEach((l, i) => {
    if (i) out.push(PLAIN);
    if (l.shown.length === l.cells.length) l.cells.forEach(c => out.push(c.style));
    else for (let k = 0; k < l.shown.length; k++) out.push(PLAIN);
  });
  return out;
}

// What style does newly typed text take? Replaced text hands its own on, so a
// corrected spelling keeps its color. Typing inside a styled stretch joins it,
// and so does finishing a word. A new word after it starts plain.
function styleFor(insert, gone, left, right) {
  if (gone.length && gone.every(s => same(s, gone[0]))) return gone[0];
  if (insert.includes('\n')) return PLAIN;
  if (left && right && same(left.style, right.style)) return left.style;
  if (left && /\S/.test(left.ch) && /^\S/.test(insert)) return left.style;
  return PLAIN;
}

/**
 * Replace [start, end) of the SHOWN text with `insert`, and return the coded
 * song that gives. `styles` (one per inserted character) puts back the styling
 * of a passage copied from this panel.
 */
export function spliceHidden(text, start, end, insert, styles = null) {
  const lines = readLines(text);
  const shown = lines.map(l => l.shown).join('\n');
  const was = shownStyles(text);
  const at = (i) => (i >= 0 && i < shown.length && shown[i] !== '\n' ? { ch: shown[i], style: was[i] } : null);
  const fill = styles ? null : styleFor(insert, was.slice(start, end), at(start - 1), at(end));
  const next = shown.slice(0, start) + insert + shown.slice(end);
  const now = [...was.slice(0, start), ...(styles || Array(insert.length).fill(fill)), ...was.slice(end)];

  const count = (s) => s.split('\n').length - 1;
  const first = count(next.slice(0, start));
  const nextLines = next.split('\n');
  const last = nextLines.length - 1 - count(shown.slice(end));
  const shift = lines.length - nextLines.length;

  // The words first, then the chord lines, which are placed by the words below.
  let pos = 0;
  const out = nextLines.map((line, i) => {
    const from = pos;
    pos += line.length + 1;
    if (i < first) return lines[i];
    if (i > last) return lines[i + shift];
    const cells = line.split('').map((ch, k) => ({ ch, col: k, ...now[from + k] }));
    let coded = cells.every(isPlain) ? line : emit(cells).text;
    // A line that has become a chord row, a comment or a label can't show style,
    // and its codes would come into view. The words matter more than the color.
    if (coded !== line && (takesNoStyle(coded) || takesNoStyle(line))) coded = line;
    const read = cellsOf(coded);
    return { coded, cells: read, hidden: read.length !== coded.length, shown: line };
  });
  for (let i = Math.max(0, first - 1); i <= last; i++) {
    const under = out[i + 1];
    if (!isChordLine(out[i].shown)) continue;
    const coded = under?.hidden ? moveChords(out[i].shown, [...under.cells.map((c, k) => [k, c.src]), [under.cells.length, under.coded.length]]) : out[i].shown;
    out[i] = { ...out[i], coded };
  }
  return out.map(l => l.coded).join('\n');
}

/**
 * The shown text became `next` with the caret at `caret`: find the one change
 * and carry it back. The caret settles which of two equal letters was typed.
 */
export function editHidden(text, next, caret = next.length) {
  const shown = hideCodes(text);
  if (next === shown) return text;
  let tail = next.length - caret;
  if (tail > shown.length || shown.slice(shown.length - tail) !== next.slice(caret)) {
    const most = Math.min(shown.length, next.length);
    tail = 0;
    while (tail < most && shown[shown.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
  }
  const most = Math.min(shown.length, next.length) - tail;
  let head = 0;
  while (head < most && shown[head] === next[head]) head++;
  return pasteHidden(text, head, shown.length - tail, next.slice(head, next.length - tail));
}

/**
 * Put `insert` in as a passage of a song. One that brings its own codes has its
 * chord rows padded past them already; read as shown text they would be padded
 * twice.
 */
export function pasteHidden(text, start, end, insert) {
  const bare = hideCodes(insert);
  return bare === insert
    ? spliceHidden(text, start, end, insert)
    : spliceHidden(text, start, end, bare, shownStyles(insert));
}

/** Replace every `find` in the shown text. */
export function replaceAllHidden(text, find, put) {
  const shown = hideCodes(text);
  const spots = [];
  for (let i = shown.indexOf(find); find && i !== -1; i = shown.indexOf(find, i + find.length)) spots.push(i);
  return spots.reverse().reduce((t, i) => spliceHidden(t, i, i + find.length, put), text);
}
