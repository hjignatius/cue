import { useEffect, useRef, useState } from 'react';
import LibraryView from './views/LibraryView.jsx';
import EditorView from './views/EditorView.jsx';
import PresentationView from './views/PresentationView.jsx';
import UpdateButton from './components/UpdateButton.jsx';
import { isMsf, isOtherMobileSheets, readMsf } from './utils/mobileSheets.js';
import { isForScoreSet, isOtherForScore, openScores, printMarks, readForScoreSet } from './utils/forScore.js';
import { drawnSongs, isOnSong, isOnSongBackup, keyIn, onSongSet, onSongToCue, readOnSongBackup, readOnSongText, sameSongs, songsOf } from './utils/onSong.js';
import { chordsOver, isOneSet, isSongbookPro, readSongbookPro, withCapo } from './utils/songbookPro.js';
import OnSongDialog from './components/OnSongDialog.jsx';
import { noteBackup } from './utils/backupReminder.js';
import SongbookDialog from './components/SongbookDialog.jsx';
import SheetChartDialog from './components/SheetChartDialog.jsx';
import PagePicker from './components/PagePicker.jsx';
import CornerClose from './components/CornerClose.jsx';
import BookChoice, { startBook, bookChoice } from './components/BookChoice.jsx';
import { loadSongs, loadSets, saveSong, saveSet, deleteSong, removeSongFromAllSets, clearDraft, clearLibrary, isPublishedSet, savePdfBlob, restorePdfBackup, loadBooks, saveBookRecord, saveBookChoice, putSongsInBooks, dropEmptyBooks, collectPdfBackups } from './utils/storage.js';
import { APP_VERSION, isNewerVersion } from './utils/appVersion.js';
import { normalizeTitle } from './utils/contentHash.js';
import { addToBookPlan, bookName } from './utils/books.js';
import { asSounding } from './utils/printedCapo.js';
import { parseCho, titleFromFileName, mergeCustomChords, replaceCustomChords, restoreChordLibraries } from './utils/fileIO.js';
import { pickFiles } from './utils/pickFiles.js';
import { openZips } from './utils/zipImport.js';
import { loadAnnotatedSongIds, restoreAnnotations, importInk, sameSheet, inkFor } from './utils/annotations.js';
import { restoreSavedShares } from './utils/sharedBookmarks.js';
import { CHORD_LIBRARIES } from './data/chordLibraries.js';
import { usePrefs } from './context/PrefsContext.jsx';
import { useDriveBackup } from './hooks/useDriveBackup.js';
import { replacing } from './lib/driveSync.js';
import { DriveChoice } from './components/DriveBackup.jsx';
import { useSwUpdate, applyUpdate, dismissUpdate } from './swUpdate.js';
import './index.css';

