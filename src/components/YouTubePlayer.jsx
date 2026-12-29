import { useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, ExternalLink, Maximize2, Minimize2, Pause, Play, Search, X } from 'lucide-react';
import { useYouTube } from '../context/YouTubeContext.jsx';
import { youtubeEmbedUrl } from '../utils/youtubeEmbed.js';
import { VIDEO_WORDS, isPlaylist, lookUpVideo, reasonFor } from '../utils/videoCheck.js';
import { usePrefs } from '../context/PrefsContext.jsx';
import { useIsNarrow } from '../hooks/useIsNarrow.js';

const SIZES    = { compact: { w: 320, h: 180 }, large: { w: 480, h: 270 } };
// A phone held upright: two thirds of the width, or all of it. Until 2026-12-29
// the video was pinned across the bottom there and could not be moved.
function boxOf(size, phone) {
  if (!phone) return SIZES[size];
  const full = window.innerWidth;
  const w = size === 'large' ? full : Math.min(full, Math.max(250, Math.round(full * 2 / 3)));
  return { w, h: Math.round(w * 9 / 16) };
}
// What two stacked buttons and their message need, on a phone's small window.
const PROBLEM_H = 176;
// iOS washes out the top of an installed app (see the scroll edge effect), so
// the title bar stays clear of it on a phone.
const phoneTop = (phone) => (phone ? 20 : 0);

const HEADER_H = 44;
// The Watch-on-YouTube strip under the video. Counted in every position clamp
// below, or the box hangs past the bottom of the screen by exactly this much —
// it is only shown while the video is (so it disappears with it when collapsed).
const FOOTER_H = 27;
const POS_KEY  = 'cue:yt_player_pos';
// Its own place upright: a spot chosen on a wide screen means nothing there.
const PHONE_POS_KEY = 'cue:yt_player_pos_phone';

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function loadPersisted(phone) {
  try { return JSON.parse(localStorage.getItem(phone ? PHONE_POS_KEY : POS_KEY)) ?? {}; } catch { return {}; }
}

function savePersisted(phone, size, x, y) {
  try { localStorage.setItem(phone ? PHONE_POS_KEY : POS_KEY, JSON.stringify({ size, x, y })); } catch { /* storage unavailable */ }
}

// Where the window was left, or its first place: the bottom right corner, and on
// a phone just above the editor's Text / Preview / Chords buttons.
function placeFor(phone) {
  const s = loadPersisted(phone);
  const size = SIZES[s.size] ? s.size : 'compact';
  if (typeof s.x === 'number' && typeof s.y === 'number') return { size, x: s.x, y: s.y };
  const { w, h } = boxOf(size, phone);
  const [side, under] = phone ? [8, 84] : [16, 16];
  return { size, x: window.innerWidth - w - side, y: window.innerHeight - h - HEADER_H - FOOTER_H - under };
}

