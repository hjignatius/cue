// A bracketed word that starts with a note letter is not a chord.
//
// Bracket charts often carry section labels in brackets: [Chorus], [Bridge],
// [Coda], [Fine], [Ending]. Each begins with A–G, so Cue took them for chords:
// the chord panel showed a "Chorus" tile, and transposing up 2 turned [Chorus]
// into [Dhorus] and [Bridge] into [C#ridge] (Howard, 2026-12-10).
//
// The test looks only at the letters straight after the root and its sharp or
// flat. In a chord they are suffix words (m, maj, min, sus, add, dim…); in
// "Chorus" they are "horus". Whatever follows those letters is not judged, so
// "Am x2", "G↓" and "Dm7(b5)" are still chords.
const SUFFIX_WORDS = /maj|min|mi|dim|aug|sus|add|alt|omit|no|m/g;

export function isBracketWord(name) {
  const m = String(name ?? '').trim().match(/^[A-G][#b]?([a-z]*)/);
  if (!m || !m[1]) return false;
  return m[1].replace(SUFFIX_WORDS, '') !== '';
}
