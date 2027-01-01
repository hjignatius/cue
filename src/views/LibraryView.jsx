import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { Search, XCircle, Plus, Upload, Trash2, Merge, ChevronRight, Music, Download, GripVertical, Pencil, DownloadCloud, Link2, Settings, Archive, SquarePen, Tv, Copy, UploadCloud, CloudOff, Share, ListPlus, Sparkles, Loader2, Library, FileStack, FileText, Scissors, ArrowDownAZ, Columns2, QrCode as QrCodeIcon, ScanQrCode, UserPlus, UserMinus, BookPlus, PlayCircle, ListMusic, PenLine, GraduationCap, BookOpen } from 'lucide-react';
import { CloseCircle } from '../components/CornerClose.jsx';
import { hasApiKey, suggestSetOrder, estimateSetTime, suggestSongsToLearn, findDuplicateSongs, suggestSongsForSet, escalatedTierLabel } from '../lib/ai.js';
import { AiCaution, AiProgress } from '../components/AiCaution.jsx';
import { stageProgress, advanceStage } from '../utils/aiStage.js';
import { useAiAbort } from '../hooks/useAiAbort.js';
import { duplicateGroups } from '../utils/contentHash.js';
import SongCompare from '../components/SongCompare.jsx';
import PullSpinner from '../components/PullSpinner.jsx';
import LongList from '../components/LongList.jsx';

// Progress wording per AI tool. Only the words live here — the weights are in
// utils/aiStage.js, so no two bars can disagree about what a search or a written
// item is worth.
const ORDER_STAGE   = { idleLabel: 'Ordering the set…',        writeLabel: 'Placing the songs…',     unit: 'song' };
const TIME_STAGE    = { idleLabel: 'Working out the timing…',  writeLabel: 'Adding it up…',          unit: 'step' };
const SUGGEST_STAGE = { idleLabel: 'Finding songs…',           writeLabel: 'Picking songs…',         unit: 'song' };
import { saveSong, saveSet, deleteSet, newestLocalAt, reidSong, loadSongs, loadSets, loadPdfBlob, savePdfBlob, setPdfUploaded, saveBookRecord, removeBook, removeShelf, mergeBooks, setSongMine, putSongsInBooks, dropEmptyBooks } from '../utils/storage.js';
import { uploadPdfBlob } from '../lib/pdfSync.js';
import RoundButton, { ROUND_FILL_NIGHT, ROUND_FILL_DAY_CHROME, ROUND_FILL_ACTIVE, ROUND_FILL_DANGER, ROUND_SIZE_ACTION, ROUND_SIZE_COMPACT, ROUND_DISABLED_NIGHT } from '../components/RoundButton.jsx';
import { loadAnnotatedSongIds, flushAllAnnotationQueues } from '../utils/annotations.js';
import { forgetShareState } from '../utils/storage.js';
import { isEditedCopy, matchLibrarySong } from '../utils/contentHash.js';
import { loadSavedShares, persistSavedShares } from '../utils/sharedBookmarks.js';
import { exportCho, exportSongJson, exportSongsZip, exportSongsJson, exportSetsJson, exportSetJson, exportSetText, exportBackup, customChordsForSong, shareSongsJson, shareSetsJson, canShareFiles } from '../utils/fileIO.js';
import { exportSetToPdf, exportSetsToPdf, exportToPdf } from '../utils/pdfExport.js';
import { openManualPDF } from '../utils/manualExport.js';
import { DndContext, MouseSensor, TouchSensor, useSensor, useSensors, closestCenter } from '@dnd-kit/core';
import { SortableContext, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { useNavigate } from 'react-router-dom';
import { usePrefs } from '../context/PrefsContext.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import WelcomeDialog from '../components/WelcomeDialog.jsx';
import PublishSetDialog from '../components/PublishSetDialog.jsx';
import SettingsPanel from '../components/SettingsPanel.jsx';
import ShareSetDialog from '../components/ShareSetDialog.jsx';
import GetCueDialog from '../components/GetCueDialog.jsx';
import VideosDialog from '../components/VideosDialog.jsx';
import PassOnSetDialog from '../components/PassOnSetDialog.jsx';
import QrScanDialog from '../components/QrScanDialog.jsx';
import { tokenFromShareInput } from '../utils/shareLink.js';
import PullSetDialog from '../components/PullSetDialog.jsx';
import { unpublishSet, publishSet, ownedSongIds, cloudSetRollups, describeCloudError } from '../lib/cloud.js';
import { usePullToRefresh } from '../hooks/usePullToRefresh.js';
import BackupMenu from '../components/BackupMenu.jsx';
import BackupReminder from '../components/BackupReminder.jsx';
import { DriveLine, DriveOffer } from '../components/DriveBackup.jsx';
import { useIsPhonePortrait, usePortraitPanels, useTabletPortrait } from '../hooks/useIsPhonePortrait.js';
import { shouldStack } from '../utils/libraryLayout.js';
import { useAutoHideOnScroll } from '../hooks/useAutoHideOnScroll.js';
import SegmentedControl, { PILL_PAD, PILL_BOTTOM, PILL_CLEARANCE } from '../components/SegmentedControl.jsx';
import { useIsNarrow } from '../hooks/useIsNarrow.js';
import AiRetryLink from '../components/AiRetryLink.jsx';
import SongSuggestionsDialog from '../components/SongSuggestionsDialog.jsx';
import RecommendSetDialog from '../components/RecommendSetDialog.jsx';
import WriteSongDialog from '../components/WriteSongDialog.jsx';
import RowMenu from '../components/RowMenu.jsx';
import { dismissOnOutside } from '../utils/overlayDismiss.js';
import { mergedSongIds, mergeCounts } from '../utils/mergeSets.js';
import BooksMenu from '../components/BooksMenu.jsx';
import BookDialog from '../components/BookDialog.jsx';
import AddToBookDialog from '../components/AddToBookDialog.jsx';
import { songsInView, booksOf, isMine, normalizeView, MY_SONGS, selectionBook, wholeBookDelete, viewName, removeFromBookPlan } from '../utils/books.js';
import { shortDuration } from '../utils/duration.js';
import { IMPORTING_VIDEO } from '../utils/videoLink.js';

// Compact pill in the round-button language, shared by the panel/toolbar
// sub-headers (Library, Sets, Setlist). Neutral grey fill (opaque slate on light
// chrome, translucent on dark), indigo when `active` — the same palette as the
// main app header, one tier smaller. `dataOnboard` wraps the pill in a span
// carrying the attribute, since the training videos' scripts look for it and
// RoundButton has no data-* passthrough.
function HeaderPill({ dark, icon: Icon, label, title, active = false, disabled = false, onActivate, dataOnboard, hideLabelWhenNarrow = false }) {
  const fill = dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME;
  const btn = (
    <RoundButton
      size={ROUND_SIZE_COMPACT} pill
      label={label} title={title ?? label}
      fill={fill} active={active} disabled={disabled}
      disabledOpacity={dark ? ROUND_DISABLED_NIGHT : undefined}
      onActivate={onActivate}
    >
      {Icon && <Icon size={14} />}
      {/* hideLabelWhenNarrow: collapse to icon-only when the panel (a @container)
          is too narrow to fit both this pill's label and its neighbours, and
          ALWAYS on a phone (<640px) so the buttons become small icon circles. */}
      <span className={`text-xs font-medium leading-none whitespace-nowrap ${hideLabelWhenNarrow ? 'hidden @[22rem]:inline max-sm:!hidden' : ''}`}>{label}</span>
    </RoundButton>
  );
  return dataOnboard ? <span data-onboard={dataOnboard} className="inline-flex">{btn}</span> : btn;
}

const PUBLISHED_SETS_KEY = 'cue:published_sets';
function loadPublishedSets() {
  try { return JSON.parse(localStorage.getItem(PUBLISHED_SETS_KEY) || '{}'); } catch { return {}; }
}

// iPhone-portrait single-panel switcher. The active panel is local-first state,
// like the app's other view preferences.
const PHONE_PANEL_KEY = 'cue.phonePanel';
const PHONE_PANELS    = ['library', 'sets', 'setlist'];
function loadPhonePanel() {
  try {
    const v = localStorage.getItem(PHONE_PANEL_KEY);
    return PHONE_PANELS.includes(v) ? v : 'library';
  } catch { return 'library'; }
}


// Normalize text for search so smart quotes match straight ones. iOS keyboards
// insert a curly apostrophe (U+2019) for "Can't", while a Mac types a straight
// one (U+0027); titles are stored with whichever was typed, so a literal
// substring match misses across devices. Lowercase and fold curly single/double
// quotes to straight so both forms compare equal.
function normSearch(s) {
  return (s || '')
    .toLowerCase()
    .replace(/[‘’‚ʼ′]/g, "'")  // ‘ ’ ‚ ʼ ′ → '
    .replace(/[“”„″]/g, '"');       // “ ” „ ″ → "
}

// The key a song is performed in: its View Key (displayKey) when set, otherwise
// its written key. Used for the Library key badge, search, key filter and sort
// so everything reflects the key you actually play in, not the source key.
function effectiveKey(song) {
  const view = (song?.displayKey || '').trim();
  return view || (song?.metadata?.key || '').trim();
}

function parseDuration(dur) {
  if (!dur) return 0;
  const s = String(dur);
  if (s.includes(':')) {
    const [m, sec] = s.split(':').map(Number);
    return (m || 0) * 60 + (sec || 0);
  }
  return Number(s) || 0;
}

function formatDuration(totalSec) {
  if (!totalSec) return null;
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

// A row in an Export dropdown. Press feedback only (gray on touch-down via
// active:, hover on mouse) — unlike RowMenu it must NOT defer the action a frame
// for a "held" highlight, because export actions open the file-save picker / iOS
// share sheet, which require the live user gesture and would be blocked if the
// call were pushed to a later tick.
function ExportMenuItem({ label, onSelect, disabled = false, title, px = 'px-3' }) {
  const state = disabled
    ? 'text-gray-400 dark:text-gray-600 cursor-not-allowed'
    : 'text-gray-900 dark:text-white hover:bg-gray-100 dark:hover:bg-gray-700 active:bg-gray-200 dark:active:bg-gray-600';
  return (
    <button type="button" disabled={disabled} title={title}
      onClick={() => { if (!disabled) onSelect?.(); }}
      className={`w-full text-left ${px} py-2 text-xs transition-colors ${state}`}>
      {label}
    </button>
  );
}

// "Include my ink", at the top of an Export dropdown when something ticked has
// ink. Off each time the menu opens: marks are private until you say otherwise.
function InkChoice({ songs, annotatedIds, checked, onChange, px = 'px-3' }) {
  if (!songs.some(s => annotatedIds.has(s.id))) return null;
  return (
    <label className={`flex items-start gap-2 ${px} py-2.5 text-xs select-none cursor-pointer border-b border-gray-200 dark:border-gray-700 text-gray-900 dark:text-white`}>
      <input type="checkbox" className="w-4 h-4 shrink-0 accent-indigo-600" checked={checked} onChange={e => onChange(e.target.checked)} />
      <span>
        Include my ink
        <span className="block mt-0.5 text-gray-500 dark:text-gray-400">In .json files and PDF songs, not in charts saved as PDF.</span>
      </span>
    </label>
  );
}

// Always-visible selection checkbox for the Library and Sets rows and their
// select-all headers. stopPropagation on click so ticking it never triggers the
// row's own action (open / activate).
function SelectCheckbox({ checked, indeterminate = false, onToggle, ariaLabel }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminate; }, [indeterminate]);
  // A 16px TICK WITH A 44px HIT AREA.
  //
  // The tick was 16px square and nothing else in Cue is under 44 — RoundButton
  // has had MIN_TOUCH_TARGET for that reason since it was written. On a finger
  // that is under a seventh of the area of every other control, and a near-miss
  // is not a no-op: the row underneath is itself tappable, so missing OPENS THE
  // SONG. Howard: "had to poke it several times."
  //
  // Two things make it worse on touch than the numbers suggest. There is no
  // hover, so the first you know of a miss is the wrong thing happening. And the
  // list scrolls, so a tap that drifts a pixel is spent as a scroll gesture —
  // with 16px there is no margin for a finger to settle.
  //
  // The padding carries the hit area and the NEGATIVE MARGIN cancels it, so the
  // tick sits exactly where it always did and no row moves: the box is 44 wide
  // and occupies 16. Vertically it stretches to the row rather than padding out,
  // which keeps it inside its own row — a padded box would have overhung the
  // rows above and below, where the identical control selects a DIFFERENT song.
  return (
    <label
      onClick={e => e.stopPropagation()}
      className="shrink-0 -mx-3.5 px-3.5 self-stretch flex items-center cursor-pointer"
    >
      <input
        ref={ref}
        type="checkbox"
        checked={checked}
        aria-label={ariaLabel}
        onChange={() => onToggle()}
        className="w-4 h-4 accent-indigo-600 cursor-pointer"
      />
    </label>
  );
}

// ---- Song row ---------------------------------------------------------------

// Double-click a song row to open it: a Library song in the editor, a set's song
// in Present. Edit and Present both stay in the row's ⋮. Not from the
// checkbox, the drag handle or the ⋮ and its menu (a portal, whose events still
// bubble here), where two quick clicks mean something else. The word the
// double-click selected is let go, so it isn't left highlighted.
// Song, set and setlist rows are select-none. A row's text is never meant to
// be highlighted, and on the Mac (and iPad with a pointer) any highlight brings
// up Siri's "Ask Siri" bubble right beside it — over the row's ⋮ button, where
// it swallowed the clicks meant for the menu. No highlight, no bubble.
function openOnDoubleClick(e, open) {
  if (e.target.closest?.('button, input, a, [role="menu"], [role="menuitem"]')) return;
  window.getSelection?.()?.removeAllRanges();
  open();
}

function SongRow({ song, dark, onOpen, onPresent, onDuplicate, onMine, onRetryPdf, selected, onToggleCheck, onRowClick, highlighted, hasAnnotation, shared, bookNames = '' }) {
  const { title, artist, key } = song.metadata || {};

  return (
    <div
      className={`flex items-center gap-3 px-4 py-3 border-b border-gray-200 dark:border-gray-800 cursor-pointer select-none group transition-colors ${
        selected    ? 'bg-indigo-100 dark:bg-indigo-950/60'
        : highlighted ? 'bg-indigo-50 dark:bg-indigo-950/40'
        : 'hover:bg-gray-100 dark:hover:bg-gray-900'
      }`}
      onClick={() => onRowClick(song.id)}
      onDoubleClick={(e) => openOnDoubleClick(e, onOpen)}
    >
      <SelectCheckbox checked={selected} onToggle={() => onToggleCheck(song.id)} ariaLabel={`Select ${title || 'Untitled'}`} />
      <div className="flex-1 min-w-0">
        <p className={`font-medium truncate ${selected ? 'text-indigo-700 dark:text-indigo-300' : highlighted ? 'text-indigo-700 dark:text-indigo-300' : 'text-gray-900 dark:text-white'}`}>{title || 'Untitled'}</p>
        {(artist || bookNames) && (
          <p className="flex items-center gap-1.5 min-w-0 text-sm text-gray-500 dark:text-gray-400">
            {artist && <span className={`truncate ${bookNames ? 'shrink-0 max-w-[50%]' : ''}`}>{artist}</span>}
            {/* Which book it is from, where the list mixes several. */}
            {bookNames && (
              <span className="flex items-center gap-1 min-w-0" title={`In ${bookNames}`}>
                {artist && <span aria-hidden="true">·</span>}
                <BookOpen size={13} className="shrink-0" aria-label="Book" />
                <span className="truncate">{bookNames}</span>
              </span>
            )}
          </p>
        )}
      </div>
      <div className="flex items-center gap-2 shrink-0">
        {/* Link dot: this song was copied in from a set someone shared. Green
            while it still matches what was shared; amber once you've edited your
            copy (its content no longer matches the baseline saved at copy time). */}
        {song.copiedFrom && (() => {
          const edited = isEditedCopy(song);
          const src = song.copiedFrom.setName ? `shared set "${song.copiedFrom.setName}"` : 'a shared set';
          return (
            <span
              title={edited ? `Copied from ${src} — you've edited your copy` : `Copied from ${src}`}
              className={`flex items-center justify-center w-4 h-4 rounded-full shrink-0 ${edited ? 'bg-amber-500 dark:bg-amber-500' : 'bg-emerald-500 dark:bg-emerald-500'}`}
            >
              <Link2 size={9} className="text-white" strokeWidth={2.5} />
            </span>
          );
        })()}
        {/* SHARE DOT: this song goes out in a set you publish.
            Green while what is published matches what is here, amber when this
            device has changes it has not sent — the same comparison the set's
            own row makes, one song at a time.

            SAME COLOUR GRAMMAR AS THE LINK DOT ABOVE, deliberately: green means
            in step with the share, amber means diverged, in both. What differs
            is DIRECTION, and direction is the glyph — an arrow out for what you
            publish, a link for what you received. A song can carry both, having
            been copied from someone else's share and then published in yours.

            Absent while signed out. The published list is a local cache nobody
            can verify without an account, and a badge that keeps asserting
            "this is shared" is what nearly cost Howard a published set. */}
        {shared && (
          <span
            title={shared === 'behind'
              ? 'In a set you publish — this device has changes you have not sent yet'
              : 'In a set you publish — matches what is published'}
            className={`flex items-center justify-center w-4 h-4 rounded-full shrink-0 ${shared === 'behind' ? 'bg-amber-500' : 'bg-emerald-500'}`}
          >
            <Share size={9} className="text-white" strokeWidth={2.5} />
          </span>
        )}
        {/* Pencil dot: this song has local ink annotations from Present mode */}
        {hasAnnotation && (
          <span
            title="This song has ink annotations (visible in the editor)"
            className="flex items-center justify-center w-4 h-4 rounded-full bg-indigo-400 dark:bg-indigo-500 shrink-0"
          >
            <Pencil size={9} className="text-white" strokeWidth={2.5} />
          </span>
        )}
        {/* Amber dot: this pdf song's bytes failed to upload to the cloud, so
            other devices will see a placeholder. Retry via the row's ⋮ menu. */}
        {song.type === 'pdf' && song.pdf?.uploaded === false && (
          <span
            title="This PDF didn't upload to the cloud. Use the ⋮ menu → Retry PDF upload."
            className="flex items-center justify-center w-4 h-4 rounded-full bg-amber-500 shrink-0"
          >
            <CloudOff size={9} className="text-white" strokeWidth={2.5} />
          </span>
        )}
        {(() => {
          const view = effectiveKey(song);
          if (!view) return null;
          const transposed = view !== (key || '').trim();
          return (
            <span
              className="text-base text-indigo-500 dark:text-indigo-400 font-mono shrink-0"
              title={transposed ? `Played in ${view} (written ${key})` : undefined}
            >{view}</span>
          );
        })()}
        <RowMenu
          dark={dark}
          label={`Actions for ${title || 'Untitled'}`}
          items={[
            { id: 'edit',  label: 'Edit',      icon: SquarePen, onSelect: onOpen },
            { id: 'pres',  label: 'Present',   icon: Tv,        onSelect: () => onPresent(song) },
            { id: 'dup',   label: 'Duplicate', icon: Copy,      onSelect: () => onDuplicate(song) },
            // A book song is yours when you say so (or put it in a set, or ink it).
            (song.bookId && onMine) && (song.mine === true
              ? { id: 'notmine', label: 'Take out of My songs', icon: UserMinus, onSelect: () => onMine(song, false) }
              : { id: 'mine',    label: 'Add to My songs',      icon: UserPlus,  onSelect: () => onMine(song, true) }),
            (song.type === 'pdf' && song.pdf?.uploaded === false && onRetryPdf) &&
              { id: 'pdfretry', label: 'Retry PDF upload', icon: CloudOff, onSelect: () => onRetryPdf(song) },
          ].filter(Boolean)}
        />
      </div>
    </div>
  );
}

// ---- Sets column (middle) ---------------------------------------------------

// One "Shared with me" row.
//
// ONE COMPONENT because there are two lists — the Shared filter shows these
// bookmarks above the published sets, and the always-present section shows them
// below — and they were the same markup written twice. That is how the copy
// button would have landed in one list and not the other, which is exactly what
// happened to the chord lookup this week.
function SharedWithMeRow({ share, dark, border, subtitle, onOpen, onPassOn, onRemove }) {
  return (
    <div className={`flex items-center gap-2 px-3 py-3 border-b ${border} group transition-colors hover:bg-indigo-50 dark:hover:bg-indigo-950/20`}>
      <div className="flex-1 min-w-0">
        {/* Router navigation, not an <a href>: a full page load in a standalone
            iOS window gets handed to Safari, dropping the user out of the
            installed app. */}
        <button
          type="button"
          onClick={onOpen}
          className={`font-medium truncate block text-sm text-left w-full transition-colors ${dark ? 'text-gray-300 hover:text-indigo-400' : 'text-gray-700 hover:text-indigo-600'}`}
        >
          {share.setName || 'Shared set'}
        </button>
        <p className="text-xs text-gray-400 dark:text-gray-600 mt-0.5">{subtitle}</p>
      </div>
      {/* Pass the link on. A set shared TO you has a link you may want to send
          to someone else, and until now the only copy of it was wherever it
          first arrived — an email, a text, a scrap of paper. Opens a window
          with the link, Copy and a QR code (it used to copy at once, which
          left no way to hand it on in person). Always visible rather than
          hover-only: it does nothing destructive, and hover-only controls are
          invisible on a touchscreen. */}
      <button
        onClick={onPassOn}
        title="Pass this set on — link and QR code"
        aria-label="Pass this set on — link and QR code"
        className={`shrink-0 p-1 rounded transition-colors ${dark ? 'text-gray-600 hover:text-indigo-400' : 'text-gray-400 hover:text-indigo-600'}`}
      >
        <Share size={17} />
      </button>
      <button
        onClick={onRemove}
        className="opacity-0 group-hover:opacity-100 pointer-coarse:opacity-100 p-1 rounded text-gray-400 hover:text-red-500 dark:hover:text-red-400 transition-all"
        title="Remove from Shared with me"
        aria-label="Remove from Shared with me"
      >
        <Trash2 size={19} />
      </button>
    </div>
  );
}

