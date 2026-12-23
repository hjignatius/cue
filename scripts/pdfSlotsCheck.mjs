// Songs kept as PDF pages in Cue's PDF exports (src/utils/pdfSlots.js): react-pdf
// leaves a page of the slot's size, exactly, and fillSlots swaps each slot for
// the song's own pages, in order, keeping Cue's pages as they were. A PDF that
// won't open isn't used.
//
// Run: node scripts/pdfSlotsCheck.mjs
import { createElement as h } from 'react';
import { pdf, Document, Page, Text } from '@react-pdf/renderer';
import { PDFDocument } from 'pdf-lib';
import { slotSize, slotOf, openForSlot, fillSlots, inkPoint, SLOT_WIDTH } from '../src/utils/pdfSlots.js';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};
const sizes = (doc) => doc.getPages().map(p => p.getSize()).map(({ width, height }) => [Math.round(width), Math.round(height)]);

// A song's PDF: its pages at the size it was printed, each a different height
// here so the order can be checked.
async function songPdf(...heights) {
  const doc = await PDFDocument.create();
  for (const height of heights) doc.addPage([612, height]);
  return new Blob([await doc.save()], { type: 'application/pdf' });
}

// ---- 1. a slot is a size nothing else in an export is ------------------------------
const rendered = await pdf(h(Document, null,
  h(Page, { size: 'A4' }, h(Text, null, 'A song of Cue’s own')),
  h(Page, { size: slotSize(0) }),
  h(Page, { size: 'A4' }, h(Text, null, 'Another')),
  h(Page, { size: slotSize(1) }),
  h(Page, { size: 'A4' }, h(Text, null, 'Chord Reference')),
)).toBuffer();
const chunks = [];
for await (const c of rendered) chunks.push(c);
const bytes = Buffer.concat(chunks);
const before = await PDFDocument.load(bytes);
check('react-pdf draws a slot at exactly its size', sizes(before).filter(([w]) => w === SLOT_WIDTH), [[11, 11], [11, 12]]);
check('each page says which slot it is, or none', before.getPages().map(slotOf), [-1, 0, -1, 1, -1]);
check('slot 40 is still slot 40', slotOf({ getSize: () => slotSize(40) }), 40);

// ---- 2. filling the slots ------------------------------------------------------------
const docs = [await openForSlot(await songPdf(790, 791)), await openForSlot(await songPdf(792))];
const after = await PDFDocument.load(await fillSlots(bytes, docs));
check('each slot becomes its song’s pages, in order, between Cue’s own', sizes(after),
  [[595, 842], [612, 790], [612, 791], [595, 842], [612, 792], [595, 842]]);
check('no slot is left', after.getPages().some(p => slotOf(p) >= 0), false);

// ---- 3. a PDF that won't open --------------------------------------------------------
// ---- the way up each page exports --------------------------------------------
const angles = (doc) => doc.getPages().map(p => p.getRotation().angle);
check('no turns: as stored', angles(await openForSlot(await songPdf(790, 791, 792))), [0, 0, 0]);
check('a turn for every page', angles(await openForSlot(await songPdf(790, 791, 792), 90)), [90, 90, 90]);
check('one page turned', angles(await openForSlot(await songPdf(790, 791, 792), 0, { 2: 90 })), [0, 90, 0]);
check('a page turn adds to the song turn', angles(await openForSlot(await songPdf(790, 791, 792), 90, { 3: 270 })), [90, 90, 0]);

// ---- ink ----------------------------------------------------------------------
// Where a mark near the shown page's top left lands on the stored page, for each
// way up. pdf.js is the judge: it is what the ink was drawn over.
const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
const cropped = await PDFDocument.create();
for (const angle of [0, 90, 180, 270]) {
  const p = cropped.addPage([612, 792]);
  p.setCropBox(20, 30, 500, 700);
  p.setRotation({ type: 'degrees', angle });
}
const croppedBytes = await cropped.save();
const shown = await pdfjs.getDocument({ data: croppedBytes.slice(), verbosity: 0 }).promise;
for (let n = 1; n <= 4; n++) {
  const vp = (await shown.getPage(n)).getViewport({ scale: 1 });
  const got = inkPoint({ x: 0.1, y: 0.25 }, { x: 20, y: 30, width: 500, height: 700 }, (n - 1) * 90);
  check(`ink lands where it was drawn, page turned ${(n - 1) * 90}`, got.map(Math.round), vp.convertToPdfPoint(0.1 * vp.width, 0.25 * vp.height).map(Math.round));
}
const mark = (color, page) => ({ color, width: color === 'hl' ? 22 : 3, page, capW: 306, points: [{ x: 0.1, y: 0.1 }, { x: 0.5, y: 0.1 }] });
const drawnOn = async (strokes) => {
  const book = await openForSlot(await songPdf(790, 791), 0, undefined, strokes);
  const out = await fillSlots(bytes, [book, await openForSlot(await songPdf(792))]);
  const d = await pdfjs.getDocument({ data: out, verbosity: 0 }).promise;
  const marks = [];
  for (let n = 1; n <= d.numPages; n++) {
    const ops = await (await d.getPage(n)).getOperatorList();
    ops.fnArray.forEach((f, i) => { if (f === pdfjs.OPS.setLineWidth && ops.argsArray[i][0] >= 6) marks.push([n, ops.argsArray[i][0]]); });
  }
  return marks;
};
check('ink is drawn on its own pages, as thick as it looked', await drawnOn([mark('red', 1), mark('hl', 2)]), [[2, 6], [3, 44]]);
check('no ink asked for, none drawn', await drawnOn(null), []);
check('a chart’s ink, and a page the PDF hasn’t got, are left out', await drawnOn([{ color: 'red', width: 3, points: [{ nx: 0, y: 5 }, { nx: 1, y: 5 }] }, mark('red', 9)]), []);

console.warn = () => {};   // openForSlot says why; not wanted in the test output
check('no PDF on this device', await openForSlot(null), null);
check('a file that isn’t a PDF', await openForSlot(new Blob(['not a pdf'])), null);
check('a PDF with no pages', await openForSlot(new Blob([await (await PDFDocument.create()).save({ addDefaultPage: false })])), null);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
