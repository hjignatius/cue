import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { Save, Search, Trash2, X, ChevronLeft, RotateCcw, Tv, Undo2, Bold, Italic, Eraser, MoreHorizontal, ExternalLink, Sparkles, Globe, Wand2, ListPlus, Loader2, ArrowLeftRight, MessageCircleQuestion, Guitar, ArrowDownToLine, Music, Minimize2, Maximize2, ListTree, FileText, Type, Presentation, RotateCw } from 'lucide-react';
import { CloseCircle } from '../components/CornerClose.jsx';
import { useYouTube } from '../context/YouTubeContext.jsx';
import { youtubeEmbedUrl } from '../utils/youtubeEmbed.js';
import { youtubeSearch } from '../utils/videoCheck.js';
import MetadataForm from '../components/MetadataForm.jsx';
import SettingsPanel from '../components/SettingsPanel.jsx';
import SongPreview from '../components/SongPreview.jsx';
import SongChordPanel from '../components/SongChordPanel.jsx';
import ResizeHandle from '../components/ResizeHandle.jsx';
import { useAutoHideOnScroll } from '../hooks/useAutoHideOnScroll.js';
import SegmentedControl, { PILL_PAD, PILL_BOTTOM, PILL_CLEARANCE } from '../components/SegmentedControl.jsx';
import AiRetryLink from '../components/AiRetryLink.jsx';
import { useCompactChrome, usePhoneLandscape } from '../hooks/useCompactChrome.js';
import { useKeyboardInset } from '../hooks/useKeyboardInset.js';
import RoundButton, { ROUND_FILL_NIGHT, ROUND_FILL_DAY_CHROME, ROUND_SIZE_ACTION, TriangleLeft, TriangleRight, GLASS } from '../components/RoundButton.jsx';
import { saveSong, saveDraft, savePdfBlob, loadSongs } from '../utils/storage.js';
import { loadAnnotation, deleteAnnotation } from '../utils/annotations.js';
import AnnotationCanvas from '../components/AnnotationCanvas.jsx';
import PdfPageStack from '../components/PdfPageStack.jsx';
import { chordListText } from '../utils/pdfChordPaint.js';
import { songHasChords } from '../utils/chordPanelOpen.js';
import { nextPageTurns, hasPageTurns } from '../utils/pageTurns.js';
import { stopCount } from '../utils/pageStops.js';
import PdfAnnotationCanvas from '../components/PdfAnnotationCanvas.jsx';
import { AiWaiting, AiCaution, AiProgress, AiInlineProgress } from '../components/AiCaution.jsx';
import { KEY_NAMES, semitonesBetween, flatsForKey, spellingKey, transposeText, transposeChord, displaySemitones, chordId } from '../utils/transpose.js';
import { detectChordStyle, convertToOver, convertToBrackets, bracketSourceMap } from '../utils/chordStyle.js';
import { hasApiKey, findMusicOnline, cleanUpChart, detectStructure, fillSongDetails, readSongDetails, READ_ONLY_FIELDS, askMusic, transposeAdvice, chordShapesFor, alternateVoicings, FILL_FIELDS, escalatedTierLabel } from '../lib/ai.js';
import { condenseStructure, expandStructure } from '../utils/condense.js';
import { DEFAULT_TIME_SIG } from '../utils/timeSig.js';
import ChordDiagram from '../components/ChordDiagram.jsx';
import { detectChords, normalizeChordName } from '../utils/chordDetect.js';
import { getActiveChords, getActiveTuning } from '../data/chordLibraries.js';
import { loadCustomChords, mutateCustomChords, chordLibraryVersion, onChordLibraryChange } from '../utils/chordStorage.js';
import { planLineRemoval, applyLineRemoval } from '../utils/liftLines.js';
import { readChartMetadata } from '../utils/readChart.js';
import { extractPdfText } from '../utils/pdfjs.js';
import { shapesForName, resolveChordShape } from '../utils/chordLookup.js';
import { shapeNotes } from '../utils/notes.js';
import { styleRange } from '../utils/styleText.js';
import { hideCodes, editHidden, pasteHidden, spliceHidden, replaceAllHidden, shownStyles } from '../utils/styleHide.js';
import { blankTab, tabStringNames, insertBlock } from '../utils/blankTab.js';
import { chordChange } from '../utils/chordGuard.js';
import { usePrefs } from '../context/PrefsContext.jsx';
import { useResizePanel } from '../hooks/useResizePanel.js';
import { useIsNarrow } from '../hooks/useIsNarrow.js';
import { stageProgress, advanceStage } from '../utils/aiStage.js';
import { useAiAbort } from '../hooks/useAiAbort.js';
import { dismissOnOutside } from '../utils/overlayDismiss.js';

// Fill in song details: the wording for the shared stage mapper. See
// utils/aiStage.js for why the weights are what they are.
const FILL_STAGE = { writeLabel: 'Filling in the details…', unit: 'field' };
const FIND_STAGE = { idleLabel: 'Searching the web…', writeLabel: 'Listing what it found…', unit: 'source' };
const VOICING_STAGE = { idleLabel: 'Working out the fingerings…', writeLabel: 'Working out the fingerings…', unit: 'voicing' };
const fillProgress = (stage, hasChart) =>
  stageProgress(stage, { ...FILL_STAGE, idleLabel: hasChart ? 'Reading the chart…' : 'Identifying the song…' });

// Touch target for the editor's panel-resize handles. The visible strip stays
// 3px; this is the invisible grab area around it.
//
// Present's chord handle uses the full 44px MIN_TOUCH_TARGET, and it can afford
// to: the target grows rightward INTO the panel it resizes, and Present's chord
// panel is readonly, so there is nothing underneath for it to swallow. The
// editor's is not — you tap those diagrams to change a voicing — and the preview
// pane's text is selectable for styling. 22 is the compromise: nearly double the
// old 12, and still clear of the first chord diagram's body.
const EDITOR_HANDLE_HIT = 22;

const DEFAULT_METADATA = { title: '', artist: '', key: '', tempo: '', duration: '', timeSig: DEFAULT_TIME_SIG };

// The chord-library pref id ('ukulele_gcea' | 'baritone_dgbe' | 'guitar' | 'none')
// → a plain instrument word for the AI, so "find music online" can favour the
// user's instrument. 'none' falls back to guitar (the most common chord source).
function chordLibraryToInstrument(id) {
  if (id === 'ukulele_gcea') return 'ukulele';
  if (id === 'baritone_dgbe') return 'baritone ukulele';
  return 'guitar';
}

// Lyric-styling palette. Each color is a single hex that must read on BOTH the
// light Preview and the dark Present background, so these are mid-tone (~-600);
// yellow is deepened to stay legible on white. Matches the {c=#hex} markup.
const STYLE_COLORS = [
  { name: 'Red',    hex: '#dc2626' },
  { name: 'Orange', hex: '#ea580c' },
  { name: 'Yellow', hex: '#ca8a04' },
  { name: 'Green',  hex: '#16a34a' },
  { name: 'Blue',   hex: '#2563eb' },
  { name: 'Purple', hex: '#9333ea' },
];

// Visible label inside a pill button (white via RoundButton's text-white).
function PillLabel({ children }) {
  return <span className="text-sm font-medium leading-none whitespace-nowrap">{children}</span>;
}