function SetsColumn({ sets, songs, annotatedIds, books = [], activeSetId, onSelectSet, onRefresh, onShowBook, presenting, border }) {
  // chordColor/accidentals/instrument feed the set PDF export (render lens +
  // which chord library); without them the PDF branch throws a ReferenceError.
  const { theme, chordColor, accidentals, instrument } = usePrefs();
  const { user }  = useAuth();
  const dark = theme === 'dark';
  const [listSort, setListSort] = useState(() => sessionStorage.getItem('cue:set_sort') || 'newest');
  const [setSearch, setSetSearch] = useState(() => sessionStorage.getItem('cue:set_search') || '');
  const [creating, setCreating] = useState(false);
  const [newName, setNewName]   = useState('');
  const [selectedSets, setSelectedSets] = useState(new Set());
  const [deleteConfirm, setDeleteConfirm] = useState(null); // null | { ids } — in-app delete confirm
  const [setsExportOpen, setSetsExportOpen] = useState(false);
  const [exportInk, setExportInk] = useState(false);
  const [editingSetId, setEditingSetId]     = useState(null);
  const [editingSetName, setEditingSetName] = useState('');

  // Publish/share state
  const [publishedSets, setPublishedSets] = useState(loadPublishedSets);
  const [publishDialog, setPublishDialog] = useState(null); // { set, songs }
  const [shareDialogSet, setShareDialogSet] = useState(null);

  // Shared-with-me bookmarks (viewer-side, localStorage only)
  const [savedShares, setSavedShares] = useState(loadSavedShares);
  // A backup restore can add to the list (restoreSavedShares).
  useEffect(() => {
    const reload = () => setSavedShares(loadSavedShares());
    window.addEventListener('cue:library-restored', reload);
    return () => window.removeEventListener('cue:library-restored', reload);
  }, []);
  // The Shared with me row whose Pass-on window is open.
  const [passOnShare, setPassOnShare] = useState(null);

  function removeShare(token) {
    const updated = savedShares.filter(s => s.token !== token);
    setSavedShares(updated);
    persistSavedShares(updated);
    // Its per-song play choices go with it — removing a share here and removing
    // it from the share page itself must leave the same nothing behind.
    forgetShareState(token);
  }
  const navigate = useNavigate();
  // "Open a shared link" — the only route into a shared set from inside an
  // installed app. iOS cannot hand a tapped URL to a Home Screen web app
  // (Universal Links need a native App Store app), so a recipient who taps a
  // share link lands in Safari with no way across. Pasting it here skips the
  // browser entirely, mirroring the emailed sign-in code.
  const [shareInput, setShareInput] = useState('');
  const [shareErr, setShareErr]     = useState('');
  // The same route by camera: scanning a set's QR code from inside Cue, so the
  // set lands in THIS Cue rather than in Safari, where the device camera sends it.
  const [scanOpen, setScanOpen]     = useState(false);
  function openScannedShare(token) {
    setScanOpen(false);
    navigate(`/shared/${token}`, { state: { autoSave: true } });
  }

  function openSharedLink(e) {
    e.preventDefault();
    const token = tokenFromShareInput(shareInput);
    if (!token) { setShareErr('Paste a share link or code.'); return; }
    if (/\s/.test(token)) { setShareErr("That doesn't look like a share link."); return; }
    setShareErr('');
    setShareInput('');
    // autoSave: pasting a code here is an explicit "catalog this" action, so the
    // shared view bookmarks it into Sets → Shared with me automatically.
    navigate(`/shared/${token}`, { state: { autoSave: true } });
  }

  // Cross-device publish-status sync. Publish state is otherwise cached only in
  // this device's localStorage, so a set published (or unpublished) on another
  // device signed into the same account would look wrong here — e.g. showing
  // "Publish" for a set that's already in the cloud. When signed in, reconcile
  // against the cloud, which is the source of truth (the user's own `sets`
  // table): it becomes authoritative for which sets are published and for the
  // stale-check baseline. localStorage stays the offline cache. Failures
  // (offline / transient) are ignored so the cache is never clobbered blindly.
  const reconcilePublished = useCallback(async () => {
    if (!user) return;
    try {
      const rollups = await cloudSetRollups(user.id); // Map<setId, iso>
      const next = {};
      for (const [id, iso] of rollups) next[id] = iso;
      setPublishedSets(prev => {
        if (JSON.stringify(next) === JSON.stringify(prev)) return prev;
        localStorage.setItem(PUBLISHED_SETS_KEY, JSON.stringify(next));
        return next;
      });
    } catch {
      /* offline or transient — keep the localStorage cache as-is */
    }
  }, [user?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  // Re-check on mount AND whenever this device returns to the app (tab focus /
  // becoming visible). Without the latter, a set published on another device
  // while this one sits on the Library open would never flip to the orange
  // "pull to update" dot until a full reload. Not a live subscription — it
  // re-checks at the moments the user is actually looking. (Pull-to-refresh on
  // the list gives an explicit re-check even when already focused.)
  useEffect(() => {
    if (!user) return;
    reconcilePublished();
    const onFocus = () => reconcilePublished();
    const onVisible = () => { if (document.visibilityState === 'visible') reconcilePublished(); };
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [user?.id, reconcilePublished]);

  // Pull-to-refresh: re-check cloud publish status + reload local library data.
  const doRefresh = useCallback(async () => {
    await reconcilePublished();
    onRefresh?.();
  }, [reconcilePublished, onRefresh]);
  const { ref: listRef, pull: ptrPull, refreshing: ptrRefreshing } = usePullToRefresh(doRefresh);

  function handlePublishClick(set) {
    const setSongs = set.songIds.map(id => songById.get(id)).filter(Boolean);
    setPublishDialog({ set, songs: setSongs });
  }

  // Publish with reactive remediation for cross-user song-id collisions.
  //
  // publishSet upserts songs with onConflict:'id'. Song ids are global but
  // ownership is per-user, so a song carrying another user's id (a copy made
  // before re-id'ing, an imported backup, or legacy cloud data) turns the upsert
  // into an UPDATE the songs RLS policy rejects: "new row violates row-level
  // security policy". We can't pre-detect it — the songs SELECT policy hides
  // other users' rows — so we react: on that error, re-id every song in the set
  // we don't already own (owner-confirmed query, which RLS does allow) to a fresh
  // UUID (remapping set references + annotations via reidSong), then retry once.
  // Songs we own are left alone so republishing keeps updating them in place.
  async function publishWithRemediation(set, setSongs, userId) {
    // Embed each song's custom chord shapes in its published content so another
    // device can render them after pulling (the custom-chord library is local).
    // Tagged with the instrument they are FOR: a puller on another instrument
    // must not be handed these fingerings as if they were its own.
    const enrich = (list) => list.map(s => ({ ...s, customChords: customChordsForSong(s, instrument), customChordsInstrument: instrument }));
    try {
      return await publishSet(set, enrich(setSongs), userId);
    } catch (err) {
      const isRls = err?.code === '42501' || /row-level security/i.test(err?.message || '');
      if (!isRls || !userId) throw err;
      const owned   = await ownedSongIds(setSongs.map(s => s.id), userId);
      const unowned = setSongs.filter(s => !owned.has(s.id));
      if (unowned.length === 0) throw err; // collision we can't explain — surface it
      for (const s of unowned) await reidSong(s.id, crypto.randomUUID());
      const freshSongs = await loadSongs();
      const freshSet   = (await loadSets()).find(s => s.id === set.id) ?? set;
      const retrySongs = freshSet.songIds.map(id => freshSongs.find(s => s.id === id)).filter(Boolean);
      const res = await publishSet(freshSet, enrich(retrySongs), userId);
      onRefresh();
      return res;
    }
  }

  function handlePublishSuccess(setId, isoString) {
    const updated = { ...publishedSets, [setId]: isoString };
    setPublishedSets(updated);
    localStorage.setItem(PUBLISHED_SETS_KEY, JSON.stringify(updated));
  }

  // Pull dialog state: null | { setId } — setId null means "show the picker".
  const [pullDialog, setPullDialog] = useState(null);

  // A pulled set is by definition in the cloud, so record it as published (and
  // in-sync as of the rollup we just wrote). Without this, a set pulled onto a
  // fresh device would show no cloud controls at all.
  function handlePullSuccess(setId, rollupIso) {
    handlePublishSuccess(setId, rollupIso);
    onRefresh();
  }

  // Unpublish dialog state: null | { set, phase: 'confirm'|'running'|'success'|'error', error: string }
  const [unpublishDialog, setUnpublishDialog] = useState(null);

  function handleUnpublishClick(set) {
    setUnpublishDialog({ set, phase: 'confirm', error: '' });
  }

  async function runUnpublish() {
    const { set } = unpublishDialog;
    setUnpublishDialog(d => ({ ...d, phase: 'running', error: '' }));
    try {
      await unpublishSet(set.id, user.id);
      const updated = { ...publishedSets };
      delete updated[set.id];
      setPublishedSets(updated);
      localStorage.setItem(PUBLISHED_SETS_KEY, JSON.stringify(updated));
      setUnpublishDialog(d => ({ ...d, phase: 'success' }));
    } catch (err) {
      setUnpublishDialog(d => ({ ...d, phase: 'error', error: describeCloudError(err) }));
    }
  }

  // "Unpublish before deleting" gate: opened when a delete targets a published
  // (shared) set. It carries an Unpublish button so the user can unshare in place,
  // after which the set is deletable. null | { ids, phase, error }.
  const [deleteBlockedDialog, setDeleteBlockedDialog] = useState(null);

  // Forget, on THIS DEVICE, that these sets were ever published.
  //
  // The published mark is a localStorage cache keyed by set id, and it is only
  // ever corrected against the cloud while signed in. So an import that restores
  // a set under an id this device once published leaves a mark nothing can
  // clear: the row claims "Shared", deleting is blocked until you stop sharing,
  // and stopping requires a sign-in. Howard reached exactly that dead end on his
  // third device — a set that is not shared, on a device with no account,
  // refusing to be deleted until he unshared it.
  //
  // This does NOT touch the cloud, and the dialog says so plainly. It is the
  // right answer when the mark is stale and the wrong one when the set really is
  // published, which is why it is a deliberate second choice rather than the
  // button under your thumb.
  function clearLocalPublishMark(ids) {
    const updated = { ...publishedSets };
    for (const id of ids) delete updated[id];
    setPublishedSets(updated);
    localStorage.setItem(PUBLISHED_SETS_KEY, JSON.stringify(updated));
    setDeleteBlockedDialog(null);
    onRefresh();
  }

  async function runGateUnpublish() {
    const ids = deleteBlockedDialog?.ids || [];
    if (!ids.length) return;
    if (!user) { setDeleteBlockedDialog(d => ({ ...d, error: 'Sign in to unpublish this set.' })); return; }
    setDeleteBlockedDialog(d => ({ ...d, phase: 'running', error: '' }));
    try {
      const updated = { ...publishedSets };
      for (const id of ids) {
        await unpublishSet(id, user.id);   // cloud-first; frees the share link
        delete updated[id];
      }
      setPublishedSets(updated);
      localStorage.setItem(PUBLISHED_SETS_KEY, JSON.stringify(updated));
      setDeleteBlockedDialog(null);
      onRefresh();
    } catch (err) {
      setDeleteBlockedDialog(d => ({ ...d, phase: 'confirm', error: describeCloudError(err) }));
    }
  }

  function startRename(set, e) {
    e?.stopPropagation();
    setEditingSetId(set.id);
    setEditingSetName(set.name);
  }

  async function commitRename(set) {
    const trimmed = editingSetName.trim();
    setEditingSetId(null);
    if (trimmed && trimmed !== set.name) {
      await saveSet({ ...set, name: trimmed });
      onRefresh();
    }
  }

  function cancelRename() { setEditingSetId(null); }

  // Duplicate a set: a new set with the same song references (songs are shared,
  // not copied) under a unique "(n)" name. Local-only, so available to everyone.
  async function handleDuplicateSet(set) {
    const names = new Set(sets.map(s => s.name));
    let name = set.name, n = 2;
    while (names.has(name)) name = `${set.name} (${n++})`;
    await saveSet({ id: null, name, songIds: [...set.songIds], sortMode: set.sortMode || 'custom' });
    onRefresh();
  }

  useEffect(() => { sessionStorage.setItem('cue:set_search', setSearch); }, [setSearch]);
  useEffect(() => { sessionStorage.setItem('cue:set_sort', listSort); }, [listSort]);

  // 'shared' is the one option that narrows rather than reorders: it answers
  // "which sets are shared?" so anything unshared is hidden while it is active.
  // Ordering inside it falls back to newest-first, the list's normal default.
  const sharedOnly = listSort === 'shared';

  // Newest/Oldest rank a set by the newest thing IN it — the set record or any
  // song it holds — not by when the set row itself was last written. Editing a
  // song's details bumps that SONG's updatedAt and never the set's, so sorting
  // on set.updatedAt alone left a set whose songs you had just edited sitting in
  // its old position. newestLocalAt() already defined freshness this way for the
  // publish "changes not sent" dot and the pull staleness guard; the sort was
  // the one place that disagreed.
  //
  // Precomputed rather than called inside the comparator: the comparator runs
  // O(n log n) times and resolving a set's songs on each call would multiply
  // that by the library size.
  const songById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);
  const freshness = useMemo(() => {
    const m = new Map();
    for (const set of sets) {
      const setSongs = (set.songIds || []).map(id => songById.get(id)).filter(Boolean);
      m.set(set.id, newestLocalAt(set, setSongs));
    }
    return m;
  }, [sets, songById]);
  const freshOf = (set) => freshness.get(set.id) || '';

  const sorted = [...sets].sort((a, b) => {
    // 'checked' floats selected sets to the top LIVE, A–Z within each group.
    if (listSort === 'checked') {
      const ca = selectedSets.has(a.id), cb = selectedSets.has(b.id);
      if (ca !== cb) return ca ? -1 : 1;
      return a.name.localeCompare(b.name);
    }
    if (listSort === 'alpha')  return a.name.localeCompare(b.name);
    if (listSort === 'oldest') return freshOf(a).localeCompare(freshOf(b));
    return freshOf(b).localeCompare(freshOf(a));
  });

  const bySearch = setSearch.trim()
    ? sorted.filter(s => normSearch(s.name).includes(normSearch(setSearch)))
    : sorted;

  // Sets I published (they carry a live share link).
  const filtered = sharedOnly
    ? bySearch.filter(s => !!publishedSets[s.id])
    : bySearch;

  // Sets others shared with me. Normally these live in their own section below
  // the list; under the Shared filter they belong alongside my published sets,
  // so they are pulled up here and the section below drops its duplicate copy.
  const sharedWithMeMatches = sharedOnly
    ? (setSearch.trim()
        ? savedShares.filter(sh => normSearch(sh.setName || 'Shared set').includes(normSearch(setSearch)))
        : savedShares)
    : [];

  // Header count covers both groups so it matches what is actually on screen.
  const visibleCount = filtered.length + sharedWithMeMatches.length;

  const allSetsSelected  = filtered.length > 0 && filtered.every(s => selectedSets.has(s.id));
  const someSetsSelected = selectedSets.size > 0 && !allSetsSelected;
  function toggleAllSets() {
    setSelectedSets(allSetsSelected ? new Set() : new Set(filtered.map(s => s.id)));
  }

  async function handleCreate(e) {
    e.preventDefault();
    if (!newName.trim()) return;
    // Select the just-created set so it becomes the active target. Without this,
    // the previously-active set stayed selected, and "Add to Set" (which silently
    // targets the active set) would add songs to the OLD set — surfacing as a
    // confusing "already in <old set>" when the song was already there.
    const saved = await saveSet({ id: null, name: newName.trim(), songIds: [], sortMode: 'custom' });
    onRefresh();
    onSelectSet?.(saved.id);
    setNewName('');
    setCreating(false);
  }

  async function handleDeleteSelected() {
    const ids = [...selectedSets];
    if (!ids.length) return;
    // A published (shared) set must be unpublished first, so deleting it can't
    // orphan a live share link. Show the in-app "unpublish first" window (which
    // carries an Unpublish button) instead of deleting. Selection is kept so the
    // user can delete again once it's unpublished.
    const published = ids.filter(id => !!publishedSets[id]);
    if (published.length > 0) {
      setDeleteBlockedDialog({ ids: published, phase: 'confirm', error: '' });
      return;
    }
    // Unpublished sets: confirm via a custom in-app modal, NOT native confirm()
    // (which is suppressed in the installed iOS PWA, so the delete never ran).
    setDeleteConfirm({ ids });
  }

  async function performDelete() {
    const ids = deleteConfirm?.ids || [];
    for (const id of ids) await deleteSet(id);
    setDeleteConfirm(null);
    onRefresh();
    setSelectedSets(new Set());
  }

  // ---- Add to… : Set… (merge) / Book… ---------------------------------------
  // One "Add to…" pill, like the Library's (Howard, 2026-11-12). Copy only: the
  // ticked sets are never changed or deleted.
  //
  // Set… merges ONE ticked set into another you pick from a list. One at a
  // time, deliberately: "these songs go on the end" has no visible answer for
  // several, since `selectedSets` keeps the order the boxes were TICKED.
  // Only your own sets are offered — a Shared with me set is someone else's,
  // a link Cue can't edit.
  //
  // Like Add to Set in the Library (Howard, 2026-11-12): name a new set and
  // Create, or search your sets and pick one. A new set is made with the ticked
  // set's songs at once; an existing one shows the numbers first, as there is
  // no undo.
  //
  // null | { sourceId, targetId, name, search, newName } — the set merged, the
  // one that gains its songs (null until picked), what to call it, the list's
  // search, and the new set's name.
  const [mergeDialog, setMergeDialog] = useState(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  // Book…: the ticked sets' songs into a book (AddToBookDialog), from one set
  // or several. null | { ids, setIds }.
  const [toBook, setToBook] = useState(null);

  function handleMerge() {
    if (selectedSets.size !== 1) return;
    setMergeDialog({ sourceId: [...selectedSets][0], targetId: null, name: '', search: '', newName: '' });
  }

  function handleSetsToBook() {
    const chosen = sets.filter(s => selectedSets.has(s.id));
    if (!chosen.length) return;
    const have = new Set(songs.map(s => s.id));
    const ids = [...new Set(chosen.flatMap(s => s.songIds || []))].filter(id => have.has(id));
    setToBook({ ids, setIds: chosen.map(s => s.id) });
  }

  async function mergeIntoNewSet() {
    const source = sets.find(x => x.id === mergeDialog?.sourceId);
    const name = mergeDialog?.newName.trim();
    if (!source || !name) return;
    const saved = await saveSet({ id: null, name, songIds: [...new Set(source.songIds)], sortMode: 'custom' });
    setMergeDialog(null);
    setSelectedSets(new Set());
    await onRefresh();
    onSelectSet?.(saved.id);
  }

  async function performMerge() {
    const source = sets.find(x => x.id === mergeDialog?.sourceId);
    const target = sets.find(x => x.id === mergeDialog?.targetId);
    if (!target || !source || target.id === source.id) { setMergeDialog(null); return; }
    await saveSet({
      ...target,
      name: mergeDialog.name.trim() || target.name,
      songIds: mergedSongIds(target.songIds, source.songIds),
    });
    setMergeDialog(null);
    setSelectedSets(new Set());
    onRefresh();
  }

  // Export the selected set(s) in the chosen format. One set uses the single-set
  // functions; several combine (one PDF, one JSON bundle). 'setlist' is one set
  // only (a numbered performance list) and is disabled in the menu when >1.
  async function runSetsExport(kind) {
    const chosen = [...selectedSets].map(id => sets.find(s => s.id === id)).filter(Boolean);
    if (chosen.length === 0) return;
    const single = chosen.length === 1;
    setSetsExportOpen(false);
    setSelectedSets(new Set());
    // Await + surface failures: the PDF path is async, so an unhandled rejection
    // (e.g. a malformed song) would otherwise fail silently and look like a no-op.
    try {
      if (kind === 'pdf')        single ? await exportSetToPdf(chosen[0], songs, { chordColor, accidentals, instrument, ink: exportInk })
                                        : await exportSetsToPdf(chosen, songs, { chordColor, accidentals, instrument, ink: exportInk });
      else if (kind === 'pdf-charts') single ? await exportSetToPdf(chosen[0], songs, { includeChords: true, chordColor, accidentals, instrument, ink: exportInk })
                                              : await exportSetsToPdf(chosen, songs, { includeChords: true, chordColor, accidentals, instrument, ink: exportInk });
      else if (kind === 'json')  single ? exportSetJson(chosen[0], songs, { ink: exportInk }) : exportSetsJson(chosen, songs, { ink: exportInk });
      else if (kind === 'share')  await shareSetsJson(chosen, songs, { ink: exportInk });
      else if (kind === 'setlist' && single) exportSetText(chosen[0], songs);
    } catch (err) {
      console.error('Set export failed:', err);
      alert(`Export failed: ${err?.message || err}`);
    }
  }

  // The ticked sets' songs, while the Export menu is open (its ink choice).
  const exportIds = setsExportOpen ? new Set(sets.filter(s => selectedSets.has(s.id)).flatMap(s => s.songIds || [])) : null;
  const exportSongs = exportIds ? songs.filter(s => exportIds.has(s.id)) : [];

  return (
    <div className="@container flex flex-col h-full">
      {/* In-app delete confirmation — replaces native confirm(), which is
          suppressed in the installed iOS PWA (so the delete never ran). */}
      {deleteConfirm && (() => {
        const n = deleteConfirm.ids.length;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(() => setDeleteConfirm(null))}>
            <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
              <div className="flex flex-col gap-1">
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Delete {n === 1 ? 'this set' : `${n} sets`}?</h2>
                <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Your songs stay in your library.</p>
              </div>
              <div className="flex flex-col gap-2">
                <button onClick={performDelete} className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors">
                  <Trash2 size={18} /> {n === 1 ? 'Delete set' : `Delete ${n} sets`}
                </button>
                <button onClick={() => setDeleteConfirm(null)} className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}>Cancel</button>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Merge — no dimmed backdrop. It destroys nothing on confirm: the
          ticked set is unchanged; only the set picked here gains songs. */}
      {mergeDialog && (() => {
        const source = sets.find(x => x.id === mergeDialog.sourceId);
        if (!source) return null;
        const target = sets.find(x => x.id === mergeDialog.targetId) || null;
        // Most recent first, as in Add to Set: a set you just worked on is
        // right there, and the search finds the rest.
        const others = sets.filter(x => x.id !== source.id)
          .sort((a, b) => String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || '')));
        const q = normSearch(mergeDialog.search);
        const pickable = others.filter(x => !q || normSearch(x.name).includes(q));
        const { added, skipped } = target ? mergeCounts(target.songIds, source.songIds) : { added: 0, skipped: 0 };
        const isPublished = !!(target && publishedSets[target.id]);
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(() => setMergeDialog(null))}>
            <div className={`w-96 max-w-full max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex flex-col gap-1 min-w-0">
                  <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Merge &ldquo;{source.name}&rdquo; into…</h2>
                  <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Create a new set or choose an existing one.</p>
                </div>
                <CloseCircle dark={dark} onClick={() => setMergeDialog(null)} className="-mt-4 -mr-4" />
              </div>

              {/* Create new — a set with the ticked set's songs. */}
              <form onSubmit={e => { e.preventDefault(); mergeIntoNewSet(); }} className="flex gap-2">
                <input
                  autoFocus
                  value={mergeDialog.newName}
                  onChange={e => setMergeDialog(m => ({ ...m, newName: e.target.value }))}
                  placeholder="New set name"
                  aria-label="New set name"
                  className={`flex-1 min-w-0 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
                />
                <button type="submit" disabled={!mergeDialog.newName.trim()}
                  className="h-11 px-4 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full transition-colors whitespace-nowrap">
                  Create
                </button>
              </form>

              {others.length > 0 && (
                <>
                  <div className={`text-xs uppercase tracking-wide ${dark ? 'text-gray-500' : 'text-gray-400'}`}>Or merge into existing</div>
                  {others.length > 6 && (
                    <div className="relative">
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                      <input
                        value={mergeDialog.search}
                        onChange={e => setMergeDialog(m => ({ ...m, search: e.target.value }))}
                        placeholder="Search sets…"
                        aria-label="Search sets"
                        className={`w-full border rounded-lg pl-8 pr-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
                      />
                    </div>
                  )}
                  <div className={`max-h-56 overflow-y-auto shrink-0 -mx-1 rounded-lg border ${dark ? 'border-gray-800' : 'border-gray-200'}`}>
                    {pickable.length === 0 ? (
                      <p className={`text-sm text-center py-4 ${dark ? 'text-gray-500' : 'text-gray-400'}`}>No sets match “{mergeDialog.search}”.</p>
                    ) : pickable.map(s2 => {
                      const on = s2.id === mergeDialog.targetId;
                      return (
                        <button key={s2.id} type="button"
                          onClick={() => setMergeDialog(m => ({ ...m, targetId: s2.id, name: s2.name }))}
                          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors select-none ${on
                            ? (dark ? 'bg-indigo-950/60 text-white' : 'bg-indigo-50 text-gray-900')
                            : (dark ? 'text-gray-200 hover:bg-gray-800 active:bg-gray-700' : 'text-gray-800 hover:bg-gray-100 active:bg-gray-200')}`}
                        >
                          <span className={`truncate ${on ? 'font-medium' : ''}`}>{s2.name}</span>
                          <span className={`text-xs shrink-0 tabular-nums ${dark ? 'text-gray-500' : 'text-gray-400'}`}>
                            {publishedSets[s2.id] && 'shared · '}{s2.songIds.length} {s2.songIds.length === 1 ? 'song' : 'songs'}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </>
              )}

              {target && (
                <>
                  <label className="flex flex-col gap-1">
                    <span className="text-xs text-gray-500 uppercase tracking-wide">Name</span>
                    <input
                      value={mergeDialog.name}
                      onChange={e => setMergeDialog(m => ({ ...m, name: e.target.value }))}
                      placeholder={target.name}
                      className={`w-full border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-900 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
                    />
                  </label>

                  {/* Real numbers, because there is no undo — unpicking a merge you
                      did not mean is deleting songs one at a time. */}
                  <p className={`text-sm ${dark ? 'text-gray-300' : 'text-gray-600'}`}>
                    Adds <strong>{added}</strong> {added === 1 ? 'song' : 'songs'} from &ldquo;{source.name}&rdquo; to the end of &ldquo;{target.name}&rdquo;.
                    {skipped > 0 && <> {skipped} already {skipped === 1 ? 'is' : 'are'} there and will be skipped.</>}
                    {target.sortMode === 'alpha' && <> This set is on A&ndash;Z, so they&rsquo;ll sort in by title.</>}
                  </p>
                  {isPublished && (
                    <p className="text-xs text-amber-600 dark:text-amber-500">
                      &ldquo;{target.name}&rdquo; is shared. Anyone with the link keeps seeing the old version until you send changes.
                    </p>
                  )}
                  {target.copiedFrom && (
                    <p className="text-xs text-amber-600 dark:text-amber-500">
                      This set came from a shared link. Adding songs makes it differ from that share.
                    </p>
                  )}
                </>
              )}
              <p className="text-xs text-gray-500 dark:text-gray-400">&ldquo;{source.name}&rdquo; is not changed and not deleted.</p>

              <div className="flex flex-col gap-2">
                {target && (
                  <button onClick={performMerge} disabled={added === 0}
                    className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:hover:bg-indigo-600 text-white rounded-full transition-colors">
                    {added === 0 ? 'Nothing to add' : `Merge into "${mergeDialog.name.trim() || target.name}"`}
                  </button>
                )}
              </div>
            </div>
          </div>
        );
      })()}

      {/* Book… — the ticked sets' songs into a book, copied: the sets keep
          them and so does My songs. */}
      {toBook && (() => {
        const chosen = toBook.setIds.map(id => sets.find(x => x.id === id)).filter(Boolean);
        const one = chosen.length === 1 ? chosen[0] : null;
        return (
          <AddToBookDialog
            dark={dark} records={books} songs={songs} sets={sets}
            ids={toBook.ids} from={{ kind: 'set' }} startName={one?.name || ''}
            fromName={one ? `the set “${one.name}”` : 'your sets'}
            onDone={async () => { setSelectedSets(new Set()); await onRefresh(); }}
            onShow={(bookId) => { setToBook(null); onShowBook?.(bookId); }}
            onClose={() => setToBook(null)}
          />
        );
      })()}

      <div className={`px-3 py-2 border-b ${border} flex items-center justify-between shrink-0`}>
        <div className="flex flex-col leading-tight">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Sets</span>
          <span className="text-xs text-gray-400 dark:text-gray-600 tabular-nums">{visibleCount} {visibleCount === 1 ? 'set' : 'sets'}</span>
        </div>
        <div className="flex items-center gap-1">
          {user && (
            <RoundButton
              size={ROUND_SIZE_COMPACT}
              label="Pull a set from the cloud"
              title={presenting ? 'Not available while presenting' : 'Pull a set from the cloud'}
              fill={dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME}
              disabled={presenting}
              onActivate={() => setPullDialog({ setId: null })}
            >
              <DownloadCloud size={18} />
            </RoundButton>
          )}
          <div className="relative">
            <HeaderPill
              dark={dark} icon={Upload} label="Export" hideLabelWhenNarrow
              disabled={selectedSets.size === 0}
              onActivate={() => { setExportInk(false); setSetsExportOpen(v => !v); }}
            />
            {setsExportOpen && (
              <>
                <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setSetsExportOpen(false))} />
                <div className="absolute right-0 top-full mt-1 z-20 w-52 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden">
                  <InkChoice songs={exportSongs} annotatedIds={annotatedIds} checked={exportInk} onChange={setExportInk} />
                  <ExportMenuItem label="PDF" onSelect={() => runSetsExport('pdf')} />
                  <ExportMenuItem label="PDF + Chord Charts" onSelect={() => runSetsExport('pdf-charts')} />
                  <ExportMenuItem label=".json" onSelect={() => runSetsExport('json')} />
                  {canShareFiles() && (
                    <ExportMenuItem label="Share… (email .json)" onSelect={() => runSetsExport('share')} />
                  )}
                  <ExportMenuItem
                    label="Setlist (.csv)"
                    disabled={selectedSets.size > 1}
                    title={selectedSets.size > 1 ? 'Setlist exports one set at a time' : undefined}
                    onSelect={() => runSetsExport('setlist')}
                  />
                </div>
              </>
            )}
          </div>
          <HeaderPill dark={dark} icon={Plus} label="New Set" active hideLabelWhenNarrow onActivate={() => setCreating(v => !v)} />
        </div>
      </div>
      <div className={`px-3 py-3 border-b ${border} flex gap-2 shrink-0`}>
        <div className="relative flex-1">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
          <input
            value={setSearch}
            onChange={e => setSetSearch(e.target.value)}
            placeholder="Search sets…"
            className={`w-full border rounded-lg pl-9 pr-10 py-1.5 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-900 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
          />
          {setSearch && (
            <button
              onClick={() => setSetSearch('')}
              className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
              title="Clear search"
            >
              <XCircle size={18} />
            </button>
          )}
        </div>
        <select
          value={listSort}
          onChange={e => setListSort(e.target.value)}
          className={`border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-indigo-500 cursor-pointer ${dark ? 'bg-gray-900 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
        >
          <option value="alpha">A–Z</option>
          <option value="newest">Newest</option>
          <option value="oldest">Oldest</option>
          <option value="shared">Shared</option>
          <option value="checked">Checked</option>
        </select>
      </div>

      {/* Action buttons — always present; grayed out until Select is clicked (and,
          as before, until at least one set is selected). */}
      <div className={`px-3 border-b ${border} flex items-center gap-2 shrink-0 min-h-[44px]`}>
        <SelectCheckbox
          checked={allSetsSelected}
          indeterminate={someSetsSelected}
          onToggle={toggleAllSets}
          ariaLabel="Select all sets"
        />
        {/* Left: N selected · Clear, beside the select-all checkbox. */}
        {selectedSets.size > 0 && (
          <button onClick={() => setSelectedSets(new Set())} className="text-xs text-gray-500 dark:text-gray-400 tabular-nums shrink-0 whitespace-nowrap hover:text-indigo-500" title="Clear selection">
            {selectedSets.size} selected ✕
          </button>
        )}

        <div className="flex-1" />
        {/* Sync status now reads in plain words on each set's subline, so the
            old colour-dot legend is gone. */}
        <div className="flex-1" />

        {/* Right: Add to… (Set… merges one set into another, Book… copies the
            ticked sets' songs into a book), then Delete. */}
        <div className="relative shrink-0">
          <HeaderPill
            dark={dark} icon={ListPlus} label="Add to…" hideLabelWhenNarrow
            title="Merge into another set, or copy into a book"
            active={addMenuOpen}
            disabled={selectedSets.size === 0}
            onActivate={() => selectedSets.size && setAddMenuOpen(v => !v)}
          />
          {addMenuOpen && selectedSets.size > 0 && (
            <>
              <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setAddMenuOpen(false))} />
              <div role="menu" className="absolute right-0 top-full mt-1 z-20 w-48 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden py-1">
                <button role="menuitem"
                  disabled={selectedSets.size !== 1}
                  onClick={() => { setAddMenuOpen(false); handleMerge(); }}
                  className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:hover:bg-transparent"
                >
                  <Merge size={15} className="opacity-70 shrink-0" />
                  <span className="flex flex-col leading-tight">
                    Set…
                    {selectedSets.size !== 1 && <span className="text-xs text-gray-500 dark:text-gray-400">Tick one set to merge it</span>}
                  </span>
                </button>
                {(() => {
                  const empty = !sets.some(x => selectedSets.has(x.id) && x.songIds?.length);
                  return (
                    <button role="menuitem"
                      disabled={empty}
                      onClick={() => { setAddMenuOpen(false); handleSetsToBook(); }}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700 disabled:opacity-40 disabled:hover:bg-transparent"
                    >
                      <BookPlus size={15} className="opacity-70 shrink-0" />
                      <span className="flex flex-col leading-tight">
                        Book…
                        {empty && <span className="text-xs text-gray-500 dark:text-gray-400">No songs to add</span>}
                      </span>
                    </button>
                  );
                })()}
              </div>
            </>
          )}
        </div>
        <RoundButton
          size={ROUND_SIZE_COMPACT}
          label={selectedSets.size > 0 ? `Delete ${selectedSets.size} ${selectedSets.size === 1 ? 'set' : 'sets'}` : 'Delete'}
          title={selectedSets.size > 0 ? `Delete ${selectedSets.size} ${selectedSets.size === 1 ? 'set' : 'sets'}` : undefined}
          fill={selectedSets.size > 0 ? ROUND_FILL_DANGER : (dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME)}
          disabled={selectedSets.size === 0}
          disabledOpacity={dark ? ROUND_DISABLED_NIGHT : undefined}
          onActivate={handleDeleteSelected}
        >
          <Trash2 size={20} />
        </RoundButton>
      </div>

      {creating && (
        <form onSubmit={handleCreate} className={`px-3 py-2 border-b ${border} shrink-0`}>
          <input
            autoFocus
            value={newName}
            onChange={e => setNewName(e.target.value)}
            placeholder="Set name"
            className="w-full bg-gray-100 dark:bg-gray-800 border border-gray-300 dark:border-gray-700 rounded px-2 py-1 text-sm text-gray-900 dark:text-white placeholder-gray-400 dark:placeholder-gray-600 focus:outline-none focus:border-indigo-500 mb-2"
          />
          <div className="flex gap-2">
            <button type="submit" className="flex-1 py-1 text-xs bg-indigo-600 hover:bg-indigo-500 text-white rounded font-medium">Create</button>
            <button type="button" onClick={() => setCreating(false)} className="flex-1 py-1 text-xs bg-gray-200 dark:bg-gray-700 hover:bg-gray-300 dark:hover:bg-gray-600 text-gray-700 dark:text-white rounded">Cancel</button>
          </div>
        </form>
      )}

      <div ref={listRef} data-phone-scroll className="flex-1 overflow-y-auto overscroll-contain">
        {/* Pull-to-refresh indicator — height grows with the pull, re-checks cloud
            status + reloads on release past the threshold. */}
        <div
          className="flex items-center justify-center gap-2 overflow-hidden text-xs font-medium text-gray-500 dark:text-gray-400 select-none"
          style={{ height: ptrPull }}
        >
          {/* One drawing for all three states: the ring fills as you pull, so the
              threshold is visible in the gesture rather than described in words,
              and the same ring chases while it works. */}
          {ptrRefreshing ? (
            <><PullSpinner spinning /> Refreshing…</>
          ) : ptrPull > 0 ? (
            <>
              <PullSpinner progress={ptrPull / 64} />
              {ptrPull >= 64 ? 'Release to refresh' : 'Pull to refresh'}
            </>
          ) : null}
        </div>
        {sets.length === 0 && !creating && (
          <p className="px-4 py-6 text-xs text-gray-400 dark:text-gray-600 text-center">No sets yet. Use "+ New Set" to create one.</p>
        )}
        {sets.length > 0 && visibleCount === 0 && (
          <p className="px-4 py-6 text-xs text-gray-400 dark:text-gray-600 text-center">
            {sharedOnly
              ? (setSearch.trim() ? 'No shared sets match your search.' : 'No shared sets yet. Publish a set, or paste a link someone shared with you.')
              : 'No sets match your search.'}
          </p>
        )}
        {filtered.map(set => {
          const count = set.songIds.filter(id => songById.has(id)).length;
          const isActive = set.id === activeSetId;
          const isSelected = selectedSets.has(set.id);
          return (
            <div
              key={set.id}
              className={`flex items-center gap-2 px-3 py-3 border-b ${border} group transition-colors cursor-pointer select-none ${
                isSelected ? 'bg-indigo-100 dark:bg-indigo-950/60' : isActive ? 'bg-indigo-50 dark:bg-indigo-950/40' : 'hover:bg-gray-100 dark:hover:bg-gray-900'
              }`}
              onClick={() => {
                if (editingSetId === set.id) return;
                onSelectSet(set.id);
              }}
            >
              <SelectCheckbox
                checked={isSelected}
                onToggle={() => setSelectedSets(prev => {
                  const next = new Set(prev);
                  if (next.has(set.id)) next.delete(set.id); else next.add(set.id);
                  return next;
                })}
                ariaLabel={`Select ${set.name}`}
              />
              {(() => {
                const lastPub = publishedSets[set.id] ?? null;
                const isPublished = !!lastPub;
                const setSongs = set.songIds.map(id => songById.get(id)).filter(Boolean);
                const localAt = newestLocalAt(set, setSongs);
                // Local edits not yet pushed → republish (amber). Cloud rollup
                // ahead of local → another device published a newer version and
                // this one should pull (orange). Mutually exclusive; equal = in sync.
                const isStale    = isPublished && localAt > lastPub;
                const cloudAhead = isPublished && lastPub > localAt;
                return (
                  <>
                    <div className="flex-1 min-w-0">
                      {editingSetId === set.id ? (
                        <input
                          autoFocus
                          value={editingSetName}
                          onChange={e => setEditingSetName(e.target.value)}
                          onBlur={() => commitRename(set)}
                          onKeyDown={e => {
                            if (e.key === 'Enter') { e.preventDefault(); commitRename(set); }
                            if (e.key === 'Escape') { e.preventDefault(); cancelRename(); }
                          }}
                          onClick={e => e.stopPropagation()}
                          className="w-full bg-transparent border-b border-indigo-500 outline-none text-sm font-medium text-gray-900 dark:text-white py-0.5 select-text"
                        />
                      ) : (
                        /* The NAME no longer carries sync state. Indigo here means
                           "this set is active" and nothing else — colouring it for
                           staleness too made an active set and a stale one look
                           identical, and an active+stale set ambiguous. The subline
                           below says what to do instead. */
                        <p className={`font-medium truncate ${isActive ? 'text-indigo-600 dark:text-indigo-400' : 'text-gray-900 dark:text-white'}`}>{set.name}</p>
                      )}
                      {/* Status on the subline, worded as the ACTION to take rather
                          than the condition that exists. Both states are bold caps:
                          amber read at roughly 3:1 on white — fine at a desk, gone
                          under stage lighting — where the body colour is ~15:1, and
                          weight+caps carry the signal even where colour can't.
                          Written in sentence case with the capitals applied in CSS:
                          literal ALL-CAPS makes some screen readers spell it out.
                          They keep DIFFERENT colours because the states aren't
                          equally urgent — sending is your own work waiting, getting
                          is someone else's work that may overwrite yours. */}
                      <p className="text-xs text-gray-400 dark:text-gray-600">
                        {count} {count === 1 ? 'song' : 'songs'}
                        {/* SIGNED OUT, THESE SAY DIFFERENT THINGS.
                            "Shared" is a FACT this device can cache honestly —
                            the set really is published, and signing out does not
                            unpublish it. It stays, dimmed, because nothing here
                            can act on it.
                            "Send changes" and "Get newer" are COMPARISONS
                            against the cloud, and reconcilePublished returns
                            immediately without a user — so signed out they are
                            frozen at whatever was last known and keep telling you
                            to act on a check nobody has run since. Howard emptied
                            a set while signed out, watched it say SEND CHANGES,
                            and was right to be afraid of it: publishing then
                            would have emptied the shared set. A call to action
                            this device cannot verify is not shown as one. */}
                        {isPublished && (
                          <span className={user ? 'text-indigo-500 dark:text-indigo-400' : 'text-gray-400 dark:text-gray-600'}
                                title={user ? undefined : 'Published — sign in to send or get changes'}> · Shared</span>
                        )}
                        {user && isStale    && <span className="font-bold uppercase tracking-wide text-gray-900 dark:text-white"> · Send changes</span>}
                        {user && cloudAhead && <span className="font-bold uppercase tracking-wide text-red-600 dark:text-red-400"> · Get newer</span>}
                      </p>
                    </div>
                    {/* Right-pointing arrow, to the LEFT of the actions menu. */}
                    {editingSetId !== set.id && (
                      <ChevronRight size={14} className={`shrink-0 transition-colors ${isActive ? 'text-indigo-400' : 'text-gray-300 dark:text-gray-700 group-hover:text-gray-500'}`} />
                    )}
                    {/* Actions menu. Cloud items appear only when signed in, and
                        are grayed until the set has been published at least once. */}
                    {editingSetId !== set.id && (
                      <span onClick={e => e.stopPropagation()}>
                        <RowMenu
                          dark={dark}
                          label={`Actions for ${set.name}`}
                          items={[
                            { id: 'rename', label: 'Rename', icon: SquarePen, onSelect: () => startRename(set) },
                            user && (isPublished
                              ? { id: 'unpub', label: 'Stop Sharing Set', icon: CloudOff, danger: true, onSelect: () => handleUnpublishClick(set) }
                              : { id: 'pub',   label: 'Publish',   icon: UploadCloud, onSelect: () => handlePublishClick(set) }),
                            user && { id: 'share',   label: 'Share',     icon: Share,         disabled: !isPublished, onSelect: () => setShareDialogSet(set) },
                            user && { id: 'over',    label: 'Get latest from cloud', icon: DownloadCloud, danger: true, strong: cloudAhead, disabled: !isPublished || presenting, onSelect: () => setPullDialog({ setId: set.id }) },
                            user && { id: 'repub',   label: 'Republish', icon: UploadCloud,   strong: isStale,    disabled: !isPublished, onSelect: () => handlePublishClick(set) },
                            { id: 'dup', label: 'Duplicate', icon: Copy, onSelect: () => handleDuplicateSet(set) },
                          ]}
                        />
                      </span>
                    )}
                  </>
                );
              })()}
            </div>
          );
        })}

        {/* Under the Shared filter the bookmarks others sent me sit alongside my
            published sets rather than in their own section further down. */}
        {sharedOnly && sharedWithMeMatches.length > 0 && (
          <>
            {filtered.length > 0 && (
              <div className="px-3 pt-3 pb-1.5">
                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Shared with me</span>
              </div>
            )}
            {sharedWithMeMatches.map(share => (
              <SharedWithMeRow
                key={share.token}
                share={share}
                dark={dark}
                border={border}
                subtitle="Shared with me"
                onOpen={() => navigate(`/shared/${share.token}`)}
                onPassOn={() => setPassOnShare(share)}
                onRemove={() => removeShare(share.token)}
              />
            ))}
          </>
        )}

        {/* Shared with me. Always rendered: the paste box below is the only way
            into a shared set from an installed app, and a first-time recipient
            has no bookmarks yet. */}
        {(
          <div className={`border-t-2 ${dark ? 'border-gray-800' : 'border-gray-100'}`}>
            {/* Under the Shared filter the bookmarks are listed above with their
                own heading, so repeating it here would show it twice. The paste
                form below reads fine unlabelled. */}
            {!sharedOnly && (
              <div className={`flex items-center gap-2 px-3 pt-3 pb-1.5`}>
                <span className="text-xs font-semibold text-gray-400 dark:text-gray-500 uppercase tracking-wide">Shared with me</span>
                {savedShares.length > 0 && (
                  <span className="text-xs text-gray-300 dark:text-gray-700">{savedShares.length}</span>
                )}
              </div>
            )}
            {(sharedOnly ? [] : savedShares).map(share => (
              <SharedWithMeRow
                key={share.token}
                share={share}
                dark={dark}
                border={border}
                subtitle="Shared link"
                onOpen={() => navigate(`/shared/${share.token}`)}
                onPassOn={() => setPassOnShare(share)}
                onRemove={() => removeShare(share.token)}
              />
            ))}

            {/* Open a shared link without leaving the app */}
            <form onSubmit={openSharedLink} className={`px-3 py-3 border-b ${border} flex flex-col gap-2`}>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={shareInput}
                  onChange={e => { setShareInput(e.target.value); if (shareErr) setShareErr(''); }}
                  placeholder="Paste a share link"
                  aria-label="Paste a share link"
                  aria-invalid={!!shareErr}
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  className={`flex-1 min-w-0 h-11 pointer-fine:h-9 px-2.5 text-sm rounded-lg border outline-none focus:border-indigo-500 transition-colors ${
                    shareErr ? 'border-red-500' : dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-600' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'
                  }`}
                />
                <button
                  type="button"
                  onClick={() => setScanOpen(true)}
                  title="Scan a set's QR code"
                  aria-label="Scan a set's QR code"
                  className={`h-11 w-11 pointer-fine:h-9 pointer-fine:w-9 shrink-0 inline-flex items-center justify-center rounded-lg border transition-colors ${
                    dark ? 'border-gray-700 text-gray-300 hover:text-white hover:bg-gray-800' : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:bg-gray-50'
                  }`}
                >
                  <ScanQrCode size={20} />
                </button>
                <button
                  type="submit"
                  disabled={!shareInput.trim()}
                  className="h-11 px-4 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full transition-colors shrink-0"
                >
                  Open
                </button>
              </div>
              {shareErr
                ? <p className="text-xs text-red-500">{shareErr}</p>
                : <p className="text-xs text-gray-400 dark:text-gray-600">
                    Opens a set someone shared with you, without leaving Cue — paste its link, or scan its QR code.
                  </p>}
            </form>
          </div>
        )}
      </div>

      {/* Publish dialog */}
      {publishDialog && (
        <PublishSetDialog
          set={publishDialog.set}
          songs={publishDialog.songs}
          userId={user?.id}
          onPublish={publishWithRemediation}
          onSuccess={() => handlePublishSuccess(publishDialog.set.id, newestLocalAt(publishDialog.set, publishDialog.songs))}
          onClose={() => setPublishDialog(null)}
        />
      )}

      {/* Share dialog */}
      {passOnShare && <PassOnSetDialog share={passOnShare} onClose={() => setPassOnShare(null)} />}
      {scanOpen && <QrScanDialog onToken={openScannedShare} onClose={() => setScanOpen(false)} />}

      {shareDialogSet && (
        <ShareSetDialog
          set={shareDialogSet}
          onClose={() => setShareDialogSet(null)}
        />
      )}

      {/* "Unpublish before deleting" gate — a published (shared) set must be
          unpublished first, so deleting can't orphan a live share link. Custom
          in-app modal (never native confirm, which is suppressed in the PWA). */}
      {deleteBlockedDialog && (() => {
        const names   = deleteBlockedDialog.ids.map(id => sets.find(s => s.id === id)?.name).filter(Boolean);
        const many    = deleteBlockedDialog.ids.length > 1;
        const running = deleteBlockedDialog.phase === 'running';
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(() => setDeleteBlockedDialog(null), !running)}>
            <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
              <div className="flex flex-col gap-1">
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Stop sharing before deleting</h2>
                <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {many
                    ? 'These sets are shared. Stop sharing them first, then you can delete them.'
                    : 'This set is shared. Stop sharing it first, then you can delete it.'}
                </p>
                {names.length > 0 && (
                  <p className={`text-sm font-medium mt-1 ${dark ? 'text-gray-200' : 'text-gray-800'}`}>
                    {names.map(n => `"${n}"`).join(', ')}
                  </p>
                )}
                <p className={`text-xs mt-1 ${dark ? 'text-gray-500' : 'text-gray-400'}`}>This deactivates the share link. Your songs stay in your library.</p>
                {/* SIGNED OUT, THIS GATE HAS NO KEY. Stopping a share needs the
                    account, so without one the only way forward is to say the
                    mark is wrong — which it often is, because it is a local
                    cache that only ever gets corrected while signed in. */}
                {!user && (
                  <p className={`text-xs mt-2 ${dark ? 'text-amber-300' : 'text-amber-700'}`}>
                    This device is signed out, so it can&rsquo;t stop the share or even check whether
                    there still is one. Sign in to stop sharing properly — or, if you know{' '}
                    {many ? 'these sets are' : 'this set is'} not shared, clear the mark here and delete.
                  </p>
                )}
              </div>
              {deleteBlockedDialog.error && <p className="text-xs text-red-500">{deleteBlockedDialog.error}</p>}
              <div className="flex flex-col gap-2">
                <button
                  onClick={runGateUnpublish}
                  disabled={running || !user}
                  className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-full transition-colors"
                >
                  {running ? 'Stopping…' : (many ? 'Stop sharing sets' : 'Stop sharing')}
                </button>
                {!user && (
                  <button
                    onClick={() => clearLocalPublishMark(deleteBlockedDialog.ids)}
                    className={`w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}
                  >
                    {many ? 'Clear the shared marks here' : 'Clear the shared mark here'}
                  </button>
                )}
                <button
                  onClick={() => setDeleteBlockedDialog(null)}
                  disabled={running}
                  className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Pull dialog — picker when setId is null, otherwise straight to that set */}
      {pullDialog && (
        <PullSetDialog
          setId={pullDialog.setId}
          localSets={sets}
          localSongs={songs}
          userId={user?.id}
          onPulled={handlePullSuccess}
          onClose={() => setPullDialog(null)}
        />
      )}

      {/* Unpublish dialog */}
      {unpublishDialog && (() => {
        const { set, phase, error } = unpublishDialog;
        const h2  = `text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`;
        const sub = `text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`;
        const em  = `font-medium ${dark ? 'text-gray-200' : 'text-gray-800'}`;
        const btnRed    = `w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors`;
        const btnIndigo = `w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors`;
        const btnGhost  = `text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`;
        const panel = `w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`;
        return (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center"
            onClick={phase !== 'running' ? () => setUnpublishDialog(null) : undefined}
          >
            <div className={panel} onClick={e => e.stopPropagation()}>
              {phase === 'confirm' && (
                <>
                  <div className="flex flex-col gap-1">
                    <h2 className={h2}>Remove from cloud?</h2>
                    <p className={sub}>
                      <span className={em}>"{set.name}"</span> will be deleted from the cloud and all its share links will stop working.
                      Your local copy is not affected.
                    </p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button onClick={runUnpublish} className={btnRed}>Remove from cloud</button>
                    <button onClick={() => setUnpublishDialog(null)} className={btnGhost}>Cancel</button>
                  </div>
                </>
              )}
              {phase === 'running' && (
                <div className="text-center py-2">
                  <p className={sub}>Removing from cloud…</p>
                </div>
              )}
              {phase === 'success' && (
                <>
                  <div className="flex flex-col gap-1">
                    <h2 className={h2}>Removed</h2>
                    <p className={sub}>
                      <span className={em}>"{set.name}"</span> has been removed from the cloud. All share links are now inactive.
                    </p>
                  </div>
                  <button onClick={() => setUnpublishDialog(null)} className={btnIndigo}>Done</button>
                </>
              )}
              {phase === 'error' && (
                <>
                  <div className="flex flex-col gap-1">
                    <h2 className={h2}>Failed</h2>
                    <p className="text-xs text-red-500">{error}</p>
                  </div>
                  <div className="flex flex-col gap-2">
                    <button onClick={runUnpublish} className={btnRed}>Retry</button>
                    <button onClick={() => setUnpublishDialog(null)} className={btnGhost}>Cancel</button>
                  </div>
                </>
              )}
            </div>
          </div>
        );
      })()}

    </div>
  );
}

// ---- Setlist column (right) -------------------------------------------------

// One setlist row, wired for dnd-kit sortable reorder. The GripVertical handle
// is the drag activator (listeners live on it, not the row) so tapping the rest
// of the row still selects/opens the song. The handle carries touch-action:none
// and user-select:none so iOS Safari initiates a drag instead of scrolling /
// highlighting text. Handle only renders in custom sort mode.
function SortableSongRow({ song, idx, draggable, isSelected, isOver, onSelect, onPresent, onEdit, onRemove, dark }) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } =
    useSortable({ id: song.id, disabled: !draggable });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.4 : 1,
    zIndex: isDragging ? 20 : undefined,
    position: 'relative',
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      onClick={onSelect}
      onDoubleClick={(e) => openOnDoubleClick(e, onPresent)}
      className={`flex items-center gap-2 px-3 py-2 border-b border-gray-200 dark:border-gray-800 group transition-colors cursor-pointer select-none ${
        isSelected ? 'bg-indigo-50 dark:bg-indigo-950/40' : isOver ? 'bg-indigo-50 dark:bg-indigo-900/30' : 'hover:bg-gray-100 dark:hover:bg-gray-900'
      }`}
    >
      {draggable && (
        <button
          type="button"
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          onClick={e => e.stopPropagation()}
          aria-label="Hold, then drag to reorder"
          title="Hold, then drag to reorder"
          className="flex items-center justify-center min-h-[44px] pointer-fine:min-h-[36px] px-1.5 -ml-1.5 shrink-0 cursor-grab active:cursor-grabbing text-gray-300 dark:text-gray-700 group-hover:text-gray-400 dark:group-hover:text-gray-500"
          // pan-y, NOT none. `none` handed every gesture on this 44px strip to the
          // app, so a flick starting here could not scroll the list even in
          // principle — the browser was told not to. It has to stay scrollable
          // until the hold fires, and dnd-kit stops the scrolling itself once a
          // drag actually begins.
          style={{ touchAction: 'pan-y', userSelect: 'none', WebkitUserSelect: 'none' }}
        >
          <GripVertical size={14} />
        </button>
      )}
      <span className="text-xs text-gray-400 dark:text-gray-600 min-w-5 shrink-0">{idx + 1}.</span>
      <span className={`flex-1 truncate ${isSelected ? 'text-indigo-700 dark:text-indigo-300 font-medium' : 'text-gray-900 dark:text-white'}`}>{song.metadata?.title || 'Untitled'}</span>
      {effectiveKey(song) && <span className="text-base text-indigo-500 dark:text-indigo-400 font-mono shrink-0" title={effectiveKey(song) !== (song.metadata?.key || '').trim() ? `Played in ${effectiveKey(song)} (written ${song.metadata?.key})` : undefined}>{effectiveKey(song)}</span>}
      <span onClick={e => e.stopPropagation()}>
        <RowMenu
          dark={dark}
          label={`Actions for ${song.metadata?.title || 'Untitled'}`}
          items={[
            { id: 'pres', label: 'Present', icon: Tv,       onSelect: onPresent },
            { id: 'edit', label: 'Edit',    icon: SquarePen, onSelect: onEdit },
            { id: 'del',  label: 'Delete',  icon: Trash2, danger: true, onSelect: onRemove },
          ]}
        />
      </span>
    </div>
  );
}

function SetlistColumn({ set, songs, onUpdateSet, onUpdateSong, onOpenSettings, onDeleteSet, onPresent, onEdit, border }) {
  const { theme, instrument, aiLevel, genres, favoriteArtists, personalizeFromLibrary } = usePrefs();
  const dark = theme === 'dark';
  const [overId, setOverId] = useState(null); // dnd-kit: id of the row currently dragged over
  const [dragId, setDragId] = useState(null); // and the row being dragged, kept drawn in a long list
  const listRef = useRef(null);
  // By id, not songs.find per row: a set made from a songbook is thousands of
  // songs in a library of thousands, and the find was millions of comparisons.
  const songById = useMemo(() => new Map(songs.map(s => [s.id, s])), [songs]);
  // Setlist AI: suggested order + time estimate. Muted until a key is saved.
  const [aiReady, setAiReady] = useState(() => hasApiKey());
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const [aiBusy, setAiBusy] = useState('');            // '' | 'order' | 'time'
  const [orderResult, setOrderResult] = useState(null); // null | { loading, error, order, summary }
  // Progress wording per tool. The weights live in utils/aiStage.js; only the
  // words differ here, so a bar can never disagree with another about what a
  // search or a written item is worth.
  const { startAi, cancelAi }       = useAiAbort();
  // Closing an AI dialog stops the request behind it. Paired deliberately: a
  // close that leaves the request running lets its result set the state that
  // puts the dialog straight back on screen.
  const closeOrder = () => { cancelAi('order'); setOrderResult(null); };
  const closeTime  = () => { cancelAi('time');  setTimeResult(null); };
  const [orderStage, setOrderStage] = useState(null);
  const [timeStage, setTimeStage]   = useState(null);
  const [timeResult, setTimeResult] = useState(null);   // null | { loading, error, estimates:[{n,duration,id,title}] }
  // "Suggest songs for this set" — recommendations scoped to what the set already
  // is, rather than the Library's browse-by-taste. State lives here, like the
  // column's other AI state, rather than being threaded from the main component.
  const [sugOpen, setSugOpen]       = useState(false);
  const [sugBusy, setSugBusy]       = useState(false);
  const [sugErr, setSugErr]         = useState('');
  const [sugResults, setSugResults] = useState(null);
  const [sugStage, setSugStage]     = useState(null);
  const [sugModel, setSugModel]     = useState(undefined);
  useEffect(() => {
    const refresh = () => setAiReady(hasApiKey());
    window.addEventListener('cue:ai-key', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('cue:ai-key', refresh); window.removeEventListener('storage', refresh); };
  }, []);
  // MOUSE AND TOUCH ARE NOT THE SAME GESTURE, and treating them as one reordered
  // Howard's set in front of the band.
  //
  // One PointerSensor covered both, starting a drag after 8px of movement. On a
  // phone a flick to scroll the setlist IS movement — so a finger that happened to
  // land on a grip picked the song up and dropped it somewhere else in the running
  // order. Silently, mid-gig.
  //
  // A mouse still drags on distance, because a mouse cannot scroll a list by
  // pressing on it. Touch needs a HOLD: move more than a few pixels inside the
  // delay and it was a scroll, so the drag never starts.
  const sensors = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 5 } }),
  );
  const [selectedSongId, setSelectedSongId] = useState(() => sessionStorage.getItem('cue:setlist_selected_id') || null);
  const [bufferSec, setBufferSec] = useState(() => {
    const stored = localStorage.getItem('cue:setlist_buffer_sec');
    return stored !== null ? parseInt(stored, 10) : 0;
  });

  function adjustBuffer(delta) {
    setBufferSec(prev => {
      const next = Math.max(0, prev + delta);
      localStorage.setItem('cue:setlist_buffer_sec', next);
      return next;
    });
  }

  function selectSong(songId) {
    const newId = selectedSongId === songId ? null : songId;
    setSelectedSongId(newId);
    if (newId) sessionStorage.setItem('cue:setlist_selected_id', newId);
    else sessionStorage.removeItem('cue:setlist_selected_id');
  }

  if (!set) {
    return (
      <div className="flex flex-col h-full">
        <div className={`px-4 py-2 border-b ${border}`}>
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Setlist</span>
        </div>
        <div className="flex-1 flex items-center justify-center">
          <p className="text-xs text-gray-400 dark:text-gray-600 text-center px-4">Select a set to view its songs</p>
        </div>
      </div>
    );
  }

  const sortMode = set.sortMode || 'custom';
  const setSongs = set.songIds.map(id => songById.get(id)).filter(Boolean);
  const displaySongs = sortMode === 'alpha'
    ? [...setSongs].sort((a, b) => (a.metadata?.title || '').localeCompare(b.metadata?.title || ''))
    : setSongs;

  // A–Z is a non-destructive VIEW: it never rewrites songIds, so the set's own
  // order (e.g. a hand-built "collection" like every Beatles song) is preserved
  // and switching back to Custom restores it exactly. displaySongs derives the
  // alphabetical order for both this list and Present, so the toggle is lossless.
  function applySort(mode) {
    onUpdateSet({ ...set, sortMode: mode });
  }

  function handleRemove(songId) {
    onUpdateSet({ ...set, songIds: set.songIds.filter(id => id !== songId) });
  }

  function handleDragEnd(event) {
    setOverId(null);
    setDragId(null);
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const from = displaySongs.findIndex(s => s.id === active.id);
    const to   = displaySongs.findIndex(s => s.id === over.id);
    if (from === -1 || to === -1) return;
    // Same splice reorder as before, now driven by dnd-kit ids.
    const reordered = [...displaySongs];
    const [moved] = reordered.splice(from, 1);
    reordered.splice(to, 0, moved);
    onUpdateSet({ ...set, songIds: reordered.map(s => s.id), sortMode: 'custom' });
  }

  // ── Setlist AI actions ──
  function runSuggestOrder() {
    setAiMenuOpen(false);
    if (aiBusy || displaySongs.length < 2) return;
    setAiBusy('order'); setOrderStage(null);
    setOrderResult({ loading: true, error: '', order: [], summary: '' });
    suggestSetOrder(
      displaySongs.map(s => ({ title: s.metadata?.title, artist: s.metadata?.artist, key: s.metadata?.key, tempo: s.metadata?.tempo })),
      st => setOrderStage(prev => advanceStage(prev, st, ORDER_STAGE)),
      startAi('order'))
      .then(r => setOrderResult({ loading: false, error: '', order: r.order, summary: r.summary }))
      // A cancel must not write the state that would reopen the dialog.
      .catch(e => { if (e?.code !== 'aborted') setOrderResult({ loading: false, error: e?.message || 'Could not suggest an order.', order: [], summary: '' }); })
      .finally(() => setAiBusy(''));
  }
  function applyOrder(order) {
    const ids = order.map(p => displaySongs[p - 1]?.id).filter(Boolean);
    if (ids.length === displaySongs.length) onUpdateSet({ ...set, songIds: ids, sortMode: 'custom' });
    closeOrder();
  }
  function runEstimate() {
    setAiMenuOpen(false);
    if (aiBusy || displaySongs.length === 0) return;
    setAiBusy('time'); setTimeStage(null);
    setTimeResult({ loading: true, error: '', data: null });
    estimateSetTime(
      displaySongs.map((s, i) => ({ n: i + 1, title: s.metadata?.title, artist: s.metadata?.artist, seconds: parseDuration(s.metadata?.duration) })),
      st => setTimeStage(prev => advanceStage(prev, st, TIME_STAGE)),
      startAi('time'))
      .then(data => setTimeResult({ loading: false, error: '', data }))
      .catch(e => { if (e?.code !== 'aborted') setTimeResult({ loading: false, error: e?.message || 'Could not estimate the time.', data: null }); })
      .finally(() => setAiBusy(''));
  }
  async function runSetSuggest(model) {
    setAiMenuOpen(false);
    if (aiBusy || displaySongs.length === 0) return;
    setSugOpen(true); setAiBusy('suggest'); setSugBusy(true); setSugErr(''); setSugResults(null); setSugStage(null);
    setSugModel(model);
    try {
      // The library goes along only for de-duplication, and only when
      // "Personalize from my library" is on — the same privacy choice that
      // governs the Library-wide suggester.
      const haveTitles = personalizeFromLibrary
        ? songs.filter(isMine).map(s => [s.metadata?.artist, s.metadata?.title].filter(Boolean).join(' — ')).filter(Boolean)
        : [];
      setSugResults(await suggestSongsForSet({
        onStage: st => setSugStage(prev => advanceStage(prev, st, SUGGEST_STAGE)),
        signal: startAi('suggestSet'),
        instrument, level: aiLevel, genres, artists: favoriteArtists,
        setName: set.name,
        setSongs: displaySongs.map(s => ({
          title: s.metadata?.title, artist: s.metadata?.artist,
          key: s.metadata?.key, tempo: s.metadata?.tempo,
        })),
        haveTitles, model,
      }));
    } catch (e) {
      if (e?.code === 'aborted') return;
      setSugErr(e?.message || 'Couldn’t suggest songs. Try again.');
    } finally {
      setSugBusy(false); setAiBusy('');
    }
  }
  async function saveEstimates() {
    for (const e of (timeResult?.data?.songs || [])) {
      const song = displaySongs[e.n - 1];
      if (song) await onUpdateSong?.({ ...song, metadata: { ...song.metadata, duration: e.duration } });
    }
    closeTime();
  }

  const totalSec      = displaySongs.reduce((sum, s) => sum + parseDuration(s.metadata?.duration), 0);
  const hasDurations  = displaySongs.some(s => parseDuration(s.metadata?.duration) > 0);
  const gapCount      = Math.max(0, displaySongs.length - 1);
  const estimatedSec  = totalSec + gapCount * bufferSec;
  const bufferLabel   = shortDuration(bufferSec);

  return (
    <div className="flex flex-col h-full">
      <div className={`px-3 py-2 border-b ${border} shrink-0`}>
        <div className="flex items-center justify-between mb-1">
          <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Setlist</span>
        </div>
        <p className="font-semibold text-gray-900 dark:text-white truncate mb-1.5">{set.name}</p>
        <div className="flex items-center gap-1.5 flex-wrap">
          {/* Same sliding pill as the panel switcher above it. */}
          <SegmentedControl
            ariaLabel="Setlist order"
            options={[
              { id: 'custom', label: 'Custom', icon: <Scissors size={18} strokeWidth={2} /> },
              { id: 'alpha',  label: 'A–Z',    icon: <ArrowDownAZ size={18} strokeWidth={2} /> },
            ]}
            value={sortMode}
            onChange={applySort}
            size="stack"
            segmentPadX={14}
          />
          {/* Present / Edit now live in each row's ⋮ menu. */}
        </div>
      </div>

      {/* Status bar — Gap on the left, Export on the right, song count/duration
          between. Export lives here (not in the controls row above) so it stops
          wrapping to its own line beside Present/Edit on narrower panels (iPad). */}
      <div className={`px-3 py-1.5 border-b ${border} flex items-center gap-2 shrink-0`}>
        {hasDurations && (
          <div className="flex items-center gap-1 shrink-0">
            <span className="text-xs text-gray-400 dark:text-gray-600">Gap</span>
            <button
              onClick={() => adjustBuffer(-15)}
              disabled={bufferSec === 0}
              className="w-11 h-11 pointer-fine:w-9 pointer-fine:h-9 flex items-center justify-center rounded-lg text-sm font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-800 disabled:opacity-30 transition-colors"
            >−</button>
            <span className="text-xs text-gray-500 dark:text-gray-400 w-7 text-center tabular-nums">{bufferLabel}</span>
            <button
              onClick={() => adjustBuffer(15)}
              className="w-11 h-11 pointer-fine:w-9 pointer-fine:h-9 flex items-center justify-center rounded-lg text-sm font-bold text-gray-500 dark:text-gray-400 hover:bg-gray-200 dark:hover:bg-gray-800 transition-colors"
            >+</button>
          </div>
        )}
        <p className="text-xs text-gray-400 dark:text-gray-600 flex-1 truncate">
          {displaySongs.length} {displaySongs.length === 1 ? 'song' : 'songs'}
          {hasDurations && estimatedSec > 0 && ` · ${formatDuration(estimatedSec)}`}
        </p>
        {/* Setlist AI — suggest order + estimate time. Muted until a key is saved
            (tapping while muted opens Settings). Sits beside the gap/estimate. */}
        {displaySongs.length > 0 && (
          <span className="relative inline-flex shrink-0">
            <button
              onClick={() => { setAiReady(hasApiKey()); setAiMenuOpen(o => !o); }}
              title={aiReady ? 'AI — suggest order, estimate time' : 'AI — add your Anthropic key in Settings to enable'}
              aria-haspopup="menu" aria-expanded={aiMenuOpen}
              className={`flex items-center gap-1 h-8 px-2.5 text-xs rounded-lg border transition-colors ${
                aiReady
                  ? dark ? 'border-gray-700 text-gray-200 hover:text-white' : 'border-gray-300 text-gray-700 hover:text-gray-900'
                  : dark ? 'border-gray-800 text-gray-600' : 'border-gray-200 text-gray-400'
              }`}
            >
              {aiBusy ? <Loader2 size={12} className="animate-spin" /> : <Sparkles size={12} />} AI
            </button>
            {aiMenuOpen && (<>
              <div className="fixed inset-0 z-30" {...dismissOnOutside(() => setAiMenuOpen(false))} />
              <div role="menu" className={`absolute right-0 top-full mt-1 z-40 min-w-[13rem] rounded-xl border shadow-xl overflow-hidden ${dark ? 'bg-gray-900 border-gray-700' : 'bg-white border-gray-200'}`}>
                {aiReady ? (<>
                  <button role="menuitem" onClick={runSuggestOrder} disabled={displaySongs.length < 2}
                    className={`w-full text-left px-3 py-3 text-sm disabled:opacity-40 ${dark ? 'text-gray-200 hover:bg-gray-800' : 'text-gray-800 hover:bg-gray-100'}`}>Suggest set order</button>
                  <button role="menuitem" onClick={runEstimate}
                    className={`w-full text-left px-3 py-3 text-sm ${dark ? 'text-gray-200 hover:bg-gray-800' : 'text-gray-800 hover:bg-gray-100'}`}>Estimate set time</button>
                  <button role="menuitem" onClick={() => runSetSuggest()}
                    className={`w-full text-left px-3 py-3 text-sm ${dark ? 'text-gray-200 hover:bg-gray-800' : 'text-gray-800 hover:bg-gray-100'}`}>Suggest songs for this set</button>
                </>) : (
                  <button role="menuitem" onClick={() => { setAiMenuOpen(false); onOpenSettings?.(); }}
                    className={`w-full text-left px-3 py-3 text-sm ${dark ? 'text-gray-200 hover:bg-gray-800' : 'text-gray-800 hover:bg-gray-100'}`}>Set up AI…</button>
                )}
              </div>
            </>)}
          </span>
        )}
      </div>

      <div ref={listRef} data-phone-scroll className="flex-1 overflow-y-auto">
        {displaySongs.length === 0 && (
          <p className="px-4 py-6 text-xs text-gray-400 dark:text-gray-600 text-center">No songs yet — tick songs in the Library and use Add to… → Set….</p>
        )}
        <DndContext
          sensors={sensors}
          collisionDetection={closestCenter}
          onDragStart={e => setDragId(e.active.id)}
          onDragOver={e => setOverId(e.over?.id ?? null)}
          onDragEnd={handleDragEnd}
          onDragCancel={() => { setOverId(null); setDragId(null); }}
        >
          <SortableContext items={displaySongs.map(s => s.id)} strategy={verticalListSortingStrategy}>
            <LongList
              count={displaySongs.length}
              scrollRef={listRef}
              keyOf={i => displaySongs[i].id}
              estimate={() => 53}
              keep={dragId ? displaySongs.findIndex(s => s.id === dragId) : -1}
              renderRow={idx => { const song = displaySongs[idx]; return (
              <SortableSongRow
                key={song.id}
                song={song}
                idx={idx}
                dark={dark}
                draggable={sortMode === 'custom'}
                isSelected={song.id === selectedSongId}
                isOver={sortMode === 'custom' && song.id === overId && song.id !== selectedSongId}
                onSelect={() => selectSong(song.id)}
                onPresent={() => onPresent?.(displaySongs, idx)}
                onEdit={() => onEdit?.(song, idx, displaySongs)}
                onRemove={() => handleRemove(song.id)}
              />
            ); }}
            />
          </SortableContext>
        </DndContext>
      </div>

      {/* Songs that would fit this set — same dialog the Library's "Songs to
          learn" uses, different brief. */}
      <SongSuggestionsDialog
        open={sugOpen} onClose={() => { cancelAi('suggestSet'); setSugOpen(false); }} dark={dark} border={border}
        heading="Songs for this set"
        waitingLabel="Finding songs that fit…"
        emptyText="Nothing obvious fits this set. Try again once it has a few more songs in it."
        footerNote="Suggestions — difficulty is an estimate. Links open real chord sources."
        busy={sugBusy} error={sugErr} results={sugResults} stage={sugStage}
        usedModel={sugModel} onRetry={m => runSetSuggest(m)}
        matchInLibrary={s => matchLibrarySong(songs, s.title, s.artist)}
        isInSet={song => (set.songIds || []).includes(song.id)}
        // Appended, not inserted: a suggestion has no opinion about WHERE in
        // the set it belongs, and dropping it into the middle would move songs
        // whose order somebody chose. sortMode goes to custom for the same
        // reason the drag handles do — an explicit order is now in play.
        onAddToSet={song => {
          if ((set.songIds || []).includes(song.id)) return;
          onUpdateSet({ ...set, songIds: [...(set.songIds || []), song.id], sortMode: 'custom' });
        }}
      />

      {/* Suggested order */}
      {orderResult && (
        /* No scrim on the AI dialogs: each is about the set or library behind
           it, and dimming that hides what you are deciding about. */
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeOrder(), false)}>
          <div onClick={e => e.stopPropagation()} className={`w-full max-w-md max-h-[80vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
            <div className="flex items-start justify-between gap-3">
              <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Suggested set order</h2>
              <CloseCircle dark={dark} onClick={() => closeOrder()} className="-mt-4 -mr-4" />
            </div>
            {orderResult.loading && (() => {
              const p = stageProgress(orderStage, ORDER_STAGE);
              return <AiProgress label={p.label} detail={p.detail} percent={orderStage?.pct ?? p.percent} dark={dark} onCancel={closeOrder} />;
            })()}
            {!orderResult.loading && orderResult.error && <p className="text-sm text-red-500">{orderResult.error}</p>}
            {!orderResult.loading && !orderResult.error && orderResult.order.length > 0 && (<>
              {orderResult.summary && <p className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>{orderResult.summary}</p>}
              <ol className="flex flex-col gap-1">
                {orderResult.order.map((p, i) => (
                  <li key={i} className={`flex items-center gap-2 text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>
                    <span className={`w-5 text-right tabular-nums ${dark ? 'text-gray-500' : 'text-gray-400'}`}>{i + 1}.</span>
                    <span className="truncate">{displaySongs[p - 1]?.metadata?.title || 'Untitled'}</span>
                  </li>
                ))}
              </ol>
              <div className="flex gap-2">
                <button onClick={() => applyOrder(orderResult.order)} className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors">Apply</button>
              </div>
            </>)}
          </div>
        </div>
      )}

      {/* Estimate set time — reasoned breakdown, gigging-musician style. */}
      {timeResult && (() => {
        const d = timeResult.data;
        const fmtMin = (m) => m >= 60 ? `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, '0')}m` : `${m}m`;
        let rows = null, totalLow = 0, totalHigh = 0;
        if (d) {
          const estBy = new Map(d.songs.map(e => [e.n, parseDuration(e.duration)]));
          const musicSec = displaySongs.reduce((sum, s, i) => {
            const known = parseDuration(s.metadata?.duration);
            return sum + (known > 0 ? known : (estBy.get(i + 1) || 0));
          }, 0);
          const musicMin = Math.round(musicSec / 60);
          totalLow = musicMin + d.gapsLowMin + d.breakMin + d.topTailMin;
          totalHigh = musicMin + d.gapsHighMin + d.breakMin + d.topTailMin;
          rows = [
            { label: `Music (${displaySongs.length} songs)`, val: fmtMin(musicMin) },
            { label: `Song gaps (${gapCount})`, val: d.gapsLowMin === d.gapsHighMin ? fmtMin(d.gapsLowMin) : `${d.gapsLowMin}–${d.gapsHighMin}m` },
            ...(d.breakMin > 0 ? [{ label: 'Break', val: fmtMin(d.breakMin) }] : []),
            { label: 'Top & tail', val: fmtMin(d.topTailMin) },
          ];
        }
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => closeTime(), false)}>
            <div onClick={e => e.stopPropagation()} className={`w-full max-w-sm max-h-[85vh] overflow-y-auto rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
              <div className="flex items-start justify-between gap-3">
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Estimated set time</h2>
                <CloseCircle dark={dark} onClick={() => closeTime()} className="-mt-4 -mr-4" />
              </div>
              {timeResult.loading && (() => {
                const p = stageProgress(timeStage, TIME_STAGE);
                return <AiProgress label={p.label} detail={p.detail} percent={timeStage?.pct ?? p.percent} dark={dark} onCancel={closeTime} />;
              })()}
              {!timeResult.loading && timeResult.error && <p className="text-sm text-red-500">{timeResult.error}</p>}
              {!timeResult.loading && d && (<>
                <p className={`text-2xl font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>{totalLow === totalHigh ? fmtMin(totalLow) : `${fmtMin(totalLow)} – ${fmtMin(totalHigh)}`}</p>
                <div className="flex flex-col gap-1">
                  {rows.map((r, i) => (
                    <div key={i} className={`flex items-center justify-between gap-3 text-sm ${dark ? 'text-gray-300' : 'text-gray-700'}`}>
                      <span>{r.label}</span>
                      <span className="tabular-nums shrink-0">{r.val}</span>
                    </div>
                  ))}
                  <div className={`flex items-center justify-between gap-3 text-sm font-semibold pt-1 mt-1 border-t ${dark ? 'border-gray-700 text-white' : 'border-gray-200 text-gray-900'}`}>
                    <span>Total</span>
                    <span className="tabular-nums shrink-0">{totalLow === totalHigh ? fmtMin(totalLow) : `${fmtMin(totalLow)}–${fmtMin(totalHigh)}`}</span>
                  </div>
                </div>
                {d.notes && <p className={`text-sm ${dark ? 'text-gray-300' : 'text-gray-700'}`}>{d.notes}</p>}
                {d.songs.length > 0 && (<>
                  <p className={`text-xs ${dark ? 'text-gray-500' : 'text-gray-400'}`}>AI-estimated {d.songs.length} song{d.songs.length === 1 ? '' : 's'} without a duration.</p>
                  <AiCaution dark={dark}>AI can get things wrong — these lengths are estimates, so treat the total as a guide.</AiCaution>
                  <div className="flex gap-2">
                    <button onClick={saveEstimates} className="flex-1 min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors">Save song estimates</button>
                  </div>
                </>)}
              </>)}
            </div>
          </div>
        );
      })()}

    </div>
  );
}

