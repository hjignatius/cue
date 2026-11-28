// The chord diagrams printed on a PDF page, so they can be hidden when the page
// is shown in another key: a printed C shape under a page that now reads D would
// teach the wrong fingers. Cue's own chord panel shows the right shapes instead.
//
// Songbooks print their diagrams as small pictures, one per chord, often with
// the name inside the picture. Cue doesn't need to know which chord a picture
// shows, only that it is a chord grid: four (or six) evenly spaced strings
// crossed by fret lines. A logo, a photo or a page-sized scan is none of that.

// A pixel this dark is ink.
const DARK = 160;
// A picture larger than this is read at a lower resolution.
const MAX_PIXELS = 1_200_000;

const lum = (d, i) => 0.299 * d[i] + 0.587 * d[i + 1] + 0.114 * d[i + 2];

/**
 * Is this picture a chord grid? `img` is { width, height, data } with RGBA data.
 * Returns the part of the picture that is drawn on (its name, grid and dots) as
 * [x0, y0, x1, y1] in pixels, y down, or null.
 */
export function findGrid({ width: W, height: H, data }) {
  if (!W || !H || !data) return null;
  const dark = new Uint8Array(W * H);
  let bx0 = W, by0 = H, bx1 = -1, by1 = -1;
  for (let y = 0, p = 0; y < H; y++) {
    for (let x = 0; x < W; x++, p++) {
      const i = p * 4;
      // As it looks on white paper: a faint pixel is a light one.
      const l = 255 - (data[i + 3] / 255) * (255 - lum(data, i));
      if (l < 215) {
        if (x < bx0) bx0 = x; if (x > bx1) bx1 = x;
        if (y < by0) by0 = y; if (y > by1) by1 = y;
      }
      if (l < DARK) dark[p] = 1;
    }
  }
  if (bx1 < 0) return null;
  const bw = bx1 - bx0 + 1, bh = by1 - by0 + 1;
  if (bw < 12 || bh < 16) return null;

  // Strings: columns with a long run of ink. A dot on a string may have a white
  // finger number in it, so a short break doesn't end the run.
  const minRun = 0.45 * bh;
  const bridge = Math.max(2, Math.round(0.09 * bh));
  const cols = [];
  for (let x = bx0; x <= bx1; x++) {
    let start = -1, lastInk = -1, best = 0, bestStart = 0;
    for (let y = by0; y <= by1; y++) {
      if (!dark[y * W + x]) continue;
      if (start < 0 || y - lastInk > bridge + 1) start = y;
      lastInk = y;
      if (y - start + 1 > best) { best = y - start + 1; bestStart = start; }
    }
    if (best >= minRun) cols.push({ x, top: bestStart, bottom: bestStart + best - 1 });
  }
  // The strings run down to the grid's last fret, near the bottom of the
  // picture (only fret numbers go under it); a dot or a letter that happens to
  // touch a line stops well short of it.
  const strings = [];
  for (const c of cols.filter(c => c.bottom >= by0 + 0.8 * bh)) {
    const last = strings.at(-1);
    if (last && c.x - last.x1 <= 1) { last.x1 = c.x; last.cols.push(c); }
    else strings.push({ x0: c.x, x1: c.x, cols: [c] });
  }
  if (strings.length !== 4 && strings.length !== 6) return null;
  const xs = strings.map(s => (s.x0 + s.x1) / 2);
  const gaps = xs.slice(1).map((x, k) => x - xs[k]);
  const gap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
  if (gap < 3 || Math.max(...gaps) > 1.35 * Math.min(...gaps)) return null;
  // A string is a thin line, not a bar or a letter's stem beside a wide shape.
  if (strings.some(s => s.x1 - s.x0 + 1 > 0.45 * gap)) return null;

  // Fret lines: rows inked right across the strings.
  const sx0 = Math.round(xs[0]), sx1 = Math.round(xs.at(-1));
  const tops = strings.map(s => Math.min(...s.cols.map(c => c.top))).sort((a, b) => a - b);
  const bottoms = strings.map(s => Math.max(...s.cols.map(c => c.bottom))).sort((a, b) => a - b);
  const top = tops[tops.length >> 1], bottom = bottoms[bottoms.length >> 1];
  const bands = [];
  for (let y = Math.max(by0, top - 2); y <= Math.min(by1, bottom + 2); y++) {
    let n = 0;
    for (let x = sx0; x <= sx1; x++) n += dark[y * W + x];
    if (n >= 0.85 * (sx1 - sx0 + 1)) {
      const last = bands.at(-1);
      if (last && y - last.y1 <= 1) last.y1 = y; else bands.push({ y0: y, y1: y });
    }
  }
  if (bands.length < 3) return null;
  // Evenly spaced, as frets are: the thin bands' gaps agree with each other.
  const centers = bands.map(b => (b.y0 + b.y1) / 2);
  const fretGaps = centers.slice(1).map((c, k) => c - centers[k]).sort((a, b) => a - b);
  const fret = fretGaps[fretGaps.length >> 1];
  if (fret < 0.4 * gap || fret > 2.5 * gap) return null;
  const frets = Math.round((centers.at(-1) - centers[0]) / fret);
  if (frets < 3 || frets > 7) return null;

  return [bx0, by0, bx1 + 1, by1 + 1];
}