export default function YouTubePlayer() {
  const { url, title, searchUrl, collapsed, closePlayer, collapsePlayer, expandPlayer } = useYouTube();
  const { theme } = usePrefs();
  const dark     = theme === 'dark';
  const isMobile = useIsNarrow(640);

  // The place the user chose. What is SHOWN is this kept on the screen (left/top
  // below), so growing the window and shrinking it again, or turning the screen
  // and back, returns it to where it was put.
  const [place, setPlace] = useState(() => placeFor(isMobile));
  const [placeIsPhone, setPlaceIsPhone] = useState(isMobile);
  if (placeIsPhone !== isMobile) { setPlaceIsPhone(isMobile); setPlace(placeFor(isMobile)); }
  const { size } = place;
  const [, redraw] = useState(0);

  const [playing, setPlaying] = useState(true);
  // Why the video won't play (a VIDEO_WORDS key), or null. Reported by the player
  // itself; see the listener below.
  const [problem, setProblem] = useState(null);
  const iframeRef    = useRef(null);
  const containerRef = useRef(null);
  const dragRef      = useRef(null);

  const embedUrl = youtubeEmbedUrl(url);

  // Reset local playing state whenever a new video URL is loaded (autoplay starts)
  useEffect(() => { if (url) setPlaying(true); setProblem(null); }, [url]);

  // WHY THIS EXISTS: plenty of videos simply will not play in an iframe, and
  // official music videos — exactly what Fill in song details looks up — are the
  // worst offenders, because labels monetise on youtube.com and switch off
  // playback elsewhere. Until now Cue showed YouTube's own error inside the frame
  // and left it at that, with no way out but closing the overlay.
  //
  // The embed already speaks this protocol — sendCmd below uses it to post
  // play/pause — but only ever talked. Asking to LISTEN as well gets errors back,
  // but the error alone doesn't say why: 150 means "the owner disallows embedding"
  // AND "there is no such video". So Cue asks YouTube which it is (videoCheck.js)
  // and says so over the frame, in place of YouTube's own black error.
  //
  // Belt and braces: the Watch on YouTube link below is shown ALWAYS, not only
  // when this fires. The handshake is an undocumented corner of the player API,
  // and a link that is always there cannot be broken by it changing.
  useEffect(() => {
    let live = true;
    function onMessage(e) {
      if (e.origin !== 'https://www.youtube.com') return;
      if (e.source !== iframeRef.current?.contentWindow) return;
      let data;
      try { data = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      // Playing after all: a list moves on past a bad video by itself.
      if (data?.info?.playerState === 1) setProblem(null);
      if (data?.event === 'onError' && !isPlaylist(url)) {
        const code = data.info;
        lookUpVideo(url).then(({ state }) => { if (live) { setProblem(reasonFor(code, state)); setPlaying(false); } });
      }
    }
    window.addEventListener('message', onMessage);
    return () => { live = false; window.removeEventListener('message', onMessage); };
  }, [url]);

  // Start the event stream. Until this is posted the player only receives.
  function startListening() {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }),
      'https://www.youtube.com',
    );
  }

  // The screen changed size: draw again, which puts the window back on it.
  useEffect(() => {
    const onResize = () => redraw(n => n + 1);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  const box    = boxOf(size, isMobile);
  const videoW = box.w;
  const videoH = problem && isMobile ? Math.max(box.h, PROBLEM_H) : box.h;
  const totalH = HEADER_H + (collapsed ? 0 : videoH + FOOTER_H);
  const minTop = phoneTop(isMobile);
  const keepX  = (x) => clamp(x, 0, Math.max(0, window.innerWidth - videoW));
  const keepY  = (y) => clamp(y, minTop, Math.max(minTop, window.innerHeight - totalH));
  const left   = keepX(place.x);
  const top    = keepY(place.y);

  function sendCmd(func) {
    iframeRef.current?.contentWindow?.postMessage(
      JSON.stringify({ event: 'command', func, args: [] }),
      'https://www.youtube.com',
    );
  }

  function togglePlayPause() {
    sendCmd(playing ? 'pauseVideo' : 'playVideo');
    setPlaying(p => !p);
  }

  // Leaving for YouTube: stop this copy, or both play at once.
  function pauseHere() {
    sendCmd('pauseVideo');
    setPlaying(false);
  }

  function toggleSize() {
    const next = { ...place, size: size === 'compact' ? 'large' : 'compact' };
    setPlace(next);
    savePersisted(isMobile, next.size, next.x, next.y);
  }

  function onPointerDown(e) {
    // Links as well as buttons: capturing the pointer sends the click that
    // follows to this box instead, so Watch on YouTube did nothing at all.
    if (e.target.closest('button, a') || e.target.tagName === 'IFRAME') return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { sx: e.clientX, sy: e.clientY, ox: left, oy: top };
  }

  function onPointerMove(e) {
    const d = dragRef.current;
    if (!d) return;
    const x = keepX(d.ox + e.clientX - d.sx);
    // At full width there is no sideways to move, so the small window's own
    // place across the screen is kept for when it comes back.
    d.last = { size, x: videoW >= window.innerWidth ? place.x : x, y: keepY(d.oy + e.clientY - d.sy) };
    setPlace(d.last);
  }

  function onPointerUp() {
    const last = dragRef.current?.last;
    dragRef.current = null;
    if (last) savePersisted(isMobile, last.size, last.x, last.y);
  }

  if (!url || !embedUrl) return null;

  // touchAction: a finger on the title bar moves the window, never the page.
  const containerStyle = { position: 'fixed', left, top, width: videoW, zIndex: 9980, touchAction: 'none' };

  const bg     = dark ? 'bg-gray-900'     : 'bg-white';
  const border = dark ? 'border-gray-700' : 'border-gray-200';
  const text   = dark ? 'text-gray-100'   : 'text-gray-800';
  const hover  = dark ? 'hover:bg-white/10' : 'hover:bg-black/10';
  const pill    = 'inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-sm font-medium transition-colors';
  const iconBtn = `flex items-center justify-center w-11 h-11 rounded-lg transition-colors shrink-0 ${text} ${hover}`;

  return (
    <div
      ref={containerRef}
      style={containerStyle}
      className={`${bg} border ${border} rounded-xl shadow-2xl overflow-hidden flex flex-col select-none`}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      {/* Toolbar — always visible; content varies by state */}
      <div
        className={`flex items-center gap-1 px-2 flex-shrink-0 cursor-move`}
        style={{ height: HEADER_H }}
      >
        <span className={`flex-1 truncate text-xs font-medium ${text} min-w-0 pr-1`} title={title || undefined}>
          {title || 'YouTube'}
        </span>

        {/* Play/Pause — collapsed only */}
        {collapsed && (
          <button onClick={togglePlayPause} className={iconBtn} title={playing ? 'Pause' : 'Play'}>
            {playing ? <Pause size={12} strokeWidth={2.5} /> : <Play size={12} strokeWidth={2.5} />}
          </button>
        )}

        {/* Size toggle — expanded only */}
        {!collapsed && (
          <button onClick={toggleSize} className={iconBtn} title={size === 'compact' ? (isMobile ? 'Full width' : 'Larger video') : 'Smaller video'}>
            {size === 'compact' ? <Maximize2 size={12} strokeWidth={2.5} /> : <Minimize2 size={12} strokeWidth={2.5} />}
          </button>
        )}

        {/* Expand / Collapse */}
        <button
          onClick={collapsed ? expandPlayer : collapsePlayer}
          className={iconBtn}
          title={collapsed ? 'Expand video' : 'Collapse to audio'}
        >
          {collapsed
            ? <ChevronUp   size={14} strokeWidth={2.5} />
            : <ChevronDown size={14} strokeWidth={2.5} />
          }
        </button>

        {/* Close */}
        <button onClick={closePlayer} className={iconBtn} title="Close">
          <X size={14} strokeWidth={2.5} />
        </button>
      </div>

      {/* iframe wrapper — always mounted; height:0 clips video while audio continues */}
      <div
        style={{
          position: 'relative',
          width: videoW,
          height: collapsed ? 0 : videoH,
          overflow: 'hidden',
          flexShrink: 0,
          pointerEvents: collapsed ? 'none' : 'auto',
          transition: 'height 0.15s ease',
        }}
      >
        <iframe
          ref={iframeRef}
          src={embedUrl}
          onLoad={startListening}
          style={{ width: videoW, height: videoH, display: 'block' }}
          allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
          allowFullScreen
          title="YouTube player"
        />
        {problem && (
          <div role="alert" className={`absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center ${bg}`}>
            <p className={`text-sm ${text}`}>{VIDEO_WORDS[problem].long}</p>
            <div className="flex flex-wrap justify-center gap-2">
              {/* Opening the video helps only when there is one to see there. */}
              {(problem === 'blocked' || problem === 'failed') && (
                <a href={url} target="_blank" rel="noopener noreferrer" className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white`}>
                  <ExternalLink size={16} /> Open in YouTube
                </a>
              )}
              <a
                href={searchUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Look for another video of this song on YouTube"
                className={`${pill} ${problem === 'blocked' || problem === 'failed'
                  ? `border ${border} ${text} ${hover}`
                  : 'bg-indigo-600 hover:bg-indigo-500 text-white'}`}
              >
                <Search size={16} /> Find another
              </a>
            </div>
          </div>
        )}
      </div>

      {/* The way out. Always present while the video is showing: a blocked video
          is otherwise a dead end, and nothing can tell in advance which videos
          those are — whether a video may be embedded is not in search results,
          so even a perfect link the AI finds may be unplayable here. */}
      {!collapsed && (
        <div
          className={`flex items-center gap-2 px-2.5 py-1.5 text-[0.6875rem] border-t ${
            dark ? 'border-gray-700 text-gray-400' : 'border-gray-200 text-gray-500'
          }`}
          style={{ width: videoW }}
        >
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            onClick={pauseHere}
            className={`ml-auto shrink-0 inline-flex items-center gap-1 font-medium ${
              dark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-500'
            }`}
          >
            <ExternalLink size={11} /> Watch on YouTube
          </a>
        </div>
      )}
    </div>
  );
}
