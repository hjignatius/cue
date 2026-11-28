// Knowing a letter by its shape.
//
// Some PDFs (made from Word, often) embed their fonts with no table saying
// which letter each glyph is: the page's text then reads as numbers, which
// pdf.js passes on as nonsense ("ĐƌŽƐƐ" for "cross", or control codes when the
// font was cut down to the letters used and numbered 1, 2, 3 in that order).
// Cue could find no chords on such a page (Richard G's songbook pages in the
// Happy Ukulele Songbook: Hotel California, Puff the Magic Dragon).
//
// The glyphs' outlines are still the original font's, point for point, so
// each is known by a print of its outline: the contour ends and every point,
// hashed. The same letter in the same font has the same print whatever number
// it was given. scripts/buildGlyphPrints.mjs prints the letters of common fonts
// (src/data/glyphPrints.js); pdfGlyphText.js reads a page's fonts with them.

// FNV-1a, 32 bits, in base 36.
function hash(s) {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36);
}

/**
 * The tables of a TrueType font (or of one font in a collection, at `base`):
 * { tag: { off, len } }.
 */
export function fontTables(bytes, base = 0) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const n = v.getUint16(base + 4);
  const out = {};
  for (let i = 0; i < n; i++) {
    const at = base + 12 + 16 * i;
    const tag = String.fromCharCode(bytes[at], bytes[at + 1], bytes[at + 2], bytes[at + 3]);
    out[tag] = { off: v.getUint32(at + 8), len: v.getUint32(at + 12) };
  }
  return out;
}

/** Where each font of a collection (.ttc) starts; [0] for a single font. */
export function fontsIn(bytes) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  if (String.fromCharCode(...bytes.subarray(0, 4)) !== 'ttcf') return [0];
  return Array.from({ length: v.getUint32(8) }, (_, k) => v.getUint32(12 + 4 * k));
}

/**
 * A font's glyphs, by number: { count, print(glyph) }. A print is a short
 * string, ' ' for a glyph with no outline (a space), or null for a glyph that
 * isn't there or can't be read.
 */
export function glyphPrints(bytes, base = 0) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const t = fontTables(bytes, base);
  if (!t.glyf || !t.loca || !t.head || !t.maxp) return { count: 0, print: () => null };
  const longLoca = v.getInt16(t.head.off + 50) === 1;
  const count = v.getUint16(t.maxp.off + 4);
  const at = (g) => (longLoca ? v.getUint32(t.loca.off + 4 * g) : 2 * v.getUint16(t.loca.off + 2 * g));

  // The outline as text: contour ends, x's, y's, and which points are on the
  // curve. A glyph built of others (an accented letter) is its parts' outlines
  // and where each is put.
  function outline(g, depth = 0) {
    if (g >= count || depth > 4) return null;
    const o = t.glyf.off + at(g), end = t.glyf.off + at(g + 1);
    if (end <= o) return '';
    const contours = v.getInt16(o);
    let p = o + 10;
    if (contours >= 0) {
      const ends = [];
      for (let k = 0; k < contours; k++) { ends.push(v.getUint16(p)); p += 2; }
      const points = contours ? ends[contours - 1] + 1 : 0;
      p += 2 + v.getUint16(p);
      const flags = [];
      while (flags.length < points) {
        const f = bytes[p++];
        flags.push(f);
        if (f & 8) { let r = bytes[p++]; while (r--) flags.push(f); }
      }
      const read = (short, same) => {
        let x = 0;
        return flags.map((f) => {
          if (f & short) { const d = bytes[p++]; x += (f & same) ? d : -d; } else if (!(f & same)) { x += v.getInt16(p); p += 2; }
          return x;
        });
      };
      const xs = read(2, 16), ys = read(4, 32);
      return `${ends.join(',')}|${xs.join(',')}|${ys.join(',')}|${flags.map(f => f & 1).join('')}`;
    }
    const parts = [];
    for (let more = true; more;) {
      const flags = v.getUint16(p), part = v.getUint16(p + 2);
      p += 4;
      let a, b;
      if (flags & 1) { a = v.getInt16(p); b = v.getInt16(p + 2); p += 4; } else { a = v.getInt8(p); b = v.getInt8(p + 1); p += 2; }
      let scale = '';
      if (flags & 8) { scale = v.getInt16(p); p += 2; } else if (flags & 0x40) { scale = `${v.getInt16(p)},${v.getInt16(p + 2)}`; p += 4; } else if (flags & 0x80) { scale = `${v.getInt16(p)},${v.getInt16(p + 2)},${v.getInt16(p + 4)},${v.getInt16(p + 6)}`; p += 8; }
      parts.push(`[${outline(part, depth + 1)}@${a},${b},${scale}]`);
      more = !!(flags & 0x20);
    }
    return parts.join('');
  }

  const seen = new Map();
  return {
    count,
    print(g) {
      if (!seen.has(g)) {
        let s = null;
        try { const o = outline(g); s = o === null ? null : o === '' ? ' ' : hash(o); } catch { s = null; }
        seen.set(g, s);
      }
      return seen.get(g);
    },
  };
}

