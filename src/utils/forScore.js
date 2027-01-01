// Reads what forScore shares, so its setlists and marked-up scores come into Cue:
//
//   .4ss   a setlist: each song's title and PDF, in order. A bookmark in a book
//          comes as just its own pages, already cut out.
//   .4sc   one score: its PDF, with its details and markings.
//
// The format isn't published. This is worked out from one of each (January
// 2027, an iPad Pro). Both are gzip around a binary property list (bplist.js);
// the setlist is archived as well. What belongs to a page is under the name of
// its file, then the page: "Yesterday.pdf|1.png".
//
//   |title |composer      the score's details (genre and the like aren't used)
//   |N.png                the markings on page N: a see-through picture, gzipped
//                         again when that is smaller. White-out is white in it.
//   |N|textAnnotations    notes typed on page N, which aren't in the picture
//
// Markings are a picture, not strokes, so they can't become Cue's ink. They are
// printed on the page instead (printMarks): right to look at, and there for
// good. The picture is the shape of the screen, not the page. forScore fits it
// over the page whole, from the top and centered, which its own PDF "with
// annotations" shows on a Letter page, and two A4 pages agree with.
import { gunzipSync, unzlibSync, zlibSync } from 'fflate';
import { readBplist, unarchive } from './bplist.js';
import { inkPoint, shownBox } from './pdfSlots.js';

export const isForScoreSet = (name = '') => /\.4ss$/i.test(name);
export const isForScoreScore = (name = '') => /\.4sc$/i.test(name);
// Its backup of everything. Never seen one, so Cue doesn't guess at it.
export const isOtherForScore = (name = '') => /\.4sb$/i.test(name);

const gunzip = (b) => (b[0] === 0x1f && b[1] === 0x8b ? gunzipSync(b) : b);
const open = (data) => unarchive(readBplist(gunzip(data instanceof Uint8Array ? data : new Uint8Array(data))));
const tidy = (v) => String(v ?? '').replace(/\s+/g, ' ').trim();
const withoutPdf = (name = '') => name.replace(/\.pdf$/i, '');

// One score out of the file: everything under its name, by page.
function scoreOf(file) {
  if (!(file?.pdfData instanceof Uint8Array)) return null;
  const score = { title: '', artist: '', bytes: file.pdfData, name: '', pictures: new Map(), notes: new Map() };
  for (const [key, v] of Object.entries(file)) {
    let m;
    if ((m = key.match(/^(.*)\|(\d+)\.png$/s)) && v instanceof Uint8Array) score.pictures.set(Number(m[2]), v);
    else if ((m = key.match(/^(.*)\|(\d+)\|textAnnotations$/s)) && Array.isArray(v)) score.notes.set(Number(m[2]), v.filter(t => tidy(t?.text) && t.layerVisible !== 0 && t.layerVisible !== false));
    else if ((m = key.match(/^(.*)\|title$/s))) { score.title = tidy(v); }
    else if ((m = key.match(/^(.*)\|composer$/s))) { score.artist = tidy(v); }
    if (m) score.name = m[1];
  }
  return score;
}
const isMarked = (score) => score.pictures.size > 0 || [...score.notes.values()].some(n => n.length);

/**
 * A setlist's bytes → { sets: [one] }, as readMsf gives a MobileSheets one. A
 * song with markings has `marked`, its score, for printMarks. Throws when it
 * isn't one.
 */
export function readForScoreSet(data) {
  const { setlist, files } = open(data) || {};
  if (!Array.isArray(setlist) || !Array.isArray(files)) throw new Error('not a forScore setlist');
  const scores = files.map(scoreOf);
  const songs = setlist.map((item, i) => {
    const title = tidy(item?.Title), path = String(item?.FilePath || '');
    // The PDFs are in the setlist's order. Where the names say otherwise, they win.
    const mine = (s) => s && (item?.Bookmark ? withoutPdf(s.name) === item.Title : s.name === path);
    const score = mine(scores[i]) ? scores[i] : scores.find(mine) || (scores.length === setlist.length ? scores[i] : null);
    return {
      title: title || score?.title || withoutPdf(path) || 'Untitled', artist: score?.artist || '', key: '',
      pages: null, pageText: '', fileName: path || score?.name || `${title}.pdf`, kind: 'pdf',
      id: item?.Identifier || `${path}|${title}`, bytes: score?.bytes || null, marked: score && isMarked(score) ? score : null,
    };
  });
  return { sets: [{ name: '', declared: songs.length, songs }] };
}

/** One score's bytes → { title, artist, bytes, marked }. Throws when it isn't one. */
export function readForScoreScore(data) {
  const score = scoreOf(open(data));
  if (!score) throw new Error('not a forScore score');
  return { title: score.title || withoutPdf(score.name), artist: score.artist, bytes: score.bytes, marked: isMarked(score) ? score : null };
}

/**
 * The files picked, with each score (.4sc) replaced by its PDF, markings and
 * all, to go the way any PDF would. → { files, notes: what to tell the user }
 */
