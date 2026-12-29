// SongPreview — renders a song's chords + lyrics for the EDITOR's preview pane.
//
// Editor-only. Verified (not assumed — a prior comment here wrongly called this a
// shared renderer feeding print): the sole importer is EditorView, two call sites.
// PDF export renders SongDocument.jsx (@react-pdf/renderer); the shared viewer
// renders PresentationView. Neither touches this file. So nothing here follows
// into print, and pane-derived sizing would affect the editor and nowhere else.
//
// Fixed font (15px), and lines do NOT wrap — each source line renders on one
// line, like a small Present, so edits read the way they will on stage. Content
// wider than the pane is clipped at the right edge (overflow-x hidden on the
// scroll area below); widen the pane to see more. This intentionally does not
// reproduce Present exactly (Present uses a user font in a fixed 65-char column
// and wraps there), but with no pane-width reflow the two now resemble each
// other closely for typical lines.
//
// ── Deferred: "Preview as a mini Present" (its own task) ────────────────────
// Making the two share a layout so annotations map between them is feasible but
// out of scope. Findings from the investigation, corrected against measurement so
// the next person starts from facts:
//
//  1. Wrap parity is achievable. Present's over-lyrics wrap is exactly
//     font-invariant — measured: the same long line breaks at the same segment at
//     fontPx 14/22/34, because its text area is precisely 65 * advance * fontPx.
//     A Preview using the same flex-wrap mechanism (it already does) at a font
//     derived from the pane, in a 65-char-wide text area, breaks identically. The
//     earlier "chars-per-line can't be reconciled by any uniform scale" was wrong.
//     Derive the advance from the same canvas measure lyricColumnWidth uses; do
//     not hardcode 0.602 (real advance ~0.6023).
//  2. Vertical parity is the actual work. Every vertical metric here is FIXED
//     (font 15, chord 13, labels text-xs/mt-4/mb-1, empty h-3, over-lyrics mb-1);
//     every one in Present is proportional to fontPx. Ink maps only once these are
//     made proportional too — i.e. once this renders like SongBody. The cheapest
//     faithful version is to EXTRACT SongBody and render it here, not to retrofit
//     these metrics one by one.
//  3. Safe, not expensive. The editor's overlay is AnnotationCanvas readOnly, so
//     ink is never CAPTURED here — only displayed. A layout change needs no new
//     ANNOTATION_LAYOUT_VERSION; strokes captured in Present would simply start
//     displaying in register. The real user-visible cost is the readability floor:
//     a pane-derived font only reaches Present's minimum (14px) at a ~580px pane,
//     so a readable scale model needs the pane min raised from 200 to ~500.
// ────────────────────────────────────────────────────────────────────────────

import { Fragment, useMemo, useSyncExternalStore } from 'react';
import { parseChordPro, expandSections, attachSectionLabels, styleSegments, lineHasLyrics } from '../utils/chordPro.js';
import { transposeChord, displaySemitones, capoFrets, flatsForKey, spellingKey } from '../utils/transpose.js';
import { convertToBrackets } from '../utils/chordStyle.js';
import { usePrefs } from '../context/PrefsContext.jsx';
import ChordDiagram from './ChordDiagram.jsx';
import { resolveChordShape } from '../utils/chordLookup.js';
import { loadCustomChords, loadHiddenChords, chordLibraryVersion, onChordLibraryChange } from '../utils/chordStorage.js';
import { readableChordColor } from '../utils/chordColor.js';

// Preview lyric font (px). Every vertical metric below is a multiple of PV using
// the SAME multipliers as Present's SongBody (fontPx·0.2 line gap, ·0.85 chords,
// ·0.6 labels, etc.). That makes the Preview a faithful 1:PV/fontPx scale of
// Present, so the read-only ink overlay — scaled by the font ratio — lands on the
// same words here as on stage. Changing one without the other reintroduces drift.
const PV = 15;

// Render pre-parsed styled runs. Repeat markers keep the accent color; other
// runs apply the user's bold/italic/color. Chords are rendered separately, so
// their color is unaffected.
// `data-src` carries each run's absolute source offset (see parseStyledRuns) so
// the editor can map a Preview text selection back to raw-text positions when
// styling from the Preview. Offset within a run's text node == source offset.
function StyledRuns({ runs }) {
  return (runs || []).map((r, i) =>
    r.marker
      ? <span key={i} data-src={r.src} className="font-bold text-indigo-400 dark:text-indigo-300">{r.text}</span>
      : <span
          key={i}
          data-src={r.src}
          style={{ fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? 'italic' : undefined, color: r.color || undefined }}
        >{r.text}</span>
  );
}

