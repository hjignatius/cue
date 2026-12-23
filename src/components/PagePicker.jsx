import { Fragment, memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeftRight, Ban, CheckCheck, ChevronLeft, ChevronRight, Link2, Maximize2, Music, Plus, SkipForward, Sparkles, Trash2, Undo2, X } from 'lucide-react';
import { loadPdfjs } from '../utils/pdfjs.js';
import { chartSongs, onlyThese, setMark, songsFound, songsFromMarks, songsToKeep, stepWords, switchChart, tapMark } from '../utils/bookReport.js';
import { pagesLike } from '../utils/songbook.js';
import BookChoice, { startBook, startOne, bookChoice } from './BookChoice.jsx';
import { bookName } from '../utils/books.js';
import CornerClose from './CornerClose.jsx';
import FindSong, { SEARCH_FROM } from './FindSong.jsx';
import RoundButton, { GLASS, ROUND_SIZE_ACTION } from './RoundButton.jsx';

// Picking the songs out of a book by hand, page by page, for a book the report
// can't split — chords above the lyrics, pages that are pictures — or one whose
// split needs fixing. Every page is shown small, marked as one of three things:
//
//   New song    a song starts on this page
//   Same song   more of the song before
//   Leave out   a cover, the contents, an advert
//
// Tapping a page moves it on to the next. Cue marks its own guesses first
// (bookReport.js, pickerStart), so for most books this is fixing, not starting
// from nothing. A title is read off each song's first page where there is one
// to read, and can be fixed in place. For the one song wanted out of a big book,
// Leave out all clears the lot, and a tap on a page left out makes it New song,
// bringing back the rest of that song's pages with it. Find a song narrows the
// pages shown to the songs it finds, by title first and then by the words on
// the page, each song with all its pages. It only narrows them: marks stay, and
// Make takes every song, unless "Just these" leaves out every page but theirs.
//
// Each page also says how it comes in: a green "Chart", or a grey "PDF" (a page
// left out says whether Cue could read it, from pageChances). A song whose every
// page reads comes in as a chart, unless you'd rather have the pages; the rest
// come in as their own PDF, exactly as printed (pdfCut.js). On a song that reads
// the mark is a switch, for that song or, with the tick box, all of them. A page
// Cue thinks worth a look is a yellow "Check" (pageDoubts): still a chart, only
// one to look over. A book that reads badly starts as PDFs (start.asPdf).
//
// Cue learns the book as you go. A song it started only because its page begins
// the way the book's other songs do (bookLook, songbook.js) carries a small
// sparkle. And when you make a page a New song that Cue had as more of the
// song before, it looks for other pages that begin the same way — the first
// line's size, a video link near the top, diagram names under it — and offers
// to make them new songs too (pagesLike). It only offers: nothing changes until
// you say so.
//
// The X in the corner leaves, as Cancel or, partway through several PDFs, as
// "stop here". Marks are a lot to lose to a stray tap — the large page's own X
// sits almost on top of it — so once any have changed, it asks first.
//
// No dimmed backdrop, as with every dialog in Cue.

const WORDS = { start: 'New song', same: 'Same song', skip: 'Leave out' };
const SET_DEFAULT_MAX = 100;