export async function openScores(picked, onPage) {
  const files = [], notes = [];
  for (const file of picked) {
    if (!isForScoreScore(file.name)) { files.push(file); continue; }
    try {
      const { title, artist, bytes, marked } = readForScoreScore(await file.arrayBuffer());
      const printed = marked ? await printMarks(marked, (done, total) => onPage?.(file.name, done, total)) : { bytes, lost: false };
      const pdf = new File([printed.bytes], `${(title || file.name.replace(/\.4sc$/i, '')).replace(/[\\/:*?"<>|]+/g, ' ').replace(/ +/g, ' ').trim() || 'Score'}.pdf`, { type: 'application/pdf' });
      if (artist) pdf.saidArtist = artist;      // used when the page doesn't say
      files.push(pdf);
      if (printed.lost) notes.push(`The markings on “${title}” couldn’t be brought in.`);
    } catch (e) {
      console.error('[forscore]', e);
      notes.push(`Cue couldn’t read “${file.name}” as a forScore score.`);
    }
  }
  return { files, notes };
}

// ---- The markings --------------------------------------------------------------

// A PNG of 8-bit red, green, blue and see-through, unpacked; null for any other
// sort, which pdf-lib then takes as it is. Done here so a page that is nearly
// all empty isn't put in the PDF whole: 2732 by 3572 is 39 MB each time a page
// is drawn, and a marked-up book has dozens.
function readPng(b) {
  const view = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const width = view.getUint32(16), height = view.getUint32(20);
  if (b[24] !== 8 || b[25] !== 6 || b[28] !== 0) return null;
  const parts = [];
  for (let at = 8; at + 12 <= b.length;) {
    const size = view.getUint32(at), type = String.fromCharCode(...b.subarray(at + 4, at + 8));
    if (type === 'IDAT') parts.push(b.subarray(at + 8, at + 8 + size));
    if (type === 'IEND') break;
    at += 12 + size;
  }
  const packed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let put = 0;
  for (const p of parts) { packed.set(p, put); put += p.length; }
  const row = width * 4, raw = unzlibSync(packed, { out: new Uint8Array((row + 1) * height) });
  // Each row says how it was made from the pixel before and the row above.
  const px = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const from = y * (row + 1), to = y * row, how = raw[from];
    for (let i = 0; i < row; i++) {
      const left = i >= 4 ? px[to + i - 4] : 0, up = y ? px[to + i - row] : 0;
      let add = 0;
      if (how === 1) add = left;
      else if (how === 2) add = up;
      else if (how === 3) add = (left + up) >> 1;
      else if (how === 4) {
        const corner = i >= 4 && y ? px[to + i - row - 4] : 0;
        const dl = Math.abs(up - corner), du = Math.abs(left - corner), dc = Math.abs(left + up - 2 * corner);
        add = dl <= du && dl <= dc ? left : du <= dc ? up : corner;
      }
      px[to + i] = raw[from + 1 + i] + add;
    }
  }
  return { width, height, px };
}

const GAP = 40;     // rows of nothing that part one strip of markings from the next

/** The strips of a picture that have anything in them: { x, y, width, height, rgb, alpha }. */
export function strips({ width, height, px }) {
  const found = [];
  let s = null;
  for (let y = 0; y < height; y++) {
    let first = -1, last = -1;
    for (let x = 0, a = y * width * 4 + 3; x < width; x++, a += 4) if (px[a]) { if (first < 0) first = x; last = x; }
    if (first < 0) continue;
    if (!s || y - s.bottom > GAP) found.push(s = { left: first, right: last, top: y, bottom: y });
    else { s.left = Math.min(s.left, first); s.right = Math.max(s.right, last); s.bottom = y; }
  }
  return found.map(({ left, right, top, bottom }) => {
    const w = right - left + 1, h = bottom - top + 1;
    const rgb = new Uint8Array(w * h * 3), alpha = new Uint8Array(w * h);
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const at = ((top + y) * width + left + x) * 4;
      alpha[i] = px[at + 3];
      if (alpha[i]) { rgb[i * 3] = px[at]; rgb[i * 3 + 1] = px[at + 1]; rgb[i * 3 + 2] = px[at + 2]; }
    }
    return { x: left, y: top, width: w, height: h, rgb, alpha };
  });
}

// forScore's names for its colors. Red is the one seen, in its own PDF.
const COLORS = { black: [0, 0, 0], white: [255, 255, 255], red: [204, 51, 51], blue: [51, 102, 204], green: [51, 153, 51], yellow: [230, 190, 0], orange: [230, 126, 34], purple: [128, 64, 176], gray: [128, 128, 128], grey: [128, 128, 128] };
const SCREEN = { width: 2732, height: 3572 };   // the one seen, for a page with only typed notes
// A typed note's sizes are in points of the screen, this many across the picture,
// and its words start inside its box (measured on the same PDF).
const NOTE = { across: 788, left: 5, top: 8, rise: 0.95, line: 1.2 };
// Helvetica as every PDF reader has it knows only Western letters.
const plain = (text) => text.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[\u2013\u2014]/g, '-').replace(/[^\n\x20-\x7e\xa1-\xff]/g, '?');

