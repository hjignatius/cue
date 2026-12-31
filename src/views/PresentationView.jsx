import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Pencil, Radio, Settings as SettingsIcon } from 'lucide-react';
import { useBand, whyNotLeading } from '../lib/bandSync.js';
import { getShareTokens } from '../lib/cloud.js';
import { useAuth } from '../context/AuthContext.jsx';
import { anchorsOf, placeAt, topOf, songIndexFor, speedOf, strayed, messageClock, holdFor, stretched, leaderMoved, seesWhole, PDF_LINE } from '../utils/bandPosition.js';
import PresentControls, { PRESENT_CONTROL_IDLE_OPACITY, PRESENT_CONTROL_EDGE_MARGIN } from '../components/PresentControls.jsx';
import { panelMetrics, panelGlyph } from '../utils/presentPanelSize.js';
import RoundButton, { ROUND_FILL_NIGHT, ROUND_FILL_DAY, MIN_TOUCH_TARGET, GLASS } from '../components/RoundButton.jsx';
import ResizeHandle from '../components/ResizeHandle.jsx';
import { useResizePanel } from '../hooks/useResizePanel.js';
import AnnotationCanvas from '../components/AnnotationCanvas.jsx';
import { useYouTube } from '../context/YouTubeContext.jsx';
import { youtubeEmbedUrl } from '../utils/youtubeEmbed.js';
import { parseChordPro, attachSectionLabels, expandSections, styleSegments, lineHasLyrics } from '../utils/chordPro.js';
import { transposeText, semitonesBetween, flatsForKey, spellingKey, displaySemitones, capoFrets } from '../utils/transpose.js';
import { convertToBrackets } from '../utils/chordStyle.js';
import ChordDiagram from '../components/ChordDiagram.jsx';
import { resolveChordShape } from '../utils/chordLookup.js';
import { getActiveTuning } from '../data/chordLibraries.js';
import { loadCustomChords, loadHiddenChords } from '../utils/chordStorage.js';
import { readableChordColor } from '../utils/chordColor.js';
import SongChordPanel from '../components/SongChordPanel.jsx';
import { songHasChords, chordPanelOpen } from '../utils/chordPanelOpen.js';
import PdfSongView from '../components/PdfSongView.jsx';
import PdfPageStack from '../components/PdfPageStack.jsx';
import { chordListText } from '../utils/pdfChordPaint.js';
import PresentSettings from '../components/PresentSettings.jsx';
import { beatsPerBar } from '../utils/timeSig.js';
import { playMetronome, stopMetronome } from '../utils/metronome.js';
import { wrapUnits, continuationIndent } from '../utils/lineWrap.js';
import PdfAnnotationCanvas from '../components/PdfAnnotationCanvas.jsx';
import { usePrefs, PRESENT_NO_FADE } from '../context/PrefsContext.jsx';
import { useIsNarrow } from '../hooks/useIsNarrow.js';
import { isPdfSong } from '../utils/songType.js';
import { pdfTurn } from '../utils/pdfTurn.js';
import { bandsIn, nextStop, previousStop, pageStart, marksIn, makeRoom, clearRoom } from '../utils/pdfStops.js';
import { songBodyWidthChars, songHeaderWidthChars } from '../utils/songWidth.js';
import { mmss } from '../utils/duration.js';

// Parse "3:30" or "210" → seconds
function parseDuration(dur) {
  if (!dur) return 0;
  const s = String(dur);
  if (s.includes(':')) {
    const [m, sec] = s.split(':').map(Number);
    return (m || 0) * 60 + (sec || 0);
  }
  return Number(s) || 0;
}

// Seconds → "M:SS" (mirrors the editor's DurationStepper formatting) so a speed
// baked into the song reads as a normal duration everywhere else.

// Render pre-parsed styled runs. Repeat markers keep the accent color; other
// runs apply the user's bold/italic/color. Chords render separately (unchanged).
function StyledRuns({ runs, accentColor }) {
  return (runs || []).map((r, i) =>
    r.marker
      ? <span key={i} className="font-bold" style={{ color: accentColor }}>{r.text}</span>
      : <span key={i} style={{ fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? 'italic' : undefined, color: r.color || undefined }}>{r.text}</span>
  );
}

function SongBody({ text, semitones, useFlats, fontPx, dark, chordColor, chordLabelScale = 0, displayMode = 'over', embed = false, instrument = 'none', chordPrefs = {}, condensed = false }) {
  const transposed = transposeText(convertToBrackets(text), semitones, useFlats);
  const parsed = parseChordPro(transposed);
  // Condensed songs render verbatim — skip section-reference expansion.
  const lines = attachSectionLabels(condensed ? parsed : expandSections(parsed));
  const lyricColor = dark ? '#f3f4f6' : '#1f2937';
  const labelColor = dark ? '#818cf8' : '#4f46e5';
  const chordPx = fontPx * 0.85 * (1 + chordLabelScale / 100);
  // Imbed (chords as diagrams) — over-lyrics only, needs an instrument. Diagrams
  // scale with the Present font; the band keeps lyric baselines aligned.
  const diagrams = embed && displayMode === 'over' && instrument !== 'none';
  // Two independent sizes, which is the whole point. The CHART tracks the song's
  // text size, so a diagram stays in proportion to the words under it as you press
  // A+/A−. The LETTERS above it track "Chord label size", so they can be made
  // readable from a stand without the charts growing to match.
  const diagScale = Math.max(0.4, fontPx / 20);
  const diagNameScale = 1 + chordLabelScale / 100;
  const diagBand = 76 * diagScale;
  // Same resolver as the chord panel / PDF — honors custom shapes and the song's
  // chosen voicing (chordPrefs), not just built-ins.
  const chordSources = useMemo(() => ({
    custom: loadCustomChords(instrument),
    hidden: new Set(loadHiddenChords(instrument)),
  }), [instrument]);
  const shapeFor = (name) => resolveChordShape(name, chordPrefs, instrument, chordSources.custom, chordSources.hidden)?.frets || null;

  return (
    <div className="font-mono" style={{ color: lyricColor }}>
      {lines.map((line, i) => {
        const label = line.label ? (
          <div
            key={`lbl-${i}`}
            className="font-sans font-bold uppercase tracking-widest"
            style={{ color: labelColor, fontSize: fontPx, marginTop: i === 0 ? 0 : fontPx, marginBottom: fontPx * 0.25 }}
          >
            {line.label}
          </div>
        ) : null;

        if (line.type === 'directive') return label ? <div key={i} data-line={i}>{label}</div> : null;
        if (line.type === 'empty') return <div key={i} data-line={i}>{label}<div style={{ height: fontPx * 0.8 }} /></div>;

        if (line.type === 'chords') {
          if (displayMode === 'brackets') {
            return (
              <div key={i} data-line={i}>
                {label}
                <div className="leading-relaxed" style={{ fontSize: fontPx, marginBottom: fontPx * 0.2, paddingLeft: continuationIndent(fontPx), textIndent: -continuationIndent(fontPx) }}>
                  {styleSegments(line.segments).map((seg, j) => (
                    <span key={j}>
                      {seg.chord && (
                        <span data-chord={seg.chord} className="font-bold" style={{ color: chordColor }}>[{seg.chord}]</span>
                      )}
                      {seg.text ? <StyledRuns runs={seg.styledRuns} accentColor={chordColor} /> : null}
                    </span>
                  ))}
                </div>
              </div>
            );
          }
          return (
            <div key={i} data-line={i}>
              {label}
              {/* Two levels: the outer row wraps BETWEEN units, the inner row
                  never wraps. A unit is a run that must stay together — which is
                  how "won[G]derful" survives a wrap that used to split it, since
                  a chord position is not a word boundary. */}
              {/* Hanging indent: the row is padded, the first unit pulls back out
                  by the same amount. So line 1 starts flush and every wrapped
                  continuation is indented — otherwise a wrapped remainder reads
                  as a new lyric line, which is easy to do mid-song. */}
              <div className="flex flex-wrap" style={{ marginBottom: fontPx * 0.2, paddingLeft: continuationIndent(fontPx) }}>
                {(() => { const segs = styleSegments(line.segments); const hasLyrics = lineHasLyrics(segs); return (<>
                {wrapUnits(segs).map((unit, u) => (
                <div key={u} className="flex" style={u === 0 ? { marginLeft: -continuationIndent(fontPx) } : undefined}>
                {unit.map((seg, j) => {
                  const frets = diagrams && seg.chord ? shapeFor(seg.chord) : null;
                  return (
                    <div key={j} className="flex flex-col" style={{ whiteSpace: 'pre' }}>
                      {frets ? (
                        <div className="flex items-end shrink-0" style={{ minHeight: diagBand }}>
                          <ChordDiagram chord={{ name: seg.chord, frets }} scale={diagScale} nameScale={diagNameScale} theme={dark ? 'dark' : 'light'} chordColor={chordColor} />
                        </div>
                      ) : diagrams ? (
                        // Imbed on but no shape → keep the name, in a matching band.
                        <span data-chord={seg.chord || undefined} className="font-bold self-end pb-0.5" style={{ color: chordColor, fontSize: chordPx, minHeight: diagBand, display: 'flex', alignItems: 'flex-end' }}>
                          {seg.chord ? seg.chord + ' ' : ' '}
                        </span>
                      ) : (
                        <span data-chord={seg.chord || undefined} className="font-bold leading-tight" style={{ color: chordColor, fontSize: chordPx, height: chordPx * 1.2 }}>
                          {seg.chord ? seg.chord + ' ' : ' '}
                        </span>
                      )}
                      {/* No words under these chords — an intro, a turnaround, a
                          solo — so no empty row to reserve for them. Drawing it
                          made a chord sequence twice as tall as it needed to be. */}
                      {hasLyrics && (
                        <span className="leading-snug" style={{ fontSize: fontPx }}>
                          {seg.text ? <StyledRuns runs={seg.styledRuns} accentColor={chordColor} /> : ' '}
                        </span>
                      )}
                    </div>
                  );
                })}
                </div>
                ))}
                </>); })()}
              </div>
            </div>
          );
        }

        return (
          <div key={i} data-line={i}>
            {label}
            <div className="leading-snug" style={{ fontSize: fontPx, marginBottom: fontPx * 0.2, whiteSpace: 'pre-wrap' }}>
              <StyledRuns runs={styleSegments(line.segments)[0]?.styledRuns} accentColor={chordColor} />
            </div>
          </div>
        );
      })}
    </div>
  );
}

// Tap-vs-drag for the chord peek. 8px matches the drag threshold the floating
// panel already uses; the time bound rejects a slow drag that ends near where it
// started, which distance alone lets through.
const TAP_SLOP = 8;
// The blank space under a chart's last line in Present (pb-32 and py-6), less a
// little, so the last line itself is always on screen.
const BELOW_LAST_LINE_PX = 148;
// How long a ◀/▶ press waits for a Full Page PDF to open before moving on anyway.
const PDF_OPEN_WAIT_MS = 2000;
const TAP_MS   = 500;
// How long a peeked shape stays up with no further input.
//
// Erring long is deliberate, because the two failure modes do not cost the same.
// Vanishing early makes you tap again in the middle of a song; lingering costs
// nothing at all — it sits in a corner that covers no lyrics and is
// pointer-events-none, so it cannot even be tapped by accident. A tap anywhere
// that isn't a chord clears it at once, so this timer is the backstop rather
// than the usual way it goes away.
const CHORD_PEEK_MS = 5000;
// Gap between the tapped chord and the shape shown above it.
const PEEK_GAP = 10;

const MIN_FONT = 14;
// 14→34 in steps of 2 is exactly 10 A+ presses. The ceiling is set by geometry,
// not taste: the lyrics column is a fixed LYRIC_TARGET_CHARS wide, so its pixel
// width grows with the font. Past ~34px it squeezes the chord panel off-screen
// and the row starts scrolling sideways. A stored size above the ceiling is
// clamped down on load (see fontPx below), so lowering this cannot strand anyone.
const MAX_FONT = 34;
const FONT_STEP = 2;
const DEFAULT_FONT = 28;
// Present-mode lyric font size persists across sessions (survives exiting to the
// editor / setlist and returning, which unmounts and remounts this view).
const FONT_KEY = 'cue:present_font_px';
// Assumed base duration for songs with no duration set. Auto-scroll paces as if
// the song were this long, and F/S fine-tune from here, so the speed buttons and
// the Save-speed control work even before a real duration exists — one Save bakes
// the tuned value in. 3:30 is a reasonable mid-length song.
const DEFAULT_DURATION_SEC = 210; // 3:30

// Auto-scroll speed multiplier, adjusted by the F/S buttons (F faster, S slower).
// Applied on top of the duration-derived (or fallback) rate, so the base pacing
// is preserved and this just scales it. Each press is an even ±10% proportional
// step (geometric), so the change reads the same on short and long songs and the
// per-press amount is predictable rather than a guess. 1 is the neutral default;
// the Save-speed control bakes the current multiplier into the song's duration.
const SPEED_STEP = 1.20;   // one F/S press = ×/÷ 1.20  (≈ ±20%) — a noticeable swing
const MIN_SPEED  = 0.25;
const MAX_SPEED  = 4;

// Pedal-paging glide duration is a user setting (pageGlideMs, 0–2000). 0 pages
// instantly; any positive value glides over that many ms with an ease-out curve.
const DEFAULT_SPEED = 1;
// Keep the multiplier off binary-float cruft so ×1.05 then ÷1.05 lands back on 1.
const roundMult = (m) => Math.round(m * 1000) / 1000;
// Chord-panel size buttons and Present's action buttons share one size: the
// adjustment/utility tier, smaller than PresentControls' 64px primary controls
// but still a full MIN_TOUCH_TARGET, so RoundButton adds no padding. (The chord
// buttons were 32 visual / 44 hit; enlarged to fill the 44 hit box.)
export const CHORD_SIZE_BUTTON_SIZE = 44;
// Present's Exit button. The other tools now live in the floating panel at
// PRESENT_CONTROL_BUTTON_SIZE; only Exit stays pinned in the corner.
export const PRESENT_ACTION_BUTTON_SIZE = 44;

// When Cue runs as an installed app (Home Screen / Add to Dock), the OS draws
// window controls over the top-left of the content — macOS traffic lights, or
// iPad Stage Manager's controls — which collide with the top action button. Push
// the left gutter down to clear them. A normal browser tab has its own chrome
// and needs no offset, so this only applies in standalone display mode.
const IS_STANDALONE = typeof window !== 'undefined' &&
  ((window.matchMedia && window.matchMedia('(display-mode: standalone)').matches) ||
   window.navigator?.standalone === true);
