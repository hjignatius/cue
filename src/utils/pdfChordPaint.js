// A PDF page shown in another key: after pdf.js has drawn the page, each chord
// it printed (pdfChordSpots.js) is covered in the paper's own colour and drawn
// again, transposed, in the ink's own colour, at its own size, in a type close
// to the page's.
//
// Painted on the page's canvas, not laid over it, so it scrolls, turns and
// zooms with the page, and the ink layer and links above it are untouched.

import { chordSpots, transposePrinted } from './pdfChordSpots.js';

// The chords on each page of a document, found once per document and page.
const found = new WeakMap();

// A canvas to measure type on, so a run's letters can be placed by their real
// widths rather than an equal share each.
let measureCtx = null;
function measurer(styles) {
  if (typeof document === 'undefined') return undefined;
  measureCtx ??= document.createElement('canvas').getContext('2d');
  return (text, it) => {
    measureCtx.font = `100px ${styles[it.fontName]?.fontFamily || 'sans-serif'}`;
    return measureCtx.measureText(text).width;
  };
}

/** The chords printed on a pdf.js page, found once: { spots, styles }. */
export async function spotsOnPage(page) {
  let byPage = found.get(page.commonObjs);
  if (!byPage) { byPage = new Map(); found.set(page.commonObjs, byPage); }
  if (!byPage.has(page.pageNumber)) {
    byPage.set(page.pageNumber, page.getTextContent().then(tc => ({
      spots: chordSpots(tc.items, { styles: tc.styles, measure: measurer(tc.styles) }),
      styles: tc.styles,
    })));
  }
  return byPage.get(page.pageNumber);
}

// How bright a pixel is, 0..255.
const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

// The paper's colour around a box (the brightest common colour of its rim) and
// the ink's inside it (the pixel furthest from the paper).
function colours(ctx, [x0, y0, x1, y1]) {
  const pad = 2;
  const w = ctx.canvas.width, h = ctx.canvas.height;
  const X0 = Math.max(0, Math.floor(x0) - pad), Y0 = Math.max(0, Math.floor(y0) - pad);
  const X1 = Math.min(w, Math.ceil(x1) + pad), Y1 = Math.min(h, Math.ceil(y1) + pad);
  if (X1 <= X0 || Y1 <= Y0) return null;
  const { data } = ctx.getImageData(X0, Y0, X1 - X0, Y1 - Y0);
  const bw = X1 - X0;
  const rim = [];
  const inside = [];
  for (let y = 0; y < Y1 - Y0; y++) {
    for (let x = 0; x < bw; x++) {
      const i = (y * bw + x) * 4;
      (x < pad || y < pad || x >= bw - pad || y >= Y1 - Y0 - pad ? rim : inside).push(i);
    }
  }
  rim.sort((a, b) => lum(data, b) - lum(data, a));
  const p = rim[Math.floor(rim.length * 0.25)] ?? 0;
  const paper = [data[p], data[p + 1], data[p + 2]];
  let ink = [0, 0, 0], far = -1;
  for (const i of inside) {
    const d = Math.abs(data[i] - paper[0]) + Math.abs(data[i + 1] - paper[1]) + Math.abs(data[i + 2] - paper[2]);
    if (d > far) { far = d; ink = [data[i], data[i + 1], data[i + 2]]; }
  }
  const css = (c) => `rgb(${c[0]},${c[1]},${c[2]})`;
  return { paper: css(paper), ink: css(ink) };
}

// The face to draw a chord in: the page's family, bold if its font is.
function faceOf(page, spot, styles) {
  let bold = false, italic = false;
  try {
    const font = page.commonObjs.has(spot.fontName) ? page.commonObjs.get(spot.fontName) : null;
    const name = String(font?.name || '');
    bold = !!font?.bold || /bold|black|heavy|semibold/i.test(name);
    italic = !!font?.italic || /italic|oblique/i.test(name);
  } catch { /* the font isn't loaded; plain will do */ }
  const family = styles?.[spot.fontName]?.fontFamily || 'sans-serif';
  return { bold, italic, family };
}

/**
 * Draw the page's chords moved by `semitones` onto `ctx`, which pdf.js has just
 * rendered `page` into with `viewport`. Returns how many chords were redrawn.
 */
export async function paintTransposed(page, ctx, viewport, semitones, useFlats) {
  if (!semitones || !(((semitones % 12) + 12) % 12)) return 0;
  const { spots, styles } = await spotsOnPage(page);
  if (!spots.length) return 0;
  let drawn = 0;
  for (const spot of spots) {
    const name = transposePrinted(spot.text, semitones, useFlats);
    if (name === spot.text) continue;
    const label = name + (spot.tail || '');
    const box = viewport.convertToViewportRectangle([spot.x, spot.bottom, spot.x1, spot.top]);
    const device = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
    const c = colours(ctx, device);
    if (!c) continue;
    const { bold, italic, family } = faceOf(page, spot, styles);
    ctx.save();
    // Into the page's own space, y up, so a turned page turns its chords too.
    ctx.transform(...viewport.transform);
    ctx.fillStyle = c.paper;
    const grow = 0.04 * spot.size;
    ctx.fillRect(spot.x - grow, spot.bottom - grow, spot.x1 - spot.x + 2 * grow, spot.top - spot.bottom + 2 * grow);
    ctx.translate(spot.x, spot.y);
    ctx.scale(1, -1);
    ctx.font = `${italic ? 'italic ' : ''}${bold ? 'bold ' : ''}${spot.size}px ${family}`;
    ctx.fillStyle = c.ink;
    ctx.textBaseline = 'alphabetic';
    const room = Math.max(spot.x1 - spot.x, spot.limit - spot.x);
    // Wider than its room, it's drawn narrower rather than over the next chord.
    // The paper is laid over only the old name, so a longer one needs its room
    // cleared too.
    const width = Math.min(ctx.measureText(label).width, room);
    if (width > spot.x1 - spot.x) {
      ctx.save();
      ctx.scale(1, -1);
      ctx.fillStyle = c.paper;
      ctx.fillRect(spot.x1 - spot.x, spot.bottom - spot.y - grow, width - (spot.x1 - spot.x) + grow, spot.top - spot.bottom + 2 * grow);
      ctx.restore();
    }
    ctx.fillText(label, 0, 0, room);
    ctx.restore();
    drawn++;
  }
  return drawn;
}

/** How many chords Cue can move on a document's pages (for the editor's note). */
export async function countSpots(doc) {
  let n = 0;
  for (let p = 1; p <= doc.numPages; p++) n += (await spotsOnPage(await doc.getPage(p))).spots.length;
  return n;
}
