// A PDF page shown in another key: after pdf.js has drawn the page, each chord
// it printed (pdfChordSpots.js) is covered in the paper's own colour and drawn
// again, transposed, in the ink's own colour, at its own size, in a type close
// to the page's.
//
// Painted on the page's canvas, not laid over it, so it scrolls, turns and
// zooms with the page, and the ink layer and links above it are untouched.

import { chordSpots, transposePrinted } from './pdfChordSpots.js';
import { findGrids, gridsInPaths, picturesIn, pixelsOf, boxOnPage, labelsOver, readShape, nameShape, pathsOf, chordTables, alike, joined } from './pdfChordDiagrams.js';
import { resolveChordShape } from './chordLookup.js';
import { loadPdfjs } from './pdfjs.js';
import { documentReader } from './pdfGlyphText.js';

// The chords on each page of a document, found once per document and page.
const found = new WeakMap();

// Each document's reader of text whose fonts don't say which letter is which
// (pdfGlyphText.js), by its pages' commonObjs.
const readers = new WeakMap();
// Each page's text, read once: { items, styles }.
const texts = new WeakMap();

/** A page's text, readable even where its fonts lack letter tables. */
export function textOf(page) {
  let byPage = texts.get(page.commonObjs);
  if (!byPage) { byPage = new Map(); texts.set(page.commonObjs, byPage); }
  if (!byPage.has(page.pageNumber)) {
    byPage.set(page.pageNumber, page.getTextContent({ disableNormalization: true }).then(async (tc) => {
      const read = readers.get(page.commonObjs);
      return { items: read ? await read(page, tc.items) : tc.items, styles: tc.styles };
    }));
  }
  return byPage.get(page.pageNumber);
}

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
    byPage.set(page.pageNumber, textOf(page).then(async (tc) => {
      const spots = chordSpots(tc.items, { styles: tc.styles, measure: measurer(tc.styles) });
      // A font named only by its subset tag says its weight in its own file.
      const faces = spots.length ? await readers.get(page.commonObjs)?.faces?.(page, spots.map(s => s.fontName)) : null;
      for (const spot of spots) {
        const face = faces?.get(spot.fontName);
        if (face?.bold) spot.bold = true;
        if (face?.italic) spot.italic = true;
      }
      return { spots, styles: tc.styles };
    }));
  }
  return byPage.get(page.pageNumber);
}

// The chord diagrams printed on each page, found once per document and page.
const grids = new WeakMap();

// ---- Diagrams remembered by file ------------------------------------------
//
// Reading a page's diagram pictures is the slow part of showing it in another
// key, and a song's PDF is opened afresh each time it comes up: Next through a
// set and every changed song was read all over again. So what each file's
// pages hold is kept by the file's contents (a hash of its bytes), in memory
// and in this device's storage, and a file is read once.
//
// Bump the version when pdfChordDiagrams.js changes what it finds, so pages
// read by the old rules are read again.
const KEPT = 'cue_pdf_diagrams_v5';
const MAX_KEPT = 400;           // pages; the oldest used go first
const fileOf = new WeakMap();   // a document's commonObjs → its file's key
let kept = null;
let saving = null;

function keptPages() {
  if (kept) return kept;
  kept = {};
  try { kept = JSON.parse(localStorage.getItem(KEPT) || '{}') || {}; } catch { kept = {}; }
  return kept;
}
function keep(key, found) {
  const all = keptPages();
  all[key] = { ...found, t: Date.now() };
  const keys = Object.keys(all);
  if (keys.length > MAX_KEPT) {
    keys.sort((a, b) => all[a].t - all[b].t).slice(0, keys.length - MAX_KEPT).forEach(k => delete all[k]);
  }
  // Written once things settle, not once per page.
  clearTimeout(saving);
  // A tenth of a point is finer than any page needs, and a third the size.
  const tenth = (_, v) => (typeof v === 'number' && !Number.isInteger(v) ? Math.round(v * 10) / 10 : v);
  saving = setTimeout(() => { try { localStorage.setItem(KEPT, JSON.stringify(all, tenth)); } catch { /* full: kept in memory */ } }, 500);
}
function recall(key) {
  const hit = keptPages()[key];
  if (!hit) return null;
  hit.t = Date.now();
  return { hide: hit.hide, shapes: hit.shapes };
}