// Clears macOS traffic lights (~y 12–28) and the iPad Stage Manager control with
// margin to spare; falls back to the normal edge margin in a browser tab.
const GUTTER_TOP = IS_STANDALONE ? 56 : PRESENT_CONTROL_EDGE_MARGIN;
// Floor for Exit once it is riding the title line. Lower than the usual edge
// margin because at the smallest lyric font the title's own centre is only 36px
// down, and clamping to 16 would lose the alignment for the sake of 2px.
const EXIT_MIN_TOP = 8;
// Slack left when scaling type to fit the stage, as a FRACTION of the width.
//
// An over-lyrics line is laid out as one box per chord column — fourteen of them
// in the case this was measured on — and the browser rounds each box up a
// fraction. That error accumulates with the column count, so the rendered line
// came to 739px where summing the exact character widths predicted 732.8. A flat
// few pixels cannot cover it: a chord-dense line has more columns per pixel and
// so accumulates more.
//
// 3% covers the measured case with room to spare and costs 3% of font size,
// which is under a third of one A−/A+ step. The floor matters only for a very
// narrow stage.
const FIT_SLACK_FRACTION = 0.03;
const FIT_SLACK_MIN = 4;

// Artist line height, as a multiple of fontPx. The artist sits in the lyric flow
// (inside contentWrapRef), so this IS the amount v1 annotations must be pushed
// down by — see ANNOTATION_LAYOUT_VERSION. Styling the line and computing the
// offset from one constant is what keeps the two from drifting apart.
const ARTIST_LINE_HEIGHT = 1.5;
// Key/BPM size relative to fontPx: clearly below the title, close to the artist.
//
// The ceiling is not taste, it is geometry. The block is absolutely positioned so
// it contributes no flow height — that is what keeps it from moving the lyrics and
// breaking annotation coordinates — but it also means nothing pushes the lyrics
// down to make room for it. It therefore has to fit inside the info block's own
// height plus its bottom margin (now fontPx·24/DEFAULT_FONT — proportional, so
// annotation coordinates scale uniformly; = 24px at the default size, and larger
// at bigger fonts, so the tight case has more room than before, not less). A song
// with an artist donates ~1.5x fontPx of that room; a song with a title and NO
// artist donates none, and that is the constraining case (at fontPx 34: ~57px
// title + ~29px margin, block is 2 x fontPx x 1.5 x SCALE tall).
//
// Measured ceiling was 0.795 against the OLD fixed 24px margin; the proportional
// margin only adds room at large fonts, so 0.75 stays safely below it.
const KEY_BPM_SCALE = 0.75;
// Horizontal room reserved for the Key/BPM block so a long title cannot run under
// it. In px at the current font; ~10 monospace characters.
const KEY_BPM_RESERVE_EM = 6;
// Vertical padding above and below the size strip.
const CHORD_STRIP_PAD_Y = 4;
// Extra clearance above the chord size strip in an installed app. The shell's
// .ios-glass-inset lifts the whole view clear of the iOS scroll edge effect, but
// the lyrics then begin at the scroller's own py-6 — 24px further down — while
// the chord panel is pinned to the top of the content box. So the strip still
// caught the bottom of the band by about 1mm on device, which is ~5-6px there.
//
// Applied in JS rather than as a class under the media query, because the strip
// sets paddingTop inline and an inline style beats a class.
const CHORD_STRIP_EXTRA_TOP = IS_STANDALONE ? 6 : 0;
// The strip's height is fully determined by its contents: RoundButton pads the
// 32px circle out to MIN_TOUCH_TARGET, plus this strip's own padding. Derived —
// not a hardcoded 48 — so the resize target's top edge cannot drift away from the
// strip if CHORD_SIZE_BUTTON_SIZE or the padding changes. The same constant sets
// the strip's real padding below, so the two cannot disagree.
const CHORD_STRIP_H = Math.max(CHORD_SIZE_BUTTON_SIZE, MIN_TOUCH_TARGET) + CHORD_STRIP_PAD_Y * 2 + CHORD_STRIP_EXTRA_TOP;

// Present mode targets a canonical monospace line width: the lyrics column is
// sized to hold this many characters at the current font size, independent of
// the chord shapes panel. Tune LYRIC_TARGET_CHARS to taste.
const LYRIC_TARGET_CHARS = 65;
// Floor for the measured per-song width. A song of one-word lines would otherwise
// ask for a column a few characters wide — technically correct, unreadable, and
// it leaves nowhere for a section label to sit.
const LYRIC_MIN_CHARS = 20;
// Horizontal padding of the scroll area inside the lyrics column (scrollRef uses
// md:px-12 = 48px per side; the wide layout is always ≥1024px so md: is active).
const LYRIC_COL_PADDING = 96;
// The same padding below Tailwind's md breakpoint, where the lyric scroller is
// pl-14 pr-6 (56 + 24) instead of px-12 (48 + 48). Mirrors the className on that
// element — change one and you must change the other, or the fit scale below
// drifts by a character.
const LYRIC_COL_PADDING_SM = 80;
const MD_BREAKPOINT = 768;
// Narrowest lyric TEXT column (padding already removed) worth splitting the stage
// for — about 38 characters at the minimum font size. Below this the chord panel
// has eaten so much of the screen that shrinking the type to fit would land under
// MIN_FONT and re-wrap anyway, for a column too narrow to read: a phone in
// portrait leaves ~100px beside a 208px panel. There the panel goes back to
// floating over full-width lyrics, which you can at least scroll out from under.
const MIN_LYRIC_TEXT_W = 320;
// Font stack matching SongBody's `font-mono` (Tailwind), used to measure the
// monospace advance width so the column width tracks the real glyph metrics.
const MONO_FONT_STACK = 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