// Case/punctuation-insensitive title comparison for conflict detection
export default function App() {
  const { theme } = usePrefs();
  const dark = theme === 'dark';

  // Service-worker update state + a handle the editor fills with { isDirty, save }
  // so the Update button can confirm/save unsaved work at tap time (cleared when
  // the editor unmounts, so it reads falsy anywhere else).
  const { updateAvailable, dismissed } = useSwUpdate();
  const editorApiRef = useRef(null);

  const [view, setView]             = useState('library');
  const [songs, setSongs]           = useState([]);
  const [sets, setSets]             = useState([]);
  const [activeSong, setActiveSong]           = useState(null);
  const [presenting, setPresenting]           = useState(null);
  const [returnToPresenting, setReturnToPresenting] = useState(null);
  const [presentEntryView, setPresentEntryView] = useState(null);
  const [setlistContext, setSetlistContext]     = useState(null); // { songs, idx } when editing from setlist
  const [libraryContext, setLibraryContext]     = useState(null); // { songs, idx } when editing from library list
  const [editorKey, setEditorKey]             = useState(0);
  // Incremented whenever the editor becomes visible after a presentation session,
  // so EditorView re-checks annotation status even when it stayed mounted.
  const [editorAnnotStamp, setEditorAnnotStamp] = useState(0);
  const [loading, setLoading]                 = useState(true);
  const [conflictDialog, setConflictDialog]   = useState(null);
  // conflictDialog: { title: string, inked: boolean, theirInk: boolean, resolve: (choice: 'overwrite'|'overwrite-ink'|'duplicate'|'cancel') => void }
  // `inked`: both the song here and the one in the file have ink, so overwriting asks whose to keep.
  const [backupDialog, setBackupDialog]       = useState(null);
  // backupDialog: { resolve: (choice: 'replace'|'merge'|'cancel') => void }
  const [setsImportDialog, setSetsImportDialog] = useState(null);
  const [onSongDialog, setOnSongDialog] = useState(null);   // { fileName, library, setNames, resolve }
  // setsImportDialog: { resolve: ({ mode: 'allow'|'skip'|'import'|'cancel', book }) => void, title, book, duplicates }
  const [songbook, setSongbook] = useState(null);
  // Books and the shelves they sit on (books.js).
  const [books, setBooks] = useState([]);
  // A one-song PDF: { fileName, chart, title, bookId, resolve } while you
  // choose text or the page, and whether it goes into a book (askSheetChart).
  const [sheetOffer, setSheetOffer] = useState(null);
  // Several PDFs come up one book at a time: which we're on, { from, to, total }
  // (stepWords, bookReport.js), so you can see how many are left and stop.
  const [importStep, setImportStep] = useState(null);
  const stopImport = useRef(false);
  // songbook: { fileName, reading: {done,total,saving?}, songs: [...]|null, resolve, abort }

  async function refresh() {
    const [s, sets_, books_] = await Promise.all([loadSongs(), loadSets(), loadBooks()]);
    setSongs(s);
    setSets(sets_);
    setBooks(books_);
  }

  useEffect(() => {
    // Any book already left empty (its songs deleted before books tidied
    // themselves away) goes as Cue opens.
    dropEmptyBooks().catch(() => {}).then(refresh).then(() => setLoading(false));
  }, []);

  // Google Drive backup, when it is on (driveSync.js). It loads another
  // device's library, or leaves for Google, only from the Library with nothing open.
  useDriveBackup({
    ready: !loading,
    inLibrary: view === 'library' && !presenting && !importStep && !songbook,
    presenting: !!presenting,
    changed: [songs, sets, books, view, presenting],
    onLoaded: async () => {
      await refresh();
      window.dispatchEvent(new Event('cue:library-restored'));
      setEditorAnnotStamp(s => s + 1);
    },
  });

  // Returns a Promise that resolves when the user picks Overwrite / Duplicate / Cancel.
  // Only used for single-song imports — set/backup imports skip this.
  function askConflict(title, inked = false) {
    return new Promise(resolve => setConflictDialog({ title, inked, theirInk: false, resolve }));
  }

  // A PDF imported into the Library may be a whole songbook. Read its text and
  // write the BOOK REPORT (bookReport.js): what it is, how the songs were found,
  // what was tidied, and whether it can be split at all. Resolves to 'done'
  // when songs were created ({ show } says where to take you, if you asked),
  // 'page' to import the PDF as one page song exactly as before, 'cancel' to
  // skip the file.
  //
  // A short PDF that is one chart — or a few pages Cue can't split — never sees
  // the dialog and goes straight in as a page song, as it always has. A book
  // does see it, even one that can't be split: being told why beats a silent
  // one-PDF import of 200 pages. `read` is the book's pages when a batch import
  // has already read them.
  // `intoSet` names a set being imported that this PDF is one song of: its songs
  // can then go in that set (choice.addToSet).
  async function askSongbook(file, read = null, intoSet = null) {
    const abort = new AbortController();
    let report, pages;
    try {
      const [{ extractSongbookPages }, { bookReport, isBook }] = await Promise.all([
        import('./utils/pdfjs.js'), import('./utils/bookReport.js'),
      ]);
      // Progress at most a few times a second. Every update re-renders the
      // whole app, and once a page for Jim's 5,155 kept it too busy to answer.
      let shown = 0;
      let marks;
      ({ pages, marks } = read || await extractSongbookPages(file, {
        signal: abort.signal,
        onPage: (done, total) => {
          if (total <= 12 || (done < total && performance.now() - shown < 150)) return;
          shown = performance.now();
          setSongbook({ fileName: file.name, reading: { done, total }, abort: () => abort.abort() });
        },
      }));
      report = bookReport(pages, marks);
      if (!isBook(report)) { setSongbook(null); return 'page'; }
    } catch (e) {
      setSongbook(null);
      return e?.code === 'aborted' ? 'cancel' : 'page';
    }

    const have = new Set((await loadSongs()).map(s => normalizeTitle(s.metadata?.title)));
    const marked = report.songs.map(s => ({ ...s, inLibrary: have.has(normalizeTitle(s.title)) }));
    const shown = { ...report, songs: marked };
    let choice;
    // How you left each screen, so going between the report and the picker
    // loses nothing: its ticks or marks, titles, and the rest. The book, the
    // set and the search are one choice, so they follow you both ways.
    let reportKept = null, pickerKept = null;
    const shared = (k) => ({ search: k.search, book: k.book, makeSetChoice: k.makeSetChoice, addToSet: k.addToSet, setName: k.setName });
    for (;;) {
      choice = await new Promise(resolve => setSongbook({ fileName: file.name, report: shown, songs: marked, resolve, book: true, kept: reportKept, intoSet }));
      if (choice?.pick === undefined) break;
      reportKept = choice.pick;
      pickerKept = { ...pickerKept, ...shared(reportKept) };
      // Picked by hand, page by page. "Back" returns to the report as it was.
      // Any chords drawn above the lyrics are in the pages here, so those pages
      // say Chart too.
      const { pickerStart, sheetPickerStart, overPages } = await import('./utils/bookReport.js');
      const pickPages = overPages(pages);
      const start = sheetPickerStart(pickPages, file.name) || pickerStart(report, pickPages);
      const picked = await new Promise(resolve => setSongbook({ fileName: file.name, picker: { file, start, kept: pickerKept }, resolve, intoSet }));
      if (picked?.back !== undefined) { pickerKept = picked.back; reportKept = { ...reportKept, ...shared(pickerKept) }; continue; }
      setSongbook(null);
      if (picked === 'cancel') return 'cancel';
      return saveCutSongs(file, picked, pickPages, intoSet);
    }
    setSongbook(null);
    if (choice === 'page' || choice === 'cancel') return choice;

    // A book whose songs come in each their own way (report.byPages): the ones
    // Cue can't read as charts are cut out of it as PDFs, as the picker's are.
    const asPdf = (s) => !!report.byPages && !(s.chart && choice.asCharts !== false);
    const cutter = choice.picked.some(i => asPdf(marked[i])) ? await openToCut(file) : null;
    return saveImported(file.name, marked, choice, (s, title, bookId) => {
      const metadata = { title };
      if (s.artist) metadata.artist = s.artist;
      if (s.key) metadata.key = s.key;
      if (s.youtubeUrl) metadata.youtubeUrl = s.youtubeUrl;
      if (asPdf(s)) return saveCutPdf(cutter, file, s, title, metadata, bookId);
      if (s.capo) metadata.capo = s.capo;
      return saveSong({ id: null, ...asSounding({ metadata, text: s.text }), chordStyle: 'brackets', previewMode: 'brackets', source: { book: file.name, page: s.firstPage }, ...(bookId ? { bookId, mine: false } : {}) });
    }, false, intoSet);
  }

  // The page picker's songs. One whose pages Cue can read comes in as a chart,
  // read again from just those pages (pickedCharts) — the picker has settled
  // where it starts and ends — unless you asked for the pages. Every other one
  // has its pages cut out of the book as a PDF of its own (pdfCut.js). Either
  // way the song remembers where it came from.
  async function saveCutSongs(file, { songs: cut, setName, book: intoBook, addToSet = false }, pages, intoSet = null) {
    setSongbook({ fileName: file.name, reading: { done: 0, total: cut.length, saving: true } });
    const { pickedCharts } = await import('./utils/bookReport.js');
    const charts = pickedCharts(pages, cut);
    const book = cut.some((s, i) => !charts[i]) ? await openToCut(file) : null;
    return saveImported(file.name, cut, { picked: cut.map((_, i) => i), setName, titles: {}, book: intoBook, addToSet }, async (s, title, bookId) => {
      const metadata = { title };
      if (s.artist) metadata.artist = s.artist;
      if (s.key) metadata.key = s.key;
      const chart = charts[cut.indexOf(s)];
      if (chart) {
        if (!metadata.artist && chart.artist) metadata.artist = chart.artist;
        if (!metadata.key && chart.key) metadata.key = chart.key;
        if (chart.youtubeUrl) metadata.youtubeUrl = chart.youtubeUrl;
        if (chart.capo) metadata.capo = chart.capo;
        return saveSong({ id: null, ...asSounding({ metadata, text: chart.text }), chordStyle: 'brackets', previewMode: 'brackets', source: { book: file.name, page: s.firstPage }, ...(bookId ? { bookId, mine: false } : {}) });
      }
      return saveCutPdf(book, file, s, title, metadata, bookId);
    }, false, intoSet);
  }

  // One song's pages cut out of a book and saved as a PDF song of its own.
  const openToCut = async (file) => (await import('./utils/pdfCut.js')).openBook(file);
  async function saveCutPdf(book, file, s, title, metadata, bookId) {
    const bytes = await book.cut(s.pages);
    const name = `${title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || `Page ${s.firstPage}`}.pdf`;
    return savePdfSong(new File([bytes], name, { type: 'application/pdf' }), metadata, { book: file.name, page: s.firstPage }, bookId);
  }

  // Save what the review list picked, saying how far it has got for a big book,
  // then say what happened — in the dialog, with a way to go and see them.
  // `choice.book` ({ name, shelfId, newShelf }) makes the songs a book of their
  // own — on a shelf made here when it names a new one (books.js). saveOne is
  // given the book's id to save each song into it.
  async function saveImported(fileName, listed, choice, saveOne, batch = false, intoSet = null) {
    const ids = [];
    unsavedPdfs.current = 0;
    let shown = 0;
    let bookId = null;
    if (choice.book && choice.picked.length) bookId = await makeBook(choice.book, batch ? null : fileName);
    // Songs taken from a book a few at a time gather in one book, so one taken
    // again would be there twice: the same page of the same file, by the same title.
    const fromFile = (s) => s.file?.name || fileName;
    const sameSong = (file, page, title) => `${file}|${page}|${normalizeTitle(title)}`;
    const inThisBook = new Map();
    if (bookId) {
      for (const s of await loadSongs()) {
        if (inBook(s, bookId) && s.source) inThisBook.set(sameSong(s.source.book, s.source.page, s.metadata?.title), s.id);
      }
    }
    // Songs already in the book are asked about first: you may be taking the
    // book in again on purpose, as a second copy (Howard, 2026-12-12).
    const keyOf = (i) => sameSong(fromFile(listed[i]), listed[i].firstPage ?? 1, choice.titles?.[i] || listed[i].title);
    const inBookAlready = inThisBook.size ? choice.picked.filter(i => inThisBook.has(keyOf(i))).length : 0;
    let again = false;
    if (inBookAlready) {
      const answer = await new Promise(resolve => setSongbook({
        fileName, batch,
        reading: { done: 0, total: choice.picked.length, saving: true },
        already: { count: inBookAlready, total: choice.picked.length, bookName: choice.book.name || books.find(b => b.id === bookId)?.name || '', resolve },
      }));
      again = answer === 'again';
    }
    let already = 0;
    for (const i of choice.picked) {
      if (choice.picked.length > 50 && performance.now() - shown > 150) {
        shown = performance.now();
        setSongbook({ fileName, batch, reading: { done: ids.length, total: choice.picked.length, saving: true } });
      }
      const title = choice.titles?.[i] || listed[i].title;
      const had = !again && inThisBook.get(sameSong(fromFile(listed[i]), listed[i].firstPage ?? 1, title));
      if (had) { already++; ids.push(had); continue; }
      ids.push(await saveOne(listed[i], title, bookId));
    }
    const setId = choice.setName && ids.length ? (await saveSet({ id: null, name: choice.setName, songIds: ids })).id : null;
    const next = await new Promise(resolve => setSongbook({
      fileName,
      batch,
      outcome: { added: ids.length - already, already, setName: setId ? choice.setName : null, intoSet: choice.addToSet ? intoSet : null, bookName: bookId ? choice.book.name || books.find(b => b.id === bookId)?.name : null, leftOut: listed.length - ids.length, unsaved: unsavedPdfs.current },
      resolve,
      intoSet,
    }));
    setSongbook(null);
    return { done: true, bookId, ids: choice.addToSet ? ids : [], added: ids.length - already, show: next === 'show' ? { setId, bookId } : null };
  }

  // Several PDFs picked at once. Each one that is a single song — a club's
  // sheets, kept one file a song — goes into ONE report and one list, read off
  // its first page; each one that is a book gets its own report after.
  async function importPdfBatch(files) {
    const abort = new AbortController();
    const label = `${files.length} PDFs`;
    const sheets = [], books = [];
    try {
      const [{ extractSongbookPages }, { sheetInfo }] = await Promise.all([import('./utils/pdfjs.js'), import('./utils/bookReport.js')]);
      const [{ extractSheetPages }, { sheetChart }] = await Promise.all([import('./utils/pdfjs.js'), import('./utils/bookReport.js')]);
      for (const [i, file] of files.entries()) {
        setSongbook({ fileName: label, batch: true, reading: { done: i, total: files.length }, abort: () => abort.abort() });
        const read = await extractSongbookPages(file, { signal: abort.signal });
        const info = sheetInfo(read.pages, read.marks, file.name);
        if (!info) { books.push({ file, read }); continue; }
        // Read again for a chart: with chords drawn above the lyrics put into
        // them, which the book reader doesn't do. The row then shows the chart.
        let chart = null;
        try { chart = sheetChart(await extractSheetPages(file), file.name); } catch { /* a page, then */ }
        sheets.push(chart ? { ...info, artist: info.artist || chart.artist, text: chart.text, chart, file } : { ...info, file });
      }
    } catch (e) {
      setSongbook(null);
      if (e?.code === 'aborted') return null;
      throw e;
    }
    setSongbook(null);

    let show = null;
    stopImport.current = false;
    if (sheets.length && books.length) setImportStep({ from: 1, to: sheets.length, total: files.length });
    try {
      if (sheets.length === 1) await importSheet(sheets[0].file);
      else if (sheets.length > 1) {
        const { sheetsReport } = await import('./utils/bookReport.js');
        const have = new Set((await loadSongs()).map(s => normalizeTitle(s.metadata?.title)));
        const marked = sheets.map(s => ({ ...s, inLibrary: have.has(normalizeTitle(s.title)) }));
        const report = { ...sheetsReport(marked), songs: marked };
        const choice = await new Promise(resolve => setSongbook({ fileName: label, batch: true, report, songs: marked, resolve }));
        setSongbook(null);
        if (choice !== 'cancel') {
          const r = await saveImported(label, marked, choice, (s, title, bookId) => {
            const metadata = { title };
            if (s.artist) metadata.artist = s.artist;
            if (s.key || s.chart?.key) metadata.key = s.key || s.chart.key;
            const into = bookId ? { source: { book: s.file.name, page: 1 }, bookId, mine: false } : {};
            if (s.chart && choice.asCharts !== false) {
              if (s.chart.youtubeUrl) metadata.youtubeUrl = s.chart.youtubeUrl;
              if (s.chart.capo) metadata.capo = s.chart.capo;
              return saveSong({ id: null, ...asSounding({ metadata, text: s.chart.text }), chordStyle: 'brackets', previewMode: 'brackets', ...into });
            }
            return savePdfSong(s.file, metadata, into.source, bookId);
          }, true);
          show = r.show;
        }
      }
      for (const [i, { file, read }] of books.entries()) {
        if (stopImport.current) break;
        setImportStep({ from: sheets.length + i + 1, to: sheets.length + i + 1, total: files.length });
        const r = await askSongbook(file, read);
        if (r === 'page') await savePdfSong(file);
        else if (r?.show) show = r.show;
      }
    } finally { setImportStep(null); }
    return { show };
  }

  // A PDF that is one song, not a book. When every page of it reads as a chart
  // — chords in the lyrics, or drawn above them as chord websites print them —
  // ask whether it comes in as text or as the page, as the editor's Load PDF
  // does; when it doesn't, it is the page, titled as a batch of sheets would
  // title it (sheetInfo). Either way you're asked whether it goes into a book
  // (SheetChartDialog). Returns { metadata, text, book } to save as text,
  // { metadata, pdf, book } to keep as the PDF, or 'cancel'. A song printed
  // more than once — Doctor Uke's, with chord diagrams and then chord names
  // (sheetChart) — goes to the page picker instead, its copies split, to
  // choose between: { pick: pages }.
  async function askSheetChart(file) {
    let chart = null, pages = null, info = null;
    try {
      const [{ extractSheetPages }, { sheetChart, sheetInfo }] = await Promise.all([import('./utils/pdfjs.js'), import('./utils/bookReport.js')]);
      pages = await extractSheetPages(file);
      chart = sheetChart(pages, file.name);
      if (!chart) info = sheetInfo(pages, [], file.name);
    } catch { /* an unreadable text layer — it is a page, then */ }
    if (chart?.copies) return { pick: pages };
    const asPage = { title: info?.title || file.name.replace(/\.pdf$/i, '') || 'Lead Sheet' };
    if (info?.artist || file.saidArtist) asPage.artist = info?.artist || file.saidArtist;
    const choice = await new Promise(resolve => setSheetOffer({ fileName: file.name, chart, title: asPage.title, bookId: lastSheetBook(), resolve }));
    setSheetOffer(null);
    if (choice === 'cancel') return choice;
    const { how, book } = choice;
    if (!chart) return { metadata: asPage, pdf: true, book };
    const metadata = { title: chart.title };
    if (chart.artist) metadata.artist = chart.artist;
    if (chart.key) metadata.key = chart.key;
    if (chart.youtubeUrl) metadata.youtubeUrl = chart.youtubeUrl;
    // Kept as the PDF, it still has the title read off the page.
    if (how !== 'text') return { metadata, pdf: true, book };
    // The capo only as text: a PDF's chords are printed, and can't move with it.
    return { ...asSounding({ metadata: chart.capo ? { ...metadata, capo: chart.capo } : metadata, text: chart.text }), book };
  }

  // The book a single sheet last went into, offered first next time; given an
  // id, remembers it. Per device, as a convenience: losing it loses nothing.
  function lastSheetBook(id) {
    try {
      if (id) localStorage.setItem('cue:sheet-book', id);
      return id || localStorage.getItem('cue:sheet-book') || '';
    } catch { return id || ''; }
  }

  // One PDF that is one song: as text when it reads as a chart and you say so
  // (askSheetChart), otherwise as the page; printed more than once, the copies
  // you pick in the page picker. Into a book when you chose one — the one
  // offered first next time. Returns the song saved as text, to open,
  // { show } when the picker's "Show them" was pressed, or null.
  async function importSheet(file) {
    const sheet = await askSheetChart(file);
    if (sheet === 'cancel') return null;
    if (sheet.pick) {
      const { sheetPickerStart } = await import('./utils/bookReport.js');
      const start = sheetPickerStart(sheet.pick, file.name);
      const picked = await new Promise(resolve => setSongbook({ fileName: file.name, picker: { file, start: { ...start, asBook: false, bookId: lastSheetBook() }, noBack: true }, resolve }));
      setSongbook(null);
      if (picked === 'cancel' || picked === 'back') return null;
      const r = await saveCutSongs(file, picked, sheet.pick);
      if (r?.bookId) lastSheetBook(r.bookId);
      return r?.show ? { show: r.show } : null;
    }
    const intoBook = async () => {
      if (!sheet.book) return {};
      const bookId = lastSheetBook(await makeBook(sheet.book));
      return { bookId, source: { book: file.name, page: 1 } };
    };
    if (sheet.pdf) {
      const { bookId = null, source } = await intoBook();
      await savePdfSong(file, sheet.metadata, source, bookId);
      return null;
    }
    const existing = songs.find(s => normalizeTitle(s.metadata?.title) === normalizeTitle(sheet.metadata.title));
    let importId = null;
    if (existing) {
      const choice = await askConflict(sheet.metadata.title);
      if (choice === 'cancel') return null;
      if (choice === 'overwrite') importId = existing.id;
    }
    // A song you chose to overwrite keeps the place it already had.
    const { bookId, source } = importId ? {} : await intoBook();
    const { metadata, text } = sheet;
    const id = await saveSong({ id: importId, metadata, text, chordStyle: 'brackets', previewMode: 'brackets', ...(bookId ? { bookId, mine: false, source } : {}) });
    return { id, metadata, text };
  }

  // PDFs this device wouldn't store (savePdfBlob kept them in memory only), so
  // an import can say so instead of their going quietly at the next reload.
  const unsavedPdfs = useRef(0);

  // A PDF as one page song, as Cue has always imported a PDF: the bytes stored
  // locally, titled with the file name unless the caller read a better one.
  async function savePdfSong(file, metadata = { title: file.name.replace(/\.pdf$/i, '') || 'Lead Sheet' }, source = undefined, bookId = null) {
    const id = await saveSong({
      id: null,
      metadata,
      text: '',
      type: 'pdf',
      pedalActive: true,
      pdf: { filename: file.name, importedAt: new Date().toISOString() },
      source,
      ...(bookId ? { bookId, mine: false } : {}),
    });
    if (!(await savePdfBlob(id, file))) unsavedPdfs.current++;
    return id;
  }

  function askBackupMode() {
    return new Promise(resolve => setBackupDialog({ resolve }));
  }

  // Shared prompt for any bulk import: whether the songs are kept as a book
  // (BookChoice — ticked, named after the set or file, so a friend's songs stay
  // out of My songs until you use them), and, for a Cue .json, what to do with
  // songs already in your library. `title` names what is being imported.
  // `duplicates: false` (several .cho files, which ask per song) asks only the
  // book. Resolves { mode: 'skip'|'allow'|'import'|'cancel', book }.
  function askSetsImportMode(title = 'Import sets', name = 'Imported songs', duplicates = true) {
    return new Promise(resolve => setSetsImportDialog({ resolve, title, duplicates, book: startBook(true, name) }));
  }

  // The PDFs in a set that read as charts: text or the page, one at a time, or
  // one answer for the rest. Sets t.asText on each.
  async function askCharts(charts) {
    let forAll = null;
    for (const [i, { t, chart, title, artist, fileName }] of charts.entries()) {
      const answer = forAll || await new Promise(resolve => setSheetOffer({
        id: `set-${i}`, fileName, chart: { ...chart, title, artist: artist || chart.artist }, title, rest: charts.length - i - 1, resolve,
      }));
      if (answer.all) forAll = answer;
      t.asText = answer.how === 'text';
    }
    setSheetOffer(null);
  }

  // What OnSong exports (onSong.js): a set as an .onsong file, or its whole
  // library as a backup, whose sets you choose from (OnSongDialog). A song comes
  // in once however many sets it is in, and once if OnSong has it twice the
  // same. It remembers its OnSong id, so more sets from the same backup later
  // find it even when another song has its title. A book of OnSong's becomes one
  // of Cue's; a song in none you ticked goes where you said. An .onsong file holding one
  // song isn't a set, and is imported as any chart is (handleImport).
  // SongbookPro's backups (songbookPro.js) come in the same way: `from` is the
  // app's name, and `mark` the field of a song's source its id there is kept in.
  // Its shared set (.sbp) has ids too, which an .onsong file doesn't.
  async function importOnSong(file, library, backup, from = 'OnSong', mark = 'onsong') {
    const hasIds = backup || mark !== 'onsong';
    const setNames = (await loadSets()).map(s => s.name);
    const choice = await new Promise(resolve => setOnSongDialog({ fileName: file.name, library: { ...library, backup }, from, setNames, resolve }));
    setOnSongDialog(null);
    if (!choice) return;
    const { sets, theirBooks, everything, reuse, replace, book } = choice;

    const wanted = songsOf(library, [...sets, ...theirBooks], everything);
    const twin = sameSongs(wanted);
    const here = await loadSongs();
    // A song that came from this library before is known by its OnSong id (or
    // its twin's), and by title is never taken for another of OnSong's: two
    // versions of a song under one title stay two.
    const twins = sameSongs([...library.songs.values()]);
    const one = (id) => twins.get(id) || id;
    const fromHere = (s) => hasIds && library.songs.has(s.source?.[mark]);
    const byOnSong = new Map(here.filter(fromHere).map(s => [one(s.source[mark]), s]));
    const byTitle = new Map(here.filter(s => !fromHere(s)).map(s => [normalizeTitle(s.metadata?.title), s]));
    const ids = new Map(), todo = [], missed = [], otherKeys = [];
    let reused = 0, added = 0, loose = 0, bookId = null;
    // Their drawings stay behind, so they go in a set to be marked up from. The
    // whole library is every set's drawings too, ticked or not.
    const drawn = drawnSongs(wanted, everything ? library.sets : sets), drawnSet = `Had drawings in ${from}`;
    let toMark = 0;
    unsavedPdfs.current = 0;
    try {
      for (const [i, s] of wanted.entries()) {
        if (twin.has(s.id)) continue;
        const mine = reuse && (byOnSong.get(one(s.id)) || byTitle.get(normalizeTitle(s.title)));
        if (mine) { ids.set(s.id, mine.id); reused++; continue; }
        if (s.kind === 'text') { todo.push({ s }); continue; }
        const bytes = library.pdf(s);
        if (!bytes) { missed.push(s.title); continue; }
        setSongbook({ fileName: file.name, batch: true, reading: { done: i, total: wanted.length } });
        const pdf = new File([bytes], s.file.split('/').pop(), { type: 'application/pdf' });
        let chart = null;
        try {
          const [{ extractSheetPages }, { sheetChart }] = await Promise.all([import('./utils/pdfjs.js'), import('./utils/bookReport.js')]);
          chart = sheetChart(await extractSheetPages(pdf), pdf.name);
          // One that is several copies of its song needs the picker: a page, here.
          if (chart?.copies) chart = null;
        } catch { /* a page, then */ }
        todo.push({ s, pdf, chart });
      }
      setSongbook(null);
      await askCharts(todo.filter(t => t.chart).map(t => ({ t, chart: t.chart, title: t.s.title, artist: t.s.artist, fileName: t.pdf.name })));

      // Each book ticked, and which of them a song (or its twin) is in. A new
      // song comes in with its first; the plan below puts it in the others, and
      // puts songs you already had in as Add to Book does.
      const intoBooks = [];
      for (const b of theirBooks) intoBooks.push({ id: await makeBook({ name: b.name }, file.name), items: b.items, has: new Set(b.items.map(i => one(i.id))) });
      const firstBook = (s) => intoBooks.find(b => b.has.has(one(s.id)))?.id;
      if (book && todo.some(({ s }) => !firstBook(s))) bookId = await makeBook(book, file.name);
      for (const [i, { s, pdf, chart, asText }] of todo.entries()) {
        if (i % 20 === 0) setSongbook({ fileName: file.name, reading: { done: i, total: todo.length, saving: true } });
        const into = firstBook(s) || bookId;
        if (!firstBook(s)) loose++;
        const source = { book: file.name, page: 1, ...(hasIds && !s.passing ? { [mark]: s.id } : {}) };
        try {
          const own = s.chart();
          if (pdf) for (const f of ['artist', 'key', 'youtubeUrl']) if (chart?.[f] && !own.metadata[f]) own.metadata[f] = chart[f];
          let id;
          if (pdf && !asText) id = await savePdfSong(pdf, own.metadata, source, into);
          else if (pdf) {
            if (chart.capo) own.metadata.capo = chart.capo;
            id = await saveSong({ id: null, ...asSounding({ metadata: own.metadata, text: chart.text }), chordStyle: 'brackets', previewMode: 'brackets', source, ...inBook(into) });
          } else {
            const { key, differ } = keyIn(s, sets);
            if (differ) otherKeys.push(s.title);
            const cue = withCapo(s, sets, (c) => onSongToCue(c, key));
            id = await saveSong({ id: null, ...(mark === 'songbookpro' ? chordsOver(cue) : cue), source, ...inBook(into) });
          }
          ids.set(s.id, id);
          added++;
        } catch (e) {
          console.error(`[${mark}]`, s.title, e);
          missed.push(s.title);
        }
      }
      for (const [id, first] of twin) if (ids.has(first)) ids.set(id, ids.get(first));
      for (const b of intoBooks) {
        await putSongsInBooks(addToBookPlan(b.items.map(i => ids.get(i.id)).filter(Boolean), await loadSongs(), { intoId: b.id }).patches);
      }

      // Oldest first, so the newest ends up on top as it was in OnSong.
      const mySets = await loadSets();
      // A millisecond apart: hundreds are saved faster than the clock ticks, and
      // those with the same time would come out in no order. And after now, not
      // before: the list goes by the newest thing in a set, so a song saved later
      // than its set decided the order instead (2027-01-01).
      const start = Date.now() + 1;
      for (const [i, set] of [...sets].reverse().entries()) {
        const songIds = [...new Set(set.items.map(i => ids.get(i.id)).filter(Boolean))];
        const at = replace ? mySets.findIndex(m => normalizeTitle(m.name) === normalizeTitle(set.name)) : -1;
        // Taken out as it is used: two sets of one name don't replace the same one.
        const old = at >= 0 && songIds.length ? mySets.splice(at, 1)[0] : null;
        // The day it was made there is kept: once the import is done nothing else knows it.
        if (songIds.length) await saveSet({ markUsed: false, id: old?.id || null, name: set.name, songIds, sortMode: set.byTitle ? 'alpha' : 'custom', ...(set.made ? { createdAt: set.made.toISOString() } : {}), updatedAt: new Date(start + i).toISOString(), preserveTimestamps: true });
      }
      // One set, which another import adds to; not a song you have inked since.
      if (drawn.length) {
        const inked = await loadAnnotatedSongIds();
        const songIds = [...new Set(drawn.map(s => ids.get(s.id)).filter(id => id && !inked.has(id)))];
        const old = (await loadSets()).find(m => m.name === drawnSet);
        toMark = songIds.length;
        if (toMark) await saveSet({ markUsed: false, id: old?.id || null, name: drawnSet, songIds: [...new Set([...(old?.songIds || []), ...songIds])], sortMode: 'alpha', updatedAt: new Date(start + sets.length).toISOString(), preserveTimestamps: true });
      }
    } finally { setSongbook(null); setSheetOffer(null); }

    const n = (k) => `${k.toLocaleString()} song${k === 1 ? '' : 's'}`;
    const some = (titles) => (titles.length > 12 ? `${titles.slice(0, 12).join(', ')} and ${titles.length - 12} more` : titles.join(', '));
    const gone = sets.reduce((k, s) => k + s.missing, 0);
    const lost = unsavedPdfs.current;
    alert([
      sets.length ? `${from} ${sets.length === 1 ? `set imported: “${sets[0].name}”` : `import done: ${sets.length} sets`}.` : `${from} import done.`,
      theirBooks.length && `${theirBooks.length === 1 ? 'Book' : 'Books'}: ${some(theirBooks.map(b => `“${b.name}”`))}.`,
      `${n(added)} added${bookId && loose < added ? `, ${loose.toLocaleString()} of them` : ''}${toBook(bookId, { name: book?.name || books.find(b => b.id === bookId)?.name })}${reused ? `, ${reused.toLocaleString()} already in your library and reused` : ''}.`,
      added > 0 && twin.size && `\n${n(twin.size)} ${from} had twice, exactly the same, came in once.`,
      otherKeys.length && `\nIn a different key from one set to another, so shown in the song’s own key: ${some(otherKeys)}.`,
      missed.length && `\nLeft out, because the file for them isn’t in the backup or Cue can’t read it: ${some(missed)}.`,
      gone && `\n${n(gone)} listed in ${sets.length === 1 ? 'the set' : 'these sets'} ${gone === 1 ? 'is' : 'are'} no longer in ${from}.`,
      toMark && `\n${n(toMark)} had drawings in ${from}, which don’t come across. You’ll find ${toMark === 1 ? 'it' : 'them'} in the set “${drawnSet}”, to mark up again.`,
      lost && `\n${n(lost)} couldn’t be stored on this device, and will lose the PDF when Cue reloads.`,
    ].filter(Boolean).join('\n'));
  }

  // A set exported from MobileSheets (.msf, mobileSheets.js) or forScore (.4ss,
  // forScore.js, whose markings are printed on the pages): its songs and the
  // set, in its order. A song that is some pages of a book is cut out of it,
  // and the rest of the book is left behind. Asked about like a Cue set file.
  //
  // Then what each PDF is to be is the user's call, as when it is imported by
  // itself (Howard, 2026-12-23): one that reads as a chord chart is loaded as
  // text or kept as the page, and a whole songbook gets the book report and the
  // page picker, or stays one PDF. Closing any of those keeps the PDF.
  // Returns what "Show them" asked to be shown, if it was pressed.
  async function importAppSet(file, app, readSet) {
    let sets;
    try {
      ({ sets } = readSet(new Uint8Array(await file.arrayBuffer())));
    } catch (e) {
      console.error(`[${app}]`, e);
      alert(`Cue couldn’t read “${file.name}” as a ${app} set.`);
      return null;
    }
    const fallback = bookName(file.name.replace(/\.[^.]+$/, ''));
    const nameOf = (set) => set.name || fallback;
    const { mode, book } = await askSetsImportMode(`Import ${app} set${sets.length > 1 ? 's' : ''}`, sets.length === 1 ? nameOf(sets[0]) : fallback);
    if (mode === 'cancel') return null;

    const listed = sets.flatMap(set => set.songs);
    const existingByTitle = new Map((await loadSongs()).map(s => [normalizeTitle(s.metadata?.title), s]));
    const sameAs = (s) => `${s.id}|${s.pageText}|${s.title}`;    // in the file twice is one song
    const ids = new Map();       // that → the ids it has in Cue, more than one when a book was split
    const todo = new Map();      // that → what there is to save
    const missed = [], unmarked = [];
    let reused = 0;

    // First every PDF is cut and read, a book opened once and let go before the
    // next, so all the questions come after the waiting.
    try {
      const byFile = new Map();
      for (const s of listed) byFile.set(s.id, [...(byFile.get(s.id) || []), s]);
      const [{ extractSheetPages }, { sheetChart }] = await Promise.all([import('./utils/pdfjs.js'), import('./utils/bookReport.js')]);
      let read = 0;
      for (const group of byFile.values()) {
        let opened = null;
        for (const s of group) {
          setSongbook({ fileName: file.name, batch: true, reading: { done: read++, total: listed.length } });
          const same = sameAs(s);
          if (ids.has(same) || todo.has(same)) continue;
          const mine = mode === 'skip' && existingByTitle.get(normalizeTitle(s.title));
          if (mine) { ids.set(same, [mine.id]); reused++; continue; }
          if (!s.bytes || s.kind === 'other') { missed.push(s.title); continue; }
          if (s.kind === 'text') { todo.set(same, { s }); continue; }
          try {
            if (s.marked && !opened) {
              const printed = await printMarks(s.marked);
              if (printed.lost) unmarked.push(s.title);
              s.bytes = printed.bytes;
            }
            opened ||= await openToCut(s.bytes);
            const pages = s.pages?.filter(p => p <= opened.pageCount);
            const all = !pages?.length || (pages.length === opened.pageCount && pages.every((p, i) => p === i + 1));
            const name = `${s.title.replace(/[\\/:*?"<>|]+/g, ' ').trim() || 'Song'}.pdf`;
            const pdf = new File([all ? s.bytes : await opened.cut(pages)], name, { type: 'application/pdf' });
            let chart = null;
            try { chart = sheetChart(await extractSheetPages(pdf), name); } catch { /* a page, then */ }
            todo.set(same, { s, pdf, chart, whole: all && opened.pageCount > 1 && !chart, page: all ? 1 : pages[0] });
          } catch (e) {
            console.error(`[${app}]`, s.title, e);
            missed.push(s.title);
          }
        }
      }
    } finally { setSongbook(null); }

    // The charts: text or the page, one at a time, or one answer for the rest.
    await askCharts([...todo.values()].filter(t => t.chart).map(t => ({ t, chart: t.chart, title: t.s.title, artist: t.s.artist, fileName: t.s.fileName })));

    let bookId = null, unsaved = 0, added = 0;
    unsavedPdfs.current = 0;
    const save = async ({ s, pdf, chart, asText, page }) => {
      if (book && !bookId) bookId = await makeBook(book, file.name);
      const metadata = { title: s.title };
      if (s.artist) metadata.artist = s.artist;
      if (s.key) metadata.key = s.key;
      const from = { source: { book: s.fileName, page: page || 1 }, ...inBook(bookId) };
      let id;
      if (!pdf) {
        const cho = parseCho(new TextDecoder().decode(s.bytes).replace(/^\uFEFF/, ''));
        const said = Object.fromEntries(Object.entries(cho.metadata).filter(([, v]) => v));
        id = await saveSong({ id: null, metadata: { ...metadata, ...said, title: s.title }, text: cho.text, ...from });
      } else {
        for (const f of ['artist', 'key', 'youtubeUrl']) if (chart?.[f] && !metadata[f]) metadata[f] = chart[f];
        if (asText) {
          if (chart.capo) metadata.capo = chart.capo;
          id = await saveSong({ id: null, ...asSounding({ metadata, text: chart.text }), chordStyle: 'brackets', previewMode: 'brackets', ...from });
        } else {
          id = await savePdfSong(pdf, metadata, from.source, bookId);
        }
      }
      ids.set(sameAs(s), [id]);
      added++;
    };
    const trySave = async (t) => {
      try { await save(t); } catch (e) { console.error(`[${app}]`, t.s.title, e); missed.push(t.s.title); }
    };

    // The set is saved as soon as there is anything in it, and again as each
    // book is settled, so leaving Cue half way loses no more than that book.
    const setIds = new Map();
    const saveSets = async () => {
      for (const set of sets) {
        const songIds = set.songs.flatMap(s => ids.get(sameAs(s)) || []);
        if (songIds.length || setIds.has(set)) setIds.set(set, (await saveSet({ markUsed: false, id: setIds.get(set) || null, name: nameOf(set), songIds })).id);
      }
    };

    const single = [...todo.values()].filter(t => !t.whole), wholes = [...todo.values()].filter(t => t.whole);
    let show = null, split = 0;
    try {
      for (const [i, t] of single.entries()) {
        setSongbook({ fileName: file.name, reading: { done: i, total: single.length, saving: true } });
        await trySave(t);
      }
      setSongbook(null);
      await saveSets();
      for (const [i, t] of wholes.entries()) {
        if (wholes.length > 1) setImportStep({ from: i + 1, to: i + 1, total: wholes.length });
        // A PDF of a few pages that is one song after all comes back 'page',
        // without being asked about. saveImported counts its own unsaved PDFs.
        unsaved += unsavedPdfs.current;
        unsavedPdfs.current = 0;
        const inSet = sets.find(set => set.songs.some(s => sameAs(s) === sameAs(t.s)));
        const r = await askSongbook(new File([t.pdf], t.s.fileName, { type: 'application/pdf' }), null, nameOf(inSet));
        if (r?.done) {
          unsavedPdfs.current = 0;
          split += r.added;
          ids.set(sameAs(t.s), r.ids);
          if (r.show) show = r.show;
        } else {
          await trySave(t);
        }
        await saveSets();
      }
    } finally { setSongbook(null); setImportStep(null); }
    unsaved += unsavedPdfs.current;

    const n = (k) => `${k} song${k === 1 ? '' : 's'}`;
    const quoted = (some) => some.map(set => `“${nameOf(set)}”`).join(', ');
    const made = sets.filter(set => setIds.has(set)), empty = sets.filter(set => !setIds.has(set));
    // Songs the set says it has that weren't found in the file at all.
    const lost = sets.reduce((k, set) => k + Math.max(0, set.declared - set.songs.length), 0);
    alert([
      made.length ? `${app} ${made.length === 1 ? 'set' : 'sets'} imported: ${quoted(made)}.` : !split && `Nothing could be imported from “${file.name}”.`,
      (added || !split) && `${n(added)} added${toBook(bookId, { name: book?.name || books.find(b => b.id === bookId)?.name })}${reused ? `, ${reused} already in your library and reused` : ''}`,
      split && `${n(split)} added from ${wholes.length === 1 ? 'the songbook' : 'the songbooks'}`,
      split && empty.length && `\nNo set was made for ${quoted(empty)}, since no songs were put in it.`,
      missed.length && `\nLeft out, because Cue couldn’t read the file: ${missed.join(', ')}.`,
      unmarked.length && `\nSome or all of the markings couldn’t be brought in on: ${unmarked.join(', ')}.`,
      lost && `\n${n(lost)} in the set couldn’t be found in the file.`,
      unsaved && `\n${n(unsaved)} couldn’t be stored on this device, and will lose the PDF when Cue reloads.`,
    ].filter(Boolean).join('\n'));
    return show;
  }

  const makeBook = saveBookChoice;
  const inBook = (bookId) => (bookId ? { bookId, mine: false } : {});
  const toBook = (bookId, book) => (bookId ? ` to the book “${book.name}”` : '');

  function handleImport() {
    pickFiles(async (picked) => {
      // A ZIP of songs is opened first, and its songs go in as if picked themselves.
      const { files: unzipped, zips, notes } = await openZips(picked);
      // A score from forScore is a PDF once its markings are printed on it.
      const { files, notes: scoreNotes } = await openScores(unzipped, (fileName, done, total) => setSongbook({ fileName, reading: { done, total } }));
      setSongbook(null);
      notes.push(...scoreNotes);
      let lastImportedSong = null;

      // The song fields a BUNDLE (.json song/set file) carries. Deliberately not
      // a blind spread: id, createdAt/updatedAt and copiedFrom are re-derived
      // here, because someone else's file must not backdate a song in your
      // library or forge a link to a shared original. Everything that describes
      // the song itself does travel — including `type`/`pdf`, whose absence used
      // to turn an imported PDF song into an empty text song.
      const bundleSongFields = (s) => ({
        metadata: s.metadata, text: s.text,
        chordStyle: s.chordStyle, previewMode: s.previewMode, diagramScale: s.diagramScale,
        chordPrefs: s.chordPrefs, displayKey: s.displayKey,
        type: s.type, pdf: s.pdf, pedalActive: s.pedalActive,
        fullPage: s.fullPage, embed: s.embed, condensed: s.condensed, pdfRotate: s.pdfRotate, pdfPageTurns: s.pdfPageTurns, pdfStops: s.pdfStops,
      });

      // Restore a bundle's embedded PDF bytes (version 2+ song/set .json files
      // carry them as base64 under `pdfs`, keyed by the id INSIDE the file).
      // `idMap` maps that id to the id the song was actually saved as here, and
      // only holds songs this import created or deliberately overwrote — a song
      // skipped as a duplicate must keep the bytes it already has.
      const restoreBundlePdfs = async (pdfs, idMap) => {
        if (!pdfs) return;
        for (const [oldId, b64] of Object.entries(pdfs)) {
          const target = idMap[oldId];
          if (target) await restorePdfBackup(target, b64);
        }
      };

      // Ink in a song or set file ("Include my ink"). A song this import made
      // takes it; one already here takes it only when it has none of its own and
      // is the same sheet, so a marked-up set reaches a band that has the songs.
      // Returns the lines for the message at the end.
      const bringInk = async (data, made, reused = {}) => {
        const theirs = new Map((data.songs || [data.song]).map(s => [s.id, s]));
        const { inked, left } = await importInk(data.annotations, { made, reused, fits: async (oldId, song) => {
          if (!sameSheet(theirs.get(oldId) || {}, song)) return false;
          return song.type !== 'pdf' || (await collectPdfBackups([song]))[song.id] === data.pdfs?.[oldId];
        } });
        const n = (k) => `${k} song${k === 1 ? '' : 's'}`;
        return `${inked ? `\nInk added to ${n(inked)}.` : ''}${left ? `\nInk for ${n(left)} was left out: you have your own ink there, or a different version of the song.` : ''}`;
      };

      // Where to take you afterwards, when a songbook's "Show them" was pressed.
      let showAfter = null;
      const isPdf = (f) => f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
      const pdfFiles = files.filter(isPdf);
      if (pdfFiles.length > 1) showAfter = (await importPdfBatch(pdfFiles))?.show || null;

      // Several song files (.cho / .txt) at once are a group of songs, asked
      // about as a book like any other; each still asks about its own duplicate.
      // Out of a ZIP there can be hundreds, so there it is asked once for all of
      // them, as it is for a songs .json.
      const textFiles = files.filter(f => !isPdf(f) && !/\.(json|html?|ms[fsb]|4s[scb])$/i.test(f.name) && !isOnSongBackup(f.name) && !isSongbookPro(f.name));
      let textBookId = null, textCancelled = false;
      let textBook = null, textMode = null, textAdded = 0, textSkipped = 0;
      if (textFiles.length > 1) {
        const { mode, book } = await askSetsImportMode(`Import ${textFiles.length} songs`, zips.length === 1 ? bookName(zips[0].replace(/\.zip$/i, '')) : 'Imported songs', zips.length > 0);
        textCancelled = mode === 'cancel';
        textMode = mode;
        textBook = book;
        if (book && !textCancelled) textBookId = await makeBook(book);
      }

      for (const file of files) {
        // PDF lead sheet → a 'pdf' song with the raw bytes stored locally (Stage
        // 1a: local-only, nothing uploads it). Branch BEFORE reading as text.
        if (isPdf(file)) {
          if (pdfFiles.length > 1) continue;      // the batch above took them
          const book = await askSongbook(file);
          if (book?.show) showAfter = book.show;
          if (book !== 'page') continue;
          const sheet = await importSheet(file);
          if (sheet?.show) showAfter = sheet.show;
          else if (sheet) lastImportedSong = sheet;
          continue;
        }

        if (isMsf(file.name)) { showAfter = (await importAppSet(file, 'MobileSheets', readMsf)) || showAfter; continue; }
        if (isForScoreSet(file.name)) { showAfter = (await importAppSet(file, 'forScore', readForScoreSet)) || showAfter; continue; }
        if (isOtherForScore(file.name)) {
          alert(`“${file.name}” is a forScore backup, which Cue can’t read. In forScore, share the setlist (.4ss) or the score (.4sc) instead, and import that.`);
          continue;
        }
        if (isOtherMobileSheets(file.name)) {
          // Picked along with its .msf, which has everything it has.
          if (!files.some(f => isMsf(f.name))) alert(`“${file.name}” doesn’t have the songs in a form Cue can use. In MobileSheets, export the set list as an .msf file, which has the songs in it, and import that.`);
          continue;
        }

        if (isOnSongBackup(file.name)) {
          let library;
          try { library = readOnSongBackup(new Uint8Array(await file.arrayBuffer())); } catch (e) {
            console.error('[onsong]', e);
            alert(`Cue couldn’t find an OnSong library in “${file.name}”.`);
            continue;
          }
          await importOnSong(file, library, true);
          continue;
        }

        if (isSongbookPro(file.name)) {
          let library;
          try { library = readSongbookPro(await file.arrayBuffer(), bookName(file.name.replace(/\.sbp(?:backup)?$/i, ''))); } catch (e) {
            console.error('[songbookpro]', e);
            alert(`Cue couldn’t find a SongbookPro library in “${file.name}”.`);
            continue;
          }
          // One set shared, and nothing else in the file: there is nothing to choose from.
          await importOnSong(file, library, !isOneSet(library), 'SongbookPro', 'songbookpro');
          continue;
        }

        const content = await file.text();
        // No chart has one of these in it. It is some other kind of file, and would open as gibberish.
        if (content.includes('\0')) { alert(`“${file.name}” isn’t a song Cue can read.`); continue; }
        const onSong = isOnSong(file.name) ? readOnSongText(content) : null;
        if (onSong?.length > 1) {
          await importOnSong(file, onSongSet(onSong, bookName(file.name.replace(/\.onsong$/i, ''))), false);
          continue;
        }

        if (file.name.toLowerCase().endsWith('.json')) {
          let data;
          try { data = JSON.parse(content); } catch { alert(`Invalid JSON: ${file.name}`); continue; }

          // A file from a NEWER Cue can carry things this one would quietly
          // drop — books, a turned PDF — so ask for the update first
          // (appVersion.js). Updating is a reload while online.
          if (isNewerVersion(data?.appVersion, APP_VERSION)) {
            alert(`“${file.name}” was made by Cue ${data.appVersion}, and this is Cue ${APP_VERSION}. Importing it here could lose parts of it.\n\nUpdate Cue first: open it while connected to the internet, and tap Update Cue if it asks. Then import the file again.`);
            continue;
          }

          if (data.type === 'cue-setlist' && data.setlist) data = { ...data, type: 'cue-set', set: data.setlist };

          if (data.type === 'cue-song' && data.song) {
            const incomingTitle = data.song.metadata?.title;
            const existing = songs.find(s => normalizeTitle(s.metadata?.title) === normalizeTitle(incomingTitle));
            let importId = null;
            const replaceInk = new Set();
            if (existing) {
              const bothInked = !!data.annotations?.length && (await inkFor([existing])).length > 0;
              const choice = await askConflict(incomingTitle || 'Untitled', bothInked);
              if (choice === 'cancel') continue;
              if (choice === 'overwrite' || choice === 'overwrite-ink') importId = existing.id;
              if (choice === 'overwrite-ink') replaceInk.add(existing.id);
            }
            const id = await saveSong({ ...bundleSongFields(data.song), id: importId });
            await restoreBundlePdfs(data.pdfs, { [data.song.id]: id });
            await importInk(data.annotations, { made: { [data.song.id]: id }, replace: replaceInk });
            lastImportedSong = { ...data.song, id };

          } else if (data.type === 'cue-set' && data.set && data.songs) {
            // THE ONE IMPORT PATH WITH NO DUPLICATE HANDLING AT ALL. It made a
            // second copy of every song already in the library, without asking and
            // without saying so afterwards — import a set of songs you already
            // have and you silently doubled them.
            //
            // The old comment here ("remap IDs — skip per-song conflict prompts")
            // was right that a per-SONG prompt is wrong for a set, which can hold
            // dozens. The answer is the batch prompt the multi-set and songs-only
            // bundles already use, not no prompt.
            const { mode, book } = await askSetsImportMode('Import set', data.set.name || bookName(file.name.replace(/\.json$/i, '')));
            if (mode === 'cancel') continue;
            const bookId = book ? await makeBook(book) : null;
            const existingByTitle = new Map(songs.map(s => [normalizeTitle(s.metadata?.title), s]));
            const idMap  = {};
            const pdfMap = {};   // created songs only — a reused song keeps its own PDF
            const reusedSongs = {};
            let added = 0, reused = 0;
            for (const s of data.songs) {
              const existing = existingByTitle.get(normalizeTitle(s.metadata?.title));
              if (mode === 'skip' && existing) {
                // The SET points at your copy, so skipping leaves no holes in it.
                idMap[s.id] = existing.id;
                reusedSongs[s.id] = existing;
                reused++;
              } else {
                const newId = await saveSong({ ...bundleSongFields(s), id: null, ...inBook(bookId) });
                idMap[s.id] = newId;
                pdfMap[s.id] = newId;
                added++;
              }
            }
            await restoreBundlePdfs(data.pdfs, pdfMap);
            const inkNote = await bringInk(data, pdfMap, reusedSongs);
            await saveSet({
              markUsed: false,
              id: null,
              name: data.set.name,
              songIds: data.set.songIds.map(id => idMap[id]).filter(Boolean),
              sortMode: data.set.sortMode || 'custom',
            });
            // Tagged block when the file has one (every instrument's shapes and
            // hidden built-ins); the flat ukulele-only array otherwise, which is
            // what every file written before this carries.
            if (!restoreChordLibraries(data) && Array.isArray(data.customChords) && data.customChords.length > 0) {
              mergeCustomChords(data.customChords);
            }
            alert(`Set imported: “${data.set.name}”.\n${added} song${added === 1 ? '' : 's'} added${toBook(bookId, book)}${reused ? `, ${reused} already in your library and reused` : ''}${inkNote}`);

          } else if (data.type === 'cue-songs' && Array.isArray(data.songs)) {
            // Songs-only bundle, written by the Library panel's Export button.
            // Same duplicate prompt as a multi-set import — a bundle can hold
            // dozens of songs, so one decision covers the batch rather than
            // prompting per song.
            const { mode, book } = await askSetsImportMode('Import songs', bookName(file.name.replace(/\.json$/i, '')));
            if (mode === 'cancel') continue;
            const bookId = book ? await makeBook(book) : null;
            const existingByTitle = new Map(songs.map(s => [normalizeTitle(s.metadata?.title), s]));
            let added = 0, skipped = 0;
            const idMap = {};
            const skippedSongs = {};
            for (const s of data.songs) {
              const existing = existingByTitle.get(normalizeTitle(s.metadata?.title));
              if (mode === 'skip' && existing) { skippedSongs[s.id] = existing; skipped++; continue; }
              idMap[s.id] = await saveSong({ ...bundleSongFields(s), id: null, ...inBook(bookId) });
              added++;
            }
            await restoreBundlePdfs(data.pdfs, idMap);
            const inkNote = await bringInk(data, idMap, skippedSongs);
            // Tagged block when the file has one (every instrument's shapes and
            // hidden built-ins); the flat ukulele-only array otherwise, which is
            // what every file written before this carries.
            if (!restoreChordLibraries(data) && Array.isArray(data.customChords) && data.customChords.length > 0) {
              mergeCustomChords(data.customChords);
            }
            alert(`Songs imported.\n${added} added${toBook(bookId, book)}${skipped ? `, ${skipped} skipped (already in library)` : ''}${inkNote}`);

          } else if (data.type === 'cue-sets' && data.sets && data.songs) {
            const { mode, book } = await askSetsImportMode('Import sets', bookName(file.name.replace(/\.json$/i, '')));
            if (mode === 'cancel') continue;
            const bookId = book ? await makeBook(book) : null;
            // Build a lookup of existing songs by normalized title for duplicate detection
            const existingByTitle = new Map(songs.map(s => [normalizeTitle(s.metadata?.title), s]));
            const idMap = {};
            const pdfMap = {}; // only songs this import created — a skipped duplicate keeps its own PDF
            const reusedSongs = {};
            let added = 0, reused = 0;
            for (const s of data.songs) {
              const existing = existingByTitle.get(normalizeTitle(s.metadata?.title));
              if (mode === 'skip' && existing) {
                idMap[s.id] = existing.id;
                reusedSongs[s.id] = existing;
                reused++;
              } else {
                const newId = await saveSong({ ...bundleSongFields(s), id: null, ...inBook(bookId) });
                idMap[s.id] = newId;
                pdfMap[s.id] = newId;
                added++;
              }
            }
            await restoreBundlePdfs(data.pdfs, pdfMap);
            const inkNote = await bringInk(data, pdfMap, reusedSongs);
            for (const set of data.sets) {
              await saveSet({
                markUsed: false,
                id: null,
                name: set.name,
                songIds: set.songIds.map(id => idMap[id]).filter(Boolean),
                sortMode: set.sortMode || 'custom',
              });
            }
            // Tagged block when the file has one (every instrument's shapes and
            // hidden built-ins); the flat ukulele-only array otherwise, which is
            // what every file written before this carries.
            if (!restoreChordLibraries(data) && Array.isArray(data.customChords) && data.customChords.length > 0) {
              mergeCustomChords(data.customChords);
            }
            // This path asked what to do and then never said what it did.
            alert(`Sets imported.\n${data.sets.length} set${data.sets.length === 1 ? '' : 's'}, ${added} song${added === 1 ? '' : 's'} added${toBook(bookId, book)}${reused ? `, ${reused} already in your library and reused` : ''}${inkNote}`);

          } else if (data.type === 'cue-backup' && data.songs && data.sets) {
            const mode = await askBackupMode();
            if (mode === 'cancel') continue;

            if (mode === 'replace') {
              let inked = 0;
              await replacing(async () => {
              await clearLibrary();
              // Preserve original UUIDs and timestamps from the backup.
              // Build an idMap for the rare case of old files where a song has no id.
              const idMap = {};
              for (const s of data.songs) {
                // Spread the whole song so type / pdf / fullPage / pedalActive
                // survive the round-trip (a subset copy silently degraded PDFs).
                const savedId = await saveSong({ ...s, id: s.id || null });
                if (s.id) idMap[s.id] = savedId;
              }
              // Restore PDF bytes (base64 in the backup) under the saved ids.
              if (data.pdfs) for (const [oldId, b64] of Object.entries(data.pdfs)) await restorePdfBackup(idMap[oldId] ?? oldId, b64);
              // Books and shelves, as they were (clearLibrary emptied them).
              for (const rec of Array.isArray(data.books) ? data.books : []) await saveBookRecord(rec);
              for (const set of data.sets) {
                const resolvedSongIds = set.songIds.map(id => idMap[id] ?? id).filter(Boolean);
                await saveSet({ markUsed: false, id: set.id || null, name: set.name, songIds: resolvedSongIds, sortMode: set.sortMode || 'custom', createdAt: set.createdAt, updatedAt: set.updatedAt, preserveTimestamps: true });
              }
              inked = await restoreAnnotations(data.annotations, 'replace');
              });
              const shares = restoreSavedShares(data.sharedWithMe);
              // The library is now what that file holds, so it is backed up.
              if (data.exportedAt) noteBackup(data.exportedAt);
              alert(`Backup restored.\n${data.songs.length} song${data.songs.length === 1 ? '' : 's'}, ${data.sets.length} set${data.sets.length === 1 ? '' : 's'}${inked ? `, ink on ${inked} song${inked === 1 ? '' : 's'}` : ''}${shares ? `, ${shares} set${shares === 1 ? '' : 's'} shared with you` : ''}`);
            } else {
              // Merge: keep whichever version of each song/set has the newer updatedAt.
              const [existingSongs, existingSets] = await Promise.all([loadSongs(), loadSets()]);
              const songById = new Map(existingSongs.map(s => [s.id, s]));
              const setById  = new Map(existingSets.map(s => [s.id, s]));

              let songsAdded = 0, songsUpdated = 0, songsSkipped = 0;
              const idMap = {};

              for (const s of data.songs) {
                if (!s.id) {
                  // Old file without UUID — always add as new
                  const newId = await saveSong({ ...s, id: null });
                  idMap[s.id] = newId;
                  songsAdded++;
                  continue;
                }
                const existing = songById.get(s.id);
                if (!existing) {
                  await saveSong({ ...s });
                  idMap[s.id] = s.id;
                  songsAdded++;
                } else {
                  const existingMs = existing.updatedAt ? new Date(existing.updatedAt).getTime() : (existing.savedAt || 0);
                  const incomingMs = s.updatedAt       ? new Date(s.updatedAt).getTime()        : (s.savedAt || 0);
                  if (incomingMs > existingMs) {
                    await saveSong({ ...s });
                    songsUpdated++;
                  } else {
                    songsSkipped++;
                  }
                  idMap[s.id] = s.id;
                }
              }
              // Restore PDF bytes for the songs that came in (base64 in the backup).
              if (data.pdfs) for (const [oldId, b64] of Object.entries(data.pdfs)) await restorePdfBackup(idMap[oldId] ?? oldId, b64);
              // Books and shelves this device hasn't got. One it has keeps its
              // name and shelf here: those are choices made on this device.
              const haveBooks = new Set((await loadBooks()).map(r => r.id));
              for (const rec of Array.isArray(data.books) ? data.books : []) if (rec?.id && !haveBooks.has(rec.id)) await saveBookRecord(rec);

              let setsAdded = 0, setsUpdated = 0, setsSkipped = 0;

              for (const set of data.sets) {
                const resolvedSongIds = set.songIds.map(id => idMap[id] ?? id).filter(Boolean);
                if (!set.id) {
                  await saveSet({ markUsed: false, id: null, name: set.name, songIds: resolvedSongIds, sortMode: set.sortMode || 'custom', createdAt: set.createdAt, updatedAt: set.updatedAt, preserveTimestamps: true });
                  setsAdded++;
                  continue;
                }
                const existing = setById.get(set.id);
                if (!existing) {
                  await saveSet({ markUsed: false, id: set.id, name: set.name, songIds: resolvedSongIds, sortMode: set.sortMode || 'custom', createdAt: set.createdAt, updatedAt: set.updatedAt, preserveTimestamps: true });
                  setsAdded++;
                } else {
                  const existingMs = existing.updatedAt ? new Date(existing.updatedAt).getTime() : (existing.savedAt || 0);
                  const incomingMs = set.updatedAt      ? new Date(set.updatedAt).getTime()       : (set.savedAt || 0);
                  if (incomingMs > existingMs) {
                    await saveSet({ markUsed: false, id: set.id, name: set.name, songIds: resolvedSongIds, sortMode: set.sortMode || 'custom', createdAt: set.createdAt, updatedAt: set.updatedAt, preserveTimestamps: true });
                    setsUpdated++;
                  } else {
                    setsSkipped++;
                  }
                }
              }

              const inked = await restoreAnnotations(data.annotations, 'merge');
              const shares = restoreSavedShares(data.sharedWithMe);

              const parts = [];
              if (data.songs.length)  parts.push(`Songs: ${songsAdded} added, ${songsUpdated} updated, ${songsSkipped} unchanged`);
              if (data.sets.length)   parts.push(`Sets: ${setsAdded} added, ${setsUpdated} updated, ${setsSkipped} unchanged`);
              if (inked)              parts.push(`Ink: on ${inked} song${inked === 1 ? '' : 's'}`);
              if (shares)             parts.push(`Shared with me: ${shares} added`);
              alert(`Backup merged.\n${parts.join('\n')}`);
            }

            const chordsRestored = restoreChordLibraries(data, mode === 'replace' ? 'replace' : 'merge');
            if (!chordsRestored && Array.isArray(data.customChords) && data.customChords.length > 0) {
              if (mode === 'replace') replaceCustomChords(data.customChords);
              else mergeCustomChords(data.customChords);
            }
            // Say so when shapes arrived for an instrument other than ukulele.
            // Those used to travel nowhere at all, so their arrival is the one
            // part of this a restore has never been able to report. Ukulele stays
            // silent, as it always was.
            if (chordsRestored) {
              const note = Object.entries(chordsRestored.customs)
                .filter(([inst, n]) => inst !== 'ukulele_gcea' && n > 0)
                .map(([inst, n]) => `${CHORD_LIBRARIES[inst]?.name || inst}: ${n} chord shape${n === 1 ? '' : 's'}`);
              if (note.length) alert(`Chord shapes restored.\n${note.join('\n')}`);
            }

          } else {
            alert(`Unrecognised Cue file: ${file.name}`);
          }

        } else if (file.name.toLowerCase().endsWith('.html') || file.name.toLowerCase().endsWith('.htm')) {
          alert(`"${file.name}" is an HTML file. Cue no longer imports sets from HTML. Import songs as .cho / .txt or a Cue .json bundle instead.`);
          continue;

        } else {
          // ChordPro text file (.cho, .chopro, .txt, etc.)
          if (textCancelled) continue;
          const { metadata, text, ...rest } = onSong?.length ? onSongToCue(onSong[0]) : parseCho(content);
          // A file that doesn't name its song is named by its file.
          if (!metadata.title) metadata.title = titleFromFileName(file.name);
          const existing = songs.find(s => normalizeTitle(s.metadata?.title) === normalizeTitle(metadata?.title));
          let importId = null;
          if (existing && textMode === 'skip') { textSkipped++; continue; }
          if (existing && textMode !== 'allow') {
            const choice = await askConflict(metadata?.title || 'Untitled');
            if (choice === 'cancel') continue;
            if (choice === 'overwrite') importId = existing.id;
          }
          // A song you chose to overwrite keeps the place it already had.
          const id = await saveSong({ id: importId, metadata, text, ...rest, ...(importId ? {} : inBook(textBookId)) });
          lastImportedSong = { id, metadata, text };
          textAdded++;
        }
      }

      if (zips.length && textFiles.length > 1 && !textCancelled) {
        notes.unshift(`Songs imported.\n${textAdded} added${toBook(textBookId, textBook)}${textSkipped ? `, ${textSkipped} skipped (already in library)` : ''}`);
      }
      if (notes.length) alert(notes.join('\n\n'));

      await refresh();
      // Ink and Shared with me live outside the song list refresh() reloads.
      window.dispatchEvent(new Event('cue:library-restored'));
      setEditorAnnotStamp(s => s + 1);

      // "Show them": the Library opens the new set, or lists newest first.
      if (showAfter) window.dispatchEvent(new CustomEvent('cue:show-imported', { detail: showAfter }));

      if (files.length === 1 && lastImportedSong) {
        setActiveSong(lastImportedSong);
        setView('editor');
      }
    });
  }

  function handleEditFromSetlist(song, idx, allSongs) {
    setSetlistContext({ songs: allSongs, idx });
    setLibraryContext(null);
    setEditorKey(k => k + 1);
    setActiveSong(song);
    setView('editor');
  }

  function handleSetlistNavigate(newIdx) {
    if (!setlistContext) return;
    const newSong = setlistContext.songs[newIdx];
    if (!newSong) return;
    setSetlistContext(c => ({ ...c, idx: newIdx }));
    // If editing mid-performance, keep "Return to Performance" on the song now
    // being edited (no-op for a plain setlist edit, where there's nothing to return to).
    setReturnToPresenting(r => (r ? { ...r, startIndex: newIdx } : r));
    setEditorKey(k => k + 1);
    setActiveSong(newSong);
    sessionStorage.setItem('cue:setlist_selected_id', newSong.id);
  }

  function handleOpenFromLibrary(song, idx, sortedSongs) {
    setLibraryContext({ songs: sortedSongs, idx });
    setSetlistContext(null);
    setEditorKey(k => k + 1);
    setActiveSong(song);
    sessionStorage.removeItem('cue:lib_highlighted_id');
    setView('editor');
  }

  function handleLibraryNavigate(newIdx) {
    if (!libraryContext) return;
    const newSong = libraryContext.songs[newIdx];
    if (!newSong) return;
    setLibraryContext(c => ({ ...c, idx: newIdx }));
    setEditorKey(k => k + 1);
    setActiveSong(newSong);
  }

  function handleEditFromPresentation(currentSong, currentIndex) {
    setReturnToPresenting({ songs: presenting.songs, startIndex: currentIndex, setId: presenting.setId });
    // Give the editor the presented set so its Prev/Next buttons navigate it —
    // lets you edit the other songs in the set without leaving the editor.
    setSetlistContext({ songs: presenting.songs, idx: currentIndex });
    setLibraryContext(null);
    setPresenting(null);
    // Remount the editor, exactly as every other route into it does. EditorView
    // reads `song` only in its useState initialisers, so a still-mounted editor
    // keeps whatever song it first opened with: Present -> Edit -> back -> skip
    // ahead in the set -> Edit landed you on the earlier song, silently, with
    // that song's text ready to be saved over.
    setEditorKey(k => k + 1);
    setActiveSong(currentSong);
    setEditorAnnotStamp(s => s + 1); // re-check annotations for the newly opened song
    setView('editor');
  }

  // Present mode's Save-speed control bakes the chosen scroll pace into the
  // song's stored duration. Update the in-memory presented copy immediately (so
  // the new base rate takes effect without a jump), then persist by merging into
  // the stored record — loading the full record first so no other field is lost,
  // since saveSong replaces the whole entry.
  async function handleSavePresentDuration(songId, duration) {
    setPresenting(p => p && {
      ...p,
      songs: p.songs.map(s =>
        s.id === songId ? { ...s, metadata: { ...s.metadata, duration } } : s
      ),
    });
    const stored = (await loadSongs()).find(s => s.id === songId);
    if (stored) {
      await saveSong({ ...stored, metadata: { ...stored.metadata, duration } });
    }
    // The editor Present was opened from is still open behind it: tell it, or
    // its next Save puts the old duration back.
    editorApiRef.current?.takeFromPresent?.(songId, { duration });
  }

  // Persist a live per-song Full Page change from Present's Tools, and reflect it
  // in the presenting set so the current view switches scroll/page immediately.
  async function handleSetFullPage(songId, fullPage) {
    setPresenting(p => p && {
      ...p,
      songs: p.songs.map(s => (s.id === songId ? { ...s, fullPage } : s)),
    });
    const stored = (await loadSongs()).find(s => s.id === songId);
    if (stored) await saveSong({ ...stored, fullPage });
    editorApiRef.current?.takeFromPresent?.(songId, { fullPage }); // as for the duration, above
  }

  function handleReturnToPresentation(updatedSong) {
    if (!returnToPresenting) return;
    const updatedSongs = returnToPresenting.songs.map(s =>
      s.id === updatedSong.id ? updatedSong : s
    );
    setPresenting({ songs: updatedSongs, startIndex: returnToPresenting.startIndex, setId: returnToPresenting.setId });
    setReturnToPresenting(null);
  }

  // Songs deleted together go one after another, then any book they leave
  // empty goes with them, once.
  async function handleDeleteSongs(ids) {
    for (const id of ids) {
      await deleteSong(id);
      await removeSongFromAllSets(id);
    }
    await dropEmptyBooks().catch(() => {});
    refresh();
  }

  if (loading) {
    return (
      <div className="min-h-dvh flex items-center justify-center bg-gray-950">
        <p className="text-sm text-gray-500">Loading your library…</p>
      </div>
    );
  }

  return (
    <>
      {view === 'library' && (
        <LibraryView
          songs={songs}
          sets={sets}
          books={books}
          onNewSong={() => { setActiveSong(null); setSetlistContext(null); setLibraryContext(null); setView('editor'); }}
          onOpenSong={song => { setActiveSong(song); setSetlistContext(null); setLibraryContext(null); setView('editor'); }}
          onOpenSongFromList={handleOpenFromLibrary}
          onImport={handleImport}
          onRefresh={refresh}
          onDeleteSongs={handleDeleteSongs}
          onPresent={(presentSongs, idx = 0, opts) => { if (presentSongs?.length) { setPresentEntryView('library'); setPresenting({ songs: presentSongs, startIndex: idx, setId: opts?.setId }); } }}
          onEditSong={handleEditFromSetlist}
          presenting={!!presenting}
        />
      )}
      {view === 'editor' && (
        <EditorView
          key={editorKey}
          song={activeSong}
          editorApi={editorApiRef}
          annotationStamp={editorAnnotStamp}
          onBack={() => { refresh(); setReturnToPresenting(null); setSetlistContext(null); setLibraryContext(null); setView('library'); }}
          onSaved={savedSong => {
            clearDraft();
            const id = savedSong?.id ?? savedSong;
            setActiveSong(s => ({ ...s, id }));
            refresh();
            if (savedSong && typeof savedSong === 'object') {
              setSetlistContext(c => c ? { ...c, songs: c.songs.map(s => s.id === id ? savedSong : s) } : c);
              setLibraryContext(c => c ? { ...c, songs: c.songs.map(s => s.id === id ? savedSong : s) } : c);
            }
          }}
          onPresent={(presentSongs, idx = 0) => { if (presentSongs?.length) { setPresentEntryView('editor'); setPresenting({ songs: presentSongs, startIndex: idx }); } }}
          onReturn={returnToPresenting ? handleReturnToPresentation : undefined}
          setlistSongs={setlistContext?.songs ?? libraryContext?.songs}
          setlistIdx={setlistContext?.idx ?? libraryContext?.idx}
          onSetlistNavigate={setlistContext ? handleSetlistNavigate : libraryContext ? handleLibraryNavigate : undefined}
        />
      )}
      {presenting && (
        <PresentationView
          songs={presenting.songs}
          startIndex={presenting.startIndex}
          onExit={() => {
            setPresenting(null);
            setReturnToPresenting(null);
            const dest = presentEntryView || 'library';
            setPresentEntryView(null);
            if (dest === 'library') refresh();
            if (dest === 'editor') setEditorAnnotStamp(s => s + 1);
            setView(dest);
          }}
          onEdit={handleEditFromPresentation}
          onSaveDuration={handleSavePresentDuration}
          onSetFullPage={handleSetFullPage}
          onNavigate={song => sessionStorage.setItem('cue:setlist_selected_id', song.id)}
          // Only a published set can have a band following it (Howard, 2026-12-31).
          band={isPublishedSet(presenting.setId) ? { setId: presenting.setId, role: 'lead' } : null}
        />
      )}

      {/* Floating "Update Cue" — only when a new worker is waiting and we're not
          presenting, so it never appears over the performance surface. */}
      {updateAvailable && !dismissed && !presenting && (
        <UpdateButton
          onApply={applyUpdate}
          onDismiss={dismissUpdate}
          getDirty={() => !!editorApiRef.current?.isDirty}
          onSave={() => editorApiRef.current?.save?.()}
        />
      )}

      {!presenting && view === 'library' && <DriveChoice dark={dark} />}

      {/* Backup restore dialog */}
      {backupDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className={`relative w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
            <CornerClose dark={dark} onClick={() => { backupDialog.resolve('cancel'); setBackupDialog(null); }} />
            <div className="flex flex-col gap-1 pr-7">
              <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Restore backup</h2>
              <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>How would you like to import this backup?</p>
            </div>
            <div className="flex flex-col gap-2">
              <button
                onClick={() => { backupDialog.resolve('replace'); setBackupDialog(null); }}
                className="w-full py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors"
              >
                Replace library
              </button>
              <p className={`text-xs text-center -mt-1 mb-1 ${dark ? 'text-gray-600' : 'text-gray-400'}`}>Clears all current songs &amp; sets, then loads the backup</p>
              <button
                onClick={() => { backupDialog.resolve('merge'); setBackupDialog(null); }}
                className={`w-full py-2 text-sm font-medium rounded-xl transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}
              >
                Merge into library
              </button>
              <p className={`text-xs text-center -mt-1 mb-1 ${dark ? 'text-gray-600' : 'text-gray-400'}`}>Adds backup songs &amp; sets alongside what you already have</p>
            </div>
          </div>
        </div>
      )}

      {/* Bulk import dialog: keep as a book, and what to do with duplicates */}
      {onSongDialog && (
        <OnSongDialog dark={dark} from={onSongDialog.from} fileName={onSongDialog.fileName} library={onSongDialog.library} setNames={onSongDialog.setNames} records={books}
          onImport={onSongDialog.resolve} onCancel={() => onSongDialog.resolve(null)} />
      )}
      {setsImportDialog && (() => {
        const answer = (mode) => { setsImportDialog.resolve({ mode, book: mode === 'cancel' ? null : bookChoice(setsImportDialog.book) }); setSetsImportDialog(null); };
        const hint = `text-xs text-center -mt-1 mb-1 ${dark ? 'text-gray-600' : 'text-gray-400'}`;
        const secondary = `w-full py-2 text-sm font-medium rounded-xl transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`;
        const primary = 'w-full py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors';
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center">
            <div className={`relative w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
              <CornerClose dark={dark} onClick={() => answer('cancel')} />
              <h2 className={`text-base font-semibold pr-7 ${dark ? 'text-white' : 'text-gray-900'}`}>{setsImportDialog.title ?? 'Import sets'}</h2>
              <div className="flex flex-col gap-1">
                <BookChoice dark={dark} records={books} value={setsImportDialog.book} onChange={(book) => setSetsImportDialog(d => ({ ...d, book }))} />
                <p className={`text-xs ${dark ? 'text-gray-500' : 'text-gray-400'}`}>
                  {setsImportDialog.book.on
                    ? 'They stay out of My songs until you put one in a set of your own, ink it, or add it to My songs.'
                    : 'They go straight into My songs.'}
                </p>
              </div>
              {setsImportDialog.duplicates ? (
                <div className="flex flex-col gap-2">
                  <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>What should happen if a song in this file already exists in your library?</p>
                  <button onClick={() => answer('skip')} className={primary}>Skip duplicates</button>
                  <p className={hint}>Songs already in your library are reused; no duplicates created</p>
                  <button onClick={() => answer('allow')} className={secondary}>Allow duplicates</button>
                  <p className={hint}>All songs imported as new entries alongside existing ones</p>
                </div>
              ) : (
                <button onClick={() => answer('import')} className={primary}>Import</button>
              )}
            </div>
          </div>
        );
      })()}

      {/* Import conflict dialog */}
      {songbook?.picker && (
        <PagePicker
          dark={dark}
          fileName={songbook.fileName}
          file={songbook.picker.file}
          start={songbook.picker.start}
          records={books}
          step={importStep}
          onStop={() => { stopImport.current = true; songbook.resolve('cancel'); }}
          intoSet={songbook.intoSet}
          onAccept={(songs, setName, book, addToSet) => songbook.resolve({ songs, setName, book, addToSet })}
          kept={songbook.picker.kept}
          onBack={songbook.picker.noBack ? null : (kept) => songbook.resolve({ back: kept })}
          onCancel={() => songbook.resolve('cancel')}
        />
      )}
      {sheetOffer && (
        <SheetChartDialog
          dark={dark}
          fileName={sheetOffer.fileName}
          chart={sheetOffer.chart}
          title={sheetOffer.title}
          records={books}
          bookId={sheetOffer.bookId}
          step={importStep}
          onStop={() => { stopImport.current = true; sheetOffer.resolve('cancel'); }}
          key={sheetOffer.id}
          rest={sheetOffer.rest}
          onText={(book, all) => sheetOffer.resolve({ how: 'text', book, all })}
          onPage={(book, all) => sheetOffer.resolve({ how: 'page', book, all })}
          onCancel={() => sheetOffer.resolve('cancel')}
        />
      )}
      {songbook && !songbook.picker && (
        <SongbookDialog
          key={`${songbook.fileName}:${songbook.outcome ? 'done' : songbook.report ? 'report' : 'reading'}`}
          dark={dark}
          batch={!!songbook.batch}
          fileName={songbook.fileName}
          reading={songbook.reading}
          report={songbook.report}
          songs={songbook.songs}
          outcome={songbook.outcome}
          already={songbook.already}
          kept={songbook.kept}
          records={books}
          step={importStep}
          onStop={() => { stopImport.current = true; if (songbook.resolve) songbook.resolve('cancel'); else songbook.abort?.(); }}
          intoSet={songbook.intoSet}
          onImport={(picked, setName, titles, asCharts, book, addToSet) => songbook.resolve({ picked, setName, titles, asCharts, book, addToSet })}
          onKeepAsPage={songbook.book ? () => songbook.resolve('page') : null}
          onPick={songbook.book ? (kept) => songbook.resolve({ pick: kept }) : null}
          onCancel={songbook.resolve ? () => songbook.resolve('cancel') : songbook.abort}
          onShow={() => songbook.resolve('show')}
          onDone={() => songbook.resolve('done')}
        />
      )}
      {conflictDialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
            <div className="flex flex-col gap-1">
              <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Song already exists</h2>
              <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                <span className={`font-medium ${dark ? 'text-gray-200' : 'text-gray-700'}`}>"{conflictDialog.title}"</span> is already in your library.
              </p>
            </div>
            {conflictDialog.inked && (
              <label className={`flex items-start gap-2.5 text-sm select-none cursor-pointer ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
                <input type="checkbox" className="mt-0.5 w-4 h-4 accent-indigo-600" checked={conflictDialog.theirInk}
                  onChange={e => setConflictDialog(c => ({ ...c, theirInk: e.target.checked }))} />
                <span>If I overwrite, replace my ink with the ink in the file. Unticked, my ink stays.</span>
              </label>
            )}
            <div className="flex flex-col gap-2">
              <button
                onClick={() => { conflictDialog.resolve(conflictDialog.theirInk ? 'overwrite-ink' : 'overwrite'); setConflictDialog(null); }}
                className="w-full py-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-xl transition-colors"
              >
                Overwrite existing
              </button>
              <button
                onClick={() => { conflictDialog.resolve('duplicate'); setConflictDialog(null); }}
                className={`w-full py-2 text-sm font-medium rounded-xl transition-colors ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`}
              >
                Import as duplicate
              </button>
              <button
                onClick={() => { conflictDialog.resolve('cancel'); setConflictDialog(null); }}
                className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}
              >
                Skip this file
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