// A file's key: the start of a SHA-256 of its bytes. Null where the browser
// has no crypto.subtle (an insecure origin), which only means no remembering.
async function fileKey(data) {
  try {
    const sum = new Uint8Array(await crypto.subtle.digest('SHA-256', data));
    return [...sum.slice(0, 16)].map(b => b.toString(16).padStart(2, '0')).join('');
  } catch { return null; }
}

/**
 * Open a song's PDF from its bytes (a Uint8Array), so its chords are found
 * once per file rather than once per opening. Returns the pdf.js document.
 */
export async function openSongPdf(data) {
  const key = await fileKey(data);   // before pdf.js takes the bytes
  const pdfjs = await loadPdfjs();
  const doc = await pdfjs.getDocument({ data }).promise;
  try {
    const { commonObjs } = await doc.getPage(1);
    if (key) fileOf.set(commonObjs, key);
    // Text in fonts with no letter tables is read from the file itself.
    readers.set(commonObjs, documentReader(() => doc.getData(), pdfjs.OPS));
  } catch { /* read as pdf.js reads it */ }
  return doc;
}

// A picture pdf.js has decoded for this page, once it's ready.
function pictureOf(page, ref) {
  const objs = String(ref).startsWith('g_') ? page.commonObjs : page.objs;
  return new Promise((resolve) => {
    try { if (objs.has(ref)) { resolve(objs.get(ref)); return; } objs.get(ref, resolve); } catch { resolve(null); }
  });
}

/**
 * The printed chord diagrams on a page: { hide, shapes }.
 * `hide` is the page rectangles (page space, y up) they cover: each picture
 * that is a chord grid, and any chord name set in type just above it.
 * `shapes` is each picture of one diagram that Cue could read, as
 * { rect, frets, name }: for a page whose chords are only pictures, which are
 * drawn again in the new key (paintTransposed).
 */
export async function gridsOnPage(page) {
  let byPage = grids.get(page.commonObjs);
  if (!byPage) { byPage = new Map(); grids.set(page.commonObjs, byPage); }
  if (!byPage.has(page.pageNumber)) {
    const file = fileOf.get(page.commonObjs);
    const key = file && `${file}:${page.pageNumber}`;
    const known = key && recall(key);
    byPage.set(page.pageNumber, known ? Promise.resolve(known) : readDiagrams(page).then((read) => {
      if (!read) return { hide: [], shapes: [] };
      if (key && read.whole) keep(key, read.found);
      return read.found;
    }));
  }
  return byPage.get(page.pageNumber);
}

