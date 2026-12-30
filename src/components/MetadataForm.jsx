import { useEffect, useRef, useState } from 'react';
import { KEY_NAMES, MAX_CAPO, capoFrets } from '../utils/transpose.js';
import { TIME_SIGNATURES } from '../utils/timeSig.js';
import { playMetronome } from '../utils/metronome.js';
import { useCompactChrome, usePhoneLandscape } from '../hooks/useCompactChrome.js';
import SegmentedControl from './SegmentedControl.jsx';
import { mmss } from '../utils/duration.js';
import { VIDEO_WORDS, canSearch, checkVideo, youtubeSearch } from '../utils/videoCheck.js';

const RESET_AFTER_MS = 3000;
const MIN_TAPS = 2;

// Shared height reference: matches DurationStepper -/+ buttons (py-1.5 text-sm border)
const fieldCls = 'border border-gray-300 dark:border-gray-700 rounded outline-none transition-colors';
const fieldFocus = 'focus:border-indigo-500';
const fieldHover = 'hover:border-indigo-400 dark:hover:border-indigo-500';
const fieldText  = 'text-sm text-gray-900 dark:text-white';
const fieldMuted = 'placeholder-gray-400 dark:placeholder-gray-600';
// The height a `py-1.5 text-sm` input comes out at, written so it SCALES:
//   line-height(text-sm) 1.25rem + py-1.5 twice 0.75rem + 1px border twice
//   = 2rem + 2px, which is 34px at the default 16px root.
//
// It has to be a formula and not a frozen 34px. The app's text size (Settings ->
// Appearance) works by moving the ROOT FONT SIZE, and Tailwind's rem padding
// moves with it — so the inputs grow while a pinned pixel height does not. At
// 150% the inputs came to 50px beside selects stuck at 34, which is a good part
// of what made the large sizes look broken rather than merely big.
//
// Native selects (and the phone's SC / PG button, which has no padding of its own)
// need it stated explicitly: a select renders ~1px shorter than an input at the
// same padding, which is why matching by padding alone was never enough.
const fieldHeight = 'h-[calc(2rem_+_2px)]';

// YouTube's search for this song, in the browser.
function SearchLink({ metadata, title, children }) {
  return (
    // The padding is a bigger target for a finger; the margin takes it back.
    <a
      href={youtubeSearch(metadata)}
      target="_blank"
      rel="noopener noreferrer"
      title={title}
      className="shrink-0 -my-2 -mx-1 px-1 py-2 text-xs font-medium text-indigo-600 dark:text-indigo-400 hover:underline"
    >
      {children}
    </a>
  );
}

// Beside the YouTube URL label: the video's own title when the link is good, the
// reason in red when it isn't, nothing while Cue doesn't know. With no link at
// all it says so, once there is a title and an artist to search for; in grey,
// since a song without a video isn't a fault. In the label's
// row, not under the box, so the form never changes height as answers arrive.
function VideoNote({ metadata }) {
  const link = (metadata.youtubeUrl || '').trim();
  const [found, setFound] = useState(null); // { link, state, title }
  useEffect(() => {
    if (!link) return;
    const stop = new AbortController();
    // Long enough that a link being typed is asked about once, at the end.
    const timer = setTimeout(async () => {
      const answer = await checkVideo(link, stop.signal);
      if (!stop.signal.aborted) setFound({ link, ...answer });
    }, 700);
    return () => { clearTimeout(timer); stop.abort(); };
  }, [link]);

  if (!link) {
    if (!canSearch(metadata)) return null;
    return (
      <>
        <span className="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">No link yet</span>
        <SearchLink metadata={metadata} title="Look for this song on YouTube, then paste the link here">Find one</SearchLink>
      </>
    );
  }
  if (!found || found.link !== link || found.state === 'unknown') return null;
  if (found.state === 'ok') {
    return found.title
      ? <span className="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400" title={found.title}>{found.title}</span>
      : null;
  }
  const words = VIDEO_WORDS[found.state];
  return (
    <>
      <span role="status" className="min-w-0 truncate text-xs font-medium text-red-600 dark:text-red-400" title={words.long}>{words.short}</span>
      <SearchLink metadata={metadata} title="Look for another video on YouTube, then paste its link here">Find another</SearchLink>
    </>
  );
}