// Imbed diagram size, derived from the preview's lyric size the same way Present
// derives it from fontPx, so the two agree on how big a diagram is relative to
// the words under it. The CHART size is deliberately independent of "Chord label
// size" — that preference sizes the letters above it, not the fretboard.
//
// The band height is instrument-independent (always 4 fret rows), so holding it
// fixed across a row keeps lyric baselines aligned whether or not a segment
// carries a chord.
const DIAG_SCALE = Math.max(0.4, PV / 20);
const DIAG_BAND  = 76 * DIAG_SCALE;

function OverLyricsLine({ segments, semitones, chordColor, chordFontSize, useFlats, diagramMode, shapeFor, dark, nameScale }) {
  const segs = styleSegments(segments);

  if (diagramMode) {
    return (
      <div className="flex items-end font-mono" style={{ marginBottom: PV * 0.4 }}>
        {segs.map((seg, i) => {
          const displayed = seg.chord ? transposeChord(seg.chord, semitones, useFlats) : null;
          const frets = displayed ? shapeFor(displayed) : null;
          return (
            <div key={i} className="flex flex-col items-start shrink-0" style={{ whiteSpace: 'pre' }}>
              <div className="flex items-end shrink-0" style={{ minHeight: DIAG_BAND }}>
                {frets
                  ? <ChordDiagram chord={{ name: displayed, frets }} scale={DIAG_SCALE} nameScale={nameScale} theme={dark ? 'dark' : 'light'} chordColor={chordColor} />
                  : displayed
                    // Undefined chord → fall back to the name (no shape in the library).
                    ? <span className="font-bold leading-tight self-end pb-0.5" style={{ color: chordColor, fontSize: chordFontSize }}>{displayed + ' '}</span>
                    : null}
              </div>
              {/* No words under these chords — no empty row to reserve. */}
              {lineHasLyrics(segs) && (
                <span className="text-gray-900 dark:text-white leading-snug" style={{ fontSize: PV }}>
                  {seg.text ? <StyledRuns runs={seg.styledRuns} /> : ' '}
                </span>
              )}
            </div>
          );
        })}
      </div>
    );
  }

  return (
    <div className="flex font-mono" style={{ marginBottom: PV * 0.2 }}>
      {segs.map((seg, i) => {
        const displayed = seg.chord ? transposeChord(seg.chord, semitones, useFlats) : null;
        return (
          <div key={i} className="flex flex-col shrink-0" style={{ whiteSpace: 'pre' }}>
            <span
              className="font-bold leading-tight cursor-default select-none"
              style={{ color: displayed ? chordColor : 'transparent', fontSize: chordFontSize, height: chordFontSize * 1.2 }}
            >
              {displayed ? displayed + ' ' : ' '}
            </span>
            {lineHasLyrics(segs) && (
              <span className="text-gray-900 dark:text-white leading-snug" style={{ fontSize: PV }}>
                {seg.text ? <StyledRuns runs={seg.styledRuns} /> : ' '}
              </span>
            )}
          </div>
        );
      })}
    </div>
  );
}

function BracketsLine({ segments, semitones, chordColor, useFlats }) {
  return (
    <p className="font-mono leading-relaxed text-gray-900 dark:text-white whitespace-nowrap" style={{ fontSize: PV, marginBottom: PV * 0.2 }}>
      {styleSegments(segments).map((seg, i) => {
        const displayed = seg.chord ? transposeChord(seg.chord, semitones, useFlats) : null;
        return (
          <span key={i}>
            {displayed && (
              <span className="cursor-default select-none" style={{ color: chordColor }}>
                [{displayed}]
              </span>
            )}
            {seg.text ? <StyledRuns runs={seg.styledRuns} /> : null}
          </span>
        );
      })}
    </p>
  );
}