// ---- Library view -----------------------------------------------------------

export default function LibraryView({ songs, sets, books = [], onNewSong, onOpenSong, onOpenSongFromList, onImport, onRefresh, onDeleteSongs, onPresent, onEditSong, presenting = false }) {
  const { theme, updatePref, chordColor, accidentals, instrument, symbols, aiLevel, genres, favoriteArtists, personalizeFromLibrary, libraryColumnsOnTablet } = usePrefs();
  const dark = theme === 'dark';
  const searchInputRef = useRef(null);

  // AI key presence — the Suggest button shows muted until a key is saved, kept
  // live via the same events Settings fires when the key is saved/removed.
  const [aiReady, setAiReady] = useState(hasApiKey());
  useEffect(() => {
    const refresh = () => setAiReady(hasApiKey());
    window.addEventListener('cue:ai-key', refresh);
    window.addEventListener('storage', refresh);
    return () => { window.removeEventListener('cue:ai-key', refresh); window.removeEventListener('storage', refresh); };
  }, []);
  // "Suggest songs to learn" discovery dialog.
  const [aiMenuOpen, setAiMenuOpen]         = useState(false);
  const [suggestOpen, setSuggestOpen]       = useState(false);
  const [suggestBusy, setSuggestBusy]       = useState(false);
  const [suggestResults, setSuggestResults] = useState(null); // null | array of picks
  const [suggestStage, setSuggestStage]     = useState(null);
  // LibraryView's OWN abort controllers. SetlistColumn has a separate set: this
  // file holds several components, and the setlist tools live in one of them
  // while Suggest songs to learn and Find duplicates live out here. Calling the
  // hook once in the other component left these two referencing an identifier
  // that does not exist in this scope — a crash the build cannot see, because an
  // undeclared name is only an error when it is reached.
  const { startAi, cancelAi } = useAiAbort();
  // Also needed by handleRetryPdf below, which referenced `user` without ever
  // obtaining it — SetsColumn has its own useAuth() and this component had
  // none, so Retry PDF upload from a library row threw on its first line.
  // `user?.id` does not soften that: optional chaining guards a null VALUE, not
  // an undeclared NAME.
  const { user } = useAuth();
  const [suggestErr, setSuggestErr]         = useState('');
  async function runSuggest(model) {
    if (!hasApiKey()) { openAiSettings(); return; }
    setSuggestOpen(true); setSuggestBusy(true); setSuggestErr(''); setSuggestResults(null); setSuggestStage(null);
    setSuggestModel(model);
    try {
      // Only send the library when "Personalize from my library" is on.
      const haveTitles = personalizeFromLibrary
        ? songs.filter(isMine).map(s => [s.metadata?.artist, s.metadata?.title].filter(Boolean).join(' — ')).filter(Boolean)
        : [];
      const res = await suggestSongsToLearn({ instrument, level: aiLevel, genres, artists: favoriteArtists, haveTitles, model,
        onStage: st => setSuggestStage(prev => advanceStage(prev, st, SUGGEST_STAGE)), signal: startAi('suggestLearn') });
      setSuggestResults(res);
    } catch (e) {
      if (e?.code === 'aborted') return;
      setSuggestErr(e?.message || 'Couldn’t get suggestions. Try again.');
    } finally {
      setSuggestBusy(false);
    }
  }
  // "Recommend a set" — its answer is the Library's own ticks (see the dialog).
  const [recommendOpen, setRecommendOpen] = useState(false);
  // "Write a song" — its answer is a new song in My songs, opened in the editor.
  const [writeOpen, setWriteOpen] = useState(false);
  // "Find duplicates" dialog.
  const [dupOpen, setDupOpen]     = useState(false);
  const [dupBusy, setDupBusy]     = useState(false);
  const [dupGroups, setDupGroups] = useState(null); // null | array of { reason, songs }
  const [dupErr, setDupErr]       = useState('');
  // Model that produced what is on screen, so the escalate offer knows whether
  // there is anything left above it. undefined = the current tier's model.
  const [dupModel, setDupModel]   = useState(undefined);
  const [suggestModel, setSuggestModel] = useState(undefined);
  // TWO PASSES, and the first one is not AI.
  //
  // This used to hand the whole library to Claude and ask it to spot repeats,
  // which is right for "(Live)", a typo or an alternate spelling — and wrong for
  // two rows that are character-for-character identical. Asked to do both at once
  // over hundreds of songs it missed the easy half: importing a set doubled a
  // dozen songs and the scan reported nothing.
  //
  // So the certain duplicates are found here, locally and instantly, and the model
  // is asked only about what is left. Its list is shorter, so its recall is better
  // on the cases that actually need judgement.
  async function runFindDuplicates(model) {
    setDupOpen(true); setDupBusy(true); setDupErr(''); setDupGroups(null);
    setDupModel(model);

    const { groups: certain, claimed } = duplicateGroups(shelfSongs);

    // The certain pass needs no key. Show it and stop rather than sending
    // somebody to Settings for the half that costs nothing.
    if (!hasApiKey()) { setDupGroups(certain); setDupBusy(false); return; }

    try {
      const rest = shelfSongs.filter(s => !claimed.has(s.id));
      const fuzzy = rest.length >= 2
        ? await findDuplicateSongs({ songs: rest, model, signal: startAi('dup') })
        : [];
      setDupGroups([...certain, ...fuzzy]);
    } catch (e) {
      if (e?.code === 'aborted') return;
      // What the local pass found still stands. Only report a failure when there
      // is nothing to show, since the error branch replaces the list.
      setDupGroups(certain);
      if (certain.length === 0) setDupErr(e?.message || 'Couldn’t scan for duplicates. Try again.');
    } finally {
      setDupBusy(false);
    }
  }
  // Rename a song from the duplicates list. The non-destructive way out: when you
  // cannot tell which copy is better, keeping both and telling them apart is a
  // legitimate answer, and until now the only options were delete one or be warned
  // about it forever.
  //
  // Safe in a way deleting is not: the song keeps its id, so every set using it
  // still works.
  const [dupRenameId, setDupRenameId]     = useState(null);
  const [dupRenameText, setDupRenameText] = useState('');
  // The group being compared, or null. Holds the songs rather than an index, so
  // renaming or deleting inside the comparison cannot leave it pointing at a row
  // that has moved.
  const [compareGroup, setCompareGroup]   = useState(null);

  function startDupRename(song) {
    setDupRenameId(song.id);
    setDupRenameText(song.metadata?.title || '');
  }

  async function commitDupRename(song) {
    const trimmed = dupRenameText.trim();
    setDupRenameId(null);
    if (!trimmed || trimmed === song.metadata?.title) return;
    // Spread the whole song so nothing is dropped, and note what is NOT passed
    // afresh: updatedAt. A rename is how you disambiguate two copies, and bumping
    // the edit date would destroy the created/edited pair that identifies which
    // one arrived in an import — the very evidence you renamed them to preserve.
    await saveSong({ ...song, metadata: { ...song.metadata, title: trimmed } });
    // Patch the row in place rather than re-running the scan. Renaming resolves
    // the group — the title is part of the content signature, so the two are no
    // longer identical nor same-titled — and having the group vanish under you
    // mid-list would be disorienting. It is gone next time you scan.
    setDupGroups(gs => (gs || []).map(g => ({
      ...g,
      songs: g.songs.map(x => (x.id === song.id
        ? { ...x, metadata: { ...x.metadata, title: trimmed } }
        : x)),
    })));
    onRefresh();
  }

  // Delete a song from within the duplicates dialog, then drop it from the view
  // (and any group that falls below two members).
  function deleteFromDup(id) {
    setSongDeleteConfirm({ ids: [id], source: 'dup' });
  }

  // The welcome, the first time Cue opens here. The key is the old tour's, so
  // nobody who has seen that is welcomed again.
  const [showWelcome, setShowWelcome] = useState(() => !localStorage.getItem('cue:onboarding_done'));
  const welcomeSeen = () => localStorage.setItem('cue:onboarding_done', '1');
  const closeWelcome = () => { welcomeSeen(); setShowWelcome(false); };

  // Track which songs have local ink annotations (for pencil badge in song rows).
  // Reloaded on mount and whenever the document regains focus (e.g. after a Present session).
  const [annotatedSongIds, setAnnotatedSongIds] = useState(() => new Set());

  // songId -> the sets using it. One pass, so the duplicates list can say what
  // deleting a copy would break without rescanning every set per row.
  const setsBySongId = useMemo(() => {
    const m = new Map();
    for (const st of sets) {
      for (const id of st.songIds || []) {
        if (!m.has(id)) m.set(id, []);
        m.get(id).push(st.name);
      }
    }
    return m;
  }, [sets]);

  // ---- "Remove the extras" ----------------------------------------------------
  //
  // One tap for an Identical group, where there is genuinely nothing to decide:
  // the copies are character-for-character the same song, so keeping any one of
  // them loses nothing. An import can make a dozen of these at once, and clearing
  // them a row at a time is one Delete plus one confirm each.
  //
  // ONLY for the Identical groups. "Same title and artist" means the content has
  // diverged — one of them has been edited — and picking a survivor there is a
  // judgement, which is what Compare and the row facts are for.
  //
  // WHICH COPY SURVIVES, in order:
  //   1. the one with ink. Annotations live in their own store keyed by song id,
  //      are in no export and no backup, and are the only thing deleting a copy
  //      destroys for good.
  //   2. the one more sets use — fewer references to repoint.
  //   3. the oldest. After an import the original is the one that was already
  //      filed; the newcomer carries today's dates.
  //
  // INK ON TWO COPIES BLOCKS IT. Two sets of annotations cannot be merged into one
  // song, so either choice throws some away — a decision, not a tidy-up. The
  // button is withheld and the "Has ink" marks on the rows say why.
  function extrasPlan(group) {
    if (!group?.certain || !/^Identical/.test(group.reason || '')) return null;
    const list = group.songs || [];
    if (list.length < 2) return null;
    const inked = list.filter(x => annotatedSongIds.has(x.id));
    if (inked.length > 1) return { blocked: 'ink' };
    const ranked = [...list].sort((a, b) => {
      const ai = annotatedSongIds.has(a.id) ? 1 : 0, bi = annotatedSongIds.has(b.id) ? 1 : 0;
      if (ai !== bi) return bi - ai;
      const an = (setsBySongId.get(a.id) || []).length, bn = (setsBySongId.get(b.id) || []).length;
      if (an !== bn) return bn - an;
      return String(a.createdAt || '').localeCompare(String(b.createdAt || ''));
    });
    const [keeper, ...extras] = ranked;
    // Sets that point at a copy which is about to go. They are not broken by
    // this — they are repointed at the keeper first, below.
    const extraIds = new Set(extras.map(x => x.id));
    const repoint = sets.filter(st => (st.songIds || []).some(id => extraIds.has(id))).map(st => st.name);
    return { keeper, extras, repoint };
  }

  // Repoint, THEN delete — and in that order for a reason. handleDeleteSongs
  // runs removeSongFromAllSets, so deleting first would drop the song out of every
  // set that used it and leave a set one song shorter. Moving the references to
  // the keeper first means the set still holds the same song, by a different id.
  //
  // Safe because the copies are identical: a set repointed this way plays exactly
  // what it played before, same words, same chords, same key.
  async function applyRemoveExtras({ keeperId, extraIds }) {
    const extras = new Set(extraIds);
    for (const st of sets) {
      const ids = st.songIds || [];
      if (!ids.some(id => extras.has(id))) continue;
      // Collapse onto the keeper: if the set referenced the keeper AND an extra,
      // or two extras, it must end up with ONE entry, not the same id twice —
      // a set holding a duplicate id breaks reordering, which keys on it.
      let seen = false;
      const next = [];
      for (const id of ids) {
        const isDup = extras.has(id) || id === keeperId;
        if (!isDup) { next.push(id); continue; }
        if (seen) continue;
        seen = true;
        next.push(keeperId);
      }
      await saveSet({ ...st, songIds: next });
    }
    await onDeleteSongs(extraIds);
    setDupGroups(gs => (gs || [])
      .map(g => ({ ...g, songs: g.songs.filter(x => !extras.has(x.id)) }))
      .filter(g => g.songs.length >= 2));
    setSongDeleteConfirm(null);
    onRefresh();
  }
  // Which songs carry ink, for the pencil badge on a row.
  //
  // Waits for pending writes first. Ink is saved through a queue, so the moment
  // this most needs to be right — just back from Present, where the last stroke
  // or a Clear is still in flight — is exactly when an unflushed read gives the
  // previous answer.
  // Not on the way out: a read begun then can be left unfinished (storage.js, letGo).
  const reloadAnnotated = useCallback(() => {
    if (document.visibilityState !== 'visible') return;
    flushAllAnnotationQueues().then(() => loadAnnotatedSongIds()).then(setAnnotatedSongIds);
  }, []);

  useEffect(() => {
    reloadAnnotated();
    document.addEventListener('visibilitychange', reloadAnnotated);
    window.addEventListener('focus', reloadAnnotated);
    window.addEventListener('cue:library-restored', reloadAnnotated);
    return () => {
      document.removeEventListener('visibilitychange', reloadAnnotated);
      window.removeEventListener('focus', reloadAnnotated);
      window.removeEventListener('cue:library-restored', reloadAnnotated);
    };
  }, [reloadAnnotated]);

  // COMING BACK FROM PRESENT. Present is rendered over the Library rather than
  // in place of it, so this view never unmounts and nothing above fires: no
  // focus, no visibility change, no remount. The badge was therefore whatever it
  // had been when the Library last loaded — which is why annotating straight
  // from the Library left no badge, while going via the editor (which DOES
  // unmount this view) worked. Same reason a Clear in Present left the badge
  // behind until the editor was visited.
  useEffect(() => {
    if (!presenting) reloadAnnotated();
  }, [presenting, reloadAnnotated]);

  // Which songs go out in a set you publish, and whether this device has
  // changes it has not sent.
  //
  // READ, NOT OWNED. SetsColumn owns the publish/share actions and their state;
  // this only reads the same localStorage cache to label a row, and recomputes
  // whenever the library reloads — which is what onRefresh does after a publish.
  // Hoisting SetsColumn's state to share it would be the wrong fix for a badge.
  //
  // A song can sit in two published sets and be in step with one, behind the
  // other. One dot cannot say both, so amber means behind in AT LEAST one —
  // the conservative read, and the one you would act on.
  //
  // The comparison is `updatedAt` against the set's published time, the same
  // arithmetic the set's own row uses for SEND CHANGES. It inherits that rule's
  // flaw too: a song changed and changed back still reads amber until the set is
  // republished, because nothing compares content here.
  const sharedSongs = useMemo(() => {
    const m = new Map();
    if (!user) return m;                      // unverifiable while signed out
    const published = loadPublishedSets();
    for (const set of sets) {
      const publishedAt = published[set.id];
      if (!publishedAt) continue;
      for (const id of set.songIds || []) {
        const song = songs.find(x => x.id === id);
        if (!song) continue;
        const behind = (song.updatedAt || '') > publishedAt;
        if (behind || !m.has(id)) m.set(id, behind ? 'behind' : 'insync');
      }
    }
    return m;
  }, [songs, sets, user]);

  const [highlightedSongId, setHighlightedSongId] = useState(() => sessionStorage.getItem('cue:lib_highlighted_id') || null);

  const [search, setSearch]             = useState(() => sessionStorage.getItem('cue:lib_search') || '');
  const [sortBy, setSortBy]             = useState(() => sessionStorage.getItem('cue:lib_sort') || 'title');
  // '' is a real filter — the "No artist" group — so only a MISSING key means
  // none. `|| null` used to turn '' back into null, and Edit returned you to
  // the artist list instead of the group you were in.
  const [artistFilter, setArtistFilter] = useState(() => sessionStorage.getItem('cue:lib_artist_filter'));
  const [keyFilter, setKeyFilter]       = useState(() => sessionStorage.getItem('cue:lib_key_filter') || null);

  const [selected, setSelected]       = useState(new Set());
  // In-app song-delete confirmation — replaces native confirm(), which is
  // suppressed in the installed iOS PWA (so the delete never ran). `source`
  // says what to tidy up afterwards: 'bulk' clears the selection, 'dup' prunes
  // the duplicates dialog.
  // `plan` is set only by "Remove the extras": { keeper, repoint } drives the
  // confirmation's wording, since that route says what SURVIVES, not just how
  // many go.
  const [songDeleteConfirm, setSongDeleteConfirm] = useState(null); // null | { ids, source, plan }
  const [exportDropOpen, setExportDropOpen] = useState(false);
  const [exportInk, setExportInk] = useState(false);
  const [addToSetOpen, setAddToSetOpen] = useState(false); // create/select-target dialog
  const [addToBookOpen, setAddToBookOpen] = useState(false); // AddToBookDialog, for the ticked songs
  const [addMenuOpen, setAddMenuOpen]   = useState(false); // the toolbar's "Add to…" menu: Set… / Book…
  const [newSetName, setNewSetName]     = useState('');
  const [setPickerSearch, setSetPickerSearch] = useState(''); // filter for the picker list
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [getCueOpen, setGetCueOpen] = useState(false);
  const [videosOpen, setVideosOpen] = useState(false);
  // Which section Settings should arrive on. 'ai' for the routes that open it
  // BECAUSE no key is saved; null for the plain gear, which opens everything shut.
  const [settingsSection, setSettingsSection] = useState(null);
  const openAiSettings = () => { setSettingsSection('ai'); setSettingsOpen(true); };
  const [activeSetId, setActiveSetId] = useState(() => sessionStorage.getItem('cue:active_set_id') || null);

  // ---- Portrait single-panel mode --------------------------------------------
  // `stacked` drives the one-panel-at-a-time layout and its selector; desktop
  // and any landscape device render as before. `isPhonePortrait` (phone width
  // only) still gates the phone-only header cosmetics, which a roomier iPad
  // portrait header does not need.
  //
  // A TABLET in portrait can opt out and keep the three columns (Settings). A
  // phone cannot, at any setting — see utils/libraryLayout.js. The columns are
  // tight at 768-1024pt, which is why it collapses by default and why this is a
  // preference rather than a new rule.
  const stacked = shouldStack({
    portraitPanels:  usePortraitPanels(),
    tabletPortrait:  useTabletPortrait(),
    columnsOnTablet: libraryColumnsOnTablet,
  });
  const isPhonePortrait = useIsPhonePortrait();
  const phoneWide = useIsNarrow(640); // an upright phone
  const [phonePanel, setPhonePanel] = useState(loadPhonePanel);
  useEffect(() => {
    try { localStorage.setItem(PHONE_PANEL_KEY, phonePanel); } catch { /* ignore */ }
  }, [phonePanel]);

  // Each panel scrolls in its own element, marked data-phone-scroll. The Library
  // column has TWO (artist list vs song list) but only ever renders one, so a
  // query scoped to the active panel resolves whichever is live.
  const layoutRef = useRef(null);
  const getPhoneScrollEl = () => (
    stacked
      ? layoutRef.current?.querySelector(`[data-phone-panel="${phonePanel}"] [data-phone-scroll]`) ?? null
      : null
  );
  const pillHidden = useAutoHideOnScroll(getPhoneScrollEl, `${stacked}:${phonePanel}`);

  // Give the live scroller room to clear the pill. Applied to the element rather
  // than via props so SetsColumn/SetlistColumn keep their existing APIs.
  useEffect(() => {
    const el = getPhoneScrollEl();
    if (!el) return;
    const prev = el.style.paddingBottom;
    el.style.paddingBottom = PILL_CLEARANCE;
    return () => { el.style.paddingBottom = prev; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stacked, phonePanel, sortBy, artistFilter, search, sets.length, songs.length]);

  useEffect(() => { sessionStorage.setItem('cue:lib_search', search); }, [search]);
  useEffect(() => { sessionStorage.setItem('cue:lib_sort', sortBy); }, [sortBy]);
  useEffect(() => {
    if (keyFilter) sessionStorage.setItem('cue:lib_key_filter', keyFilter);
    else sessionStorage.removeItem('cue:lib_key_filter');
  }, [keyFilter]);
  useEffect(() => {
    if (artistFilter !== null) sessionStorage.setItem('cue:lib_artist_filter', artistFilter);
    else sessionStorage.removeItem('cue:lib_artist_filter');
  }, [artistFilter]);

  // ---- Where the lists were scrolled to ---------------------------------------
  // Present opens OVER the Library, so it is still there, scrolled where you
  // left it, when Present closes. The editor REPLACES it: coming back mounts a
  // new Library, and the song list started at the top. The sort and filters
  // already came back through sessionStorage; now the scroll does too.
  //
  // Restored once, on the first render that has songs to scroll through — not
  // whenever a list mounts, or tapping an artist would jump into that artist's
  // songs at the old position. And re-recorded whenever the view changes, so the
  // position saved is always the one for the list you are looking at.
  const songListRef = useRef(null);
  const artistListRef = useRef(null);
  const scrollMemo = useRef(null);
  if (scrollMemo.current === null) {
    try { scrollMemo.current = JSON.parse(sessionStorage.getItem('cue:lib_scroll')) || {}; } catch { scrollMemo.current = {}; }
  }
  const scrollRestored = useRef(false);
  // What the Library shows: My songs, All songs, a book or a shelf (books.js).
  // Remembered on this device — a per-viewer convenience, so browser storage.
  const [libView, setLibViewState] = useState(() => {
    try { return JSON.parse(localStorage.getItem('cue:library_view')) || MY_SONGS; } catch { return MY_SONGS; }
  });
  const setLibView = (next) => {
    setLibViewState(next);
    try { localStorage.setItem('cue:library_view', JSON.stringify(next)); } catch { /* private mode */ }
  };
  const shownView = normalizeView(libView, books);
  const shelfSongs = useMemo(() => songsInView(songs, shownView, books),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [songs, books, shownView.kind, shownView.id]);
  // Inside one book, or in My songs, a row needn't say which book it is from.
  const mixed = shownView.kind === 'all' || shownView.kind === 'shelf';
  const bookNameOf = useMemo(() => new Map(books.map(b => [b.id, b.name])), [books]);
  const bookNamesOf = (song) => (mixed ? booksOf(song).map(id => bookNameOf.get(id)).filter(Boolean).join(', ') : '');
  const [booksOpen, setBooksOpen] = useState(false);
  const [bookEdit, setBookEdit] = useState(null);   // a book or shelf in BookDialog
  async function saveBookEdit({ name, shelfId, newShelf }) {
    const rec = bookEdit;
    let shelf = shelfId;
    if (newShelf) shelf = (await saveBookRecord({ kind: 'shelf', name: newShelf })).id;
    const saved = await saveBookRecord(rec.kind === 'book' ? { ...rec, name, shelfId: shelf } : { ...rec, name });
    setBookEdit(null);
    await onRefresh();
    // A new shelf opens on itself, so you see it is there.
    if (!rec.id && rec.kind === 'shelf') setLibView({ kind: 'shelf', id: saved.id });
  }
  async function removeBookEdit() {
    const rec = bookEdit;
    if (rec.kind === 'book') await removeBook(rec.id); else await removeShelf(rec.id);
    setBookEdit(null);
    if (shownView.id === rec.id) setLibView(MY_SONGS);
    setSelected(new Set());
    await onRefresh();
  }
  // Merge the book being edited into another; a view of it shows the other.
  async function mergeBookEdit(intoId) {
    const rec = bookEdit;
    await mergeBooks(rec.id, intoId);
    setBookEdit(null);
    if (shownView.id === rec.id) setLibView({ kind: 'book', id: intoId });
    setSelected(new Set());
    await onRefresh();
  }
  // "Show them", after a songbook import: open the set it made, or — when it
  // made none — the whole library newest first, unfiltered, from the top, which
  // is where the new songs are.
  useEffect(() => {
    const show = (e) => {
      const setId = e.detail?.setId;
      if (setId) { setActiveSetId(setId); setPhonePanel('setlist'); return; }
      // Songs that came in as a book: open the book.
      if (e.detail?.bookId) setLibView({ kind: 'book', id: e.detail.bookId });
      setSearch(''); setArtistFilter(null); setKeyFilter(null); setSortBy('newest');
      setPhonePanel('library');
      if (songListRef.current) songListRef.current.scrollTop = 0;
    };
    window.addEventListener('cue:show-imported', show);
    return () => window.removeEventListener('cue:show-imported', show);
  }, []);
  const saveScroll = () => {
    const m = scrollMemo.current;
    if (songListRef.current) m.songs = songListRef.current.scrollTop;
    if (artistListRef.current) m.artists = artistListRef.current.scrollTop;
    try { sessionStorage.setItem('cue:lib_scroll', JSON.stringify(m)); } catch { /* private mode */ }
  };
  useLayoutEffect(() => {
    if (scrollRestored.current || songs.length === 0) return;
    scrollRestored.current = true;
    const m = scrollMemo.current;
    if (songListRef.current && m.songs) songListRef.current.scrollTop = m.songs;
    if (artistListRef.current && m.artists) artistListRef.current.scrollTop = m.artists;
  });
  useEffect(() => {
    if (scrollRestored.current) saveScroll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sortBy, artistFilter, keyFilter, search]);
  useEffect(() => {
    if (activeSetId) sessionStorage.setItem('cue:active_set_id', activeSetId);
    else sessionStorage.removeItem('cue:active_set_id');
  }, [activeSetId]);

  const activeSet = sets.find(s => s.id === activeSetId) || null;

  const filtered = shelfSongs.filter(s => {
    if (!search.trim()) return true;
    const q = normSearch(search);
    // By Artist searches artist names only: the box narrows the artist list,
    // and the songs behind it are just the matching artists' songs. A title
    // search belongs in By Title.
    if (sortBy === 'artist') return normSearch(s.metadata?.artist).includes(q);
    return (
      normSearch(s.metadata?.title).includes(q) ||
      normSearch(s.metadata?.artist).includes(q) ||
      normSearch(effectiveKey(s)).includes(q)
    );
  });

  const artistFiltered = artistFilter !== null ? filtered.filter(s => (s.metadata?.artist || '') === artistFilter) : filtered;
  const keyFiltered    = keyFilter ? artistFiltered.filter(s => effectiveKey(s) === keyFilter) : artistFiltered;
  // 'shared' narrows rather than reorders, exactly like the Sets panel — and it
  // narrows to songs with a share relationship in EITHER DIRECTION: copied in
  // from someone's shared set, or going out in a set you publish.
  //
  // It used to mean only the first. That was the whole of sharing when it was
  // written, and it quietly became half of it once publishing existed — so the
  // one filter named after sharing could not find the songs you share. The two
  // dots on a row are the two halves; this is the filter that matches them.
  const sharedFiltered = sortBy === 'shared'
    ? keyFiltered.filter(s => !!s.copiedFrom || sharedSongs.has(s.id))
    : keyFiltered;

  const sorted = [...sharedFiltered].sort((a, b) => {
    // 'checked' floats selected rows to the top LIVE (recomputes as `selected`
    // changes), A–Z within each group.
    if (sortBy === 'checked') {
      const ca = selected.has(a.id), cb = selected.has(b.id);
      if (ca !== cb) return ca ? -1 : 1;
      return (a.metadata?.title || '').localeCompare(b.metadata?.title || '');
    }
    if (sortBy === 'title')  return (a.metadata?.title  || '').localeCompare(b.metadata?.title  || '');
    if (sortBy === 'newest') return (b.updatedAt || '').localeCompare(a.updatedAt || '');
    if (sortBy === 'oldest') return (a.updatedAt || '').localeCompare(b.updatedAt || '');
    // Artist and key group songs; within a group, A–Z by title. Without the
    // tie-break an artist's songs came out in storage order, which looked random.
    if (sortBy === 'artist') return (a.metadata?.artist || '').localeCompare(b.metadata?.artist || '')
                                 || (a.metadata?.title || '').localeCompare(b.metadata?.title || '');
    if (sortBy === 'key')    return effectiveKey(a).localeCompare(effectiveKey(b))
                                 || (a.metadata?.title || '').localeCompare(b.metadata?.title || '');
    // 'shared' has no ordering of its own — list alphabetically, the library's
    // default, so the filtered set reads like the normal list, just narrowed.
    if (sortBy === 'shared') return (a.metadata?.title || '').localeCompare(b.metadata?.title || '');
    return 0;
  });

  const uniqueKeys = [...new Set(shelfSongs.map(effectiveKey).filter(Boolean))].sort((a, b) => a.localeCompare(b));

  // Counted in one pass: a filter of the whole library per artist was a
  // songbook's 2,000 artists times its 4,600 songs on every render.
  const artists = useMemo(() => {
    if (sortBy !== 'artist') return null;
    const q = normSearch(search.trim());
    const counts = new Map();
    for (const s of shelfSongs) if (s.metadata?.artist) counts.set(s.metadata.artist, (counts.get(s.metadata.artist) || 0) + 1);
    return [...counts.keys()]
      .filter(name => !q || normSearch(name).includes(q))
      .sort((a, b) => a.localeCompare(b)).map(name => ({ name, count: counts.get(name) }));
  }, [shelfSongs, sortBy, search]);

  async function handleDuplicate(song) {
    const newId = await saveSong({
      id: null,
      metadata: { ...song.metadata, title: (song.metadata?.title || 'Untitled') + ' (Copy)' },
      text: song.text,
      chordStyle: song.chordStyle,
      diagramScale: song.diagramScale,
      chordPrefs: song.chordPrefs,
      displayKey: song.displayKey,
      type: song.type,
      pedalActive: song.pedalActive,
      fullPage: song.fullPage,
      pdf: song.pdf,
      pdfRotate: song.pdfRotate,
      pdfPageTurns: song.pdfPageTurns,
      pdfStops: song.pdfStops,
    });
    // A pdf song's bytes live in a separate local store — copy them to the new id
    // so the duplicate renders. (Stage 1a: purely local.)
    if (song.type === 'pdf') {
      const blob = await loadPdfBlob(song.id);
      if (blob) await savePdfBlob(newId, blob);
    }
    onRefresh();
  }

  // Retry a failed PDF upload from the library row (the persistent counterpart to
  // the publish dialog's retry). Clears the amber warning on success.
  async function handleRetryPdf(song) {
    if (!user?.id) { alert('Sign in to upload PDFs to the cloud.'); return; }
    try {
      await uploadPdfBlob(song.id, user.id);
      await setPdfUploaded(song.id, true);
    } catch (err) {
      console.error('Retry PDF upload failed:', err);
      await setPdfUploaded(song.id, false);
      alert('PDF upload failed again. Check your connection and try once more.');
    }
    onRefresh();
  }

  // Row body: highlight the row (light blue) so you can see what you touched; the
  // ⋮ menu carries the per-song actions. Tapping the same row clears it.
  function highlightRow(id) {
    setHighlightedSongId(prev => {
      const next = prev === id ? null : id;
      if (next) sessionStorage.setItem('cue:lib_highlighted_id', next);
      else sessionStorage.removeItem('cue:lib_highlighted_id');
      return next;
    });
  }
  // Checkbox: toggle the row's membership in the multi-select set.
  function toggleChecked(id) {
    setSelected(prev => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      return next;
    });
  }
  function selectAll()   { setSelected(new Set(sorted.map(s => s.id))); }
  function deselectAll() { setSelected(new Set()); }
  function toggleSelectAll() { if (allVisibleSelected) deselectAll(); else selectAll(); }

  // Add the given song ids to a set by id, skipping any already present and
  // reporting the outcome. Alerts on success and on partial/duplicate.
  async function addIdsToSet(setId, ids) {
    const set = sets.find(s => s.id === setId);
    if (!set) return;
    const already = ids.filter(id => set.songIds.includes(id));
    const newIds  = ids.filter(id => !set.songIds.includes(id));
    const titleOf = id => songs.find(s => s.id === id)?.metadata?.title || 'That song';

    if (!newIds.length) {
      alert(already.length === 1
        ? `"${titleOf(already[0])}" is already in "${set.name}".`
        : `All ${already.length} selected songs are already in "${set.name}".`);
      return;
    }

    await saveSet({ ...set, songIds: [...set.songIds, ...newIds] });
    onRefresh();

    const base = `Added ${newIds.length} ${newIds.length === 1 ? 'song' : 'songs'} to "${set.name}".`;
    alert(already.length
      ? `${base} ${already.length} already there ${already.length === 1 ? 'was' : 'were'} skipped.`
      : base);
  }

  // Toolbar "Add to Set": ALWAYS open the picker so the destination is the set
  // the user explicitly taps for THIS action — never a silent fallback to
  // activeSetId or any other ambient selection. Those ambient sources can
  // disagree with what the user sees selected (the Sets-column highlight vs the
  // Setlist panel), which silently added songs to the wrong (previous) set.
  function handleAddSelectedToSet() {
    if (selected.size === 0) return;
    setNewSetName('');
    setSetPickerSearch('');
    setAddToSetOpen(true);
  }

  async function addSelectedToSetId(setId) {
    const ids = [...selected];
    await addIdsToSet(setId, ids);
    setSelected(new Set());
    setAddToSetOpen(false);
  }

  // Create a new set from the current selection (via the dialog), select it, and
  // exit select mode.
  async function createSetAndAddSelected() {
    const name = newSetName.trim();
    if (!name) return;
    const ids = [...selected];
    const saved = await saveSet({ id: null, name, songIds: ids, sortMode: 'custom' });
    setActiveSetId(saved.id);
    onRefresh();
    setSelected(new Set());
    setAddToSetOpen(false);
    alert(`Created "${name}" with ${ids.length} ${ids.length === 1 ? 'song' : 'songs'}.`);
  }

  // Success feedback (incl. the silent export-folder path) is centralized in
  // saveFilePicker; here we only surface a failure so it isn't silent.
  async function handleBackup() {
    try { await exportBackup(); }
    catch (err) { alert(`Backup failed: ${err?.message || err}`); }
  }

  function handleExportSelected() {
    const selectedSongs = sorted.filter(s => selected.has(s.id));
    if (selectedSongs.length === 0) return;
    if (selectedSongs.length === 1) {
      exportCho(selectedSongs[0]);
    } else {
      exportSongsZip(selectedSongs, selectionBook(selected, songs, books));
    }
    setExportDropOpen(false);
    setSelected(new Set());
  }

  function handleExportSelectedJson() {
    const selectedSongs = sorted.filter(s => selected.has(s.id));
    if (selectedSongs.length === 0) return;
    if (selectedSongs.length === 1) {
      exportSongJson(selectedSongs[0], { ink: exportInk });
    } else {
      exportSongsJson(selectedSongs, selectionBook(selected, songs, books), { ink: exportInk });
    }
    setExportDropOpen(false);
    setSelected(new Set());
  }

  // Share the selected song(s) as a .json via the OS share sheet (pick Mail to
  // email it as an attachment with a pre-filled subject), download fallback.
  async function handleShareSelected() {
    const selectedSongs = sorted.filter(s => selected.has(s.id));
    if (selectedSongs.length === 0) return;
    setExportDropOpen(false);
    try { await shareSongsJson(selectedSongs, selectionBook(selected, songs, books), { ink: exportInk }); } catch (err) { console.error('Share failed', err); }
    setSelected(new Set());
  }

  async function handleExportSelectedPdf(includeChords = false) {
    const selectedSongs = sorted.filter(s => selected.has(s.id));
    if (selectedSongs.length === 0) return;
    const book = selectionBook(selected, songs, books);
    setExportDropOpen(false);
    setSelected(new Set());
    try {
      if (selectedSongs.length === 1) {
        const s = selectedSongs[0];
        // Same render lens as the set PDF: transpose to the song's saved View Key.
        await exportToPdf(s, { displayKey: s.displayKey, includeChords, chordColor, accidentals, instrument, ink: exportInk });
      } else {
        // Multiple selected → one combined PDF, via a one-off synthesized set.
        await exportSetToPdf({ name: book || 'Songs', songIds: selectedSongs.map(s => s.id) }, songs, { includeChords, chordColor, accidentals, instrument, ink: exportInk });
      }
    } catch (err) {
      console.error('PDF export failed:', err);
      alert(`Export failed: ${err?.message || err}`);
    }
  }

  function handleDeleteSelected() {
    if (!selected.size) return;
    const ids = [...selected];
    // In a book's own list, Delete takes the songs out of that book; the same
    // window still offers to delete them everywhere.
    const fromBook = shownView.kind === 'book' ? { ...removeFromBookPlan(ids, songs, shownView.id), name: viewName(shownView, books) } : null;
    setSongDeleteConfirm({ ids, source: 'bulk', fromBook, whole: fromBook ? null : wholeBookDelete(ids, songs, books) });
  }

  // Out of the book being shown: the songs elsewhere just leave it, the ones
  // only in it go. An emptied book goes too (dropEmptyBooks), and the Library
  // then shows My songs on its own (normalizeView).
  async function removeFromShownBook() {
    const { patches, remove } = songDeleteConfirm.fromBook;
    setSongDeleteConfirm(null);
    setSelected(new Set());
    await putSongsInBooks(patches);
    if (remove.length) await onDeleteSongs(remove);
    else { await dropEmptyBooks(); await onRefresh(); }
  }

  // Delete, ticked all of a book, keeping the songs you've used: as deleting
  // the book from its ⋮ does, which leaves them in My songs.
  async function keepUsedAndDelete() {
    const { books: whole, rest } = songDeleteConfirm.whole;
    setSongDeleteConfirm(null);
    for (const id of whole) await removeBook(id);
    setSelected(new Set());
    if (whole.includes(shownView.id)) setLibView(MY_SONGS);
    await onDeleteSongs(rest);
  }

  // Apply a confirmed song delete, then tidy up whatever raised it.
  function performSongDelete() {
    const { ids = [], source } = songDeleteConfirm || {};
    // Together, so a book they empty goes once they're all gone.
    onDeleteSongs(ids);
    if (source === 'bulk') setSelected(new Set());
    if (source === 'dup') {
      setDupGroups(gs => (gs || [])
        .map(g => ({ ...g, songs: g.songs.filter(s => !ids.includes(s.id)) }))
        .filter(g => g.songs.length >= 2));
    }
    setSongDeleteConfirm(null);
  }

  async function handleUpdateSet(updated) { await saveSet(updated); onRefresh(); }
  // Persist a single song (used by the setlist's AI duration estimate to save
  // filled-in durations), then reload so the change shows.
  async function handleUpdateSong(updated) { await saveSong(updated); onRefresh(); }
  async function handleDeleteSet(id) {
    await deleteSet(id);
    if (activeSetId === id) setActiveSetId(null);
    onRefresh();
  }

  function handleSelectSet(id) {
    const next = id === activeSetId ? null : id;
    setActiveSetId(next);
    // Phone portrait shows one panel at a time: picking a set navigates to it.
    // Routed through the same setter as the pill, so there's one switching path.
    if (next) setPhonePanel('setlist');
  }

  const allVisibleSelected = sorted.length > 0 && sorted.every(s => selected.has(s.id));

  const border    = 'border-gray-200 dark:border-gray-800';
  const btnBorder = `border ${dark ? 'border-gray-700 text-gray-300 hover:text-white hover:border-gray-500' : 'border-gray-300 text-gray-600 hover:text-gray-900 hover:border-gray-400'}`;

  return (
    <div className={`ios-glass-inset h-dvh flex flex-col ${dark ? 'bg-gray-950 text-white' : 'bg-gray-50 text-gray-900'}`}>
      {/* Header */}
      {/* px-4 in phone portrait: removing the mark left only ~1px of slack at
          390px, which a 375pt device would still overflow. */}
      <header className={`${isPhonePortrait ? 'px-4' : 'px-6'} py-4 border-b ${border} flex items-center justify-between shrink-0`}>
        <div className="flex flex-col">
          <div className="flex items-center gap-3">
            {/* The mark costs icon + gap of header width, which iPhone portrait
                can't spare. The wordmark alone still identifies the app. Restored
                at every larger width — including iPhone landscape, which is above
                the hook's 767px breakpoint, so no orientation check is needed. */}
            {!isPhonePortrait && <Music size={28} className="text-indigo-400" />}
            {/* The title doubles as "Get Cue": the link to the app itself, as
                a QR code, for someone who asks to try it. The small QR mark is
                the only hint it can be tapped — a title gives no other sign. */}
            <h1 className="text-3xl font-bold tracking-tight leading-none">
              <button
                type="button"
                onClick={() => setGetCueOpen(true)}
                title="Get Cue — the link and QR code for Cue itself"
                aria-label="Cue — show the link and QR code for Cue itself"
                className="inline-flex items-start gap-1 rounded-lg -mx-1 px-1 hover:text-indigo-500 dark:hover:text-indigo-300 transition-colors"
              >
                Cue
                {/* Not in phone portrait: that header has about 1px to spare
                    (see the mark above). The title still opens Get Cue there. */}
                {!isPhonePortrait && <QrCodeIcon size={13} strokeWidth={2.25} aria-hidden="true" className="mt-0.5 text-gray-400 dark:text-gray-500" />}
              </button>
            </h1>
          </div>
          {/* App version, sourced from package.json at build time. Tells the user
              which release is running — useful for a cached/offline copy. */}
          <span className="mt-1 text-[0.625rem] leading-none font-mono text-gray-400 dark:text-gray-600 tabular-nums">
            v{import.meta.env.VITE_APP_VERSION}
          </span>
        </div>
        {/* Round-button language, matching the editor header: ? and Settings are
            icon-only circles; Import and Backup are icon+label pills. Neutral fill
            (opaque slate on light chrome, translucent on dark) — no indigo anchor,
            as none of these is a primary action. */}
        <div className="flex items-center gap-2">
          {(() => {
            const headerFill = dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME;
            // Icon-only on a phone (<640px): the label collapses so Import/Backup
            // become small round icon buttons in the tight top bar.
            const PillLabel = ({ children }) => <span className="hidden sm:inline text-sm font-medium leading-none whitespace-nowrap">{children}</span>;
            return (
              <>
                <RoundButton size={ROUND_SIZE_ACTION} label="Open user manual" title="Open user manual" fill={headerFill} onActivate={openManualPDF}>
                  <span className="font-bold leading-none" style={{ fontSize: 20 }}>?</span>
                </RoundButton>
                {/* A fifth circle runs into the title on a 320px phone, so it
                    steps aside there; the manual links every video too. */}
                <span className="inline-flex max-[359px]:hidden">
                  <RoundButton size={ROUND_SIZE_ACTION} label="Cue University" title="Cue University: short videos on using Cue" fill={headerFill} onActivate={() => setVideosOpen(true)}>
                    <GraduationCap size={23} />
                  </RoundButton>
                </span>
                <RoundButton size={ROUND_SIZE_ACTION} label="Settings" title="Settings" fill={headerFill} onActivate={() => { setSettingsSection(null); setSettingsOpen(true); }}>
                  <Settings size={22} />
                </RoundButton>
                {/* data-onboard: how the training videos' scripts find things. */}
                <span data-onboard="import-btn" className="inline-flex">
                  <RoundButton size={ROUND_SIZE_ACTION} pill label="Import" title="Import" fill={headerFill} onActivate={onImport}>
                    <Download size={18} /><PillLabel>Import</PillLabel>
                  </RoundButton>
                </span>
                <BackupMenu dark={dark} onFile={handleBackup}>
                  {({ onActivate }) => (
                    <RoundButton size={ROUND_SIZE_ACTION} pill label="Backup" title="Backup" fill={headerFill} onActivate={onActivate}>
                      <Archive size={18} /><PillLabel>Backup</PillLabel>
                    </RoundButton>
                  )}
                </BackupMenu>
              </>
            );
          })()}
        </div>
      </header>

      <DriveLine dark={dark} />
      <BackupReminder dark={dark} songs={songs} sets={sets} onBackup={handleBackup}
        otherwise={<DriveOffer dark={dark} songs={songs} onSetUp={() => { setSettingsSection('data'); setSettingsOpen(true); }} />} />

      {/* Body — three columns */}
      <div ref={layoutRef} className="flex-1 min-h-0 flex overflow-hidden">

        {/* Column 1: Library */}
        <div
          data-onboard="songs-panel"
          data-phone-panel="library"
          className={stacked
            ? (phonePanel === 'library' ? '@container w-full min-w-0 min-h-0 flex flex-col overflow-hidden' : 'hidden')
            : `@container flex-1 min-w-0 min-h-0 flex flex-col border-r ${border} overflow-hidden`}
        >
          {/* The book name gives way, not the buttons: a long one pushed New Song
              past the column edge and under the Sets panel on an iPad. */}
          <div className={`px-4 py-2 border-b ${border} flex items-center justify-between gap-2`}>
            <div className="flex flex-col leading-tight min-w-0">
              <span className="text-xs font-semibold text-gray-500 uppercase tracking-wide">Library</span>
              <BooksMenu dark={dark} open={booksOpen} onToggle={setBooksOpen} view={shownView} records={books} songs={songs}
                shown={sorted.length} onView={(v) => { setLibView(v); setSelected(new Set()); setArtistFilter(null); setKeyFilter(null); }}
                onEdit={setBookEdit} onNewShelf={() => setBookEdit({ kind: 'shelf' })} />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div className="relative">
                <HeaderPill
                  dark={dark} icon={Upload} label="Export" hideLabelWhenNarrow
                  disabled={selected.size === 0}
                  onActivate={() => { setExportInk(false); setExportDropOpen(v => !v); }}
                />
                {exportDropOpen && (
                  <>
                    <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setExportDropOpen(false))} />
                    <div className="absolute right-0 top-full mt-1 z-20 w-52 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden">
                      <InkChoice px="px-4" songs={sorted.filter(s => selected.has(s.id))} annotatedIds={annotatedSongIds} checked={exportInk} onChange={setExportInk} />
                      <ExportMenuItem px="px-4" label="PDF" onSelect={() => handleExportSelectedPdf(false)} />
                      <ExportMenuItem px="px-4" label="PDF + Chord Charts" onSelect={() => handleExportSelectedPdf(true)} />
                      <ExportMenuItem px="px-4" label=".json" onSelect={handleExportSelectedJson} />
                      {canShareFiles() && (
                        <ExportMenuItem px="px-4" label="Share… (email .json)" onSelect={handleShareSelected} />
                      )}
                      <ExportMenuItem px="px-4" label={selected.size === 1 ? 'ChordPro (.cho)' : 'ZIP (.cho files)'} onSelect={handleExportSelected} />
                    </div>
                  </>
                )}
              </div>
              <HeaderPill dark={dark} icon={Plus} label="New Song" active hideLabelWhenNarrow onActivate={onNewSong} dataOnboard="new-song-btn" />
            </div>
          </div>

          <div className={`px-4 py-3 border-b ${border} flex gap-2`}>
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
              <input
                ref={searchInputRef}
                value={search}
                onChange={e => { setSearch(e.target.value); setArtistFilter(null); }}
                placeholder={sortBy === 'artist' ? 'Search artists…' : 'Search songs, artists…'}
                className={`w-full border rounded-lg pl-9 pr-10 py-1.5 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-900 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
              />
              {search && (
                <button
                  onClick={() => { setSearch(''); setArtistFilter(null); }}
                  className="absolute right-1 top-1/2 -translate-y-1/2 p-1.5 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200 transition-colors"
                  title="Clear search"
                >
                  <XCircle size={18} />
                </button>
              )}
            </div>
            <select
              value={keyFilter || ''}
              onChange={e => setKeyFilter(e.target.value || null)}
              className={`border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-indigo-500 cursor-pointer ${keyFilter ? 'border-indigo-500 text-indigo-600 dark:text-indigo-400' : ''} ${dark ? 'bg-gray-900 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
            >
              <option value="">Key</option>
              {uniqueKeys.map(k => <option key={k} value={k}>{k}</option>)}
            </select>
            <select
              value={sortBy}
              onChange={e => { setSortBy(e.target.value); setArtistFilter(null); }}
              className={`border rounded-lg px-2 py-1.5 text-sm focus:outline-none focus:border-indigo-500 cursor-pointer ${dark ? 'bg-gray-900 border-gray-700 text-white' : 'bg-white border-gray-300 text-gray-900'}`}
            >
              <option value="title">A–Z</option>
              <option value="newest">Newest</option>
              <option value="oldest">Oldest</option>
              <option value="artist">By Artist</option>
              <option value="key">By Key</option>
              <option value="shared">Shared</option>
              <option value="checked">Checked</option>
            </select>
          </div>

          {/* Action buttons — always present; grayed out until Select is clicked
              (and, as before, until at least one song is selected). Artist / key
              filter breadcrumbs sit on the right. */}
          <div className={`px-4 border-b ${border} flex items-center gap-2 min-h-[44px]`}>
            <SelectCheckbox
              checked={allVisibleSelected}
              indeterminate={selected.size > 0 && !allVisibleSelected}
              onToggle={toggleSelectAll}
              ariaLabel="Select all songs"
            />
            {/* Left: N selected · Clear, right beside the select-all checkbox. */}
            {selected.size > 0 && (
              <button onClick={deselectAll} className="text-xs text-gray-500 dark:text-gray-400 tabular-nums whitespace-nowrap hover:text-indigo-500 min-w-0 shrink" title="Clear selection">
                {/* "selected" is the first thing to go in a tight column, so
                    the bar never pushes Delete past the column's edge. */}
                {selected.size}<span className="hidden @[24rem]:inline"> selected</span> ✕
              </button>
            )}

            <div className="flex-1" />
            {/* Center: filter breadcrumbs, stacked two-up. Hidden while selecting. */}
            {selected.size === 0 && ((artistFilter !== null && sortBy === 'artist') || keyFilter) && (
              <div className="flex flex-col items-center leading-tight text-center min-w-0 shrink">
                {artistFilter !== null && sortBy === 'artist' && (
                  <span className="text-xs truncate max-w-[10rem]">
                    <button onClick={() => setArtistFilter(null)} className="text-indigo-500 hover:text-indigo-400">← All artists</button>
                    <span className="text-gray-400 dark:text-gray-600"> / {artistFilter || 'No artist'}</span>
                  </span>
                )}
                {keyFilter && (
                  <button onClick={() => setKeyFilter(null)} className="text-xs text-indigo-500 hover:text-indigo-400">Clear key</button>
                )}
              </div>
            )}
            <div className="flex-1" />

            {/* Right: AI, Add to…, Delete. */}
            {/* Library-wide AI actions live in this menu (room to grow), down here
                beside Add to Set so the header has room for the book switch.
                Same square, bordered AI button style as the editor toolbar. */}
            <div className="relative">
              <button
                onClick={() => setAiMenuOpen(v => !v)}
                aria-haspopup="menu" aria-expanded={aiMenuOpen} aria-label="AI"
                title={aiReady ? 'AI helpers for your whole library' : 'AI — add your Anthropic key in Settings to enable'}
                className={`flex items-center gap-1 h-9 px-3 text-xs rounded-lg font-medium border transition-colors ${
                  aiReady
                    ? dark ? 'border-gray-700 text-gray-200 hover:text-white' : 'border-gray-300 text-gray-700 hover:text-gray-900'
                    : dark ? 'border-gray-800 text-gray-600' : 'border-gray-200 text-gray-400'
                }`}
              >
                {/* Icon only in a narrow column: with Add to Book beside Add to
                    Set, the label pushed Delete past the column's edge. */}
                <Sparkles size={14} /> <span className="hidden @[26rem]:inline">AI</span>
              </button>
              {aiMenuOpen && (
                <>
                  <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setAiMenuOpen(false))} />
                  <div className="absolute right-0 top-full mt-1 z-20 w-56 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden py-1">
                    <button
                      onClick={() => { setAiMenuOpen(false); setRecommendOpen(true); }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <ListMusic size={15} className="opacity-70 shrink-0" /> Recommend a set
                    </button>
                    <button
                      onClick={() => { setAiMenuOpen(false); runSuggest(); }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Sparkles size={15} className="opacity-70 shrink-0" /> Suggest songs to learn
                    </button>
                    <button
                      onClick={() => { setAiMenuOpen(false); setWriteOpen(true); }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <PenLine size={15} className="opacity-70 shrink-0" /> Write a song
                    </button>
                    <button
                      onClick={() => { setAiMenuOpen(false); runFindDuplicates(); }}
                      className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <Copy size={15} className="opacity-70 shrink-0" /> Find duplicates
                    </button>
                    {!aiReady && (
                      <button
                        onClick={() => { setAiMenuOpen(false); openAiSettings(); }}
                        className="w-full flex items-center gap-2 px-4 py-2 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                      >
                        <Settings size={15} className="opacity-70 shrink-0" /> Set up AI…
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            {/* ONE "Add to…" pill, with Set… and Book… in its menu (Howard,
                2026-11-12). Add to Set and Add to Book as two labelled pills
                took 231px, and on an iPad the column is ~393px: with a song
                ticked the bar needed 475px and pushed Delete under the Sets
                column. Each item opens the same window the pills did. */}
            <div className="relative shrink-0">
              <HeaderPill
                dark={dark} icon={ListPlus} label="Add to…"
                title="Add selected songs to a set or a book"
                active={addMenuOpen}
                disabled={selected.size === 0}
                onActivate={() => selected.size && setAddMenuOpen(v => !v)}
              />
              {addMenuOpen && selected.size > 0 && (
                <>
                  <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setAddMenuOpen(false))} />
                  <div role="menu" className="absolute right-0 top-full mt-1 z-20 w-44 bg-white dark:bg-gray-800 border border-gray-200 dark:border-gray-700 rounded-lg shadow-xl overflow-hidden py-1">
                    <button role="menuitem"
                      onClick={() => { setAddMenuOpen(false); handleAddSelectedToSet(); }}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <ListPlus size={15} className="opacity-70 shrink-0" /> Set…
                    </button>
                    {/* The ticked songs into a book (or, ticked in a book, into
                        My songs) — copied, or moved out of this list. */}
                    <button role="menuitem"
                      onClick={() => { setAddMenuOpen(false); setAddToBookOpen(true); }}
                      className="w-full flex items-center gap-2 px-4 py-2.5 text-sm text-left text-gray-800 dark:text-gray-100 hover:bg-gray-100 dark:hover:bg-gray-700"
                    >
                      <BookPlus size={15} className="opacity-70 shrink-0" /> Book…
                    </button>
                  </div>
                </>
              )}
            </div>
            <RoundButton
              size={ROUND_SIZE_COMPACT}
              label={selected.size > 0 ? `Delete ${selected.size} ${selected.size === 1 ? 'song' : 'songs'}` : 'Delete'}
              title={selected.size > 0 ? `Delete ${selected.size} ${selected.size === 1 ? 'song' : 'songs'}` : undefined}
              fill={selected.size > 0 ? ROUND_FILL_DANGER : (dark ? ROUND_FILL_NIGHT : ROUND_FILL_DAY_CHROME)}
              disabled={selected.size === 0}
              disabledOpacity={dark ? ROUND_DISABLED_NIGHT : undefined}
              onActivate={handleDeleteSelected}
            >
              <Trash2 size={20} />
            </RoundButton>
          </div>

          {sortBy === 'artist' && artistFilter === null && artists && (
            <div ref={artistListRef} onScroll={saveScroll} data-phone-scroll className="flex-1 overflow-y-auto">
              {search.trim() && artists.length === 0 && (
                <p className="px-4 py-6 text-sm text-gray-400 dark:text-gray-600 text-center">No artists match your search.</p>
              )}
              {!search.trim() && shelfSongs.filter(s => !s.metadata?.artist).length > 0 && (
                <button onClick={() => setArtistFilter('')} className={`w-full flex items-center justify-between px-4 py-3 border-b ${border} hover:bg-gray-100 dark:hover:bg-gray-900 text-left`}>
                  <span className="text-sm text-gray-400 italic">No artist</span>
                  <span className="text-xs text-gray-400 dark:text-gray-600">{shelfSongs.filter(s => !s.metadata?.artist).length}</span>
                </button>
              )}
              {artists.map(a => (
                <button key={a.name} onClick={() => setArtistFilter(a.name)} className={`w-full flex items-center justify-between px-4 py-3 border-b ${border} hover:bg-gray-100 dark:hover:bg-gray-900 text-left group`}>
                  <span className="text-sm text-gray-900 dark:text-white">{a.name}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-gray-400 dark:text-gray-600">{a.count} {a.count === 1 ? 'song' : 'songs'}</span>
                    <ChevronRight size={13} className="text-gray-300 dark:text-gray-700 group-hover:text-gray-500" />
                  </div>
                </button>
              ))}
            </div>
          )}

          {(sortBy !== 'artist' || artistFilter !== null) && (
            <div ref={songListRef} onScroll={saveScroll} data-phone-scroll className="flex-1 overflow-y-auto">
              {songs.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full gap-3 text-center px-6">
                  <Music size={32} className="text-gray-300 dark:text-gray-700" />
                  <p className="text-gray-400 dark:text-gray-500 text-sm">No songs yet.<br />Create a new song, or tap Import to bring songs in from files or PDFs.</p>
                  <a
                    href={IMPORTING_VIDEO}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300"
                  >
                    <PlayCircle size={16} /> Watch how to bring songs in (11 min)
                  </a>
                </div>
              )}
              {songs.length > 0 && sorted.length === 0 && (
                <p className="px-4 py-6 text-sm text-gray-400 dark:text-gray-600 text-center">
                  {shelfSongs.length === 0 && !search.trim()
                    ? (shownView.kind === 'mine'
                        ? 'None of your own songs yet. A song from a book becomes yours when you put it in a set or ink it, or choose Add to My songs from its ⋮.'
                        : 'No songs here.')
                    : sortBy === 'shared'
                    ? (search.trim()
                        ? 'No shared songs match your search.'
                        : 'No shared songs yet. Copy a song from a set someone shared with you, or publish a set of your own.')
                    : 'No songs match your search.'}
                </p>
              )}
              <LongList
                count={sorted.length}
                scrollRef={songListRef}
                keyOf={i => sorted[i].id}
                estimate={i => (sorted[i].metadata?.artist || bookNamesOf(sorted[i]) ? 69 : 61)}
                renderRow={idx => { const song = sorted[idx]; return (
                <SongRow
                  key={song.id}
                  song={song}
                  dark={dark}
                  shared={sharedSongs.get(song.id)}
                  bookNames={bookNamesOf(song)}
                  onOpen={() => {
                    setSelected(new Set());
                    setHighlightedSongId(null);
                    sessionStorage.removeItem('cue:lib_highlighted_id');
                    if (onOpenSongFromList) onOpenSongFromList(song, idx, sorted);
                    else onOpenSong(song);
                  }}
                  // Hand Present the whole visible list and where you are in it,
                  // exactly as the setlist column does — so Next/Prev walk the
                  // library in the order and filter you are looking at, rather
                  // than dead-ending on the one song you picked.
                  onPresent={() => onPresent?.(sorted, idx)}
                  onDuplicate={handleDuplicate}
                  onMine={async (s, mine) => { await setSongMine(s.id, mine); await onRefresh(); }}
                  onRetryPdf={handleRetryPdf}
                  selected={selected.has(song.id)}
                  onToggleCheck={toggleChecked}
                  onRowClick={highlightRow}
                  highlighted={!selected.has(song.id) && song.id === highlightedSongId}
                  hasAnnotation={annotatedSongIds.has(song.id)}
                />
              ); }}
              />
            </div>
          )}
        </div>

        {/* Column 2: Sets */}
        <div
          data-onboard="sets-panel"
          data-phone-panel="sets"
          className={stacked
            ? (phonePanel === 'sets' ? 'w-full min-w-0 min-h-0 flex flex-col overflow-hidden' : 'hidden')
            : `flex-1 min-w-0 min-h-0 flex flex-col border-r ${border} overflow-hidden`}
        >
          <SetsColumn
            annotatedIds={annotatedSongIds}
            sets={sets}
            songs={songs}
            books={books}
            onShowBook={(bookId) => { if (bookId) setLibView({ kind: 'book', id: bookId }); setPhonePanel('library'); }}
            activeSetId={activeSetId}
            onSelectSet={handleSelectSet}
            onRefresh={onRefresh}
            presenting={presenting}
            border={border}
          />
        </div>

        {/* Column 3: Setlist */}
        <div
          data-onboard="setlist-panel"
          data-phone-panel="setlist"
          className={stacked
            ? (phonePanel === 'setlist' ? 'w-full min-w-0 min-h-0 flex flex-col overflow-hidden' : 'hidden')
            : `flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden`}
        >
          <SetlistColumn
            key={activeSetId}
            set={activeSet}
            songs={songs}
            onUpdateSet={handleUpdateSet}
            onUpdateSong={handleUpdateSong}
            onOpenSettings={openAiSettings}
            onDeleteSet={handleDeleteSet}
            onPresent={(presentSongs, idx = 0) => onPresent(presentSongs, idx, { setId: activeSet?.id })}
            onEdit={(song, idx, allSongs) => onEditSong?.(song, idx, allSongs)}
            border={border}
          />
        </div>

      </div>

      {/* Floating panel switcher — wherever the panels are stacked, and never
          over Present. (It long said "iPhone portrait only"; tablets joined the
          stacked layout and the comment did not. A tablet that opts back into
          three columns drops out of `stacked`, so the switcher goes with it.)
          z-30 sits above panel content but below the modal/dialog layer (z-50). */}
      {stacked && !presenting && (
        <div
          className="fixed left-1/2 z-30 w-max [transition:transform_220ms_ease,opacity_160ms_ease] motion-reduce:[transition:none]"
          style={{
            bottom: `calc(${PILL_BOTTOM}px + env(safe-area-inset-bottom))`,
            transform: pillHidden ? 'translateX(-50%) translateY(calc(100% + 16px))' : 'translateX(-50%)',
            opacity: pillHidden ? 0 : 1,
            pointerEvents: pillHidden ? 'none' : undefined,
          }}
        >
          <SegmentedControl
            ariaLabel="Panel"
            options={[
              // Library reuses the shelf glyph the shared-set header already uses
              // for it, so the same idea keeps the same mark across the app.
              { id: 'library', label: 'Library', icon: <Library size={18} strokeWidth={2} /> },
              { id: 'sets',    label: 'Sets',    icon: <FileStack size={18} strokeWidth={2} /> },
              { id: 'setlist', label: 'Setlist', icon: <FileText size={18} strokeWidth={2} /> },
            ]}
            value={phonePanel}
            onChange={setPhonePanel}
            size="stack"
            fullWidth={false}
            translucent
            segmentPadX={phoneWide ? PILL_PAD.phone : PILL_PAD.wide}
          />
        </div>
      )}

      {bookEdit && (
        <BookDialog dark={dark} record={bookEdit} records={books} songs={songs}
          onSave={saveBookEdit} onRemove={removeBookEdit} onMerge={mergeBookEdit} onClose={() => setBookEdit(null)} />
      )}
      {compareGroup && (
        <SongCompare
          songs={compareGroup}
          dark={dark}
          setsBySongId={setsBySongId}
          annotatedIds={annotatedSongIds}
          onClose={() => setCompareGroup(null)}
          /* Both actions close the comparison and hand back to the list, which
             already owns them: Delete raises the existing confirm (which would
             otherwise open behind this), and Rename starts the list's inline field
             with focus. One implementation of each, not three. */
          onRename={(song) => { setCompareGroup(null); startDupRename(song); }}
          onDelete={(id)   => { setCompareGroup(null); deleteFromDup(id); }}
        />
      )}

      {showWelcome && (
        <WelcomeDialog onSeen={welcomeSeen} onClose={closeWelcome}
          onAllLessons={() => { closeWelcome(); setVideosOpen(true); }} />
      )}

      <SettingsPanel showDrive open={settingsOpen} onClose={() => setSettingsOpen(false)} initialSection={settingsSection} />
      {getCueOpen && <GetCueDialog onClose={() => setGetCueOpen(false)} />}
      {videosOpen && <VideosDialog onClose={() => setVideosOpen(false)} />}

      {/* Suggest songs to learn — grounded recommendations from instrument +
          level + taste + library. Discovery only: each pick links out to a real
          chord source; the user imports what they like. */}
      <SongSuggestionsDialog
        open={suggestOpen} onClose={() => { cancelAi('suggestLearn'); setSuggestOpen(false); }} dark={dark} border={border}
        heading="Songs to learn"
        waitingLabel="Finding songs for you…"
        emptyText="No suggestions this time. Add a genre or a favorite artist in Settings and try again."
        footerNote="Suggestions — difficulty is an estimate. Links open real chord sources."
        busy={suggestBusy} error={suggestErr} results={suggestResults} stage={suggestStage}
        usedModel={suggestModel} onRetry={m => runSuggest(m)}
      />

      {/* Recommend a set — ticks a set's worth of songs in the list on screen,
          chosen by count, key, difficulty (Cue's own) and genre (AI). */}
      <RecommendSetDialog
        open={recommendOpen} onClose={() => setRecommendOpen(false)} dark={dark} border={border}
        songs={shelfSongs} viewLabel={viewName(shownView, books)} keyOf={effectiveKey}
        instrument={instrument} level={aiLevel} prefGenres={genres || []}
        aiReady={aiReady} onSetUpAi={() => { setRecommendOpen(false); openAiSettings(); }}
        onTick={(ids) => {
          setSelected(new Set(ids));
          // Show them: ticked rows float to the top under Checked, and nothing
          // that would hide one (a search, an artist or key filter) stays on.
          setSortBy('checked'); setSearch(''); setArtistFilter(null); setKeyFilter(null);
        }}
        onAddToSet={handleAddSelectedToSet}
        onAddToBook={() => setAddToBookOpen(true)}
      />

      {/* Write a song — new words to a known tune, a new song, or chords for
          the player's own words. Saved to My songs only when they say so, and
          opened in the editor. */}
      <WriteSongDialog
        open={writeOpen} onClose={() => setWriteOpen(false)} dark={dark} border={border}
        instrument={instrument} level={aiLevel}
        aiReady={aiReady} onSetUpAi={() => { setWriteOpen(false); openAiSettings(); }}
        onSave={async (song) => {
          const id = await saveSong({ metadata: song.metadata, text: song.text });
          await onRefresh?.();
          setWriteOpen(false);
          onOpenSong?.({ id, metadata: song.metadata, text: song.text, type: 'text' });
        }}
      />

      {/* Find duplicates — groups of the same song saved more than once, with a
          per-song Delete so the library can be tidied in place. */}
      {dupOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(() => setDupOpen(false), !dupBusy)}>
          <div className={`w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl shadow-2xl ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
            <div className={`flex items-center justify-between px-5 py-3 border-b ${border}`}>
              <div className="flex items-center gap-2">
                <Copy size={16} className="text-indigo-500" />
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Duplicate songs</h2>
              </div>
              <CloseCircle dark={dark} onClick={() => setDupOpen(false)} className="-mt-1 -mb-2 -mr-3" />
            </div>
            <div className="overflow-y-auto px-5 py-4 flex flex-col gap-4">
              {dupBusy ? (
                /* Indeterminate on purpose: the reply is however many duplicate
                   groups exist, so there is a numerator and nothing to divide it
                   by. A filling bar would have to invent the total. */
                <AiProgress label="Scanning your library…" percent={null} dark={dark} onCancel={() => { cancelAi('dup'); setDupOpen(false); }} />
              ) : dupErr ? (
                <div className="py-6 text-center">
                  <p className="text-sm text-red-500 mb-3">{dupErr}</p>
                  <button onClick={() => runFindDuplicates()} className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center">Try again</button>
                </div>
              ) : (dupGroups && dupGroups.length === 0) ? (
                <p className="py-8 text-center text-sm text-gray-500 dark:text-gray-400">No duplicates found — your library looks tidy.</p>
              ) : (<>
              {/* The only AI result in Cue with a DESTRUCTIVE action attached:
                  a wrongly grouped pair that isn't the same song loses one of
                  them. Worth naming, even though each Delete confirms. */}
              <AiCaution dark={dark}>AI can get things wrong — check two entries really are the same song before deleting one.</AiCaution>
              {(dupGroups || []).map((g, i) => (
                <div key={i} className={`rounded-xl border p-3 ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                  <div className="flex items-baseline justify-between gap-2 mb-2">
                    {g.reason
                      ? <p className="text-[0.6875rem] uppercase tracking-wide text-gray-400 dark:text-gray-500">{g.reason}</p>
                      : <span />}
                    {/* One Compare per GROUP, whatever the count. With more than two
                        copies the comparison itself offers the pairing, because you
                        will want A against B and then A against C — and choosing
                        before opening would mean closing and re-finding your place. */}
                    <span className="shrink-0 flex items-center gap-3">
                      {/* Identical copies only, and only when one clear survivor
                          falls out of it. Sits BEFORE Compare: on this group there
                          is nothing to compare, so the tidy-up is the answer and
                          Compare is the second thought. */}
                      {(() => {
                        const plan = extrasPlan(g);
                        if (!plan || plan.blocked || !plan.extras?.length) return null;
                        const n = plan.extras.length;
                        return (
                          <button
                            onClick={() => setSongDeleteConfirm({
                              ids: plan.extras.map(x => x.id),
                              source: 'dupExtras',
                              plan: { keeperId: plan.keeper.id, keeperTitle: plan.keeper.metadata?.title || 'Untitled', repoint: plan.repoint },
                            })}
                            className={`inline-flex items-center gap-1 text-xs font-medium hover:underline ${dark ? 'text-gray-300' : 'text-gray-600'}`}
                          >
                            <Trash2 size={13} /> Remove {n === 1 ? 'the extra' : `the ${n} extras`}
                          </button>
                        );
                      })()}
                      {g.songs.length >= 2 && (
                        <button
                          onClick={() => setCompareGroup(g.songs)}
                          className={`shrink-0 inline-flex items-center gap-1 text-xs font-medium hover:underline ${dark ? 'text-indigo-400' : 'text-indigo-600'}`}
                        >
                          <Columns2 size={13} /> Compare
                        </button>
                      )}
                    </span>
                  </div>
                  <div className="flex flex-col gap-1.5">
                    {g.songs.map(s => (
                      <div key={s.id} className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          {dupRenameId === s.id ? (
                            <input
                              autoFocus
                              value={dupRenameText}
                              onChange={e => setDupRenameText(e.target.value)}
                              onBlur={() => commitDupRename(s)}
                              onKeyDown={e => {
                                if (e.key === 'Enter')  { e.preventDefault(); commitDupRename(s); }
                                if (e.key === 'Escape') { e.preventDefault(); setDupRenameId(null); }
                              }}
                              className={`w-full bg-transparent border-b border-indigo-500 outline-none text-sm font-medium py-0.5 ${dark ? 'text-white' : 'text-gray-900'}`}
                            />
                          ) : (
                          <span className={`text-sm font-medium ${dark ? 'text-white' : 'text-gray-900'}`}>{s.metadata?.title || 'Untitled'}</span>
                          )}
                          <span className="text-xs text-gray-500 dark:text-gray-400">{[s.metadata?.artist, s.metadata?.key].filter(Boolean).join(' · ') && ` — ${[s.metadata?.artist, s.metadata?.key].filter(Boolean).join(' · ')}`}</span>
                          {/* WHAT YOU WOULD LOSE, which the row never said. Two
                              copies with the same title are indistinguishable
                              otherwise, and Delete was the only thing on offer.

                              Set membership first because it is the asymmetry that
                              usually decides it: "not in any set" is the safe one.
                              Ink next, because annotations live in their own store,
                              are in no export or backup, and are the one thing
                              deleting a copy destroys for good.

                              Created and Edited stay SEPARATE. An import stamps
                              today's updatedAt on content that may be months old,
                              so "edited today" alone would point at the wrong copy
                              — the pair is what identifies the import. */}
                          {(() => {
                            const inSets = setsBySongId.get(s.id) || [];
                            const when = (iso) => {
                              if (!iso) return null;
                              const d = new Date(iso);
                              return Number.isNaN(d.getTime())
                                ? null
                                : d.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
                            };
                            const created = when(s.createdAt);
                            const edited  = when(s.updatedAt);
                            return (
                              <p className="text-[0.6875rem] mt-0.5 text-gray-500 dark:text-gray-400">
                                <span className={inSets.length === 0 ? '' : 'font-medium text-gray-700 dark:text-gray-200'}>
                                  {inSets.length === 0
                                    ? 'Not in any set'
                                    : `In ${inSets.length} set${inSets.length === 1 ? '' : 's'}: ${inSets.join(', ')}`}
                                </span>
                                {annotatedSongIds.has(s.id) && (
                                  <span className="text-amber-600 dark:text-amber-400 font-medium"> · Has ink</span>
                                )}
                                {created && <> · Created {created}</>}
                                {edited && edited !== created && <> · Edited {edited}</>}
                              </p>
                            );
                          })()}
                        </div>
                        {/* Rename before Delete, and deliberately: it is the
                            reversible one, and the answer whenever you cannot tell
                            the two copies apart. */}
                        <span className="shrink-0 flex items-center gap-3">
                          <button
                            onClick={() => startDupRename(s)}
                            className={`inline-flex items-center gap-1 text-xs font-medium hover:underline ${dark ? 'text-gray-300' : 'text-gray-600'}`}
                          >
                            <SquarePen size={13} /> Rename
                          </button>
                          <button
                            onClick={() => deleteFromDup(s.id)}
                            className="inline-flex items-center gap-1 text-xs font-medium text-red-600 dark:text-red-400 hover:underline"
                          >
                            <Trash2 size={13} /> Delete
                          </button>
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              ))}</>)}
            </div>
            {!dupBusy && dupGroups && dupGroups.length > 0 && (
              <div className={`px-5 py-3 border-t ${border} flex items-center justify-between gap-2`}>
                <p className="text-[0.6875rem] text-gray-400 dark:text-gray-500">Deleting also removes the song from any sets it's in.</p>
                <AiRetryLink usedModel={dupModel} onRetry={m => runFindDuplicates(m)} dark={dark}
                  variant="link" label="Scan again — smarter"
                  title={`Re-scan on the ${escalatedTierLabel()} model — slower, and costs more`} />
              </div>
            )}
          </div>
        </div>
      )}

      {/* Add-to-Set target picker — shown when the toolbar button is used with no
          set selected. Create a new set from the selection, or add to an existing. */}
      {addToBookOpen && (
        <AddToBookDialog
          dark={dark} records={books} songs={songs} sets={sets}
          ids={[...selected]} from={shownView}
          fromName={shownView.kind === 'book' ? `“${viewName(shownView, books)}”` : viewName(shownView, books)}
          onDone={async () => { setSelected(new Set()); await onRefresh(); }}
          onShow={(bookId) => { setAddToBookOpen(false); setLibView(bookId ? { kind: 'book', id: bookId } : MY_SONGS); }}
          onClose={() => setAddToBookOpen(false)}
        />
      )}

      {addToSetOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(() => setAddToSetOpen(false))}>
          <div
            className={`w-80 max-h-[80vh] rounded-2xl shadow-2xl p-5 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex flex-col gap-1 min-w-0">
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>
                  Add {selected.size} {selected.size === 1 ? 'song' : 'songs'} to a set
                </h2>
                <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Create a new set or choose an existing one.</p>
              </div>
              <CloseCircle dark={dark} onClick={() => setAddToSetOpen(false)} className="-mt-3 -mr-3" />
            </div>

            {/* Create new */}
            <form
              onSubmit={e => { e.preventDefault(); createSetAndAddSelected(); }}
              className="flex gap-2"
            >
              <input
                autoFocus
                value={newSetName}
                onChange={e => setNewSetName(e.target.value)}
                placeholder="New set name"
                className={`flex-1 border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
              />
              <button
                type="submit"
                disabled={!newSetName.trim()}
                className="h-11 px-4 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full transition-colors whitespace-nowrap"
              >
                Create
              </button>
            </form>

            {sets.length > 0 && (() => {
              // Most-recent first (newest updated/created on top) so a set you just
              // made or worked on is right there; the search box finds the rest.
              const q = normSearch(setPickerSearch);
              const pickable = [...sets]
                .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''))
                .filter(s => !q || normSearch(s.name).includes(q));
              return (
                <>
                  <div className={`text-xs uppercase tracking-wide ${dark ? 'text-gray-500' : 'text-gray-400'}`}>Or add to existing</div>
                  {/* Search — shown once there are enough sets to be worth filtering. */}
                  {sets.length > 6 && (
                    <div className="relative">
                      <Search size={14} className="absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-400 dark:text-gray-500" />
                      <input
                        value={setPickerSearch}
                        onChange={e => setSetPickerSearch(e.target.value)}
                        placeholder="Search sets…"
                        className={`w-full border rounded-lg pl-8 pr-3 py-1.5 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
                      />
                    </div>
                  )}
                  <div className={`flex-1 min-h-0 overflow-y-auto -mx-1 rounded-lg border ${dark ? 'border-gray-800' : 'border-gray-200'}`}>
                    {pickable.length === 0 ? (
                      <p className={`text-sm text-center py-4 ${dark ? 'text-gray-500' : 'text-gray-400'}`}>No sets match “{setPickerSearch}”.</p>
                    ) : pickable.map(set => (
                      <button
                        key={set.id}
                        onClick={() => addSelectedToSetId(set.id)}
                        className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-left text-sm transition-colors ${dark ? 'text-gray-200 hover:bg-gray-800 active:bg-gray-700' : 'text-gray-800 hover:bg-gray-100 active:bg-gray-200'}`}
                      >
                        <span className="truncate">{set.name}</span>
                        <span className={`text-xs shrink-0 tabular-nums ${dark ? 'text-gray-500' : 'text-gray-400'}`}>{set.songIds.length} {set.songIds.length === 1 ? 'song' : 'songs'}</span>
                      </button>
                    ))}
                  </div>
                </>
              );
            })()}
          </div>
        </div>
      )}

      {/* In-app song-delete confirmation — replaces native confirm(), which is
          suppressed in the installed iOS PWA (so the delete never ran). */}
      {songDeleteConfirm && (() => {
        const n = songDeleteConfirm.ids.length;
        const plan = songDeleteConfirm.source === 'dupExtras' ? songDeleteConfirm.plan : null;
        const whole = songDeleteConfirm.whole;
        const used = whole?.used.length ?? 0;
        const fromBook = songDeleteConfirm.fromBook;
        const strong = dark ? 'text-gray-200 font-medium' : 'text-gray-700 font-medium';
        if (fromBook) {
          const { kept, remove } = fromBook;
          const k = (c, one, many) => (c === 1 ? one : many);
          return (
            <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" {...dismissOnOutside(() => setSongDeleteConfirm(null))}>
              <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
                <div className="flex flex-col gap-1">
                  <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>
                    Take {n === 1 ? 'this song' : `${n} songs`} out of “{fromBook.name}”?
                  </h2>
                  <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                    {kept ? <><span className={strong}>{kept === n ? k(n, 'It', 'They') : `${kept}`}</span> {k(kept, 'is', 'are')} also in My songs or another book, and {k(kept, 'stays', 'stay')} there.</> : null}
                    {kept && remove.length ? ' ' : null}
                    {remove.length ? <><span className={strong}>{remove.length === n ? k(n, 'It', 'They') : `${remove.length}`}</span> {k(remove.length, 'is', 'are')} only in this book, so {k(remove.length, 'it', 'they')}’ll be deleted.</> : null}
                  </p>
                </div>
                <div className="flex flex-col gap-2">
                  <button onClick={removeFromShownBook}
                    className={`w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium text-white rounded-full transition-colors ${remove.length ? 'bg-red-600 hover:bg-red-500' : 'bg-indigo-600 hover:bg-indigo-500'}`}>
                    {remove.length ? <Trash2 size={18} /> : null} Take out of the book
                  </button>
                  <button onClick={performSongDelete}
                    className={`w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium rounded-full border transition-colors ${dark ? 'border-red-800 text-red-400 hover:bg-red-950/40' : 'border-red-300 text-red-600 hover:bg-red-50'}`}>
                    Delete everywhere instead
                  </button>
                  <button onClick={() => setSongDeleteConfirm(null)} className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}>Cancel</button>
                </div>
              </div>
            </div>
          );
        }
        return (
          <div className="fixed inset-0 z-[60] flex items-center justify-center p-6" {...dismissOnOutside(() => setSongDeleteConfirm(null))}>
            <div className={`w-80 rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`} onClick={e => e.stopPropagation()}>
              <div className="flex flex-col gap-1">
                {/* The extras route names the SURVIVOR. "Delete 3 songs?" is
                    the wrong question on an Identical group — what anyone needs
                    confirmed is that one copy stays and nothing else changes. */}
                <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>
                  {plan ? `Remove ${n === 1 ? 'the extra copy' : `${n} extra copies`}?` : `Delete ${n === 1 ? 'this song' : `${n} songs`}?`}
                </h2>
                <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>
                  {plan
                    ? <>Keeping <span className={dark ? 'text-gray-200 font-medium' : 'text-gray-700 font-medium'}>{plan.keeperTitle}</span>. The copies are identical, so nothing is lost{plan.repoint?.length ? <> — {plan.repoint.length === 1 ? 'the set' : 'the sets'} <span className={dark ? 'text-gray-200' : 'text-gray-700'}>{plan.repoint.join(', ')}</span> {plan.repoint.length === 1 ? 'is' : 'are'} pointed at the copy that stays</> : null}.</>
                    : whole
                      ? <>That’s all of {whole.names.length === 1 ? <span className={dark ? 'text-gray-200 font-medium' : 'text-gray-700 font-medium'}>{whole.names[0]}</span> : `${whole.names.length} books`}. {used === 1 ? 'One of these songs is' : `${used} of these songs are`} in your sets, inked or in My songs. Keep {used === 1 ? 'it' : 'them'}, or delete {used === 1 ? 'it' : 'them'} too, from your sets as well?</>
                      : n === 1 ? 'It will also be removed from any sets it appears in.' : 'They will be removed from your library and any sets they appear in.'}
                </p>
              </div>
              <div className="flex flex-col gap-2">
                {whole && (
                  <button onClick={keepUsedAndDelete} className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors">
                    {used === n ? 'Keep them, delete the book' : `Keep ${used}, delete the other ${n - used}`}
                  </button>
                )}
                <button
                  onClick={() => (plan ? applyRemoveExtras({ keeperId: plan.keeperId, extraIds: songDeleteConfirm.ids }) : performSongDelete())}
                  className="w-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-center text-sm font-medium bg-red-600 hover:bg-red-500 text-white rounded-full transition-colors"
                >
                  <Trash2 size={18} /> {plan ? (n === 1 ? 'Remove the extra' : `Remove ${n} extras`) : (n === 1 ? 'Delete song' : `Delete ${n} songs`)}
                </button>
                <button onClick={() => setSongDeleteConfirm(null)} className={`text-xs py-1 text-center transition-colors ${dark ? 'text-gray-600 hover:text-gray-400' : 'text-gray-400 hover:text-gray-600'}`}>Cancel</button>
              </div>
            </div>
          </div>
        );
      })()}
    </div>
  );
}
