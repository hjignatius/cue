// Write a song — the Library AI menu's song writer (Howard, 2026-12-16).
//
// Three ways in, chosen at the top: new words to a known tune (club occasions),
// a new song from your ideas, or chords for words you wrote. Cue builds the
// request and checks the answer (utils/writeSong.js): the key asked for, the
// time signature, the chords that are hard on your instrument, and — for your
// own words — that every one of them came back.
//
// The answer is shown here first. Save puts it in My songs and opens it in the
// editor; nothing is saved until then, so a song you don't like costs nothing
// but the call.
import { useEffect, useMemo, useState } from 'react';
import { Sparkles, PenLine, RotateCcw } from 'lucide-react';
import { CloseCircle } from './CornerClose.jsx';
import { AiCaution, AiProgress } from './AiCaution.jsx';
import AiRetryLink from './AiRetryLink.jsx';
import SegmentedControl from './SegmentedControl.jsx';
import { dismissOnOutside } from '../utils/overlayDismiss.js';
import { useAiAbort } from '../hooks/useAiAbort.js';
import { stageProgress, advanceStage } from '../utils/aiStage.js';
import { writeSong } from '../lib/ai.js';
import { chordJudge } from '../utils/recommendSet.js';
import {
  MODES, TUNES, WRITE_KEYS, LIMITS, instrumentWord, missing, intoKey, sameWords, toSong, chordsIn,
} from '../utils/writeSong.js';

const STAGE = { idleLabel: 'Writing…', writeLabel: 'Writing…', unit: 'section' };

