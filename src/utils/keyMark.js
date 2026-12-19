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
export const withoutKeyMark = (text) => String(text ?? '').replace(KEY_MARK, '').replace(/\s+,/g, ',');
