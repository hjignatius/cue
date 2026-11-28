// A PDF page's text when its fonts don't say which letter is which.
//
// A font in a PDF should carry a table (ToUnicode) from the numbers the page
// draws with to the letters they stand for. Some don't (Word's PDFs, often):
// pdf.js then hands on the numbers themselves, and a line reads "ĐƌŽƐƐ" or a
// row of control codes. Cue found no chords on such a page, so it couldn't be
// shown in another key (Hotel California and Puff the Magic Dragon in the
// Happy Ukulele Songbook). macOS does the same with its own fonts, numbered
// from "!" and with a table that says each number is itself (Til There Was
// You in the Stormcloud Beatles book).
//
// Each number is a glyph in the embedded font, and a glyph's outline is the
// original font's, so its letter is known from its print (fontGlyphs.js,
// src/data/glyphPrints.js). Which embedded font a run of text is in is told by
// its width: the run's letters, at their widths in that font, add up to it.
//
// Only fonts that read as nonsense are touched, and only where nearly every
// glyph is known; text that reads already is left as it is.

import { glyphPrints, codeGlyphs, fontStyle } from './fontGlyphs.js';

// A letter pdf.js passes on from a font with no table: a control code (a font
// cut down to the letters used, numbered 1, 2, 3...) or a number past the
// Latin letters (the full font's own numbering, "Đ" for c).
const TYPOGRAPHIC = /[‐-‧‰-⁞€™♭♯ﬀ-ﬆ]/u;
function nonsense(ch) {
  const c = ch.codePointAt(0);
  if (c === 0x20 || c === 0x0a || c === 0x0d || c === 0x09) return false;
  return c < 0x20 || (c >= 0x7f && c < 0xa0) || (c >= 0x100 && !TYPOGRAPHIC.test(ch));
}

// A font cut down to the letters used and numbered from "!" (Quartz, macOS's
// PDF maker, in the Stormcloud Beatles book's "Til There Was You"): its text
// reads as "!\"!!!!#$%", nearly all marks and figures, and next to no
// lower-case letter, which real words always have.
const MARKS = /[!-@]/;
const LOWER = /[a-z]/;

/**
 * The pdf.js fonts (fontName) whose text on a page reads as nonsense: at
 * least a quarter of their letters are codes no real text uses.
 */
export function scrambledFonts(items) {
  const counts = new Map();
  for (const it of items) {
    if (!it?.str) continue;
    const c = counts.get(it.fontName) || [0, 0, 0, 0];
    for (const ch of it.str) {
      if (ch === ' ') continue;
      c[0]++;
      if (nonsense(ch)) c[1]++;
      if (MARKS.test(ch)) c[2]++;
      if (LOWER.test(ch)) c[3]++;
    }
    counts.set(it.fontName, c);
  }
  return new Set([...counts].filter(([, [all, odd, marks, lower]]) => (all >= 2 && odd / all >= 0.25)
    || (all >= 8 && marks / all >= 0.5 && lower / all < 0.1)).map(([f]) => f));
}

let letterOf = null;
async function letters() {
  if (!letterOf) {
    const { GLYPH_PRINTS } = await import('../data/glyphPrints.js');
    letterOf = new Map();
    for (const line of GLYPH_PRINTS.split('\n')) {
      const ch = String.fromCodePoint(line.codePointAt(line.length - 1) ?? 32);
      letterOf.set(line.slice(0, line.length - ch.length), ch);
    }
  }
  return letterOf;
}

/**
 * The page's fonts that have no letter table, each as
 * { letter(code) → char|null, width(code) → thousandths of an em|null }.
 * `lib` is pdf-lib, `pdf` a PDFDocument.
 */