export default function PagePicker({ dark, fileName, file, start, records = [], step = null, intoSet = null, kept = null, onStop, onAccept, onBack, onCancel }) {
  const [doc, setDoc] = useState(null);
  const [failed, setFailed] = useState(false);
  // `kept`: how you left this screen, or the report, when you went Back (or on
  // to here) — your marks, titles, book, set and search. Going between the two
  // loses nothing.
  const [marks, setMarks] = useState(() => kept?.marks ?? start.marks);
  const [titles, setTitles] = useState(() => kept?.titles ?? start.titles);   // page -> { title, artist, key }
  const [big, setBig] = useState(null);                  // page shown large
  const [asking, setAsking] = useState(null);            // the way out, held until "Discard" is pressed
  // A book's songs come in as a book (books.js); one song printed twice over
  // (start.asBook false) is yours, as a sheet is, unless you put it in a book
  // — start.bookId's, the one last used, offered first.
  const one = start.asBook === false;
  const [book, setBook] = useState(() => kept?.book ?? (one ? startOne(records, start.bookId) : startBook(true, bookName(fileName))));
  const [makeSetChoice, setMakeSet] = useState(() => kept?.makeSetChoice ?? start.makeSet ?? null);
  // The set being imported that this book was one song of (SongbookDialog).
  const [addToSet, setAddToSet] = useState(() => kept?.addToSet ?? false);
  const [asCharts, setAsCharts] = useState(() => kept?.asCharts ?? true);
  const [firstPdf] = useState(() => new Set(start.asPdf || []));
  const [asPdf, setAsPdf] = useState(() => (kept?.asPdf ? new Set(kept.asPdf) : firstPdf));          // pages of the songs switched to a PDF
  const [setName, setSetName] = useState(() => kept?.setName ?? (fileName || '').replace(/\.pdf$/i, ''));
  // A search begun in the book report carries on here (and back again).
  const [search, setSearch] = useState(kept?.search ?? '');
  // The marks as they were when the search was typed. A song found is shown
  // with all its pages, and which pages those are is read from these, so tapping
  // one of them while searching can't make it drop out of the list.
  const [searchMarks, setSearchMarks] = useState(() => kept?.searchMarks ?? kept?.marks ?? start.marks);
  const gridRef = useRef(null);
  const results = useMemo(() => songsFound(start, titles, search, searchMarks), [start, titles, search, searchMarks]);
  const found = results?.pages ?? null;
  // Songs found only in the words on their pages, after the ones found by title
  // or artist: shown, under a line of their own, but not counted or kept.
  const firstMore = results?.more?.[0]?.[0] ?? null;
  const onSearch = (value) => { setSearch(value); setSearchMarks(marks); };
  useEffect(() => { if (gridRef.current) gridRef.current.scrollTop = 0; }, [search]);

  useEffect(() => {
    let cancelled = false, opened = null;
    (async () => {
      try {
        const pdfjs = await loadPdfjs();
        const data = new Uint8Array(await file.arrayBuffer());
        opened = await pdfjs.getDocument({ data }).promise;
        if (cancelled) { opened.destroy(); return; }
        setDoc(opened);
      } catch (err) {
        console.error('[PagePicker] could not open the PDF', err);
        if (!cancelled) setFailed(true);
      }
    })();
    return () => { cancelled = true; try { opened?.destroy(); } catch { /* ignore */ } };
  }, [file]);

  const chances = start.chances;
  const songs = useMemo(() => chartSongs(songsFromMarks(marks, titles), chances, asPdf), [marks, titles, chances, asPdf]);
  const readable = songs.filter(s => s.reads).length;
  const charts = asCharts ? songs.filter(s => s.chart).length : 0;
  const doubts = start.doubts;
  const checks = asCharts ? songs.filter(s => s.chart && s.pages.some(p => doubts?.[p - 1])).length : 0;
  // Each page's song, for its mark to say how that song comes in.
  const songOf = useMemo(() => {
    const out = {};
    for (const s of songs) for (const p of s.pages) out[p] = s;
    return out;
  }, [songs]);
  const comesAs = (p) => (songOf[p] ? asCharts && songOf[p].chart : !!chances?.[p - 1]);
  const switches = (p) => asCharts && !!songOf[p]?.reads;
  const looksOff = (p) => comesAs(p) && !!doubts?.[p - 1];
  // What each page IS, which is not always what it was marked: the first page
  // that isn't left out starts a song whatever it says.
  const shown = useMemo(() => {
    const out = [...marks];
    const first = out.findIndex(m => m !== 'skip');
    if (first >= 0) out[first] = 'start';
    return out;
  }, [marks]);
  // The pages the large view's arrows step through: every page, or, with a
  // search, the songs it found, each with all its pages, and not their
  // neighbours in the book.
  const steps = useMemo(() => found ?? marks.map((_, i) => i + 1), [found, marks]);
  const left = marks.filter(m => m === 'skip').length;
  const makeSet = makeSetChoice ?? (!book.on && songs.length <= SET_DEFAULT_MAX);

  // A tap or a choice moves the rest of a song with its first page (setMark).
  // The page last changed, for the offer below to look at once the marks are in.
  const touched = useRef(null);
  const tap = useCallback((p) => { touched.current = p; setMarks(prev => tapMark(prev, start.marks, p)); }, [start.marks]);
  const mark = useCallback((p, m) => { touched.current = p; setMarks(prev => setMark(prev, start.marks, p, m)); }, [start.marks]);
  // Made a new song by you, on a page Cue had as more of the one before: the
  // other pages that begin the same way, offered (pagesLike).
  const [offer, setOffer] = useState(null);
  useEffect(() => {
    const p = touched.current;
    touched.current = null;
    if (!p) return;
    if (marks[p - 1] !== 'start' || start.marks[p - 1] === 'start') { setOffer(o => (o && marks[o.p - 1] !== 'start' ? null : o)); return; }
    const like = pagesLike(start.heads, p, marks);
    setOffer(like.length ? { p, pages: like } : null);
  }, [marks, start.marks, start.heads]);
  const takeOffer = () => {
    if (!offer) return;
    setMarks(prev => offer.pages.reduce((m, q) => setMark(m, start.marks, q, 'start'), prev));
    setOffer(null);
  };
  const looks = useMemo(() => new Set(start.looks || []), [start.looks]);
  // Through a ref, so that a tap re-renders the pages it changes, not every page.
  const songsNow = useRef(songs);
  useEffect(() => { songsNow.current = songs; }, [songs]);
  const switchSong = useCallback((p) => setAsPdf(prev => switchChart(songsNow.current, prev, p)), []);
  const retitle = useCallback((p, title) => setTitles(prev => ({ ...prev, [p]: { ...prev[p], title } })), []);

  const panel = dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200';
  const head  = dark ? 'text-white' : 'text-gray-900';
  const muted = dark ? 'text-gray-400' : 'text-gray-500';
  // Pills, like Cue's main buttons: filled for the action, outlined for the rest.
  const pill = 'h-11 px-5 inline-flex items-center justify-center gap-2 whitespace-nowrap text-sm font-medium rounded-full transition-colors';
  const primary = `${pill} bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white`;
  const secondary = `${pill} border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`;
  const field = `w-full rounded-lg px-3 py-2 text-sm border ${dark ? 'bg-gray-800 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`;
  const n = songs.length;
  const more = step ? step.total - step.to : 0;
  const changed = titles !== start.titles || asPdf !== firstPdf || marks.some((m, i) => m !== start.marks[i]);
  const leave = (go) => (changed ? setAsking(() => go) : go());
  // For the one song wanted out of a big book. Tapping a page left out makes it
  // New song, so that's a tap for each song from here. With everything left out
  // the same button puts Cue's marks back, and with nothing to lose it doesn't ask.
  const allOut = left === marks.length;
  const leaveAllOut = () => { setMarks(prev => prev.map(() => 'skip')); setAsking(null); };
  // With a search: just the songs it found, whole, and every other page left out.
  // Songs found that you've left out since aren't kept, or counted.
  const toKeep = results ? songsToKeep(results.songs, marks) : [];
  const foundCount = toKeep.length;
  const keepFound = () => { setMarks(prev => onlyThese(prev, toKeep)); setAsking(null); };
  // It only asks first when it would undo marks you changed on pages outside
  // the search: the ones inside it, it keeps as you left them.
  const changedElsewhere = useMemo(() => {
    if (!found) return false;
    const inside = new Set(found);
    return marks.some((m, i) => m !== start.marks[i] && !inside.has(i + 1));
  }, [found, marks, start.marks]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div className={`relative w-full max-w-4xl h-[94vh] sm:h-[85vh] rounded-2xl shadow-2xl p-4 sm:p-5 flex flex-col gap-2 sm:gap-3 ${panel}`}>
        <CornerClose dark={dark} label={intoSet ? 'Keep it as one PDF' : more ? `Stop here, skip ${more} more` : 'Cancel'} onClick={() => leave(more && !intoSet ? onStop : onCancel)} />
        <div className="flex flex-col gap-1 pr-9">
          {step && <p className="text-xs font-medium text-indigo-600 dark:text-indigo-400">{stepWords(step)}</p>}
          <h2 className={`text-base font-semibold ${head}`}>Pick the songs <span className={`font-normal text-sm ${muted} break-words`}>“{fileName}”</span></h2>
          <p className={`text-xs sm:text-sm ${head}`}>
            Tap a page to change it: <b>New song</b>, <b>Same song</b> or <b>Leave out</b>. Tap a title to fix it.
            <span className={muted}> <Chance chart /> comes in as a chart, <Chance chart check /> as a chart worth a look, <Chance /> as a PDF, exactly as printed. Tap a mark to switch a song Cue can read.</span>
          </p>
        </div>

        {marks.length >= SEARCH_FROM && (
          <div className="flex items-center gap-2 shrink-0">
            <FindSong value={search} onChange={onSearch} dark={dark} className="flex-1 min-w-0" />
            {foundCount > 0 && (
              <button onClick={() => (changedElsewhere ? leave(keepFound) : keepFound())} className={`${secondary} !h-9 !px-3 shrink-0`}
                title="Make just these songs, each with all its pages, and leave out every other page">
                <CheckCheck size={16} /> Just {foundCount === 1 ? 'this song' : `these ${foundCount}`}
              </button>
            )}
          </div>
        )}

        {offer && <Offer offer={offer} titles={titles} onTake={takeOffer} onNo={() => setOffer(null)} dark={dark} secondary={secondary} />}

        <div ref={gridRef} className={`flex-1 min-h-0 overflow-y-auto border-y py-3 pr-3 ${dark ? 'border-gray-800' : 'border-gray-100'}`}>
          {failed ? (
            <p className={`text-sm ${muted}`}>Cue couldn’t open this PDF to show its pages.</p>
          ) : found && !found.length ? (
            <p className={`text-sm ${muted}`}>No page matches “{search.trim()}”.</p>
          ) : (
            <div className="grid gap-2 sm:gap-3" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(92px, 1fr))' }}>
              {(found ? found.map(p => p - 1) : marks.map((_, i) => i)).map(i => (
                <Fragment key={i}>
                {i + 1 === firstMore && (
                  <p className={`text-xs ${muted} pt-2 border-t ${dark ? 'border-gray-800' : 'border-gray-200'}`} style={{ gridColumn: '1 / -1' }}>
                    Not counted: {results.more.length === 1 ? '1 more has' : `${results.more.length} more have`} “{search.trim()}” in the words on the page, not in a title or artist.
                  </p>
                )}
                <PageCell p={i + 1} doc={doc} root={gridRef} mark={shown[i]} byLook={shown[i] === 'start' && looks.has(i + 1)}
                  title={shown[i] === 'start' ? titles[i + 1]?.title ?? '' : null} chart={comesAs(i + 1)} check={looksOff(i + 1)} canSwitch={switches(i + 1)}
                  onTap={tap} onSwitch={switchSong} onBig={setBig} onRetitle={retitle} dark={dark} muted={muted} />
                </Fragment>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <p className={`flex-1 min-w-0 text-sm ${head}`}>
            {n} song{n === 1 ? '' : 's'} from {marks.length - left} page{marks.length - left === 1 ? '' : 's'}
            {left ? <span className={muted}> · {left} left out</span> : null}
            {n ? <span className={muted}> · {charts} as chart{charts === 1 ? '' : 's'}{checks ? ` (${checks} to check)` : ''}, {n - charts} as PDF{n - charts === 1 ? '' : 's'}</span> : null}
          </p>
          {allOut
            ? <button onClick={() => setMarks(start.marks)} className={`${secondary} shrink-0 !px-4`}><Undo2 size={18} /> Cue’s marks</button>
            : <button onClick={() => leave(leaveAllOut)} className={`${secondary} shrink-0 !px-4`}><Ban size={18} /> Leave out all</button>}
        </div>
        {(readable > 0 || intoSet) && (
          <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
            {readable > 0 && (
              <label className={`flex items-center gap-2 text-sm ${head}`}>
                <input type="checkbox" checked={!asCharts} onChange={e => setAsCharts(!e.target.checked)} className="h-4 w-4 accent-indigo-600" />
                Make all PDFs
              </label>
            )}
            {intoSet && (
              <label className={`flex items-center gap-2 text-sm ${head}`}>
                <input type="checkbox" checked={addToSet} onChange={e => setAddToSet(e.target.checked)} className="h-4 w-4 shrink-0 accent-indigo-600" />
                Put them in the set “{intoSet}”
              </label>
            )}
          </div>
        )}
        <BookChoice dark={dark} records={records} value={book} onChange={setBook} into label={n === 1 ? 'Put it in' : 'Put them in'} />
        <div className="flex items-center gap-2">
          <label className={`flex items-center gap-2 text-sm shrink-0 ${head}`}>
            <input type="checkbox" checked={makeSet} onChange={e => setMakeSet(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
            In a new set{makeSet ? ':' : ''}
          </label>
          {makeSet && <input value={setName} onChange={e => setSetName(e.target.value)} aria-label="Set name" className={`${field} py-1.5`} />}
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          {more > 0 && !intoSet && <button onClick={() => leave(onCancel)} className={`${secondary} sm:mr-auto`}><SkipForward size={18} /> Skip this PDF</button>}
          {onBack && <button onClick={() => onBack({ search, marks, searchMarks, titles, book, makeSetChoice, addToSet, setName, asCharts, asPdf: [...asPdf] })} className={secondary}>Back</button>}
          <button disabled={!n || failed || (book.on && !bookChoice(book))}
            onClick={() => onAccept(songs.map(s => ({ ...s, chart: asCharts && s.chart, title: s.title.trim() || `Page ${s.firstPage}` })), makeSet && setName.trim() ? setName.trim() : null, bookChoice(book), !!intoSet && addToSet)}
            className={`${primary} flex-1 sm:flex-none sm:min-w-44`}>
            <Music size={18} /> Make {n} song{n === 1 ? '' : 's'}
          </button>
        </div>

        {big && (
          <BigPage doc={doc} p={big} count={marks.length} steps={steps} searching={!!found} mark={shown[big - 1]} byLook={shown[big - 1] === 'start' && looks.has(big)} chart={comesAs(big)} check={looksOff(big)} canSwitch={switches(big)} onSwitch={switchSong}
            title={titles[big]?.title ?? ''} onMark={mark} onRetitle={retitle} onGo={setBig} onClose={() => setBig(null)}
            offer={offer && <Offer offer={offer} titles={titles} onTake={takeOffer} onNo={() => setOffer(null)} dark={dark} secondary={secondary} />}
            dark={dark} panel={panel} head={head} muted={muted} field={field} />
        )}

        {/* An in-app question, not confirm(): that is suppressed in a home-screen app. */}
        {asking && (
          <div className="absolute inset-0 rounded-2xl flex items-center justify-center p-4" onClick={() => setAsking(null)}>
            <div className={`w-72 max-w-full rounded-2xl shadow-2xl p-5 flex flex-col gap-3 ${panel}`} onClick={e => e.stopPropagation()}>
              <h3 className={`text-base font-semibold ${head}`}>Discard your picks?</h3>
              <p className={`text-sm ${muted}`}>The changes you’ve made to these pages will be lost.</p>
              <div className="flex gap-2">
                <button onClick={() => setAsking(null)} className={`${secondary} flex-1 !px-3`}>Keep picking</button>
                <button onClick={asking} className={`${pill} flex-1 !px-3 bg-red-600 hover:bg-red-500 text-white`}><Trash2 size={18} /> Discard</button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

// The pages that begin like the one you just made a new song (pagesLike), and
// the choice to make them new songs too. Shown over the pages and over one
// page large, since that is where most of the choosing happens.
function Offer({ offer, titles, onTake, onNo, dark, secondary }) {
  const { p, pages } = offer;
  const named = pages.slice(0, 3).map(q => `“${titles[q]?.title || `Page ${q}`}”`);
  const list = named.length === 1 ? named[0] : `${named.slice(0, -1).join(', ')} and ${named.at(-1)}`;
  const which = pages.length === 1 ? `Page ${pages[0]} begins` : pages.length <= 3 ? `Pages ${pages.slice(0, -1).join(', ')} and ${pages.at(-1)} begin` : `${pages.length} more pages begin`;
  return (
    <div role="status" className={`flex items-center gap-2 rounded-xl px-3 py-2 text-sm ${dark ? 'bg-indigo-950/60 text-indigo-100' : 'bg-indigo-50 text-indigo-900'}`}>
      <Sparkles size={16} className="shrink-0" />
      <span className="flex-1 min-w-0">{which} like page {p}{pages.length <= 3 ? <span className="opacity-75">: {list}</span> : null}.</span>
      <button onClick={onTake} className={`${secondary} !h-9 !px-3 shrink-0`}><Plus size={16} /> {pages.length === 1 ? 'New song too' : 'New songs too'}</button>
      <button onClick={onNo} aria-label="No thanks" title="No thanks" className="shrink-0 h-9 w-9 inline-flex items-center justify-center rounded-full hover:bg-black/10"><X size={16} /></button>
    </div>
  );
}

// How a page comes in: a green "Chart", a yellow "Check" for a chart worth a
// look, or a grey "PDF". `arrows` marks one you can switch.
function Chance({ chart = false, check = false, arrows = false, className = '' }) {
  return (
    <span className={`inline-flex items-center gap-0.5 align-middle text-[10px] font-semibold leading-none px-1.5 py-1 rounded ${
      !chart ? 'bg-gray-500/80 text-white' : check ? 'bg-amber-400 text-gray-900' : 'bg-emerald-600 text-white'} ${className}`}>
      {!chart ? 'PDF' : check ? 'Check' : 'Chart'}{arrows && <ArrowLeftRight size={9} strokeWidth={3} aria-hidden="true" />}
    </span>
  );
}

const CHIP = {
  start: 'bg-indigo-600 text-white',
  same: 'bg-gray-600/80 text-white',
  skip: 'bg-gray-300 text-gray-700 line-through',
};

// One page in the grid. Memoised: a tap re-renders the page tapped, not 300.
const PageCell = memo(function PageCell({ p, doc, root, mark, byLook, title, chart, check, canSwitch, onTap, onSwitch, onBig, onRetitle, dark, muted }) {
  const ring = mark === 'start' ? 'border-indigo-600' : dark ? 'border-gray-700' : 'border-gray-200';
  return (
    // Off-screen pages skip layout and paint; a 300-page book stays quick.
    <div className="flex flex-col gap-1 min-w-0" style={{ contentVisibility: 'auto', containIntrinsicSize: 'auto 190px' }}>
      <div className="relative">
        <button onClick={() => onTap(p)} aria-label={`Page ${p}: ${WORDS[mark]}, ${chart ? 'reads as a chart' : 'a PDF page'}. Tap to change.`}
          className={`block w-full rounded-lg overflow-hidden border-2 ${ring} ${mark === 'skip' ? 'opacity-40' : ''}`}>
          <Thumb doc={doc} p={p} root={root} />
          <span className={`absolute top-1 left-1 inline-flex items-center gap-0.5 text-[10px] font-semibold leading-none px-1.5 py-1 rounded ${CHIP[mark]}`}>
            {WORDS[mark]}{byLook && <Sparkles size={10} strokeWidth={2.5} aria-label="found by how the page begins" />}
          </span>
          <span className="absolute top-1 right-1 text-[10px] leading-none px-1 py-1 rounded bg-black/50 text-white">{p}</span>
          {!canSwitch && <Chance chart={chart} check={check} className="absolute bottom-1 left-1" />}
        </button>
        {/* Its own button beside the page's, a finger's width to tap. */}
        {canSwitch && (
          <button onClick={() => onSwitch(p)} aria-label={`Page ${p}: this song comes in as a ${chart ? 'chart' : 'PDF'}${check ? ', worth a look' : ''}. Tap to make it a ${chart ? 'PDF' : 'chart'}.`}
            title={chart ? 'Make this song a PDF' : 'Make this song a chart'}
            className="absolute bottom-0 left-0 z-10 min-w-[44px] h-[44px] flex items-end justify-start p-1">
            <Chance chart={chart} check={check} arrows />
          </button>
        )}
        {/* A finger's width to tap, around a badge that hides less of the page. */}
        <button onClick={() => onBig(p)} aria-label={`Show page ${p} large`} title="Show it large"
          className="group absolute bottom-0 right-0 w-[44px] h-[44px] flex items-end justify-end p-1">
          <span className="p-1 rounded bg-black/50 text-white group-hover:bg-black/70"><Maximize2 size={15} /></span>
        </button>
      </div>
      {title != null && (
        <input value={title} onChange={e => onRetitle(p, e.target.value)} aria-label={`Title of the song on page ${p}`} spellCheck={false}
          className={`w-full bg-transparent text-xs font-medium rounded px-1 py-0.5 border border-transparent focus:outline-none truncate ${
            dark ? 'text-white hover:border-gray-700 focus:border-indigo-500' : 'text-gray-900 hover:border-gray-200 focus:border-indigo-400'}`} />
      )}
      {title == null && <span className={`text-[11px] px-1 ${muted}`}>&nbsp;</span>}
    </div>
  );
});

// A page, drawn small once it scrolls near view. Sized to the page's own shape
// once known; until then, a sheet of paper's.
function Thumb({ doc, p, root }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  const [ratio, setRatio] = useState(1.294);
  useEffect(() => {
    const el = boxRef.current;
    if (!doc || !el) return;
    let cancelled = false, task = null;
    const io = new IntersectionObserver(async ([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      try {
        const page = await doc.getPage(p);
        if (cancelled) return;
        const unit = page.getViewport({ scale: 1 });
        setRatio(unit.height / unit.width);
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const viewport = page.getViewport({ scale: ((el.clientWidth || 120) * dpr) / unit.width });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
        await task.promise;
      } catch { /* cancelled, or a page pdf.js can't draw: it stays blank */ }
    }, { root: root?.current || null, rootMargin: '600px 0px' });
    io.observe(el);
    return () => { cancelled = true; io.disconnect(); task?.cancel(); };
  }, [doc, p, root]);
  return (
    <div ref={boxRef} className="w-full bg-white" style={{ aspectRatio: `1 / ${ratio}` }}>
      <canvas ref={canvasRef} className="block w-full h-full" />
    </div>
  );
}

// One page large enough to read, with the same three choices as buttons and
// arrows to the pages either side — or, while searching, to the songs found.
// Choosing moves on to the next page, so a
// book can be gone through without reaching for the arrow: the choice already
// lit counts too, agreeing with Cue's guess being a decision like any other.
// After the last page, back to all the pages, where Make is.
function BigPage({ doc, p, count, steps, searching, mark, byLook, chart, check, canSwitch, onSwitch, title, onMark, onRetitle, onGo, onClose, offer, dark, panel, head, muted, field }) {
  const boxRef = useRef(null);
  const canvasRef = useRef(null);
  useEffect(() => {
    const el = boxRef.current;
    if (!doc || !el) return;
    let cancelled = false, task = null;
    (async () => {
      try {
        const page = await doc.getPage(p);
        if (cancelled) return;
        const unit = page.getViewport({ scale: 1 });
        const dpr = Math.min(window.devicePixelRatio || 1, 2);
        const fit = Math.min(el.clientWidth / unit.width, el.clientHeight / unit.height);
        const viewport = page.getViewport({ scale: fit * dpr });
        const canvas = canvasRef.current;
        if (!canvas) return;
        canvas.width = viewport.width;
        canvas.height = viewport.height;
        canvas.style.width = `${viewport.width / dpr}px`;
        canvas.style.height = `${viewport.height / dpr}px`;
        task = page.render({ canvasContext: canvas.getContext('2d'), viewport });
        await task.promise;
      } catch { /* cancelled */ }
    })();
    return () => { cancelled = true; task?.cancel(); };
  }, [doc, p]);

  // Where the arrows go: the page before and after this one among `steps` —
  // every page, or only what a search found.
  const at = steps.indexOf(p);
  const before = at > 0 ? steps[at - 1] : null;
  const after = at >= 0 && at < steps.length - 1 ? steps[at + 1] : null;

  useEffect(() => {
    const onKey = (e) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'ArrowLeft' && before) onGo(before);
      else if (e.key === 'ArrowRight' && after) onGo(after);
      else if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [before, after, onGo, onClose]);

  const decide = (m) => {
    onMark(p, m);
    if (after) onGo(after);
    else onClose();
  };

  const choice = (m) => `flex-1 min-w-0 h-11 inline-flex items-center justify-center gap-1 sm:gap-1.5 whitespace-nowrap text-[13px] sm:text-sm font-medium rounded-full border transition-colors ${mark === m
    ? 'border-indigo-600 bg-indigo-600 text-white'
    : dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`;
  // The same glass circles as the way out of Present. Their tap areas run the
  // page's full height and reach into the dialog's margin, so on a phone the
  // page loses no width to them.
  const glass = GLASS(dark);
  const arrow = { size: ROUND_SIZE_ACTION, tall: true, glass: true, fill: glass.fill, border: glass.border, color: glass.ink, touchAction: 'manipulation' };
  return (
    <div className={`absolute inset-0 rounded-2xl p-5 flex flex-col gap-3 ${panel}`}>
      <CornerClose dark={dark} label="Back to all the pages" onClick={onClose} />
      <div className="flex items-center gap-2 pr-8">
        <h3 className={`text-base font-semibold whitespace-nowrap shrink-0 ${head}`}>Page {p} <span className={`font-normal ${muted}`}>of {count}{searching && at >= 0 ? ` · ${at + 1} of ${steps.length} in your search` : ''}</span></h3>
        {canSwitch ? (
          <button onClick={() => onSwitch(p)} className={`min-h-11 min-w-0 flex items-center gap-1.5 text-left text-xs ${muted}`}>
            <Chance chart={chart} check={check} arrows className="shrink-0" /> {check ? 'Worth a look: some chords may be out of place. Tap for a PDF.' : chart ? 'This song comes in as a chart. Tap for a PDF.' : 'This song comes in as a PDF. Tap for a chart.'}
          </button>
        ) : (
          <span className={`text-xs ${muted}`}><Chance chart={chart} check={check} /> {chart ? 'Cue can read this page as a chart' : 'This page comes in as a PDF'}</span>
        )}
      </div>
      <div className="flex-1 min-h-0 flex items-center gap-2">
        <div className="flex self-stretch -ml-3">
          <RoundButton {...arrow} label={searching ? 'Found page before' : 'Page before'} disabled={!before} onActivate={() => onGo(before)}><ChevronLeft size={26} strokeWidth={2.5} /></RoundButton>
        </div>
        <div ref={boxRef} className="flex-1 h-full min-w-0 flex items-center justify-center">
          <canvas ref={canvasRef} className="bg-white shadow" />
        </div>
        <div className="flex self-stretch -mr-3">
          <RoundButton {...arrow} label={searching ? 'Found page after' : 'Page after'} disabled={!after} onActivate={() => onGo(after)}><ChevronRight size={26} strokeWidth={2.5} /></RoundButton>
        </div>
      </div>
      {offer}
      <div className="flex gap-2">
        {[['start', Plus], ['same', Link2], ['skip', Ban]].map(([m, Icon]) => (
          <button key={m} onClick={() => decide(m)} className={choice(m)} aria-pressed={mark === m}>
            <Icon size={16} className="shrink-0 max-[359px]:hidden" /> {WORDS[m]}
          </button>
        ))}
      </div>
      {mark === 'start' && (
        <input value={title} onChange={e => onRetitle(p, e.target.value)} aria-label="Title" spellCheck={false} className={field} />
      )}
      {mark === 'start' && byLook && (
        <p className={`flex items-center gap-1.5 text-xs ${muted}`}><Sparkles size={14} className="shrink-0" /> Cue started a song here because the page begins the way this book’s songs do.</p>
      )}
    </div>
  );
}