// Read a page's diagrams: { found, whole }, `whole` false when a picture
// couldn't be read (the document closed under it, on a quick Next), so a part
// is never remembered as the whole. Null when the page couldn't be read.
function readDiagrams(page) {
  let whole = true;
  return (async () => {
      const { OPS } = await loadPdfjs();
      const [ops, { items }] = await Promise.all([page.getOperatorList(), textOf(page)]);
      const rects = [];
      const shapes = [];
      // Pictures each of one diagram, and the pictures that aren't read as one.
      const diagrams = [], others = [];
      for (const pic of picturesIn(ops, OPS)) {
        try {
          const img = pic.image || await pictureOf(page, pic.ref);
          const px = pixelsOf(img);
          const found = px ? findGrids(px) : [];
          if (!found.length) { others.push(boxOnPage([0, 0, 1, 1], 1, 1, pic.m)); continue; }
          const boxes = found.map(g => boxOnPage(g, px.width, px.height, pic.m));
          // The whole picture, when it's about the size of the diagrams on it:
          // its own background is seldom quite the page's white, and its edge
          // would show. A page-sized picture with one diagram on it is cut to
          // the diagram.
          const whole = boxOnPage([0, 0, px.width, px.height], px.width, px.height, pic.m);
          const area = (r) => (r[2] - r[0]) * (r[3] - r[1]);
          const drawn = boxes.reduce((sum, b) => sum + area(b), 0);
          const own = area(whole) <= 4 * drawn;
          rects.push(...(own ? [whole] : boxes));
          if (own && boxes.length === 1) diagrams.push(whole);
          if (own && boxes.length === 1) {
            const read = readShape(px);
            const name = read && nameShape(read.frets);
            if (name) shapes.push({ rect: whole, frets: read.frets, name });
          }
          for (const box of boxes) rects.push(...labelsOver(box, items));
        } catch { whole = false; /* a picture that can't be read stays as printed */ }
      }
      // A picture the size of the diagrams beside it, in their row or column,
      // is one too, drawn too oddly to read (Til There Was You's Em, its
      // strings stopping short), or cut in strips laid edge to edge (the F of
      // Octopus's Garden, in three).
      for (const box of joined(others)) {
        if (diagrams.some(d => alike(d, box))) rects.push(box, ...labelsOver(box, items));
      }
      // Diagrams drawn with lines rather than pictures.
      try {
        for (const box of gridsInPaths(ops, OPS)) rects.push(box, ...labelsOver(box, items, { names: false }));
      } catch { whole = false; /* drawn some way Cue can't follow: left as printed */ }
      // Shapes spelled out in type, "Dm7 = 2 2 1 3", box and all.
      try {
        rects.push(...chordTables(items, pathsOf(ops, OPS).shapes, page.view));
      } catch { whole = false; }
      return { found: { hide: rects, shapes: sameSize(shapes) }, whole };
  })().catch(() => null);
}

// The diagrams of a page's chord list are printed one size. A picture much
// bigger or smaller is something else drawn as a grid ("SING A", the note to
// start on), and is left as printed.
function sameSize(shapes) {
  if (!shapes.length) return shapes;
  const area = (s) => (s.rect[2] - s.rect[0]) * (s.rect[3] - s.rect[1]);
  const usual = shapes.map(area).sort((a, b) => a - b)[shapes.length >> 1];
  return shapes.filter(s => area(s) >= 0.75 * usual && area(s) <= 1.25 * usual);
}

// The shape a chord is drawn with, on a diagram of `strings` strings: the
// player's own (`shapeOf`) when their instrument has that many, else Cue's
// first for a ukulele or a guitar. Null when there is none.
function fretsFor(name, strings, { shapeOf, strings: theirs } = {}) {
  if (shapeOf && theirs === strings) {
    const frets = shapeOf(name);
    if (frets?.length === strings) return frets;
  }
  try {
    return resolveChordShape(name, {}, strings === 6 ? 'guitar' : 'ukulele_gcea')?.frets || null;
  } catch { return null; }
}

/**
 * A chord diagram drawn the way Cue's chord panel draws one (ChordDiagram.jsx),
 * in the page's ink, filling `rect` (page space, y up). With no shape, the
 * name alone.
 */