export default function WriteSongDialog({ open, onClose, dark, border, instrument, level, aiReady, onSetUpAi, onSave }) {
  const [form, setForm] = useState(() => ({
    mode: 'tune', tune: '', about: '', style: '', title: '', lyrics: '',
    key: '', chords: level === 'advanced' || level === 'pro' ? 'any' : 'easy',
    verses: 3, chorus: false, length: 'full',
  }));
  const [phase, setPhase]   = useState('ask');   // ask | busy | done
  const [error, setError]   = useState('');
  // What came back when it was not a song, so it can be looked at (and sent
  // to whoever is fixing it) rather than guessed at.
  const [errorRaw, setErrorRaw] = useState('');
  const [stage, setStage]   = useState(null);
  const [result, setResult] = useState(null);    // { song, moved, words, hard, model }
  const [saving, setSaving] = useState(false);
  const { startAi, cancelAi } = useAiAbort();

  // Back to the questions each time it opens, with the last answers kept.
  useEffect(() => { if (open) { setPhase('ask'); setError(''); setResult(null); } }, [open]);

  const judge = useMemo(() => (open ? chordJudge(instrument) : null), [open, instrument]);
  const set = (k) => (v) => setForm(f => ({ ...f, [k]: v }));
  const why = missing(form);

  async function run(model) {
    if (!aiReady) { onSetUpAi?.(); return; }
    if (why) return;
    setPhase('busy'); setError(''); setErrorRaw(''); setStage(null);
    try {
      const reply = await writeSong(form, {
        instrument: instrumentWord(instrument), model, signal: startAi('write'),
        onStage: st => setStage(prev => advanceStage(prev, st, STAGE)),
      });
      const keyed = intoKey(reply, form.key);
      const song = toSong(keyed, form);
      const chords = chordsIn(song.text);
      setResult({
        song,
        moved: keyed.moved,
        chords,
        hard: judge ? chords.filter(c => judge(c).hard) : [],
        words: form.mode === 'chords' ? sameWords(form.lyrics, keyed.text) : null,
        model,
      });
      setPhase('done');
    } catch (e) {
      if (e?.code === 'aborted') return;
      setError(e?.message || 'Couldn’t write the song. Try again.');
      setErrorRaw(e?.raw || '');
      setPhase('ask');
    }
  }

  async function save() {
    if (!result || saving) return;
    setSaving(true);
    try { await onSave(result.song); }
    finally { setSaving(false); }
  }

  function close() { cancelAi('write'); onClose(); }

  if (!open) return null;

  const label = `text-xs font-semibold uppercase tracking-wide ${dark ? 'text-gray-400' : 'text-gray-500'}`;
  const muted = dark ? 'text-gray-400' : 'text-gray-500';
  const field = `w-full border rounded-lg px-3 py-2 text-sm focus:outline-none focus:border-indigo-500 ${dark ? 'bg-gray-900 border-gray-700 text-white placeholder-gray-500' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`;
  const chip = (on) => `py-1.5 px-3 text-xs rounded-full border transition-colors ${
    on ? 'bg-indigo-600 border-indigo-600 text-white'
       : dark ? 'border-gray-700 text-gray-300 hover:border-gray-500' : 'border-gray-300 text-gray-700 hover:border-gray-400'
  }`;
  const optional = <span className="normal-case font-normal tracking-normal">· optional</span>;
  const mode = MODES.find(m => m.id === form.mode);
  const inst = instrumentWord(instrument);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" {...dismissOnOutside(close, phase !== 'busy')}>
      <div role="dialog" aria-label="Write a song"
        className={`w-full max-w-lg max-h-[85vh] flex flex-col rounded-2xl shadow-2xl ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}
        onClick={e => e.stopPropagation()}>
        <div className={`flex items-center justify-between px-5 py-3 border-b ${border}`}>
          <div className="flex items-center gap-2 min-w-0">
            <PenLine size={16} className="text-indigo-500 shrink-0" />
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Write a song</h2>
          </div>
          <CloseCircle dark={dark} onClick={close} className="-mt-1 -mb-2 -mr-3" />
        </div>

        <div className="overflow-y-auto px-5 py-4 flex flex-col gap-5">
          {phase === 'busy' && (() => {
            const p = stageProgress(stage, STAGE);
            return <AiProgress label={p.label} detail={p.detail} percent={stage?.pct ?? null} dark={dark}
              onCancel={() => { cancelAi('write'); setPhase('ask'); }} />;
          })()}

          {phase === 'ask' && (<>
            <div className="flex flex-col gap-2">
              <SegmentedControl options={MODES.map(({ id, label: l }) => ({ id, label: l }))} value={form.mode}
                onChange={set('mode')} fullWidth ariaLabel="What kind of song" />
              <p className={`text-xs ${muted}`}>{mode.hint}</p>
            </div>

            {form.mode === 'tune' && (
              <label className="flex flex-col gap-2">
                <span className={label}>The tune</span>
                <select value={form.tune} onChange={e => set('tune')(e.target.value)} className={field}>
                  <option value="">Choose a tune…</option>
                  {TUNES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
                <span className={`text-[0.6875rem] ${muted}`}>Old tunes everyone knows, all public domain, so the song is yours to sing anywhere.</span>
              </label>
            )}

            {form.mode !== 'chords' ? (
              <label className="flex flex-col gap-2">
                <span className={label}>What it’s about</span>
                <textarea rows={3} value={form.about} maxLength={LIMITS.about} onChange={e => set('about')(e.target.value)}
                  placeholder={form.mode === 'tune'
                    ? 'Marge’s 80th birthday. She loves her garden, her cat Biscuit, and beating us all at cards.'
                    : 'Driving home along the coast after my father’s funeral, and the light on the water.'}
                  className={`${field} resize-y`} />
                <span className={`text-[0.6875rem] ${muted}`}>Names, places and inside jokes make it sound like it was written for the day.</span>
              </label>
            ) : (
              <label className="flex flex-col gap-2">
                <span className={label}>Your words</span>
                <textarea rows={8} value={form.lyrics} maxLength={LIMITS.lyrics} onChange={e => set('lyrics')(e.target.value)}
                  placeholder={'Paste or type your lyrics.\nLeave a blank line between verses.'}
                  className={`${field} resize-y font-mono text-[0.8125rem]`} />
              </label>
            )}

            <label className="flex flex-col gap-2">
              <span className={label}>{form.mode === 'tune' ? 'Mood' : 'Style or mood'} {optional}</span>
              <input type="text" value={form.style} maxLength={LIMITS.style} onChange={e => set('style')(e.target.value)}
                placeholder={form.mode === 'tune' ? 'Funny, heartfelt, a gentle roast…' : 'Gentle folk waltz, upbeat country, bluesy…'}
                className={field} />
            </label>

            {form.mode === 'tune' && (
              <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
                <label className="flex items-center gap-2">
                  <span className={label}>Verses</span>
                  <select value={form.verses} onChange={e => set('verses')(Number(e.target.value))} className={`${field} w-auto`}>
                    {[1, 2, 3, 4, 5, 6].map(n => <option key={n} value={n}>{n}</option>)}
                  </select>
                </label>
                <label className="flex items-center gap-2 cursor-pointer select-none">
                  <input type="checkbox" checked={form.chorus} onChange={e => set('chorus')(e.target.checked)} className="h-4 w-4 accent-indigo-600" />
                  <span className={`text-sm ${dark ? 'text-gray-200' : 'text-gray-800'}`}>With a chorus</span>
                </label>
              </div>
            )}

            {form.mode === 'write' && (
              <div className="flex flex-col gap-2">
                <span className={label}>Length</span>
                <div className="flex flex-wrap gap-1.5">
                  <button type="button" aria-pressed={form.length === 'short'} className={chip(form.length === 'short')} onClick={() => set('length')('short')}>Short · 2 verses and a chorus</button>
                  <button type="button" aria-pressed={form.length === 'full'} className={chip(form.length === 'full')} onClick={() => set('length')('full')}>Full · 3 verses, chorus, bridge</button>
                </div>
              </div>
            )}

            <div className="flex flex-col gap-2">
              <span className={label}>Key</span>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={!form.key} className={chip(!form.key)} onClick={() => set('key')('')}>Let Cue choose</button>
                {WRITE_KEYS.map(k => (
                  <button key={k} type="button" aria-pressed={form.key === k} className={chip(form.key === k)} onClick={() => set('key')(k)}>{k}</button>
                ))}
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <span className={label}>Chords</span>
              <div className="flex flex-wrap gap-1.5">
                <button type="button" aria-pressed={form.chords === 'easy'} className={chip(form.chords === 'easy')} onClick={() => set('chords')('easy')}>Easy on {inst}</button>
                <button type="button" aria-pressed={form.chords === 'any'} className={chip(form.chords === 'any')} onClick={() => set('chords')('any')}>Any</button>
              </div>
            </div>

            <label className="flex flex-col gap-2">
              <span className={label}>Title {optional}</span>
              <input type="text" value={form.title} maxLength={LIMITS.title} onChange={e => set('title')(e.target.value)}
                placeholder="Cue will suggest one" className={field} />
            </label>

            {error && (
              <div className="flex flex-col gap-1.5">
                <p className="text-sm text-red-500">{error}</p>
                {errorRaw && (
                  <details className={`text-xs ${muted}`}>
                    <summary className="cursor-pointer select-none font-medium text-indigo-600 dark:text-indigo-400">Show what came back</summary>
                    <pre className={`mt-2 max-h-48 overflow-auto whitespace-pre-wrap rounded-lg border p-2 font-mono text-[0.6875rem] ${dark ? 'border-gray-700' : 'border-gray-200'}`}>{errorRaw}</pre>
                  </details>
                )}
              </div>
            )}
          </>)}

          {phase === 'done' && result && (<>
            <AiCaution dark={dark}>AI can get things wrong — play it through before you share it.</AiCaution>
            {result.words && !result.words.same && (
              <p className="text-sm rounded-lg px-3 py-2 bg-amber-50 text-amber-900 dark:bg-amber-950/50 dark:text-amber-200">
                Some of your words came back changed{result.words.firstDifference ? `, starting at “${result.words.firstDifference}”` : ''}. Check them, or try again.
              </p>
            )}
            <div>
              <h3 className={`text-lg font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>{result.song.metadata.title}</h3>
              <p className={`text-xs ${muted}`}>
                {[result.song.metadata.key && `Key of ${result.song.metadata.key}`, result.song.metadata.timeSig, result.song.metadata.tempo && `${result.song.metadata.tempo} bpm`].filter(Boolean).join(' · ')}
                {result.moved ? ' · moved into the key you chose' : ''}
              </p>
              <p className={`text-xs mt-1 ${muted}`}>
                Chords: {result.chords.join(', ')}
                {result.hard.length > 0 && <span className="text-amber-700 dark:text-amber-300"> · harder on {inst}: {result.hard.join(', ')}</span>}
              </p>
            </div>
            <ChartPreview text={result.song.text} dark={dark} />
          </>)}
        </div>

        <div className={`px-5 py-3 border-t ${border} flex flex-wrap items-center justify-end gap-2`}>
          {phase === 'ask' && (<>
            {!aiReady
              ? <button onClick={onSetUpAi} className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 text-white rounded-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2">Set up AI…</button>
              : <button onClick={() => run()} disabled={!!why} title={why || undefined}
                  className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2">
                  <Sparkles size={15} /> Write it
                </button>}
          </>)}
          {phase === 'done' && (<>
            <AiRetryLink usedModel={result?.model} onRetry={m => run(m)} dark={dark} variant="link" label="Try again — smarter" />
            <div className="flex-1" />
            <button onClick={() => setPhase('ask')}
              className={`text-sm font-medium rounded-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2 border ${dark ? 'border-gray-700 text-gray-200' : 'border-gray-300 text-gray-700'}`}>
              <RotateCcw size={15} /> Change and rewrite
            </button>
            <button onClick={save} disabled={saving}
              className="text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-full min-h-11 px-4 py-1.5 inline-flex items-center justify-center gap-2">
              Save to My songs
            </button>
          </>)}
        </div>
      </div>
    </div>
  );
}

// The chart as it will read: labels bold, chords small and coloured above the
// line's words would need Cue's renderer, so they sit inline here.
function ChartPreview({ text, dark }) {
  return (
    <div className={`rounded-xl border px-4 py-3 text-sm leading-relaxed ${dark ? 'border-gray-700 text-gray-100' : 'border-gray-200 text-gray-900'}`}>
      {text.split('\n').map((line, i) => {
        if (/^\s*#\s/.test(line)) {
          return <p key={i} className={`mt-3 first:mt-0 text-xs font-semibold uppercase tracking-wide ${dark ? 'text-gray-400' : 'text-gray-500'}`}>{line.replace(/^\s*#\s*/, '')}</p>;
        }
        if (!line.trim()) return <div key={i} className="h-2" />;
        const parts = line.split(/(\[[^\]]+\])/);
        return (
          <p key={i}>
            {parts.map((p, j) => /^\[[^\]]+\]$/.test(p)
              ? <span key={j} className="text-[0.75rem] font-bold text-indigo-600 dark:text-indigo-400">{p.slice(1, -1)}</span>
              : <span key={j}>{p}</span>)}
          </p>
        );
      })}
    </div>
  );
}
