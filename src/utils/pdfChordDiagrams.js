// The chord diagrams printed on a PDF page, so they can be hidden when the page
// is shown in another key: a printed C shape under a page that now reads D would
// teach the wrong fingers. Cue's own chord panel shows the right shapes instead.
//
// Songbooks print their diagrams as small pictures, one per chord, often with
// the name inside the picture. Cue doesn't need to know which chord a picture
// shows, only that it is a chord grid: four (or six) evenly spaced strings
// crossed by fret lines. A logo, a photo or a page-sized scan is none of that.

import { UKULELE_CHORDS } from '../data/ukuleleChords.js';
import { GUITAR_CHORDS } from '../data/guitarChords.js';
import { parseChord, shapeFitsChord, soundedPitchClasses } from './chordFormula.js';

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
export function findGrid(img) {
  return gridOf(img)?.box ?? null;
}

// findGrid's reading of a picture, with the grid's geometry kept for readShape.
function gridOf({ width: W, height: H, data }) {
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

  return { box: [bx0, by0, bx1 + 1, by1 + 1], dark, W, xs, gap, bands, frets, bottom: centers.at(-1) };
}

/**
 * The shape a chord-grid picture shows: { box, frets } with one fret per
 * string, left to right, 0 for open, or null when it can't be read.
 *
 * Read where the dots are: a dot is a blot well wider than the string it sits
 * on, in the middle of a fret's space. The highest one on a string is the fret
 * it is played at. A grid is taken to start at the nut; one further up the neck
 * names its fret beside it, which a picture doesn't say in a way Cue can read,
 * so such a shape is read as if from the nut, and then won't be found among the
 * chords (it is left as printed).
 */