export default function SongPreview({ text, metadata, displayMode = 'over', displayKey, overlay, showMeta = true, headerRight = null, diagramMode = false, chordPrefs = {}, condensed = false, bottomInset }) {
  const { theme, chordColor: rawChordColor, chordLabelScale, accidentals, instrument } = usePrefs();
  const dark = theme === 'dark';
  // Flip a default black/white chord color to stay readable on this theme.
  const chordColor = readableChordColor(rawChordColor, dark);

  // Diagram-view fingering lookup — the SAME resolver the chord panel and PDF
  // use, so custom shapes and the song's chosen voicing (chordPrefs) are honored,
  // not just built-ins. Read once per instrument, and again when the Chords panel
  // beside this preview saves, changes or deletes a shape.
  const chordsVersion = useSyncExternalStore(onChordLibraryChange, chordLibraryVersion);
  const chordSources = useMemo(() => ({
    custom: loadCustomChords(instrument),
    hidden: new Set(loadHiddenChords(instrument)),
  }), [instrument, chordsVersion]);   // eslint-disable-line react-hooks/exhaustive-deps
  const shapeFor = (name) => resolveChordShape(name, chordPrefs, instrument, chordSources.custom, chordSources.hidden)?.frets || null;
  const diagrams = diagramMode && displayMode === 'over' && instrument !== 'none';
  const chordFontSize = PV * 0.85 * (1 + chordLabelScale / 100); // matches Present's chordPx
  const diagNameScale = 1 + chordLabelScale / 100;
  // View Key, then the capo — one helper, so the Preview, Present, the PDF and
  // the chord diagrams can never disagree about what you are asked to play.
  const semitones = displaySemitones(metadata, displayKey);
  // Spelling of transposed accidentals: auto follows the View Key (displayKey).
  const useFlats = flatsForKey(accidentals, spellingKey(metadata, displayKey));
  // Always convert to ChordPro brackets before parsing — safe for all input
  // formats since convertToBrackets leaves already-bracketed text unchanged.
  // This handles mixed over-lyrics/ChordPro text without rendering gaps.
  const parseText = useMemo(() => convertToBrackets(text || ''), [text]);

  const lines = useMemo(() => {
    const parsed = parseChordPro(parseText);
    // Condensed songs render verbatim — skip section-reference expansion so a
    // compact source (chorus once, later referenced) stays compact on the page.
    return attachSectionLabels(condensed ? parsed : expandSections(parsed));
  }, [parseText, condensed]);

  const isEmpty = !text?.trim();

  return (
    <div className={`flex flex-col h-full rounded-lg overflow-hidden ${dark ? 'bg-gray-900' : 'bg-white border border-gray-200'}`}>
      {/* Preview header */}
      <div className={`px-3 py-2 border-b flex items-center justify-between shrink-0 ${dark ? 'border-gray-800' : 'border-gray-200'}`}>
        <span className={`text-xs font-semibold uppercase tracking-wide ${dark ? 'text-gray-500' : 'text-gray-400'}`}>Preview</span>
        <div className="flex items-center gap-2 min-w-0">
          {displayKey && displayKey !== metadata?.key && (
            <span className="text-xs text-indigo-400 font-mono shrink-0">
              {metadata?.key || '?'} → {displayKey}
            </span>
          )}
          {headerRight}
        </div>
      </div>

      {/* Content — when an overlay canvas is provided, the overlay wrapper below
          gains `position: relative; min-h-full` so the canvas (position:absolute
          inset:0) is anchored below the PREVIEW header and scrolls with lyrics.
          Without an overlay the wrapper is omitted to avoid spurious blank space. */}
      <div className="flex-1 overflow-y-auto overflow-x-hidden p-4" style={bottomInset ? { paddingBottom: bottomInset } : undefined}>
        {(() => {
          if (isEmpty) {
            return (
              <p className={`text-sm text-center mt-8 italic ${dark ? 'text-gray-600' : 'text-gray-400'}`}>
                Start typing to see a preview…
              </p>
            );
          }

          // Preview-only metadata (Key / BPM). Rendered OUTSIDE the overlay
          // wrapper so it can never shift annotation coordinates. Gated by
          // showMeta, which the editor (the only caller) passes false, since the
          // edit fields already show Key/BPM. The default is true only for any
          // future caller; there is no PDF/print path through this file.
          //
          // The ARTIST used to live here for the same reason. It now sits INSIDE
          // the overlay wrapper, matching Present, where the artist was moved into
          // the lyric flow. That move shifts stored ink down by one artist line,
          // which is why annotation strokes carry a layout version: v1 strokes are
          // corrected at render, v2 are drawn against this layout. See
          // ANNOTATION_LAYOUT_VERSION in AnnotationCanvas.jsx. Key/BPM must stay
          // out here — anything added inside the wrapper moves the lyrics again.
          const metaBlock = showMeta && (metadata?.key || metadata?.tempo) ? (
            <div className={`mb-4 pb-3 border-b text-center ${dark ? 'border-gray-800' : 'border-gray-200'}`}>
              {(metadata?.key || metadata?.tempo) && (
                <p className={`text-xs mt-1 ${dark ? 'text-gray-600' : 'text-gray-500'}`}>
                  {metadata.key && <>Key: <span className="text-indigo-400">{displayKey || metadata.key}</span></>}
                  {metadata.key && metadata.tempo && ' · '}
                  {metadata.tempo && <>{metadata.tempo} BPM</>}
                </p>
              )}
            </div>
          ) : null;

          // Overlay-wrapped content: song title + artist + lines.
          //
          // Title/artist are styled to RESEMBLE Present's info block (mono,
          // left-aligned, title 1.4x the body like Present's fontPx * 1.4), so
          // stepping into Present is not jarring. This is cosmetic only: Preview
          // stays at fixed 15px reflowing to the pane, so line breaks and vertical
          // positions still differ from Present and ink does NOT map between the
          // two. Ink mapping needs the full scale model (see the header note); the
          // restyle deliberately does not attempt it.
          const content = (
            <>
              {(metadata?.title || metadata?.artist) && (
                <div style={{ marginBottom: PV * (24 / 28) }}>
                  {metadata?.title && (
                    <h2 className={`font-mono font-bold whitespace-nowrap ${dark ? 'text-white' : 'text-gray-900'}`} style={{ fontSize: PV * 1.4, lineHeight: 1.2 }}>{metadata.title}</h2>
                  )}
                  {metadata?.artist && (
                    <p className={`font-mono whitespace-nowrap ${dark ? 'text-gray-400' : 'text-gray-500'}`} style={{ fontSize: PV, lineHeight: 1.5 }}>{metadata.artist}</p>
                  )}
                </div>
              )}

              {/* Lines */}
              {lines.map((line, i) => {
                const label = line.label ? (
                  <p
                    key={`lbl-${i}`}
                    className="font-sans font-bold text-indigo-500 uppercase tracking-widest"
                    style={{ fontSize: PV, marginTop: i === 0 ? 0 : PV, marginBottom: PV * 0.25 }}
                  >
                    {line.label}
                  </p>
                ) : null;

                let lineContent = null;
                if (line.type === 'empty') {
                  lineContent = <div style={{ height: PV * 0.8 }} />;
                } else if (line.type === 'directive' || line.type === 'comment') {
                  return null;
                } else if (line.type === 'chords') {
                  lineContent = displayMode === 'over'
                    ? <OverLyricsLine segments={line.segments} semitones={semitones} chordColor={chordColor} chordFontSize={chordFontSize} useFlats={useFlats} diagramMode={diagrams} shapeFor={shapeFor} dark={dark} nameScale={diagNameScale} />
                    : <BracketsLine segments={line.segments} semitones={semitones} chordColor={chordColor} useFlats={useFlats} />;
                } else {
                  lineContent = (
                    <p className={`font-mono leading-snug ${dark ? 'text-white' : 'text-gray-900'}`} style={{ fontSize: PV, marginBottom: PV * 0.2, whiteSpace: 'pre' }}>
                      <StyledRuns runs={styleSegments(line.segments)[0]?.styledRuns} />
                    </p>
                  );
                }

                return (
                  <Fragment key={i}>
                    {label}
                    {lineContent}
                  </Fragment>
                );
              })}
            </>
          );

          return (
            <>
              {metaBlock}
              {overlay != null
                ? (
                  // Overlay wrapper. Must structurally match PresentationView's
                  // contentWrapRef — annotation coordinates depend on it. That is
                  // now title + ARTIST + song content. No preview-only elements
                  // inside: Key/BPM stay above, outside this wrapper. Adding
                  // anything else here moves the lyrics down and breaks stored
                  // ink again, which would need another layout version.
                  <div className="relative min-h-full">{content}{overlay}</div>
                )
                : content}
            </>
          );
        })()}
      </div>

    </div>
  );
}
