// A PDF page shown in another key.
//
// Cue reads where each chord is printed from the PDF's own text and draws it
// again, moved (pdfChordSpots.js), and hides the printed chord diagrams, which
// show the old key's shapes, finding them as pictures of a chord grid
// (pdfChordDiagrams.js). The chord panel shows the new shapes instead.
//
// Run: node scripts/pdfChordsCheck.mjs

import { chordSpots, transposePrinted, withoutSection } from '../src/utils/pdfChordSpots.js';
import { findGrid, findGrids, gridsInPaths, labelsOver, boxOnPage, readShape, nameShape, spellsShape, chordTables, alike, joined } from '../src/utils/pdfChordDiagrams.js';
import { shapesForName } from '../src/utils/chordLookup.js';
import { scrambledFonts, readItems, saysLetters } from '../src/utils/pdfGlyphText.js';
import { withChordSigns } from '../src/utils/musicSigns.js';
import { GLYPH_PRINTS } from '../src/data/glyphPrints.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  const g = JSON.stringify(got), w = JSON.stringify(want);
  if (g === w) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${g}\n      want: ${w}`);
}

// One text run of a page: size 10, each letter 6 wide.
const run = (str, x, y = 100) => ({ str, transform: [10, 0, 0, 10, x, y], width: str.length * 6, fontName: 'f' });
const names = (items) => chordSpots(items).map(s => s.text);

// ---- 1. Which printed text is a chord -------------------------------------
check('a row of chords', names([run('C    F    G7', 0)]), ['C', 'F', 'G7']);
check('a lyric with chords in brackets', names([run('[G]Over the [D7]river', 0)]), ['G', 'D7']);
check('a lyric that opens with a chord name is still a lyric', names([run('A long time ago', 0)]), []);
// "For original key (C#), capo first fret": a key named in a note, not a chord.
check('a key named in a note is not a chord', names([run('For original key (C#), capo first fret', 0)]), []);
check('...nor "key of (E)"', names([run('to play in the key of (E) capo 4', 0)]), []);
check('a chord after other words still is', names([run('the bare ne(G7)cessities', 0)]), ['G7']);

// Howard's bug: a row abbreviated "V1:" was skipped, so its chords stayed put.
check('"V1:" before a row of chords', names([run('V1: C   F   G7', 0)]), ['C', 'F', 'G7']);
check('"Verse 1:" before a row of chords', names([run('Verse 1:  Am  F', 0)]), ['Am', 'F']);
check('"Pre-Chorus:" before a row of chords', names([run('Pre-Chorus: Em C', 0)]), ['Em', 'C']);
check('"[Verse 2]" before a row of chords', names([run('[Verse 2] C G', 0)]), ['C', 'G']);
check('"V1:" before a lyric is not a row of chords', names([run('V1: I love you', 0)]), []);
check('a section name keeps every letter in its place', withoutSection('V1: C F'), '    C F');
check('a chord followed by a colon is not a section name', withoutSection('A: C G'), null);
// Howard's chart: a note in its own type, then bars and beat dots.
check('a row that opens with "(--tacet--)"',
  names([run('(--tacet--)', 0), run('|C . . . |Am . . . |C . . . |Am .', 70)]), ['C', 'Am', 'C', 'Am']);
check('the chord after "V1:" is drawn where it was printed',
  chordSpots([run('V1: C   F', 0)]).map(s => s.x), [24, 48]);

// Feliz Navidad: a row of chords that ends with a note in square brackets.
check('a row ending "[stop]"', names([run('F    G    C    F    G    C / [stop]', 0)]), ['F', 'G', 'C', 'F', 'G', 'C']);
check('"Intro:" with beats in parentheses and "C/ [stop]"',
  names([run('Intro:  F (1b)  G (1b)  C (2b)   F (1b)  G (1b)  C/ [stop]', 0)]), ['F', 'G', 'C', 'F', 'G', 'C']);
check('"[stop]" keeps the chords after it where they were printed',
  chordSpots([run('[stop] G', 0)]).map(s => [s.text, s.x]), [['G', 42]]);
check('a chord in brackets in a lyric is still a chord', names([run('[G]Over the [stop] river', 0)]), ['G']);

// Sheet music: the letter in a text font, its flat or sharp a sign from the
// notation program's own font, which was dropped (Bb read as B).
check('a flat from a music font', names([run('B', 0), run('\ue0b4', 6), run('C', 40)]), ['B♭', 'C']);
check('a sharp from a music font, then a raised ending',
  names([run('F', 0), run('\ue0b2', 6), run('C', 60), { ...run('7', 12, 104), transform: [7, 0, 0, 7, 12, 104] }]), ['F♯7', 'C']);
check('the standard music fonts\' signs', names([run('E', 0), run('\ue260', 6), run('G', 40), run('\ued62', 46)]), ['E♭', 'G♯']);
const raised = (str, x) => ({ ...run(str, x, 103), width: str.length * 6 });
check('a sharp fifth, its sign between the figures',
  names([run('A', 0), raised('7', 6), raised('\ue0b2', 12), raised('5', 18), run('D', 60)]), ['A7♯5', 'D']);
check('...typed as b and # for a chart', withChordSigns([run('B', 0), run('\ue0b4', 6)], { typed: true }).map(i => i.str), ['B', 'b']);
check('the same code away from a chord is left alone', withChordSigns([run('B', 0), run('\ue0b4', 60)])[1].str, '\ue0b4');
check('B flat up a tone is C', transposePrinted('B♭', 2), 'C');

// White Sandy Beach: the bass set small and in lower case, "F/c |F . . F/g".
check('"F/c" is a chord', names([run('Intro: F/c |F . . F/g |F', 0)]), ['F/c', 'F', 'F/g', 'F']);

// ---- 2. Moving a printed name --------------------------------------------
check('up a tone', transposePrinted('G7', 2, false), 'A7');
check('flats where the key wants them', transposePrinted('G', 3, true), 'Bb');
check('a printed flat glyph stays a glyph', transposePrinted('B♭7', 2, true), 'C7');
check('a slash bass moves too', transposePrinted('C/G', 2, false), 'D/A');
check('the rest is kept as printed', transposePrinted('Dmaj7', 2, false), 'Emaj7');
check('a lower-case bass moves and stays lower case', transposePrinted('F/c', 2, false), 'G/d');
check('...a flat one too', transposePrinted('F/bb', 2, false), 'G/c');

// ---- 3. Which pictures are chord diagrams ---------------------------------
// A picture drawn in black on white, RGBA.
function picture(w, h, draw) {
  const data = new Uint8ClampedArray(w * h * 4).fill(255);
  const ink = (x0, y0, x1, y1) => {
    for (let y = Math.max(0, y0); y < Math.min(h, y1); y++) {
      for (let x = Math.max(0, x0); x < Math.min(w, x1); x++) {
        const i = (y * w + x) * 4; data[i] = data[i + 1] = data[i + 2] = 0;
      }
    }
  };
  draw(ink);
  return { width: w, height: h, data };
}
// A ukulele grid: a name on top, 4 strings 12 apart, a nut and 5 frets 12 apart,
// and `dots` as [string, fret].
const diagram = (dots = [], strings = 4) => picture(20 + 12 * (strings - 1) + 20, 90, (ink) => {
  ink(26, 2, 34, 10);                                   // the name
  const left = 20, right = 20 + 12 * (strings - 1);
  ink(left, 18, right + 2, 21);                          // the nut
  for (let f = 1; f <= 5; f++) ink(left, 20 + 12 * f, right + 2, 21 + 12 * f);
  for (let s = 0; s < strings; s++) ink(left + 12 * s, 18, left + 12 * s + 2, 81);
  for (const [s, f] of dots) ink(left + 12 * s - 4, 20 + 12 * f - 9, left + 12 * s + 6, 20 + 12 * f - 1);
});

check('a ukulele chord diagram is a grid', !!findGrid(diagram([[3, 3]])), true);
check('with a dot on every string', !!findGrid(diagram([[0, 2], [1, 2], [2, 2], [3, 2]])), true);
check('a guitar diagram is a grid', !!findGrid(diagram([[1, 1]], 6)), true);
check('the whole drawing is hidden, name and all', findGrid(diagram([[3, 3]])), [20, 2, 62, 81]);
check('a blank picture is not', findGrid(picture(60, 90, () => {})), null);
check('a solid block is not', findGrid(picture(60, 90, ink => ink(10, 10, 50, 80))), null);
check('a ruled table of three columns is not',
  findGrid(picture(60, 90, (ink) => { for (const x of [10, 30, 50]) ink(x, 0, x + 2, 90); for (let y = 0; y < 90; y += 15) ink(10, y, 52, y + 2); })), null);
check('a photo-like scatter is not', findGrid(picture(60, 90, (ink) => {
  for (let k = 0; k < 400; k++) { const x = (k * 37) % 60, y = (k * 53) % 90; ink(x, y, x + 2, y + 2); }
})), null);

// Several diagrams in one picture: Farmers Market book 3 prints "C Am Dm G7" as
// one, and only the diagrams that were pictures of their own were hidden.
function strip(count, gapPx = 20) {
  const one = diagram([[3, 3]]);
  const w = one.width * count + gapPx * (count - 1);
  const data = new Uint8ClampedArray(w * one.height * 4).fill(255);
  for (let k = 0; k < count; k++) {
    for (let y = 0; y < one.height; y++) {
      data.set(one.data.subarray(y * one.width * 4, (y + 1) * one.width * 4), (y * w + k * (one.width + gapPx)) * 4);
    }
  }
  return { width: w, height: one.height, data };
}
check('four diagrams in one picture are four grids', findGrids(strip(4)).length, 4);
check('...each where it is drawn', findGrids(strip(2)).map(b => b[0]), [20, 116]);
check('one diagram alone is one grid', findGrids(diagram([[3, 3]])).length, 1);
check('a blank picture has none', findGrids(picture(60, 90, () => {})).length, 0);

// ---- Diagrams drawn with lines -------------------------------------------
// The 4th Peg Holiday Songbook draws small grids over its lyrics with lines:
// 4 strings 5.2 apart and 5 frets, a filled dot, an open-string circle.
const OPS = { save: 1, restore: 2, transform: 3, constructPath: 4, moveTo: 5, lineTo: 6, curveTo: 7, rectangle: 8, stroke: 9, fill: 10, endPath: 11, paintFormXObjectBegin: 12, paintFormXObjectEnd: 13 };
function drawnGrid(x, y, { strings = 4, gap = 5.2, frets = 5, fret = 5.2 } = {}) {
  const ops = [], c = [];
  const len = frets * fret;
  for (let k = 0; k < strings; k++) { ops.push(OPS.moveTo, OPS.lineTo); c.push(x + k * gap, y, x + k * gap, y + len); }
  for (let f = 0; f <= frets; f++) { ops.push(OPS.moveTo, OPS.lineTo); c.push(x, y + f * fret, x + (strings - 1) * gap, y + f * fret); }
  return { fnArray: [OPS.constructPath, OPS.stroke, OPS.constructPath, OPS.fill],
    argsArray: [[ops, c], null, [[OPS.moveTo, OPS.curveTo], [x + 2 * gap + 0.9, y + 7, x + 2 * gap + 0.9, y + 8, x + 2 * gap, y + 9, x + 2 * gap - 0.9, y + 8]], null] };
}
const join = (...lists) => ({ fnArray: lists.flatMap(l => l.fnArray), argsArray: lists.flatMap(l => l.argsArray) });
check('a grid drawn with lines is found', gridsInPaths(drawnGrid(84, 662), OPS).length, 1);
check('...covering its strings and frets', gridsInPaths(drawnGrid(84, 662), OPS)[0].map(v => Math.round(v)), [84, 662, 100, 688]);
check('two side by side are two', gridsInPaths(join(drawnGrid(84, 662), drawnGrid(120, 662)), OPS).length, 2);
check('a guitar grid drawn with lines', gridsInPaths(drawnGrid(84, 662, { strings: 6 }), OPS).length, 1);
check('a table ruled in three columns is not', gridsInPaths(drawnGrid(84, 662, { strings: 3 }), OPS).length, 0);
check('strings with only two frets across are not', gridsInPaths(drawnGrid(84, 662, { frets: 1, fret: 26 }), OPS).length, 0);
// The frets spelled under it ("0232") and the "3" of a grid at the third fret go
// with it; the chord name over it is the song's own and stays, to be moved.
const small = [84, 662, 100, 688];
check('the frets spelled under it', labelsOver(small, [run('0232', 83, 654)], { names: false }).length, 1);
check('the position number beside it', labelsOver(small, [run('3', 76, 678)], { names: false }).length, 1);
check('the chord name over it stays', labelsOver(small, [run('G', 84, 689)], { names: false }).length, 0);

// ---- Reading a diagram's shape --------------------------------------------
// April Come She Will (Doctor Uke) prints its chords only as pictures, so each
// is read and named, to be drawn again in the new key.
check('the dots of a diagram are read', readShape(diagram([[0, 2], [1, 2], [2, 2]]))?.frets, [2, 2, 2, 0]);
check('...a dot further down', readShape(diagram([[3, 3]]))?.frets, [0, 0, 0, 3]);
check('...no dots is all open', readShape(diagram([]))?.frets, [0, 0, 0, 0]);
check('a guitar diagram has six', readShape(diagram([[1, 1]], 6))?.frets.length, 6);
check('a blank picture has no shape', readShape(picture(60, 90, () => {})), null);
check('a shape in Cue\'s list is named from it', nameShape([2, 2, 2, 0]), 'D');
check('...the plainer of two names for one shape', nameShape([0, 0, 0, 0]), 'Am7');
check('a shape not in the list is named from its notes', nameShape([2, 2, 3, 0]), 'Dsus4');
check('...and another', nameShape([0, 0, 3, 3]), 'Gsus4');
check('a guitar shape', nameShape([-1, 3, 2, 0, 1, 0]), 'C');
check('a three-string shape has no name', nameShape([0, 0, 0]), null);
// Page 3 types "Dsus" and "A7sus", which mean sus4.
check('"Dsus" plays the Dsus4 shape', shapesForName('Dsus', 'ukulele_gcea', [], new Set())[0]?.frets, [0, 2, 3, 0]);
check('"A7sus" plays the A7sus4 shape', shapesForName('A7sus', 'ukulele_gcea', [], new Set())[0]?.frets, [0, 2, 0, 0]);

// ---- Text whose fonts don't say which letter is which ---------------------
// Richard G's pages in the Happy Ukulele Songbook (Hotel California) and Puff
// the Magic Dragon: Word embedded the fonts with no letter tables, so pdf.js
// passes on glyph numbers. Each glyph is known by its outline (fontGlyphs.js);
// here a made-up font numbered in first-use order stands in for one.
const cut = (letters, width = 500) => ({
  letter: (code) => letters[code] ?? null,
  width: () => width,
});
// "[F]oo bar": [=1 F=2 ]=3 o=4 space=5 b=6 a=7 r=8, and "C" as code 10, which
// pdf.js takes for a line break and passes on as a space.
const font = cut({ 1: '[', 2: 'F', 3: ']', 4: 'o', 5: ' ', 6: 'b', 7: 'a', 8: 'r', 10: 'C' });
const coded = (codes, x = 0, f = 'g1') => ({ str: String.fromCodePoint(...codes), transform: [10, 0, 0, 10, x, 100], width: codes.length * 5, fontName: f });
const scrambled = [coded([1, 2, 3, 4, 4, 5, 6, 7, 8])];
check('glyph numbers read as nonsense', [...scrambledFonts(scrambled)], ['g1']);
check('ordinary text does not', [...scrambledFonts([run('[G] Over the river', 0)])], []);
check('...nor curly quotes and dashes', [...scrambledFonts([run('“Don’t” – said', 0)])], []);
check('read through the font', readItems(scrambled, [font])[0].str, '[F]oo bar');
check('a run that reads already is left alone', readItems([run('[G] Over', 0), ...scrambled], [font])[0].str, '[G] Over');
check('the font is told apart by its widths',
  readItems(scrambled, [cut({ 1: 'x', 2: 'y', 3: 'z', 4: 'q', 5: ' ', 6: 'w', 7: 'v', 8: 'u' }, 900), font])[0].str, '[F]oo bar');
// "(C)": "(" =1, "C" = code 10, ")" = 3. pdf.js gives "(", then " " a point
// wide, then ")": the codes drawn say the space was the C.
const paren = cut({ 1: '(', 3: ')', 10: 'C', 5: ' ' });
const lost = [coded([1], 0), { ...coded([0x20], 5), width: 1 }, coded([3], 10)];
const readParen = readItems(lost, [paren], { codes: new Map([['g1', [1, 10, 3]]]) });
check('a letter pdf.js took for a space is read from the codes drawn', readParen.map(it => it.str).join(''), '(C)');
check('...and given its width, so "(C)" stays one word', readParen[1].width, 5);
check('a space pdf.js put in a gap stays a space',
  readItems([coded([1], 0), { ...coded([0x20], 5), width: 1 }, coded([3], 10)], [paren], { codes: new Map([['g1', [1, 3]]]) })[1].str, ' ');
check('the chord in it is found', names(readParen), ['C']);
check('the font of its own name is used', readItems(scrambled, [{ ...cut({}), name: 'X' }, { ...font, name: 'AAAACY+Comic' }], { names: new Map([['g1', 'AAAACY+Comic']]) })[0].str, '[F]oo bar');
check('letters are placed by their widths in the font',
  chordSpots([{ ...coded([1, 2, 3]), str: '[F]', width: 30, advances: [250, 500, 250] }]).map(s => [s.x, s.x1]), [[7.5, 30]]);
// Til There Was You in the Stormcloud Beatles book: macOS cut each font down
// and numbered it from "!", with a table saying each number is itself, so
// "[C] bells" reads '#$%!&\'(()'.
const bang = [{ str: '!"!!!!!!!!!!#$!!!!!!', transform: [12, 0, 0, 12, 80, 600], width: 60, fontName: 'g4' }];
check('a font numbered from "!" reads as nonsense', [...scrambledFonts(bang)], ['g4']);
check('...but not a lyric with marks in it', [...scrambledFonts([run('"Hey!" (3x) - 1, 2, 3, 4!', 0)])], []);
const ascii = (s) => new TextEncoder().encode(s);
check('a table saying each code is itself says nothing',
  saysLetters(ascii('1 begincodespacerange <00><FF> endcodespacerange 1 beginbfrange <21><41><0021> endbfrange')), false);
check('a real table says', saysLetters(ascii('1 beginbfrange <21><41><0041> endbfrange')), true);
check('...a single letter too', saysLetters(ascii('2 beginbfchar <21><0021> <22><0043> endbfchar')), true);
check('no table says nothing', saysLetters(null), false);
const bangFont = { ...cut({ 0x21: ' ', 0x22: 'C', 0x23: 'E', 0x24: 'm' }), name: 'AAAACK+', bold: true };
const readBang = readItems([{ ...bang[0], str: '!"!#$!"!#$' }], [bangFont], { names: new Map([['g4', 'AAAACK+']]) });
check('a font numbered from "!" is read through', readBang[0].str, ' C Em C Em');
check('...and is bold as its file says', readBang[0].bold, true);
check('a bold font\'s chord is drawn bold', chordSpots([{ ...run('C  Em', 0), bold: true }])[0].bold, true);
check('a font known by name with a table of its own is left alone',
  readItems([{ ...bang[0], fontName: 'g5' }], [bangFont], { names: new Map([['g5', 'Helvetica']]) })[0].str, bang[0].str);
check('the letter prints are there to read with', GLYPH_PRINTS.split('\n').length > 10000, true);

// ---- 4. Where a diagram is on the page ------------------------------------
// A 100x150 picture painted 50 wide and 75 tall at (300, 600).
check('a picture box maps onto the page, y up',
  boxOnPage([0, 0, 100, 150], 100, 150, [50, 0, 0, 75, 300, 600]), [300, 600, 350, 675]);
check('a part of the picture maps onto its part of the page',
  boxOnPage([20, 30, 60, 150], 100, 150, [50, 0, 0, 75, 300, 600]), [310, 600, 330, 660]);

// A name typed just above a diagram goes with it; a lyric line further up stays.
const box = [100, 600, 130, 640];
check('a name just above its diagram', labelsOver(box, [run('Bm', 108, 642)]).length, 1);
check('a lyric line further up is not', labelsOver(box, [run('G', 108, 660)]).length, 0);
check('a word wider than the diagram is not', labelsOver(box, [run('Strumming', 95, 642)]).length, 0);
check('a name in a row of names over the diagrams', labelsOver(box, [run('Fm    Bm    G7', 66, 642)]), [[102, 639.5, 114, 650.5]]);
check('a name with spaces after it', labelsOver(box, [run('Bm        ', 108, 642)]), [[108, 639.5, 120, 650.5]]);
check('a lyric over the diagrams is not split into names', labelsOver(box, [run('Bm is the way', 108, 642)]).length, 0);
// A picture drawn too oddly to read as a grid, the size of the diagrams in its
// row or column, is one of them; one cut in strips is joined first (the F of
// Octopus's Garden in the Stormcloud Beatles book, in three).
check('a picture the size of a diagram, in its row', alike([80, 644, 109, 680], [118, 644, 145, 681]), true);
check('...or its column', alike([481, 583, 526, 648], [481, 511, 524, 576]), true);
check('...but not a far one', alike([80, 644, 109, 680], [400, 644, 429, 680]), false);
check('...nor another size', alike([80, 644, 109, 680], [80, 500, 160, 600]), false);
check('strips laid edge to edge are one picture',
  joined([[481, 554, 524, 576], [481, 532, 524, 554], [481, 511, 524, 532]]), [[481, 511, 524, 576]]);
check('pictures apart stay apart', joined([[481, 554, 524, 576], [481, 500, 524, 540]]).length, 2);
check('a name beside another diagram is not', labelsOver(box, [run('C', 160, 642)]).length, 0);
check('an asterisk just under its diagram', labelsOver(box, [run('*', 112, 590)]).length, 1);
check('a fret number just under it', labelsOver(box, [run('3', 112, 592)]).length, 1);
check('a word under it is not', labelsOver(box, [run('Optional', 100, 590)]).length, 0);
check('an asterisk well below is not', labelsOver(box, [run('*', 112, 560)]).length, 0);

// ---- Columns that share a line --------------------------------------------
// A row of chords and, far to its right, a lyric: two columns, not one line.
check('a row of chords beside a lyric far off', names([run('G7   C', 0), run('Then how the reindeer loved him', 300)]), ['G7', 'C']);
// Rudolph's last row of chords, with the shape box beside it a little higher.
check('a row of chords beside a shape box set higher',
  names([run('G7  G7  C', 0), run('G#dim7 = 1 2 1 2', 90, 103)]), ['G7', 'G7', 'C']);
check('a superscript a little higher stays on its row', names([run('C  D#', 0), { ...run('7', 30, 104), transform: [6, 0, 0, 6, 30, 104] }]), ['C', 'D#7']);

check('a longer name may take half a narrow space after it',
  chordSpots([run('[C]', 0), run('bells', 22)])[0].limit, 20);
// ---- Shapes spelled out in type ------------------------------------------
check('"= 2 2 1 3" spells a shape', spellsShape('Dm7 = 2 2 1 3'), true);
check('...and a guitar\'s six', spellsShape('= X 5 7 5 6 5'), true);
check('...and run together', spellsShape('C = 0003'), true);
check('a row of numbers alone does not', spellsShape('1 2 3 4'), false);
check('nor a lyric with an equals sign', spellsShape('love = all you need'), false);
const spelled = [run('= 0 0 0 3', 60, 500), run('= 2 2 1 3', 60, 480), run('= 0 2 1 2', 60, 460)];
check('a frame around three spelled shapes is hidden',
  chordTables(spelled, [[40, 440, 160, 530], [0, 0, 612, 792]]), [[40, 440, 160, 530]]);
check('without a frame, the shapes and their names',
  chordTables([...spelled, run('C', 40, 500), run('Dm7', 30, 480), run('D7', 40, 460)]).length, 1);
check('two spelled shapes are not a table', chordTables(spelled.slice(0, 2)), []);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