export function fontsWithoutLetters(lib, pdf, pageIndex, letterTable) {
  const { PDFName, PDFDict, PDFArray, PDFNumber, PDFRawStream, decodePDFRawStream } = lib;
  const out = [];
  const bytesOf = (stream) => {
    if (!(stream instanceof PDFRawStream)) return null;
    try { return decodePDFRawStream(stream).decode(); } catch { return null; }
  };
  const numberOf = (n) => (n instanceof PDFNumber ? n.asNumber() : null);

  const named = (dict) => String(dict.get(PDFName.of('BaseFont')) || '').replace(/^\//, '');
  const letterOf = (glyphs) => (g) => {
    const p = g === null || g === undefined ? null : glyphs.print(g);
    return p === ' ' ? ' ' : (p && letterTable.get(p)) || null;
  };

  // A font cut down for the page, with no letter table of its own: one drawn
  // by its glyph numbers (Type0, Identity-H), or a simple TrueType font with
  // its own numbering from "!".
  function font(dict) {
    if (saysLetters(bytesOf(dict.lookup(PDFName.of('ToUnicode'))))) return;
    const subtype = dict.get(PDFName.of('Subtype'))?.toString();
    if (subtype === '/TrueType') return simple(dict);
    if (subtype !== '/Type0') return;
    if (dict.get(PDFName.of('Encoding'))?.toString() !== '/Identity-H') return;
    const desc = dict.lookup(PDFName.of('DescendantFonts'), PDFArray)?.lookup(0, PDFDict);
    const file = bytesOf(desc?.lookup(PDFName.of('FontDescriptor'), PDFDict)?.lookup(PDFName.of('FontFile2')));
    if (!file) return;
    const glyphs = glyphPrints(file);
    // A CID is its glyph's number unless a map says otherwise.
    const map = bytesOf(desc.lookup(PDFName.of('CIDToGIDMap')));
    const glyphOf = (cid) => (map ? (2 * cid + 1 < map.length ? (map[2 * cid] << 8) | map[2 * cid + 1] : null) : cid);
    // Widths: DW, and W as [first [w w ...]] or [first last w].
    const widths = new Map();
    const fallback = numberOf(desc.get(PDFName.of('DW'))) ?? 1000;
    const w = desc.lookup(PDFName.of('W'));
    if (w instanceof PDFArray) {
      const list = w.asArray().map(x => pdf.context.lookup(x));
      for (let i = 0; i < list.length;) {
        const first = numberOf(list[i]);
        if (list[i + 1] instanceof PDFArray) {
          list[i + 1].asArray().forEach((x, k) => widths.set(first + k, numberOf(pdf.context.lookup(x))));
          i += 2;
        } else {
          const last = numberOf(list[i + 1]), each = numberOf(list[i + 2]);
          for (let c = first; c <= last && c - first < 65536; c++) widths.set(c, each);
          i += 3;
        }
      }
    }
    const letter = letterOf(glyphs);
    out.push({ name: named(dict), ...fontStyle(file), letter: (code) => letter(glyphOf(code)), width: (code) => widths.get(code) ?? fallback });
  }

  function simple(dict) {
    const desc = dict.lookup(PDFName.of('FontDescriptor'));
    const file = desc instanceof PDFDict ? bytesOf(desc.lookup(PDFName.of('FontFile2'))) : null;
    if (!file) return;
    const glyphs = glyphPrints(file);
    const glyphOf = codeGlyphs(file);
    const first = numberOf(dict.lookup(PDFName.of('FirstChar'))) ?? 0;
    const w = dict.lookup(PDFName.of('Widths'));
    const list = w instanceof PDFArray ? w.asArray().map(x => numberOf(pdf.context.lookup(x))) : [];
    const missing = numberOf(desc.lookup(PDFName.of('MissingWidth'))) ?? 0;
    const letter = letterOf(glyphs);
    out.push({ name: named(dict), ...fontStyle(file), letter: (code) => letter(glyphOf(code)), width: (code) => list[code - first] ?? missing });
  }

  eachFont(lib, pdf, pageIndex, font);
  return out;
}

// Each font dictionary a page draws with, once, in its forms too.
function eachFont(lib, pdf, pageIndex, visit) {
  const { PDFName, PDFDict } = lib;
  const seen = new Set();
  function walk(resources, depth) {
    if (!(resources instanceof PDFDict) || depth > 4) return;
    const fonts = resources.lookup(PDFName.of('Font'));
    if (fonts instanceof PDFDict) {
      for (const [, ref] of fonts.entries()) {
        const key = String(ref);
        if (seen.has(key)) continue;
        seen.add(key);
        const dict = pdf.context.lookup(ref);
        if (dict instanceof PDFDict) { try { visit(dict); } catch { /* a font Cue can't read */ } }
      }
    }
    // Text inside a form drawn on the page has its own fonts.
    const forms = resources.lookup(PDFName.of('XObject'));
    if (forms instanceof PDFDict) {
      for (const [, ref] of forms.entries()) {
        const form = pdf.context.lookup(ref);
        const dict = form?.dict;
        if (dict?.get(PDFName.of('Subtype'))?.toString() === '/Form') walk(dict.lookup(PDFName.of('Resources')), depth + 1);
      }
    }
  }
  walk(pdf.getPage(pageIndex).node.Resources(), 0);
}

/**
 * Bold and italic, as each embedded font's own header says, by font name:
 * Map(BaseFont → { bold, italic }). For a font whose name says nothing
 * ("AAAAAF+", Octopus's Garden in the Stormcloud Beatles book: bold Georgia).
 */
export function fontFaces(lib, pdf, pageIndex) {
  const { PDFName, PDFDict, PDFArray, PDFRawStream, decodePDFRawStream } = lib;
  const out = new Map();
  eachFont(lib, pdf, pageIndex, (dict) => {
    const desc = dict.lookup(PDFName.of('FontDescriptor'))
      || dict.lookup(PDFName.of('DescendantFonts'), PDFArray)?.lookup(0, PDFDict)?.lookup(PDFName.of('FontDescriptor'));
    const file = desc instanceof PDFDict ? desc.lookup(PDFName.of('FontFile2')) : null;
    if (!(file instanceof PDFRawStream)) return;
    out.set(String(dict.get(PDFName.of('BaseFont')) || '').replace(/^\//, ''), fontStyle(decodePDFRawStream(file).decode()));
  });
  return out;
}

// Whether a font's ToUnicode says which letter each code is. One that only
// says each code is itself (<21> to "!", <22> to '"'...) says nothing.
export function saysLetters(table) {
  if (!table) return false;
  const text = new TextDecoder('latin1').decode(table);
  for (const [, body] of text.matchAll(/beginbfchar([\s\S]*?)endbfchar/g)) {
    for (const [, code, to] of body.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
      if (parseInt(code, 16) !== parseInt(to, 16)) return true;
    }
  }
  for (const [, body] of text.matchAll(/beginbfrange([\s\S]*?)endbfrange/g)) {
    if (/\[/.test(body)) return true;
    for (const [, from, , to] of body.matchAll(/<([0-9a-f]+)>\s*<([0-9a-f]+)>\s*<([0-9a-f]+)>/gi)) {
      if (parseInt(from, 16) !== parseInt(to, 16)) return true;
    }
  }
  return false;
}

const UNKNOWN = '�';

/**
 * The page's text items with each nonsense run read through the embedded
 * font it is in: `fonts` from fontsWithoutLetters. Items that read already,
 * and runs no font explains, are returned as they were.
 *
 * `drawn` tells, where known, each pdf.js font's PDF name (`names`) and the
 * codes it drew, in order (`codes`, from the page's operator list): exact,
 * where the text has lost some (see spaceLetter).
 */
export function readItems(items, fonts, { names = new Map(), codes = new Map() } = {}) {
  const scrambled = scrambledFonts(items);
  if (!scrambled.size || !fonts.length) return items;
  // Which embedded font each pdf.js font is: the one of its name, else the
  // one that knows its glyphs and whose widths add up to its runs'. A space is
  // left out of both: pdf.js gives one for several codes.
  const choice = new Map();
  for (const name of scrambled) {
    const named = names.get(name) && fonts.find(f => f.name === names.get(name));
    if (named) { choice.set(name, named); continue; }
    // A font known by name that has a letter table of its own reads already
    // (a row of tab figures can look like nonsense), and isn't another's.
    if (names.get(name)) continue;
    const runs = items.filter(it => it.fontName === name && it.str);
    let best = null;
    for (const font of fonts) {
      let known = 0, all = 0, err = 0, span = 0;
      for (const it of runs) {
        if (!it.str.trim()) continue;
        const scale = Math.hypot(it.transform[0], it.transform[1]) || 1;
        let sum = 0;
        for (const ch of it.str) {
          const code = ch.codePointAt(0);
          if (code === 0x20) continue;
          all++;
          if (font.letter(code)) known++;
          sum += font.width(code);
        }
        err += Math.abs((sum * scale) / 1000 - it.width);
        span += it.width;
      }
      const fit = { font, known: all ? known / all : 0, err: span ? err / span : 1 };
      if (!best || fit.known > best.known + 0.02 || (Math.abs(fit.known - best.known) <= 0.02 && fit.err < best.err)) best = fit;
    }
    if (best && best.known >= 0.8) choice.set(name, best.font);
  }
  if (!choice.size) return items;
  // Where each font is up to in the codes it drew.
  const at = new Map();
  return items.map((it, k) => {
    const font = choice.get(it.fontName);
    if (!font || !it.str) return it;
    const drew = codes.get(it.fontName);
    let str;
    // Each letter's width in the font, so its place on the line is known
    // exactly rather than guessed from a stand-in type (pdfChordSpots).
    const advances = [];
    // A letter pdf.js took for white space it measured as next to nothing:
    // its width, for a run that is only such letters, so the letters after
    // it don't read as a word apart ("(C )").
    let found = 0;
    if (drew) {
      let p = at.get(it.fontName) || 0;
      str = [...it.str].map((ch) => {
        const c = ch.codePointAt(0);
        if (isWhite(c)) {
          // A white-space code drawn here is its letter; else pdf.js's space.
          if (isWhite(drew[p])) {
            const code = drew[p++];
            const letter = font.letter(code) ?? ' ';
            if (letter !== ' ') found += font.width(code);
            advances.push(font.width(code));
            return letter;
          }
          advances.push(0);
          return ' ';
        }
        // Codes the text dropped (white space at a line's end) are passed.
        let q = p;
        while (q < drew.length && drew[q] !== c && isWhite(drew[q])) q++;
        if (drew[q] === c) p = q + 1;
        advances.push(font.width(c));
        return font.letter(c) ?? UNKNOWN;
      }).join('');
      at.set(it.fontName, p);
    } else {
      const space = it.str.includes(' ') ? spaceLetter(it, items, k, font) : ' ';
      str = [...it.str].map((ch) => {
        const code = ch.codePointAt(0);
        advances.push(code === 0x20 ? 0 : font.width(code));
        return code === 0x20 ? space : font.letter(code) ?? UNKNOWN;
      }).join('');
      const code = space !== ' ' && WHITE.find(c => font.letter(c) === space);
      if (code) found = font.width(code) * [...it.str].filter(ch => ch === ' ').length;
    }
    // Bold or italic as the font says, where its name doesn't ("AAAACK+").
    const face = { bold: !!font.bold, italic: !!font.italic };
    if (found && !it.str.trim()) {
      const scale = Math.hypot(it.transform[0], it.transform[1]) || 1;
      return { ...it, ...face, str, width: (found * scale) / 1000, advances };
    }
    return { ...it, ...face, str, advances: advances.length === [...str].length ? advances : undefined };
  });
}

// pdf.js reads codes 9, 10, 13 and 32 as white space, and passes each on as a
// space, often a run of its own a point wide; in a font numbered from 1 they
// are letters: the "C" of "(C)" in Puff is code 10. Without the codes drawn,
// which letter, if any, is told by the room it takes: up to the next run on
// its line for a run of its own, or what its run's width leaves over its
// other letters.
// Every code pdf.js may take as white space: tab to carriage return (the "E"
// and "F" of Puff's "(Em)" and "(F)" are 12 and 13), space, and the rest.
const isWhite = (code) => Number.isFinite(code) && /\s/u.test(String.fromCodePoint(code));
const WHITE = [0x20, 0x09, 0x0a, 0x0b, 0x0c, 0x0d, 0x85, 0xa0];
function spaceLetter(it, items, k, font) {
  const size = Math.abs(it.transform[3]) || 1;
  const scale = Math.hypot(it.transform[0], it.transform[1]) || 1;
  let room;
  if (!it.str.trim()) {
    const x = it.transform[4], y = it.transform[5];
    const next = items.slice(k + 1, k + 6).find(n => n.str && Math.abs(n.transform[5] - y) < 0.3 * size && n.transform[4] > x);
    if (!next) return ' ';
    room = (next.transform[4] - x) / it.str.length;
  } else {
    let rest = 0, spaces = 0;
    for (const ch of it.str) { if (ch === ' ') spaces++; else rest += font.width(ch.codePointAt(0)); }
    room = (it.width - (rest * scale) / 1000) / spaces;
  }
  let best = ' ', miss = Infinity;
  for (const code of WHITE) {
    const ch = font.letter(code);
    if (!ch || ch === ' ') continue;
    const w = (font.width(code) * scale) / 1000;
    const off = Math.abs(room - w);
    if (off <= Math.max(0.15 * w, 0.05 * size) && off < miss) { best = ch; miss = off; }
  }
  return best;
}

/**
 * For a document: a reader of its pages' text, (page, items) → items, opening
 * it in pdf-lib once and only if a page needs it. `bytes` is the file, or a
 * function that gets it (pdf.js's doc.getData). `OPS` is pdf.js's.
 */
export function documentReader(bytes, OPS) {
  let opened = null;
  const open = () => (opened ??= Promise.all([import('pdf-lib'), letters()]).then(async ([lib, table]) => ({
    lib, table,
    pdf: await lib.PDFDocument.load(typeof bytes === 'function' ? await bytes() : bytes, { ignoreEncryption: true, updateMetadata: false, throwOnInvalidObject: false }),
  })));
  const read = async (page, items) => {
    const scrambled = scrambledFonts(items);
    if (!scrambled.size) return items;
    try {
      const { lib, table, pdf } = await open();
      return readItems(items, fontsWithoutLetters(lib, pdf, page.pageNumber - 1, table), await drawnCodes(page, OPS, scrambled));
    } catch {
      return items;
    }
  };
  // Bold and italic for these pdf.js fonts (fontName) where the name says
  // nothing, it being only a subset tag: Map(fontName → { bold, italic }).
  read.faces = async (page, fontNames) => {
    const out = new Map();
    try {
      await page.getOperatorList();
      const bare = [...new Set(fontNames)].map(f => [f, page.commonObjs.has(f) ? String(page.commonObjs.get(f)?.name || '') : null])
        .filter(([, name]) => name !== null && /^(?:[A-Z]{6}\+)?$/.test(name));
      if (!bare.length) return out;
      const { lib, pdf } = await open();
      const faces = fontFaces(lib, pdf, page.pageNumber - 1);
      for (const [f, name] of bare) if (faces.has(name)) out.set(f, faces.get(name));
    } catch { /* plain, then */ }
    return out;
  };
  return read;
}

// The codes each of these pdf.js fonts drew on the page, in order, and its
// PDF name, from the page's operator list. Empty where it can't be had.
async function drawnCodes(page, OPS, fonts) {
  const names = new Map(), codes = new Map();
  if (!OPS) return { names, codes };
  try {
    const ops = await page.getOperatorList();
    let font = null;
    for (let i = 0; i < ops.fnArray.length; i++) {
      const fn = ops.fnArray[i];
      if (fn === OPS.setFont) font = ops.argsArray[i]?.[0];
      else if (fonts.has(font) && (fn === OPS.showText || fn === OPS.showSpacedText || fn === OPS.nextLineShowText || fn === OPS.nextLineSetSpacingShowText)) {
        const glyphs = ops.argsArray[i]?.at?.(-1) ?? ops.argsArray[i]?.[0];
        if (!Array.isArray(glyphs)) continue;
        const list = codes.get(font) || [];
        for (const g of glyphs) if (g && typeof g === 'object' && Number.isFinite(g.originalCharCode)) list.push(g.originalCharCode);
        codes.set(font, list);
      }
    }
    for (const f of fonts) {
      try { if (page.commonObjs.has(f)) names.set(f, String(page.commonObjs.get(f)?.name || '')); } catch { /* not loaded */ }
    }
  } catch { /* the text alone, then */ }
  return { names, codes };
}
