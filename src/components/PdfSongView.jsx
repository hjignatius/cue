import { useEffect, useRef, useState } from 'react';
import { FileWarning } from 'lucide-react';
import { pageRotation } from '../utils/pdfjs.js';
import { pageLinks } from '../utils/pdfLinks.js';
import PdfLinkLayer from './PdfLinkLayer.jsx';
import { pageTurn } from '../utils/pageTurns.js';
import { loadPdfBlob } from '../utils/storage.js';
import { downloadPdfBlob } from '../lib/pdfSync.js';
import { useAuth } from '../context/AuthContext.jsx';
import { paintTransposed, printedChords, openSongPdf } from '../utils/pdfChordPaint.js';
import { readBands, forgetBands, pageStart, clearRoom } from '../utils/pdfStops.js';

// A page at least this near to filling the width when shown whole is shown whole:
// an upright tablet, or a page printed sideways. Any smaller and it fills the
// width instead, and is moved down a screen at a time.
const WHOLE_IS_FINE = 0.8;

// Renders ONE PDF page at scale × devicePixelRatio for retina crispness: whole
// when that is big enough to read, else as wide as the screen, in a scroller the
// parent moves (`scrollRef`, a screenful at a time; pdfScreen in
// PresentationView). `whole` keeps it whole whatever its size: a follower's
// screen then always has the leader's place on it. CONTROLLED: the parent owns
// the current `page` (1-based) and learns the page count via onReady(numPages),
// and that a page is on screen, at its size, via onDrawn(page), 0 for a song
// that can't open. `children` lie over the page and move with it (the ink).
//
// FAIL SOFT: a missing blob or a load/render error shows a clear placeholder and
// never throws into Present mode. Tap zones (left = previous, right = next) call
// the parent so page-turn stays unified with the pedal/keyboard handler. A song
// that can't open counts as one page, so the parent isn't left waiting on it.
// `semitones`, `useFlats`, `chordShapes` and `onChords` as for PdfPageStack.
export default function PdfSongView({ songId, page, turn = 0, pageTurns, onReady, onTapPrev, onTapNext, onGoPage, semitones = 0, useFlats = false, onChords, chordShapes, dark, whole = false, scrollRef, onDrawn, sheetHandlers, annotating = false, children }) {
  const { user } = useAuth();
  const wrapRef   = useRef(null);
  const canvasRef = useRef(null);
  const boxRef    = useRef(null);                   // what scrolls: given room below (makeRoom)
  const docRef    = useRef(null);
  const taskRef   = useRef(null);
  const shownRef  = useRef(null);                   // which page the canvas was last sized for
  const [status, setStatus] = useState('loading'); // loading | ready | missing | error
  const [renderTick, setRenderTick] = useState(0);  // bump to re-render on resize
  const [reloadKey, setReloadKey] = useState(0);    // bump to re-run the load
  const [retrying, setRetrying]   = useState(false);
  const [links, setLinks]         = useState([]);   // the page's links (pdfLinks.js)

  // Retry a missing download: pull the bytes from cloud (owner-only), then reload.
  // A musician who pulled a set before losing wifi can recover it here rather than
  // being stuck on the placeholder. No-op if not signed in (no owner to fetch as).
  async function retryDownload() {
    if (!user?.id || retrying) return;
    setRetrying(true);
    try {
      await downloadPdfBlob(songId, user.id);
      setReloadKey(k => k + 1);
    } catch (err) {
      console.error('[PdfSongView] retry download failed', err);
    } finally {
      setRetrying(false);
    }
  }

  // Load the document for this song.
  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    docRef.current = null;
    (async () => {
      try {
        const blob = await loadPdfBlob(songId);
        if (cancelled) return;
        if (!blob) { setStatus('missing'); onReady?.(1); onDrawn?.(0); return; }
        const data = new Uint8Array(await blob.arrayBuffer());
        if (cancelled) return;
        const doc = await openSongPdf(data);
        if (cancelled) { try { doc.destroy(); } catch { /* ignore */ } return; }
        docRef.current = doc;
        onReady?.(doc.numPages);
        setStatus('ready');
        if (onChords) printedChords(doc).then(names => { if (!cancelled) onChords(names); }).catch(() => {});
      } catch (err) {
        console.error('[PdfSongView] failed to load PDF', err);
        if (!cancelled) { setStatus('error'); onReady?.(1); onDrawn?.(0); }
      }
    })();
    return () => {
      cancelled = true;
      try { taskRef.current?.cancel(); } catch { /* ignore */ }
      try { docRef.current?.destroy(); } catch { /* ignore */ }
    };
  }, [songId, reloadKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-render on container resize (rotation / window resize).
  useEffect(() => {
    const el = wrapRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => setRenderTick(t => t + 1));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Render the current page.
  useEffect(() => {
    if (status !== 'ready') return;
    const doc = docRef.current;
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!doc || !canvas || !wrap) return;
    let cancelled = false;
    forgetBands(canvas);
    (async () => {
      try {
        const pageNum = Math.max(1, Math.min(doc.numPages, page || 1));
        const pdfPage = await doc.getPage(pageNum);
        if (cancelled) return;
        const dpr = window.devicePixelRatio || 1;
        const cssWidth  = wrap.clientWidth;
        const cssHeight = wrap.clientHeight;
        const rotation = pageRotation(pdfPage, turn + pageTurn(pageTurns, pageNum));
        const base = pdfPage.getViewport({ scale: 1, rotation });
        const wide = cssWidth / base.width;
        const all  = Math.min(wide, cssHeight / base.height);
        const fit  = whole || all >= wide * WHOLE_IS_FINE ? all : wide;
        const viewport = pdfPage.getViewport({ scale: fit * dpr, rotation });
        // A new page starts at its top, then at what is printed on it. The same one at a new size (the tablet
        // turned) keeps its place.
        const scroller = scrollRef?.current;
        const shown = `${songId}|${pageNum}`;
        const share = scroller && shownRef.current === shown ? scroller.scrollTop / Math.max(1, canvas.offsetHeight) : 0;
        shownRef.current = shown;
        clearRoom(boxRef.current);
        canvas.width  = Math.floor(viewport.width);
        canvas.height = Math.floor(viewport.height);
        canvas.style.width  = Math.floor(viewport.width / dpr) + 'px';
        canvas.style.height = Math.floor(viewport.height / dpr) + 'px';
        if (scroller) scroller.scrollTop = share * canvas.offsetHeight;
        try { taskRef.current?.cancel(); } catch { /* ignore */ }
        setLinks([]);
        const ctx = canvas.getContext('2d');
        const task = pdfPage.render({ canvasContext: ctx, viewport });
        taskRef.current = task;
        await task.promise;
        if (cancelled) return;
        await paintTransposed(pdfPage, ctx, viewport, semitones, useFlats, chordShapes);
        if (cancelled) return;
        readBands(canvas);     // where a press may stop
        if (scroller && !share && scroller.scrollTop < 1) scroller.scrollTop = pageStart(scroller);
        onDrawn?.(pageNum);
        const found = await pageLinks(doc, pdfPage, viewport);
        if (!cancelled) setLinks(found);
      } catch (err) {
        // The song changed mid-render, so its document has already been closed.
        if (err?.name !== 'RenderingCancelledException' && docRef.current === doc) {
          console.error('[PdfSongView] render failed', err);
          if (!cancelled) onDrawn?.(0);
        }
      }
    })();
    return () => { cancelled = true; try { taskRef.current?.cancel(); } catch { /* ignore */ } };
  }, [status, page, renderTick, turn, pageTurns, semitones, useFlats, chordShapes, whole]); // eslint-disable-line react-hooks/exhaustive-deps

  const muted = dark ? 'text-gray-400' : 'text-gray-500';

  if (status === 'missing' || status === 'error') {
    return (
      <div ref={wrapRef} className="absolute inset-0 flex items-center justify-center p-8">
        <div className={`text-center max-w-sm ${muted}`}>
          <FileWarning size={40} className="mx-auto mb-3 opacity-60" />
          <p className="text-base font-medium">
            {status === 'missing' ? 'PDF not available on this device' : "Couldn't open this PDF"}
          </p>
          <p className="text-sm mt-1">
            {status === 'missing'
              ? 'The lead sheet is stored in the cloud and has not downloaded to this device yet.'
              : 'The file may be damaged. Try re-importing it in the editor.'}
          </p>
          {status === 'missing' && user?.id && (
            <button
              type="button"
              onClick={retryDownload}
              disabled={retrying}
              className={`mt-4 px-4 py-2 rounded-lg text-sm font-medium transition-colors ${dark ? 'bg-gray-700 text-white hover:bg-gray-600' : 'bg-gray-200 text-gray-900 hover:bg-gray-300'} disabled:opacity-50`}
            >
              {retrying ? 'Downloading…' : 'Retry download'}
            </button>
          )}
        </div>
      </div>
    );
  }

  // Tap zones: left third back, right two-thirds on. They call the parent, so a
  // tap is unified with the pedal, and they're as long as the page, so a finger
  // drag on one scrolls. Off while drawing, when a touch beside the page is a
  // miss, not a page turn.
  const zone = (label, onTap, place) => (
    <button
      type="button" aria-label={label} tabIndex={-1} onClick={onTap}
      className={`absolute inset-y-0 ${place}`}
      style={{ background: 'transparent', pointerEvents: annotating ? 'none' : 'auto' }}
    />
  );

  return (
    <div ref={wrapRef} className="absolute inset-0 overflow-hidden">
      <div ref={scrollRef} {...sheetHandlers} className="absolute inset-0 overflow-x-hidden overflow-y-auto">
        <div ref={boxRef} className="relative min-h-full flex items-start justify-center">
          {/* data-page lets the page-anchored ink find the page and map strokes
              to it. */}
          <div className="relative shrink-0">
            <canvas ref={canvasRef} data-page={Math.max(1, Math.min(page || 1, 9999))} className="block" />
            <PdfLinkLayer links={links} onGoPage={onGoPage} />
            {children}
          </div>
          {zone('Previous page', onTapPrev, 'left-0 w-1/3')}
          {zone('Next page', onTapNext, 'right-0 w-2/3')}
        </div>
      </div>
      {status === 'loading' && (
        <div className={`absolute inset-0 flex items-center justify-center text-sm pointer-events-none ${muted}`}>Loading…</div>
      )}
    </div>
  );
}