function drawDiagram(ctx, viewport, rect, name, frets, strings, ink) {
  const n = frets?.length || strings;
  const W = 20 + 10 * (n - 1), H = 72;
  const [x0, y0, x1, y1] = rect;
  const s = Math.min((x1 - x0) / W, (y1 - y0) / H);
  ctx.save();
  ctx.transform(...viewport.transform);
  // Diagram units from here on, y down from its top left, as in the SVG.
  ctx.translate((x0 + x1) / 2 - (W * s) / 2, (y0 + y1) / 2 + (H * s) / 2);
  ctx.scale(s, -s);
  ctx.fillStyle = ink;
  ctx.strokeStyle = ink;
  const font = Math.min(12, W / (Math.max(1, name.length) * 0.62));
  ctx.font = `bold ${font}px sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (!frets) {
    ctx.fillText(name, W / 2, H / 2 + font / 3);
    ctx.restore();
    return;
  }
  ctx.fillText(name, W / 2, 6 + font);
  const used = frets.filter(f => f > 0);
  const max = used.length ? Math.max(...used) : 0;
  const min = used.length ? Math.min(...used) : 1;
  const rows = Math.min(5, Math.max(4, used.length ? max - min + 1 : 4));
  const row = 40 / rows;
  const start = max <= rows ? 1 : Math.max(min, max - rows + 1);
  const nut = 28;
  const x = (i) => 10 + 10 * i;
  if (start === 1) ctx.fillRect(9, nut, 10 * (n - 1) + 2, 2.5);
  else {
    ctx.font = '6px sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(start), 6, nut + row * 0.7);
    ctx.fillRect(9, nut, 10 * (n - 1) + 2, 1);
  }
  ctx.lineWidth = 0.8;
  ctx.beginPath();
  for (let f = 1; f <= rows; f++) { ctx.moveTo(10, nut + f * row); ctx.lineTo(x(n - 1), nut + f * row); }
  for (let i = 0; i < n; i++) { ctx.moveTo(x(i), nut); ctx.lineTo(x(i), nut + rows * row); }
  ctx.stroke();
  frets.forEach((f, i) => {
    const cy = nut - 2.5 - 1.5;
    if (f === 0) {
      ctx.lineWidth = 0.96;
      ctx.beginPath(); ctx.arc(x(i), cy, 2.5, 0, 2 * Math.PI); ctx.stroke();
    } else if (f < 0) {
      const r = 2.1;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(x(i) - r, cy - r); ctx.lineTo(x(i) + r, cy + r);
      ctx.moveTo(x(i) + r, cy - r); ctx.lineTo(x(i) - r, cy + r);
      ctx.stroke();
    } else {
      const k = f - start + 1;
      if (k < 1 || k > rows) return;
      ctx.beginPath(); ctx.arc(x(i), nut + (k - 0.5) * row, 3.5, 0, 2 * Math.PI); ctx.fill();
    }
  });
  ctx.restore();
}

// A page rectangle as whole device pixels, so a cover's edge isn't a faint
// line of half-covered ones.
function devicePixels(viewport, r, pad = 1) {
  const box = viewport.convertToViewportRectangle([r[0] - pad, r[1] - pad, r[2] + pad, r[3] + pad]);
  return [Math.floor(Math.min(box[0], box[2])), Math.floor(Math.min(box[1], box[3])), Math.ceil(Math.max(box[0], box[2])), Math.ceil(Math.max(box[1], box[3]))];
}

// How bright a pixel is, 0..255.
const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

// The page as drawn, read back once for all its chords. One read, rather than
// one per chord, lets the canvas be an ordinary one the graphics chip draws:
// a canvas set up for many reads is drawn without it, and a changed song took
// seconds to come up on an iPad.
const snapshot = (ctx) => ctx.getImageData(0, 0, ctx.canvas.width, ctx.canvas.height);

// The paper's colour around a box (the brightest common colour of its rim) and
// the ink's inside it (the pixel furthest from the paper), from a snapshot.
function colours({ data, width: w, height: h }, [x0, y0, x1, y1]) {
  const pad = 2;
  const X0 = Math.max(0, Math.floor(x0) - pad), Y0 = Math.max(0, Math.floor(y0) - pad);
  const X1 = Math.min(w, Math.ceil(x1) + pad), Y1 = Math.min(h, Math.ceil(y1) + pad);
  if (X1 <= X0 || Y1 <= Y0) return null;
  const rim = [];
  const inside = [];
  for (let y = Y0; y < Y1; y++) {
    for (let x = X0; x < X1; x++) {
      const i = (y * w + x) * 4;
      (x < X0 + pad || y < Y0 + pad || x >= X1 - pad || y >= Y1 - pad ? rim : inside).push(i);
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
  // A font read from its glyphs says so itself (pdfGlyphText.js).
  bold ||= !!spot.bold;
  italic ||= !!spot.italic;
  const family = styles?.[spot.fontName]?.fontFamily || 'sans-serif';
  return { bold, italic, family };
}

/**
 * Draw the page's chords moved by `semitones` onto `ctx`, which pdf.js has just
 * rendered `page` into with `viewport`. Returns how many chords were redrawn.
 *
 * A page whose chords are only pictures of diagrams, with no chord printed in
 * type ("April Come She Will", Doctor Uke), has each picture read and drawn
 * again as the moved chord's diagram. `shapes` says which shape that is:
 * { shapeOf(name) → frets, strings } for the player's instrument.
 */
export async function paintTransposed(page, ctx, viewport, semitones, useFlats, shapes) {
  if (!semitones || !(((semitones % 12) + 12) % 12)) return 0;
  const { spots, styles } = await spotsOnPage(page);
  if (!spots.length) return replaceDiagrams(page, ctx, viewport, semitones, useFlats, shapes);
  // The printed diagrams show the old key's shapes, so they're hidden; Cue's
  // chord panel shows the new ones. A name printed over a diagram goes with it.
  const { hide } = await gridsOnPage(page);
  // The colours are read from the page as printed, before anything is covered.
  const snap = snapshot(ctx);
  // Covered first, so a name redrawn beside a diagram is never clipped by it.
  for (const r of hide) {
    const device = devicePixels(viewport, r);
    const c = colours(snap, device);
    if (!c) continue;
    ctx.save();
    ctx.fillStyle = c.paper;
    ctx.fillRect(device[0], device[1], device[2] - device[0], device[3] - device[1]);
    ctx.restore();
  }
  let drawn = 0;
  for (const spot of spots) {
    // A name that is part of a hidden diagram goes with it; one that only
    // touches a diagram's edge (an open-string circle under it) still moves.
    const cx = (spot.x + spot.x1) / 2, cy = (spot.bottom + spot.top) / 2;
    if (hide.some(r => cx > r[0] && cx < r[2] && cy > r[1] && cy < r[3])) continue;
    const name = transposePrinted(spot.text, semitones, useFlats);
    if (name === spot.text) continue;
    const label = name + (spot.tail || '');
    const box = viewport.convertToViewportRectangle([spot.x, spot.bottom, spot.x1, spot.top]);
    const device = [Math.min(box[0], box[2]), Math.min(box[1], box[3]), Math.max(box[0], box[2]), Math.max(box[1], box[3])];
    const c = colours(snap, device);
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

// A page whose chords are only diagrams: each one Cue read is covered and drawn
// again for the moved chord.
async function replaceDiagrams(page, ctx, viewport, semitones, useFlats, shapes) {
  const { shapes: printed } = await gridsOnPage(page);
  if (!printed.length) return 0;
  const snap = snapshot(ctx);
  let drawn = 0;
  for (const shape of printed) {
    const device = devicePixels(viewport, shape.rect);
    const c = colours(snap, device);
    if (!c) continue;
    const name = transposePrinted(shape.name, semitones, useFlats);
    ctx.save();
    ctx.fillStyle = c.paper;
    ctx.fillRect(device[0], device[1], device[2] - device[0], device[3] - device[1]);
    ctx.restore();
    drawDiagram(ctx, viewport, shape.rect, name, fretsFor(name, shape.frets.length, shapes), shape.frets.length, c.ink);
    drawn++;
  }
  return drawn;
}

/**
 * The chords Cue can move on a document's pages, each name once, in the order
 * they're first printed, in plain b and # (for the editor's note, and for the
 * chord panel of a song with no chords typed in).
 */
export async function printedChords(doc) {
  const names = [];
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    const { spots } = await spotsOnPage(page);
    // A page with no chord in type: the chords of its diagrams.
    const found = spots.length ? spots.map(s => s.text) : (await gridsOnPage(page)).shapes.map(s => s.name);
    for (const printed of found) {
      const name = printed.replace(/♭/g, 'b').replace(/♯/g, '#');
      if (!names.includes(name)) names.push(name);
    }
  }
  return names;
}

/** A song text the chord panel can read, listing these chords: "[G] [C] [D7]". */
export const chordListText = (names) => (names || []).map(n => `[${n}]`).join(' ');