function TapTempo({ bpm, onBpm, timeSig, onTimeSig }) {
  const tapsRef = useRef([]);
  const timerRef = useRef(null);
  const [display, setDisplay] = useState(null);

  function handleTap() {
    const now = Date.now();
    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => { tapsRef.current = []; setDisplay(null); }, RESET_AFTER_MS);
    tapsRef.current.push(now);
    if (tapsRef.current.length < MIN_TAPS) { setDisplay('...'); return; }
    let total = 0;
    for (let i = 1; i < tapsRef.current.length; i++) total += tapsRef.current[i] - tapsRef.current[i - 1];
    const val = Math.round(60000 / (total / (tapsRef.current.length - 1)));
    setDisplay(val);
    onBpm(String(val));
  }

  const previewBpm = Number(display || bpm || 120);
  const tapBtnCls = `px-2 py-1.5 font-medium ${fieldCls} ${fieldHover} text-gray-600 dark:text-gray-300 hover:text-indigo-400 select-none touch-none text-sm`;

  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onPointerDown={handleTap}
        // Wide enough for three digits whatever it says, so ▶ beside it stays
        // put while the tempo crosses 100 mid-tapping. In rem, to grow with the
        // app's text size.
        className={`${tapBtnCls} w-[3.25rem] shrink-0 text-center tabular-nums`}
        title="Tap in rhythm to set BPM"
      >
        {display === null ? 'Tap' : display === '...' ? '...' : `${display}`}
      </button>
      <button
        type="button"
        onClick={() => playMetronome(previewBpm, timeSig)}
        className={tapBtnCls}
        title={`Preview tempo (${timeSig})`}
      >
        ▶
      </button>
      {/* Was a 4/4 ↔ 3/4 toggle. A signature that came in from an import but
          isn't on the list is prepended, so opening this form can never quietly
          rewrite someone's 7/4 into 4/4. */}
      <select
        value={timeSig}
        onChange={e => onTimeSig(e.target.value)}
        // Explicit height for the same reason as Key and Capo — see fieldHeight.
        className={`px-2 ${fieldHeight} font-mono font-bold ${fieldCls} ${fieldHover} ${fieldFocus} text-gray-500 dark:text-gray-400 hover:text-indigo-400 text-sm bg-white dark:bg-gray-900 cursor-pointer`}
        title="Time signature"
        aria-label="Time signature"
      >
        {(TIME_SIGNATURES.includes(timeSig) ? TIME_SIGNATURES : [timeSig, ...TIME_SIGNATURES]).map(t => (
          <option key={t} value={t}>{t}</option>
        ))}
      </select>
    </div>
  );
}

function DurationStepper({ value, onChange }) {
  const intervalRef  = useRef(null);
  const timeoutRef   = useRef(null);
  const startTimeRef = useRef(0);
  const valueRef     = useRef(value);
  valueRef.current   = value;

  function parseDuration(str) {
    if (!str?.trim()) return 0;
    const parts = String(str).split(':');
    if (parts.length === 2) return (parseInt(parts[0], 10) || 0) * 60 + (parseInt(parts[1], 10) || 0);
    return parseInt(str, 10) || 0;
  }

  function doStep(dir) {
    const held = Date.now() - startTimeRef.current;
    const inc  = held > 4000 ? 10 : held > 2000 ? 5 : 1;
    onChange(mmss(parseDuration(valueRef.current) + dir * inc));
  }

  function startHold(e, dir) {
    e.currentTarget.setPointerCapture(e.pointerId);
    startTimeRef.current = Date.now();
    doStep(dir);
    timeoutRef.current = setTimeout(() => {
      intervalRef.current = setInterval(() => doStep(dir), 150);
    }, 400);
  }

  function stopHold() {
    clearTimeout(timeoutRef.current);
    clearInterval(intervalRef.current);
  }

  const btnCls = `px-3 py-1.5 text-sm font-bold ${fieldCls} ${fieldHover} text-gray-600 dark:text-gray-300 hover:text-indigo-400 select-none touch-none`;

  return (
    <div className="flex items-center gap-1">
      <button type="button" onPointerDown={e => startHold(e, -1)} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} className={btnCls} title="Decrease duration">−</button>
      <input
        value={value || ''}
        onChange={e => onChange(e.target.value)}
        placeholder="3:30"
        size={5}
        autoComplete="off" data-1p-ignore data-lpignore="true"
        className={`bg-transparent ${fieldCls} ${fieldFocus} px-1 py-1.5 text-sm ${fieldText} ${fieldMuted} text-center`}
      />
      <button type="button" onPointerDown={e => startHold(e, 1)} onPointerUp={stopHold} onPointerLeave={stopHold} onPointerCancel={stopHold} className={btnCls} title="Increase duration">+</button>
    </div>
  );
}

