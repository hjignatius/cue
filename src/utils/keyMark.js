// A song's key in square brackets at the end of its title: "Desperado [G]",
// "Ghost Riders in the Sky [Am]" (the Cowboy Songs book, 2026-12-12), or a
// pasted ChordPro chart's "{t: Hey Jude [F]}". It is not a chord in the title,
// so the title is still a title; the key comes out of it into the song's key.
// Also before an article moved to the end, as in the Beatles book's "Hard
// Days Night [C], A".
//
// On its own here, not in songbook.js, so the editor can read it without
// loading the book reader.
export const KEY_MARK = /\s*\[\s*([A-G][#b♯♭]?m?)\s*\](?=\s*(?:,\s*(?:The|the|An|an|A|a))?\s*$)/;
// The same without the square brackets: "Annie's Song (C)", "Get Together - A",
// "I Left My Heart In San Francisco - in D".
export const KEY_LAST = /\s+(?:[-–—]\s+(?:in\s+)?([A-G][#b♯♭]?m?)|\(\s*([A-G][#b♯♭]?m?)\s*\))\s*$/;
// A key printed on its own by the chart: "Key: G" in the corner of the page,
// "Key of D minor" under the title (Rockin' Around the Christmas Tree in Chris's
// MobileSheets set, 2026-12-23). Not a key it was in elsewhere ("Original key:
// A"), nor one of two ("Key of C or G"), nor a "Key change".
const KEY_LINE = /\b[Kk](?:ey|EY)\s*(?:[:=]|of\b)\s*([A-G])([#b♯♭]?)\s*(minor|min|m|major|maj)?(?![\p{L}\p{N}#♯♭])/u;
const OTHER_KEY = /\b(?:original|orig|recorded|recording|capo|transposed?|or|to)\b/i;
export function printedKey(line) {
  const text = String(line ?? '');
  const m = !text.includes('[') && !OTHER_KEY.test(text) && KEY_LINE.exec(text);
  if (!m) return '';
  return m[1] + m[2].replace('♯', '#').replace('♭', 'b') + (/^m(?:in|inor)?$/.test(m[3] || '') ? 'm' : '');
}
export const withoutKeyLine = (line) => String(line ?? '').replace(KEY_LINE, '');
export const withoutKeyMark = (text) => String(text ?? '').replace(KEY_MARK, '').replace(/\s+,/g, ',');
