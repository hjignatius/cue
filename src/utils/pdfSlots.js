// Songs kept as PDF pages go into Cue's PDF exports as their original pages —
// bars, dots, diagrams and all — not as a title on an empty page. react-pdf can't
// draw another PDF, so the export leaves a slot for each such song (a page of an
// odd, tiny size that names the song by its height) and fillSlots swaps every
// slot for the song's own pages afterwards. Nothing else in a Cue export is
// that size, and the export has no page numbers or contents to put right.
//
// pdf-lib is loaded only when an export has a page song in it.

import { pageTurn } from './pageTurns.js';

export const SLOT_WIDTH = 11;

// The size of slot `i`'s page, for react-pdf.
export const slotSize = (i) => ({ width: SLOT_WIDTH, height: SLOT_WIDTH + i });

// Which slot a page is, or -1 for a page of Cue's own.
export function slotOf(page) {
  const { width, height } = page.getSize();
  return Math.round(width) === SLOT_WIDTH ? Math.round(height) - SLOT_WIDTH : -1;
}

// ---- Ink ("Include my ink") -------------------------------------------------
// PdfAnnotationCanvas keeps a stroke as fractions of the page as SHOWN — turned
// and cropped, from the top left. A PDF page draws from its bottom left, before
// it is turned, so each point is turned back.
const INKS = {
  red:  { rgb: [0xef, 0x44, 0x44], width: 3 },
  blue: { rgb: [0x3b, 0x82, 0xf6], width: 3 },
  hl:   { rgb: [253, 224, 71], width: 22, opacity: 0.4 },
};

/** A shown point (0–1, from the top left) in the page's own units. */
export function inkPoint({ x: u, y: v }, box, angle = 0) {
  const [x, y] = { 0: [u, 1 - v], 90: [v, u], 180: [1 - u, v], 270: [1 - v, 1 - u] }[((angle % 360) + 360) % 360] ?? [u, 1 - v];
  return [box.x + x * box.width, box.y + y * box.height];
}

// The part of a page a viewer shows: its crop box, inside its paper.
export function shownBox(page) {
  const m = page.getMediaBox(), c = page.getCropBox();
  const x = Math.max(m.x, c.x), y = Math.max(m.y, c.y);
  const width = Math.min(m.x + m.width, c.x + c.width) - x, height = Math.min(m.y + m.height, c.y + c.height) - y;
  return width > 0 && height > 0 ? { x, y, width, height } : m;
}

function drawInk(doc, strokes, lib) {
  const pages = doc.getPages();
  const sheer = new Map(); // page → its see-through state, for the highlighter
  for (const s of strokes || []) {
    const page = pages[s.page - 1];     // a chart's ink names no page
    if (!page || !(s.points?.length > 1)) continue;
    const ink = INKS[s.color] ?? INKS.red;
    const box = shownBox(page), angle = page.getRotation().angle;
    const shownWidth = angle % 180 ? box.height : box.width;
    if (ink.opacity && !sheer.has(page)) {
      sheer.set(page, page.node.newExtGState('CueInk', doc.context.obj({ CA: ink.opacity })));
    }
    const [first, ...rest] = s.points.map(p => inkPoint(p, box, angle));
    page.pushOperators(
      lib.pushGraphicsState(),
      ...(ink.opacity ? [lib.setGraphicsState(sheer.get(page))] : []),
      lib.setStrokingRgbColor(...ink.rgb.map(c => c / 255)),
      lib.setLineWidth(Math.max(0.5, (s.width || ink.width) * (s.capW ? shownWidth / s.capW : 1))),
      lib.setLineCap(lib.LineCapStyle.Round),
      lib.setLineJoin(lib.LineJoinStyle.Round),
      lib.moveTo(...first),
      ...rest.map(p => lib.lineTo(...p)),
      lib.stroke(),
      lib.popGraphicsState(),
    );
  }
}

// Open a song's stored PDF to go into an export, or null when it won't open —
// that song then prints from its words, as before.
// `turn` is the song's pdfRotate and `pageTurns` its turns for single pages
// (pageTurns.js), added to each page's own rotation so the export prints the
// sheet the way up it presents. `strokes` is the song's ink, when the export was
// asked to include it.
export async function openForSlot(blob, turn = 0, pageTurns, strokes = null) {
  if (!blob) return null;
  try {
    const lib = await import('pdf-lib');
    const { PDFDocument, degrees } = lib;
    const doc = await PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true, updateMetadata: false });
    doc.getPages().forEach((page, i) => {
      const extra = (turn || 0) + pageTurn(pageTurns, i + 1);
      if (extra) page.setRotation(degrees((page.getRotation().angle + extra) % 360));
    });
    if (strokes?.length) drawInk(doc, strokes, lib);
    return doc.getPageCount() ? doc : null;
  } catch (err) {
    console.warn('[pdfSlots] a song’s PDF would not open for the export', err);
    return null;
  }
}

// `rendered` is react-pdf's export; `docs[i]` the opened PDF for slot i. Returns
// the finished PDF's bytes, Cue's pages and the songs' pages in their order.
export async function fillSlots(rendered, docs) {
  const { PDFDocument } = await import('pdf-lib');
  const src = await PDFDocument.load(rendered);
  const out = await PDFDocument.create();
  for (let i = 0; i < src.getPageCount(); i++) {
    const doc = docs[slotOf(src.getPage(i))];
    const pages = doc ? await out.copyPages(doc, doc.getPageIndices()) : await out.copyPages(src, [i]);
    for (const page of pages) out.addPage(page);
  }
  return out.save();
}