/** Where a picture of `size` lies on a page shown `w` by `h`, in the page's points, from its top left. */
export function laidOn({ width, height }, w, h) {
  const scale = Math.max(w / width, h / height);        // the page fits inside it, touching two sides
  return { scale, left: (w - width * scale) / 2 };
}

/**
 * A score's PDF with its markings printed on. → { bytes, lost }, `lost` when
 * they couldn't all be, and then the PDF is still there to import. `onPage` is
 * told how far it has got.
 */
export async function printMarks({ bytes, pictures, notes }, onPage) {
  const pages = [...new Set([...pictures.keys(), ...[...notes].filter(([, n]) => n.length).map(([p]) => p)])].sort((a, z) => a - z);
  let lost = false;
  try {
    const lib = await import('pdf-lib');
    const doc = await lib.PDFDocument.load(bytes, { ignoreEncryption: true, updateMetadata: false });
    if (doc.isEncrypted) return { bytes, lost: true };      // anything added to one of these spoils it
    const fonts = {};
    for (const [i, n] of pages.entries()) {
      onPage?.(i, pages.length);
      await new Promise(go => setTimeout(go));              // let the screen show it
      if (n < 1 || n > doc.getPageCount()) { lost = true; continue; }
      const page = doc.getPage(n - 1);
      const box = shownBox(page), angle = page.getRotation().angle;
      const [w, h] = angle % 180 ? [box.height, box.width] : [box.width, box.height];
      // From a place on the page as shown to the page's own units, whichever way up.
      const at = (x, y) => inkPoint({ x: x / w, y: y / h }, box, angle);
      const turned = (x, y) => {                            // what is drawn at x, y stands upright
        const [x0, y0] = at(x, y), [x1, y1] = at(x + 1, y), [x2, y2] = at(x, y - 1);
        return [x1 - x0, y1 - y0, x2 - x0, y2 - y0, x0, y0];
      };
      let size = SCREEN;
      try {
        if (pictures.has(n)) {
          const png = gunzip(pictures.get(n)), view = new DataView(png.buffer, png.byteOffset, png.byteLength);
          size = { width: view.getUint32(16), height: view.getUint32(20) };
          const { scale, left } = laidOn(size, w, h);
          const read = readPng(png);
          const put = (ref, x, y, pw, ph) => {
            const [a, b, c, d, e, f] = turned(left + x * scale, (y + ph) * scale);
            page.pushOperators(
              lib.pushGraphicsState(),
              lib.concatTransformationMatrix(a * pw * scale, b * pw * scale, c * ph * scale, d * ph * scale, e, f),
              lib.drawObject(page.node.newXObject('Marks', ref)),
              lib.popGraphicsState(),
            );
          };
          if (!read) put((await doc.embedPng(png)).ref, 0, 0, size.width, size.height);
          else for (const s of strips(read)) {
            const picture = (data, more) => doc.context.register(doc.context.stream(zlibSync(data), {
              Type: 'XObject', Subtype: 'Image', Width: s.width, Height: s.height, BitsPerComponent: 8, Filter: 'FlateDecode', ...more,
            }));
            put(picture(s.rgb, { ColorSpace: 'DeviceRGB', SMask: picture(s.alpha, { ColorSpace: 'DeviceGray' }) }), s.x, s.y, s.width, s.height);
          }
        }
        for (const note of notes.get(n) || []) {
          const { scale, left } = laidOn(size, w, h);
          const unit = size.width * scale / NOTE.across, points = (Number(note.fontSize) || 12) * unit;
          const face = /bold/i.test(note.fontFace) ? 'HelveticaBold' : 'Helvetica';
          const font = fonts[face] ||= await doc.embedFont(lib.StandardFonts[face]);
          const color = COLORS[tidy(note.fontColor).toLowerCase()] || COLORS.black;
          const x = left + note['origin.x'] * size.width * scale + NOTE.left * unit;
          const top = note['origin.y'] * size.height * scale + NOTE.top * unit + NOTE.rise * points;
          const room = ((Number(note['size.x']) || 160) - 2 * NOTE.left) * unit;
          const lines = [];
          for (const para of plain(note.text).split('\n')) {
            let line = '';
            for (const word of para.split(' ')) {
              const longer = line ? `${line} ${word}` : word;
              if (line && font.widthOfTextAtSize(longer, points) > room) { lines.push(line); line = word; } else line = longer;
            }
            lines.push(line);
          }
          const key = page.node.newFontDictionary('Note', font.ref);
          for (const [k, line] of lines.entries()) page.pushOperators(
            lib.pushGraphicsState(), lib.beginText(),
            lib.setFillingRgbColor(...color.map(c => c / 255)), lib.setFontAndSize(key, points),
            lib.setTextMatrix(...turned(x, top + k * points * NOTE.line)),
            lib.showText(font.encodeText(line)), lib.endText(), lib.popGraphicsState(),
          );
        }
      } catch (e) { console.warn('[forscore] markings on page', n, e); lost = true; }
    }
    return { bytes: await doc.save(), lost };
  } catch (e) {
    console.warn('[forscore] markings', e);
    return { bytes, lost: true };
  }
}
