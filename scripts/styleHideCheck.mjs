// The Text panel with the style codes hidden: does an edit there land in the
// coded song without moving a chord, a color, or a line it did not touch?
//
// Mostly random edits, seeded, against songs that carry styling. Run:
//   node scripts/styleHideCheck.mjs
import { hideCodes, editHidden, spliceHidden, shownStyles, replaceAllHidden } from '../src/utils/styleHide.js';
import { styleRange } from '../src/utils/styleText.js';
import { isChordLine } from '../src/utils/visualImport.js';
import { convertToBrackets } from '../src/utils/chordStyle.js';
import { parseChordPro, styleSegments } from '../src/utils/chordPro.js';

let passed = 0, failed = 0;
const is = (name, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) passed++; else { failed++; if (failed < 12) console.log(`FAIL ${name}\n  got  ${JSON.stringify(got)}\n  want ${JSON.stringify(want)}`); }
};
const RED = '{c=#dc2626}';
const type = (text, at, str) => { const s = hideCodes(text); return editHidden(text, s.slice(0, at) + str + s.slice(at), at + str.length); };

// ---- What is shown ----
is('bold and color go', hideCodes(`**Hello** ${RED}dark{/c}ness`), 'Hello darkness');
is('chords come back over their words', hideCodes(`           G         C\n${RED}Hello{/c} darkness`), 'G     C\nHello darkness');
is('no codes, no change', hideCodes('G   C\nHello [G]there'), 'G   C\nHello [G]there');
is('a lone star stays', hideCodes('sing * softly'), 'sing * softly');
is('a lone color code stays', hideCodes(`${RED}Hello`), `${RED}Hello`);
is('strum marks stay', hideCodes('C* G* Am\nHello there you'), 'C* G* Am\nHello there you');
is('a star in a chord name stays', hideCodes('[G*]Hello [C*]there'), '[G*]Hello [C*]there');
is('comments and directives stay', hideCodes('# play *soft* here\n{title: *Star*}'), '# play *soft* here\n{title: *Star*}');
is('nested old colors', hideCodes(`${RED}a {c=#00f}b{/c} c{/c}`), 'a b c');
is('a styled heading keeps its codes in sight', hideCodes('**# Verse**\n**words**'), '**# Verse**\nwords');
is('styling across a heading steps over it', styleRange('one\n# Verse\ntwo', 'bold', null, 0, 15, true).text, '**one**\n# Verse\n**two**');
is('a style never splits a chord name', styleRange('[C]one two', 'bold', null, 1, 6, false).text, '[C]**one** two');
is('Windows line ends', hideCodes('**a**\r\nb'), 'a\nb');

// ---- What typing does ----
is('inside a color joins it', type(`${RED}Helo{/c} you`, 3, 'l'), `${RED}Hello{/c} you`);
is('finishing a word joins it', type(`${RED}Hell{/c} you`, 4, 'o'), `${RED}Hello{/c} you`);
is('the next word is plain', type(type(`${RED}Hello{/c}`, 5, ' '), 6, 'y'), `${RED}Hello{/c} y`);
is('typing a pair of stars styles', type(type('Hello', 0, '*'), 6, '*'), '*Hello*');
is('a corrected word keeps its color', editHidden(`${RED}teh{/c} end`, 'the end', 3), `${RED}the{/c} end`);
is('Enter splits a color in two', type(`${RED}ab{/c}`, 1, '\n'), `${RED}a{/c}\n${RED}b{/c}`);
is('joining lines', editHidden('**a**\n**b**', 'ab', 1), '**ab**');
is('deleting the color takes its codes', editHidden(`${RED}Hi{/c} you`, ' you', 0), ' you');
is('a space at the end of a chord row', hideCodes(type(`           G\n${RED}Hello{/c} you`, 1, ' ')), 'G \nHello you');
is('a chord added over a colored line', type(`           G\n${RED}Hello{/c} you`, 1, '     C'), `           G         C\n${RED}Hello{/c} you`);
is('a coded song pasted in stays as it was', editHidden('', `           G\n${RED}Hello{/c} you`), `           G\n${RED}Hello{/c} you`);
is('replace all through a code', replaceAllHidden(`He**llo** Hello`, 'Hello', 'Hey'), 'Hey Hey');
{
  const t = `${RED}Hello{/c} you`;
  is('a copied passage keeps its color', spliceHidden(t, 9, 9, '\nHello', shownStyles(`\n${RED}Hello{/c}`)), `${t}\n${RED}Hello{/c}`);
}