// A part of a picture, as a picture of its own.
function crop({ width: W, data }, x0, y0, x1, y1) {
  const w = x1 - x0, h = y1 - y0;
  const out = new Uint8ClampedArray(w * h * 4);
  for (let y = 0; y < h; y++) out.set(data.subarray(((y0 + y) * W + x0) * 4, ((y0 + y) * W + x1) * 4), y * w * 4);
  return { width: w, height: h, data: out };
}

// The stretches along one side of a picture that have ink in them, split where
// at least `gap` blank lines run across: [[from, to), ...].
function inkedSpans(img, across, gap) {
  const { width: W, height: H, data } = img;
  const n = across ? W : H, m = across ? H : W;
  const spans = [];
  let start = -1, blank = 0;
  for (let a = 0; a < n; a++) {
    let ink = false;
    for (let b = 0; b < m && !ink; b++) {
      const p = across ? b * W + a : a * W + b;
      const i = p * 4;
      ink = 255 - (data[i + 3] / 255) * (255 - lum(data, i)) < 215;
    }
    if (ink) { if (start < 0) start = a; blank = 0; }
    else if (start >= 0 && ++blank >= gap) { spans.push([start, a - blank + 1]); start = -1; blank = 0; }
  }
  if (start >= 0) spans.push([start, n - blank]);
  return spans;
}

/**
 * Every chord grid in a picture, as pixel boxes [x0, y0, x1, y1]. Some books
 * print a whole row of diagrams as one picture ("C Am Dm G7" in Farmers Market
 * book 3), so a picture that isn't one grid is cut where blank space runs from
 * top to bottom, and each piece looked at; a piece that still isn't one is cut
 * again where blank space runs across it, for diagrams set in rows. A name over
 * its grid is only a little way above it, so it stays with it.
 */
export function findGrids(img) {
  const whole = findGrid(img);
  if (whole) return [whole];
  const { width: W, height: H } = img;
  if (!W || !H || !img.data) return [];
  const out = [];
  const columns = inkedSpans(img, true, Math.max(2, Math.round(0.03 * H)));
  if (columns.length < 2 || columns.length > 40) return out;
  for (const [x0, x1] of columns) {
    if (x1 - x0 < 8) continue;
    const piece = crop(img, x0, 0, x1, H);
    const one = findGrid(piece);
    if (one) { out.push([one[0] + x0, one[1], one[2] + x0, one[3]]); continue; }
    const rows = inkedSpans(piece, false, Math.max(2, Math.round(0.25 * (x1 - x0))));
    if (rows.length < 2 || rows.length > 20) continue;
    for (const [y0, y1] of rows) {
      const g = findGrid(crop(piece, 0, y0, piece.width, y1));
      if (g) out.push([g[0] + x0, g[1] + y0, g[2] + x0, g[3] + y0]);
    }
  }
  return out;
}

// Multiply two pdf transforms.
const mul = (a, b) => [
  a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1],
  a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3],
  a[0] * b[4] + a[2] * b[5] + a[4], a[1] * b[4] + a[3] * b[5] + a[5],
];

