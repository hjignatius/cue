// Recommend a set — the Library AI menu's set builder (Howard, 2026-12-10).
//
// Asks five things: a theme, how many songs, which keys, how hard, which
// genres. How hard is two sliders, most chords and most hard chords, with an
// Allow transposing switch that lets a song move to a key where it fits
// (Howard, 2026-12-10: a chord hard in one key is easy in another). Cue applies count, keys and difficulty itself (utils/recommendSet.js);
// the model gets what is left and chooses for theme, genre and a set that
// hangs together. The theme is free text and goes first, because it is the
// one answer that says what the set is FOR (Howard, 2026-12-10).
//
// The answer is the Library's own ticks, not a list of its own: the picks are
// ticked in the songs you are looking at and float to the top, so you can tick
// or untick anything else there and finish with Add to… → Set… or Book… as
// usual. This window offers those two as a shortcut.
//
// A song in the answer can be struck off with its ✕ (Howard, 2026-12-10). The
// model sends a few spares with the set, so the next one takes the struck
// song's place at once; when they run out, Find more asks again with the rest
// of the set kept. Struck songs stay out until the window closes, through
// Find more and any new Recommend.
import { useEffect, useMemo, useState } from 'react';
import { Sparkles, Minus, Plus, ListPlus, BookPlus, X } from 'lucide-react';
import { CloseCircle } from './CornerClose.jsx';
import { AiCaution, AiProgress } from './AiCaution.jsx';
import { dismissOnOutside } from '../utils/overlayDismiss.js';
import { useAiAbort } from '../hooks/useAiAbort.js';
import { recommendSet } from '../lib/ai.js';
import { MUSIC_GENRES } from '../context/PrefsContext.jsx';
import {
  CHORD_LIMIT, HARD_LIMIT, defaultLimits, noLimits, rateSong, chordJudge,
  filterCandidates, moveLabel, keyForSong, sampleCandidates, MAX_CANDIDATES, themeWords, mentionsTheme,
  spareCount, strikeOff, keepOrder,
} from '../utils/recommendSet.js';

const MIN_COUNT = 1;
const MAX_COUNT = 40;
const plural = (n, one, many = `${one}s`) => `${n.toLocaleString()} ${n === 1 ? one : many}`;