/** Whether a font is bold or italic, as its header says (macStyle). */
export function fontStyle(bytes, base = 0) {
  const t = fontTables(bytes, base);
  if (!t.head) return { bold: false, italic: false };
  const style = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint16(t.head.off + 44);
  return { bold: !!(style & 1), italic: !!(style & 2) };
}

/** A font's own letters, glyph → character, from its cmap (Windows Unicode). */
export function glyphLetters(bytes, base = 0) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const t = fontTables(bytes, base);
  const out = new Map();
  if (!t.cmap) return out;
  const c = t.cmap.off;
  for (let i = 0; i < v.getUint16(c + 2); i++) {
    const pid = v.getUint16(c + 4 + 8 * i), eid = v.getUint16(c + 6 + 8 * i);
    const o = c + v.getUint32(c + 8 + 8 * i);
    if (pid !== 3 || (eid !== 1 && eid !== 10)) continue;
    const format = v.getUint16(o);
    if (format === 4) {
      const segs = v.getUint16(o + 6) / 2;
      const ends = o + 14, starts = ends + 2 * segs + 2, deltas = starts + 2 * segs, ranges = deltas + 2 * segs;
      for (let s = 0; s < segs; s++) {
        const end = v.getUint16(ends + 2 * s), start = v.getUint16(starts + 2 * s);
        const delta = v.getInt16(deltas + 2 * s), range = v.getUint16(ranges + 2 * s);
        for (let ch = start; ch <= end && ch !== 0xffff; ch++) {
          let g = range ? v.getUint16(ranges + 2 * s + range + 2 * (ch - start)) : ch;
          if (g) g = (g + delta) & 0xffff;
          if (g && !out.has(g)) out.set(g, String.fromCodePoint(ch));
        }
      }
    } else if (format === 12) {
      for (let k = 0; k < v.getUint32(o + 12); k++) {
        const s = v.getUint32(o + 16 + 12 * k), e = v.getUint32(o + 20 + 12 * k), g0 = v.getUint32(o + 24 + 12 * k);
        for (let ch = s; ch <= e; ch++) if (!out.has(g0 + ch - s)) out.set(g0 + ch - s, String.fromCodePoint(ch));
      }
    }
  }
  return out;
}

/**
 * A simple font's own numbering, code (0-255) → glyph, from its cmap: the Mac
 * table (formats 0 and 6) or the symbol table (format 4, codes at 0xF000 or as
 * they are), which is how a font cut down for a PDF says it. Null where it
 * says nothing.
 */
export function codeGlyphs(bytes, base = 0) {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const t = fontTables(bytes, base);
  if (!t.cmap) return () => null;
  const c = t.cmap.off;
  const maps = [];
  for (let i = 0; i < v.getUint16(c + 2); i++) {
    const pid = v.getUint16(c + 4 + 8 * i), eid = v.getUint16(c + 6 + 8 * i);
    const o = c + v.getUint32(c + 8 + 8 * i);
    const format = v.getUint16(o);
    if (pid === 1 && eid === 0 && format === 0) maps.push((code) => (code < 256 ? bytes[o + 6 + code] : 0));
    else if (pid === 1 && eid === 0 && format === 6) {
      const first = v.getUint16(o + 6), count = v.getUint16(o + 8);
      maps.push((code) => (code >= first && code < first + count ? v.getUint16(o + 10 + 2 * (code - first)) : 0));
    } else if (pid === 3 && eid === 0 && format === 4) {
      const segs = v.getUint16(o + 6) / 2;
      const ends = o + 14, starts = ends + 2 * segs + 2, deltas = starts + 2 * segs, ranges = deltas + 2 * segs;
      const look = (ch) => {
        for (let s = 0; s < segs; s++) {
          const end = v.getUint16(ends + 2 * s), start = v.getUint16(starts + 2 * s);
          if (ch > end || ch < start) continue;
          const delta = v.getInt16(deltas + 2 * s), range = v.getUint16(ranges + 2 * s);
          let g = range ? v.getUint16(ranges + 2 * s + range + 2 * (ch - start)) : ch;
          if (g) g = (g + delta) & 0xffff;
          return g;
        }
        return 0;
      };
      maps.push((code) => look(0xf000 | code) || look(code));
    }
  }
  return (code) => {
    for (const m of maps) { const g = m(code); if (g) return g; }
    return null;
  };
}