// ---- Random edits ----
let seed = 20261229;
const rnd = (n) => { // mulberry32
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) % n;
};
const pick = (a) => a[rnd(a.length)];
const WORDS = ['Hello', 'darkness', 'my', 'old', 'friend', 'yesterday', 'a', "don't", 'riders', 'sky,', '(ooh)', 'naïve'];
const CH = ['G', 'C', 'Am', 'F#m7', 'Bb', 'D/F#', 'Em'];
const lyric = () => Array.from({ length: 2 + rnd(6) }, () => pick(WORDS)).join(' ');
const chords = (n) => { let s = ''; while (s.length < n) s += ' '.repeat(rnd(7) + (s ? 1 : 0)) + pick(CH); return s; };
const inline = (l) => l.replace(/\S+/g, w => (rnd(3) ? w : `[${pick(CH)}]${w}`));
const song = () => {
  const over = rnd(3) > 0, out = [];
  for (let v = 0; v < 2 + rnd(3); v++) {
    out.push(pick(['# Verse', '[Chorus]', '', '{key: G}']));
    for (let l = 0; l < 1 + rnd(3); l++) { const w = lyric(); if (over) out.push(chords(w.length), w); else out.push(inline(w)); }
  }
  let text = out.join('\n');
  for (let k = 0; k < rnd(7); k++) {
    const a = rnd(text.length), res = styleRange(text, pick(['bold', 'italic', 'color']), pick(['#dc2626', '#2563eb']), a, a + 2 + rnd(30), true);
    if (res) text = res.text;
  }
  return text;
};
// What the Preview draws: every lyric character with its style, and the chords.
const drawn = (text) => parseChordPro(convertToBrackets(text)).map(l => (!l.segments ? l.type + (l.text ?? l.value ?? '')
  : styleSegments(l.segments).map(s => `<${s.chord ?? ''}>${s.styledRuns.map(r => [...r.text].map(c => `${c}${r.bold ? 'b' : ''}${r.italic ? 'i' : ''}${r.color ?? ''}`).join('|')).join('|')}`).join('')));
const words = (text) => parseChordPro(convertToBrackets(text)).map(l => (!l.segments ? null
  : styleSegments(l.segments).map(s => `<${s.chord ?? ''}>${s.styledRuns.map(r => r.text).join('')}`).join('').trimEnd()));   // spaces after the last word draw nothing

const inName = (s, i) => { const ls = s.lastIndexOf('\n', i - 1) + 1, l = s.slice(ls).split('\n')[0]; return [...l.matchAll(/\[[^\]]+\]/g)].some(m => i - ls >= m.index && i - ls < m.index + m[0].length); };
for (let n = 0; n < 1500; n++) {
  let text = song();
  // Seen through the hiding, the song reads the same: same words, same chords over them.
  is('shown song draws the same words and chords', words(hideCodes(text)), words(text));
  for (let k = 0; k < 6; k++) {
    const shown = hideCodes(text);
    const a = rnd(shown.length + 1), b = Math.min(shown.length, a + (rnd(2) ? 0 : rnd(12)));
    const put = pick(['', 'x', ' ', 'y', '\n', 'new words', 'G', 'two\nlines', 'Am  ', 'é']);
    const next = shown.slice(0, a) + put + shown.slice(b);
    const before = shownStyles(text);
    const after = editHidden(text, next, a + put.length);
    is(`what was typed is what is shown (${JSON.stringify(put)} at ${a}-${b})`, hideCodes(after), next);
    // Untouched lines, byte for byte. The chord row just above an edit may re-space.
    const A = text.split('\n'), B = after.split('\n');
    const top = Math.max(0, shown.slice(0, a).split('\n').length - 2), end = shown.slice(b).split('\n').length - 1;
    is('lines above untouched', B.slice(0, top), A.slice(0, top));
    is('lines below untouched', end ? B.slice(-end) : [], end ? A.slice(-end) : []);
    // Style of everything outside the edited lines' own reclassification.
    const now = shownStyles(after);
    let wrong = 0;
    const lineOf = (s, i) => s.slice(0, i).split('\n').length - 1;
    const L1 = lineOf(shown, a), L2 = lineOf(shown, b);
    for (let i = 0; i < shown.length; i++) {
      const j = i < a ? i : i >= b ? i + next.length - shown.length : -1;
      if (j < 0 || shown[i] === '\n') continue;
      if (inName(next, j) || inName(shown, i)) continue;   // a chord's name draws no style of its own
      const li = lineOf(next, j), line = next.split('\n')[li];
      if (lineOf(shown, i) >= L1 && lineOf(shown, i) <= L2 && B[li] === line && JSON.stringify(before[i]) !== JSON.stringify(now[j])) {
        // Style may only be dropped whole, from a line that can no longer carry it.
        if (hideCodes(`**${line}**`) !== line || /^(#|\[|\{)/.test(line)) continue;
      }
      if (JSON.stringify(before[i]) !== JSON.stringify(now[j])) wrong++;
    }
    is('no style moved', wrong, 0);
    // "F#m7Am" with no space between names no chord, so nothing says where it sits.
    const glued = next.split('\n').some(l => isChordLine(l) && l.split(/\s+/).some(t => /[A-G].*[A-G]/.test(t) && !t.includes('/')));
    if (!glued) is('the Preview agrees with the panel', words(after), words(next));
    text = after;
  }
  { const t = song().replace(/\s+$/, ''); is('any song pasted in draws the same', drawn(editHidden('', t)), drawn(t)); }
  if (n % 5 === 0) { // type and delete again: back where it began
    const t = song(), s = hideCodes(t), at = rnd(s.length + 1);
    const back = editHidden(editHidden(t, s.slice(0, at) + 'q' + s.slice(at), at + 1), s, at);
    is('type then delete draws the same song', drawn(back), drawn(t));
  }
}
console.log(`${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