// Anchored popover for the compact toolbar's overflow actions. Hand-built (no
// menu library): focus enters on open, Up/Down cycle the items, Escape and an
// outside press close it, and the caller returns focus to the trigger. Items are
// whatever the caller renders with role="menuitem", so conditional entries never
// leave a gap — the arrow keys just walk what is actually present.
function OverflowMenu({ open, onClose, children, dark }) {
  const menuRef = useRef(null);
  // { above, maxH } — resolved from the anchor's position before first paint.
  const [pos, setPos] = useState(null);

  // Placement. iPhone landscape puts the toolbar past the vertical midpoint, so
  // a menu that always drops downward runs off the bottom; when there is more
  // room above the trigger than below, it opens upward instead. Either way the
  // height is clamped to the room on the chosen side so a long menu scrolls
  // rather than escaping the viewport.
  //
  // Measured against visualViewport, not innerHeight, so the on-screen keyboard
  // (which shrinks the visual viewport without changing innerHeight) re-runs
  // this and re-clamps.
  useLayoutEffect(() => {
    if (!open) return;
    const el = menuRef.current;
    const anchor = el?.parentElement;
    if (!el || !anchor) return;

    const GAP = 4;     // matches the mt-1 / mb-1 offset
    const MARGIN = 8;  // never flush against the viewport edge

    const measure = () => {
      const vv = window.visualViewport;
      const vTop = vv?.offsetTop ?? 0;
      const vH = vv?.height ?? window.innerHeight;
      const a = anchor.getBoundingClientRect();
      const below = vTop + vH - a.bottom - GAP - MARGIN;
      const above = a.top - vTop - GAP - MARGIN;
      const wanted = el.scrollHeight;
      const flip = below < wanted && above > below;
      setPos({ above: flip, maxH: Math.max(96, Math.round(flip ? above : below)) });
    };

    measure();
    const vv = window.visualViewport;
    vv?.addEventListener('resize', measure);
    vv?.addEventListener('scroll', measure);
    return () => {
      vv?.removeEventListener('resize', measure);
      vv?.removeEventListener('scroll', measure);
    };
  }, [open]);

  useEffect(() => {
    if (!open) { setPos(null); return; }
    menuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    function onPointerDown(e) {
      // The trigger has its own toggle; ignore presses that land on it so a tap
      // there closes rather than immediately reopening.
      if (menuRef.current?.parentElement?.contains(e.target)) return;
      onClose();
    }
    function onKey(e) {
      if (e.key === 'Escape') { e.preventDefault(); onClose(); return; }
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
      e.preventDefault();
      const items = [...(menuRef.current?.querySelectorAll('[role="menuitem"]') ?? [])];
      if (!items.length) return;
      const i = items.indexOf(document.activeElement);
      const next = e.key === 'ArrowDown'
        ? (i + 1) % items.length
        : (i - 1 + items.length) % items.length;
      items[next]?.focus();
    }
    document.addEventListener('pointerdown', onPointerDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointerDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  return (
    <div
      ref={menuRef}
      role="menu"
      aria-orientation="vertical"
      className={`absolute right-0 ${pos?.above ? 'bottom-full mb-1' : 'top-full mt-1'} z-40 min-w-[14rem] rounded-xl border shadow-xl overflow-y-auto ${
        dark ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-200'
      }`}
      style={{
        // Never render under the notch/home indicator or the rounded corner.
        marginRight: 'env(safe-area-inset-right)',
        // env() is folded in here rather than in the JS measurement because the
        // insets are only knowable to CSS.
        maxHeight: pos
          ? `calc(${pos.maxH}px - env(safe-area-inset-${pos.above ? 'top' : 'bottom'}))`
          : undefined,
      }}
    >
      {children}
    </div>
  );
}

// Ordered, de-duplicated symbols from the stored palette string — one entry per
// code point (for..of iterates code points, so surrogate-pair glyphs stay whole)
// with whitespace dropped, so the user can space their symbols out for legibility
// in the edit field without those spaces becoming grid cells.
function parseSymbols(str) {
  const seen = new Set();
  const out = [];
  for (const ch of str || '') {
    if (/\s/.test(ch) || seen.has(ch)) continue;
    seen.add(ch);
    out.push(ch);
  }
  return out;
}

// Insert-a-character palette anchored under the Text toolbar's Ω button. The grid
// is derived from `symbols` (click a glyph to insert at the cursor); the field
// below is the palette itself — type or paste to curate, delete to remove. Stays
// open after an insert so a run of arrows can be entered in one go; Escape or an
// outside press closes it. Below the grid, Blank tab drops a tab for the
// current instrument's strings at the cursor and closes the menu.
function SymbolMenu({ open, onClose, symbols, onInsert, onChange, onInsertTab, tabStrings, dark }) {
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    function onDown(e) {
      // Ignore the trigger (its own onClick toggles) so a tap there closes.
      if (ref.current?.parentElement?.contains(e.target)) return;
      onClose();
    }
    function onKey(e) { if (e.key === 'Escape') { e.preventDefault(); onClose(); } }
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey);
    };
  }, [open, onClose]);

  if (!open) return null;
  const list = parseSymbols(symbols);
  return (
    <div
      ref={ref}
      role="menu"
      aria-label="Insert symbol"
      className={`absolute right-0 top-full mt-1 z-40 w-64 rounded-xl border shadow-xl p-2 ${
        dark ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-200'
      }`}
      style={{ marginRight: 'env(safe-area-inset-right)' }}
    >
      {list.length ? (
        <div className="grid grid-cols-8 gap-1 max-h-40 overflow-y-auto">
          {list.map((ch, i) => (
            <button
              key={ch + i}
              type="button"
              role="menuitem"
              onClick={() => onInsert(ch)}
              title={`Insert ${ch}`}
              className={`h-8 flex items-center justify-center rounded text-lg leading-none ${
                dark ? 'hover:bg-gray-800 text-gray-100' : 'hover:bg-gray-100 text-gray-900'
              }`}
            >
              {ch}
            </button>
          ))}
        </div>
      ) : (
        <p className={`px-1 py-2 text-xs ${dark ? 'text-gray-500' : 'text-gray-400'}`}>
          No symbols yet — add some below.
        </p>
      )}
      {onInsertTab && (
        <div className={`mt-2 pt-2 border-t ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
          <button
            type="button"
            role="menuitem"
            onClick={() => { onInsertTab(); onClose(); }}
            title="Insert a blank tab at the cursor"
            className={`w-full flex items-center justify-between gap-2 px-2 py-1.5 rounded text-sm text-left ${
              dark ? 'hover:bg-gray-800 text-gray-100' : 'hover:bg-gray-100 text-gray-900'
            }`}
          >
            <span>Blank tab</span>
            <span className={`font-mono text-xs ${dark ? 'text-gray-500' : 'text-gray-400'}`}>{tabStrings.join(' ')}</span>
          </button>
        </div>
      )}
      <div className={`mt-2 pt-2 border-t ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
        <label className={`block text-[0.6875rem] mb-1 ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
          Your symbols — type or paste, then click one above
        </label>
        {/* stopPropagation on mousedown so the symbolBar's selection-preserving
            preventDefault doesn't block this field from taking focus. */}
        <input
          value={symbols}
          onChange={e => onChange(e.target.value)}
          onMouseDown={e => e.stopPropagation()}
          spellCheck={false}
          placeholder="↑ ↓ ← → …"
          className={`w-full px-2 py-1.5 text-lg rounded border outline-none focus:border-indigo-500 ${
            dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'
          }`}
        />
      </div>
    </div>
  );
}

// Where the ruler puts its indigo mark, in characters.
//
// NOT the column Present wraps at — it used to be, and the comment here said so
// long after it stopped being true. Present has no fixed column any more: it sizes
// each song to its OWN widest line and shrinks the type to fit, so the point where
// that starts depends on the screen and on the size you have chosen, not on a
// number in this file. (The Settings-driven width the old comment promised was
// dropped; nothing is coming to replace this.)
//
// It is a RULE OF THUMB, and a useful one — past about here, Present starts trading
// size for width, so the mark says "beyond this, the type on stage gets smaller".
// That is what it is for; do not "correct" it to a wrap column that no longer exists.
const LYRIC_TARGET_CHARS = 65;
// Editor textarea metrics: p-4 padding (16px) and text-sm monospace (14px).
const TA_PAD = 16;
const TA_FONT = '14px ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace';

// The width of one character in the text box, measured from the real font.
function useCharAdvance() {
  const [advance, setAdvance] = useState(8.4);
  useEffect(() => {
    try {
      const ctx = document.createElement('canvas').getContext('2d');
      ctx.font = TA_FONT;
      const w = ctx.measureText('0'.repeat(50)).width / 50;
      if (w > 0) setAdvance(w);
    } catch { /* keep fallback */ }
  }, []);
  return advance;
}

// The ruler's target mark carried down the text box as a faint dotted line. It
// sits BEHIND the textarea (which is see-through for it), so it can't be tapped
// or selected and never crosses in front of a letter.
function TargetLine({ textareaRef, target, dark }) {
  const lineRef = useRef(null);
  const advance = useCharAdvance();
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const sync = () => {
      if (lineRef.current) lineRef.current.style.transform = `translateX(${-ta.scrollLeft}px)`;
    };
    ta.addEventListener('scroll', sync);
    sync();
    return () => ta.removeEventListener('scroll', sync);
  }, [textareaRef]);
  const ink = dark ? 'rgba(129,140,248,0.45)' : 'rgba(99,102,241,0.45)'; // indigo-400 / indigo-500
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      <div
        ref={lineRef}
        data-target-line
        className="absolute inset-y-0"
        style={{
          left: TA_PAD + target * advance, width: 1,
          backgroundImage: `repeating-linear-gradient(to bottom, ${ink} 0 2px, transparent 2px 6px)`,
        }}
      />
    </div>
  );
}

// Passive character ruler across the top of the editor's text area. Ticks every
// 5 columns (labels every 10), plus a distinct marker at the target width. Stays
// aligned to the textarea columns and scrolls horizontally with it.
function CharRuler({ textareaRef, text, target, dark }) {
  const trackRef = useRef(null);
  const advance = useCharAdvance(); // so ticks land on character cells
  const [cols, setCols] = useState(target + 20);

  // Keep the ruler aligned to horizontal scroll, and widen it to cover the
  // longest line so scrolling right never runs past the ticks.
  useEffect(() => {
    const ta = textareaRef.current;
    if (!ta) return;
    const sync = () => {
      if (trackRef.current) trackRef.current.style.transform = `translateX(${-ta.scrollLeft}px)`;
      const need = Math.ceil((ta.scrollWidth - TA_PAD) / advance) + 5;
      setCols(c => (need > c ? need : c));
    };
    ta.addEventListener('scroll', sync);
    sync();
    return () => ta.removeEventListener('scroll', sync);
  }, [textareaRef, advance, text]);

  const tickCol   = dark ? '#4b5563' : '#cbd5e1'; // gray-600 / slate-300
  const labelCol  = dark ? '#9ca3af' : '#6b7280'; // gray-400 / gray-500
  const targetCol = '#6366f1';                    // indigo-500

  const ticks = [];
  for (let c = 5; c <= cols; c += 5) {
    if (c === target) continue; // drawn as the distinct marker instead
    const x = TA_PAD + c * advance;
    const major = c % 10 === 0;
    ticks.push(<div key={`t${c}`} className="absolute bottom-0" style={{ left: x, width: 1, height: major ? 9 : 5, background: tickCol }} />);
    if (major) ticks.push(
      <div key={`l${c}`} className="absolute top-0 text-[0.5625rem] leading-none tabular-nums" style={{ left: x, transform: 'translateX(-50%)', color: labelCol }}>{c}</div>
    );
  }
  const tx = TA_PAD + target * advance;

  return (
    <div className={`relative shrink-0 h-[1.375rem] overflow-hidden select-none border-b ${dark ? 'border-gray-800 bg-gray-950' : 'border-gray-200 bg-white'}`} aria-hidden="true">
      <div ref={trackRef} className="absolute inset-0 will-change-transform">
        {ticks}
        {/* Target-width marker — the one that matters. */}
        <div className="absolute top-0 bottom-0" style={{ left: tx, width: 2, background: targetCol }} />
        <div className="absolute top-0 px-0.5 text-[0.5625rem] leading-none font-semibold tabular-nums rounded-sm" style={{ left: tx, transform: 'translateX(-50%)', color: '#fff', background: targetCol }}>{target}</div>
      </div>
    </div>
  );
}


// A chord diagram shrunk to an icon: a nut, three strings and two stopped notes.
//
// Hand-drawn rather than a scaled-down ChordDiagram — that component draws a name
// label and is proportioned to be read, neither of which survives 18px. Drawn on
// lucide's 24px grid so it sits in a row of lucide icons without looking like a
// guest.
//
// The proportions are the whole trick and were settled by rendering candidates at
// the size they are actually used. Fret lines and lucide's 2px stroke both had to
// go: at 18px a dot sitting on a 2px string is only a slight thickening of it and
// disappears, and a nut plus two fret lines reads as a hash, not a chord. Thin
// strings (1.4) against fat dots (r=3) is what makes the shape legible small.
function ChordGlyph({ size = 18 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
         strokeWidth={1.4} strokeLinecap="round" aria-hidden="true">
      <path d="M3 5h18" strokeWidth={3} />
      {[6, 12, 18].map(x => <path key={x} d={`M${x} 5v15`} />)}
      <circle cx="6"  cy="10"   r="3" fill="currentColor" stroke="none" />
      <circle cx="18" cy="15.5" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}

// The three chord formats, each drawn as the thing itself and nothing else. The
// first version put a lyric line under every one to show WHERE the chord sits;
// at 18px that line ate half the box and left the chord too small to read, so it
// is gone and each glyph gets the whole square.
//
// Brackets is drawn as paths rather than the characters "[]": mono text wide
// enough to read would overflow a 24-unit box at two characters, where paths fill
// it exactly. Imbed reuses ChordGlyph — Cue's existing mark for a chord diagram,
// already tuned for this size — rather than inventing a second fretboard.
function FormatIcon({ kind, size = 18 }) {
  if (kind === 'imbed') return <ChordGlyph size={size} />;
  if (kind === 'brackets') {
    return (
      <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
           strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M10 4H6v16h4" />
        <path d="M14 4h4v16h-4" />
      </svg>
    );
  }
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      <text
        x="12" y="12" textAnchor="middle" dominantBaseline="central"
        fontFamily="ui-monospace, SFMono-Regular, Menlo, monospace"
        fontSize="21" fontWeight="700" fill="currentColor"
      >C</text>
    </svg>
  );
}

export default function EditorView({ song, onBack, onSaved, onPresent, onReturn, setlistSongs, setlistIdx, onSetlistNavigate, annotationStamp = 0, editorApi, backLabel = 'Back to Library' }) {
  const { theme, chordColor, chordDiagramSize, accidentals, symbols, instrument, aiLevel, showStyleCodes, updatePref } = usePrefs();
  // 'none' turns chord diagrams off entirely: no panel, no toggle, no Chords tab.
  const chordsAvailable = instrument !== 'none';
  const imbedAvailable  = chordsAvailable;
  const dark = theme === 'dark';
  const isNarrow = useIsNarrow();
  const phoneWide = useIsNarrow(640); // an upright phone

  const [text, setText]         = useState(song?.text || '');
  const [metadata, setMetadata] = useState({ ...DEFAULT_METADATA, ...(song?.metadata || {}) });
  const [songId, setSongId]     = useState(song?.id || null);
  // Per-song foot-pedal behavior (top-level song field, not metadata). A new
  // song seeds from the prior global preference; type rides through unchanged so
  // editing a pdf song keeps it a pdf.
  //
  // Mutable because a still-EMPTY text song can become a pdf song here: the
  // blank editor offers "Load PDF", which flips the type. Loading over a text
  // song that has content is never offered — that would strand the chart.
  const [songType, setSongType] = useState(song?.type || 'text');
  // A PDF the user just picked, held in memory until Save: the pdfs store is
  // keyed by song id, and a brand-new song has no id to key it under yet.
  const [pendingPdf, setPendingPdf] = useState(null);
  // Quarter turns clockwise for a sheet scanned upside down or sideways. Saved
  // with the song; Present, the preview and PDF exports all draw it turned.
  const [pdfRotate, setPdfRotate] = useState(song?.pdfRotate || 0);
  const [pdfPageTurns, setPdfPageTurns] = useState(song?.pdfPageTurns || {});
  // Where a pedal press stops on its pages (pageStops.js), and whether they are
  // being set. Measured down the page as shown, so turning one takes its stops.
  const [pdfStops, setPdfStops] = useState(song?.pdfStops || {});
  const [settingStops, setSettingStops] = useState(false);
  const [pdfPages, setPdfPages] = useState(0);
  // The chords Cue found printed in the PDF's text, so it can show the page in
  // another key. None for a scan; null until the PDF has opened.
  const [pdfChordNames, setPdfChordNames] = useState(null);
  const pdfChordCount = pdfChordNames ? pdfChordNames.length : null;
  const [pdfErr, setPdfErr]         = useState('');
  // Per-song Full Page mode (top-level song field, not metadata). Off by default:
  // continuous scroll. On: discrete full pages. Applies to text and pdf alike.
  const [fullPage, setFullPage] = useState(song?.fullPage === true);

  const [displayMode, setDisplayMode] = useState(() => {
    if (song?.chordStyle) return song.chordStyle;
    return detectChordStyle(song?.text || '') || 'over';
  });

  // previewFormat: how the preview/Present renders. Kept equal to displayMode now
  // (one Format control drives both); seeded the same way for older songs.
  const [previewFormat, setPreviewFormat] = useState(() =>
    song?.previewMode || (song?.chordStyle ?? (detectChordStyle(song?.text || '') || 'over'))
  );

  const [chordPrefs, setChordPrefs]         = useState(song?.chordPrefs ?? {});
  // A PDF whose chords are only diagrams has them drawn again in the new key,
  // with the shapes this song is set to play (pdfChordPaint.js).
  const chordsVersion = useSyncExternalStore(onChordLibraryChange, chordLibraryVersion);
  const pdfChordShapes = useMemo(() => ({
    shapeOf: (name) => resolveChordShape(name, chordPrefs, instrument)?.frets || null,
    strings: getActiveTuning(instrument).length,
    key: `${instrument}|${chordsVersion}|${JSON.stringify(chordPrefs)}`,
  }), [chordPrefs, instrument, chordsVersion]);
  // Side-by-side preview pane. No longer switchable — its toggle was removed on
  // request — so this is now a constant.
  //
  // It stays ON, which is what it always defaulted to. A PDF song's sheet is
  // drawn INSIDE this pane, so switching it off would leave a PDF song showing an
  // empty text box and nothing else; the Ink overlay renders here too. Turning
  // the pane off needs both of those handled first.
  const [showPreview] = useState(true);   // eslint-disable-line no-unused-vars
  // Per-song "Imbed" — over-lyrics shows chord shapes (diagrams) instead of
  // names. Over-lyrics only; non-phone only. Persisted with the song.
  const [embed, setEmbed]                   = useState(song?.embed === true);
  // condensed: show the song verbatim (no section-reference expansion) so a
  // Condense-tool result actually fits the page. Toggled off = "expand" again.
  const [condensed, setCondensed]           = useState(song?.condensed === true);
  // Effective chord-panel visibility: the user toggle AND chords being available.
  // The chord panel follows the INSTRUMENT and nothing else: on for ukulele,
  // baritone or guitar, off for None. That was already the behaviour for anyone
  // who never touched the toggle, and the toggle has now gone — so this is one
  // fact in one place rather than a switch that could disagree with the setting
  // behind it.
  const chordsOn = chordsAvailable;
  const [narrowTab, setNarrowTab]           = useState('editor');
  // Phone portrait (width) or phone landscape (height) — the editor chrome
  // collapses in both. iPad and desktop are unaffected.
  const compactChrome = useCompactChrome();
  const phoneLandscape = usePhoneLandscape();
  // Imbed draws diagrams, so all it needs is an instrument to draw them from.
  //
  // It is NOT excluded on a phone, which I had it doing: Present's SongBody gates
  // diagrams on `embed && over && instrument !== 'none'` with no mention of screen
  // size, so setting Imbed on a phone genuinely changes what you perform from.
  // Only the EDITOR'S preview pane ignores it there, because that pane is too
  // small to show a diagram usefully — which is a statement about the pane, not
  // about the format.
  // One panel at a time on every phone, whichever way it is held; side by side
  // everywhere else (iPad, desktop, an unfolded phone). Sideways used to be side
  // by side too, and three panels in 740px left none of them wide enough
  // (Howard, 2026-12-29).
  const oneAtATime = compactChrome;
  const sideways   = compactChrome && phoneLandscape;
  // Lifts the floating panel pill clear of the on-screen keyboard; 0 otherwise.
  const kbInset = useKeyboardInset();
  // An iPhone held sideways: about 360px tall, of which the chrome used to take
  // 300 and leave two lines of song (2026-12-29). There, and ONLY there, the
  // metadata form waits behind a Details button; everywhere else it always
  // shows, which is Howard's rule for it.
  const [detailsOpen, setDetailsOpen] = useState(false);
  // Words on the buttons, if this phone is long enough sideways to hold them.
  const shortSideways = useIsNarrow(700);
  const roomy = sideways && !shortSideways;
  // Typing in the song sideways. An iPhone's keyboard and the ✓ bar above it leave
  // some 120px of 400 (his screenshot, 2026-12-29), so everything but the words
  // steps aside: title, toolbar, heading, ruler, panel selector. ✓ closes the
  // keyboard, which brings it all back.
  //   null, or { height, top }: the strip left to draw in. height 0 = not known.
  const [textFocused, setTextFocused] = useState(false);
  const [typingBox, setTypingBox] = useState(null);
  const typing = !!typingBox;
  // A Bluetooth keyboard or a mouse: no on-screen keyboard to make room for, and
  // no ✓ bar to bring the buttons back with, so nothing steps aside. The phone
  // doesn't say one is connected; a mouse click does, and so does any key the
  // on-screen keyboard hasn't got.
  // A finger afterwards undoes the mouse, which may have been put away.
  const [realKeys, setRealKeys] = useState(null); // null | 'mouse' | 'keys'
  useEffect(() => {
    if (!sideways) return;
    const onKey = (e) => {
      if (e.metaKey || e.ctrlKey || e.altKey || /^(Arrow|Escape$|Tab$|Home$|End$|Page|F\d)/.test(e.key)) setRealKeys('keys');
    };
    const onPointer = (e) => setRealKeys(was => was === 'keys' ? was : e.pointerType === 'mouse' ? 'mouse' : null);
    window.addEventListener('keydown', onKey, true);
    window.addEventListener('pointerdown', onPointer, true);
    return () => {
      window.removeEventListener('keydown', onKey, true);
      window.removeEventListener('pointerdown', onPointer, true);
    };
  }, [sideways]);
  useEffect(() => {
    if (!sideways || !textFocused || realKeys) { setTypingBox(null); return; }
    const vv = window.visualViewport;
    // The full height, from whichever source still knows it. innerHeight alone
    // was not enough: on a real iPhone it shrank along with the keyboard, the
    // two agreed, and nothing ever happened.
    const before = vv?.height || 0;
    const full = () => Math.max(window.innerHeight, document.documentElement.clientHeight, before);
    const update = () => {
      if (!vv || full() - vv.height <= 80) return false;
      const height = Math.round(vv.height), top = Math.round(vv.offsetTop);
      setTypingBox(b => (b && b.height === height && b.top === top ? b : { height, top }));
      return true;
    };
    update();
    vv?.addEventListener('resize', update);
    vv?.addEventListener('scroll', update);
    // No sign of a keyboard, but the song has the caret: make the room anyway.
    const anyway = setTimeout(() => { if (!update()) setTypingBox(b => b || { height: 0, top: 0 }); }, 700);
    return () => {
      clearTimeout(anyway);
      vv?.removeEventListener('resize', update);
      vv?.removeEventListener('scroll', update);
    };
  }, [sideways, textFocused, realKeys]);
  // Keep the caret's line in the part that is certainly clear of the keyboard and
  // its bar, whatever height the phone reports: the first four lines or so.
  function keepCaretInView() {
    const ta = textareaRef.current;
    if (!ta) return;
    const css = getComputedStyle(ta);
    const lineH = parseFloat(css.lineHeight) || 23;
    const y = parseFloat(css.paddingTop) + (ta.value.slice(0, ta.selectionEnd).split('\n').length - 1) * lineH;
    const clear = Math.min(ta.clientHeight, lineH * 4.5);
    if (y < ta.scrollTop) ta.scrollTop = Math.max(0, y - lineH);
    else if (y + lineH > ta.scrollTop + clear) ta.scrollTop = y - lineH * 2;
  }
  useEffect(() => {
    if (!typing) return;
    // iOS slides the page up to show the caret where it WAS. The song has moved
    // up since, so slide back and bring the caret's line into the strip instead.
    const settle = () => { window.scrollTo(0, 0); keepCaretInView(); };
    const frame = requestAnimationFrame(settle);
    const later = setTimeout(settle, 350); // after the keyboard has finished rising
    return () => { cancelAnimationFrame(frame); clearTimeout(later); };
  }, [typing]); // eslint-disable-line react-hooks/exhaustive-deps
  // The panel selector floats at the bottom, whichever way the phone is held, and
  // what scrolls behind it needs clearance. Upright it rides above the keyboard;
  // sideways it would cover half of the few lines left, so it waits.
  const floatingPill = oneAtATime && !typing;
  // It slides away as you scroll down and returns on the way up, as in the Library.
  const [panesEl, setPanesEl] = useState(null);
  const pillHidden = useAutoHideOnScroll(
    () => (floatingPill ? panesEl : null),
    `${floatingPill}:${!!panesEl}:${narrowTab}:${songId}`,
    { within: true },
  );
  // Sideways the Preview runs on behind the selector, as the text does: stopping
  // above it left two lines. A PDF's pages scroll in the outer box, which does already.
  const previewUnderPill = sideways && songType !== 'pdf';
  // Format toggle (OL/B) sits inline on the compact toolbar at every phone width
  // now that Find/Save/Revert are icon-only and free up the room — so it's no
  // longer tucked in the overflow menu (which then appears only for annotations).
  const formatsInline = compactChrome;
  // Shared by the in-toolbar (sm) and compact (lg) renderings of the selector.
  const panelOptions = [
    { id: 'text',    label: 'Text',    icon: <Type size={18} strokeWidth={2} /> },
    { id: 'preview', label: 'Preview', icon: <Presentation size={18} strokeWidth={2} /> },
    ...(chordsAvailable ? [{ id: 'chords', label: 'Chords', icon: <ChordGlyph size={18} /> }] : []),
  ];
  const setPanelFromOption = (id) => setNarrowTab(id === 'text' ? 'editor' : id);
  // If chords get turned off (instrument → none) while the narrow Chords tab is
  // active, fall back to the editor so no blank panel is shown.
  useEffect(() => {
    if (!chordsAvailable && narrowTab === 'chords') setNarrowTab('editor');
  }, [chordsAvailable, narrowTab]);

  // Compact-toolbar overflow menu. The anchor wraps the trigger so focus can be
  // returned to it on close (RoundButton renders its own button).
  const [menuOpen, setMenuOpen] = useState(false);
  const [symbolOpen, setSymbolOpen] = useState(false);
  const menuAnchorRef = useRef(null);
  const closeMenu = useCallback(() => {
    setMenuOpen(false);
    menuAnchorRef.current?.querySelector('button')?.focus();
  }, []);
  // Run a menu action and dismiss, without stealing focus back to the trigger
  // when the action itself moves focus (Find) or opens a dialog (Revert).
  const runFromMenu = (fn) => { setMenuOpen(false); fn(); };
  const runFromAiMenu = (fn) => { setAiMenuOpen(false); fn(); };
  // Text-labelled rows, matching the enclosed/text-first direction of this work.
  const menuItem = `w-full flex items-center gap-2 px-3 py-3 text-sm text-left cursor-pointer outline-none ${
    dark ? 'text-gray-200 hover:bg-gray-800 focus:bg-gray-800' : 'text-gray-800 hover:bg-gray-100 focus:bg-gray-100'
  }`;
  const dangerItem = dark ? 'text-red-400' : 'text-red-600';
  const [displayKey, setDisplayKey]     = useState(song?.displayKey || '');
  // A song handed back by Present can carry edits that were never saved: the
  // editor's Present button takes them along as they stand. `unsavedFrom` (the
  // last-saved state, for Revert) says so, and the editor opens with Save lit —
  // without it they looked saved, and leaving quietly threw them away.
  const [isDirty, setIsDirty]           = useState(() => !!song?.unsavedFrom);
  // AI menu + actions. `aiReady` tracks whether a key is saved (kept fresh via
  // the cue:ai-key event so saving in Settings lights the button up live).
  // `aiBusy` names the in-flight action; `aiMsg` is a transient status line.
  const [aiMenuOpen, setAiMenuOpen]     = useState(false);
  const [aiReady, setAiReady]           = useState(() => hasApiKey());
  const [aiBusy, setAiBusy]             = useState('');   // '' | 'clean' | 'find' | 'fill'
  // Fill-in-details runs in two steps. Step 1 (fillAsk) shows what the song has
  // now and asks which fields to work out; fillSkip holds only the UNTICKED ones,
  // so everything starts ticked with nothing to seed. fillFields is what step 1
  // settled on, kept so "try again — smarter" re-runs the same selection.
  const [fillAsk, setFillAsk]           = useState(false);
  // Where the answer comes from. 'web' searches for facts about the recording;
  // 'chart' reads what the pasted text already says and offers to lift the
  // header out of the song. Same dialog, same rows — only the source differs.
  const [fillMode, setFillMode]         = useState('web');
  const [fillSkip, setFillSkip]         = useState({});
  const [fillFields, setFillFields]     = useState([]);
  // What the song held when these suggestions arrived. Without it, a suggestion
  // that merely AGREES with the song is indistinguishable from one the user
  // applied — both just satisfy `metadata[field] === value`.
  const [fillBaseline, setFillBaseline] = useState({});
  const { startAi, cancelAi }           = useAiAbort();
  const [aiMsg, setAiMsg]               = useState('');
  // 0-100 for the in-place toolbar tools. A bar where the "…ing" words used to
  // be: same information, a fifth of the width, and the toolbar is a row whose
  // spare width belongs to the buttons.
  const [aiPct, setAiPct]               = useState(0);
  // Which in-place tool just ran (null = nothing to escalate), so the status line
  // can offer a "Try again — smarter" that re-runs it on the stronger model.
  const [aiRetry, setAiRetry]           = useState(null); // null | 'clean' | 'structure' | 'condense'
  // The model that produced what the status line is reporting, so the offer
  // beside it knows whether anything is left above it. Set on every successful
  // run, not only the escalatable ones — once there is nothing smarter, the offer
  // is replaced by a line saying so rather than quietly disappearing.
  const [aiRetryModel, setAiRetryModel] = useState(undefined);
  function retrySmarter(model) {
    const k = aiRetry; setAiRetry(null);
    if (k === 'clean') runCleanup(model);
    else if (k === 'structure') runDetectStructure(model);
  }
  const [findResult, setFindResult]     = useState(null); // null | { loading, error, items }
  const [findStage, setFindStage]       = useState(null);
  const [fillResult, setFillResult]     = useState(null); // null | { loading, error, suggest }
  // Live progress for the run above. `pct` is carried ON the stage rather than
  // derived at render so it can be clamped monotonic: search events and write
  // events come from different counters, and a bar that ever goes backwards
  // reads as a fault in the thing it is measuring.
  const [fillStage, setFillStage]       = useState(null);
  const [adviceResult, setAdviceResult] = useState(null);
  const [advicePct, setAdvicePct]       = useState(0); // null | { loading, error, data }
  const [chordResult, setChordResult]   = useState(null); // null | { loading, error, shapes:[{name,frets}], missing:[names] }
  const [addedChords, setAddedChords]   = useState([]);   // shapes added this session, shown live in the panel
  // Find alternate voicings. Two steps in one dialog: `chord` null means the
  // chord picker is showing, and nothing has been asked of the model yet.
  const [voicings, setVoicings]         = useState(null); // null | { chord, loading, error, list, added, model }
  const [voicingStage, setVoicingStage] = useState(null);
  // What the model says it is working out, while it is working it out.
  const [voicingThought, setVoicingThought] = useState('');
  const [askOpen, setAskOpen]           = useState(false);
  const [askQuestion, setAskQuestion]   = useState('');
  const [askAnswer, setAskAnswer]       = useState('');
  const [asking, setAsking]             = useState(false);
  const [askError, setAskError]         = useState('');
  const [lastAsk, setLastAsk]           = useState(''); // last question, for "Try again — smarter"
  const [lastAskModel, setLastAskModel] = useState(undefined); // model that answered it
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const aiAnchorRef                     = useRef(null);
  const [showBackConfirm, setShowBackConfirm] = useState(false);
  const [showRevertConfirm, setShowRevertConfirm] = useState(false);
  const [showFR, setShowFR]           = useState(false);
  const [pendingNav, setPendingNav]   = useState(null); // new setlist index to navigate to
  const { openPlayer } = useYouTube();
  const [findText, setFindText]     = useState('');
  const [replaceText, setReplaceText] = useState('');
  const [previewWidth, previewHandleProps] = useResizePanel(400, 200, 700, 'cue:editor_preview_px');
  const [chordsWidth,  chordsHandleProps]  = useResizePanel(208, 150, 450, 'cue:editor_chords_px');

  // Annotation overlay state
  const [hasAnnotation, setHasAnnotation]     = useState(false);
  const [clearAnnotConfirm, setClearAnnotConfirm] = useState(false);
  // Same confirmation raised from the overflow menu, where the toolbar's inline
  // Yes/No isn't on screen. A modal, not native confirm() — that is suppressed
  // in the installed iOS PWA, so "Clear ink" silently did nothing there.
  const [clearInkModal, setClearInkModal] = useState(false);

  const hydrated      = useRef(false);
  const textareaRef   = useRef(null);
  const pastedRef     = useRef(false); // set by onPaste so the next change auto-senses format
  const previewRef    = useRef(null); // wraps SongPreview; scoped [data-src] lookup for Preview styling
  const findInputRef  = useRef(null);
  const replaceInputRef = useRef(null);
  // Which field the symbol palette (Ω) types into: whichever of the three was
  // focused last. It has to be REMEMBERED rather than read when the glyph is
  // clicked, because opening the palette takes focus off the field you were in.
  const insertTargetRef = useRef('text');   // 'text' | 'find' | 'replace'
  // Revert baseline = the last-saved editor state (the entry state until the first
  // save this session). Revert restores it. Captured on songId change and reset
  // after each successful Save. Annotations are a separate store — not included.
  const baselineRef   = useRef(null);
  const snapshotState = () => ({
    text,
    songType,
    metadata: { ...metadata },
    displayMode,
    previewFormat,
    chordPrefs: { ...chordPrefs },
    displayKey,
    fullPage,
    condensed,
    pdfRotate,
    pdfPageTurns,
    pdfStops,
  });

  // Re-check annotation existence whenever the song changes OR when returning from
  // PresentationView (annotationStamp increments so the effect re-fires even when
  // EditorView stayed mounted behind PresentationView and songId didn't change).
  useEffect(() => {
    if (!songId) return;
    loadAnnotation(songId).then(ann => {
      setHasAnnotation((ann?.strokes?.length ?? 0) > 0);
    });
  }, [songId, annotationStamp]);

  useEffect(() => {
    if (!hydrated.current) { hydrated.current = true; return; }
    saveDraft({ songId, text, metadata, chordStyle: displayMode, previewMode: previewFormat, chordPrefs, displayKey });
  }, [songId, text, metadata, displayMode, previewFormat, chordPrefs, displayKey]);

  // Reset the revert baseline whenever the edited song changes. songId changes on
  // mount and when a new song first receives its id on save; the editor also
  // remounts for Prev/Next and Edit-from-Present, which re-runs this on the new song.
  // A song brought back from Present with unsaved edits starts from the
  // baseline it carries. `baselineFor` keeps a second run for the same song (the
  // dev build runs effects twice) from overwriting it with the edited state.
  const baselineFor = useRef(song?.unsavedFrom ? song.id : undefined);
  if (baselineFor.current && !baselineRef.current) baselineRef.current = song.unsavedFrom;
  useEffect(() => {
    if (baselineFor.current === songId && baselineRef.current) return;
    baselineFor.current = songId;
    baselineRef.current = snapshotState();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [songId]);

  // Present, opened from here, saves two things straight to the song: Full Page
  // and the scroll speed (as the duration). This editor stays open behind it, so
  // take them in here too — otherwise it went on showing the old ones, and the
  // next Save put them back. They count as saved: the baseline gets them as well,
  // and nothing else you have not saved changes.
  const takeFromPresent = (id, change) => {
    if (!id || id !== songId) return;
    const b = baselineRef.current;
    if ('fullPage' in change) {
      setFullPage(change.fullPage);
      if (b) b.fullPage = change.fullPage;
    }
    if ('duration' in change) {
      setMetadata(m => ({ ...m, duration: change.duration }));
      if (b) b.metadata = { ...b.metadata, duration: change.duration };
    }
  };

  // Pick a PDF lead sheet from inside the editor — the blank-song "Load PDF"
  // affordance and the "Replace PDF" menu item both land here. The bytes are
  // only held in state; Save is what writes them (see handleSave below), so
  // backing out of an unsaved pick leaves nothing behind.
  // A PDF whose text layer turned out to hold a chord chart: null, or
  // { file, text } while the user decides whether to unpack it or keep the page.
  const [pdfOffer, setPdfOffer] = useState(null);

  // Today's behaviour: the PDF becomes the song, shown as its pages.
  function attachPdf(file) {
    setPendingPdf(file);
    setPdfRotate(0);   // a new sheet starts the way up it was made
    setPdfPageTurns({});
    setPdfStops({});
    setSettingStops(false);
    setSongType('pdf');
    setIsDirty(true);
    // Name the song after the file, as Import does — but never overwrite a
    // title the user already typed.
    setMetadata(m => (m.title?.trim() ? m : { ...m, title: file.name.replace(/\.pdf$/i, '') || 'Lead Sheet' }));
  }

  // The other outcome: the chart comes OUT of the PDF and becomes a real song —
  // transposable, restyleable, inkable on the words. The PDF itself is not kept;
  // a song is text or pages, not both.
  //
  // No title from the filename here. "Test 1" is not a song, and leaving it
  // empty is what sends Fill details looking for the real one.
  function unpackPdf(chart) {
    setText(chart);
    senseFormat(chart);
    setSongType('text');
    setIsDirty(true);
    setPdfOffer(null);
    // Straight into Fill details, in 'chart' mode — everything it needs is in
    // the text now, and readChartMetadata takes the free half (the YouTube link
    // these songbooks carry) before any request is made. Set directly rather
    // than through openFillAsk, whose canIdentifySong() guard would still be
    // reading the empty `text` from this render.
    setFillSkip({});
    setFillMode('chart');
    setFillAsk(true);
  }

  function pickPdf() {
    setPdfErr('');
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/pdf,.pdf';
    // Attach before .click() — a detached input can be garbage-collected before
    // its change event fires on iOS Safari, silently dropping the pick.
    input.style.display = 'none';
    document.body.appendChild(input);
    input.oncancel = () => input.remove();
    input.onchange = async () => {
      input.remove();
      const file = input.files?.[0];
      if (!file) return;
      if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) {
        setPdfErr('That is not a PDF.');
        return;
      }
      // Look in the text layer before committing to the page. Only offer the
      // choice when there is really one to make: a chart written in brackets —
      // or with its chords above the lyrics, which extractPdfText puts into
      // brackets — and an editor with nothing in it to strand.
      let chart = '';
      try {
        if (!text.trim()) chart = await extractPdfText(file);
      } catch { /* unreadable text layer — it is a page, then */ }
      if (chart && detectChordStyle(chart) === 'brackets') {
        setPdfOffer({ file, text: chart });
        return;
      }
      attachPdf(file);
    };
    input.click();
  }

  async function handleSave() {
    // A freshly picked PDF carries its own reference record; otherwise saveSong
    // keeps whatever the song already had.
    const pdfMeta = pendingPdf ? { filename: pendingPdf.name, importedAt: new Date().toISOString() } : undefined;
    const id = await saveSong({ id: songId, metadata, text, chordStyle: displayMode, previewMode: previewFormat, diagramScale: chordDiagramSize, chordPrefs, displayKey, type: songType, pdf: pdfMeta, fullPage, embed, condensed, pdfRotate: songType === 'pdf' ? pdfRotate : undefined, pdfPageTurns: songType === 'pdf' ? pdfPageTurns : undefined, pdfStops: songType === 'pdf' ? pdfStops : undefined });
    if (pendingPdf) {
      await savePdfBlob(id, pendingPdf);
      // Nothing to do about the cloud flag: the pdf record written just above is
      // a fresh { filename, importedAt } with no `uploaded` key, and publish
      // re-uploads anything not marked uploaded===true. Do NOT set it to false —
      // that value means "upload attempted and FAILED" and lights the amber
      // cloud-off alarm on the Library row, which a never-published song hasn't
      // earned.
      // Drop the in-memory copy: the preview now reads it from storage, and
      // keeping it would re-write the blob on every later save of this song.
      setPendingPdf(null);
    }
    setSongId(id);
    setIsDirty(false);
    // The "Try again — smarter" offer refers to an AI result sitting UNSAVED in
    // the editor, awaiting review. Saving accepts it, so the offer is spent —
    // and re-running Clean up on already-cleaned text isn't the same operation
    // the link promises. Nothing cleared this before, so it lingered for the
    // rest of the session. The status line ("Cleaned up — review, then Save")
    // goes with it: it has just been obeyed.
    setAiRetry(null);
    setAiMsg('');
    baselineRef.current = snapshotState(); // Revert target becomes the just-saved state
    onSaved?.({ id, metadata, text, chordStyle: displayMode, previewMode: previewFormat, diagramScale: chordDiagramSize, chordPrefs, displayKey, type: songType, fullPage, embed, condensed, pdfRotate, pdfPageTurns, pdfStops });
    return id; // callers that need the id of a just-created song (see Present)
  }

  // Publish { isDirty, save } so App's "Update Cue" button can detect unsaved work
  // and optionally save it before reloading. No deps → always the latest closure;
  // cleared on unmount so it reads falsy anywhere outside the editor.
  useEffect(() => {
    if (!editorApi) return undefined;
    editorApi.current = { isDirty, save: handleSave, takeFromPresent };
    return () => { editorApi.current = null; };
  });

  function handleRevert() {
    const b = baselineRef.current;
    setShowRevertConfirm(false);
    if (!b) return;
    setText(b.text);
    setMetadata(b.metadata);
    setDisplayMode(b.displayMode);
    setPreviewFormat(b.previewFormat);
    setChordPrefs(b.chordPrefs);
    setDisplayKey(b.displayKey);
    if (b.fullPage !== undefined) setFullPage(b.fullPage);
    if (b.condensed !== undefined) setCondensed(b.condensed);
    if (b.pdfRotate !== undefined) setPdfRotate(b.pdfRotate);
    if (b.pdfPageTurns !== undefined) setPdfPageTurns(b.pdfPageTurns);
    if (b.pdfStops !== undefined) setPdfStops(b.pdfStops);
    // Discard a PDF picked since the baseline — the bytes were never written.
    if (b.songType !== undefined) setSongType(b.songType);
    setPendingPdf(null);
    setPdfErr('');
    // Same reasoning as Save: the result the retry offer points at is gone —
    // discarded rather than accepted, but gone either way.
    setAiRetry(null);
    setAiMsg('');
    setIsDirty(false);
    // Rewrite the draft to the baseline (in-memory + draft only, no song-record or
    // cloud write) so a reload cannot resurrect the discarded edits.
    saveDraft({ songId, text: b.text, metadata: b.metadata, chordStyle: b.displayMode, previewMode: b.previewFormat, chordPrefs: b.chordPrefs, displayKey: b.displayKey });
  }

  async function handleClearAnnotations() {
    if (!songId) return;
    // Update UI immediately so the button vanishes before the async delete completes.
    setHasAnnotation(false);
    setClearAnnotConfirm(false);
    await deleteAnnotation(songId);
  }

  // ONE control sets both the editor text format and the preview/Present format
  // (they always match now). Converts the source text to the chosen format.
  // 'brackets' | 'over' | 'imbed'. Imbed IS over-lyrics with diagrams instead of
  // names — there are only two text formats underneath — so it is the one target
  // that sets two things.
  //
  // Everything that changes format comes through here, because changing it
  // REWRITES THE TEXT and two copies of that conversion would be two chances to
  // get it wrong.
  //
  // Note that choosing Over turns Imbed off. It used to be remembered
  // independently, so Brackets and back returned you to diagrams; now the switch
  // shows one state and that state is the truth. One visible fact beats a hidden
  // memory.
  function setChordFormat(target) {
    const newFmt = target === 'brackets' ? 'brackets' : 'over';
    if (newFmt !== displayMode) {
      // CONVERT UNCONDITIONALLY. Both conversions are no-ops on text already in
      // their own format, so there is nothing to protect by asking first.
      //
      // THE BUG THIS FIXES: this used to convert only when detectChordStyle
      // named the CURRENT format, and that detector needs a chord line with a
      // lyric line under it before it will commit. A song that is a heading and
      // a chord run — "Intro:" over "Am Em7 G Am" — gives it nothing to go on,
      // so it answers null, neither branch fired, and the text was left in
      // over-lyrics while BOTH modes were set to brackets.
      //
      // The two then disagreed in the worst way: the Text pane showed the
      // unconverted over-lyrics, while the Preview — which converts on its own,
      // and treats null as "not brackets, so convert" — drew the same song in
      // inline notation, brackets and all. Two panes, one song, two formats.
      setText(newFmt === 'over' ? convertToOver(text) : convertToBrackets(text));
      setDisplayMode(newFmt);
      setPreviewFormat(newFmt);
    }
    // ONLY where Imbed is on offer. On a phone the switch has two segments, so
    // pressing Over there is not a statement about diagrams — and clearing the
    // flag would quietly undo an Imbed set on the Mac, on a device that cannot
    // even show it.
    if (imbedAvailable) setEmbed(target === 'imbed');
    setIsDirty(true);
  }

  // The PHONE's control: one button that cycles IN -> OL -> IM -> IN, because
  // three stacked segments do not fit a phone toolbar. Same order as the switch,
  // so the two layouts step through the formats the same way.
  //
  // Imbed drops out of the cycle with no instrument set, and a current value that
  // is no longer in the cycle falls to the start rather than sticking.
  function cycleFormat() {
    const order = imbedAvailable ? ['brackets', 'over', 'imbed'] : ['brackets', 'over'];
    const cur   = embed && imbedAvailable ? 'imbed' : displayMode;
    setChordFormat(order[(order.indexOf(cur) + 1) % order.length]);
  }

  // Auto-sense the chord format from pasted / first-entered content and set both
  // formats to match. Runs on paste and when content first appears; a later manual
  // toggle wins. No-op until the text has a detectable chord style.
  function senseFormat(nextText) {
    const detected = detectChordStyle(nextText);
    if (!detected) return;
    setDisplayMode(detected);
    setPreviewFormat(detected);
  }

  // Keep the AI button's muted/active state in sync when the key is saved or
  // removed in Settings (same tab → custom event; other tabs → storage event).
  useEffect(() => {
    const refresh = () => setAiReady(hasApiKey());
    window.addEventListener('cue:ai-key', refresh);
    window.addEventListener('storage', refresh);
    return () => {
      window.removeEventListener('cue:ai-key', refresh);
      window.removeEventListener('storage', refresh);
    };
  }, []);

  function flashAi(msg, ms = 6000) {
    setAiMsg(msg);
    clearTimeout(flashAi._t);
    flashAi._t = setTimeout(() => setAiMsg(''), ms);
  }
  // Clear the status line NOW. The "…ing" progress messages are set with a plain
  // setAiMsg and have no timer of their own — they used to be cleared by the
  // success message that replaced them, so dropping those messages left
  // "Cleaning up…" on screen for good. Also kills any pending flashAi timer, so
  // an earlier message's countdown can't blank a later one.
  function clearAiMsg() {
    clearTimeout(flashAi._t);
    setAiMsg('');
  }

  // Clean up formatting (AI) — reformat the pasted chart in place, then re-sense
  // the format. The model is told never to change chords or lyrics.
  // THE START OF EVERY AI ACTION. Centralised because it wasn't: only Clean up
  // and Detect structure cleared `aiRetry`, so running any of the other four
  // afterwards left the previous tool's "Try again" sitting beside the AI
  // button — pointing at an action you had moved on from, and re-running THAT
  // tool if you pressed it. Fill in song details after a clean-up was the way
  // to see it.
  //
  // Every entry point goes through here now, so a new AI action cannot forget
  // one of these four again.
  // Returns the AbortSignal for this run: beginAi is where a run starts, so it
  // is also where the previous one is cancelled.
  function beginAi(kind) {
    setAiBusy(kind);
    setAiRetry(null);
    setAiPct(0);
    clearAiMsg();
    return startAi(kind);
  }

  // Close a dialog AND stop what it was waiting for. These two always go
  // together — a close that leaves the request running is the bug this pairing
  // exists to prevent, because the result would reopen the dialog.
  function closeFill()   { cancelAi('fill');   setFillResult(null); }
  function closeAdvice() { cancelAi('advice'); setAdviceResult(null); }
  function closeChords() { cancelAi('chords'); setChordResult(null); }
  function closeVoicings() { cancelAi('voicings'); setVoicings(null); }
  function closeFind()   { cancelAi('find');   setFindResult(null); }
  // Ask about music streams its answer, so closing mid-reply has to stop the
  // stream as well — the signal was threaded through submitAsk but nothing was
  // calling it off, which left a reply writing itself into a closed dialog.
  function closeAsk()    { cancelAi('ask');    setAskOpen(false); }

  // Said when an in-place tool's reply is refused for touching a chord. Names
  // the chord, so it is clear this was a catch and not a failure to connect.
  function chordChangeMessage(tool, { was, now, words }) {
    const at = words ? ` at “${words}”` : '';
    const what = was && now ? `changed [${was}] to [${now}]${at}`
      : was ? `dropped the [${was}]${at}`
      : `added a [${now}]${at}`;
    return `${tool} ${what}, so your chart was left as it was. Try again?`;
  }

  async function runCleanup(model) {
    if (aiBusy || text.trim() === '') return;
    const signal = beginAi('clean');
    try {
      const cleaned = await cleanUpChart(text, { symbols, model, signal, onProgress: p => setAiPct(p * 100) });
      // A reply that lost or changed a chord is not applied — see chordGuard.js.
      const changed = cleaned && cleaned !== text && chordChange(text, cleaned);
      if (changed) {
        flashAi(chordChangeMessage('Clean up', changed));
        setAiRetry('clean'); setAiRetryModel(model);
        return;
      }
      if (cleaned && cleaned !== text) {
        setText(cleaned);
        senseFormat(cleaned);
        setIsDirty(true);
      }
      // Nothing is said on EITHER outcome now. The bar ran and stopped, and
      // "Try again?" appears beside it — which covers the no-change case too:
      // the chart is unaltered and there is an obvious way to have another go.
      // Errors still speak, below; silence there really would look broken.
      clearAiMsg();
      setAiRetry('clean'); setAiRetryModel(model);
    } catch (e) {
      // Cancelled is not a failure, and the chart is untouched.
      if (e?.code === 'aborted') return;
      flashAi(e?.message || 'Clean up failed.');
    } finally {
      setAiBusy('');
    }
  }

  // Detect structure (AI) — label the sections (Verse/Chorus/Bridge…) in place,
  // preserving the chord format and every chord/lyric. Only inserts "# Label"
  // lines; existing labels are kept. No format conversion (unlike Condense).
  async function runDetectStructure(model) {
    if (aiBusy || text.trim() === '') return;
    const signal = beginAi('structure');
    try {
      const labeled = await detectStructure(text, { model, signal, onProgress: p => setAiPct(p * 100) });
      const changed = labeled && labeled !== text && chordChange(text, labeled);
      if (changed) {
        flashAi(chordChangeMessage('Detect structure', changed));
        setAiRetry('structure'); setAiRetryModel(model);
        return;
      }
      if (labeled && labeled !== text) {
        setText(labeled);
        setIsDirty(true);
      }
      clearAiMsg();
      setAiRetry('structure'); setAiRetryModel(model);
    } catch (e) {
      if (e?.code === 'aborted') return;
      flashAi(e?.message || 'Detect structure failed.');
    } finally {
      setAiBusy('');
    }
  }

  // Condense — fit a song onto one or two pages. DETERMINISTIC (no AI): normalise
  // to inline brackets, then collapse each exact-repeat block (chorus) to a
  // one-line "(Chorus)" cue after its first full occurrence, and back-to-back
  // identical lines to "(xN)". Reliable and instant — never drops a chorus cue.
  function runCondense() {
    if (text.trim() === '') return;
    const bracketed = convertToBrackets(text);
    const compact   = condenseStructure(bracketed);
    const changed   = compact !== text;
    setText(compact);
    setDisplayMode('brackets');
    setPreviewFormat('brackets');
    setCondensed(true);
    setIsDirty(true);
    if (changed) clearAiMsg();
    else flashAi('Converted to brackets — already compact.');
  }

  // Expand — the inverse: write every "(Chorus)" cue back out in full from its
  // definition, and clear the condensed flag. Also deterministic.
  function runExpand() {
    const expanded = expandStructure(text);
    if (expanded !== text) setText(expanded);
    setCondensed(false);
    setIsDirty(true);
    // The song visibly expands; Save lights up. Nothing worth the toolbar space.
    clearAiMsg();
  }

  // Find music online (AI + web search) — opens a results dialog. Instrument-aware
  // via the user's chord-library setting.
  async function runFind() {
    if (aiBusy) return;
    const signal = beginAi('find');
    setFindStage(null);
    setFindResult({ loading: true, error: '', items: [] });
    try {
      const items = await findMusicOnline({
        title: metadata.title,
        artist: metadata.artist,
        instrument: chordLibraryToInstrument(instrument),
        signal,
        onStage: st => setFindStage(prev => advanceStage(prev, st, FIND_STAGE)),
      });
      setFindResult({ loading: false, error: '', items });
    } catch (e) {
      if (e?.code === 'aborted') return;
      setFindResult({ loading: false, error: e?.message || 'Search failed.', items: [] });
    } finally {
      setAiBusy('');
    }
  }

  // Enough to identify this song? A pdf song's chart lives in the image, so
  // `text` is usually empty — but its TITLE still names a song the research
  // tools can look up. A function declaration (hoisted) so the runners below can
  // call it regardless of where it sits in the component.
  function canIdentifySong() {
    return text.trim() !== '' || !!metadata.title?.trim();
  }

  // Fill in song details (AI) — reads the chart, opens a dialog of suggestions
  // the user can apply field-by-field.
  // Step 1: what does this song have now, and what should Cue work out?
  function openFillAsk() {
    if (aiBusy || !canIdentifySong()) return;
    setFillSkip({});   // every field starts ticked
    setFillMode('web');
    setFillAsk(true);
  }

  // Step 2: look up the chosen fields. `fields` omitted = re-run what step 1
  // chose (the smarter-model retry), never silently widen back to everything.
  async function runFill(model, fields, mode) {
    if (aiBusy || !canIdentifySong()) return;
    const use = fields || fillFields;
    if (use.length === 0) return;
    const how = mode || fillMode;
    setFillFields(use);
    setFillMode(how);
    const signal = beginAi('fill');
    setFillStage(null);
    setFillResult({ loading: true, error: '', suggest: null });
    try {
      const onStage = (st) => setFillStage(prev => advanceStage(prev, st, { ...FILL_STAGE, idleLabel: '' }));
      // 'chart' reads the pasted text; 'web' looks the recording up. The answer
      // has the same shape either way, so everything downstream is shared.
      let suggest;
      if (how === 'chart') {
        // FREE AND EXACT FIRST. A ChordPro paste states its own title, artist and
        // key in directives, and carries its link as a bare URL or an anchor the
        // browser brought along. Those need reading, not judging — so they are
        // read here, and the model is asked only about what is left. A paste that
        // is proper ChordPro sends no request at all.
        const local   = readChartMetadata(text);
        const missing = use.filter(f => !local.fields[f]);
        const fromAi  = missing.length ? await readSongDetails(text, model, missing, onStage, signal) : {};
        suggest = {};
        for (const f of FILL_FIELDS.map(x => x.field)) suggest[f] = local.fields[f] || fromAi[f] || '';
        // Local proposals first — they are the ones Cue is certain about.
        suggest.remove = [...new Set([...local.remove, ...(fromAi.remove || [])])];
      } else {
        suggest = await fillSongDetails(text, { title: metadata.title, artist: metadata.artist }, model, use, onStage, signal);
      }
      // Safe to read `metadata` from this closure: the dialog is modal for the
      // whole request, so the song can't have been edited while we waited.
      setFillBaseline({ ...metadata });
      setFillResult({ loading: false, error: '', suggest, model });
    } catch (e) {
      // A cancel is not a failure, and must not write the state that would put
      // the dialog back on screen.
      if (e?.code === 'aborted') return;
      setFillResult({ loading: false, error: e?.message || 'Could not read details.', suggest: null });
    } finally {
      setAiBusy('');
    }
  }

  function applyDetail(field, value) {
    setMetadata(m => ({ ...m, [field]: value }));
    setIsDirty(true);
  }

  // Take the header lines out of the chart, once their contents are in the
  // fields. Separate from applyDetail on purpose: a field is one tap to put
  // back, and this edits the song. It is a single undoable step — Revert still
  // reaches past it until you Save.
  function applyLineLift(indices) {
    if (!indices.length) return;
    setText(t => applyLineRemoval(t, indices));
    setIsDirty(true);
    // Those lines are gone, so the offer must go with them, or a second tap
    // would remove whatever now sits at those positions.
    setFillResult(r => (r?.suggest ? { ...r, suggest: { ...r.suggest, remove: [] } } : r));
  }

  // Shared song context for the level-aware AI actions.
  function songContext() {
    return {
      title: metadata.title,
      artist: metadata.artist,
      key: metadata.key,
      tempo: metadata.tempo,
      timeSig: metadata.timeSig,
      instrument: chordLibraryToInstrument(instrument),
      level: aiLevel,
      // A PDF's own text is often empty: the chords Cue read off its page stand in.
      chart: panelText,
    };
  }

  // Transposing advice (AI) — song/instrument/level-aware key + capo guidance.
  async function runAdvice(model) {
    if (aiBusy) return;
    const signal = beginAi('advice');
    setAdvicePct(0);
    setAdviceResult({ loading: true, error: '', data: null });
    try {
      const data = await transposeAdvice(songContext(), model, p => setAdvicePct(v => Math.max(v, p * 100)), signal);
      setAdviceResult({ loading: false, error: '', data, model });
    } catch (e) {
      if (e?.code === 'aborted') return;
      setAdviceResult({ loading: false, error: e?.message || 'Advice failed.', data: null });
    } finally {
      setAiBusy('');
    }
  }

  // Apply a suggested key via the existing Transpose display lens.
  function applySuggestedKey(k) {
    if (!KEY_NAMES.includes(k)) return;
    setDisplayKey(k === metadata.key ? '' : k);
    setIsDirty(true);
    flashAi(`Transpose set to ${k}.`);
    closeAdvice();
  }

  // Ask about music (AI) — free-form Q&A, seeded with the current song + level.
  // qOverride lets a preset action (e.g. Strumming pattern) run without typing;
  // model lets "Try again — smarter" re-run the same question on a stronger model.
  async function submitAsk(qOverride, model) {
    const q = (qOverride ?? askQuestion).trim();
    if (asking || !q) return;
    setLastAsk(q);
    setLastAskModel(model);
    setAskQuestion('');   // empty the box once asked, so it's ready for the next question
    setAsking(true);
    setAskError('');
    setAskAnswer('');
    try {
      // Stream: the answer fills in live as it arrives.
      await askMusic(q, songContext(), (partial) => setAskAnswer(partial), model, startAi('ask'));
    } catch (e) {
      if (e?.code === 'aborted') return;
      setAskError(e?.message || 'Question failed.');
    } finally {
      setAsking(false);
    }
  }

  // Strumming pattern (AI) — one-tap, uses tempo/time-signature/instrument/level.
  function runStrumming() {
    setAskError('');
    setAskQuestion('Suggest a strumming pattern for this song.');
    setAskOpen(true);
    submitAsk('Suggest a strumming pattern for this song.');
  }

  // Chord names in the song that have no diagram for the current instrument —
  // mirrors how the chord panel resolves names (detect → transpose to the view
  // key), then keeps only those absent from both the built-in and custom sets.
  // Every distinct chord in the song, in the order it first appears, named the
  // way the panel names it — transposed to the view key and normalised. ONE walk
  // for both chord tools: "what is missing" is this list minus what the library
  // covers, and a second copy of the walk is how the two would come to disagree
  // about what chord a song even contains.
  function songChordNames() {
    if (instrument === 'none') return [];
    const seen = new Set();
    const out = [];
    for (const raw of detectChords(convertToBrackets(text))) {
      const name = normalizeChordName(transposeChord(raw, chordSemitones, chordUseFlats));
      if (!name || seen.has(name)) continue;
      seen.add(name);
      out.push(name);
    }
    return out;
  }

  function missingChordNames() {
    if (instrument === 'none') return [];
    const builtin = new Set(getActiveChords(instrument).map(c => c.name));
    const custom = new Set([...loadCustomChords(instrument), ...addedChords].map(c => chordId(c.name)));
    return songChordNames().filter(name => !builtin.has(name) && !custom.has(chordId(name)));
  }

  // Add missing chord shapes (AI) — find undefined chords, fetch voicings, and
  // open a review dialog. Nothing is saved until the user approves each.
  async function runChordShapes(missingOverride, model) {
    if (aiBusy) return;
    // On a "Try again" retry, reuse the same chord set that's already shown.
    const missing = missingOverride || missingChordNames();
    // Nothing missing is an ANSWER, not a status line. It used to go to the
    // strip beside the AI button, where it was the longest message in a row
    // whose width belongs to the buttons — and where it read as an aside rather
    // than as the result of the thing just pressed. Same dialog as every other
    // outcome of this tool, so the reply always arrives in the same place.
    if (missing.length === 0) {
      setChordResult({ loading: false, error: '', shapes: [], missing: [], allPresent: true });
      return;
    }
    const signal = beginAi('chords');
    setChordResult({ loading: true, error: '', shapes: [], missing });
    try {
      const shapes = await chordShapesFor(missing, {
        instrument: chordLibraryToInstrument(instrument),
        tuning: getActiveTuning(instrument),
        level: aiLevel,
        model,
        signal,
      });
      setChordResult({ loading: false, error: '', shapes, missing, model });
    } catch (e) {
      if (e?.code === 'aborted') return;
      setChordResult({ loading: false, error: e?.message || 'Could not fetch chord shapes.', shapes: [], missing, model });
    } finally {
      setAiBusy('');
    }
  }

  // Find alternate chord voicings (AI) — other ways to play a chord you already
  // have. The picker opens with NO model call: which chords are in the song and
  // what the library holds for each are both known locally, and asking the model
  // to tell you what you already know is a bill for a pause.
  function openVoicings() {
    setVoicings({ chord: null, loading: false, error: '', list: [], added: 0 });
  }

  async function runVoicings(chord, model) {
    if (aiBusy) return;
    const signal = beginAi('voicings');
    setVoicingStage(null);
    setVoicingThought('');
    setVoicings({ chord, loading: true, error: '', list: [], added: 0, model });
    try {
      const list = await alternateVoicings(chord, {
        onStage: st => setVoicingStage(prev => advanceStage(prev, st, VOICING_STAGE)),
        onThinking: setVoicingThought,
        instrument: chordLibraryToInstrument(instrument),
        tuning: getActiveTuning(instrument),
        // No aiLevel here, deliberately: how hard a chord shape should be is a
        // property of the hand, not of how much theory the player knows.
        // What the library already holds, so the model is not asked to re-derive
        // it and anything it returns anyway is filtered out.
        known: shapesForName(chord, instrument).map(sh => sh.frets),
        model,
        signal,
      });
      setVoicings(v => v ? { ...v, loading: false, list } : v);
    } catch (e) {
      if (e?.code === 'aborted') return;
      setVoicings(v => v ? { ...v, loading: false, error: e?.message || 'Could not find other voicings.' } : v);
    } finally {
      setAiBusy('');
    }
  }

  // Save one, and take it off the list — the same gesture as the shapes dialog,
  // and the same reason: a row that stays after you have accepted it reads as
  // though the press did nothing.
  function addVoicing(shape) {
    saveShapeToLibrary(shape);
    setVoicings(v => v ? { ...v, list: v.list.filter(x => x !== shape), added: (v.added || 0) + 1 } : v);
  }

  // Add one reviewed shape to the instrument's custom library (persisted) and to
  // the live panel; drop it from the review list.
  // The library write itself, shared by both chord tools. Idempotent on
  // (name, frets): adding a shape you already have is a no-op rather than a
  // second identical row in the chord panel.
  function saveShapeToLibrary(shape) {
    const entry = { name: shape.name, type: 'custom', frets: shape.frets };
    const same = (c) => c.name === entry.name && (c.frets || []).join(',') === entry.frets.join(',');
    mutateCustomChords(instrument, cur => cur.some(same) ? cur : [...cur, entry]);
    setAddedChords(prev => prev.some(same) ? prev : [...prev, entry]);
  }

  function addChordShape(shape) {
    saveShapeToLibrary(shape);
    // Drop the name from `missing` as well as the shape from `shapes`. Those two
    // lists are what the dialog reads to decide what it is looking at, and
    // clearing only one of them is what made an accepted shape report itself as
    // a failure: with `shapes` empty and `missing` still full, the dialog fell
    // into the "couldn't work out shapes for…" branch and named the very chords
    // it had just saved.
    setChordResult(r => r ? {
      ...r,
      shapes:  r.shapes.filter(x => x !== shape),
      missing: r.missing.filter(n => n !== shape.name),
      added:   (r.added || 0) + 1,
    } : r);
  }

  // Bake the current Transpose into the source: rewrite the chords to the
  // Transpose (view) key, make that the song's real key, and clear the lens.
  // Destructive to the source text — recoverable via Revert until Save.
  function transposeSource() {
    const semis = semitonesBetween(metadata.key, displayKey);
    if (!displayKey || semis === 0) return;
    const bracketed = convertToBrackets(text);
    const transposed = transposeText(bracketed, semis, chordUseFlats);
    // Chords in brackets stay in them, shown as Over or not (a SongbookPro song).
    setText(displayMode === 'over' && detectChordStyle(text) !== 'brackets' ? convertToOver(transposed) : transposed);
    setMetadata(m => ({ ...m, key: displayKey }));
    setDisplayKey('');
    setIsDirty(true);
  }

  // ── What the Text panel shows ──────────────────────────────────────────────
  // The song without its bold / italic / color codes, unless Codes is on. `text`
  // always keeps them. Everything that reads a position from the textarea works
  // in `shown` and goes through editShown, never setText.
  const hidden = useMemo(() => hideCodes(text), [text]);
  const hasCodes = hidden !== text && /[*{]/.test(text);
  const shown = showStyleCodes ? text : hidden;
  const caretAfter = useRef(null);
  // Codes typed by hand vanish as the pair closes, which rewrites the box under
  // the caret. Everything after it is unchanged, so count from the end.
  useLayoutEffect(() => {
    const fromEnd = caretAfter.current;
    caretAfter.current = null;
    const ta = textareaRef.current;
    if (fromEnd == null || !ta) return;
    const at = Math.max(0, ta.value.length - fromEnd);
    if (ta.selectionEnd !== at) ta.setSelectionRange(at, at);
  });
  // ⌘Z puts back the words, but the box never held their style. So remember the
  // coded song behind each recent view of it, for as long as only typing changes
  // it: a new color, an AI rewrite or a transpose starts the memory again.
  const undoRef = useRef({ last: null, songs: new Map() });
  // The last passage copied from this box, with its style, for pasting it back.
  const copiedRef = useRef(null);
  const pasteAtRef = useRef(null);
  function onCopyShown() {
    const ta = textareaRef.current;
    if (!ta || showStyleCodes) { copiedRef.current = null; return; }
    const { selectionStart: a, selectionEnd: b } = ta;
    copiedRef.current = b > a ? { str: shown.slice(a, b), styles: shownStyles(text).slice(a, b) } : null;
  }
  function editShown(next, caret, inputType) {
    if (showStyleCodes) { setText(next); setIsDirty(true); return; }
    const memory = undoRef.current;
    if (memory.last !== text) memory.songs.clear();
    memory.songs.set(shown, text);
    const at = pasteAtRef.current, copied = copiedRef.current;
    let song;
    if ((inputType === 'historyUndo' || inputType === 'historyRedo') && memory.songs.has(next)) {
      song = memory.songs.get(next);
    } else if (at && copied && next === shown.slice(0, at.a) + copied.str + shown.slice(at.b)) {
      song = spliceHidden(text, at.a, at.b, copied.str, copied.styles);
    } else if (at && next.startsWith(shown.slice(0, at.a)) && next.endsWith(shown.slice(at.b)) && next.length >= at.a + shown.length - at.b) {
      song = pasteHidden(text, at.a, at.b, next.slice(at.a, next.length - (shown.length - at.b)));
    } else {
      song = editHidden(text, next, caret);
    }
    if (memory.songs.size > 300) memory.songs.delete(memory.songs.keys().next().value);
    memory.last = song;
    if (hideCodes(song) !== next) caretAfter.current = next.length - caret;
    setText(song);
    setIsDirty(true);
  }

  function openFR() {
    if (isNarrow) setNarrowTab('editor');
    setShowFR(true);
    const ta = textareaRef.current;
    if (ta) {
      const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
      if (sel) setFindText(sel);
    }
    requestAnimationFrame(() => findInputRef.current?.focus());
  }

  function closeFR() {
    setShowFR(false);
    insertTargetRef.current = 'text';
    textareaRef.current?.focus();
  }

  function expandEscapes(s) {
    return s.replace(/\\n/g, '\n').replace(/\\t/g, '\t');
  }

  function findNext(fromPos) {
    const ta = textareaRef.current;
    if (!ta || !findText) return -1;
    const ef    = expandEscapes(findText);
    const start = fromPos ?? ta.selectionEnd ?? 0;
    const idx   = shown.indexOf(ef, start);
    const found = idx !== -1 ? idx : shown.indexOf(ef);
    if (found === -1) return -1;
    ta.focus();
    ta.setSelectionRange(found, found + ef.length);
    return found;
  }

  function handleFindNext() { findNext(); }

  function handleReplaceOne() {
    const ta = textareaRef.current;
    if (!ta || !findText) return;
    const ef  = expandEscapes(findText);
    const er  = expandEscapes(replaceText);
    const sel = ta.value.slice(ta.selectionStart, ta.selectionEnd);
    if (sel === ef) {
      const nextPos = ta.selectionStart + er.length;
      editShown(shown.slice(0, ta.selectionStart) + er + shown.slice(ta.selectionEnd), nextPos);
      requestAnimationFrame(() => { findNext(nextPos); });
    } else {
      findNext();
    }
  }

  function handleReplaceAll() {
    if (!findText) return;
    const ef = expandEscapes(findText);
    const er = expandEscapes(replaceText);
    if (!shown.includes(ef)) return;
    setText(showStyleCodes ? text.split(ef).join(er) : replaceAllHidden(text, ef, er));
    setIsDirty(true);
  }

  // Insert a string at the Text pane's cursor, replacing any selection, and place
  // the caret after it. The textarea keeps its selection even while blurred (e.g.
  // when the symbol field had focus), so this is correct whether or not the
  // textarea is focused when a palette glyph is clicked.
  // Insert at the cursor of whatever the palette is pointing at. It used to
  // write to the textarea unconditionally, so picking a glyph while the cursor
  // was in Find or Replace dropped it into the SONG — the one place you were not
  // typing — and you could not search for a character you could not type.
  function insertText(str) {
    const target = showFR ? insertTargetRef.current : 'text';
    if (target === 'find' || target === 'replace') {
      const el     = target === 'find' ? findInputRef.current : replaceInputRef.current;
      const cur    = target === 'find' ? findText : replaceText;
      const setter = target === 'find' ? setFindText : setReplaceText;
      const start  = el?.selectionStart ?? cur.length;
      const end    = el?.selectionEnd   ?? cur.length;
      setter(cur.slice(0, start) + str + cur.slice(end));
      const pos = start + str.length;
      requestAnimationFrame(() => { el?.focus(); el?.setSelectionRange(pos, pos); });
      return;
    }
    const ta = textareaRef.current;
    if (!ta) return;
    const start = ta.selectionStart ?? shown.length;
    const end   = ta.selectionEnd ?? shown.length;
    const pos = start + str.length;
    editShown(shown.slice(0, start) + str + shown.slice(end), pos);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(pos, pos); });
  }

  // Blank tab from the Ω menu: always into the song, never Find/Replace, on lines
  // of its own, with the caret on the top string's first dash.
  function insertTab() {
    const ta = textareaRef.current;
    if (!ta) return;
    const { text: next, caret } = insertBlock(shown, ta.selectionStart ?? shown.length, ta.selectionEnd ?? shown.length, blankTab(getActiveTuning(instrument)));
    editShown(next, caret);
    requestAnimationFrame(() => { ta.focus(); ta.setSelectionRange(caret, caret); });
  }

  // Apply a styling op to the PREVIEW's current text selection — the only way to
  // style lyrics now that the Text pane keeps just the symbol palette.
  //
  // Each rendered lyric run carries data-src: its offset in the string the
  // Preview RENDERED, which is convertToBrackets(text). In brackets that is the
  // raw text unchanged; in over-lyrics it is not, so the offsets are translated
  // through srcMap below before they reach the song.
  // Converted-offset -> source-offset, for that translation. Rebuilt with the
  // text, which is also what the Preview re-renders from, so the two never
  // describe different versions of the song.
  const srcMap = useMemo(() => bracketSourceMap(text), [text]);

  function applyStyleFromPreview(op, hex) {
    const root = previewRef.current;
    const sel = window.getSelection();
    if (!root || !sel || sel.rangeCount === 0 || sel.isCollapsed) return;
    const range = sel.getRangeAt(0);
    if (!root.contains(range.commonAncestorContainer)) return;

    let lo = Infinity, hi = -Infinity;
    root.querySelectorAll('[data-src]').forEach(span => {
      if (!sel.containsNode(span, true)) return;             // not in the selection
      const base = +span.dataset.src;
      const len = span.textContent.length;
      let s = base, e = base + len;                          // default: whole run
      if (span.contains(range.startContainer)) s = base + range.startOffset;
      if (span.contains(range.endContainer))   e = base + range.endOffset;
      lo = Math.min(lo, s); hi = Math.max(hi, e);
    });
    if (lo === Infinity || hi <= lo) return;

    // TRANSLATE BACK TO THE SONG. lo/hi are offsets into the string the Preview
    // RENDERED, which is convertToBrackets(text) — and in over-lyrics that is a
    // different string from the one being edited: the chord lines are gone and
    // [C] markers have appeared. Feeding those offsets straight to styleRange
    // coloured a word earlier in the song, sometimes on the line above, growing
    // worse further down. In brackets it happened to work because converting an
    // already-bracketed song changes nothing — which is the whole reason this
    // toolbar was gated to brackets in the first place.
    //
    // hi is exclusive, so it maps through the LAST included character.
    const map = srcMap;
    if (map) {
      if (lo >= map.length || hi - 1 >= map.length) return;
      hi = map[hi - 1] + 1;
      lo = map[lo];
      if (hi <= lo) return;
    } else if (displayMode === 'over') {
      return;   // CR line endings: the map would describe a string we do not hold
    }

    // The SAME over flag the Text pane passes. Preview selections are coarser —
    // they round outward to whole rendered runs — so this is the path that has to
    // survive a selection wider than the one you think you made.
    const res = styleRange(text, op, hex, lo, hi, displayMode === 'over');
    if (!res) return;
    setText(res.text);
    setIsDirty(true);
    // Styling part of a run rebuilds it, which drops the highlight. A whole run
    // is kept, highlight and all, and the browser goes on painting the letters
    // under it in their old color. So once the color changes, let go of it. Bold
    // and italic do show under a highlight, and keeping it lets you add a color.
    if (op === 'color' || op === 'clear') sel.removeAllRanges();
  }

  const matchCount = findText ? (shown.split(expandEscapes(findText)).length - 1) : 0;

  // ⌘F / Ctrl+F. Registered once and reaching the current openFR through a ref:
  // this used to re-register on every keystroke, keyed on `text`, which openFR
  // does not even read.
  const openFRRef = useRef(openFR);
  openFRRef.current = openFR;
  useEffect(() => {
    function onKey(e) {
      if ((e.metaKey || e.ctrlKey) && e.key === 'f') { e.preventDefault(); openFRRef.current(); }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const effectiveDisplayKey = displayKey || metadata.key || '';

  const rootBg    = dark ? 'bg-gray-950 text-white'      : 'bg-gray-50 text-gray-900';
  const border    = dark ? 'border-gray-800'              : 'border-gray-200';
  const mutedText = dark ? 'text-gray-600'                : 'text-gray-400';
  // Shared sizing for the Find and Save buttons.
  const toolCtl = 'h-9 px-3 text-xs rounded-lg font-medium border transition-colors';

  // Header round-button fill. On DARK chrome the translucent night fill composites
  // to ~#4e5055 (~8:1) and reads well; on LIGHT chrome the translucent day fill
  // would be muddy (~2.9:1), so the opaque slate ROUND_FILL_DAY_CHROME is used
  // instead. The way OUT is not one of these: it is glass, on the left, and
  // deliberately not indigo — indigo means "the primary action here", and in an
  // editor that is Save.
  const headerFill = dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME;

  // Shared JSX blocks --------------------------------------------------------

  const frBar = showFR && (
    <div className={`flex items-center gap-2 px-3 py-2 border-b ${border} ${dark ? 'bg-gray-900' : 'bg-gray-100'} shrink-0 flex-wrap`}>
      {/* The two fields SHRINK, the buttons do not. They cap a little under
          where they used to sit fixed, and give their width up as the row gets
          tight — so "Replace all" stops being pushed onto a line of its own by
          two boxes holding a word each. */}
      <input
        ref={findInputRef}
        value={findText}
        onFocus={() => { insertTargetRef.current = 'find'; }}
        onChange={e => setFindText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') closeFR(); if (e.key === 'Enter') handleFindNext(); }}
        placeholder="Find"
        className={`border rounded px-2 py-1 text-xs focus:outline-none focus:border-indigo-500 flex-1 min-w-0 basis-20 max-w-[8rem] ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-600' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
      />
      <input
        ref={replaceInputRef}
        value={replaceText}
        onFocus={() => { insertTargetRef.current = 'replace'; }}
        onChange={e => setReplaceText(e.target.value)}
        onKeyDown={e => { if (e.key === 'Escape') closeFR(); if (e.key === 'Enter') handleReplaceOne(); }}
        placeholder="Replace"
        className={`border rounded px-2 py-1 text-xs focus:outline-none focus:border-indigo-500 flex-1 min-w-0 basis-20 max-w-[8rem] ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-600' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
      />
      <button onClick={handleFindNext}  className={`shrink-0 whitespace-nowrap px-2 py-1 text-xs rounded transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600' : 'bg-gray-200 hover:bg-gray-300'}`}>Find next</button>
      <button onClick={handleReplaceOne} className={`shrink-0 whitespace-nowrap px-2 py-1 text-xs rounded transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600' : 'bg-gray-200 hover:bg-gray-300'}`}>Replace</button>
      <button onClick={handleReplaceAll} className="shrink-0 whitespace-nowrap px-2 py-1 text-xs bg-indigo-700 hover:bg-indigo-600 text-white rounded transition-colors">Replace all</button>
      {findText && (
        <span className={`text-xs ${mutedText}`}>{matchCount} {matchCount === 1 ? 'match' : 'matches'}</span>
      )}
      <span className={`text-xs ${mutedText} hidden sm:inline`} title="Use \n for newline, \t for tab">\n = newline · \t = tab</span>
      <button onClick={closeFR} className={`ml-auto text-xs transition-colors ${mutedText} hover:text-gray-900 dark:hover:text-gray-300`}>✕</button>
    </div>
  );

  // A blank text song can still become a PDF lead sheet, so the empty editor
  // offers it. It disappears the moment there is text (converting a chart you
  // have already written would strand it), and never shows on a pdf song.
  const canLoadPdf = songType === 'text' && text.trim() === '';

  const textarea = (
    <div className={`relative flex-1 flex flex-col min-h-0 ${dark ? 'bg-gray-950' : 'bg-white'}`}>
    <TargetLine textareaRef={textareaRef} target={LYRIC_TARGET_CHARS} dark={dark} />
    <textarea
      ref={textareaRef}
      value={shown}
      onCopy={onCopyShown}
      onCut={onCopyShown}
      onChange={e => {
        const next = e.target.value;
        const wasEmpty = text.trim() === '';
        editShown(next, e.target.selectionEnd ?? next.length, e.nativeEvent?.inputType);
        pasteAtRef.current = null;
        // Sense the chord format on a paste, or when content first appears.
        if (pastedRef.current || (wasEmpty && next.trim() !== '')) { senseFormat(next); pastedRef.current = false; }
      }}
      onPaste={e => { pastedRef.current = true; pasteAtRef.current = { a: e.target.selectionStart, b: e.target.selectionEnd }; }}
      onFocus={() => { insertTargetRef.current = 'text'; setTextFocused(true); }}
      onBlur={() => setTextFocused(false)}
      onKeyDown={e => { if (e.key === 'Escape' && showFR) closeFR(); }}
      spellCheck={false}
      wrap="off"
      placeholder="Paste chords-over-lyrics or ChordPro text here…"
      className={`relative bg-transparent flex-1 resize-none font-mono text-sm p-4 outline-none leading-relaxed whitespace-pre overflow-auto ${dark ? 'text-gray-100 placeholder-gray-800' : 'text-gray-900 placeholder-gray-400'}`}
      // Room to scroll the last line out from under the floating pill.
      // While typing sideways, room below so the last lines can come up clear
      // of it. Never more than the strip: padding holds a textarea open.
      style={typing ? { paddingTop: 4, paddingBottom: typingBox.height ? Math.round(typingBox.height / 2) : '70vh' } : floatingPill ? { paddingBottom: PILL_CLEARANCE } : undefined}
      onSelect={typing ? keepCaretInView : undefined}
    />
    {/* The way back that doesn't depend on iOS's ✓ bar. */}
    {typing && (
      <button
        type="button"
        onClick={() => textareaRef.current?.blur()}
        className={`absolute right-2 top-1 z-10 h-9 px-4 rounded-full border text-sm font-medium shadow-sm ${
          dark ? 'bg-gray-800 border-gray-700 text-gray-200' : 'bg-white border-gray-300 text-gray-700'}`}
      >
        Done
      </button>
    )}
    {canLoadPdf && (
      /* Overlay, not flow: the textarea stays full-size and focusable, so
         tapping anywhere around the hint still puts the caret in the text. */
      <div className="absolute inset-x-0 top-14 flex flex-col items-center gap-2 pointer-events-none">
        {/* mutedText is declared further down; inline the same colors here. */}
        <span className={`text-xs ${dark ? 'text-gray-600' : 'text-gray-400'}`}>— or —</span>
        <button
          type="button"
          onClick={pickPdf}
          className={`pointer-events-auto flex items-center gap-1.5 px-3 py-1.5 rounded border text-xs transition-colors ${
            dark ? 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-600 bg-gray-950'
                 : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-400 bg-white'}`}
        >
          <FileText size={14} className="opacity-70" /> Load PDF
        </button>
        {pdfErr && <span className="text-xs text-red-500">{pdfErr}</span>}
      </div>
    )}
    </div>
  );

  // A PDF moves only when Cue found its printed chords: then the page is drawn in
  // the Transpose key, less the capo, as a text song is, and the chord panel
  // follows it. A scan can't move, so its panel stays at the printed key too,
  // capo or not: the panel matches the page.
  const pdfSemitones = songType === 'pdf' && pdfChordCount > 0 ? displaySemitones(metadata, effectiveDisplayKey) : 0;
  const chordSemitones = songType === 'pdf' ? pdfSemitones : displaySemitones(metadata, effectiveDisplayKey);
  // Accidental spelling for transposed diagram labels — auto follows the Transpose key.
  const chordUseFlats = flatsForKey(accidentals, spellingKey(metadata, effectiveDisplayKey));

  // A pdf song previews the sheet itself — continuous, fit to width. The text
  // pane stays available either way: a pdf song's text feeds the chord panel.
  // `pendingPdf` renders a file Save has not written to the pdfs store yet.
  const pdfPreview = (
    <>
      <div className="flex flex-wrap items-center justify-end gap-2 mb-2">
        {/* Why Transpose isn't moving the page, when it can't. */}
        {displayKey && pdfChordCount === 0 && (
          <span className={`mr-auto text-xs ${dark ? 'text-amber-400' : 'text-amber-600'}`}>This PDF is a picture of the page, so Cue can’t move its chords</span>
        )}
        {displayKey && pdfChordCount > 0 && !metadata.key && (
          <span className={`mr-auto text-xs ${dark ? 'text-amber-400' : 'text-amber-600'}`}>Set the song’s Key to show the page in another key</span>
        )}
        {(pdfRotate !== 0 || hasPageTurns(pdfPageTurns)) && hasAnnotation && (
          <span className={`text-xs ${dark ? 'text-amber-400' : 'text-amber-600'}`}>Ink doesn’t turn with the page</span>
        )}
        {pdfErr && <span className="text-xs text-red-500">{pdfErr}</span>}
        {/* Swap the sheet for a rescan or a cleaner copy, keeping the song. On a
            phone it is in the ⋯ menu instead, where there is room for it. */}
        {!compactChrome && (
          <button
            type="button"
            onClick={pickPdf}
            title="Swap in a different PDF. The song keeps its title, details, sets and ink."
            className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-xs transition-colors ${
              dark ? 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'
                   : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-400'}`}
          >
            <FileText size={14} className="opacity-70" /> Replace PDF
          </button>
        )}
        <button
          type="button"
          aria-pressed={settingStops}
          onClick={() => setSettingStops(on => !on)}
          title="Choose where the pedal stops on each page in Present"
          className={`flex items-center justify-center gap-1.5 px-3 py-1.5 rounded border text-xs tabular-nums transition-colors ${
            settingStops ? 'border-indigo-600 bg-indigo-600 text-white'
              : dark ? 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'
                     : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-400'}`}
        >
          <ArrowDownToLine size={14} className="opacity-70" /> Page stops{stopCount(pdfStops) ? ` · ${stopCount(pdfStops)}` : ''}
        </button>
        <button
          type="button"
          onClick={() => { setPdfRotate(r => (r + 90) % 360); setPdfStops({}); setIsDirty(true); }}
          title="Turn every page a quarter turn clockwise. Twice turns an upside-down sheet the right way up."
          /* Fixed width: tapped several times in a row, and a label that grew
             with "· 90°" walked the button out from under the finger. */
          className={`flex items-center justify-center gap-1.5 w-[7.5rem] py-1.5 rounded border text-xs tabular-nums transition-colors ${
            dark ? 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-600'
                 : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-400'}`}
        >
          <RotateCw size={14} className="opacity-70" /> Rotate{pdfPages > 1 ? ' all' : ''}{pdfRotate ? ` · ${pdfRotate}°` : ''}
        </button>
      </div>
      {settingStops && (
        <div className={`mb-2 px-3 py-2 rounded-lg text-xs leading-relaxed ${dark ? 'bg-gray-800 text-gray-300' : 'bg-indigo-50 text-gray-700'}`}>
          Tap the line of music you want at the top of the screen after a press. Drag a number to move its stop, or tap ✕ to remove it. Pages without stops turn where Cue finds best.
          {!fullPage && ' Set Display to Page to use them in Present.'}
          {stopCount(pdfStops) > 0 && (
            <button type="button" onClick={() => { setPdfStops({}); setIsDirty(true); }} className={`ml-2 underline ${dark ? 'text-indigo-300' : 'text-indigo-700'}`}>Remove all</button>
          )}
        </div>
      )}
      {/* Laid out as in Present: the ink has to share a relative box with the
          pages it finds by data-page, so that it scrolls with them. The stamp is
          in the key because this view stays mounted under Present, and the
          canvas only reads a song's strokes when it mounts: without it, ink just
          drawn there wouldn't be here on the way back. */}
      <div className="relative">
        <PdfPageStack
          songId={songId}
          blob={pendingPdf}
          turn={pdfRotate}
          pageTurns={pdfPageTurns}
          onTurnPage={(n) => { setPdfPageTurns(t => nextPageTurns(t, n)); setPdfStops(({ [n]: _turned, ...rest }) => rest); setIsDirty(true); }}
          stops={pdfStops}
          onStops={settingStops ? (change) => { setPdfStops(change); setIsDirty(true); } : undefined}
          onReady={setPdfPages}
          semitones={pdfSemitones}
          useFlats={chordUseFlats}
          onChords={setPdfChordNames}
          chordShapes={pdfChordShapes}
          dark={dark}
        />
        {hasAnnotation && songId && (
          <PdfAnnotationCanvas
            key={`editor-pdf-ink-${songId}-${annotationStamp}`}
            songId={songId}
            annotating={false}
            dark={dark}
            onHasStrokes={setHasAnnotation}
          />
        )}
      </div>
    </>
  );


  // Format control label: an empty editor invites a paste ("Sense Chords"); once
  // there is content it names the current (auto-sensed) format.
  const isEmptyText = text.trim() === '';
  // Wording matched to the format switch, so the portrait-phone menu and the
  // switch elsewhere do not name the same thing differently.
  const formatName  = embed && imbedAvailable ? 'Imbed' : displayMode === 'over' ? 'Over Lyrics' : 'Inline';
  // Two letters each, so the button does not resize as it cycles. "Sense" is
  // wider, which is why the button carries a min-width below.
  const formatShort = embed && imbedAvailable ? 'IM' : displayMode === 'over' ? 'OL' : 'IN';
  // The Transpose lens is active (non-zero) → "Transpose source" can bake it in.
  const transposeActive = !!displayKey && semitonesBetween(metadata.key, displayKey) !== 0;

  // The Text pane header keeps ONE button: the symbol palette.
  //
  // It used to carry a full copy of the styling toolbar — bold, italic, the
  // colours, the eraser — working on the textarea's own selection. Howard's call
  // once the Preview version worked in both formats: "why do we need both one in
  // text and the other in Preview. The preview panel is so much easier to use.
  // All I need in text is the special character selector."
  //
  // He is right about which is easier, and there is a reason beyond preference.
  // Styling from the Text pane means selecting the MARKUP as well as the words —
  // the asterisks and the {c=...} are right there in what you are dragging across
  // — so the buttons only behaved if your selection happened to line up with
  // them. From the Preview you select what you can see. Two ways in also meant
  // two selection models to keep honest, and the text one is the one nobody used.
  //
  // Inserting a symbol stays here, because it goes in at the CARET — there is no
  // caret in the Preview, and nothing to select.
  const styleBtn = 'w-7 h-7 flex items-center justify-center rounded text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-700 transition-colors shrink-0';
  const symbolBar = (
    <div className="flex items-center gap-1 ml-auto" onMouseDown={e => e.preventDefault()}>
      {/* Only when there is something to show, or it is on and must be turned off. */}
      {(hasCodes || showStyleCodes) && (
        <button
          type="button"
          onClick={() => updatePref('showStyleCodes', !showStyleCodes)}
          title={showStyleCodes ? 'Hide the bold, italic and color codes' : 'Show the bold, italic and color codes'}
          aria-pressed={showStyleCodes}
          className={`h-7 px-2.5 rounded-full text-xs transition-colors ${showStyleCodes
            ? 'bg-indigo-600 text-white'
            : dark ? 'text-gray-400 hover:bg-gray-700' : 'text-gray-500 hover:bg-gray-200'}`}
        >Codes</button>
      )}
      {/* Insert-symbol palette (Ω is the conventional special-character glyph) */}
      <span className="relative inline-flex shrink-0">
        <button
          type="button"
          onClick={() => setSymbolOpen(v => !v)}
          title="Insert symbol"
          aria-haspopup="menu"
          aria-expanded={symbolOpen}
          className={`${styleBtn} font-serif text-[0.9375rem] leading-none ${symbolOpen ? 'bg-gray-200 dark:bg-gray-700' : ''}`}
        >Ω</button>
        <SymbolMenu
          open={symbolOpen}
          onClose={() => setSymbolOpen(false)}
          symbols={symbols}
          onInsert={insertText}
          onChange={v => updatePref('symbols', v)}
          onInsertTab={insertTab}
          tabStrings={tabStringNames(getActiveTuning(instrument))}
          dark={dark}
        />
      </span>
    </div>
  );

  // THE styling toolbar: select rendered lyrics and style them.
  // onMouseDown-preventDefault keeps the DOM text selection alive on click.
  //
  // Works in both chord formats, and is the only way in — the Text pane keeps
  // the symbol palette alone. It was once gated to Brackets, on the grounds that
  // in over-lyrics a chord's column IS the syllable it is sung on. The real
  // obstacle turned out to be different: the Preview labels its runs with offsets
  // into the string it RENDERED, which in over-lyrics is not the song. See
  // applyStyleFromPreview. The styling itself is in utils/styleText.js, which
  // works on per-character style rather than on markers, and
  // scripts/styleRoundTrip.mjs is what says it holds.
  const previewStyleBar = (
    <div className="flex items-center gap-1" onMouseDown={e => e.preventDefault()}>
      <button onClick={() => applyStyleFromPreview('bold')}   title="Bold"   className={styleBtn}><Bold size={15} /></button>
      <button onClick={() => applyStyleFromPreview('italic')} title="Italic" className={styleBtn}><Italic size={15} /></button>
      <span className="w-px h-4 bg-gray-300 dark:bg-gray-700 mx-0.5 shrink-0" />
      {STYLE_COLORS.map(c => (
        <button
          key={c.hex}
          onClick={() => applyStyleFromPreview('color', c.hex)}
          title={c.name}
          className="w-5 h-5 rounded-full shrink-0 border border-black/10 dark:border-white/20 hover:scale-110 transition-transform"
          style={{ backgroundColor: c.hex }}
        />
      ))}
      <button onClick={() => applyStyleFromPreview('clear')} title="Clear formatting — bold, italic and colour" aria-label="Clear formatting" className={styleBtn}><Eraser size={14} /></button>
    </div>
  );

  // A PDF with no chords typed into its text lists the ones printed on its page,
  // so the panel shows their shapes in the Transpose key: the page's own
  // diagrams are hidden when it moves (pdfChordPaint.js).
  const panelText = songType === 'pdf' && pdfChordCount > 0 && !songHasChords(text) ? chordListText(pdfChordNames) : text;
  const chordPanel = (
    <SongChordPanel
      text={panelText}
      semitones={chordSemitones}
      useFlats={chordUseFlats}
      sizeLevel={chordDiagramSize}
      onSizeLevelChange={level => updatePref('chordDiagramSize', level)}
      readonly={false}
      chordPrefs={chordPrefs}
      onChordPrefsChange={prefs => { setChordPrefs(prefs); setIsDirty(true); }}
      extraCustomChords={addedChords}
      onCustomRemoved={(name, frets) => setAddedChords(prev => prev.filter(c => !(chordId(c.name) === chordId(name) && (c.frets || []).join(',') === frets.join(','))))}
      bottomInset={floatingPill ? PILL_CLEARANCE : undefined}
    />
  );

  const inSetlist = setlistSongs && setlistSongs.length > 0 && setlistIdx != null;
  const hasPrev   = inSetlist && setlistIdx > 0;
  const hasNext   = inSetlist && setlistIdx < setlistSongs.length - 1;

  function requestNav(newIdx) {
    if (isDirty) { setPendingNav(newIdx); }
    else { onSetlistNavigate?.(newIdx); }
  }

  const navConfirm = pendingNav !== null && (
    /* No scrim, like the AI dialogs. This one interrupts you on the way out of a
       song you have edited, and the edits are the thing you are deciding about —
       dimming them is the opposite of helpful. */
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex flex-col gap-1">
          <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Save Changes?</h2>
          <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>You have unsaved changes. Save before navigating?</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => { handleSave(); setPendingNav(null); onSetlistNavigate?.(pendingNav); }}
            className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors"
          >Save</button>
          <button
            onClick={() => { const n = pendingNav; setPendingNav(null); onSetlistNavigate?.(n); }}
            className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
          >Discard</button>
        </div>
        <button
          onClick={() => setPendingNav(null)}
          className={`text-xs text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}
        >Keep editing</button>
      </div>
    </div>
  );

  const backConfirm = showBackConfirm && (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex flex-col gap-1">
          <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Save Changes?</h2>
          <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>You have unsaved changes. Do you want to save before leaving?</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={() => { handleSave(); setShowBackConfirm(false); onBack(); }}
            className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors"
          >
            Save
          </button>
          <button
            onClick={() => { setShowBackConfirm(false); onBack(); }}
            className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
          >
            Discard
          </button>
        </div>
        <button
          onClick={() => setShowBackConfirm(false)}
          className={`text-xs text-center transition-colors min-h-[44px] pointer-fine:min-h-[36px] flex items-center justify-center w-full ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}
        >
          Keep editing
        </button>
      </div>
    </div>
  );

  const revertConfirm = showRevertConfirm && (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex flex-col gap-1">
          <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Discard unsaved changes?</h2>
          <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>This restores the song to its last saved state. Your edits since then will be lost. Ink annotations are not affected.</p>
        </div>
        <div className="flex gap-3">
          <button
            onClick={handleRevert}
            className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors"
          >
            Discard
          </button>
          <button
            onClick={() => setShowRevertConfirm(false)}
            className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
          >
            Keep editing
          </button>
        </div>
      </div>
    </div>
  );

  // Find music online — results dialog (web-search-grounded links).
  const findDialog = findResult && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeFind(), false)}>
      <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[80vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Find music online</h2>
            <p className={`text-xs ${mutedText}`}>
              {metadata.title ? <>Sources for <span className="font-medium">{metadata.title}</span>{metadata.artist ? <> · {metadata.artist}</> : null}, favouring {chordLibraryToInstrument(instrument)}.</> : 'Add a title in the metadata bar for better results.'}
            </p>
          </div>
          <CloseCircle dark={dark} onClick={() => closeFind()} className="-mt-4 -mr-4" />
        </div>
        {findResult.loading && (() => {
          const p = stageProgress(findStage, FIND_STAGE);
          return <AiProgress label={p.label} detail={p.detail} percent={findStage?.pct ?? p.percent} dark={dark} onCancel={closeFind} />;
        })()}
        {!findResult.loading && findResult.error && (
          <p className="text-sm text-red-500">{findResult.error}</p>
        )}
        {!findResult.loading && !findResult.error && findResult.items.length === 0 && (
          <p className={`text-sm ${mutedText}`}>No sources found. Try adding the title and artist, then search again.</p>
        )}
        {!findResult.loading && findResult.items.length > 0 && (
          <ul className="flex flex-col gap-2">
            {findResult.items.map((r, i) => (
              <li key={i}>
                <a href={r.url} target="_blank" rel="noopener noreferrer"
                  className={`flex items-start gap-2 p-3 rounded-xl border transition-colors ${dark ? 'border-gray-700 hover:bg-gray-800' : 'border-gray-200 hover:bg-gray-50'}`}>
                  <ExternalLink size={15} className={`mt-0.5 shrink-0 ${mutedText}`} />
                  <span className="flex flex-col min-w-0">
                    <span className={`text-sm font-medium truncate ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{r.name}</span>
                    {r.note && <span className={`text-xs ${mutedText}`}>{r.note}</span>}
                    <span className={`text-[0.6875rem] truncate ${dark ? 'text-indigo-400' : 'text-indigo-600'}`}>{r.url}</span>
                  </span>
                </a>
              </li>
            ))}
          </ul>
        )}
        <p className={`text-[0.6875rem] ${mutedText}`}>Links open in a new tab. Cue doesn't copy the charts — you decide what to use.</p>
        <AiCaution dark={dark}>AI can get things wrong — a link may not be the song you meant, or may no longer work.</AiCaution>
      </div>
    </div>
  );

  // Fill in song details, step 1 — what the song has now, and what to look up.
  // Deliberately BEFORE the request: unticking here means Cue never asks about
  // that field at all, rather than asking and then discarding the answer.
  const fillAskDialog = fillAsk && (() => {
    // Capo is only on offer when reading the chart. Looking one up would be
    // meaningless — what capo a RECORDING used is not a fact about the song —
    // so the row is not there to be ticked in the other mode.
    const offered = FILL_FIELDS.filter(f => fillMode === 'chart' || !READ_ONLY_FIELDS.has(f.field));
    const chosen = offered.filter(f => !fillSkip[f.field]);
    return (
      /* Capped at the screen, with only the middle scrolling: eight rows plus
         the Read-the-chart explanation outgrew an iPad, pushing the title off
         the top and "Check 8 details" off the bottom — and reaching for that
         button landed on the backdrop, which closed the dialog. The backdrop
         no longer dismisses this one either; Cancel and the X are the way out. */
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => setFillAsk(false), false)}>
        <div onClick={e => e.stopPropagation()} className={`w-full max-w-sm max-h-full overflow-hidden rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
          <div className="flex items-start justify-between gap-3">
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Fill in song details</h2>
            <CloseCircle dark={dark} onClick={() => setFillAsk(false)} className="-mt-4 -mr-4" />
          </div>
          {/* Where the answer comes from. Reading the chart is the cheap one —
              nothing is searched, so it costs a fraction of a look-up — and the
              more accurate one whenever the text actually says. It also offers
              to lift the header out of the song, which looking up never can. */}
          <SegmentedControl
            ariaLabel="Where to get the details from"
            fullWidth
            value={fillMode}
            // Normalised rather than passed straight through: this is a
            // two-state switch, and anything that is not 'chart' is 'web'. The
            // first cut of this passed `value:` keys to a control that reads
            // `id:`, so the selection never matched and onChange handed back
            // undefined — the toggle moved and the mode did not.
            onChange={v => setFillMode(v === 'chart' ? 'chart' : 'web')}
            options={[
              { id: 'web',   label: 'Look it up' },
              { id: 'chart', label: 'Read the chart' },
            ]}
          />
          <div className="flex flex-col gap-4 min-h-0 overflow-y-auto overscroll-contain -mx-6 px-6">
          <p className={`text-xs ${mutedText}`}>
            {fillMode === 'chart'
              ? 'Reads only what this chart already says. Nothing is searched for, so it costs almost nothing.'
              : 'Tick what Cue should look up. Nothing changes until you apply it.'}
          </p>
          <ul className="flex flex-col gap-2">
            {offered.map(f => {
              const current = String(metadata[f.field] ?? '').trim();
              return (
                <li key={f.field} className={`flex items-center p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                  <label className="flex items-center gap-2.5 min-w-0 flex-1 cursor-pointer">
                    <input
                      type="checkbox"
                      className="size-4 shrink-0 accent-indigo-600 cursor-pointer"
                      checked={!fillSkip[f.field]}
                      onChange={e => setFillSkip(m => ({ ...m, [f.field]: !e.target.checked }))}
                    />
                    <span className="flex flex-col min-w-0">
                      <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>{f.label}</span>
                      {/* The value it already holds — the "here's what you have
                          now" half. Blank fields say so rather than showing
                          nothing, so an empty row still reads as a row. */}
                      <span className={`text-sm truncate ${current ? (dark ? 'text-gray-100' : 'text-gray-900') : mutedText}`}>
                        {current || 'empty'}
                      </span>
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          </div>
          <div className="flex gap-2 shrink-0">
            <button
              onClick={() => { setFillAsk(false); runFill(undefined, chosen.map(f => f.field), fillMode); }}
              disabled={chosen.length === 0}
              className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors ${
                chosen.length === 0
                  ? `border ${dark ? 'border-gray-700 text-gray-600' : 'border-gray-200 text-gray-400'}`
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'
              }`}
            >
              {chosen.length === 0 ? 'Nothing ticked' : `Check ${chosen.length} detail${chosen.length === 1 ? '' : 's'}`}
            </button>
          </div>
        </div>
      </div>
    );
  })();

  // Fill in song details, step 2 — what it found, applied field by field.
  const fillDialog = fillResult && (
    /* No scrim on this one or on Transposing advice: both are about the song
       behind them, and dimming it hides the thing you are deciding about. The
       panel's border and shadow carry the separation instead. The backdrop does
       NOT dismiss, at any stage: while the search runs a stray tap would cancel
       the call, and once the suggestions are up they are the thing the call was
       paid for — throwing either away is nobody's intention. Cancel and the X
       are the way out. */
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeFill(), false)}>
      <div onClick={e => e.stopPropagation()} className={`w-full max-w-sm max-h-full overflow-hidden rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex items-start justify-between gap-3">
          <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Fill in song details</h2>
          <CloseCircle dark={dark} onClick={() => closeFill()} className="-mt-4 -mr-4" />
        </div>
        {fillResult.loading && (() => {
          const p = fillProgress(fillStage, !!text.trim());
          return <AiProgress label={p.label} detail={p.detail} percent={fillStage?.pct ?? p.percent} dark={dark} onCancel={closeFill} />;
        })()}
        {!fillResult.loading && fillResult.error && (
          <p className="text-sm text-red-500">{fillResult.error}</p>
        )}
        {!fillResult.loading && fillResult.suggest && (() => {
          const s = fillResult.suggest;
          const rows = FILL_FIELDS
            .map(f => ({ field: f.field, label: f.label, value: s[f.field] }))
            .filter(r => r.value);
          // A video id is the one field that can only be COPIED, never worked
          // out, so it comes back empty more often than the rest. When the user
          // asked for it and got nothing, hand them the search they would have
          // run themselves — one tap, already filled in with the song.
          const ytQuery = [metadata.artist, metadata.title].map(v => (v || '').trim()).filter(Boolean).join(' ');
          const ytMissed = fillFields.includes('youtubeUrl') && !s.youtubeUrl && ytQuery;
          const ytSearchLink = ytMissed ? (
            <div className={`flex flex-col gap-1.5 p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
              <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>YouTube</span>
              <span className={`text-sm ${mutedText}`}>No video found — a link has to be copied from a real search result, so it says nothing rather than guessing.</span>
              <a
                href={youtubeSearch(metadata)}
                target="_blank" rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
              >
                <ExternalLink size={12} /> Search YouTube for “{ytQuery}”
              </a>
            </div>
          ) : null;
          // Hoisted: a chart can yield no FIELDS and still have header lines
          // worth taking out, and the "nothing found" branch below used to
          // return before the offer was ever drawn.
          const plan = planLineRemoval(text, s.remove || []);
          const liftSection = plan.remove.length ? (
            /* The other half of reading a pasted chart: the lines those values
               came OFF. Left in place they are sung, printed and presented as
               though they were lyrics.

               Shown, never assumed. A wrong field costs one tap to put back; a
               deleted lyric line is gone — so this lists exactly what would go
               and waits. planLineRemoval has already dropped anything it could
               not find in the chart, and anything that looks musical, whatever
               the model proposed. */
            <div className={`flex flex-col gap-2 p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
              <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>Not part of the song</span>
              <p className={`text-xs ${mutedText}`}>These lines sit in the chart but aren't music. Taking them out leaves the chords and words untouched.</p>
              <ul className="flex flex-col gap-1">
                {plan.remove.map(r => (
                  <li key={r.index} className={`text-xs font-mono truncate ${dark ? 'text-gray-300' : 'text-gray-700'}`} title={r.line}>{r.line.trim()}</li>
                ))}
              </ul>
              <button
                onClick={() => applyLineLift(plan.remove.map(r => r.index))}
                className={`min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
              >
                Remove {plan.remove.length} line{plan.remove.length === 1 ? '' : 's'} from the chart
              </button>
            </div>
          ) : null;

          if (rows.length === 0) return (
            <div className="flex flex-col gap-4 min-h-0 overflow-y-auto overscroll-contain -mx-6 px-6">
            <p className={`text-sm ${mutedText}`}>
              {fillMode === 'chart'
                ? (liftSection
                    ? "Nothing to fill in from this chart — but these lines aren't part of the song."
                    : "This chart doesn't say anything the fields don't already have. Nothing was searched for, so nothing was guessed at — try Look it up if you want the details found.")
                : "Couldn't work out any details for this song. The key is read from the chords; the rest depends on identifying the song."}
            </p>
            {liftSection}
            {ytSearchLink}
            </div>
          );
          // Same predicate the per-row buttons already use, across every row: once
          // it's true there is nothing left to apply, so "Apply all" spends itself
          // (mirroring a row's "Applied") and Close becomes the primary action.
          // Derived from `metadata`, so editing a field afterwards re-arms it.
          // No tick boxes here — the choosing happened in step 1, and every row
          // shown is one the user asked for. This is purely "take it or leave it".
          const allApplied = rows.every(r => metadata[r.field] === r.value);
          // Did THIS dialog actually change anything? A row that merely agrees
          // with the song doesn't count, or a run that changed nothing would
          // still announce "All applied" / "Done".
          const appliedNow = rows.some(r => metadata[r.field] === r.value && fillBaseline[r.field] !== r.value);
          // The moment you apply ONE row by hand, picking is what you came to do
          // and "Apply all" is no longer what you are heading for — taking the
          // rest is a decision you have just declined for each row you skipped.
          // So it steps back to a plain outline (still usable, nothing is taken
          // away) and Close takes the blue. Previously the swap waited for every
          // row to be applied, which left the loudest button in the dialog
          // pointing at the one thing you had chosen not to do.
          const picking = appliedNow || allApplied;
          return (<>
            <div className="flex flex-col gap-4 min-h-0 overflow-y-auto overscroll-contain -mx-6 px-6">
            <p className={`text-xs ${mutedText}`}>
              {fillMode === 'chart'
                ? 'Read out of this chart, not guessed. Apply the ones you want.'
                : 'Apply the ones you want. Tempo, duration and the video are best guesses — double-check them.'}
            </p>
            <ul className="flex flex-col gap-2">
              {rows.map(r => (
                <li key={r.field} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                  <span className="flex flex-col min-w-0">
                    <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>{r.label}</span>
                    {/* Show what the song holds NOW alongside what was found, so a
                        change is legible as a change: "G → Am", not a bare "Am"
                        you have to remember the old value to judge. Only when
                        there IS a different current value — filling a blank is
                        not a replacement, and "G → G" on a matching row is noise.
                        YouTube is excluded: two URLs either side of an arrow are
                        unreadable at this width. */}
                    {(() => {
                      const current = (metadata[r.field] || '').trim();
                      const replacing = current && current !== r.value && r.field !== 'youtubeUrl';
                      return (
                        // The row used to be ONE truncating line, so a long title
                        // ran out of width mid-sentence and what got cut was the
                        // END — the suggestion itself. You were being asked to
                        // accept something you could not read. Only the CURRENT
                        // value truncates now: it is your own song's, you already
                        // know it, and it is there to mark the row as a change
                        // rather than to be read. The suggestion wraps and is
                        // shown whole, however long it is. The full pair is on
                        // the tooltip for anything that still needs checking.
                        <span
                          className={`text-sm min-w-0 ${dark ? 'text-gray-100' : 'text-gray-900'}`}
                          title={replacing ? `${current} → ${r.value}` : r.value}
                        >
                          {replacing && (<>
                            <span className={`inline-block max-w-[8rem] align-bottom truncate ${mutedText}`}>{current}</span>
                            <span className={`mx-1.5 ${mutedText}`}>→</span>
                          </>)}
                          <span className="break-words">{r.value}</span>
                        </span>
                      );
                    })()}
                    {/* YouTube gets a word instead of an arrow, so a replacement
                        still announces itself. */}
                    {r.field === 'youtubeUrl' && (metadata.youtubeUrl || '').trim() && metadata.youtubeUrl !== r.value && (
                      <span className={`text-[0.6875rem] ${mutedText}`}>replaces the current link</span>
                    )}
                  </span>
                  {/* Three states, not two. "Matches" means the song ALREADY
                      held this value — the tool agreeing with you, not acting on
                      your behalf. Labelling that "Applied" made a re-run look
                      like it had quietly changed things. */}
                  {(() => {
                    const settled = metadata[r.field] === r.value;
                    const agreed  = settled && fillBaseline[r.field] === r.value;
                    return (
                      <button
                        onClick={() => applyDetail(r.field, r.value)}
                        disabled={settled}
                        title={agreed ? 'Your song already has this — nothing to change'
                                      : settled ? 'You applied this' : 'Put this into the song'}
                        className={`shrink-0 px-3 py-1.5 text-xs rounded-full border transition-colors ${settled ? (dark ? 'border-gray-700 text-gray-600' : 'border-gray-200 text-gray-400') : 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500'}`}
                      >
                        {agreed ? 'Matches' : settled ? 'Applied' : 'Apply'}
                      </button>
                    );
                  })()}
                </li>
              ))}
            </ul>
            {ytSearchLink}
            {liftSection}
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                onClick={() => rows.forEach(r => applyDetail(r.field, r.value))}
                disabled={allApplied}
                className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors ${
                  allApplied
                    ? `border ${dark ? 'border-gray-700 text-gray-600' : 'border-gray-200 text-gray-400'}`
                    : picking
                      ? `border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`
                      : 'bg-indigo-600 hover:bg-indigo-500 text-white'
                }`}
              >
                {allApplied ? (appliedNow ? 'All applied' : 'Nothing to change') : 'Apply all'}
              </button>
            </div>
          </>);
        })()}
      </div>
    </div>
  );

  // Transposing advice — key suggestions (one-tap Apply → Transpose) + capo tips.
  const adviceDialog = adviceResult && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeAdvice(), false)}>
      <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[80vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Transposing advice</h2>
            <p className={`text-xs ${mutedText}`}>For {chordLibraryToInstrument(instrument)} · {aiLevel} level{metadata.key ? <> · currently in {metadata.key}</> : null}</p>
          </div>
          <CloseCircle dark={dark} onClick={() => closeAdvice()} className="-mt-4 -mr-4" />
        </div>
        {adviceResult.loading && (
          <AiProgress label="Working out your options…" percent={advicePct} dark={dark} onCancel={closeAdvice} />
        )}
        {!adviceResult.loading && adviceResult.error && (
          <p className="text-sm text-red-500">{adviceResult.error}</p>
        )}
        {!adviceResult.loading && adviceResult.data && (() => {
          const d = adviceResult.data;
          const nothing = !d.summary && d.keys.length === 0 && d.capo.length === 0;
          if (nothing) return <p className={`text-sm ${mutedText}`}>No advice came back — try adding the chords to the chart first.</p>;
          return (<>
            {d.summary && <p className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>{d.summary}</p>}
            {d.keys.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>Keys to try</span>
                {d.keys.map((k, i) => (
                  <div key={i} className={`flex items-center justify-between gap-3 p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                    <span className="flex flex-col min-w-0">
                      <span className={`text-sm font-medium ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{k.key}</span>
                      {k.why && <span className={`text-xs ${mutedText}`}>{k.why}</span>}
                    </span>
                    {KEY_NAMES.includes(k.key) && (
                      <button onClick={() => applySuggestedKey(k.key)} className="shrink-0 px-3 py-1.5 text-xs rounded-full bg-indigo-600 border border-indigo-600 text-white hover:bg-indigo-500 transition-colors">Apply</button>
                    )}
                  </div>
                ))}
              </div>
            )}
            {d.capo.length > 0 && (
              <div className="flex flex-col gap-2">
                <span className={`text-[0.6875rem] uppercase tracking-wide ${mutedText}`}>Capo</span>
                {d.capo.map((c, i) => (
                  <div key={i} className={`p-3 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                    <span className={`text-sm font-medium ${dark ? 'text-gray-100' : 'text-gray-900'}`}>Capo {c.fret}{c.shapes ? <> · play {c.shapes} shapes</> : null}</span>
                    {c.why && <p className={`text-xs mt-0.5 ${mutedText}`}>{c.why}</p>}
                  </div>
                ))}
              </div>
            )}
            <p className={`text-[0.6875rem] ${mutedText}`}>Apply sets Cue's Transpose (display only) — it doesn't change your saved text. Capo tips are just advice.</p>
            <AiRetryLink usedModel={adviceResult.model} onRetry={m => runAdvice(m)} dark={dark} />
          </>);
        })()}
      </div>
    </div>
  );

  // Ask about music — question box + answer; ask as many as you like.
  const askDialog = askOpen && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeAsk(), false)}>
      <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-3 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Ask about music</h2>
            <p className={`text-xs ${mutedText}`}>Answers at {aiLevel} level, aware of this song. Playing, theory, chords, technique.</p>
          </div>
          <CloseCircle dark={dark} onClick={() => closeAsk()} className="-mt-4 -mr-4" />
        </div>
        <textarea
          value={askQuestion}
          onChange={e => setAskQuestion(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); submitAsk(); } }}
          placeholder="e.g. What's an easy strumming pattern for this? How do I play Bm on ukulele?"
          rows={3}
          autoComplete="off" data-1p-ignore data-lpignore="true"
          className={`w-full px-3 py-2.5 text-sm rounded-lg border outline-none focus:border-indigo-500 resize-y ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
        />
        <button
          onClick={() => submitAsk()}
          disabled={asking || !askQuestion.trim()}
          className={`min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors ${asking || !askQuestion.trim() ? (dark ? 'bg-gray-800 text-gray-600' : 'bg-gray-100 text-gray-400') : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
        >
          {asking ? <span className="inline-flex items-center gap-2"><Loader2 size={14} className="animate-spin" /> Thinking…</span> : 'Ask'}
        </button>
        {askError && <p className="text-sm text-red-500">{askError}</p>}
        {askAnswer && !askError && (
          <div className={`text-sm whitespace-pre-wrap rounded-xl border p-3 ${dark ? 'border-gray-700 text-gray-200 bg-gray-800/50' : 'border-gray-200 text-gray-800 bg-gray-50'}`}>{askAnswer}</div>
        )}
        {/* Try again with the stronger model when an answer looks off. Slower and
            pricier, so it's on demand only. */}
        {askAnswer && !asking && lastAsk && (
          <AiRetryLink usedModel={lastAskModel} onRetry={m => submitAsk(lastAsk, m)} dark={dark}
            title={`Re-run this question on the ${escalatedTierLabel()} model — slower, and costs more`} />
        )}
      </div>
    </div>
  );

  // Add missing chord shapes — review each proposed voicing as a rendered
  // diagram before it's saved to the custom library.
  const chordDialog = chordResult && (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeChords(), false)}>
      <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-col gap-1">
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Add missing chord shapes</h2>
            {chordResult.missing.length > 0 && (
              <p className={`text-xs ${mutedText}`}>Undefined chords: {chordResult.missing.join(', ')}</p>
            )}
          </div>
          <CloseCircle dark={dark} onClick={() => closeChords()} className="-mt-4 -mr-4" />
        </div>
        {chordResult.loading && (
          <AiWaiting label="Working out the shapes…" dark={dark} onCancel={closeChords} />
        )}
        {!chordResult.loading && chordResult.error && (
          <p className="text-sm text-red-500">{chordResult.error}</p>
        )}
        {/* Nothing to do — reached without calling the model at all, so it
            appears the instant you press the button. */}
        {chordResult.allPresent && (<>
          <p className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>
            Every chord in this song already has a diagram for {chordLibraryToInstrument(instrument)}.
            There is nothing to add.
          </p>
        </>)}
        {/* Everything offered was taken. Says so, and says WHERE it went: these
            go to the instrument's chord library, not into the song — which is
            why Save stays grey afterwards. Without this line the only signal
            was a list that emptied itself. */}
        {!chordResult.loading && !chordResult.error && chordResult.shapes.length === 0
          && chordResult.missing.length === 0 && (chordResult.added || 0) > 0 && (
          <p className="text-sm text-green-600 dark:text-green-400">
            {chordResult.added === 1 ? 'Shape added' : `${chordResult.added} shapes added`} to your{' '}
            {chordLibraryToInstrument(instrument)} library and saved. They're in the chord panel now —
            edit or delete them there any time.
          </p>
        )}
        {/* The model returned no voicings. It previously said "All set — nothing
            left to add", which claims the chords are COVERED when they aren't —
            and sent at least one person hunting for a bug in chord detection. */}
        {!chordResult.loading && !chordResult.error && chordResult.shapes.length === 0
          && chordResult.missing.length > 0 && (
          <p className={`text-sm ${mutedText}`}>
            Couldn't work out {chordResult.missing.length === 1 ? 'a shape' : 'shapes'} for{' '}
            <span className={dark ? 'text-gray-200' : 'text-gray-800'}>{chordResult.missing.join(', ')}</span>{' '}
            on {chordLibraryToInstrument(instrument)}. Extended and altered chords have more notes
            than strings, so they're worth a second try on the stronger model.
          </p>
        )}
        {!chordResult.loading && chordResult.shapes.length > 0 && (<>
          <p className={`text-xs ${mutedText}`}>Check each shape, then add it to your {chordLibraryToInstrument(instrument)} library. You can edit or delete any custom chord later in the chord panel.</p>
          <AiCaution dark={dark}>AI can get things wrong — try a shape on the instrument before you rely on it.</AiCaution>
          <ul className="flex flex-col gap-2">
            {chordResult.shapes.map((shape, i) => (
              <li key={i} className={`flex items-center gap-3 p-2 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                <div className="shrink-0"><ChordDiagram chord={shape} scale={1} theme={dark ? 'dark' : 'light'} chordColor={chordColor} /></div>
                <span className="flex-1 min-w-0">
                  <span className={`text-sm font-medium font-mono ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{shape.name}</span>
                  <span className={`block text-xs font-mono ${mutedText}`}>
                    {shapeNotes(shape.frets, getActiveTuning(instrument)).join(' ')}
                  </span>
                  <span className={`block text-xs ${mutedText}`}>{shape.frets.map(f => f === -1 ? '×' : f).join(' · ')}</span>
                </span>
                <button onClick={() => addChordShape(shape)} className="shrink-0 px-3 py-1.5 text-xs rounded-full bg-indigo-600 border border-indigo-600 text-white hover:bg-indigo-500 transition-colors">Add</button>
              </li>
            ))}
          </ul>
          <div className="flex gap-2">
            <button
              onClick={() => { chordResult.shapes.forEach(addChordShape); }}
              className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors"
            >
              Add all
            </button>
          </div>
        </>)}

        {/* Outside the shapes-found branch: when nothing came back is exactly
            when escalating matters, and it used to be the one state with no way
            forward. */}
        {!chordResult.loading && !chordResult.error && chordResult.missing.length > 0 && (
          <AiRetryLink usedModel={chordResult.model} onRetry={m => runChordShapes(chordResult.missing, m)} dark={dark}
            title={`Re-fetch these shapes on the ${escalatedTierLabel()} model — slower, and costs more`} />
        )}
      </div>
    </div>
  );

  // Find alternate chord voicings — pick a chord from the song, then review other
  // ways to play it. Step one is local and instant; only the pick costs anything.
  const voicingDialog = voicings && (() => {
    const names = songChordNames();
    const inst = chordLibraryToInstrument(instrument);
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeVoicings(), false)}>
        <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
          <div className="flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1">
              <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Find alternate chord voicings</h2>
              <p className={`text-xs ${mutedText}`}>
                {voicings.chord
                  ? <>Other ways to play <span className="font-mono">{voicings.chord}</span> on {inst}</>
                  : `Pick a chord from this song to see other ways to play it on ${inst}.`}
              </p>
            </div>
            <CloseCircle dark={dark} onClick={() => closeVoicings()} className="-mt-4 -mr-4" />
          </div>

          {/* STEP ONE — the song's chords, each showing what the library already
              holds. The count is the useful part: a chord with one shape is
              where this tool has something to offer, and a chord with none is a
              job for Add missing chord shapes instead, which the row says. */}
          {!voicings.chord && (
            names.length === 0 ? (
              <p className={`text-sm ${mutedText}`}>No chords in this song yet.</p>
            ) : (
              <ul className="flex flex-col gap-1.5">
                {names.map(name => {
                  const have = shapesForName(name, instrument);
                  return (
                    <li key={name}>
                      <button
                        onClick={() => runVoicings(name)}
                        className={`w-full flex items-center gap-3 p-2 rounded-xl border text-left transition-colors ${dark ? 'border-gray-700 hover:bg-gray-800' : 'border-gray-200 hover:bg-gray-50'}`}
                      >
                        <span className="shrink-0 w-12">
                          {have[0]
                            ? <ChordDiagram chord={have[0]} scale={0.8} theme={dark ? 'dark' : 'light'} chordColor={chordColor} />
                            : <span className={`text-xs ${mutedText}`}>—</span>}
                        </span>
                        <span className="flex-1 min-w-0">
                          <span className={`text-sm font-medium font-mono ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{name}</span>
                          <span className={`block text-xs ${mutedText}`}>
                            {have.length === 0
                              ? 'No shape yet — use Add missing chord shapes'
                              : have.length === 1 ? '1 shape in your library' : `${have.length} shapes in your library`}
                          </span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )
          )}

          {/* STEP TWO */}
          {voicings.chord && (<>
            {voicings.loading && (() => {
              const p = stageProgress(voicingStage, VOICING_STAGE);
              // INDETERMINATE UNTIL THERE IS SOMETHING TO COUNT, which is this
              // tool's shape rather than a preference. It never searches, so
              // there are no early events: the model thinks the whole answer
              // through and then writes it quickly. A bar that reports 6% for
              // most of the wait and then races is telling the truth about its
              // counter and a lie about the work — and a still bar is the one
              // thing that reads as broken. The sweep says "working"; the
              // moment a voicing lands it becomes a real measurement.
              const counting = (voicingStage?.wrote || 0) > 0;
              // While it is still thinking there is nothing to count, so the bar
              // sweeps — and the caption carries the model's own account of what
              // it is doing instead of a number it cannot honestly give.
              return <AiProgress
                label={counting ? p.label : 'Working it out…'}
                detail={counting ? p.detail : voicingThought}
                percent={counting ? p.percent : null}
                dark={dark}
                onCancel={closeVoicings}
              />;
            })()}
            {!voicings.loading && voicings.error && <p className="text-sm text-red-500">{voicings.error}</p>}

            {!voicings.loading && !voicings.error && voicings.list.length === 0 && (voicings.added || 0) > 0 && (
              <p className="text-sm text-green-600 dark:text-green-400">
                {voicings.added === 1 ? 'Voicing added' : `${voicings.added} voicings added`} to your {inst} library
                and saved. They're in the chord panel now — and in this song's chord picker, so you can choose
                which one this song uses.
              </p>
            )}

            {/* Nothing came back. Said plainly, and without implying the chord is
                covered — the sibling tool learned that the hard way. A four-string
                instrument genuinely has few ways to play some chords. */}
            {!voicings.loading && !voicings.error && voicings.list.length === 0 && (voicings.added || 0) === 0 && (
              <p className={`text-sm ${mutedText}`}>
                No other voicings came back for <span className="font-mono">{voicings.chord}</span> that
                you don't already have. On {inst} some chords really do have only one shape worth playing.
              </p>
            )}

            {!voicings.loading && voicings.list.length > 0 && (<>
              <AiCaution dark={dark}>AI can get things wrong — try a shape on the instrument before you rely on it.</AiCaution>
              <ul className="flex flex-col gap-2">
                {voicings.list.map((shape, i) => (
                  <li key={i} className={`flex items-center gap-3 p-2 rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                    <div className="shrink-0"><ChordDiagram chord={shape} scale={1} theme={dark ? 'dark' : 'light'} chordColor={chordColor} /></div>
                    <span className="flex-1 min-w-0">
                      <span className={`text-sm font-medium font-mono ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{shape.name}</span>
                      {shape.label && <span className={`block text-xs ${mutedText}`}>{shape.label}</span>}
                      {/* THE NOTES IT ACTUALLY SOUNDS, computed here from the
                          tuning and the frets — not taken from the answer. This
                          is the line that settles an argument in one glance:
                          1-2-1-2 on a GCEA ukulele reads G# D F B, which is a
                          diminished 7th and an E7b9 without its root, whatever
                          the chord above it is called. */}
                      <span className={`block text-xs font-mono ${mutedText}`}>
                        {shapeNotes(shape.frets, getActiveTuning(instrument)).join(' ')}
                      </span>
                      <span className={`block text-xs ${mutedText}`}>{shape.frets.map(f => f === -1 ? '×' : f).join(' · ')}</span>
                    </span>
                    <button onClick={() => addVoicing(shape)} className="shrink-0 px-3 py-1.5 text-xs rounded-full bg-indigo-600 border border-indigo-600 text-white hover:bg-indigo-500 transition-colors">Add</button>
                  </li>
                ))}
              </ul>
              <button
                onClick={() => voicings.list.forEach(addVoicing)}
                className="min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors"
              >
                Add all
              </button>
            </>)}

            {!voicings.loading && (
              <div className="flex gap-2">
                {/* Back, not Close: picking one chord and then wanting the next
                    is the normal way to use this, and closing to reopen loses
                    the list you were working down. */}
                <button
                  onClick={() => setVoicings({ chord: null, loading: false, error: '', list: [], added: 0 })}
                  className={`flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                >
                  Another chord
                </button>
              </div>
            )}

            {!voicings.loading && !voicings.error && voicings.list.length === 0 && (
              <AiRetryLink usedModel={voicings.model} onRetry={m => runVoicings(voicings.chord, m)} dark={dark}
                title={`Look again on the ${escalatedTierLabel()} model — slower, and costs more`} />
            )}
          </>)}
        </div>
      </div>
    );
  })();

  // --------------------------------------------------------------------------

  return (
    <div className={`ios-glass-inset h-dvh ${rootBg} flex flex-col`} style={typingBox?.height ? { height: typingBox.height, transform: typingBox.top ? `translateY(${typingBox.top}px)` : undefined } : undefined}>
      {/* Header */}
      <header className={`px-4 py-2 border-b ${border} ${typing ? 'hidden' : 'flex'} items-center gap-3 shrink-0`}>
        {/* THE WAY OUT, on the left. Back rather than close: an X says "discard",
            and this one raises the unsaved-changes prompt and returns you to the
            library, which is what a chevron says. Glass rather than indigo,
            because indigo in Cue means "the primary thing here" and the primary
            thing in an editor is Save, not leaving. Same treatment as Present's,
            so the way out is one thing wherever you are.

            It is IN the toolbar rather than floating over the text: the editor
            has chrome to hold it, which also keeps it clear of the macOS window
            controls that made Present's have to push itself down. */}
        <RoundButton
          size={ROUND_SIZE_ACTION}
          label={backLabel} title={backLabel}
          glass fill={GLASS(dark).fill} border={GLASS(dark).border} color={GLASS(dark).ink}
          onActivate={() => isDirty ? setShowBackConfirm(true) : onBack()}
        >
          <ChevronLeft size={26} strokeWidth={2.5} />
        </RoundButton>

        {/* The title now looks like the field it is. It was a bare transparent
            input jammed into the corner, which reads as a heading — so people did
            not see it, and did not realise they could type in it. A quiet box and
            a focus ring say "editable" without competing with the song below. */}
        <input
          value={metadata.title}
          onChange={e => { setMetadata(m => ({ ...m, title: e.target.value })); setIsDirty(true); }}
          placeholder="Song title"
          className={`flex-1 min-w-0 text-lg font-bold rounded-lg border px-2.5 py-1 outline-none transition-colors ${
            dark
              ? 'text-white placeholder-gray-600 bg-gray-800/60 border-gray-700 hover:border-gray-600 focus:border-indigo-500 focus:bg-gray-800'
              : 'text-gray-900 placeholder-gray-400 bg-gray-50 border-gray-200 hover:border-gray-300 focus:border-indigo-500 focus:bg-white'
          }`}
        />

        <div className="flex items-center gap-2 shrink-0">
          {inSetlist && (
            <>
              {/* Prev/Next: pill (icon + label) when wide, icon-only circle when
                  narrow — the label costs width a phone header can't spare. */}
              <RoundButton
                size={ROUND_SIZE_ACTION} pill={!isNarrow}
                label="Previous song" title="Previous song"
                fill={headerFill} disabled={!hasPrev}
                onActivate={() => requestNav(setlistIdx - 1)}
              >
                <TriangleLeft size={22} />{!isNarrow && <PillLabel>Prev</PillLabel>}
              </RoundButton>
              <span className={`text-xs ${mutedText}`}>{setlistIdx + 1}/{setlistSongs.length}</span>
              <RoundButton
                size={ROUND_SIZE_ACTION} pill={!isNarrow}
                label="Next song" title="Next song"
                fill={headerFill} disabled={!hasNext}
                onActivate={() => requestNav(setlistIdx + 1)}
              >
                {!isNarrow && <PillLabel>Next</PillLabel>}<TriangleRight size={22} />
              </RoundButton>
            </>
          )}
          {(() => {
            const hasYT = !!youtubeEmbedUrl(metadata.youtubeUrl);
            return (
              <RoundButton
                size={ROUND_SIZE_ACTION}
                label={hasYT ? 'Play YouTube' : 'No YouTube URL saved'}
                title={hasYT ? 'Play YouTube' : 'No YouTube URL saved'}
                fill={headerFill} disabled={!hasYT}
                onActivate={() => openPlayer(metadata.youtubeUrl, metadata)}
              >
                {/* Red brand mark (editor-header override). Present keeps its
                    white currentColor because it sits over lyrics; here the mark's
                    red aids recognition. RoundButton's opacity still dims it when
                    disabled. #ff0033 reads on both the slate and night fills. */}
                <svg viewBox="0 0 24 24" width="22" height="22" fill="#ff0033" aria-hidden="true"><path d="M23.5 6.2a3 3 0 0 0-2.1-2.1C19.5 3.6 12 3.6 12 3.6s-7.5 0-9.4.5A3 3 0 0 0 .5 6.2 31.4 31.4 0 0 0 0 12a31.4 31.4 0 0 0 .5 5.8 3 3 0 0 0 2.1 2.1c1.9.5 9.4.5 9.4.5s7.5 0 9.4-.5a3 3 0 0 0 2.1-2.1A31.4 31.4 0 0 0 24 12a31.4 31.4 0 0 0-.5-5.8zM9.7 15.5V8.5l6.3 3.5-6.3 3.5z"/></svg>
              </RoundButton>
            );
          })()}
          {onReturn ? (
            // Reached only by Edit-from-Present, so the context is known: circle,
            // icon-only, tooltip carries the meaning.
            <RoundButton
              size={ROUND_SIZE_ACTION}
              label="Return to Performance" title="Return to Performance"
              fill={headerFill}
              onActivate={async () => {
                const id = pendingPdf ? await handleSave() : songId; // as Present, below
                onReturn({ id, metadata, text, chordStyle: displayMode, previewMode: previewFormat, diagramScale: chordDiagramSize, chordPrefs, displayKey, type: songType, fullPage, embed, condensed, pdfRotate, pdfPageTurns, pdfStops, unsavedFrom: isDirty && !pendingPdf ? baselineRef.current : undefined });
              }}
            >
              <Undo2 size={22} strokeWidth={2} />
            </RoundButton>
          ) : (
            <RoundButton
              size={ROUND_SIZE_ACTION} pill={!isNarrow || roomy}
              label="Present" title="Present"
              fill={headerFill}
              onActivate={async () => {
                // Present loads a PDF's bytes from the pdfs store by song id. A
                // sheet picked here but not yet saved isn't there (and a new song
                // has no id to key it under), so Present would show the missing
                // placeholder. Save first, and present the id that comes back.
                const id = pendingPdf ? await handleSave() : songId;
                const here = { id, metadata, text, chordStyle: displayMode, previewMode: previewFormat, diagramScale: chordDiagramSize, displayKey, chordPrefs, type: songType, fullPage, embed, condensed, pdfRotate, pdfPageTurns, pdfStops, unsavedFrom: isDirty && !pendingPdf ? baselineRef.current : undefined };
                if (!inSetlist) { onPresent?.([here], 0); return; }
                // Opened from a list: Present the list, from this song, so ◀/▶
                // go on through it as they do from the Library. This song as it
                // stands here, the others as saved, not as they were when the
                // list was opened.
                const saved = await loadSongs();
                onPresent?.(setlistSongs.map((s, i) => (i === setlistIdx ? here : saved.find(x => x.id === s.id) ?? s)), setlistIdx);
              }}
            >
              <Tv size={22} strokeWidth={2} />{(!isNarrow || roomy) && <PillLabel>Present</PillLabel>}
            </RoundButton>
          )}


        </div>
      </header>

      {/* Metadata form */}
      {(!sideways || (detailsOpen && !typing)) && (
        <MetadataForm
          metadata={metadata}
          onChange={m => { setMetadata(m); setIsDirty(true); }}
          fullPage={fullPage}
          onFullPageChange={v => { setFullPage(v); setIsDirty(true); }}
        />
      )}

      {/* Toolbar */}
      {/* py-1 in compact chrome: the overflow trigger pads its hit area to the
          44px minimum, which is 8px taller than the h-9 pills it replaces. The
          tighter padding absorbs that so the row is no taller than before. */}
      <div className={`px-4 ${compactChrome ? 'py-1 gap-1' : 'py-2 gap-3'} border-b ${border} ${dark ? 'bg-gray-950' : 'bg-gray-50'} ${typing ? 'hidden' : 'flex'} items-center shrink-0 ${compactChrome ? 'flex-nowrap' : 'flex-wrap'}`}
      >

        {/* Compact chrome keeps only Save + the overflow trigger in this row;
            everything else moves into the menu below. */}
        {!compactChrome && (<>
        {/* Transpose — a saved, display-only lens. Sets the song's displayKey so
            Preview/Present render transposed; never rewrites the source text or
            the real key (metadata.key) until "Transpose source". Persists on Save. */}
        {/* Transpose group — the key dropdown and "Transpose source" are boxed
            together to show they're one control: pick a different key on the left
            and the "commit it into the source" button on the right wakes up. */}
        <div className={`flex items-center gap-2 rounded-lg border pl-2 pr-1 ${dark ? 'border-gray-700' : 'border-gray-300'}`}>
          <span className={`text-xs ${mutedText}`}>Transpose:</span>
          <select
            value={displayKey}
            onChange={e => { setDisplayKey(e.target.value); setIsDirty(true); }}
            title="Transpose the displayed chords to another key (a display lens; the source text is unchanged until you use Transpose source)"
            // Height matches the neighbouring buttons (h-9); other styling is the
            // select's own (not the button size).
            className={`h-9 px-2 text-sm rounded border focus:border-indigo-500 outline-none cursor-pointer ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
          >
            <option value="">{metadata.key || '—'}</option>
            {KEY_NAMES.filter(n => n !== metadata.key).map(n => (
              <option key={n} value={n}>{n}</option>
            ))}
          </select>
          {/* Transpose source — bake the current transpose into the text and make
              it the song's key. Enabled only when a transpose is active. */}
          <button
            onClick={transposeSource}
            disabled={!transposeActive}
            aria-label="Transpose source"
            title="Transpose source — rewrite the song's chords to the Transpose key and make it the song's key (recoverable via Revert until you Save)"
            className={`flex items-center justify-center ${toolCtl} ${
              transposeActive
                ? dark ? 'border-gray-700 text-gray-300 hover:text-white' : 'border-gray-300 text-gray-600 hover:text-gray-900'
                : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
            }`}
          >
            <ArrowDownToLine size={14} />
          </button>
        </div>

        {/* Find */}
        <button
          onClick={showFR ? closeFR : openFR}
          className={`flex items-center gap-1 ${toolCtl} ${
            showFR
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : dark ? 'border-gray-700 text-gray-400 hover:text-white' : 'border-gray-300 text-gray-500 hover:text-gray-900'
          }`}
          title="Find & Replace (Cmd+F)"
        >
          {showFR ? 'Done' : <><Search size={11} /> Find</>}
        </button>

        </>)}

        {/* Save — always visible outside compact; the compact cluster below
            renders its own Save in the requested VK · Find · Save · Revert order. */}
        {!compactChrome && (
          <button
            onClick={handleSave}
            disabled={!isDirty}
            className={`flex items-center gap-1 ${toolCtl} ${
              isDirty
                ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500'
                : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
            }`}
          >
            <Save size={11} /> Save
          </button>
        )}

        {/* Compact chrome line: VK · Find · Save · Revert, plus the OL/B format
            toggles when there is room (landscape). Portrait keeps the toggles in
            the overflow menu. */}
        {compactChrome && (<>
          {/* Sideways only: the form's fields, a tap away. The key is on the
              button because it is the one you look for. */}
          {sideways && (
            <button
              onClick={() => setDetailsOpen(o => !o)}
              aria-expanded={detailsOpen}
              title="Artist, key, capo, tempo, duration, display and YouTube link"
              className={`flex items-center gap-1 shrink-0 whitespace-nowrap ${toolCtl} ${
                detailsOpen
                  ? 'bg-indigo-600 border-indigo-600 text-white'
                  : dark ? 'border-gray-700 text-gray-300' : 'border-gray-300 text-gray-600'
              }`}
            >
              Details{metadata.key ? ` · ${metadata.key}` : ''}
            </button>
          )}
          {/* Transpose group — "Tr" key dropdown + the Transpose source icon,
              boxed together so they read as one linked control (same as wide). */}
          <div className={`flex items-center gap-1 shrink-0 rounded-lg border pl-1.5 pr-1 ${dark ? 'border-gray-700' : 'border-gray-300'}`}>
            <span className={`text-xs ${mutedText}`}>Tr</span>
            <select
              value={displayKey}
              onChange={e => { setDisplayKey(e.target.value); setIsDirty(true); }}
              title="Transpose"
              aria-label="Transpose"
              className={`h-9 px-1.5 text-xs rounded-lg border focus:border-indigo-500 outline-none cursor-pointer ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
            >
              <option value="">{metadata.key || '—'}</option>
              {KEY_NAMES.filter(n => n !== metadata.key).map(n => (
                <option key={n} value={n}>{n}</option>
              ))}
            </select>
            <button
              onClick={transposeSource}
              disabled={!transposeActive}
              aria-label="Transpose source"
              title="Transpose source — rewrite the chords to the Transpose key and make it the song's key"
              className={`flex items-center justify-center h-9 px-2 rounded-lg border transition-colors ${
                transposeActive
                  ? dark ? 'border-gray-700 text-gray-300 hover:text-white' : 'border-gray-300 text-gray-600 hover:text-gray-900'
                  : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
              }`}
            >
              <ArrowDownToLine size={14} />
            </button>
          </div>
          <button
            onClick={showFR ? closeFR : openFR}
            className={`flex items-center gap-1 ${toolCtl} ${
              showFR
                ? 'bg-indigo-600 border-indigo-600 text-white'
                : dark ? 'border-gray-700 text-gray-400 hover:text-white' : 'border-gray-300 text-gray-500 hover:text-gray-900'
            }`}
            title={showFR ? 'Close Find' : 'Find & Replace (Cmd+F)'}
          >
            {showFR ? <X size={14} /> : <Search size={14} />}{roomy && (showFR ? 'Done' : 'Find')}
          </button>
          <button
            onClick={handleSave}
            disabled={!isDirty}
            title="Save"
            className={`flex items-center gap-1 ${toolCtl} ${
              isDirty
                ? 'bg-indigo-600 border-indigo-600 text-white hover:bg-indigo-500'
                : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
            }`}
          >
            <Save size={14} />{roomy && 'Save'}
          </button>
          <button
            onClick={() => setShowRevertConfirm(true)}
            disabled={!isDirty}
            title="Revert — discard changes since last save"
            className={`flex items-center gap-1 ${toolCtl} ${
              isDirty
                ? dark ? 'border-gray-700 text-gray-300 hover:text-white' : 'border-gray-300 text-gray-600 hover:text-gray-900'
                : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
            }`}
          >
            <RotateCcw size={14} />{roomy && 'Revert'}
          </button>
          {/* The phone's chord format: one button cycling IN -> OL -> IM. The
              three-segment switch does not fit here.
              No min-width: toolCtl already gives the same h-9 and px-3 as every
              other control on this row, so two letters come out the same width as
              a 14px icon and the button matches its neighbours. It widens once for
              "Sense" on an empty song and settles as soon as you type, which is
              not worth 20px of permanent padding. */}
          {roomy && (
            <span className="shrink-0">
              <SegmentedControl
                options={[
                  { id: 'brackets', label: 'Inline' },
                  { id: 'over',     label: 'Over' },
                  ...(imbedAvailable ? [{ id: 'imbed', label: 'Imbed' }] : []),
                ]}
                value={embed && imbedAvailable ? 'imbed' : displayMode}
                onChange={setChordFormat}
                segmentPadX={6}
                ariaLabel="Chord format"
              />
            </span>
          )}
          {formatsInline && !roomy && (
            <button
              onClick={cycleFormat}
              title={`Chord format: ${isEmptyText ? 'sensed from the song' : formatName}. Tap to cycle${imbedAvailable ? ' Inline, Over, Imbed' : ' Inline and Over'} — it converts the text and sets the preview to match.`}
              className={`${toolCtl} shrink-0 text-center ${dark ? 'border-gray-700 text-gray-300 hover:text-white' : 'border-gray-300 text-gray-600 hover:text-gray-900'}`}
            >
              {isEmptyText ? 'Sense' : formatShort}
            </button>
          )}
        </>)}

        {!compactChrome && (<>
        {/* Revert — discard changes since the last save (or since opening, before
            the first save). Enabled only when dirty, symmetric with Save. */}
        <button
          onClick={() => setShowRevertConfirm(true)}
          disabled={!isDirty}
          title="Discard changes since last save"
          className={`flex items-center gap-1 ${toolCtl} ${
            isDirty
              ? dark ? 'border-gray-700 text-gray-300 hover:text-white' : 'border-gray-300 text-gray-600 hover:text-gray-900'
              : dark ? 'border-gray-700 text-gray-600 cursor-not-allowed' : 'border-gray-300 text-gray-400 cursor-not-allowed'
          }`}
        >
          <RotateCcw size={11} /> Revert
        </button>

        {/* Ink always shows on the Preview, so all it needs here is a way to clear it. */}
        {hasAnnotation && (
          <div className="flex items-center gap-1">
            {clearAnnotConfirm ? (
              <>
                <span className={`text-xs ${mutedText}`}>Clear ink?</span>
                <button onClick={handleClearAnnotations} className="h-9 px-2 text-xs bg-red-600 hover:bg-red-500 text-white rounded-lg transition-colors">Yes</button>
                <button onClick={() => setClearAnnotConfirm(false)} className={`h-9 px-2 text-xs rounded-lg transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-200 hover:bg-gray-300 text-gray-700'}`}>No</button>
              </>
            ) : (
              <button
                onClick={() => setClearAnnotConfirm(true)}
                title="Delete all annotations for this song"
                className={`h-9 px-2 text-xs rounded-lg border transition-colors ${dark ? 'border-gray-700 text-gray-400 hover:text-red-400' : 'border-gray-300 text-gray-500 hover:text-red-500'}`}
              >Clear ink</button>
            )}
          </div>
        )}

        {/* Chord format — one three-position switch where there used to be a
            toggle and a greyed-out companion. Ordered by how much room each one
            gives a chord: inline, then a line of names, then a band of diagrams.
            Left to right reads compact to roomy, the same direction Condense
            pulls, which is what makes the order memorable rather than arbitrary.

            IMBED IS OMITTED, NOT GREYED, when it cannot work — no chord
            instrument, or a compact layout where the renderer ignores it anyway.
            Partly because SegmentedControl has no disabled state, and partly
            because a permanently dead third of a control looks broken. Two
            segments then, and nothing pretending to be available.

            One word each because the stacked size gives a 12px label: "Over
            Lyrics" would wrap or truncate at that size, which is the problem this
            is meant to solve. */}
        {!compactChrome && (
        <SegmentedControl
          options={[
            /* "Inline", not "Brackets". Segments are equal width and labels never
               wrap, so the longest one sets the width of all three — and this reads
               as one family with the other two, because all three answer the same
               question: where does the chord go? The id stays 'brackets', which is
               what the song stores. */
            { id: 'brackets', label: 'Inline', icon: <FormatIcon kind="brackets" /> },
            { id: 'over',     label: 'Over',     icon: <FormatIcon kind="over" /> },
            ...(imbedAvailable
              ? [{ id: 'imbed', label: 'Imbed', icon: <FormatIcon kind="imbed" /> }]
              : []),
          ]}
          value={embed && imbedAvailable ? 'imbed' : displayMode}
          onChange={setChordFormat}
          size="stack"
          fullWidth={false}
          /* 9, deliberately tighter than the 14 every other stacked selector uses.
             Not an oversight — DO NOT "fix" it back. The others head a row of
             their own and can spend the width; this one shares a toolbar with the
             AI button, Find, Transpose and the rest. Bare label width (no pad at
             all) read as too small, 14 was more than the row wants to give: 9 is
             where Howard settled. */
          segmentPadX={9}
          ariaLabel="Chord format"
        />
        )}

        </>)}

        {/* AI menu — rendered in BOTH layouts (previously wide-only, so it was
            missing on phones). Muted until a key is saved; tapping it while muted
            opens the setup so touch users aren't stranded.
            Shown for PDF songs too: the tools that RESEARCH a song (find it
            online, fill in details, chord shapes for chords you typed, strumming,
            Ask) work from its title and any chords you add, and don't care that
            the chart is an image. The ones that REWRITE chart text — clean up,
            detect structure, condense — are disabled per item below. */}
        <span ref={aiAnchorRef} className="relative inline-flex shrink-0">
            <button
              onClick={() => { setAiReady(hasApiKey()); setAiMenuOpen(o => !o); }}
              aria-haspopup="menu" aria-expanded={aiMenuOpen} aria-label="AI"
              title={aiReady ? 'AI — find music, clean up, fill in details' : 'AI — add your Anthropic key in Settings to enable'}
              className={`flex items-center gap-1 ${toolCtl} ${
                aiReady
                  ? dark ? 'border-gray-700 text-gray-200 hover:text-white' : 'border-gray-300 text-gray-700 hover:text-gray-900'
                  : dark ? 'border-gray-800 text-gray-600' : 'border-gray-200 text-gray-400'
              }`}
            >
              {aiBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />} AI
            </button>
            <OverflowMenu open={aiMenuOpen} onClose={() => setAiMenuOpen(false)} dark={dark}>
              {aiReady ? (<>
                <button type="button" role="menuitem" tabIndex={-1} className={menuItem}
                  onClick={() => runFromAiMenu(runFind)}>
                  <Globe size={15} className="opacity-70" /> Find music online
                </button>
                <button type="button" role="menuitem" tabIndex={-1} disabled={isEmptyText || songType === 'pdf'}
                  className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                  onClick={() => runFromAiMenu(runCleanup)}>
                  <Wand2 size={15} className="opacity-70" /> Clean up formatting
                </button>
                {/* Not isEmptyText: a pdf song with a title and no typed chords
                    is exactly when this is most useful. */}
                <button type="button" role="menuitem" tabIndex={-1} disabled={!canIdentifySong()}
                  className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                  onClick={() => runFromAiMenu(openFillAsk)}>
                  <ListPlus size={15} className="opacity-70" /> Fill in song details
                </button>
                <button type="button" role="menuitem" tabIndex={-1} disabled={isEmptyText || songType === 'pdf'}
                  className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                  onClick={() => runFromAiMenu(runDetectStructure)}>
                  <ListTree size={15} className="opacity-70" /> Detect structure
                </button>
                <button type="button" role="menuitem" tabIndex={-1} disabled={isEmptyText || songType === 'pdf'}
                  className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                  onClick={() => runFromAiMenu(runCondense)}>
                  <Minimize2 size={15} className="opacity-70" /> Condense (fit to page)
                </button>
                {condensed && (
                  <button type="button" role="menuitem" tabIndex={-1}
                    className={menuItem}
                    onClick={() => runFromAiMenu(runExpand)}>
                    <Maximize2 size={15} className="opacity-70" /> Expand (show in full)
                  </button>
                )}
                {instrument !== 'none' && (
                  <button type="button" role="menuitem" tabIndex={-1} disabled={isEmptyText}
                    className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                    onClick={() => runFromAiMenu(runChordShapes)}>
                    <Guitar size={15} className="opacity-70" /> Add missing chord shapes
                  </button>
                )}
                {/* Its sibling, and deliberately next to it: one fills the gaps,
                    the other gives you choices for a chord you can already play. */}
                {instrument !== 'none' && (
                  <button type="button" role="menuitem" tabIndex={-1} disabled={isEmptyText}
                    className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                    onClick={() => runFromAiMenu(openVoicings)}>
                    <Guitar size={15} className="opacity-70" /> Find alternate chord voicings
                  </button>
                )}
                {/* Its "Apply" sets the Transpose key, so it is for any song that
                    Transpose can move: a PDF too, once Cue has found the chords
                    printed on it. Not a scan, whose page can't move. */}
                <button type="button" role="menuitem" tabIndex={-1} disabled={songType === 'pdf' && !(pdfChordCount > 0)}
                  className={`${menuItem} disabled:opacity-40 disabled:cursor-not-allowed`}
                  onClick={() => runFromAiMenu(runAdvice)}>
                  <ArrowLeftRight size={15} className="opacity-70" /> Transposing advice
                </button>
                <button type="button" role="menuitem" tabIndex={-1}
                  className={menuItem}
                  onClick={() => runFromAiMenu(runStrumming)}>
                  <Music size={15} className="opacity-70" /> Strumming pattern
                </button>
                <button type="button" role="menuitem" tabIndex={-1}
                  className={menuItem}
                  onClick={() => runFromAiMenu(() => { setAskError(''); setAskQuestion(''); setAskAnswer(''); setLastAsk(''); setAskOpen(true); })}>
                  <MessageCircleQuestion size={15} className="opacity-70" /> Ask about music…
                </button>
                <div className={`border-t ${border} my-1`} />
                <button type="button" role="menuitem" tabIndex={-1} className={`${menuItem} ${mutedText}`}
                  onClick={() => runFromAiMenu(() => setAiSettingsOpen(true))}>
                  Set up AI…
                </button>
              </>) : (<>
                <div className={`px-3 pt-3 pb-2 text-xs ${mutedText}`}>Add your Anthropic API key to turn on AI.</div>
                <button type="button" role="menuitem" tabIndex={-1} className={menuItem}
                  onClick={() => runFromAiMenu(() => setAiSettingsOpen(true))}>
                  <Sparkles size={15} className="opacity-70" /> Set up AI…
                </button>
              </>)}
            </OverflowMenu>
        </span>
        {/* Shown in BOTH layouts: hiding this on compact chrome meant an AI
            failure on a phone reported nothing at all — the action just stopped.
            What is left here is errors and non-events ("Already tidy") — the
            "it worked, now Save" confirmations were removed, because the chart
            had visibly changed and Save had lit up, so they said nothing the
            screen wasn't already saying while crowding the buttons beside them.
            min-w-0 + truncate keeps this the item that gives way when the row is
            tight: measured, it shrinks to nothing before any control moves, so a
            long message crowds the row but never pushes a button off it. */}
        {(aiBusy === 'clean' || aiBusy === 'structure') && (
          <AiInlineProgress percent={aiPct} dark={dark}
            label={aiBusy === 'clean' ? 'Cleaning up' : 'Detecting structure'}
            onCancel={() => cancelAi(aiBusy)} />
        )}
        {aiMsg && <span className={`text-xs min-w-0 truncate ${mutedText}`} title={aiMsg}>{aiMsg}</span>}
        {aiRetry && !aiBusy && !compactChrome && (
          <AiRetryLink
            usedModel={aiRetryModel} onRetry={retrySmarter} dark={dark} variant="link"
            /* "Try again?" rather than "Try again — smarter": that it escalates
               is the only thing a retry could usefully do, so saying so spends
               toolbar width on something the button already implies. It still
               escalates — only the wording changed.
               atBestLabel={null} drops the "nothing smarter" line here. In a
               dialog that line is worth its space; in a row of buttons it is a
               sentence explaining an absence. */
            label="Try again?"
            atBestLabel={null}
            title={`Re-run that on the ${escalatedTierLabel()} model — slower, and costs more`}
          />
        )}

        {/* Slack, so everything above stays left-aligned and the overflow menu
            (compact layouts only) sits at the far end.

            The Preview On/Off and Chords On/Off pills used to live here. Both
            removed on request: neither was being used, and the width they took is
            width the editor wants. The preview pane still shows; the chord panel
            now simply follows Settings → Chord instrument, which is what it did
            anyway for anyone who never pressed the button. */}
        <div className="flex-1" />

        {/* Overflow menu — compact only, and only when it holds something:
            portrait keeps the format toggles here; the ink controls appear only
            with annotations. In landscape the formats move onto the row, so with
            no annotations there is nothing left and the trigger is omitted. */}
        {compactChrome && (!formatsInline || hasAnnotation) && (
          <span ref={menuAnchorRef} className="relative inline-flex shrink-0">
            <RoundButton
              size={32}
              label="More actions"
              title="More actions"
              fill={headerFill}
              active={menuOpen}
              ariaHasPopup="menu"
              ariaExpanded={menuOpen}
              onActivate={() => (menuOpen ? closeMenu() : setMenuOpen(true))}
            >
              <MoreHorizontal size={18} />
            </RoundButton>

            <OverflowMenu open={menuOpen} onClose={closeMenu} dark={dark}>
              {/* A Format item used to live here for portrait, back when
                  formatsInline meant landscape only. It has been unreachable ever
                  since formatsInline became compactChrome: this whole menu renders
                  under `compactChrome && …`, so `!formatsInline` inside it can
                  never be true. The phone's format control is the cycling button
                  on the toolbar row. */}


              {/* Swap the sheet on a pdf song — a rescan or a cleaner copy —
                  without deleting the song and re-importing it. */}
              {songType === 'pdf' && (
                <button type="button" role="menuitem" tabIndex={-1} className={menuItem}
                  onClick={() => runFromMenu(pickPdf)}>
                  <FileText size={14} className="opacity-60" /> Replace PDF
                </button>
              )}

              {hasAnnotation && (
                <button type="button" role="menuitem" tabIndex={-1} className={`${menuItem} ${dangerItem}`}
                  onClick={() => runFromMenu(() => setClearInkModal(true))}>
                  <X size={14} className="opacity-60" /> Clear ink
                </button>
              )}
            </OverflowMenu>
          </span>
        )}
      </div>


      {/* Main content */}
      <div ref={setPanesEl} className="flex-1 flex overflow-hidden min-h-0">

        {oneAtATime ? (
          /* ── One panel at a time (phones, either way up / narrow iPad) ── */
          <>
            {/* Text editor — always mounted (preserves cursor/scroll); hidden via CSS when inactive */}
            <div className={`flex-col min-w-0 min-h-0 flex-1 overflow-hidden ${narrowTab === 'editor' ? 'flex' : 'hidden'}`}>
              {!typing && (
                <div className={`px-3 py-1.5 border-b ${border} shrink-0 flex items-center gap-2`}>
                  <span className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}>Text</span>
                  {symbolBar}
                </div>
              )}
              {frBar}
              {!typing && <CharRuler textareaRef={textareaRef} text={shown} target={LYRIC_TARGET_CHARS} dark={dark} />}
              {textarea}
            </div>

            {narrowTab === 'preview' && (
              <div ref={previewRef} className={`flex-1 min-h-0 overflow-y-auto ${sideways ? 'p-2' : 'p-4'}`} style={floatingPill && !previewUnderPill ? { paddingBottom: PILL_CLEARANCE } : undefined}>
                {songType === 'pdf' ? pdfPreview : (
                <SongPreview
                  text={text}
                  metadata={metadata}
                  displayMode={previewFormat}
                  displayKey={effectiveDisplayKey}
                  /* No !compactChrome. Present draws diagrams on a phone, so a
                     preview that refuses to is showing you something Present will
                     not — which made Imbed look broken on an iPhone: the format
                     was set and saved, and nothing on screen changed. */
                  diagramMode={embed}
                  chordPrefs={chordPrefs}
                  condensed={condensed}
                  showMeta={false}
                  bottomInset={previewUnderPill ? PILL_CLEARANCE : undefined}
                  headerRight={previewStyleBar}
                  overlay={hasAnnotation && songId ? (
                    <AnnotationCanvas
                      key={`editor-annot-narrow-${songId}-${annotationStamp}`}
                      songId={songId}
                      annotating={false}
                      dark={dark}
                      readOnly
                      // Preview lyrics render at a fixed 15px; pass it as the render
                      // font so ink drawn in Present scales by the font ratio
                      // (renderFontPx/captureFontPx) and lines up here, as in Present.
                      fontPx={15}
                      onHasStrokes={has => setHasAnnotation(has)}
                    />
                  ) : null}
                />)}
              </div>
            )}

            {chordsAvailable && narrowTab === 'chords' && (
              <div className="flex-1 flex flex-col overflow-hidden">
                <div className={`px-3 py-1.5 border-b ${border} shrink-0`}>
                  <span className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}>Chords</span>
                </div>
                <div className="flex-1 overflow-hidden">
                  {chordPanel}
                </div>
              </div>
            )}
          </>
        ) : (
          /* ── Wide (desktop): resizable side-by-side panels ── */
          <>
            {/* Text editor */}
            <div className="flex flex-col min-w-0 min-h-0 flex-1 overflow-hidden">
              <div className={`px-3 py-1.5 border-b ${border} shrink-0 flex items-center gap-2`}>
                <span className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}>Text</span>
                {symbolBar}
              </div>
              {frBar}
              <CharRuler textareaRef={textareaRef} text={shown} target={LYRIC_TARGET_CHARS} dark={dark} />
              {textarea}
            </div>

            {/* Handle: editor / preview (or editor / chords when preview hidden) */}
            {showPreview
              ? <ResizeHandle handleProps={previewHandleProps} dark={dark} grip hitWidth={EDITOR_HANDLE_HIT} />
              : chordsOn
                ? <ResizeHandle handleProps={chordsHandleProps} dark={dark} grip hitWidth={EDITOR_HANDLE_HIT} />
                : null
            }

            {/* Preview panel */}
            {showPreview && (
              <div ref={previewRef} className="shrink-0 min-h-0 p-4 overflow-y-auto" style={{ width: previewWidth }}>
                {songType === 'pdf' ? pdfPreview : (
                <SongPreview
                  text={text}
                  metadata={metadata}
                  displayMode={previewFormat}
                  displayKey={effectiveDisplayKey}
                  /* No !compactChrome. Present draws diagrams on a phone, so a
                     preview that refuses to is showing you something Present will
                     not — which made Imbed look broken on an iPhone: the format
                     was set and saved, and nothing on screen changed. */
                  diagramMode={embed}
                  chordPrefs={chordPrefs}
                  condensed={condensed}
                  showMeta={false}
                  headerRight={previewStyleBar}
                  overlay={hasAnnotation && songId ? (
                    // Canvas is mounted inside SongPreview's scrollable content wrapper
                    // so its origin is below the "PREVIEW" header bar and it scrolls
                    // with the lyrics — much closer to PresentationView's coordinate origin.
                    // The stamp in its key brings it back with ink just drawn in
                    // Present, as for the PDF preview above.
                    <AnnotationCanvas
                      key={`editor-annot-${songId}-${annotationStamp}`}
                      songId={songId}
                      annotating={false}
                      dark={dark}
                      readOnly
                      // Preview lyrics render at a fixed 15px; pass it as the render
                      // font so ink drawn in Present scales by the font ratio
                      // (renderFontPx/captureFontPx) and lines up here, as in Present.
                      fontPx={15}
                      onHasStrokes={has => setHasAnnotation(has)}
                    />
                  ) : null}
                />)}
              </div>
            )}

            {/* Handle: preview / chords */}
            {showPreview && chordsOn && (
              <ResizeHandle handleProps={chordsHandleProps} dark={dark} grip hitWidth={EDITOR_HANDLE_HIT} />
            )}

            {/* Chord reference panel */}
            {chordsOn && (
              <div className={`shrink-0 flex flex-col overflow-hidden border-l ${border}`} style={{ width: chordsWidth }}>
                <div className={`px-3 py-1.5 border-b ${border} shrink-0`}>
                  <span className={`text-xs font-semibold uppercase tracking-wide ${mutedText}`}>Chords</span>
                </div>
                <div className="flex-1 overflow-hidden">
                  {chordPanel}
                </div>
              </div>
            )}
          </>
        )}

        {/* Unsaved changes confirmation — fixed overlay, visible in all layouts */}
        {backConfirm}
        {navConfirm}
        {revertConfirm}
        {findDialog}
        {fillAskDialog}
        {fillDialog}
        {adviceDialog}
        {askDialog}
        {chordDialog}
        {voicingDialog}
      </div>

      {clearInkModal && (
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" {...dismissOnOutside(() => setClearInkModal(false))}>
          <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
            <div className="flex flex-col gap-1">
              <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Clear ink?</h2>
              <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>This deletes all ink annotations for this song.</p>
            </div>
            <div className="flex flex-col gap-2">
              <button onClick={() => { setClearInkModal(false); handleClearAnnotations(); }} className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors">
                <Trash2 size={18} /> Clear ink
              </button>
              <button onClick={() => setClearInkModal(false)} className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {/* One panel at a time: the panel selector floats at the bottom, matching the
          Library / Sets / Setlist pill, sliding away on a scroll down included,
          rather than taking a row of its own below the toolbar.

          It RIDES ABOVE THE KEYBOARD rather than hiding under it. The old in-flow
          row sat near the top, so you could switch panes mid-type; a plain
          fixed-bottom pill would have taken that away, and a <textarea> gives you
          no button to dismiss the keyboard with. z-30 sits above the panes but
          below the dialog layer (z-50). */}
      {floatingPill && (
        <div
          className="fixed left-1/2 z-30 w-max [transition:bottom_160ms_ease,transform_220ms_ease,opacity_160ms_ease] motion-reduce:[transition:none]"
          style={{
            bottom: `calc(${PILL_BOTTOM + kbInset}px + env(safe-area-inset-bottom))`,
            transform: pillHidden ? 'translateX(-50%) translateY(calc(100% + 16px))' : 'translateX(-50%)',
            opacity: pillHidden ? 0 : 1,
            pointerEvents: pillHidden ? 'none' : undefined,
          }}
        >
          <SegmentedControl
            ariaLabel="Editor panel"
            options={panelOptions}
            value={narrowTab === 'editor' ? 'text' : narrowTab}
            onChange={setPanelFromOption}
            size="stack"
            fullWidth={false}
            translucent
            segmentPadX={phoneWide ? PILL_PAD.phone : PILL_PAD.wide}
          />
        </div>
      )}

      {/* A PDF that turned out to hold a chord chart. No dimmed backdrop: the
          question is about the song behind it, and neither answer destroys
          anything — nothing is written until Save either way. */}
      {pdfOffer && (() => {
        const lines = pdfOffer.text.split('\n').filter(l => l.trim());
        const preview = lines.slice(0, 6);
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" onClick={() => setPdfOffer(null)}>
            <div className={`w-[26rem] max-w-full max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
              <div className="flex flex-col gap-1">
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>There&rsquo;s a chord chart in this PDF</h2>
                <p className={`text-sm ${mutedText}`}>
                  Load it as text and it becomes a song you can transpose, restyle and capo, and ink lands on the words. Keep it as a page and you get the sheet exactly as it was drawn.
                </p>
              </div>

              {/* What was actually found, so the choice isn't blind. */}
              <div className={`rounded-xl border px-3 py-2 ${dark ? 'border-gray-700 bg-gray-950' : 'border-gray-200 bg-gray-50'}`}>
                <pre className={`text-[11px] leading-snug font-mono whitespace-pre-wrap break-words ${dark ? 'text-gray-300' : 'text-gray-700'}`}>{preview.join('\n')}</pre>
                <p className="text-[11px] text-gray-500 dark:text-gray-400 mt-1 tabular-nums">{lines.length} lines</p>
              </div>

              <div className="flex flex-col gap-2">
                <button onClick={() => unpackPdf(pdfOffer.text)} className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors">
                  Load as text
                </button>
                <button onClick={() => { const f = pdfOffer.file; setPdfOffer(null); attachPdf(f); }}
                  className={`w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full border transition-colors ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}>
                  Keep it as a page
                </button>
                <button onClick={() => setPdfOffer(null)} className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}>Cancel</button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* AI setup — the same Settings panel, opened in place from the AI menu so
          the key can be entered without leaving the editor. */}
      <SettingsPanel open={aiSettingsOpen} onClose={() => setAiSettingsOpen(false)} initialSection="ai" />
    </div>
  );
}