// Where each picture is painted on a page: [{ ref, inline, m }], m being the
// transform that maps the picture's unit square onto the page.
export function picturesIn(opList, OPS) {
  const out = [];
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  opList.fnArray.forEach((fn, i) => {
    const a = opList.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() || m;
    else if (fn === OPS.transform) m = mul(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = mul(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() || m;
    else if (fn === OPS.paintImageXObject) out.push({ ref: a[0], m });
    else if (fn === OPS.paintInlineImageXObject) out.push({ image: a[0], m });
  });
  return out;
}

/** A pixel box of a picture, as a page-space rectangle [x0, y0, x1, y1], y up. */
export function boxOnPage([px0, py0, px1, py1], width, height, m) {
  const corners = [[px0, py0], [px1, py0], [px0, py1], [px1, py1]].map(([px, py]) => {
    const u = px / width, v = 1 - py / height;
    return [m[0] * u + m[2] * v + m[4], m[1] * u + m[3] * v + m[5]];
  });
  const xs = corners.map(c => c[0]), ys = corners.map(c => c[1]);
  return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
}

// A picture's pixels as RGBA, at most MAX_PIXELS of them. pdf.js hands over
// either raw rows (kind 1: one bit grey, 2: RGB, 3: RGBA) or an ImageBitmap.
export function pixelsOf(img) {
  if (!img) return null;
  const { width, height } = img;
  if (!width || !height) return null;
  const f = Math.max(1, Math.sqrt((width * height) / MAX_PIXELS));
  const w = Math.max(1, Math.round(width / f)), h = Math.max(1, Math.round(height / f));
  if (img.bitmap) {
    if (typeof document === 'undefined' && typeof OffscreenCanvas === 'undefined') return null;
    const canvas = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(w, h) : Object.assign(document.createElement('canvas'), { width: w, height: h });
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(img.bitmap, 0, 0, w, h);
    return { width: w, height: h, data: ctx.getImageData(0, 0, w, h).data };
  }
  const src = img.data;
  if (!src) return null;
  const out = new Uint8ClampedArray(w * h * 4);
  const rowBytes = img.kind === 1 ? (width + 7) >> 3 : width * (img.kind === 2 ? 3 : 4);
  for (let y = 0; y < h; y++) {
    const sy = Math.min(height - 1, Math.floor(y * f));
    for (let x = 0; x < w; x++) {
      const sx = Math.min(width - 1, Math.floor(x * f));
      const o = (y * w + x) * 4;
      if (img.kind === 1) {
        const bit = (src[sy * rowBytes + (sx >> 3)] >> (7 - (sx & 7))) & 1;
        const v = bit ? 255 : 0;
        out[o] = out[o + 1] = out[o + 2] = v; out[o + 3] = 255;
      } else if (img.kind === 2) {
        const i = sy * rowBytes + sx * 3;
        out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = 255;
      } else {
        const i = sy * rowBytes + sx * 4;
        out[o] = src[i]; out[o + 1] = src[i + 1]; out[o + 2] = src[i + 2]; out[o + 3] = src[i + 3];
      }
    }
  }
  return { width: w, height: h, data: out };
}

// A mark printed under a diagram: an asterisk for a footnote, a fret number.
const MARK = /^[*•†‡✱\d\s]{1,6}$/u;

/**
 * The text that goes with a diagram from outside the picture: a name set in
 * type just above it ("Dmin"), a mark just under it ("*"), within its width.
 * Returns page rectangles to hide with it.
 */
// A chord name or a piece of one: "C", "Dmin", "maj7", "G7".
const LABEL = /^(?:[A-G][#b♯♭]?)?[A-Za-z0-9#♯♭°+/]*$/u;

export function labelsOver(box, items) {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0, h = y1 - y0;
  const out = [];
  for (const it of items || []) {
    const s = it?.str?.trim();
    if (!s || s.length > 8 || it.transform?.[1] || it.transform?.[2]) continue;
    const label = LABEL.test(s), mark = MARK.test(s);
    if (!label && !mark) continue;
    const size = Math.abs(it.transform[3]) || it.height || 0;
    const ix0 = it.transform[4], ix1 = ix0 + (it.width || 0);
    const base = it.transform[5];
    const mid = (ix0 + ix1) / 2;
    if (ix1 - ix0 > 1.2 * w || mid < x0 - 0.1 * w || mid > x1 + 0.1 * w) continue;
    // A name: its baseline just over the picture's top, or inside it; a lyric
    // line above a row of diagrams sits further off. A mark: just under it
    // ("*" under the diagrams Farmers Market book 3 calls optional).
    const above = label && base >= y1 - 0.5 * h && base <= y1 + 0.8 * size;
    const below = mark && base >= y0 - 1.4 * size && base <= y0;
    if (!above && !below) continue;
    out.push([ix0, base - 0.25 * size, ix1, base + 0.85 * size]);
  }
  return out;
}