export default function RecommendSetDialog({
  open, onClose, dark, border, songs, viewLabel, keyOf, instrument, level, prefGenres = [],
  aiReady, onSetUpAi, onTick, onAddToSet, onAddToBook,
}) {
  const [count, setCount]   = useState(12);
  const [keys, setKeys]     = useState([]);
  const [limits, setLimits] = useState(() => defaultLimits(level));
  const [transpose, setTranspose] = useState(false);
  const [genres, setGenres] = useState(() => [...prefGenres]);
  const [theme, setTheme]   = useState('');
  const [phase, setPhase]   = useState('ask');   // ask | busy | done
  const [error, setError]   = useState('');
  const [result, setResult] = useState(null);    // { picks, spares, guessed, note, sampledFrom, askedFor, allMatched, allCount, moves, fresh, exhausted }
  const [struck, setStruck] = useState(() => new Set());   // ids struck off, until the window closes
  const [finding, setFinding] = useState(false);           // Find more is asking
  const [moreError, setMoreError] = useState('');
  const { startAi, cancelAi } = useAiAbort();

  // Back to the questions each time it opens, with the last answers kept: a
  // second run usually changes one thing, not all four.
  useEffect(() => { if (open) { setPhase('ask'); setError(''); setResult(null); setStruck(new Set()); setFinding(false); setMoreError(''); } }, [open]);

  // Rated once per opening, not per tap: a big book is thousands of charts.
  const ratings = useMemo(() => {
    if (!open) return new Map();
    const judge = chordJudge(instrument);
    return new Map(songs.map(s => [s.id, rateSong(s, judge)]));
  }, [open, songs, instrument]);
  const ratingOf = (s) => ratings.get(s.id);

  // Each song's key: its own, else one worked out from its title or chords
  // (keyForSong), so a book whose songs carry no key — Jim's Ukulele Songbook,
  // 4 keys in 4,661 songs — still has keys to choose from. Never saved.
  const songKeys = useMemo(() => new Map(songs.map(s => [s.id, keyForSong(s, keyOf(s), ratings.get(s.id))])), [songs, keyOf, ratings]);
  const keyOfHere = (s) => songKeys.get(s.id)?.key || '';
  const keyLabel = (s) => { const k = songKeys.get(s.id); return k?.key ? `${k.key}${k.guessed ? ' (est.)' : ''}` : ''; };
  const guessedCount = useMemo(() => [...songKeys.values()].filter(k => k.guessed).length, [songKeys]);

  const keyCounts = useMemo(() => {
    const m = new Map();
    for (const { key } of songKeys.values()) if (key) m.set(key, (m.get(key) || 0) + 1);
    return [...m].sort((a, b) => a[0].localeCompare(b[0]));
  }, [songKeys]);

  // A key ticked for another list stays ticked only if this list has it. The
  // window keeps its answers between runs, and a key with no chip here can't
  // be seen or unticked, yet it turned every song away (Howard, 2026-12-10:
  // "KEYS · only these" over two unticked chips, and nothing matched).
  // Only while open: closed, the chords aren't read, so the worked-out keys
  // are missing and a good tick would be lost.
  useEffect(() => {
    if (!open) return;
    const here = new Set(keyCounts.map(([k]) => k));
    setKeys(ks => (ks.every(k => here.has(k)) ? ks : ks.filter(k => here.has(k))));
  }, [open, keyCounts]);

  const { songs: matched, unrated, moves } = filterCandidates(songs, { keys, ...limits, transpose, keyOf: keyOfHere, ratingOf });
  // Songs struck off an answer are never offered again while the window is open.
  const matches = struck.size ? matched.filter(s => !struck.has(s.id)) : matched;
  const struckHere = matched.length - matches.length;
  const anyDifficulty = noLimits(limits);
  const topic = theme.trim();
  // With a theme, every match has to be judged against it, so even a short
  // list goes to the AI rather than being ticked whole.
  const tickAll = matches.length > 0 && matches.length <= count && !topic;
  const needsAi = matches.length > 0 && !tickAll;

  const toggle = (list, set, v) => set(list.includes(v) ? list.filter(x => x !== v) : [...list, v]);

  async function run() {
    setError('');
    // Nothing to choose between: tick them all, and spend nothing.
    if (tickAll) {
      onTick(matches.map(s => s.id));
      setResult({ picks: matches, spares: [], guessed: [], note: '', sampledFrom: 0, askedFor: count, allMatched: true, allCount: matches.length, moves, fresh: new Set() });
      setPhase('done');
      return;
    }
    if (!aiReady) { onSetUpAi(); return; }
    setPhase('busy');
    try {
      const offered = sampleCandidates(matches, MAX_CANDIDATES, Math.random, mentionsTheme(themeWords(topic)));
      const res = await recommendSet({ songs: offered, count, spares: spareCount(count), genres, theme: topic, instrument, level, signal: startAi('recommend') });
      if (!res.picks.length) {
        setError(res.note || `No songs fitted. Try ${topic ? 'another theme or genre' : 'another genre'}, or more keys.`);
        setPhase('ask');
        return;
      }
      onTick(res.picks.map(s => s.id));
      setResult({ ...res, sampledFrom: offered.length < matches.length ? matches.length : 0, themed: !!topic, askedFor: count, allMatched: false, moves, fresh: new Set() });
      setMoreError('');
      setPhase('done');
    } catch (e) {
      if (e?.code === 'aborted') return;
      setError(e?.message || 'Couldn’t recommend a set. Try again.');
      setPhase('ask');
    }
  }

  // ✕ on a song in the answer: out of the set and unticked, the next spare in
  // its place (and ticked), and never offered again while the window is open.
  function strike(id) {
    const { picks, spares, added } = strikeOff(result.picks, result.spares || [], id);
    setStruck(st => new Set(st).add(id));
    setResult({ ...result, picks, spares, fresh: added ? new Set(result.fresh).add(added.id) : result.fresh });
    onTick(picks.map(s => s.id));
  }

  // The spares are gone and the set is short: ask again for the missing songs,
  // with the set so far kept and re-ordered around them.
  async function findMore() {
    const keep = result.picks;
    const keptIds = new Set(keep.map(s => s.id));
    const pool = matches.filter(s => !keptIds.has(s.id));
    setMoreError('');
    if (!pool.length) { setResult({ ...result, exhausted: true }); return; }
    if (!aiReady) { onSetUpAi(); return; }
    setFinding(true);
    try {
      const offered = [...keep, ...sampleCandidates(pool, MAX_CANDIDATES - keep.length, Math.random, mentionsTheme(themeWords(topic)))];
      const res = await recommendSet({
        songs: offered, keep, count: result.askedFor, spares: spareCount(result.askedFor),
        genres, theme: topic, instrument, level, signal: startAi('recommend'),
      });
      const picks = keepOrder(res.picks, keep, result.askedFor - keep.length);
      const inSet = new Set(picks.map(s => s.id));
      const added = picks.filter(s => !keptIds.has(s.id));
      // New picks past the number wanted are as good as spares.
      const spares = [...new Map([...res.picks, ...res.spares].filter(s => !inSet.has(s.id) && !keptIds.has(s.id)).map(s => [s.id, s])).values()];
      setResult({
        ...result, picks, spares, exhausted: !added.length,
        guessed: [...result.guessed.filter(s => inSet.has(s.id)), ...res.guessed],
        note: res.note || result.note,
        fresh: new Set([...result.fresh, ...added.map(s => s.id)]),
      });
      if (added.length) onTick(picks.map(s => s.id));
    } catch (e) {
      if (e?.code === 'aborted') return;
      setMoreError(e?.message || 'Couldn’t find more. Try again.');
    } finally {
      setFinding(false);
    }
  }

  function close() { cancelAi('recommend'); onClose(); }

  if (!open) return null;

  const chip = (on) => `py-1.5 px-3 text-xs rounded-full border transition-colors ${
    on ? 'bg-indigo-600 border-indigo-600 text-white'
       : dark ? 'border-gray-700 text-gray-300 hover:border-gray-500' : 'border-gray-300 text-gray-700 hover:border-gray-400'
  }`;
  const label = `text-xs font-semibold uppercase tracking-wide ${dark ? 'text-gray-400' : 'text-gray-500'}`;
  const muted = dark ? 'text-gray-400' : 'text-gray-500';
  const clearLink = `text-xs font-medium ${dark ? 'text-indigo-400 hover:text-indigo-300' : 'text-indigo-600 hover:text-indigo-500'}`;
  const stepBtn = `w-9 h-9 inline-flex items-center justify-center rounded-full border disabled:opacity-30 ${
    dark ? 'border-gray-700 text-gray-200' : 'border-gray-300 text-gray-700'
  }`;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(close, phase !== 'busy')}>
      <div role="dialog" aria-label="Recommend a set"
        className={`w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl shadow-2xl ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}
        onClick={e => e.stopPropagation()}>
        <div className={`flex items-center justify-between px-5 py-3 border-b ${border}`}>
          <div className="flex items-center gap-2 min-w-0">
            <Sparkles size={16} className="text-indigo-500 shrink-0" />
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Recommend a set</h2>
          </div>
          <CloseCircle dark={dark} onClick={close} className="-mt-1 -mb-2 -mr-3" />
        </div>

        <div className="overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {phase === 'busy' && (
            <AiProgress label="Choosing songs…" percent={null} dark={dark} onCancel={() => { cancelAi('recommend'); setPhase('ask'); }} />
          )}

          {phase === 'ask' && (<>
            <p className={`text-sm ${muted}`}>From <strong className={dark ? 'text-gray-200' : 'text-gray-800'}>{viewLabel}</strong> · {plural(songs.length, 'song')}</p>

            <label className="flex flex-col gap-2">
              <span className={label}>Theme <span className="normal-case font-normal tracking-normal">· optional</span></span>
              <input
                type="text" value={theme} onChange={e => setTheme(e.target.value)} maxLength={120}
                placeholder="Love songs, westerns, the Beatles…"
                onKeyDown={e => { if (e.key === 'Enter' && matches.length > 0) run(); }}
                className={`w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-900 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`}
              />
            </label>

            <div className="flex items-center justify-between gap-3">
              <span className={label}>Songs in the set</span>
              <div className="flex items-center gap-3">
                <button type="button" className={stepBtn} aria-label="Fewer songs" disabled={count <= MIN_COUNT}
                  onClick={() => setCount(c => Math.max(MIN_COUNT, c - 1))}><Minus size={16} /></button>
                <span className={`w-8 text-center text-lg font-semibold tabular-nums ${dark ? 'text-white' : 'text-gray-900'}`} aria-live="polite">{count}</span>
                <button type="button" className={stepBtn} aria-label="More songs" disabled={count >= MAX_COUNT}
                  onClick={() => setCount(c => Math.min(MAX_COUNT, c + 1))}><Plus size={16} /></button>
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>Keys <span className="normal-case font-normal tracking-normal">· {keys.length ? 'only these' : 'any key'}</span></span>
                {keys.length > 0 && <button type="button" className={clearLink} onClick={() => setKeys([])}>Clear all</button>}
              </div>
              {keyCounts.length === 0
                ? <p className={`text-xs ${muted}`}>None of these songs has a key yet.</p>
                : (
                  <div className="flex flex-wrap gap-1.5">
                    {keyCounts.map(([k, n]) => (
                      <button key={k} type="button" aria-pressed={keys.includes(k)} className={chip(keys.includes(k))}
                        onClick={() => toggle(keys, setKeys, k)}>{k} <span className="opacity-60">{n}</span></button>
                    ))}
                  </div>
                )}
              {guessedCount > 0 && (
                <p className={`text-[0.6875rem] ${muted}`}>
                  {plural(guessedCount, 'song')} here {guessedCount === 1 ? 'has' : 'have'} no key set, so Cue worked out {guessedCount === 1 ? 'its' : 'their'} key from the title or the chords, marked “est.” It’s only used in this window.
                </p>
              )}
            </div>

            <div className="flex flex-col gap-3">
              <span className={label}>Difficulty <span className="normal-case font-normal tracking-normal">· {anyDifficulty ? 'any' : 'up to these'}</span></span>
              <Slider dark={dark} name="Most chord shapes" value={limits.maxChords} range={CHORD_LIMIT}
                onChange={v => setLimits(l => ({ ...l, maxChords: v }))} />
              <Slider dark={dark} name="Most hard chords" value={limits.maxHard} range={HARD_LIMIT}
                onChange={v => setLimits(l => ({ ...l, maxHard: v }))} />
              <label className="flex items-start gap-2 cursor-pointer select-none">
                <input type="checkbox" checked={transpose} onChange={e => setTranspose(e.target.checked)} className="h-4 w-4 mt-0.5 accent-indigo-600 shrink-0" />
                <span className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>
                  Allow transposing
                  <span className={`block text-[0.6875rem] ${muted}`}>A song that’s too hard as written may move to a key where it fits{keys.length ? ', one of the keys ticked above' : ''}. Your songs aren’t changed: the new key is shown with each song.</span>
                </span>
              </label>
              <p className={`text-[0.6875rem] ${muted}`}>
                Cue counts the different chord shapes each chart needs on your instrument, so C and C/G are one. A hard chord needs a barre, a stretch or the 5th fret and up, or is an unusual kind (dim, aug, 9…).
                {unrated > 0 && ` ${plural(unrated, 'song')} with no chords to read (PDF pages, words only) ${unrated === 1 ? 'is' : 'are'} left out unless both sliders are on Any.`}
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <div className="flex items-baseline justify-between gap-3">
                <span className={label}>Genres <span className="normal-case font-normal tracking-normal">· {genres.length ? 'only these' : 'any genre'}</span></span>
                {genres.length > 0 && <button type="button" className={clearLink} onClick={() => setGenres([])}>Clear all</button>}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {MUSIC_GENRES.map(g => (
                  <button key={g} type="button" aria-pressed={genres.includes(g)} className={chip(genres.includes(g))}
                    onClick={() => toggle(genres, setGenres, g)}>{g}</button>
                ))}
              </div>
            </div>

            {struckHere > 0 && (
              <p className={`text-xs ${muted}`}>
                {plural(struckHere, 'song')} you struck off {struckHere === 1 ? 'is' : 'are'} left out.{' '}
                <button type="button" onClick={() => setStruck(new Set())}
                  className="font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300">Bring {struckHere === 1 ? 'it' : 'them'} back</button>
              </p>
            )}

            {error && <p className="text-sm text-red-500">{error}</p>}

            <div className="flex flex-col items-center gap-2">
              <p className={`text-sm ${muted}`}>
                {matches.length === 0
                  ? `No songs match those keys and difficulty.${transpose ? '' : ' Allow transposing, or move a slider.'}`
                  : tickAll
                    ? `${plural(matches.length, 'song matches', 'songs match')}${moves.size ? ` (${moves.size} transposed)` : ''}, so all of them will be ticked.`
                    : `${plural(matches.length, 'song matches', 'songs match')}${moves.size ? ` (${moves.size} transposed)` : ''}. AI chooses up to ${count}${topic ? ' that fit the theme' : genres.length ? ' by genre' : ''}.`}
              </p>
              <button type="button" disabled={matches.length === 0} onClick={run}
                className="min-h-11 px-5 py-1.5 inline-flex items-center justify-center gap-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-full transition-colors">
                <Sparkles size={15} /> {needsAi && !aiReady ? 'Set up AI…' : tickAll ? `Tick ${plural(matches.length, 'song')}` : 'Recommend'}
              </button>
              {needsAi && (
                <p className={`text-[0.6875rem] text-center ${muted}`}>
                  Sends the titles and artists of the matching songs to Claude{matches.length > MAX_CANDIDATES ? ` (${MAX_CANDIDATES.toLocaleString()} of them: ${topic ? 'any that name the theme, then others' : 'picked'} at random)` : ''}.
                </p>
              )}
            </div>
          </>)}

          {phase === 'done' && result && (<>
            <p className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>
              Ticked {plural(result.picks.length, 'song')} in {viewLabel}, at the top of the list.
            </p>
            {result.allMatched && result.allCount < result.askedFor && (
              <p className={`text-sm ${muted}`}>Only {plural(result.allCount, 'song')} matched, so that’s all of them.</p>
            )}
            {!result.allMatched && result.picks.length < result.askedFor && (
              <p className={`text-sm ${muted}`}>That’s {result.picks.length} of the {result.askedFor} you asked for{result.exhausted ? ': no others fitted' : ''}.</p>
            )}
            {result.note && <p className={`text-sm italic ${muted}`}>{result.note}</p>}

            <ul className={`rounded-xl border divide-y ${dark ? 'border-gray-700 divide-gray-800' : 'border-gray-200 divide-gray-100'}`}>
              {result.picks.map(s => (
                <li key={s.id} className="pl-3 pr-1 py-1 flex items-center justify-between gap-2 text-sm">
                  <span className={`min-w-0 truncate ${dark ? 'text-gray-100' : 'text-gray-900'}`}>
                    {s.metadata?.title || 'Untitled'}
                    {s.metadata?.artist && <span className={muted}> · {s.metadata.artist}</span>}
                  </span>
                  <span className="shrink-0 flex items-center gap-1">
                    <span className={`text-xs ${muted}`}>
                      {result.fresh?.has(s.id) && <span className="font-medium text-indigo-600 dark:text-indigo-400">new{keyLabel(s) || result.guessed.includes(s) ? ' · ' : ''}</span>}
                      {[result.moves?.has(s.id) ? moveLabel(keyLabel(s), result.moves.get(s.id)) : keyLabel(s), result.guessed.includes(s) && 'guessed'].filter(Boolean).join(' · ')}
                    </span>
                    <button type="button" onClick={() => strike(s.id)} disabled={finding}
                      aria-label={`Strike off ${s.metadata?.title || 'Untitled'}`} title="Strike off"
                      className={`w-8 h-8 inline-flex items-center justify-center rounded-full transition-colors disabled:opacity-30 ${
                        dark ? 'text-gray-500 hover:text-red-400 hover:bg-gray-800' : 'text-gray-400 hover:text-red-500 hover:bg-gray-100'
                      }`}>
                      <X size={15} />
                    </button>
                  </span>
                </li>
              ))}
            </ul>

            {finding
              ? <AiProgress label="Finding more…" percent={null} dark={dark} onCancel={() => cancelAi('recommend')} />
              : (<>
                <p className={`text-xs ${muted}`}>
                  {result.allMatched
                    ? 'Tap ✕ to take a song out.'
                    : result.spares?.length
                      ? `Tap ✕ to strike a song off: one of ${plural(result.spares.length, 'spare')} takes its place.`
                      : 'Tap ✕ to strike a song off.'}
                </p>
                {!result.allMatched && !result.exhausted && result.picks.length < result.askedFor && (
                  <button type="button" onClick={findMore}
                    className={`self-center min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-sm font-medium rounded-full border transition-colors ${
                      dark ? 'border-indigo-500/60 text-indigo-300 hover:bg-gray-800' : 'border-indigo-300 text-indigo-700 hover:bg-indigo-50'
                    }`}>
                    <Sparkles size={15} /> Find {result.askedFor - result.picks.length} more
                  </button>
                )}
                {moreError && <p className="text-sm text-red-500 text-center">{moreError}</p>}
              </>)}

            {result.picks.some(s => result.moves?.has(s.id)) && (
              <p className={`text-xs ${muted}`}>Songs with an arrow fit only in the new key. They haven’t been changed: set the View Key when you play them.</p>
            )}
            {result.sampledFrom > 0 && (
              <p className={`text-xs ${muted}`}>Chosen from {MAX_CANDIDATES.toLocaleString()} of the {result.sampledFrom.toLocaleString()} matching songs: {result.themed ? 'any whose title or artist names the theme, then others' : 'picked'} at random. Recommend again for others.</p>
            )}
            {!result.allMatched && (
              <AiCaution dark={dark}>AI can get a genre or theme wrong. Strike off anything that doesn’t belong, and tick any song you’d add in the Library.</AiCaution>
            )}

            <div className="flex flex-wrap items-center justify-center gap-2">
              <button type="button" onClick={() => { onClose(); onAddToSet(); }}
                className="min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full transition-colors">
                <ListPlus size={15} /> Add to a set…
              </button>
              <button type="button" onClick={() => { onClose(); onAddToBook(); }}
                className={`min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 text-sm font-medium rounded-full border transition-colors ${
                  dark ? 'border-gray-700 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-800 hover:bg-gray-100'
                }`}>
                <BookPlus size={15} /> Add to a book…
              </button>
            </div>
            <button type="button" onClick={() => setPhase('ask')} disabled={finding}
              className="self-center disabled:opacity-40 text-sm font-medium text-indigo-600 hover:text-indigo-500 dark:text-indigo-400 dark:hover:text-indigo-300">
              Change the choices
            </button>
          </>)}
        </div>
      </div>
    </div>
  );
}

// One limit, with Any at the top of its range.
function Slider({ dark, name, value, range, onChange }) {
  const any = value >= range.max;
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between">
        <span className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>{name}</span>
        <span className={`text-sm font-semibold tabular-nums ${dark ? 'text-white' : 'text-gray-900'}`}>{any ? 'Any' : value}</span>
      </div>
      <input type="range" min={range.min} max={range.max} step="1" value={value}
        onChange={e => onChange(Number(e.target.value))} aria-label={name}
        aria-valuetext={any ? 'Any' : String(value)}
        className="w-full accent-indigo-600 cursor-pointer" />
    </div>
  );
}
