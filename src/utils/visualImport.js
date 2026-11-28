// Converts over-under (chords-above-lyrics) plain text to ChordPro inline format.
//
// Input (fixed-width monospace):
//   G           D          Em         C
//   Amazing grace, how sweet the sound
//
// Output (ChordPro):
//   [G]Amazing grace, [D]how sweet the [Em]sound the [C]sound

// Chord-name token pattern — liberal so it matches common shorthand.
// Quality order matters: maj/min must be tried before m so "maj7" doesn't
// partially match as "m" + unparsed "aj7". m(?:maj|M)? handles minor-major
// seventh chords like Gmmaj7 and GmMaj7. The (\([^)]+\))? group handles
// parenthesised alterations such as C7(b9) and Dm(add9). Alterations allow one
// or two accidentals (b{1,2}/#{1,2}) so double-flat/sharp chords like Gmbb5 and
// C##5 parse — the root stays single-accidental to avoid matching words (e.g.
// "ebb" is not an E-double-flat chord).
// The degree part is (?:[0-9]+[-+][0-9]+|[0-9]*): a plain degree, OR a degree
// with a jazz dash/plus alteration like "7-5"/"7+5". Requiring a digit before
// the dash keeps "A-7" (dash-minor), "F-150", "B-52" from matching as chords.
// aug/dim and the +/° symbols are also accepted AFTER the degree (A7aug, A7+)
// and as a bare quality (A°, A°7) — otherwise one such token turns its whole
// line to plain text, since chord-line detection needs every token to parse.
// The bass after a slash may be printed small, in lower case: "F/c", "F/g" in
// Farmers Market book 3. It is still the bass note, and moves with the chord.
const CHORD_TOKEN = /^[A-G][b#]?(maj|min|m(?:maj|M)?|M|dim|aug|sus|add|no|omit|°)?(?:[0-9]+[-+][0-9]+|[0-9]*)(sus[24]?|add[0-9]+|aug|dim|\+|b{1,2}[0-9]+|#{1,2}[0-9]+)?(\([^)]+\))?(\/[A-Ga-g][b#]?)?$/;

// A strumming/rhythm marker token has NO alphanumeric characters —
// covers Unicode arrows (↑↓), dashes, slashes, and other rhythm glyphs.
function isStrumToken(t) {
  return t.length > 0 && !/[a-zA-Z0-9]/.test(t);
}

// Performance / no-chord annotation tokens allowed on a chord line alongside
// real chord names. Only unambiguous musical markings — common English words
// like "stop", "break", "verse" are intentionally excluded to avoid treating
// lyric lines as chord lines.
const ANNOTATION_TOKEN = /^\(?(n\.?c\.?|no\s*chord|pause|stop|hold|tacet|vamp|sim\.?|cont\.?|[1-9]\d*\s*[xX]|[xX]\s*[1-9]\d*|[xX])\)?\.?$/i;

// Chord-name prefix — matches the chord portion at the very start of a token.
// Must mirror CHORD_TOKEN's quality ordering and include the parenthesised-
// alteration group so splitCompound treats C7(b9) as one token, not two.
export const CHORD_PREFIX = /^[A-G][b#]?(?:maj|min|m(?:maj|M)?|M|dim|aug|sus|add|no|omit|°)?(?:[0-9]+[-+][0-9]+|[0-9]*)(?:sus[24]?|add[0-9]+|aug|dim|\+|b{1,2}[0-9]+|#{1,2}[0-9]+)?(?:\([^)]+\))?(?:\/[A-Ga-g][b#]?)?/;

// Split a compound token into its constituent chord and non-chord parts.
// Handles "G↓", "G(4x)", "Gm7-Gm7/F", "↓G", etc.
// Works iteratively so tokens with multiple chords (e.g. "Gm7-Gm7/F") split fully.
function splitCompound(t) {
  const parts = [];
  let rem = t;
  while (rem.length > 0) {
    const cm = rem.match(CHORD_PREFIX);
    if (cm && cm[0].length > 0) {
      parts.push(cm[0]);
      rem = rem.slice(cm[0].length);
      continue;
    }
    // Non-chord sequence before next chord letter
    const sm = rem.match(/^[^A-G]+(?=[A-G])/);
    if (sm) {
      parts.push(sm[0]);
      rem = rem.slice(sm[0].length);
      continue;
    }
    // Trailing non-chord content with no upcoming chord
    parts.push(rem);
    break;
  }
  return parts.length ? parts : [t];
}

// A line of guitar/bass tablature: a string name, a bar line, and a run of
// dashes. Tab is MONOSPACE ART — the columns are the timing — and nothing in it
// is a chord to be found, transposed or re-spaced.
//
// It fools the chord test in a way that is worse than failing outright, because
// it only fools it SOMETIMES. "A|--------|" strips to a bare "A" once the
// trailing dashes and pipe go, so that line reads as a chord; "D|-----2---|"
// keeps a digit in the middle and does not. So a six-line tab block had two of
// its strings turned into chord lines and four left as text, which is both a
// pair of phantom chords in the song and a block rendered in two different
// styles down its own height.
//
// Four dashes is the test, not one: it has to catch real tab without catching a
// chord someone wrote as "A -" or "D - - -".
const TAB_LINE = /^\s*[A-Ga-g][#b]?\s*[|:]/;
export function isTabLine(line) {
  return TAB_LINE.test(line || '') && /-{4,}/.test(line);
}

// A performance note on a chord line, in parentheses, after any chord:
//   Dm↓                Am \\\\   (Trill for 5 beats)
//   G (Riff)         G (Riff)
// Space before the '(' is required, which is what keeps "G(4x)" a single chord
// token rather than a chord plus a note.
//
// A note may also OPEN the line, with the chords after it:
//   (--tacet--) |C  .  .  .  |Am  .  .  .
// Howard's chart: before, that whole row was skipped, chords and all. The rest
// of the line still has to be chords, so "(ooh) and I love her" stays a lyric,
// and a parenthesis on its own is still not a chord line.
//
// Each note is blanked to spaces rather than cut out, so the chords after it
// keep their columns. Returns the blanked line and the notes at their columns.
const NOTE_RE = /(^|\s)(\([^()]*\))/g;
function liftNotes(line) {
  const notes = [];
  const body = line.replace(NOTE_RE, (m, sp, note, offset) => {
    notes.push({ chord: note, pos: offset + sp.length });
    return sp + ' '.repeat(note.length);
  });
  return { body, notes };
}

export function isChordLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (isTabLine(trimmed)) return false;

  // The note is judged by its parentheses, not by its words, and the line counts
  // as chords only if everything BEFORE the note already did. Bare prose still
  // demotes the line: that is what keeps a lyric like "A    long time ago" —
  // which opens with a perfectly good chord name — out of the chord row. There is
  // no spacing rule that separates those two cases, so the marking has to be
  // explicit.
  const { body, notes } = liftNotes(trimmed);
  if (notes.length) return isChordLine(body);

  const tokens = trimmed.split(/\s+/);
  // Every token must be a chord, strum marker, annotation, or bare asterisk —
  // AND at least one real chord name must be present. This prevents standalone
  // annotation words (pause, stop, NC alone) from being treated as chord lines.
  let hasChord = false;
  const allValid = tokens.every(t => {
    const clean = t.replace(/\*/g, '');
    if (clean === '') return true;
    // Square brackets mean the line is already in ChordPro inline format — not a bare chord line.
    if (clean.includes('[') || clean.includes(']')) return false;
    if (CHORD_TOKEN.test(clean)) { hasChord = true; return true; }
    if (isStrumToken(clean)) return true;
    if (ANNOTATION_TOKEN.test(clean)) return true;
    // Handle compound tokens like "G↓", "G(4x)", "G(hold)" — split and re-validate each part
    const parts = splitCompound(clean);
    if (parts.length > 1) {
      let partHasChord = false;
      const partsOk = parts.every(p => {
        if (CHORD_TOKEN.test(p)) { partHasChord = true; return true; }
        if (isStrumToken(p)) return true;
        if (ANNOTATION_TOKEN.test(p)) return true;
        return false;
      });
      if (partsOk && partHasChord) { hasChord = true; return true; }
    }
    return false;
  });
  return allValid && hasChord;
}

export function extractChords(chordLine) {
  const chords = [];

  // Lift parenthesised notes out before tokenising, so each stays one thing at
  // one column instead of becoming "(Trill" "for" "5" "beats)". Same
  // liftNotes as isChordLine, so the two always agree.
  const { body, notes } = liftNotes(chordLine);

  for (const m of body.matchAll(/\S+/g)) {
    const clean = m[0].replace(/\*/g, '');
    if (!clean) continue; // bare * — skip
    // A whole no-chord / performance marker (N.C., NC, (nc), pause, tacet, x4…)
    // is kept verbatim — never split into letters. Otherwise "N.C." would lose
    // its "N." and survive as a bogus [C] chord.
    if (ANNOTATION_TOKEN.test(clean)) { chords.push({ chord: clean, pos: m.index }); continue; }
    const parts = splitCompound(clean);
    if (parts.length === 1) {
      chords.push({ chord: parts[0], pos: m.index });
    } else {
      const chordParts = parts.filter(p => CHORD_TOKEN.test(p));
      if (chordParts.length === 1 && parts.every(p => CHORD_TOKEN.test(p) || isStrumToken(p))) {
        // Single chord with strum decoration(s) (e.g. D↓): store the full token
        // as the chord name so the decoration appears in the chord row. Diagram
        // lookup strips the decoration via STRUM_SUFFIX in chordDetect.js.
        chords.push({ chord: clean, pos: m.index });
      } else {
        // Multiple chords in one token (e.g. Gm7-Gm7/F, G↓D↓C↓D↓): emit each
        // chord at its column offset. Non-ASCII strum indicators (↓↑ etc.) that
        // immediately follow a chord are merged into its name so they survive
        // into the ChordPro bracket and diagram lookup can strip them via STRUM_SUFFIX.
        // ASCII separators like "-" are excluded so "Gm7-Gm7/F" still splits cleanly.
        let offset = 0;
        let pi = 0;
        while (pi < parts.length) {
          const p = parts[pi];
          if (CHORD_TOKEN.test(p)) {
            let name = p;
            let decorLen = 0;
            while (pi + 1 < parts.length && /^[^\x00-\x7F]+$/.test(parts[pi + 1])) {
              name += parts[pi + 1];
              decorLen += parts[pi + 1].length;
              pi++;
            }
            chords.push({ chord: name, pos: m.index + offset });
            offset += p.length + decorLen;
          } else {
            offset += p.length;
          }
          pi++;
        }
      }
    }
  }
  if (notes.length) {
    chords.push(...notes);
    chords.sort((a, b) => a.pos - b.pos);
  }
  return chords;
}

// Styling markers — {c=#2563eb}, {/c}, {b}, {/b} — occupy columns in the text
// but render as nothing. A chord whose column lands INSIDE one splits it:
//
//   …gone{/c}   with a chord at that column becomes   …gone{[C]/c}
//
// and a split marker is no longer a marker, so its characters print. The colour
// stays open to the end of the line and "{/c}" appears in the Preview, which is
// exactly what Howard saw.
//
// Snapping to the marker's END keeps the marker whole and puts the chord just
// past it. That is the right side to land on: a closing marker sits at the end
// of the styled run, so the chord belongs after it, and an opening marker sits
// before the words, so after it is where the first syllable is.
// Both brace markers and the two-character bold marker. A single '*' is one
// character wide, so nothing can land inside it; '**' and '{…}' can be split.
const MARKER_SPAN = /\{[^{}]*\}|\*\*/g;

function snapOutOfMarker(line, pos) {
  for (const m of line.matchAll(MARKER_SPAN)) {
    const start = m.index;
    const end = start + m[0].length;
    if (pos > start && pos < end) return end;
  }
  return pos;
}

function mergeIntoLyricLine(chordLine, lyricLine) {
  const chords = extractChords(chordLine);
  if (chords.length === 0) return lyricLine;

  // Work right-to-left so earlier insertions don't shift later positions. Marker
  // spans are measured on the ORIGINAL line for the same reason: nothing to the
  // left of an insertion has moved yet.
  let lyric = lyricLine;
  for (let i = chords.length - 1; i >= 0; i--) {
    const { chord } = chords[i];
    const pos = snapOutOfMarker(lyricLine, chords[i].pos);
    // Pad lyric with spaces if the chord sits past the end of the lyric line.
    while (lyric.length < pos) lyric += ' ';
    lyric = lyric.slice(0, pos) + `[${chord}]` + lyric.slice(pos);
  }
  return lyric.trimEnd();
}

// Convert a bare over-lyrics chord line to a bracket-only ChordPro line.
//
// KEEPING THE COLUMNS IS THE WHOLE POINT. This used to join the chords with a
// single space — "Fm7     Bb7" came out "[Fm7] [Bb7]" — which throws away the one
// thing a chord-only line carries. On an intro or a turnaround there are no words,
// so the spacing IS the notation: it says where in the bar each chord falls. Four
// evenly-spaced lines came back with their gaps collapsed at random.
//
// Merging into an empty lyric does exactly the right thing already: it pads to
// each chord's original column. One implementation, and a bare chord line now
// converts identically whether it is followed by another chord line, a blank, or
// nothing at all.
function chordLineToBrackets(line) {
  const chords = extractChords(line);
  if (chords.length === 0) return line;
  // The gap AFTER each name, not the column the name starts at.
  //
  // Merging into an empty lyric records columns, which is right for a line with
  // words under it and wrong here: converting back writes the NAME into those
  // columns and then adds the gap again, so every switch between the formats
  // widened the line by the width of every chord on it. A line with no words has
  // no columns to be absolute about — the space between two chords IS the gap
  // between them, and recorded that way the line survives any number of switches
  // byte for byte.
  let out = '';
  let end = 0;   // column just past the previous chord name
  for (const { chord, pos } of chords) {
    if (out) out += ' '.repeat(Math.max(1, pos - end));
    out += `[${chord}]`;
    end = pos + chord.length;
  }
  return out;
}

// Returns { converted: string, wasConverted: boolean }
// A line that is only "[Something]" where Something is not a chord: the section
// markers songs downloaded from the web are written with — [Verse 1], [Chorus],
// [Instrumental], [Outro]. Returns the label, or null.
//
// isChordLine is the arbiter rather than a list of section words: it already
// knows G, Bm and C/G are chords and that Chorus and Verse 1 are not. "[G]" on
// its own stays a chord, which is the case this must not break.
export function sectionLabelOf(line) {
  const m = (line || '').trim().match(/^\[([^\]]+)\]$/);
  if (!m || isChordLine(m[1])) return null;
  return m[1].trim();
}

export function convertVisualToChordPro(raw) {
  const norm = raw.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  const lines = norm.split('\n');
  const out = [];
  // SOURCE OFFSET PER OUTPUT CHARACTER, so a caller holding a position in the
  // CONVERTED text can find the character it came from in the original.
  //
  // WHY THIS EXISTS: the editor's Preview renders from the converted text and
  // labels each lyric run with its offset there. In brackets that offset is also
  // the offset in the real song, because converting a bracketed song changes
  // nothing — which is the only reason styling from the Preview ever worked. In
  // over-lyrics the two strings are different lengths and different shapes: the
  // chord lines are gone and [C] markers have appeared. Every offset after the
  // first chord line pointed at an earlier character than the user picked, so
  // selecting a word coloured something above and to the left of it.
  //
  // Null when the input had CR line endings: the normalisation above changes
  // lengths, so the map would describe a string the caller does not hold. Every
  // caller must treat null as "cannot map" rather than guessing.
  const mappable = norm === raw;
  const map = [];
  const lineStart = [];
  { let idx = 0; for (const ln of lines) { lineStart.push(idx); idx += ln.length + 1; } }
  // Record one emitted line's worth of source offsets. Three shapes, and each
  // needed its own rule before the map came out monotonic — which it must be,
  // or a selection's start can map after its end.
  //
  //   passthrough  the line is copied verbatim, brackets and all, so the mapping
  //                is the identity. A '[' here is a source character, not a
  //                marker this conversion invented.
  //   merged       chord line + lyric line become one. The lyric characters map
  //                to themselves; an inserted [Chord] marker maps to the lyric
  //                character it sits in FRONT of, so selecting across a chord
  //                boundary still lands on the right letters.
  //   chord-only   no lyrics to point at. Walks the source chord line so the
  //                positions still climb, and nothing selects it anyway.
  let lastEnd = -1;   // source offset of the newline that ended the last emitted line
  const note = (emitted, kind, at, srcLen) => {
    if (!mappable) return;
    if (map.length) map.push(lastEnd);
    let k = 0;
    for (const ch of emitted) {
      if (kind === 'merged') {
        if (ch === '[') { inMarker = true; map.push(at + k); continue; }
        if (inMarker) { if (ch === ']') inMarker = false; map.push(at + k); continue; }
        map.push(at + k); k++;
      } else if (kind === 'chord-only') {
        map.push(at + Math.min(k, srcLen)); k++;
      } else {
        map.push(at + k); k++;
      }
    }
    lastEnd = at + srcLen;
  };
  let inMarker = false;
  let changed = false;
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const next = lines[i + 1];

    // `next.trim()` matters: a BLANK line is not a lyric. Without that test a
    // chord line followed by an empty line was merged into it and the blank was
    // swallowed, silently closing up the gap between two sections. It also made
    // the last chord line of a song behave differently from every other one,
    // because a trailing newline leaves an empty final line — which is how Howard
    // ended up with four identical lines rendering with three different gaps.
    // `sectionLabelOf(next)`: a chord line followed by "[Outro]" must NOT swallow
    // it as its lyrics. It looks like one — non-empty, not a chord line — and
    // merging turned a section heading into the words under a chord, which is
    // how the Outro label went missing from a song that plainly had one.
    if (isChordLine(line) && next !== undefined && next.trim() !== '' && !isChordLine(next) && !sectionLabelOf(next)) {
      // Chord line immediately before a lyric — merge chord positions into lyric.
      const merged = mergeIntoLyricLine(line, next);
      out.push(merged);
      note(merged, 'merged', lineStart[i + 1], lines[i + 1].length);
      changed = true;
      i += 2;
    } else if (isChordLine(line)) {
      // Chord-only line NOT immediately before a lyric (followed by another chord
      // line, or at end of song). Emit as a bracket-only ChordPro line so
      // parseChordPro doesn't misclassify it as lyrics.
      const only = chordLineToBrackets(line);
      out.push(only);
      note(only, 'chord-only', lineStart[i], line.length);
      changed = true;
      i++;
    } else {
      out.push(line);
      note(line, 'passthrough', lineStart[i], line.length);
      i++;
    }
  }

  return { converted: out.join('\n'), wasConverted: changed, map: mappable ? map : null };
}