// Pixel width of a lyrics column that holds LYRIC_TARGET_CHARS monospace chars at
// the given font size, plus the scroll padding. Measured via canvas; falls back
// to the ~0.6em monospace advance if measurement is unavailable.
// Width of `chars` monospace characters at `fontPx`, with no padding and no
// rounding — the raw number the glyphs need.
//
// fitScale must divide by THIS, not by lyricColumnWidth(). That one ceils the
// character count to a whole number and adds the column padding, and scaling
// from a padded, rounded figure left the type a hair too large for the column it
// was supposed to fit: the song still wrapped, and did so at some base sizes and
// not others, which made it look like the cap had not been lifted at all.
function lyricTextWidth(fontPx, chars) {
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${fontPx}px ${MONO_FONT_STACK}`;
    const advance = ctx.measureText('0').width;
    if (advance > 0) return chars * advance;
  } catch { /* fall through */ }
  return chars * fontPx * 0.6;
}

function lyricColumnWidth(fontPx, chars = LYRIC_TARGET_CHARS) {
  const n = Math.max(1, Math.ceil(chars));
  let textW = n * fontPx * 0.6;
  try {
    const ctx = document.createElement('canvas').getContext('2d');
    ctx.font = `${fontPx}px ${MONO_FONT_STACK}`;
    const measured = ctx.measureText('0'.repeat(n)).width;
    if (measured > 0) textW = measured;
  } catch { /* keep fallback */ }
  // CEIL, never round. Rounding DOWN leaves the column a fraction of a pixel
  // narrower than the glyphs it has to hold, and the last character of the
  // widest line wraps to its own row — which is what a reader sees as "Cue broke
  // this line one character early". Sampled across fractional font sizes, round()
  // was short about half the time.
  //
  // It only shows up at some sizes, which is why it looked platform-specific: a
  // whole-number font often lands exactly, while the fractional sizes that
  // fit-scaling produces (chord panel open) usually do not.
  //
  // Plus the same proportional allowance fitScale uses. An over-lyrics line is
  // laid out as one box per chord column and each rounds up a fraction, so the
  // rendered line runs wider than the sum of its exact character widths — by
  // more, the more columns it has. Without this the WIDE column came out 0.6px
  // clear of its own content, which a chord-denser song would have overrun.
  return Math.ceil(textW * (1 + FIT_SLACK_FRACTION) + LYRIC_COL_PADDING) + 1;
}

// `annotatableIds`: which songs may be inked in THIS session, by song id. Null
// means all of them, which is every caller but one. The shared-set page passes a
// set, because a mixed run plays your copies for some songs and the publisher's
// for others — and ink drawn on the publisher's version would be stored under
// THEIR song id, leaving two sets of marks for what you think of as one song.
// `editableIds` the same for the Edit and Full Page buttons: in a shared set,
// only your own versions can be changed (Howard, 2026-11-10). Null means every song.
// No chords read off a PDF page (yet), one array so memos keyed on it hold.
const NO_NAMES = [];

export default function PresentationView({ songs, startIndex = 0, onExit, onEdit, onNavigate, onSaveDuration, onSetFullPage, showEdit = true, editableIds = null, disableAnnotations = false, annotatableIds = null, sourceLabel = null, band = null }) {
  const { theme, chordColor: prefsChordColor, chordDiagramSize, chordLabelScale, metronomeMode, accidentals, presentIdleSec, scrollStartDelaySec, instrument, pedalPaging, pageGlideMs, pageSize, previousLands, presentPanelSize, updatePref } = usePrefs();
  // Glide duration for within-song paging (ms); 0 = instant. Clamped defensively.
  const glideMs = Math.max(0, Math.min(2000, pageGlideMs ?? 550));
  // Fraction of the viewport a page turn moves: 3/4 or 1/2, else null = a full
  // screenful (the default, which keeps a ~2-line overlap instead).
  const pageFraction = pageSize === 'half' ? 0.5 : pageSize === 'threequarters' ? 0.75 : null;
  // 'none' turns chord diagrams off: no docked panel and no C toggle button.
  const chordsAvailable = instrument !== 'none';
  // One idle delay for every Present control surface (pill + left gutter), from
  // the user's 0–5s setting. Clamped defensively in case an out-of-range value
  // is ever stored. The no-fade sentinel maps to Infinity, which every idle timer
  // reads as "never schedule" — practice mode keeps the controls up all the time.
  const idleDelayMs = presentIdleSec === PRESENT_NO_FADE
    ? Infinity
    : Math.max(0, Math.min(5, presentIdleSec ?? 3)) * 1000;
  // Lead-in before auto-scroll actually moves after the button is pressed (0–10s).
  const scrollStartDelayMs = Math.max(0, Math.min(10, scrollStartDelaySec ?? 0)) * 1000;
  const dark = theme === 'dark';
  // isNarrow (1024) drives the lyric column: fixed 65-char width on wide screens,
  // flex-1 below (so tablet-portrait and phones don't need to scroll the column
  // sideways). The chord panel is a separate decision: it only falls back to a
  // full-screen modal drawer at true phone widths — on a tablet in portrait there
  // is room to dock it beside the lyrics, resizable and non-blocking, the same as
  // landscape. Docking it (rather than the blocking modal) is what keeps Present
  // usable when an iPad is rotated to portrait.
  const isNarrow = useIsNarrow();
  const isPhone = useIsNarrow(640);
  const [index, setIndex]       = useState(Math.max(0, Math.min(startIndex, songs.length - 1)));
  const [baseFontPx, setBaseFontPx] = useState(() => {
    try {
      const n = parseInt(localStorage.getItem(FONT_KEY) || '', 10);
      if (!isNaN(n)) return Math.min(MAX_FONT, Math.max(MIN_FONT, n));
    } catch { /* ignore */ }
    return DEFAULT_FONT;
  });
  // `scrolling` is the user's intent (drives the button icon); `scrollArmed` is
  // whether the start-delay has elapsed and the loop should actually move. They
  // are equal when the delay is 0.
  const [scrolling, setScrolling] = useState(false);
  const [scrollArmed, setScrollArmed] = useState(false);
  // Auto-scroll speed is a LIVE, per-song tweak — never a sticky global. It
  // always starts neutral so the bottom readout equals the song's own duration;
  // a lasting pace change is committed per song via "Save M:SS". (Persisting it
  // per-device made the readout drift by the stale multiplier — and differ
  // between devices — since it's applied as duration ÷ speedMult.)
  const [speedMult, setSpeedMult] = useState(DEFAULT_SPEED);
  // Chords are docked (non-blocking) on tablet/desktop, so default them on there.
  // At phone widths the panel is a full-screen modal drawer, so it must NOT
  // auto-open — starting it on would bury the song behind a modal the moment
  // Present opens. Start off on a phone; the C button opens it on demand.
  const [showChords, setShowChords] = useState(
    () => (typeof window !== 'undefined' ? window.innerWidth >= 640 : true)
  );
  // Entering phone width (e.g. rotating an iPhone to portrait) collapses the
  // chord panel so it never eats a docked column on a screen with no room to
  // spare. The panel is otherwise the same docked, resizable panel everywhere.
  useEffect(() => { if (isPhone) { setShowChords(false); setChordlessOpenAt(null); } }, [isPhone]);
  // C pressed on a song with no chords opens the panel for that song alone (see
  // chordPanelOpen.js). Holds the index rather than a yes/no, so the next song
  // never gets a frame of the panel before the reset below lands, and the reset
  // means coming back to this song finds it closed again.
  const [chordlessOpenAt, setChordlessOpenAt] = useState(null);
  useEffect(() => { setChordlessOpenAt(null); }, [index]);
  // Restores the pre-e6eeb0f key and range, so a width saved before the panel
  // became flex-1 comes back. Docking is new; the width mechanism is the old one.
  const [chordsWidth, chordsHandleProps] = useResizePanel(208, 150, 450, 'cue:present_chords_px');
  const [flashState, setFlashState] = useState(null); // null | 'beat' | 'accent'
  const [annotating, setAnnotating] = useState(false);
  // Disarm finger drawing. Two moments call for it, and neither did before:
  //
  //   * Switching to the Controls tab. The toggle that armed it lives on Tools, so
  //     it was left live with no visible control and nothing saying so — the next
  //     touch on the song drew a line while you were reaching for the tempo.
  //   * Clearing every stroke. That is the end of the job; there is nothing left
  //     to rub out, and the toolbar was still floating over the song.
  const stopAnnotating = useCallback(() => setAnnotating(false), []);
  const { url: ytUrl, collapsed: ytCollapsed, openPlayer, collapsePlayer, expandPlayer } = useYouTube();
  const ytWasExpandedRef = useRef(false);
  const scrollRef      = useRef(null);
  const contentWrapRef = useRef(null);
  const rafRef         = useRef(0);
  const flashTimers    = useRef([]);
  // Smooth pedal paging tracks the INTENDED scroll destination separately from
  // the live (mid-animation) scrollTop, so two fast presses advance two full
  // pages instead of computing the second off an interpolated position. null =
  // idle (next press starts from the actual scrollTop). An idle timer clears it
  // shortly after the last press so it can't go stale after manual scrolling.
  const pagingTargetRef = useRef(null);
  const pagingIdleTimer = useRef(null);
  const pageAnimRef     = useRef(0); // rAF id for an in-flight smooth-paging glide

  // Band sync (bandSync.js). `band` is { setId, role: 'lead' | 'follow',
  // shareOf?, follow? }. A follower who came in by Follow follows from the
  // start; one who tapped a song is looking at it on their own. Only the band
  // pill at the top starts or stops following: while following, a finger, the
  // wheel, ◀/▶, the pedal and auto-scroll are all ignored, so an accidental
  // touch on stage can't drop anyone out (Howard, 2026-11-30). The leader
  // starts leading from Tools.
  const bandRole = band?.setId ? band.role : null;
  // Whether they mean to follow. They are `following` (further down) while
  // they mean to AND someone is leading: with no leader there's no pill and
  // nothing held, and they follow again as soon as the leader starts.
  const [wantFollow, setWantFollow] = useState(bandRole === 'follow' && !!band?.follow);
  const followingRef = useRef(false);
  const [leading, setLeading] = useState(false);
  // Why Lead didn't start (or stopped), shown in the pill for a few seconds.
  const [leadNote, setLeadNote] = useState(null);
  const leadNoteTimer = useRef(null);
  useEffect(() => () => clearTimeout(leadNoteTimer.current), []);
  const sayWhyNot = useCallback((text) => {
    setLeadNote(text);
    clearTimeout(leadNoteTimer.current);
    leadNoteTimer.current = setTimeout(() => setLeadNote(null), 4000);
  }, []);
  const { user } = useAuth() || {};
  // Something a follower did that following ignores: the pill says why for a
  // moment, so the tablet doesn't just seem stuck.
  const [nudged, setNudged] = useState(false);
  const nudgeTimer = useRef(null);
  useEffect(() => () => clearTimeout(nudgeTimer.current), []);
  const nudge = useCallback(() => {
    setNudged(true);
    clearTimeout(nudgeTimer.current);
    nudgeTimer.current = setTimeout(() => setNudged(false), 2500);
  }, []);
  // True when following swallowed the move (and said so).
  const heldByLeader = useCallback(() => {
    if (!followingRef.current) return false;
    nudge();
    return true;
  }, [nudge]);
  // The leader's key for the song they're on, which a follower plays in.
  const [leaderKey, setLeaderKey] = useState(null); // { songId, key }

  const shownSong = songs[index];
  const song = useMemo(() => {
    if (!shownSong || !leaderKey?.key) return shownSong;
    const id = band?.shareOf?.get?.(shownSong.id) ?? shownSong.id;
    return id === leaderKey.songId ? { ...shownSong, displayKey: leaderKey.key } : shownSong;
  }, [shownSong, leaderKey, band?.shareOf]);
  const total = songs.length;
  const meta  = song?.metadata || {};
  // A PDF moves only when Cue found its printed chords (pdfChordPaint.js): then
  // its page is drawn in the View Key, less the capo, as a text song is, and
  // the chord panel follows. A scan stays in its printed key, panel too, capo
  // or not: the panel matches the page. (The capo was left out on a PDF while
  // its page couldn't move; Howard found it doing nothing, 2026-12-01.)
  // Counted per song, keyed by id, so the last song's count can't move this one.
  const [pdfChords, setPdfChords] = useState({ id: null, names: [] });
  const pdfNames = isPdfSong(song) && pdfChords.id === song?.id ? pdfChords.names : NO_NAMES;
  const pdfMoves = pdfNames.length > 0;
  const semitones = isPdfSong(song)
    ? (pdfMoves ? displaySemitones(meta, song?.displayKey) : 0)
    : displaySemitones(meta, song?.displayKey);
  const onPdfChords = useCallback((names) => setPdfChords({ id: song?.id, names }), [song?.id]);
  // Accidental spelling for transposed chords/diagrams — auto follows the View Key.
  const useFlats = flatsForKey(accidentals, spellingKey(meta, song?.displayKey));
  // The View Key drives the info block, so it updates live on transpose. Declared
  // up here, not beside hasKeyOrTempo, because the per-song column width below
  // reads it from a dependency array — which runs during render, not after it.
  const viewKey = song?.displayKey || meta.key?.trim() || '';

  // Per-song Full Page control + the within-song advance unit. The pedal, the
  // on-screen ◀/▶, and the pdf tap zones all resolve their meaning through `mode`
  // — never an inline type check. Live override so the Tools toggle takes effect
  // immediately; null = use the song's stored value. Reset on song change (the
  // stored value is authoritative once persisted via onSetFullPage).
  const [fullPageOverride, setFullPageOverride] = useState(null);
  useEffect(() => { setFullPageOverride(null); }, [index]);
  const isFullPage = fullPageOverride ?? (song?.fullPage === true);
  function toggleFullPage() {
    const nextVal = !isFullPage;
    setFullPageOverride(nextVal);
    if (song?.id) onSetFullPage?.(song.id, nextVal);
  }
  // Full Page → discrete page turns ('page'); otherwise continuous scroll.
  const mode = isFullPage ? 'page' : 'scroll';
  const songIsPdf = isPdfSong(song);         // content-type gating only

  // GLOBAL foot-pedal setting (not per song): 'Screen' (pedalPaging on) pages the
  // current song a screenful at a time; 'Songs' (default, off) jumps song-to-song.
  // A Full Page song always turns pages regardless of this. So the pedal / ◀▶
  // advance WITHIN the song when the song is Full Page, or when the setting is
  // Screen; otherwise they move Next/Previous song.
  const advancesWithinSong = isFullPage || pedalPaging === true;

  // Auto-scroll: timed hands-free scroll for a plain scroll song in Songs mode
  // (the default). Full Page and Screen paging both drive the movement manually.
  const autoScrollAvailable = mode === 'scroll' && !advancesWithinSong;
  // Chord tools are text-only, and only when an instrument is selected.
  // Chord diagrams work for a PDF too: the shapes come from chord names typed
  // into the song's text (e.g. [G] [C] [D]), NOT from the PDF — so drop the type
  // gate and let the Chords On/Off toggle show them over the lead sheet.
  const chordControlsAvailable = chordsAvailable;
  // A PDF with no chords typed into its text lists the ones printed on its
  // page, so the panel can show their shapes in the Transpose key: the page's
  // own diagrams are hidden when it moves (pdfChordPaint.js).
  const chordText = useMemo(() => (
    isPdfSong(song) && !songHasChords(song?.text) && pdfNames.length ? chordListText(pdfNames) : (song?.text || '')
  ), [song, pdfNames]);
  const hasChords = useMemo(() => songHasChords(chordText), [chordText]);
  const chordsOpen = chordPanelOpen({ hasChords, showChords, openedForThisSong: chordlessOpenAt === index });
  const toggleChords = () => {
    if (hasChords) setShowChords(v => !v);
    else setChordlessOpenAt(at => (at === index ? null : index));
  };

  // Same resolver the chord panel, Imbed and the PDF export use, so a peeked
  // shape is the one this song is set to play — custom shapes and the song's
  // chosen voicing included. Memoised on instrument: it reads localStorage.
  const peekSources = useMemo(() => ({
    custom: loadCustomChords(instrument),
    hidden: new Set(loadHiddenChords(instrument)),
  }), [instrument]);
  const peekShapeFor = useCallback(
    (name) => resolveChordShape(name, song?.chordPrefs || {}, instrument, peekSources.custom, peekSources.hidden)?.frets || null,
    [song?.chordPrefs, instrument, peekSources],
  );
  // A PDF whose chords are only diagrams has them drawn again in the new key,
  // with these same shapes (pdfChordPaint.js).
  const pdfChordShapes = useMemo(() => ({
    shapeOf: peekShapeFor,
    strings: getActiveTuning(instrument).length,
    key: `${instrument}|${JSON.stringify(song?.chordPrefs || {})}`,
  }), [peekShapeFor, instrument, song?.chordPrefs]);

  // ── Tap a chord to peek at its shape ──────────────────────────────────────
  // A tap, not a hover: Present is used from a music stand, and the device it
  // runs on has no pointer to hover with.
  //
  // The listeners go on the scroller in the CAPTURE phase, which is what makes
  // this possible at all. AnnotationCanvas covers the lyrics at z-index 8 with
  // pointer-events on at all times (so an Apple Pencil can draw without first
  // arming the tool), so it swallows every event aimed at the words underneath.
  // Capture runs on the way DOWN, before the canvas's own handlers, so the tap
  // is seen without taking anything away from the pen.
  //
  // Finding what was tapped uses elementsFromPoint — the PLURAL form, which
  // returns everything under the point in z-order rather than just the topmost.
  // The topmost is always the ink canvas; the chord span is below it. That
  // avoids having to switch the canvas's pointer-events off and back on mid-
  // gesture to see past it.
  const [chordPeek, setChordPeek] = useState(null); // null | { name, frets }
  const [peekPos, setPeekPos]     = useState(null); // null | { left, top }
  const peekTimer = useRef(null);
  const tapStart  = useRef(null);
  const peekRef   = useRef(null);   // the popup, for measuring
  const anchorRef = useRef(null);   // the chord span it belongs to
  useEffect(() => () => clearTimeout(peekTimer.current), []);

  const onLyricPointerDown = useCallback((e) => {
    // A pen is always a drawing gesture here, armed or not.
    tapStart.current = e.pointerType === 'pen'
      ? null
      : { x: e.clientX, y: e.clientY, t: Date.now() };
  }, []);

  const onLyricPointerUp = useCallback((e) => {
    const start = tapStart.current;
    tapStart.current = null;
    if (!start || annotating || !chordsAvailable) return;
    // Tap, not a scroll or a drag. Both bounds matter: the distance rejects a
    // flick that happens to end where it began, the time rejects a slow drag.
    if (Math.hypot(e.clientX - start.x, e.clientY - start.y) > TAP_SLOP) return;
    if (Date.now() - start.t > TAP_MS) return;

    const hit = document.elementsFromPoint(e.clientX, e.clientY)
      .find(el => el.dataset && el.dataset.chord);
    // Tap away to dismiss. Means the timer is a backstop, not the main exit.
    if (!hit) { clearTimeout(peekTimer.current); setChordPeek(null); return; }

    // The name in the DOM is already transposed, so the shape is the one being
    // played, not the one that was typed.
    const name = hit.dataset.chord;
    anchorRef.current = hit;
    setPeekPos(null);
    setChordPeek({ name, frets: peekShapeFor(name) });
    clearTimeout(peekTimer.current);
    peekTimer.current = setTimeout(() => setChordPeek(null), CHORD_PEEK_MS);
  }, [annotating, chordsAvailable, peekShapeFor]);

  // PDF paging state (1-based); pdfCount comes from the rendered document, and
  // is null while a Full Page PDF is still opening: nothing yet says how many
  // pages it has. pdfOpenedAt is when that began, pdfHeldTurn a press made
  // during it, pdfLastPageOf the song to open at its last page.
  const [pdfPage, setPdfPage]   = useState(1);
  const [pdfCount, setPdfCount] = useState(1);
  const pdfOpenedAt   = useRef(0);
  const pdfHeldTurn   = useRef(0);
  const pdfLastPageOf = useRef(null);
  // A Full Page PDF page too big for the screen is moved down it a screenful at
  // a time (pdfScreen). pdfBig says this one is. pdfDrawing is when a page began
  // being drawn, 0 once it's up; pdfPresses are those made meanwhile, answered
  // then; pdfLandEnd is a page gone back to, which opens at its last screen.
  const [pdfBig, setPdfBig]     = useState(false);
  const [pdfDrawn, setPdfDrawn] = useState(0);
  const pdfDrawing = useRef(0);
  const pdfPresses = useRef([]);
  const pdfLandEnd = useRef(false);
  const pdfPageNow = useRef(1);
  pdfPageNow.current = pdfPage;
  const showPdfPage = useCallback((n, atEnd = false) => {
    if (n === pdfPageNow.current) { if (pdfDrawing.current) pdfLandEnd.current = atEnd; return; }
    pdfLandEnd.current = atEnd;
    pdfDrawing.current = performance.now();
    pagingTargetRef.current = null;
    cancelAnimationFrame(pageAnimRef.current);
    pdfPageNow.current = n;
    setPdfPage(n);
  }, []);
  const previousToLast = previousLands === 'last';

  // The song's own width, in characters — what it actually needs rather than the
  // one-size-fits-all LYRIC_TARGET_CHARS. Capped there so no song is ever given a
  // WIDER column than before, and floored so a sparse one still gets a sane box.
  //
  // The header is folded in because a title that wraps pushes the lyrics down,
  // and ink is anchored to an absolute y: a column narrow enough to wrap the
  // title would leave every annotation on the song behind.
  //
  // Null (an Imbed song, whose width is diagrams rather than characters) falls
  // back to the fixed target, which is exactly today's behaviour.
  const targetChars = useMemo(() => {
    if (songIsPdf) return LYRIC_TARGET_CHARS;
    const body = songBodyWidthChars(song?.text, {
      semitones, useFlats,
      displayMode: song?.previewMode || song?.chordStyle || 'over',
      condensed: song?.condensed === true,
      embed: song?.embed === true,
      instrument, chordLabelScale,
    });
    if (body == null) return LYRIC_TARGET_CHARS;
    const header = songHeaderWidthChars({
      title: meta.title, artist: meta.artist,
      keyBpmReserveChars: (viewKey || meta.tempo || capoFrets(meta)) ? KEY_BPM_RESERVE_EM / 0.602 : 0,
    });
    // NO upper cap. Capping at LYRIC_TARGET_CHARS was caution when this landed —
    // "never give a song a wider column than the old fixed one" — and it broke
    // the guarantee the feature exists for. A song needing 79 character-widths
    // got a column built for 65 and wrapped, at EVERY font size, because the
    // column scales with the type exactly as the text does. Neither A− nor A+
    // could touch it. The column is now whatever the song needs; fitScale below
    // brings the type down so that column fits the screen.
    return Math.max(LYRIC_MIN_CHARS, body, header);
  }, [songIsPdf, song?.text, song?.previewMode, song?.chordStyle, song?.condensed, song?.embed,
      semitones, useFlats, instrument, chordLabelScale, meta.title, meta.artist, viewKey, meta.tempo, meta.capo]);

  // Stage width, measured rather than assumed — Present is full-bleed, but an
  // iPad in Stage Manager is not the window.
  const stageRef = useRef(null);
  // Seeded from the window so the very first paint is already the right size —
  // entering Present with chords already open otherwise showed one full-width
  // frame before the observer corrected it.
  const [stageW, setStageW] = useState(() => (typeof window !== 'undefined' ? window.innerWidth : 0));
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setStageW(el.clientWidth);
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Horizontal padding inside the lyric scroller, which does NOT scale with the
  // type and so has to be taken off both sides of the fit ratio below.
  const lyricPad = stageW >= MD_BREAKPOINT ? LYRIC_COL_PADDING : LYRIC_COL_PADDING_SM;
  const chordsShown = chordControlsAvailable && chordsOpen;
  // Is there enough stage left to put the lyrics BESIDE the panel? If not, the
  // panel floats over them exactly as it used to.
  const chordFits = stageW > 0 && stageW - chordsWidth - lyricPad >= MIN_LYRIC_TEXT_W;
  // How much of the stage the docked chord panel is sitting on. The content box
  // is held clear of it by this much, so nothing renders underneath the panel.
  const chordInset = chordsShown && chordFits ? chordsWidth : 0;

  // Opening the chord panel takes width away from the lyrics. Rather than let
  // the text re-wrap into what is left — which moves every line break mid-song,
  // the one moment you are reading ahead — shrink the type by exactly the
  // fraction of the stage the panel took. Column and font scale together, so the
  // characters-per-line figure is unchanged and the same words stay on the same
  // lines; the page just gets smaller.
  //
  // Ink comes along for free: a stroke records the font size it was drawn at
  // (captureFontPx) and AnnotationCanvas scales by renderFontPx/captureFontPx on
  // both axes, so annotations shrink and grow locked to the words under them.
  //
  // Not rounded: a fractional px keeps chars-per-line exact, and a rounded one
  // would let a line break move by a character on the way in or out.
  //
  // The padding has to come out of both sides of the ratio. A column is
  // (65 chars x fontPx) + padding — affine, not linear — and the padding does not
  // scale with the type. Scale the TEXT width and the character count is
  // identical; scale the whole column and it drifts.
  const baseColWidth = useMemo(() => lyricColumnWidth(baseFontPx, targetChars), [baseFontPx, targetChars]);
  const fitScale = useMemo(() => {
    if (!stageW) return 1;
    // Ask for what the SONG needs, on every layout. This used to ask for the
    // whole stage on narrow ones, because there the column is flex-1 rather than
    // a measured width — so opening the chord panel shrank the type by the
    // panel's share of the screen whether or not the song needed that room. An
    // iPad in portrait dropped a 30-character song from 20 to the 14px floor to
    // protect width it was never using.
    //
    // Ask for the song's FULL width, on every layout, with no cap at the stage.
    //
    // The cap used to spare the wide layout, on the grounds that an over-wide
    // column scrolls sideways there rather than wrapping. But sideways scrolling
    // mid-performance is not a thing anyone wants either, and nobody chose it —
    // it was just what happened. Shrinking the type until the song fits is
    // better on both layouts: the song is always whole, and always as large as
    // it can be.
    //
    // This also runs with the chord panel CLOSED now; it used to be skipped
    // entirely unless the panel was open, which is why opening and closing the
    // panel changed nothing.
    const want = lyricTextWidth(baseFontPx, targetChars);
    const avail = stageW - chordInset - lyricPad;
    const have = avail - Math.max(FIT_SLACK_MIN, avail * FIT_SLACK_FRACTION);
    return want > 0 && have > 0 ? Math.min(1, have / want) : 1;
  }, [chordInset, stageW, baseFontPx, targetChars, lyricPad]);
  // MIN_FONT floors it: on a phone the panel can claim half the stage, and text
  // scaled to fit that is smaller than anyone can read. Below the floor it falls
  // back to re-wrapping, which is at least legible.
  const fontPx = Math.max(MIN_FONT, baseFontPx * fitScale);

  // Exit sits on the song title's line rather than above it.
  //
  // MEASURED, not derived. The obvious arithmetic — scroller padding plus
  // fontPx x 1.4 x 1.2 — matches the real box at 14px and 20px and is 6px out at
  // 34px, so a formula would drift precisely where the title is largest. Reading
  // the element costs one layout and cannot disagree with what is on screen.
  //
  // The title's HEIGHT is what gets measured, never its position: the title
  // scrolls away with the lyrics and Exit must not follow it up the screen. Its
  // height is a property of the font, so it holds at any scroll offset.
  //
  // No title (a PDF, or an untitled song) means no line to sit on, so Exit keeps
  // its own offset.
  const titleRef = useRef(null);
  const [exitTop, setExitTop] = useState(GUTTER_TOP);
  useLayoutEffect(() => {
    const sc = scrollRef.current;
    const h  = titleRef.current?.offsetHeight;
    if (!sc || !h) { setExitTop(GUTTER_TOP); return; }
    // Everything here is read, nothing assumed. The scroller's own top carries
    // the .ios-glass-inset padding when it applies — Exit is position:fixed, so
    // shell padding does NOT move it, and hardcoding the lyric padding left it
    // 20px above the title on an installed app. Reading getComputedStyle also
    // survives the md: breakpoint changing that padding.
    const scTop  = sc.getBoundingClientRect().top;
    const padTop = parseFloat(getComputedStyle(sc).paddingTop) || 0;
    setExitTop(Math.max(EXIT_MIN_TOP, scTop + padTop + h / 2 - PRESENT_ACTION_BUTTON_SIZE / 2));
  }, [fontPx, songIsPdf, meta.title]);

  // Place the shape ABOVE the chord it belongs to, which is the one direction
  // that covers only lines already sung. Flips below when the chord is near the
  // top of the screen and there is no room, and clamps sideways so the box stays
  // on the stage — inside the chord panel's edge when that panel is open.
  //
  // Measured rather than assumed: the box is a different width for a ukulele and
  // a guitar, and different again for the "Not listed" card. A layout effect runs
  // before paint, so it positions in the same frame it appears in.
  //
  // Repositioned on scroll, because the lyrics move under it — including on their
  // own, under auto-scroll, where a fixed box would drift off its chord within a
  // second or two. Dismisses if its chord leaves the stage entirely.
  useLayoutEffect(() => {
    if (!chordPeek) { setPeekPos(null); return undefined; }
    const place = () => {
      const box = peekRef.current?.getBoundingClientRect();
      const a = anchorRef.current?.getBoundingClientRect();
      if (!box || !a) return;
      if (a.bottom < 0 || a.top > window.innerHeight) { setChordPeek(null); return; }
      const m = PRESENT_CONTROL_EDGE_MARGIN;
      const right = window.innerWidth - chordInset - m;
      const left = Math.max(m, Math.min(a.left + a.width / 2 - box.width / 2, right - box.width));
      const above = a.top - PEEK_GAP - box.height;
      const top = above >= m
        ? above
        : Math.min(a.bottom + PEEK_GAP, window.innerHeight - m - box.height);
      setPeekPos({ left, top });
    };
    place();
    const el = scrollRef.current;
    el?.addEventListener('scroll', place, { passive: true });
    window.addEventListener('resize', place);
    return () => { el?.removeEventListener('scroll', place); window.removeEventListener('resize', place); };
  }, [chordPeek, chordInset]);


  const goTo = useCallback((target) => {
    const clamped = Math.max(0, Math.min(total - 1, target));
    if (clamped === index) return;
    setScrolling(false);
    pdfLastPageOf.current = null;
    if (scrollRef.current) scrollRef.current.scrollTop = 0;
    setIndex(clamped);
  }, [index, total, songs]);

  // Clear the intended-target tracking a short moment after the last page press,
  // so a later press (or one after manual scrolling) recomputes from the real
  // scrollTop rather than a stale target. Only used on the smooth path.
  // Glide the scroll container to `target` over glideMs with an ease-out curve.
  // A fresh press cancels any in-flight glide and starts a new one from the
  // current position toward the (already retargeted) destination, so rapid
  // presses chain smoothly. Manual rAF rather than native smooth so the speed is
  // user-tunable and identical on every browser.
  const animatePageTo = useCallback((el, target) => {
    cancelAnimationFrame(pageAnimRef.current);
    const start = el.scrollTop;
    const dist  = target - start;
    if (Math.abs(dist) < 1) { el.scrollTop = target; return; }
    const t0 = performance.now();
    const ease = (t) => 1 - Math.pow(1 - t, 3); // easeOutCubic
    function frame(now) {
      const p = Math.min(1, (now - t0) / glideMs);
      el.scrollTop = start + dist * ease(p);
      if (p < 1) pageAnimRef.current = requestAnimationFrame(frame);
    }
    pageAnimRef.current = requestAnimationFrame(frame);
  }, [glideMs]);

  // Clear the intended target once a glide has surely finished (its duration plus
  // a buffer), so it never relaxes mid-flight even at the 2000ms maximum; after
  // that a later press recomputes from the real, settled scrollTop.
  const armPagingIdleReset = useCallback(() => {
    clearTimeout(pagingIdleTimer.current);
    pagingIdleTimer.current = setTimeout(() => { pagingTargetRef.current = null; }, glideMs + 250);
  }, [glideMs]);
  useEffect(() => () => { clearTimeout(pagingIdleTimer.current); cancelAnimationFrame(pageAnimRef.current); }, []);
  // A finger or wheel on the sheet takes over from the pedal: stop any glide in
  // flight (it would fight the finger) and forget its target, so the next press
  // pages on from wherever the sheet was left, not from where the glide meant
  // to land. Howard asked for finger scrolling with the pedal on, 2026-11-22.
  const takeOverFromGlide = useCallback(() => {
    cancelAnimationFrame(pageAnimRef.current);
    clearTimeout(pagingIdleTimer.current);
    pagingTargetRef.current = null;
  }, []);
  // A follower's sheet doesn't scroll (it's overflow-hidden while following),
  // and a finger or the wheel on it only gets the pill's reminder; except on a
  // song that fits the leader's screen, where it may look further down and the
  // leader's next move takes it back (canPeek, below).
  const peekNowRef = useRef(() => false);
  const onSheetWheel = useCallback(() => { if (peekNowRef.current()) return; if (!heldByLeader()) takeOverFromGlide(); }, [heldByLeader, takeOverFromGlide]);
  const onSheetTouchStart = useCallback(() => { if (followingRef.current) peekNowRef.current(); else takeOverFromGlide(); }, [takeOverFromGlide]);
  const onSheetTouchMove = useCallback(() => { if (followingRef.current && !peekNowRef.current()) nudge(); }, [nudge]);
  const sheetHandlers = { onWheel: onSheetWheel, onTouchStart: onSheetTouchStart, onTouchMove: onSheetTouchMove };
  // A PDF paged by the screen, but not in Page mode, starts at what is printed
  // too, once its first page is up, unless it has been moved by then.
  const pdfStartedAt = useRef(0);
  const pdfStackDrawn = (n) => {
    const el = scrollRef.current;
    if (n !== 1 || !el || !advancesWithinSong || followingRef.current) return;
    // Drawn again at another width, as when the chord panel opens: still there.
    if (el.scrollTop >= 1 && Math.abs(el.scrollTop - pdfStartedAt.current) > 2) return;
    el.scrollTop = pageStart(el);
    pdfStartedAt.current = el.scrollTop;
  };
  // The room a PDF was given below (makeRoom) is that song's.
  useEffect(() => { clearRoom(scrollRef.current); }, [index, mode, advancesWithinSong]);
  // A song change resets the destination and cancels any glide — the new song
  // loads at its top (an instant cut). PDF paging resets to page 1.
  useEffect(() => {
    pagingTargetRef.current = null;
    cancelAnimationFrame(pageAnimRef.current);
    setPdfPage(1);
  }, [index]);
  useEffect(() => {
    const opening = songIsPdf && mode === 'page';
    setPdfCount(opening ? null : 1);
    pdfOpenedAt.current = performance.now();
    pdfHeldTurn.current = 0;
    pdfDrawing.current = opening ? performance.now() : 0;
    pdfPresses.current = [];
    pdfLandEnd.current = false;
    setPdfBig(false);
  }, [index, songIsPdf, mode]);

  // Pedal paging: move within the current song by ~one screenful (dir 1 = down,
  // -1 = up), keeping a small overlap so the reader doesn't lose their place.
  // Only when already at the song's bottom/top does it cross to the next/previous
  // song (start at that song's top — a v1 simplification, always an instant cut).
  // Single-song context (total === 1) can never cross, since index stays 0. No
  // wrap at the ends. The target/overlap math is identical on both paths — only
  // HOW we move to that target differs (instant assign vs smooth glide).
  // A PDF's target is a gap between lines of music instead (down/up, below).
  const pageStep = useCallback((dir) => {
    const el = scrollRef.current;
    if (!el) return;
    const overlap   = Math.round(fontPx * 2.5); // ~2 lines kept on screen
    // Full page keeps a ~2-line overlap; a fractional page moves that share of
    // the viewport (its larger overlap already keeps plenty of context).
    const amount    = pageFraction == null || mode === 'page'
      ? Math.max(1, el.clientHeight - overlap)
      : Math.max(1, Math.round(el.clientHeight * pageFraction));
    // Where the press goes from `from`. A PDF stops between two lines of music, or
    // where the song says (pdfStops.js), and is at its end once its last line
    // shows. Everything else, and a PDF still being drawn or with no clear gap,
    // moves the usual amount.
    const bands = songIsPdf ? bandsIn(el) : null;
    const how = bands && { reach: el.clientHeight * (pageFraction ?? 1), step: amount, start: pageStart(el), marks: marksIn(el, song?.pdfStops) };
    const maxScroll = bands ? makeRoom(el, el, bands, how) : el.scrollHeight - el.clientHeight;
    // On a Full Page song the last line on screen is the end: the blank space
    // below it isn't a page, so a song that fits goes straight to the next.
    const end = mode === 'page' ? maxScroll - BELOW_LAST_LINE_PX : maxScroll - 1;
    const back = () => {
      goTo(index - 1);
      if (mode === 'page' && previousToLast) pdfLastPageOf.current = songs[index - 1]?.id ?? null;
    };
    const where = (from) => ({ ...how, at: from, view: el.clientHeight, max: maxScroll });
    // What would be left over for a press of its own, a line or two at the end of
    // the song or its top, goes with this one, if all of it is on screen now.
    const whole = (left) => (left <= el.clientHeight && left - amount < el.clientHeight * 0.15 ? left : Math.min(left, amount));
    const down = (from) => {
      const stop = nextStop(bands, where(from));
      return stop === 'end' || from >= end ? null : stop ?? from + whole(maxScroll - from);
    };
    const top = how ? Math.min(how.start, maxScroll) : 0;
    const up = (from) => previousStop(bands, where(from)) ?? from - whole(from);

    if (glideMs <= 0) {
      // Instant path.
      if (dir > 0) {
        const target = down(el.scrollTop);
        if (target !== null) el.scrollTop = target;
        else if (index < total - 1) goTo(index + 1);
      } else {
        if (el.scrollTop > top) el.scrollTop = up(el.scrollTop);
        else if (index > 0) back();
      }
      return;
    }

    // Smooth path — compute from the last intended target (falling back to the
    // real position when idle) so rapid presses chain reliably; glide there with
    // native smooth scroll. Song crossings stay an instant cut.
    const base = pagingTargetRef.current ?? el.scrollTop;
    if (dir > 0) {
      const target = down(base);
      if (target === null) {
        if (index < total - 1) { cancelAnimationFrame(pageAnimRef.current); pagingTargetRef.current = null; goTo(index + 1); }
      } else {
        pagingTargetRef.current = target;
        animatePageTo(el, target);
        armPagingIdleReset();
      }
    } else {
      if (base <= top) {
        if (index > 0) { cancelAnimationFrame(pageAnimRef.current); pagingTargetRef.current = null; back(); }
      } else {
        const target = up(base);
        pagingTargetRef.current = target;
        animatePageTo(el, target);
        armPagingIdleReset();
      }
    }
  }, [glideMs, pageFraction, fontPx, index, total, songs, songIsPdf, mode, previousToLast, goTo, animatePageTo, armPagingIdleReset, song?.pdfStops]);

  // Back into a Full Page chart with Previous set to the last page: its last
  // screen. A PDF does this once it knows its pages (pdfReady), and a scrolling
  // song always starts at the top.
  useEffect(() => {
    if (songIsPdf || pdfLastPageOf.current !== song?.id) return undefined;
    pdfLastPageOf.current = null;
    if (mode !== 'page') return undefined;
    const raf = requestAnimationFrame(() => {
      const el = scrollRef.current;
      if (el) el.scrollTop = el.scrollHeight;
    });
    return () => cancelAnimationFrame(raf);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  const crossTo = useCallback((turn) => {
    goTo(turn.index);
    if (turn.lastPage) pdfLastPageOf.current = songs[turn.index]?.id ?? null;
  }, [goTo, songs]);

  // PDF within-song advance for the pedal/keyboard: turn a page, and past either
  // end of the song cross to the next/previous one (see pdfTurn).
  //
  // A press made while the song is still opening waits for it when the answer
  // depends on the page count: Next would otherwise count the song as one page
  // and skip the rest of it, and with Previous set to the last page it would
  // skip the song. An iPad takes long enough for this to matter. The wait has a
  // limit, so a PDF that never finishes opening can't leave the button dead.
  // Previous to the top needs no wait: a song that has just opened is on page 1.
  // What the page on screen in a Full Page PDF is paged by (pdfStops.js).
  const pdfHow = useCallback((el) => {
    const bands = bandsIn(el);
    const how = { step: Math.round(el.clientHeight * 0.9), start: pageStart(el), marks: marksIn(el, song?.pdfStops) };
    return { ...how, bands, max: makeRoom(el, el.firstElementChild, bands, how) };
  }, [song?.pdfStops]);

  // One screenful within the page of a Full Page PDF, to a clean stop
  // (pdfStops.js). False when there is no more of the page that way, or it is
  // shown whole: the caller then turns it. A press made while the page is being
  // drawn waits for it, `tap` saying which kind it was.
  const pdfScreen = useCallback((dir, tap = false) => {
    const el = scrollRef.current;
    if (!el) return false;
    if (pdfDrawing.current && performance.now() - pdfDrawing.current < PDF_OPEN_WAIT_MS) {
      if (pdfPresses.current.length < 5) pdfPresses.current.push({ dir, tap });
      return true;
    }
    const { bands, max, ...how } = pdfHow(el), view = el.clientHeight;
    const from = pagingTargetRef.current ?? el.scrollTop;
    if (max <= 1 || (dir < 0 && from <= how.start) || (dir > 0 && from >= max - 1)) return false;
    const where = { ...how, at: from, view, max };
    const stop = dir > 0 ? nextStop(bands, where) : previousStop(bands, where);
    if (stop === 'end') return false;
    const target = stop ?? Math.max(0, Math.min(max, from + dir * how.step));
    if (glideMs <= 0) { el.scrollTop = target; return true; }
    pagingTargetRef.current = target;
    animatePageTo(el, target);
    armPagingIdleReset();
    return true;
  }, [glideMs, animatePageTo, armPagingIdleReset, pdfHow]);

  const pdfAdvance = useCallback((dir) => {
    if ((dir > 0 || previousToLast) && pdfCount === null && performance.now() - pdfOpenedAt.current < PDF_OPEN_WAIT_MS) {
      pdfHeldTurn.current = dir;
      return;
    }
    if (pdfCount !== null && pdfScreen(dir)) return;
    const turn = pdfTurn({ dir, page: pdfPageNow.current, count: pdfCount ?? 1, index, total, previousToLast });
    if (turn?.page) showPdfPage(turn.page, dir < 0);
    else if (turn) crossTo(turn);
  }, [pdfCount, index, total, previousToLast, crossTo, pdfScreen, showPdfPage]);

  // The PDF on screen has opened: start it on the right page. Any press that was
  // waiting is made once that page is up (pdfPageUp).
  const pdfReady = useCallback((count) => {
    setPdfCount(count);
    const toLast = pdfLastPageOf.current === song?.id;
    pdfLastPageOf.current = null;
    const held = pdfHeldTurn.current;
    pdfHeldTurn.current = 0;
    if (held) pdfPresses.current.unshift({ dir: held, tap: false });
    if (toLast) showPdfPage(count, true);
  }, [song?.id, showPdfPage]);

  // A page is on screen (0: the song can't open, and counts as one page, so a
  // press still moves on past it).
  const pdfPageUp = useCallback((n) => {
    if (n && n !== pdfPageNow.current) return;       // turned again meanwhile
    const el = scrollRef.current;
    const max = el ? el.scrollHeight - el.clientHeight : 0;
    if (n && pdfLandEnd.current && max > 1) {
      const { bands, max: furthest, ...how } = pdfHow(el);
      el.scrollTop = previousStop(bands, { ...how, at: Infinity, view: el.clientHeight, max: furthest }) ?? furthest;
    }
    pdfLandEnd.current = false;
    pdfDrawing.current = 0;
    setPdfBig(max > 1);
    setPdfDrawn(t => t + 1);
  }, [pdfHow]);

  // PDF tap zones: pure page turn for manual reading — clamp at the ends (tapping
  // never jumps you into another song; the ◀/▶ buttons or the pedal do that).
  const pdfTapTurn = useCallback((dir) => {
    if (pdfScreen(dir, true)) return;
    showPdfPage(Math.max(1, Math.min(pdfCount ?? 1, pdfPageNow.current + dir)), dir < 0);
  }, [pdfCount, pdfScreen, showPdfPage]);

  // The presses that waited, in order. One that turns the page leaves the rest
  // waiting for the next.
  useEffect(() => {
    while (pdfPresses.current.length && !pdfDrawing.current) {
      const { dir, tap } = pdfPresses.current.shift();
      if (tap) pdfTapTurn(dir); else pdfAdvance(dir);
    }
  }, [pdfDrawn]); // eslint-disable-line react-hooks/exhaustive-deps

  // The single within-song advance seam, driven by advanceMode (Full Page flag),
  // not by type. A Full Page PDF turns its pages, each a screenful at a time when
  // it's too big for the screen (pdfAdvance). Everything else
  // moves a screenful at a time (pageStep): a chart has no pages of its own, so
  // on Full Page a screenful is its page. (It used to count as one page however
  // long it was, and Next skipped the rest of the song — fixed 2026-12-27.)
  const withinSongAdvance = useCallback((dir) => {
    if (mode === 'page' && songIsPdf) pdfAdvance(dir);
    else pageStep(dir);
  }, [mode, songIsPdf, pdfAdvance, pageStep]);

  // Shared navigation, reused by the keyboard/pedal and the on-screen ◀/▶. The
  // advancesWithinSong decides the meaning: WITHIN the song (via the
  // advance seam), OFF skips song-to-song (today's default for a text song).
  // While following, the leader moves the song (heldByLeader).
  const prev = useCallback(() => { if (heldByLeader()) return; return advancesWithinSong ? withinSongAdvance(-1) : goTo(index - 1); }, [advancesWithinSong, withinSongAdvance, goTo, index, heldByLeader]);
  const next = useCallback(() => { if (heldByLeader()) return; return advancesWithinSong ? withinSongAdvance(1)  : goTo(index + 1); }, [advancesWithinSong, withinSongAdvance, goTo, index, heldByLeader]);

  // Step down from what is actually ON SCREEN, not from a stored size the fit
  // limit is overriding. Rotate an iPad from landscape to portrait and the
  // stored size can sit well above what now fits; without this, A− would look
  // dead for several presses while that stored number came back down to meet
  // the limit.
  const smallerAction = useCallback(
    () => setBaseFontPx(f => Math.max(MIN_FONT, Math.min(f, Math.round(fontPx)) - FONT_STEP)),
    [fontPx],
  );
  const largerAction  = useCallback(() => setBaseFontPx(f => Math.min(MAX_FONT, f + FONT_STEP)), []);

  // F faster, S slower — each press a ±10% proportional step, clamped to range.
  const fasterScroll = useCallback(() => setSpeedMult(m => roundMult(Math.min(MAX_SPEED, m * SPEED_STEP))), []);
  const slowerScroll = useCallback(() => setSpeedMult(m => roundMult(Math.max(MIN_SPEED, m / SPEED_STEP))), []);

  // Bake the current multiplier into the song's stored duration, then reset to
  // neutral so the song now scrolls at the chosen pace on its own. effective
  // time = base / multiplier (faster ⇒ shorter). Only meaningful when the song
  // has a base duration and the pace is actually off neutral.
  const saveSpeed = useCallback(() => {
    if (!onSaveDuration || !song?.id) return;
    const base = parseDuration(song?.metadata?.duration) || DEFAULT_DURATION_SEC;
    onSaveDuration(song.id, mmss(base / speedMult));
    setSpeedMult(DEFAULT_SPEED);
  }, [onSaveDuration, song?.id, song?.metadata?.duration, speedMult]);

  // Pause in place and resume from there — no rewind. Scroll position is only
  // reset when the song itself changes (see goTo). Matches the spacebar toggle.
  // Inert in pedal paging mode (auto-scroll is disabled there).
  const toggleScroll = useCallback(() => { if (autoScrollAvailable) setScrolling(s => !s); }, [autoScrollAvailable]);

  // Pedal paging disables auto-scroll entirely — make sure any in-progress scroll
  // stops the moment the mode turns on, so the loop can never run alongside paging.
  useEffect(() => { if (!autoScrollAvailable) setScrolling(false); }, [autoScrollAvailable]);

  // Persist the lyric font size so A-/A+ changes survive leaving and re-entering.
  useEffect(() => {
    try { localStorage.setItem(FONT_KEY, String(baseFontPx)); } catch { /* ignore */ }
  }, [baseFontPx]);

  // Reset the speed tweak to neutral on every song change, so each song's
  // readout shows its own duration until you actively adjust (and Save) it.
  useEffect(() => { setSpeedMult(DEFAULT_SPEED); }, [index]);

  // Notify parent whenever the displayed song changes
  useEffect(() => {
    if (onNavigate && songs[index]) onNavigate(songs[index]);
  }, [index]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-collapse the floating player when entering present mode; restore on exit
  useEffect(() => {
    const wasExpanded = !!ytUrl && !ytCollapsed;
    ytWasExpandedRef.current = wasExpanded;
    if (wasExpanded) collapsePlayer();
    return () => {
      if (ytWasExpandedRef.current) expandPlayer();
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Metronome helpers
  function triggerVisualMetronome(bpm, sig) {
    flashTimers.current.forEach(clearTimeout);
    flashTimers.current = [];
    const beatsPerMeasure = beatsPerBar(sig);
    const totalBeats = beatsPerMeasure * 2;
    const intervalMs = 60000 / bpm;
    for (let i = 0; i < totalBeats; i++) {
      const isAccent = i % beatsPerMeasure === 0;
      const onMs = isAccent ? Math.min(120, intervalMs * 0.45) : Math.min(70, intervalMs * 0.28);
      flashTimers.current.push(
        setTimeout(() => setFlashState(isAccent ? 'accent' : 'beat'), i * intervalMs),
        setTimeout(() => setFlashState(null), i * intervalMs + onMs),
      );
    }
  }

  function handleMetronomeTap() {
    const bpm = Number(meta.tempo);
    if (!bpm) return;
    if (metronomeMode === 'sound') {
      playMetronome(bpm, timeSig);
    } else {
      triggerVisualMetronome(bpm, timeSig);
    }
  }

  // Clear flash timers on unmount — and silence a count-in still in flight, or
  // it keeps clicking after you have left Present.
  useEffect(() => () => { flashTimers.current.forEach(clearTimeout); stopMetronome(); }, []);

  // The Present-scoped settings sheet (fade, scroll lead-in, count-in, paging).
  // Declared HERE, immediately above the ref that mirrors it — the ref assignment
  // runs during render, so a declaration further down the component is a temporal
  // dead zone error that takes the whole view out.
  const [settingsOpen, setSettingsOpen] = useState(false);
  // Read inside the key handler, which deliberately keeps its narrow dep list —
  // a ref avoids re-binding the window listener every time the sheet toggles.
  const settingsOpenRef = useRef(false);
  settingsOpenRef.current = settingsOpen;

  // Keyboard shortcuts — also the wiring for Bluetooth page-turner pedals, which
  // present to the OS as HID keyboards: each pedal press sends one of these keys.
  // Listener lives with Present mode and is torn down on close (effect cleanup).
  useEffect(() => {
    function onKey(e) {
      // Never hijack typing — if a text field is focused (e.g. any future
      // edit-in-place control), let the keystroke through untouched.
      const el = e.target;
      if (el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;

      // Settings sheet open: no page turns, no scroll toggle, and crucially no
      // Escape-to-exit — Escape belongs to the sheet, which handles it itself.
      if (settingsOpenRef.current) return;

      // Page navigation (arrows / page keys / pedal presses). Skip auto-repeat so
      // a held-down pedal flips one page, not many; preventDefault so the
      // browser's own scroll on these keys doesn't also fire.
      const isNext = e.key === 'ArrowRight' || e.key === 'ArrowDown' || e.key === 'PageDown';
      const isPrev = e.key === 'ArrowLeft'  || e.key === 'ArrowUp'   || e.key === 'PageUp';
      if (isNext || isPrev) {
        if (e.repeat) return;
        e.preventDefault();
        if (isNext) next(); else prev();
        return;
      }

      if      (e.key === 'Escape')  onExit();
      else if (e.key === '+' || e.key === '=') setBaseFontPx(f => Math.min(MAX_FONT, f + FONT_STEP));
      else if (e.key === '-' || e.key === '_') setBaseFontPx(f => Math.max(MIN_FONT, f - FONT_STEP));
      // Space toggles auto-scroll — inert in pedal paging mode (nothing to toggle).
      else if (e.key === ' ') { e.preventDefault(); if (autoScrollAvailable) setScrolling(s => !s); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [next, prev, onExit, autoScrollAvailable]);

  // Screen wake lock
  useEffect(() => {
    let lock = null;
    let gone = false;
    async function acquire() {
      try { if ('wakeLock' in navigator) lock = await navigator.wakeLock.request('screen'); } catch { /* fine */ }
    }
    acquire();
    function onVisible() { if (document.visibilityState === 'visible' && !gone) acquire(); }
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      gone = true;
      document.removeEventListener('visibilitychange', onVisible);
      try { lock?.release(); } catch { /* already gone */ }
    };
  }, []);

  // Start-delay gate. Pressing scroll flips `scrolling` immediately (so the
  // button reads as engaged), but the loop below waits for `scrollArmed`, which
  // this arms after the user's lead-in. Pressing again, changing song, or
  // reaching the end clears `scrolling`, which disarms here and cancels a pending
  // lead-in. A speed change does NOT re-run this (it isn't in the deps), so it
  // never re-triggers the delay mid-scroll.
  useEffect(() => {
    if (!scrolling) { setScrollArmed(false); return; }
    if (scrollStartDelayMs <= 0) { setScrollArmed(true); return; }
    setScrollArmed(false);
    const t = setTimeout(() => setScrollArmed(true), scrollStartDelayMs);
    return () => clearTimeout(t);
  }, [scrolling, scrollStartDelayMs]);

  // Duration-based auto-scroll.
  // Rate = (total scrollable px) / (song duration in seconds).
  // Falls back to fixed speed when no duration is set.
  useEffect(() => {
    if (!scrollArmed) return;
    const el = scrollRef.current;
    if (!el) return;

    const durationSec = parseDuration(meta.duration) || DEFAULT_DURATION_SEC;
    const scrollable  = el.scrollHeight - el.clientHeight;
    if (scrollable <= 0) { setScrolling(false); return; }

    const basePxPerSec = scrollable / durationSec;
    const pxPerSec = basePxPerSec * speedMult;

    let last  = performance.now();
    let carry = 0;

    function step(now) {
      const dt = (now - last) / 1000;
      last = now;
      carry += pxPerSec * dt;
      const whole = Math.floor(carry);
      if (whole > 0) {
        carry -= whole;
        el.scrollTop += whole;
        if (el.scrollTop + el.clientHeight >= el.scrollHeight - 1) {
          setScrolling(false);
          return;
        }
      }
      rafRef.current = requestAnimationFrame(step);
    }
    rafRef.current = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafRef.current);
  }, [scrollArmed, index, meta.duration, speedMult]);

  // ── Band sync ──────────────────────────────────────────────────────────────
  // The leader sends where they are: the song, its key, and the line (or PDF
  // page) at the top of their screen, as a place every screen can find
  // (bandPosition.js). A follower goes to that song in that key and glides its
  // own screen to put the same line at its top.
  const anchorsNow = useCallback((el) => (songIsPdf
    ? anchorsOf(el, 'canvas[data-page]', 'data-page', 1)
    : anchorsOf(el, '[data-line]', 'data-line')), [songIsPdf]);
  const shareIdOf = useCallback((s) => band?.shareOf?.get?.(s?.id) ?? s?.id, [band?.shareOf]);

  const lastPos = useRef(null);          // follower: the leader's latest message
  // Follower: whether the whole song fits on the leader's screen. Then the
  // leader never scrolls and stretching their place can't take this screen
  // down, so a finger may scroll to look (peek) at what's below. `peek` is the
  // leader's place when they started looking; the glide leaves the sheet alone
  // until the leader moves from it (leaderMoved). Any other time a touch still
  // doesn't move a follower's page, so a bump on stage can't throw them off.
  const [leaderFits, setLeaderFits] = useState(false);
  const peek = useRef(null);
  const lateBy = useRef(null);           // follower: how late each message is (messageClock)
  const [posTick, setPosTick] = useState(0);
  const sendNowRef = useRef(null);

  const onBand = useCallback((event, payload) => {
    if (event === 'hello' && bandRole === 'lead') sendNowRef.current?.();
    if (event === 'pos' && bandRole === 'follow' && payload?.songId) {
      // When it was sent, by this tablet's clock: when it arrived, less how
      // much later it was than the quickest message lately (messageClock).
      if (!lateBy.current) lateBy.current = messageClock();
      const late = Math.min(1000, lateBy.current(payload.t, Date.now()));
      lastPos.current = { ...payload, got: performance.now() - late };
      setLeaderFits(payload.fits === true);
      setPosTick(t => t + 1);
    }
  }, [bandRole]);
  const { send, live, followers, leading: someoneLeads, failed } = useBand(band?.setId, bandRole === 'lead' ? (leading ? 'lead' : null) : bandRole, onBand, wantFollow);
  // Only the set's owner, signed in, can write the band's place
  // (supabase/band-positions.sql), and only a shared set has a band to lead.
  // Checked here so Lead says why rather than leading nobody.
  const toggleLeading = useCallback(async () => {
    if (leading) { setLeading(false); return; }
    if (!user) { sayWhyNot('Sign in to lead the band'); return; }
    try {
      const shares = await getShareTokens(band?.setId);
      if (!shares.some(s => !s.revoked)) { sayWhyNot('Share this set, then lead it'); return; }
    } catch (err) {
      sayWhyNot(whyNotLeading(err));
      return;
    }
    setLeadNote(null);
    setLeading(true);
  }, [leading, user, band?.setId, sayWhyNot]);
  // A write the server refused (not the owner, or not set up yet) ends it.
  useEffect(() => {
    if (!failed) return;
    setLeading(false);
    sayWhyNot(whyNotLeading(failed));
  }, [failed, sayWhyNot]);
  // Someone is leading while their place keeps arriving (bandSync.js).
  const leaderOn = bandRole === 'follow' && live && someoneLeads;
  const following = wantFollow && leaderOn;
  followingRef.current = following;
  // A follower's finger or wheel on a song that fits the leader's screen but
  // not this one: look, and stay following. True when it may scroll.
  const canPeek = following && leaderFits && !(songIsPdf && mode === 'page');
  peekNowRef.current = () => {
    if (!canPeek) return false;
    const p = lastPos.current;
    if (!peek.current && p) peek.current = { songId: p.songId, at: p.at };
    return true;
  };

  // Leader: where they are, and how fast they're moving (`v`, lines a
  // second). A follower carries on at that speed between messages, so a
  // steady scroll needs only the 2s heartbeat: a message goes out when the
  // leader's place strays from what the followers will be predicting (a
  // nudge, a flick, a stop), at most four a second, and at once on any change
  // of song, key or page. Supabase counts each message once per tablet that
  // gets it, and a scroll sent ten times a second made a two-hour gig ~300,000
  // of the free plan's 2 million a month (2026-12-01).
  const sent = useRef(null);       // the last place sent: { at, v, when }
  const trail = useRef([]);        // the leader's recent places: { at, when }
  const placeNow = useCallback(() => {
    const el = scrollRef.current;
    return el ? placeAt(anchorsNow(el), el.scrollTop) : null;
  }, [anchorsNow]);
  // The furthest the leader's screen scrolls, as a place: a follower whose
  // screen shows fewer lines stretches the leader's place to reach its own
  // end (stretched, bandPosition.js).
  const endNow = useCallback(() => {
    const el = scrollRef.current;
    return el ? placeAt(anchorsNow(el), Math.max(0, el.scrollHeight - el.clientHeight)) : null;
  }, [anchorsNow]);
  const sendNow = useCallback(() => {
    if (!song) return;
    const now = performance.now();
    const p = { songId: song.id, index, key: song.displayKey || null, t: Date.now() };
    // Which page, and on one too big for the screen, how far down it: followers
    // on Full Page see the page whole, and one who is scrolling goes there.
    if (songIsPdf && mode === 'page') {
      p.page = pdfPage;
      const at = pdfBig && !pdfDrawing.current ? placeNow() : null;
      if (at != null) { p.at = at; p.v = 0; sent.current = { at, v: 0, when: now }; }
    } else {
      const at = placeNow();
      if (at != null) {
        p.at = at;
        p.v = speedOf(trail.current, at, now, songIsPdf ? PDF_LINE : 1);
        const end = endNow();
        if (Number.isFinite(end)) p.end = end;
        // The whole song on the leader's screen, first line to last: they
        // needn't scroll, so a follower who can't see it all may scroll to look
        // (canPeek). Not "the sheet can't scroll": there's blank space below
        // every song, so a song that fits still scrolls a little.
        if (seesWhole(scrollRef.current, songIsPdf ? 'canvas[data-page]' : '[data-line]')) p.fits = true;
        sent.current = { at, v: p.v, when: now };
      }
    }
    send('pos', p);
  }, [song, index, songIsPdf, mode, pdfPage, pdfBig, placeNow, endNow, send]);
  sendNowRef.current = sendNow;
  useEffect(() => {
    if (!leading || !live) return undefined;
    trail.current = [];
    sendNowRef.current();
    const look = setInterval(() => {
      if (songIsPdf && mode === 'page' && (!pdfBig || pdfDrawing.current)) return;
      const now = performance.now();
      const at = placeNow();
      if (at == null) return;
      trail.current.push({ at, when: now });
      while (trail.current.length && now - trail.current[0].when > 1000) trail.current.shift();
      if (strayed(sent.current, at, now, songIsPdf ? PDF_LINE : 1)) sendNowRef.current();
    }, 100);
    const beat = setInterval(() => sendNowRef.current(), 2000);
    return () => { clearInterval(look); clearInterval(beat); };
  }, [leading, live, index, songIsPdf, mode, pdfPage, pdfBig, song?.displayKey, placeNow]);

  // Follower: the leader's key always (it's the key the band is playing in);
  // their song and page while following.
  useEffect(() => {
    const p = lastPos.current;
    if (!p) return;
    setLeaderKey(k => (k?.songId === p.songId && k?.key === p.key ? k : { songId: p.songId, key: p.key }));
    if (!following) return;
    const at = songIndexFor(songs, p.songId, p.index, band?.shareOf);
    if (at < 0) return;
    if (at !== index) { goTo(at); return; }
    if (songIsPdf && mode === 'page') {
      const page = p.page ?? (Number.isFinite(p.at) ? Math.floor(Math.max(0, p.at)) + 1 : null);
      if (page) showPdfPage(Math.max(1, Math.min(pdfCount ?? page, page)));
    }
  }, [posTick, following, index, songIsPdf, mode, pdfCount]); // eslint-disable-line react-hooks/exhaustive-deps

  // Auto-scroll is the leader's while following: a follower's own is stopped
  // (pressed while following, or still running when they tap Follow).
  useEffect(() => {
    if (scrolling && following) { setScrolling(false); nudge(); }
  }, [scrolling, following, nudge]);

  // Follower, scrolling song: glide toward the leader's line. The target is
  // measured again five times a second (a PDF's pages arrive late, and text
  // reflows on rotation); in between, each frame closes some of the gap. A gap
  // of more than two screens is a jump, not a glide.
  // The leader's place moves on at their speed (`v`) between messages, for
  // up to 4s: past that a message is overdue and guessing further would drift.
  useEffect(() => {
    if (bandRole !== 'follow' || !following || (songIsPdf && mode === 'page')) return undefined;
    let raf = 0, last = performance.now(), measured = -Infinity, anchors = null, cur = null;
    const frame = (now) => {
      const el = scrollRef.current;
      const p = lastPos.current;
      if (peek.current && leaderMoved(peek.current, p, songIsPdf ? PDF_LINE : 1)) peek.current = null;
      if (el && p && shareIdOf(songs[index]) === p.songId && !peek.current) {
        if (now - measured > 200) { measured = now; anchors = anchorsNow(el); }
        const ahead = Number.isFinite(p.v) ? p.v * Math.min(4, (now - p.got) / 1000) : 0;
        const theirs = Number.isFinite(p.at) ? p.at + ahead : p.page ? p.page - 1 : null;
        const place = theirs == null ? null
          : stretched(theirs, p.end, placeAt(anchors, 0), placeAt(anchors, Math.max(0, el.scrollHeight - el.clientHeight)));
        const target = place == null ? null : Math.max(0, Math.min(el.scrollHeight - el.clientHeight, topOf(anchors, place)));
        if (target != null) {
          // Keep our own exact position: scrollTop rounds, which would swallow
          // the small steps of a slow scroll.
          if (cur == null || Math.abs(el.scrollTop - Math.round(cur)) > 2) cur = el.scrollTop;
          const gap = target - cur;
          const dt = Math.min(0.1, (now - last) / 1000);
          if (Math.abs(gap) > el.clientHeight * 2) cur = target;
          // A little ahead while the leader moves on: wait for them rather
          // than step back (holdFor).
          else if (gap < 0 && holdFor(place, placeAt(anchors, cur), p.v, songIsPdf ? PDF_LINE : 1)) { /* hold */ }
          else cur += gap * Math.min(1, dt * 8);
          if (Math.round(cur) !== el.scrollTop) el.scrollTop = Math.round(cur);
        }
      } else { anchors = null; cur = null; }
      last = now;
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(raf);
  }, [bandRole, following, songIsPdf, mode, index, songs, anchorsNow, shareIdOf]);

  // Theme helpers
  const bg      = dark ? 'bg-neutral-950' : 'bg-white';
  const muted   = dark ? 'text-neutral-400' : 'text-gray-500';
  const textCol = dark ? 'text-white' : 'text-gray-900';

  // Same fill family as the floating control panel, half the diameter.
  const chordBtnFill = dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY;
  // Same fill family again — one visual language across all three sizes.
  const actionFill = chordBtnFill;

  // Ink off for THIS song: either the session forbids it outright, or this song
  // is one the set is playing the publisher's version of.
  const inkOff = disableAnnotations || (annotatableIds ? !annotatableIds.has(song?.id) : false);
  const ownSong = editableIds ? editableIds.has(song?.id) : true;
  const canEdit = showEdit && ownSong;
  const canFullPage = !!onSetFullPage && ownSong;

  // A capo HAS to be on screen here. The chart is drawn as the shapes you
  // finger with it on, so playing it without the capo is simply the wrong song —
  // in the wrong key, on stage. This is the safety half of the feature, not
  // decoration, which is why it sits with Key rather than anywhere quieter.
  const capo = capoFrets(meta);
  const hasKeyOrTempo = !!(viewKey || meta.tempo || capo);
  // A PDF's page is in capo shapes only when its chords move.
  const pdfCapo = songIsPdf && pdfMoves ? capo : 0;

  // How far v1 annotations must move down: exactly the artist line's height,
  // because the artist is the only thing this layout added inside contentWrapRef.
  // Derived from the same constant that styles the line, so the two cannot drift.
  // Zero when the song has no artist — nothing was added, nothing shifted.
  const legacyInkOffset = meta.artist?.trim() ? Math.round(fontPx * ARTIST_LINE_HEIGHT) : 0;

  const hasDuration = parseDuration(meta.duration) > 0;
  const timeSig = meta.timeSig || '4/4';

  // Save-speed control state. The feature is offered only when a save callback is
  // wired (Present-from-library; the read-only shared view passes none). Songs
  // with no duration fall back to the assumed 3:30 base, so F/S + Save work for
  // them too — committing writes a real duration. It can commit once the pace is
  // off neutral; the label carries the concrete target time so there's no guessing.
  const baseDurationSec = parseDuration(meta.duration) || DEFAULT_DURATION_SEC;
  const speedAdjusted = Math.abs(speedMult - 1) > 0.001;
  const canSaveSpeed = !!onSaveDuration && speedAdjusted;
  // Bottom row shows the (speed-adjusted) play time. When it can be saved to your
  // own song it's a "Save M:SS" button; otherwise — nothing to save, or a shared
  // song you can't edit — it's just the time. "Save" is short enough to keep the
  // value on the button (the old "Duration …" label pushed it off).
  const effectiveDuration = mmss(baseDurationSec / speedMult);
  const saveSpeedLabel = canSaveSpeed ? `Save ${effectiveDuration}` : effectiveDuration;

  // Fixed lyrics-column width for the wide layout. Recomputes only on font-size
  // change (A-/A+), never on chord-panel resize — so contentWrapRef.offsetWidth
  // stays constant when the chord panel is dragged and the annotation
  // ResizeObserver never fires.
  const lyricColWidth = useMemo(() => lyricColumnWidth(fontPx, targetChars), [fontPx, targetChars]);
  // How much of that column is past the edge of what you can see. The Key and
  // Capo sit at its right end, so on an iPad on its side, with the chords open
  // and a long line in the song, the capo was off the screen (2026-12-19). They
  // come in by this much. They take no room in the flow, so nothing else moves.
  const lyricOverhang = isNarrow || !stageW ? 0 : Math.max(0, Math.round(lyricColWidth - (stageW - chordInset)));


  // Idle fade for the gutter action buttons — mirrors PresentControls: fade after
  // a spell of no input, wake on any pointerdown. Same delay/opacity so the two
  // control surfaces ghost together and come back together.
  // How many rows the tools occupy in the panel's 2-column grid. Counted from the
  // same conditions that render each button below — get these out of step and the
  // panel is sized against buttons it isn't showing.
  const toolCount = 2 + (canEdit ? 1 : 0) + (canFullPage ? 1 : 0)
    + (inkOff ? 0 : 1) + (chordsAvailable ? 1 : 0) + (bandRole === 'lead' ? 1 : 0);
  const toolRows  = Math.ceil(toolCount / 2);

  const [gutterIdle, setGutterIdle] = useState(false);
  const gutterIdleTimer = useRef(null);
  useEffect(() => {
    const wake = () => {
      setGutterIdle(false);
      clearTimeout(gutterIdleTimer.current);
      if (!Number.isFinite(idleDelayMs)) return; // practice mode: gutter stays lit
      gutterIdleTimer.current = setTimeout(() => setGutterIdle(true), idleDelayMs);
    };
    wake();
    window.addEventListener('pointerdown', wake, true);
    return () => {
      window.removeEventListener('pointerdown', wake, true);
      clearTimeout(gutterIdleTimer.current);
    };
  }, [idleDelayMs]);

  // select-none on the root: Present is a performance view — lyrics are never
  // meant to be selected. Without it, a double-click (including the setlist row
  // double-tap that opens Present, whose second click can land on the just-mounted
  // lyrics) selects text and paints a highlight box over it.

  // The per-song tools, handed to PresentControls as its "Tools" tab. They live
  // here rather than inside that component because every one of them closes over
  // this view's state (annotating, showChords, isFullPage, the YouTube player) —
  // passing a slot keeps that ownership where it belongs instead of threading a
  // dozen props through. Sized to the panel grid, not the old 44px gutter — and
  // at the panel's size, which the Panel size setting can take down to 80%.
  const panel = panelMetrics(presentPanelSize);
  const tg = (n) => panelGlyph(n, panel);
  const presentTools = (<>
    {/* Present's own settings — a set-and-forget tool, which is why it lives in
        Tools rather than beside the controls reached for mid-song. */}
    <RoundButton
      size={panel.button}
      label="Present settings"
      fill={actionFill}
      active={settingsOpen}
      onActivate={() => setSettingsOpen(true)}
    >
      <SettingsIcon size={tg(20)} strokeWidth={2} />
    </RoundButton>

    {canEdit && (
      <RoundButton
        size={panel.button}
        label="Edit this song"
        fill={actionFill}
        onActivate={() => onEdit?.(songs[index], index)}
      >
        <span className="font-bold leading-none" style={{ fontSize: tg(20) }}>E</span>
      </RoundButton>
    )}

    {/* Per-song Full Page mirror of the editor's control. Active (indigo) =
        discrete full pages that fit the screen; off = continuous scroll.
        Applies to both PDF and text songs. (The Screen-vs-Songs pedal choice
        is a global setting under Settings, not a per-song control.) */}
    {canFullPage && (
      <RoundButton
        size={panel.button}
        label={isFullPage ? 'Page mode: a page or a screen at a time' : 'Scroll mode: continuous scroll'}
        fill={actionFill}
        active={isFullPage}
        onActivate={toggleFullPage}
      >
        <span className="font-bold leading-none" style={{ fontSize: tg(13) }}>
          {isFullPage ? 'PG' : 'SC'}
        </span>
      </RoundButton>
    )}

    {(() => {
      const hasYT = !!youtubeEmbedUrl(meta.youtubeUrl);
      return (
        <RoundButton
          size={panel.button}
          label={hasYT ? 'Play YouTube' : 'No YouTube URL for this song'}
          fill={actionFill}
          disabled={!hasYT}
          onActivate={() => openPlayer(meta.youtubeUrl, meta)}
        >
          {/* Red brand mark, matching the editor header. #ff0033 reads on
              both the night and day action-button fills. RoundButton's opacity
              still dims it when disabled. */}
          <svg viewBox="0 0 24 24" width={tg(22)} height={tg(22)} fill="#ff0033" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.7 15.5V8.5l6.3 3.5-6.3 3.5z"/></svg>
        </RoundButton>
      );
    })()}

    {/* Pen glyph vs "Finger drawing" label: the mismatch is DELIBERATE, do not
        "fix" the icon to a hand.
        The glyph reads as ink, which is what the control is about. But the
        toggle only gates FINGER and mouse drawing — an Apple Pencil draws
        whatever the state (AnnotationCanvas:
        shouldDraw = e.pointerType === 'pen' || annotating). So "off" does NOT
        mean "no ink", and the label has to say what the toggle actually does
        even though the glyph says what the feature is. */}
    {!inkOff && (
      <RoundButton
        size={panel.button}
        label={annotating ? 'Finger drawing on' : 'Finger drawing off'}
        fill={actionFill}
        active={annotating}
        onActivate={() => setAnnotating(v => !v)}
      >
        <Pencil size={tg(22)} strokeWidth={2} />
      </RoundButton>
    )}

    {chordControlsAvailable && (
    <RoundButton
      size={panel.button}
      label={chordsOpen ? 'Hide chord diagrams' : 'Show chord diagrams'}
      fill={actionFill}
      active={chordsOpen}
      onActivate={toggleChords}
    >
      <span className="font-bold leading-none" style={{ fontSize: tg(20) }}>C</span>
    </RoundButton>
    )}

    {/* Lead the band: every tablet following this set moves with this one. */}
    {bandRole === 'lead' && (
      <RoundButton
        size={panel.button}
        label={leading ? 'Stop leading the band' : 'Lead the band'}
        fill={actionFill}
        active={leading}
        onActivate={toggleLeading}
      >
        <Radio size={tg(22)} strokeWidth={2} />
      </RoundButton>
    )}
  </>);

  // What the band pill says, or null for no pill. A follower's pill is the
  // switch, named for what a tap does: red Unfollow while following, green
  // Follow when not, and only while someone is leading. Small and faded, so it
  // takes little from the song; it comes up full only when they try to move
  // the song themselves (nudged). Howard, 2026-11-30: people learn what Follow
  // and Unfollow mean.
  const bandPill = bandRole === 'lead'
    ? (leadNote ? { dot: false, text: leadNote } : leading ? { dot: live, text: live ? `Leading · ${followers} following` : 'Leading · connecting…' } : null)
    : leaderOn
      ? (following
        ? { button: 'on', label: 'Stop following the leader', text: 'Unfollow' }
        : { button: 'off', label: 'Follow the leader', text: 'Follow' })
      : null;

  return (
    <div className={`ios-glass-inset fixed inset-0 z-50 flex flex-col select-none ${bg}`}>
      {/* Source badge — which version is playing (shared vs. your edited copy).
          Fixed + pointer-events-none so it never affects the lyric layout. */}
      {(sourceLabel || pdfCapo > 0) && (
        <div className="fixed top-2 left-1/2 -translate-x-1/2 z-[55] pointer-events-none flex items-center gap-1.5">
          {sourceLabel && (
            <span className={`px-2.5 py-1 rounded-full text-[0.6875rem] font-medium shadow ${dark ? 'bg-gray-800/85 text-gray-300 border border-gray-700' : 'bg-white/90 text-gray-600 border border-gray-200'}`}>
              {sourceLabel}
            </span>
          )}
          {/* A PDF has no Key line to put the capo beside, and its page is
              drawn in capo shapes: the capo has to be said somewhere (see
              `capo` above). */}
          {pdfCapo > 0 && (
            <span className={`px-2.5 py-1 rounded-full text-[0.6875rem] font-semibold shadow ${dark ? 'bg-amber-900/85 text-amber-100 border border-amber-700' : 'bg-amber-50/95 text-amber-800 border border-amber-300'}`}>
              Capo {pdfCapo}
            </span>
          )}
        </div>
      )}
      {/* Band pill — below the badge row (source, capo) when there is one. A follower's
          is the follow switch; the leader's is pointer-transparent like the badge. */}
      {bandPill && (
        <div className={`fixed left-1/2 -translate-x-1/2 z-[55] ${bandPill.button ? '' : 'pointer-events-none'}`} style={{ top: (sourceLabel || pdfCapo > 0) ? 36 : 8 }}>
          {bandPill.button ? (
            <button
              type="button"
              aria-label={bandPill.label}
              aria-pressed={bandPill.button === 'on'}
              onClick={() => { setNudged(false); setWantFollow(f => !f); }}
              // The pill is small; the ::before around it is the finger's target.
              className={`relative px-3 py-1 rounded-full text-xs font-semibold text-white transition-opacity duration-300 before:absolute before:-inset-x-3 before:-inset-y-2 before:content-[''] hover:opacity-100 ${nudged ? 'opacity-100 shadow-lg' : 'opacity-35'} ${bandPill.button === 'on' ? 'bg-rose-600' : 'bg-emerald-600'}`}
            >
              {bandPill.text}
            </button>
          ) : (
            <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[0.6875rem] font-medium shadow ${dark ? 'bg-gray-800/85 text-gray-300 border border-gray-700' : 'bg-white/90 text-gray-600 border border-gray-200'}`}>
              <span className={`inline-block w-2 h-2 rounded-full ${bandPill.dot ? 'bg-emerald-500' : 'bg-amber-400'}`} />
              {bandPill.text}
            </span>
          )}
        </div>
      )}
      {/* Visual count-in flash. Full-screen now the top bar is gone — it used to
          be an overlay inside that bar. z-[60] puts it above everything including
          PresentControls, which is safe because it is strictly transient: opacity
          is 0 except during the ~2 bars of a count-in, and it is
          pointer-events-none throughout, so it never intercepts a tap. */}
      <div
        className={`fixed inset-0 z-[60] pointer-events-none ${dark ? 'bg-white' : 'bg-black'}`}
        style={{
          opacity: flashState === 'accent' ? 0.7 : flashState === 'beat' ? 0.35 : 0,
          transition: flashState ? 'opacity 18ms' : 'opacity 130ms',
        }}
      />

      {/* Content area. The wide chord panel is docked absolutely on top of this
          box rather than sharing the row, so it owns its width and can never be
          squeezed as fontPx grows. This wrapper — not the scroller — is the
          panel's positioning context, so the panel sits below the top bar and
          does not scroll away with the lyrics. */}
      <div ref={stageRef} className="flex-1 relative min-h-0">
      {/* Everything that renders a song sits in this box, which stops where the
          chord panel starts. Previously the content filled the whole wrapper and
          the panel was docked on top of it, so a PDF page and any lyric line wide
          enough ran underneath the panel. A text song could at least be scrolled
          out from under it; a PDF is laid out to fit its container and had no
          scroll to give, so its right edge was simply covered.
          Absolute (not padding) so it remains the positioning context the
          children below already expect from `inset-0`. */}
      <div className="absolute inset-y-0 left-0" style={{ right: chordInset }}>
      {/* PDF in Full Page mode: one page at a time, whole or a screenful at a time
          (whole while following: the leader's place is then always on it).
          Page-anchored ink lies over it. Always mounted so the ink shows whether
          or not you're drawing; it's pointer-transparent unless annotating (so
          the tap zones stay reachable). `page` tells it which page is on screen
          so it shows that page's strokes and hides the rest. */}
      {songIsPdf && mode === 'page' && (
        <PdfSongView
          songId={song?.id}
          page={pdfPage}
          turn={song?.pdfRotate}
          pageTurns={song?.pdfPageTurns}
          onReady={pdfReady}
          onTapPrev={() => { if (!heldByLeader()) pdfTapTurn(-1); }}
          onTapNext={() => { if (!heldByLeader()) pdfTapTurn(1); }}
          onGoPage={(n) => { if (!heldByLeader()) showPdfPage(n); }}
          whole={following}
          scrollRef={scrollRef}
          onDrawn={pdfPageUp}
          sheetHandlers={sheetHandlers}
          annotating={annotating}
          semitones={semitones}
          useFlats={useFlats}
          onChords={onPdfChords} chordShapes={pdfChordShapes}
          dark={dark}
        >
          {song?.id && !inkOff && (
            <PdfAnnotationCanvas key={`pdf-${song.id}`} songId={song.id} annotating={annotating} page={pdfPage} dark={dark} onCleared={stopAnnotating} />
          )}
        </PdfSongView>
      )}
      {/* PDF in scroll mode: a scrollable stack of pages INSIDE the shared scroll
          container (scrollRef), so manual scroll, pedal screenful-paging, and
          auto-scroll all work exactly as for a text song. The ink overlay wraps
          the stack in a relative box so it spans the FULL content height and
          scrolls with the pages; strokes are anchored per-page so they line up in
          Full Page mode too. */}
      {songIsPdf && mode === 'scroll' && (
        <div ref={scrollRef} onTouchStart={onSheetTouchStart} onTouchMove={onSheetTouchMove} onWheel={onSheetWheel} className={`absolute inset-0 ${following && !canPeek ? 'overflow-y-hidden' : 'overflow-y-auto'} px-4 md:px-8 py-4`}>
          <div className="relative">
            <PdfPageStack songId={song?.id} turn={song?.pdfRotate} pageTurns={song?.pdfPageTurns} onReady={setPdfCount} onDrawn={pdfStackDrawn} semitones={semitones} useFlats={useFlats} onChords={onPdfChords} chordShapes={pdfChordShapes} dark={dark} />
            {song?.id && !inkOff && (
              <PdfAnnotationCanvas key={`pdf-${song.id}`} songId={song.id} annotating={annotating} dark={dark} onCleared={stopAnnotating} />
            )}
          </div>
        </div>
      )}
      {/* Text songs: the lyric column, unchanged. Rendered only for text so the
          shared scrollRef isn't claimed by two elements at once. */}
      {!songIsPdf && (
      <div className="absolute inset-0 flex overflow-x-auto overflow-y-hidden">

        {/* Lyrics column. Wide layout: fixed width from LYRIC_TARGET_CHARS at the
            current font size, so the chord panel never steals its width (contentWrapRef
            stays constant → ink never rescales on chord resize). Narrow layout is
            flex-1 of the chord-inset box, so it DOES narrow when the panel opens:
            on a phone the column is the whole stage, and holding its width would
            just put the lyrics back under the panel. The cost is that text re-wraps
            and ink rescales when chords are toggled — the same reflow A−/A+ already
            causes, and cheaper than text you cannot read. */}
        {/* Wide: the column fills the row (never narrower than lyricColWidth)
            so the scroller reaches the chord panel or the screen edge. It used
            to be exactly lyricColWidth, which left a strip beside the lyrics
            where a finger or wheel could not move the sheet. The lyrics keep
            their fixed width on the inner wrapper below. */}
        <div
          className={`relative flex-1 ${isNarrow ? 'min-w-0' : ''}`}
          style={isNarrow ? undefined : { minWidth: lyricColWidth }}
        >
          {/* pl-14 (56px) keeps lyrics clear of the fixed left gutter buttons
              (~46px wide) on narrow/phone widths, where px-6 (24px) let text run
              under them. md:px-12 restores symmetric 48px padding on wide, which
              already cleared the gutter. The padding sits on the inner wrapper,
              which holds lyricColWidth on wide, so the scroller itself can be
              wider than the lyrics. */}
          {/* A finger scrolls the sheet with the pedal on too: the pedal pages
              on from wherever the sheet is (takeOverFromGlide). It was locked
              until 2026-11-22, to keep a stray touch on stage from moving it;
              Howard chose being able to nudge a verse into view. */}
          <div
            ref={scrollRef}
            onPointerDownCapture={onLyricPointerDown}
            onPointerUpCapture={onLyricPointerUp}
            onTouchStart={onSheetTouchStart}
            onTouchMove={onSheetTouchMove}
            onWheel={onSheetWheel}
            className={`absolute inset-0 ${following && !canPeek ? 'overflow-y-hidden' : 'overflow-y-auto'} py-6`}
          >
            <div className="pl-14 pr-6 md:px-12" style={isNarrow ? undefined : { width: lyricColWidth }}>
            {/* relative wrapper so the canvas can use position:absolute inset-0 */}
            <div ref={contentWrapRef} className="pb-32 relative">
              {/* Song info, in the lyric flow rather than in chrome.
                  Title and ARTIST are in normal flow, so they sit inside the
                  canvas's parent and push the lyrics down — that shift is what
                  ANNOTATION_LAYOUT_VERSION 2 exists for.
                  Key/BPM are absolutely positioned: they contribute ZERO flow
                  height, so they cannot move the lyrics and cannot affect
                  annotation coordinates no matter how tall they get. */}
              {(meta.title?.trim() || meta.artist?.trim() || hasKeyOrTempo) && (
                // Gap below the info block is proportional to fontPx (not a fixed
                // mb-6/24px) so EVERY vertical dimension in this box scales linearly
                // with the font. Annotation y is rescaled by the font ratio, which
                // is only exact when nothing is fixed; a fixed 24px gap made ink
                // drift up as the font shrank. Scaled to equal 24px at DEFAULT_FONT
                // so annotations drawn at the default size stay put.
                <div className="relative" style={{ marginBottom: fontPx * (24 / DEFAULT_FONT) }}>
                  <div style={{ paddingRight: hasKeyOrTempo ? fontPx * KEY_BPM_RESERVE_EM : 0 }}>
                    {meta.title?.trim() && (
                      <h1 ref={titleRef} className={`font-mono font-bold ${textCol}`} style={{ fontSize: fontPx * 1.4, lineHeight: 1.2 }}>
                        {meta.title.trim()}
                      </h1>
                    )}
                    {meta.artist?.trim() && (
                      <p className={`font-mono ${muted}`} style={{ fontSize: fontPx, lineHeight: ARTIST_LINE_HEIGHT }}>
                        {meta.artist.trim()}
                      </p>
                    )}
                  </div>
                  {hasKeyOrTempo && (
                    <div
                      className={`absolute top-0 right-0 text-right font-mono ${muted} ${lyricOverhang ? `pl-2 ${bg}` : ''}`}
                      style={{ right: Math.max(0, lyricOverhang - 32), fontSize: fontPx * KEY_BPM_SCALE, lineHeight: ARTIST_LINE_HEIGHT }}
                    >
                      {viewKey && <div>Key: <span className={textCol}>{viewKey}</span></div>}
                      {capo > 0 && <div>Capo: <span className={textCol}>{capo}</span></div>}
                      {meta.tempo && <div>{meta.tempo} BPM</div>}
                    </div>
                  )}
                </div>
              )}
              <SongBody text={song?.text || ''} semitones={semitones} useFlats={useFlats} fontPx={fontPx} dark={dark} chordColor={readableChordColor(prefsChordColor, dark)} chordLabelScale={chordLabelScale} displayMode={song?.previewMode || song?.chordStyle || 'over'} embed={song?.embed === true} instrument={instrument} chordPrefs={song?.chordPrefs || {}} condensed={song?.condensed === true} />
              {/* Ink annotation canvas — omitted entirely in shared viewer */}
              {song?.id && !inkOff && (
                <AnnotationCanvas
                  key={song.id}
                  songId={song.id}
                  annotating={annotating}
                  dark={dark}
                  legacyYOffset={legacyInkOffset}
                  fontPx={fontPx}
                  onCleared={stopAnnotating}
                />
              )}
            </div>
            </div>
          </div>

        </div>

        {/* Scroll-clear spacer, for the overlay case only. Matches the panel's
            live width so the end of the longest line can be scrolled out from
            under it; without it the tail would sit under the panel even at
            maximum scrollLeft. Not needed when the content box is inset, because
            then the row already ends where the panel begins. */}
        {chordsShown && !chordInset && (
          <div className="shrink-0" style={{ width: chordsWidth }} aria-hidden="true" />
        )}
      </div>
      )}
      </div>

        {/* Chord diagram — one docked, resizable panel at every width (phone,
            tablet, desktop): no blocking modal, so the round size buttons are
            always present. Absolute, so it keeps its own resizable width and can
            never be squeezed as fontPx grows; the content box is held clear of it
            by chordInset rather than running underneath. z-30 keeps it below
            PresentControls (z-40) so the control pill stays reachable.
            overflow-hidden lives on the inner column, not here, so the handle's
            44px touch target can overflow the panel's left edge. */}
        {chordsShown && (
          <div
            className={`absolute right-0 inset-y-0 z-30 flex border-l ${dark ? 'border-neutral-800 bg-neutral-900' : 'border-gray-200 bg-gray-50'}`}
            style={{ width: chordsWidth }}
          >
            <ResizeHandle handleProps={chordsHandleProps} dark={dark} hitWidth={MIN_TOUCH_TARGET} hitTop={CHORD_STRIP_H} grip ignorePen />
            <div className="flex-1 min-w-0 flex flex-col overflow-hidden">
              {/* Size strip — Present renders its own so SongChordPanel's
                  built-in one stays out of the editor, which shares that
                  component. justify-center keeps the buttons centred on the
                  panel's live width as it is resized. */}
              <div className="flex items-center justify-center gap-2 shrink-0" style={{ paddingTop: CHORD_STRIP_PAD_Y + CHORD_STRIP_EXTRA_TOP, paddingBottom: CHORD_STRIP_PAD_Y }}>
                <RoundButton
                  size={CHORD_SIZE_BUTTON_SIZE}
                  label="Smaller chord diagrams"
                  fill={chordBtnFill}
                  disabled={chordDiagramSize === 0}
                  onActivate={() => updatePref('chordDiagramSize', Math.max(0, chordDiagramSize - 1))}
                >
                  <span className="font-bold leading-none" style={{ fontSize: 24 }}>−</span>
                </RoundButton>
                <RoundButton
                  size={CHORD_SIZE_BUTTON_SIZE}
                  label="Larger chord diagrams"
                  fill={chordBtnFill}
                  disabled={chordDiagramSize === 4}
                  onActivate={() => updatePref('chordDiagramSize', Math.min(4, chordDiagramSize + 1))}
                >
                  <span className="font-bold leading-none" style={{ fontSize: 24 }}>+</span>
                </RoundButton>
              </div>
              <div className="flex-1 overflow-hidden">
                <SongChordPanel
                  text={chordText}
                  semitones={semitones}
                  useFlats={useFlats}
                  sizeLevel={chordDiagramSize}
                  readonly
                  chordPrefs={song?.chordPrefs ?? {}}
                  extraCustomChords={song?.customChords}
                />
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Peeked chord shape, floating just above the chord that was tapped —
          upward is the one direction that only covers lines already sung.
          Positioned by the layout effect above, which measures the box (a guitar
          diagram is wider than a ukulele one) and keeps it on the stage.
          pointer-events-none so it can never swallow the next tap, and z-[36]
          sits above the chord panel and below the control panel.
          Hidden until placed: the layout effect runs before paint, so this costs
          no visible frame, but it stops a flash at 0,0 on the first render. */}
      {chordPeek && (
        <div
          ref={peekRef}
          className="fixed z-[36] pointer-events-none rounded-2xl border shadow-xl backdrop-blur-md flex flex-col items-center justify-center"
          style={{
            left: peekPos ? peekPos.left : 0,
            top: peekPos ? peekPos.top : 0,
            opacity: peekPos ? 1 : 0,
            padding: 10,
            minWidth: 96, minHeight: 124,
            background: dark ? 'rgba(24,24,27,0.92)' : 'rgba(255,255,255,0.95)',
            borderColor: dark ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.10)',
          }}
        >
          {chordPeek.frets ? (
            <ChordDiagram
              chord={{ name: chordPeek.name, frets: chordPeek.frets }}
              scale={1.5}
              theme={dark ? 'dark' : 'light'}
              chordColor={readableChordColor(prefsChordColor, dark)}
            />
          ) : (
            /* The name goes above the message so a tap that landed a character
               off reads as a mis-tap rather than a hole in the chord library.
               "Not listed", not "not found": the resolver also returns nothing
               for a chord whose every voicing you have HIDDEN, and that one was
               found — you removed it. Both are true of your chord list. */
            <>
              <span className={`font-mono font-bold text-lg ${dark ? 'text-white' : 'text-gray-900'}`}>{chordPeek.name}</span>
              <span className={`text-xs mt-1 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Not listed</span>
            </>
          )}
        </div>
      )}

      {/* EXIT — pinned, alone, never moves. Everything else that used to stack
          below it now lives in the floating panel's Tools tab: a fixed column of
          eight 44px buttons needed ~490px, and a phone in landscape has ~400-440,
          so the bottom tools fell off the screen entirely. The panel is draggable,
          so the tools can also be pulled clear of the dynamic island, which a
          fixed top-left column never could.
          Exit stays put because it is the only pointer route out of Present
          (Escape is the keyboard fallback) — nothing to hunt for and nothing to
          drag it behind. z-35 puts it above the chord panel (z-30) and below the
          control panel (z-40), so the panel always wins an overlap. */}
      <div
        className="fixed left-0 z-[35] flex flex-col items-center"
        style={{
          top: exitTop, paddingLeft: 2,
          opacity: gutterIdle ? PRESENT_CONTROL_IDLE_OPACITY : 1,
          transition: 'opacity 300ms ease',
        }}
      >
        {/* Back, not close. An X says "discard"; this returns you to where you
            came from, which is what a chevron says. Glass rather than a solid
            fill so it reads as floating over the stage instead of competing with
            the song — and the same treatment the editor's way out uses, so exit
            is one thing in Cue wherever you are. */}
        <RoundButton
          size={PRESENT_ACTION_BUTTON_SIZE}
          label="Exit Present mode" title="Back"
          glass fill={GLASS(dark).fill} border={GLASS(dark).border} color={GLASS(dark).ink}
          onActivate={onExit}
        >
          <ChevronLeft size={26} strokeWidth={2.5} />
        </RoundButton>
      </div>

      {/* Floating control panel — the only in-view control surface for text size,
          song navigation, count-in and auto-scroll. Always present; collapsing to
          the pill is the only way to hide it. In pedal paging mode the ◀/▶ stay
          enabled at set boundaries (they page within a song), and the auto-scroll
          button is disabled since that mode has no auto-scroll. */}
      <PresentControls
        dark={dark}
        idleDelayMs={idleDelayMs}
        panelSize={presentPanelSize}
        onSmaller={smallerAction}
        onLarger={largerAction}
        canSmaller={!songIsPdf && baseFontPx > MIN_FONT}
        /* A+ goes dim once the song fills the width, because past that point it
           genuinely does nothing: the rendered size is then have/(chars x advance),
           which does not contain baseFontPx at all. A button that silently
           ignores you is worse than one that shows it has run out. */
        canLarger={!songIsPdf && baseFontPx < MAX_FONT && fitScale >= 1}
        /* ...but "dim" on its own looks like a fault. Say WHICH of the three
           reasons it is, because they are not the same news: a PDF will never
           resize, the maximum is a ceiling you chose to reach, and "already
           scaled to fit" means Cue is doing the work for you on this song and
           will hand the control back on the next one. */
        largerHint={
          songIsPdf            ? 'A PDF sheet is sized by the page, not by this control'
          : baseFontPx >= MAX_FONT ? 'Already at the largest size'
          : fitScale < 1       ? 'This song is already scaled to fit the width — its longest line sets the size'
          : 'Larger text'
        }
        onPrev={prev}
        onNext={next}
        canPrev={mode === 'page' && songIsPdf ? pdfBig || pdfPage > 1 || index > 0 : advancesWithinSong || index > 0}
        canNext={mode === 'page' && songIsPdf ? pdfBig || pdfCount === null || pdfPage < pdfCount || index < total - 1 : advancesWithinSong || index < total - 1}
        onFaster={fasterScroll}
        onSlower={slowerScroll}
        canFaster={speedMult < MAX_SPEED}
        canSlower={speedMult > MIN_SPEED}
        onTabChange={(next) => { if (next !== 'tools') stopAnnotating(); }}
        toolsSlot={presentTools}
        toolsRows={toolRows}
        showSaveSpeed={!!onSaveDuration || hasDuration}
        canSaveSpeed={canSaveSpeed}
        onSaveSpeed={saveSpeed}
        saveSpeedLabel={saveSpeedLabel}
        onCountIn={handleMetronomeTap}
        canCountIn={!!Number(meta.tempo)}
        onToggleScroll={toggleScroll}
        scrolling={scrolling}
        scrollDisabled={!autoScrollAvailable}
        speedPct={speedMult}
        fontPx={baseFontPx}
        tempo={Number(meta.tempo) || 0}
        timeSig={meta.timeSig}
      />

      {settingsOpen && <PresentSettings onClose={() => setSettingsOpen(false)} />}

    </div>
  );
}