export default function MetadataForm({ metadata, onChange, fullPage = false, onFullPageChange }) {
  function set(key, val) { onChange(prev => ({ ...prev, [key]: val })); }

  // One button on an upright phone; sideways there is the width for both words.
  const compact = useCompactChrome();
  const oneButton = !usePhoneLandscape() && compact;
  const inputCls = `bg-transparent ${fieldCls} ${fieldFocus} px-2 py-1.5 ${fieldText} ${fieldMuted} w-full`;

  return (
    <div className="flex flex-wrap items-end gap-3 px-4 py-2 border-b border-gray-200 dark:border-gray-800 bg-gray-50 dark:bg-gray-900">
      {/* Artist */}
      <div className="flex flex-col gap-0.5 min-w-32">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Artist</label>
        <input
          value={metadata.artist || ''}
          onChange={e => set('artist', e.target.value)}
          placeholder="Artist name"
          autoComplete="off" data-1p-ignore data-lpignore="true"
          className={inputCls}
        />
      </div>

      {/* Source key */}
      <div className="flex flex-col gap-0.5">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Key</label>
        <select
          value={metadata.key || ''}
          onChange={e => set('key', e.target.value)}
          className={`bg-gray-50 dark:bg-gray-800 ${fieldCls} ${fieldFocus} px-2 ${fieldHeight} text-sm text-gray-900 dark:text-white pr-6 cursor-pointer`}
        >
          <option value="">—</option>
          {KEY_NAMES.map(n => <option key={n} value={n}>{n}</option>)}
        </select>
      </div>

      {/* Capo — beside Key on purpose: the two are read together ("D, capo 2"),
          and a fret number next to a key explains itself in a way it would not
          next to a video link.

          IT DOES NOT CHANGE THE KEY. A song in D with a capo on 2 is fingered in
          C and still sounds in D, so Key stays D and only the chords DRAWN come
          down — one semitone per fret, everywhere they are drawn. That is the
          whole difference from Transpose, which changes what you sound. */}
      <div className="flex flex-col gap-0.5">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Capo</label>
        <select
          value={String(capoFrets(metadata) || '')}
          onChange={e => set('capo', e.target.value)}
          title="Chords are drawn as the shapes you finger with the capo on. The song's key, and what it sounds like, do not change."
          aria-label="Capo fret"
          className={`bg-gray-50 dark:bg-gray-800 ${fieldCls} ${fieldFocus} px-2 ${fieldHeight} text-sm text-gray-900 dark:text-white pr-6 cursor-pointer`}
        >
          <option value="">—</option>
          {Array.from({ length: MAX_CAPO }, (_, i) => i + 1).map(n => (
            <option key={n} value={n}>{n}</option>
          ))}
        </select>
      </div>

      {/* Tempo */}
      <div className="flex flex-col gap-0.5">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Tempo (BPM)</label>
        <div className="flex items-center gap-1.5">
          <input
            value={metadata.tempo || ''}
            onChange={e => set('tempo', e.target.value)}
            placeholder="120"
            size={4}
            autoComplete="off" data-1p-ignore data-lpignore="true"
            className={`bg-transparent ${fieldCls} ${fieldFocus} px-2 py-1.5 text-sm ${fieldText} ${fieldMuted}`}
          />
          <TapTempo
            bpm={metadata.tempo}
            onBpm={v => set('tempo', v)}
            timeSig={metadata.timeSig || '4/4'}
            onTimeSig={v => set('timeSig', v)}
          />
        </div>
      </div>

      {/* Duration */}
      <div className="flex flex-col gap-0.5">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Duration (M:SS)</label>
        <DurationStepper value={metadata.duration || ''} onChange={v => set('duration', v)} />
      </div>

      {/* How the song moves in Present (per song). Scroll is the default. Page =
          discrete pages that fit the screen, turned one at a time. Text and PDF
          songs alike. The Screen-vs-Songs pedal choice is a global setting
          (Settings), not per song. The song's field is still `fullPage`.

          Both words show wherever there is room. An upright phone gets one button that
          says what the song does now and changes it on a tap: the same rule as
          its chord format, and the same letters as Present's own button. */}
      <div className="flex flex-col gap-0.5">
        <label className="text-xs text-gray-500 uppercase tracking-wide">Display</label>
        {oneButton ? (
          <button
            type="button"
            aria-label={fullPage ? 'Display: Page. Tap for Scroll' : 'Display: Scroll. Tap for Page'}
            title={fullPage ? 'Page: moves a page or a screen at a time in Present. Tap for Scroll.' : 'Scroll: scrolls in Present. Tap for Page.'}
            onClick={() => onFullPageChange?.(!fullPage)}
            className={`${fieldHeight} w-12 text-sm font-medium text-center rounded-md border transition-colors ${fullPage
              ? 'bg-indigo-600 border-indigo-600 text-white'
              : 'border-gray-300 dark:border-gray-700 text-gray-600 dark:text-gray-300'}`}
          >
            {fullPage ? 'PG' : 'SC'}
          </button>
        ) : (
          <div className={`${fieldHeight} flex items-center`} title="How the song moves in Present: Scroll, or a page (or a screen) at a time. Applies to text and PDF songs.">
            <SegmentedControl
              options={[{ id: 'scroll', label: 'Scroll' }, { id: 'page', label: 'Page' }]}
              value={fullPage ? 'page' : 'scroll'}
              onChange={id => { if ((id === 'page') !== fullPage) onFullPageChange?.(id === 'page'); }}
              segmentPadX={10}
              ariaLabel="Display in Present"
            />
          </div>
        )}
      </div>

      {/* YouTube URL */}
      <div className="flex flex-col gap-0.5 min-w-48 flex-1">
        {/* w-0 min-w-full: a long title is cut to the box, never widens it. */}
        <div className="flex items-baseline gap-2 w-0 min-w-full">
          <label className="shrink-0 text-xs text-gray-500 uppercase tracking-wide">YouTube URL</label>
          <VideoNote metadata={metadata} />
        </div>
        <input
          value={metadata.youtubeUrl || ''}
          onChange={e => set('youtubeUrl', e.target.value)}
          placeholder="https://youtube.com/watch?v=…"
          autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false} data-1p-ignore data-lpignore="true"
          className={inputCls}
        />
      </div>
    </div>
  );
}