export function readShape(img) {
  const g = gridOf(img);
  if (!g) return null;
  const { dark, W, xs, gap, frets: n, bottom } = g;
  const fret = (bottom - (g.bands[0].y0 + g.bands[0].y1) / 2) / n;
  const top = bottom - n * fret;
  const fill = (cx, cy, hw, hh) => {
    let on = 0, all = 0;
    for (let y = Math.round(cy - hh); y <= Math.round(cy + hh); y++) {
      for (let x = Math.round(cx - hw); x <= Math.round(cx + hw); x++) { all++; on += dark[y * W + x] || 0; }
    }
    return all ? on / all : 0;
  };
  const shape = xs.map((x) => {
    let at = 0;
    for (let k = 1; k <= n; k++) {
      const mid = top + (k - 0.5) * fret;
      const blot = Math.max(...[-0.15, 0, 0.15].map(d => fill(x, mid + d * fret, 0.28 * gap, 0.18 * fret)));
      if (blot >= 0.55) at = k;
    }
    return at;
  });
  return { box: g.box, frets: shape };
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

/**
 * The chord grids a page draws with lines rather than pictures (the 4th Peg
 * Holiday Songbook's small diagrams over its lyrics): four or six evenly spaced
 * strings of one length, crossed by at least three frets. Returns each as a
 * page rectangle, y up, taking in the dots and the open-string circles drawn
 * on and around it.
 */
export function gridsInPaths(opList, OPS) {
  const { lines, shapes } = pathsOf(opList, OPS);
  return gridsIn(lines, shapes);
}

/**
 * What a page draws with paths, in page space: `lines`, its straight strokes
 * as [x0, y0, x1, y1] (a filled sliver counts as one), and `shapes`, every
 * painted path's bounds.
 */
export function pathsOf(opList, OPS) {
  const lines = [];   // stroked straight segments: [x0, y0, x1, y1]
  const shapes = [];  // every painted path's bounds
  let m = [1, 0, 0, 1, 0, 0];
  const stack = [];
  let pending = null; // the path built, waiting for how it's painted
  const at = (x, y) => [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
  const STROKES = new Set([OPS.stroke, OPS.closeStroke, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  const FILLS = new Set([OPS.fill, OPS.eoFill, OPS.fillStroke, OPS.eoFillStroke, OPS.closeFillStroke, OPS.closeEOFillStroke]);
  opList.fnArray.forEach((fn, i) => {
    const a = opList.argsArray[i];
    if (fn === OPS.save) stack.push(m);
    else if (fn === OPS.restore) m = stack.pop() || m;
    else if (fn === OPS.transform) m = mul(m, a);
    else if (fn === OPS.paintFormXObjectBegin) { stack.push(m); if (a?.[0]) m = mul(m, a[0]); }
    else if (fn === OPS.paintFormXObjectEnd) m = stack.pop() || m;
    else if (fn === OPS.constructPath) {
      const ops = a?.[0] || [], c = a?.[1] || [];
      const segs = [], rects = [], pts = [];
      let k = 0, cur = null;
      for (const op of ops) {
        if (op === OPS.moveTo) { cur = at(c[k], c[k + 1]); pts.push(cur); k += 2; }
        else if (op === OPS.lineTo) { const p = at(c[k], c[k + 1]); if (cur) segs.push([...cur, ...p]); cur = p; pts.push(p); k += 2; }
        else if (op === OPS.curveTo) { for (let j = 0; j < 6; j += 2) pts.push(at(c[k + j], c[k + j + 1])); cur = pts.at(-1); k += 6; }
        else if (op === OPS.curveTo2 || op === OPS.curveTo3) { for (let j = 0; j < 4; j += 2) pts.push(at(c[k + j], c[k + j + 1])); cur = pts.at(-1); k += 4; }
        else if (op === OPS.rectangle) {
          const [x, y, w, h] = [c[k], c[k + 1], c[k + 2], c[k + 3]];
          const q = [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)];
          pts.push(...q); rects.push(q); cur = q[0]; k += 4;
        }
      }
      pending = { segs, rects, pts };
    } else if (pending && (STROKES.has(fn) || FILLS.has(fn))) {
      const { segs, rects, pts } = pending;
      if (STROKES.has(fn)) {
        lines.push(...segs);
        for (const q of rects) for (let j = 0; j < 4; j++) lines.push([...q[j], ...q[(j + 1) % 4]]);
      } else {
        // A filled sliver is a line drawn as a box.
        for (const q of rects) {
          const xs = q.map(p => p[0]), ys = q.map(p => p[1]);
          const w = Math.max(...xs) - Math.min(...xs), h = Math.max(...ys) - Math.min(...ys);
          if (w < 1.2 && h > 4 * w) lines.push([(Math.min(...xs) + Math.max(...xs)) / 2, Math.min(...ys), (Math.min(...xs) + Math.max(...xs)) / 2, Math.max(...ys)]);
          else if (h < 1.2 && w > 4 * h) lines.push([Math.min(...xs), (Math.min(...ys) + Math.max(...ys)) / 2, Math.max(...xs), (Math.min(...ys) + Math.max(...ys)) / 2]);
        }
      }
      if (pts.length) {
        const xs = pts.map(p => p[0]), ys = pts.map(p => p[1]);
        shapes.push([Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)]);
      }
      pending = null;
    } else if (fn === OPS.endPath) pending = null;
  });
  return { lines, shapes };
}

function gridsIn(lines, shapes) {
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const verticals = [], horizontals = [];
  for (const [ax, ay, bx, by] of lines) {
    if (near(ax, bx, 0.05) && Math.abs(by - ay) > 2) verticals.push({ x: ax, y0: Math.min(ay, by), y1: Math.max(ay, by) });
    else if (near(ay, by, 0.05) && Math.abs(bx - ax) > 2) horizontals.push({ y: ay, x0: Math.min(ax, bx), x1: Math.max(ax, bx) });
  }
  // Strings: verticals of one length, side by side.
  const groups = [];
  for (const v of verticals) {
    const g = groups.find(g => near(g.y0, v.y0, 0.5) && near(g.y1, v.y1, 0.5));
    if (g) g.xs.push(v.x); else groups.push({ y0: v.y0, y1: v.y1, xs: [v.x] });
  }
  const out = [];
  for (const g of groups) {
    const xs = [...new Set(g.xs.map(x => Math.round(x * 100) / 100))].sort((a, b) => a - b);
    // Runs of evenly spaced strings; a wider gap starts the next diagram.
    let run = [xs[0]];
    const finish = () => {
      if (run.length !== 4 && run.length !== 6) return;
      const gap = (run.at(-1) - run[0]) / (run.length - 1);
      const len = g.y1 - g.y0;
      if (gap <= 0 || len < 1.5 * gap) return;
      const frets = new Set(horizontals
        .filter(h => h.y >= g.y0 - 0.5 && h.y <= g.y1 + 0.5 && h.x0 <= run[0] + 0.3 * gap && h.x1 >= run.at(-1) - 0.3 * gap)
        .map(h => Math.round(h.y * 4) / 4));
      if (frets.size < 3) return;
      // The dots, the open-string circles over the nut and anything else drawn
      // on or just around the grid go with it.
      const zone = [run[0] - gap, g.y0 - gap, run.at(-1) + gap, g.y1 + 1.4 * gap];
      const box = [run[0], g.y0, run.at(-1), g.y1];
      for (const s of shapes) {
        const cx = (s[0] + s[2]) / 2, cy = (s[1] + s[3]) / 2;
        if (cx < zone[0] || cx > zone[2] || cy < zone[1] || cy > zone[3]) continue;
        if (s[2] - s[0] > 3 * (run.at(-1) - run[0] + 2 * gap)) continue;
        box[0] = Math.min(box[0], s[0]); box[1] = Math.min(box[1], s[1]);
        box[2] = Math.max(box[2], s[2]); box[3] = Math.max(box[3], s[3]);
      }
      out.push(box);
    };
    for (let k = 1; k < xs.length; k++) {
      const step = xs[k] - xs[k - 1];
      const first = run.length > 1 ? run[1] - run[0] : step;
      if (Math.abs(step - first) <= 0.15 * first && run.length < 6) run.push(xs[k]);
      else { finish(); run = [xs[k]]; }
    }
    finish();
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

// Two boxes of one size, side by side in one row or one above the other.
export function alike(a, b) {
  const w = (r) => r[2] - r[0], h = (r) => r[3] - r[1];
  if (Math.abs(w(a) - w(b)) > 0.15 * w(a) || Math.abs(h(a) - h(b)) > 0.15 * h(a)) return false;
  const across = Math.min(a[3], b[3]) - Math.max(a[1], b[1]);
  const down = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
  return (across >= 0.8 * Math.min(h(a), h(b)) && Math.abs(a[0] - b[0]) <= 3 * w(a))
    || (down >= 0.8 * Math.min(w(a), w(b)) && Math.abs(a[1] - b[1]) <= 3 * h(a));
}

// Pictures laid edge to edge, one on another, each as one box.
export function joined(boxes) {
  const out = boxes.map(b => [...b]);
  for (let merged = true; merged;) {
    merged = false;
    for (let i = 0; i < out.length && !merged; i++) {
      for (let j = i + 1; j < out.length; j++) {
        const a = out[i], b = out[j];
        const wide = Math.min(a[2] - a[0], b[2] - b[0]);
        const down = Math.min(a[2], b[2]) - Math.max(a[0], b[0]);
        const gap = Math.max(a[1], b[1]) - Math.min(a[3], b[3]);
        if (down >= 0.9 * wide && gap <= 1 && gap >= -1) {
          out[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])];
          out.splice(j, 1);
          merged = true;
          break;
        }
      }
    }
  }
  return out;
}

// A mark printed by a diagram: an asterisk for a footnote, a fret number, the
// frets spelled out under it ("0232", "x232").
const MARK = /^[*•†‡✱\dxX,\s]{1,8}$/u;

const LABEL = /^(?:[A-G][#b♯♭]?)?[A-Za-z0-9#♯♭°+/]*$/u;
// A chord's name and nothing else, for telling a row of names from a lyric.
const CHORD_NAME = /^[A-G][#b♯♭]?(?:maj|min|m|M|dim|aug|sus|add|°|ø|\+|-|\d)*(?:\/[A-G][#b♯♭]?)?$/u;

export function labelsOver(box, items, { names = true } = {}) {
  const [x0, y0, x1, y1] = box;
  const w = x1 - x0, h = y1 - y0;
  const out = [];
  for (const it of items || []) {
    if (!it?.str?.trim() || it.transform?.[1] || it.transform?.[2]) continue;
    const size = Math.abs(it.transform[3]) || it.height || 0;
    const base = it.transform[5];
    // Each word on its own: a run can be a whole row of names ("Fm  Fdim
    // G7  Gaug" over Til There Was You's diagrams) or one with spaces after it.
    for (const { s, ix0, ix1 } of wordsOf(it)) {
      if (s.length > 8) continue;
      const label = LABEL.test(s), mark = MARK.test(s);
      if (!label && !mark) continue;
      const mid = (ix0 + ix1) / 2;
      const over = mid >= x0 - 0.1 * w && mid <= x1 + 0.1 * w;
      // A name: its baseline just over the picture's top, or inside it; a lyric
      // line above a row of diagrams sits further off. A mark: just under it
      // ("*" under the diagrams Farmers Market book 3 calls optional, "0232"
      // under the 4th Peg's), or just to its left (the "3" of a grid that starts
      // at the third fret).
      const above = names && label && over && ix1 - ix0 <= 1.2 * w && base >= y1 - 0.5 * h && base <= y1 + 0.8 * size;
      const below = mark && over && ix1 - ix0 <= 1.8 * w && base >= y0 - 1.4 * size && base <= y0;
      const beside = mark && ix1 <= x0 + 0.2 * w && ix0 >= x0 - 0.8 * w && base >= y0 && base <= y1;
      if (!above && !below && !beside) continue;
      out.push([ix0, base - 0.25 * size, ix1, base + 0.85 * size]);
    }
  }
  return out;
}

// A run's words and where each is, for a run of names and marks only; any
// other run (a lyric) is taken whole, as printed, spaces trimmed.
function wordsOf(it) {
  const chars = [...it.str];
  const total = it.width || 0;
  const own = it.advances?.length === chars.length && it.advances.some(a => a > 0) ? it.advances : null;
  const sum = own ? own.reduce((a, b) => a + b, 0) : chars.length;
  const edges = [0];
  chars.forEach((_, k) => edges.push(edges[k] + ((own ? own[k] : 1) / (sum || 1)) * total));
  const x = it.transform[4];
  const words = [];
  let k = 0;
  for (const part of it.str.split(/(\s+)/)) {
    const n = [...part].length;
    if (part.trim()) words.push({ s: part, ix0: x + edges[k], ix1: x + edges[k + n] });
    k += n;
  }
  if (words.length > 1 && !words.every(wd => CHORD_NAME.test(wd.s) || MARK.test(wd.s))) {
    return [{ s: it.str.trim(), ix0: words[0].ix0, ix1: words.at(-1).ix1 }];
  }
  return words;
}

// ---- Naming a printed shape -----------------------------------------------
//
// A page whose chords are only pictures ("April Come She Will", Doctor Uke)
// has no chord text to move: each picture is read (readShape) and named here,
// so the chord can be drawn again in the new key.

// The simpler chord wins where one shape has several names (0000 is Am7 and C6):
// either is the same notes, so either moves correctly.
const PLAIN_FIRST = ['', 'm', '7', 'm7', 'maj7', 'sus4', 'sus2', '6', 'm6', 'dim', 'dim7', 'aug',
  '9', 'add9', '7sus4', 'm7b5', 'mmaj7', '5', 'madd9', 'maj9', 'm9', '7b5', '7#5', '6/9', '7b9', '7#9', '11', 'm11', '13', '7sus2'];
const rank = (name) => {
  const q = parseChord(name)?.suffix;
  const k = q === undefined ? -1 : PLAIN_FIRST.indexOf(q);
  return (k < 0 ? 99 : k) * 10 + name.length;
};
const ROOTS = ['C', 'C#', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];
const SETS = {
  4: { tuning: ['G', 'C', 'E', 'A'], chords: UKULELE_CHORDS },
  6: { tuning: ['E', 'A', 'D', 'G', 'B', 'E'], chords: GUITAR_CHORDS },
};
const known = new Map();

/**
 * The name of the chord a shape plays, or null: from Cue's own chord list for
 * a ukulele (4 strings) or a guitar (6), else from the notes it sounds, with
 * its root among them.
 */
export function nameShape(frets) {
  const set = SETS[frets?.length];
  if (!set) return null;
  if (!known.has(set)) {
    const m = new Map();
    for (const c of set.chords) { const k = c.frets.join(','); if (!m.has(k)) m.set(k, []); m.get(k).push(c.name); }
    known.set(set, m);
  }
  const listed = known.get(set).get(frets.join(','));
  if (listed?.length) return [...listed].sort((a, b) => rank(a) - rank(b))[0];
  const sounded = soundedPitchClasses(set.tuning, frets);
  if (sounded.length < 2) return null;
  for (const q of PLAIN_FIRST) {
    for (let r = 0; r < 12; r++) {
      const name = ROOTS[r] + q;
      if (sounded.includes(r) && shapeFitsChord(name, frets, set.tuning)) return name;
    }
  }
  return null;
}

// ---- Shapes spelled out in type -------------------------------------------
//
// A list of chord shapes typed as frets, "Dm7 = 2 2 1 3", "G7 = 3 5 3 4 3 X"
// (the Green Bay Ukulele Club's "Ukulele Chords" and "Guitar Chords" boxes in
// Rudolph): the old key's shapes, so wrong once the song is moved. Hidden
// like a printed diagram, whole box and all.

// Four or six frets, spaced or not: "2 2 1 3", "X 5 7 5 6 5", "0232", "x32010".
const FRETS = /^(?:(?:1?\d|[xX])(?:\s+(?:1?\d|[xX])){3}(?:(?:\s+(?:1?\d|[xX])){2})?|[\dxX]{4}|[\dxX]{6})$/;
// After "=" or ":", or with the chord's name before it in one run.
const SPELLED = /^\s*(?:\S+\s*)?[=:]\s*(.+?)\s*$/;

/** Whether a run of type spells out a chord shape. */
export function spellsShape(str) {
  const m = String(str || '').match(SPELLED);
  return !!m && FRETS.test(m[1]);
}

/**
 * The page rectangles of the shape lists typed on a page: where three or more
 * spelled shapes sit in a drawn frame, the frame (`shapes` from pathsOf, the
 * largest that isn't most of the page); else the spellings, the names on
 * their lines and a heading just over them.
 */
export function chordTables(items, shapes = [], page = [0, 0, 612, 792]) {
  const sizeOf = (it) => Math.abs(it.transform?.[3] || 0) || 10;
  const boxOf = (it) => [it.transform[4], it.transform[5] - 0.25 * sizeOf(it), it.transform[4] + (it.width || 0), it.transform[5] + 0.85 * sizeOf(it)];
  const spelled = items.filter(it => it?.str && spellsShape(it.str));
  if (spelled.length < 3) return [];
  const centre = (b) => [(b[0] + b[2]) / 2, (b[1] + b[3]) / 2];
  const inside = (b, [x, y]) => x > b[0] && x < b[2] && y > b[1] && y < b[3];
  const pageArea = (page[2] - page[0]) * (page[3] - page[1]);
  const area = (b) => (b[2] - b[0]) * (b[3] - b[1]);
  const out = [];
  const left = new Set(spelled);
  // In a frame: the largest frame round three or more of them.
  const frames = shapes
    .filter(b => area(b) < 0.5 * pageArea)
    .map(b => ({ b, held: spelled.filter(it => inside(b, centre(boxOf(it)))) }))
    .filter(f => f.held.length >= 3)
    .sort((a, b) => area(b.b) - area(a.b));
  for (const f of frames) {
    if (!f.held.some(it => left.has(it))) continue;
    out.push(f.b);
    f.held.forEach(it => left.delete(it));
  }
  // Without one: the spellings with the names beside them, and a heading.
  const loose = [...left];
  if (loose.length >= 3) {
    const rows = loose.map(boxOf);
    let box = [Math.min(...rows.map(b => b[0])), Math.min(...rows.map(b => b[1])), Math.max(...rows.map(b => b[2])), Math.max(...rows.map(b => b[3]))];
    const size = Math.max(...loose.map(sizeOf));
    for (const it of items) {
      if (!it?.str?.trim() || left.has(it)) continue;
      const b = boxOf(it);
      const [, cy] = centre(b);
      const onLine = loose.some(s => Math.abs(s.transform[5] - it.transform[5]) < 0.5 * size) && b[2] <= box[2] + size && b[0] >= box[0] - 8 * size;
      const heading = /chord/i.test(it.str) && cy > box[3] && cy < box[3] + 3 * size && b[0] < box[2] && b[2] > box[0];
      if (onLine || heading) box = [Math.min(box[0], b[0]), Math.min(box[1], b[1]), Math.max(box[2], b[2]), Math.max(box[3], b[3])];
    }
    out.push(box);
  }
  return out;
}
