import { useEffect, useMemo, useRef, useState } from 'react';
import { Plus, X, Download, Upload, SquarePen } from 'lucide-react';
import { getActiveChords, getActiveTuning, chordPrefKey } from '../data/chordLibraries.js';
import { shapesForName, chordPref } from '../utils/chordLookup.js';
import { loadCustomChords, loadHiddenChords, mutateCustomChords, mutateHiddenChords } from '../utils/chordStorage.js';
import ChordDiagram from './ChordDiagram.jsx';
import { detectChords, normalizeChordName } from '../utils/chordDetect.js';
import { convertToBrackets } from '../utils/chordStyle.js';
import { transposeChord, chordId } from '../utils/transpose.js';
import { usePrefs } from '../context/PrefsContext.jsx';
import { saveFilePicker } from '../utils/filePicker.js';
import { dismissOnOutside } from '../utils/overlayDismiss.js';

// Scale levels: index 0–4 → multiplier
const SCALES = [0.7, 0.85, 1.0, 1.3, 1.65];
// Base chord-diagram SVG width at scale 1.0 for N strings, matching ChordDiagram's
// geometry (padLeft*2 + strGap*(N-1) = 20 + 10*(N-1)): 50px for 4 strings, 70px
// for 6. All diagrams in the panel share one instrument, so a single width is
// correct; the auto-fill grid then packs fewer columns for wider (guitar) shapes.
const diagBaseW = (strings) => 20 + 10 * (strings - 1);

function builtinKey(chord) { return `${chord.name}:${chord.frets.join(',')}`; }

// ---- Add custom chord form -------------------------------------------------

// Accept both dash-separated ("0-0-0-3", "8-10-11-10") and compact ("0003") formats.
// Parse a fret string to its NATURAL position count (4 uke/baritone, 6 guitar).
// Dash-separated for two-digit frets ("0-10-9-0"); compact one-char-per-string
// otherwise ("0003"). Empty input defaults to a plain open 4-string so the live
// preview stays sensible while typing. 'X'/'x' → -1 (muted).
function parseFretStr(str) {
  if (!str) return [0, 0, 0, 0];
  const parts = str.includes('-') ? str.split('-') : str.split('');
  return parts.map(p => {
    const c = p.trim();
    if (c === 'X' || c === 'x') return -1;
    const n = parseInt(c, 10);
    return isNaN(n) ? 0 : n;
  });
}

function parseFingerStr(str) {
  if (!str.trim()) return null;
  const parts = str.includes('-') ? str.split('-') : str.split('');
  const arr = parts.map(p => {
    const n = parseInt(p.trim(), 10);
    return (n >= 1 && n <= 4) ? n : null;
  });
  return arr.some(Boolean) ? arr : null;
}

// Accept EXACTLY 4 (ukulele/baritone) or EXACTLY 6 (guitar) positions — nothing
// else. Per-position chars stay strict: digits and X only; two-digit frets are
// allowed via the dash form.
function isValidFretStr(raw) {
  if (raw.includes('-')) {
    const parts = raw.split('-');
    return (parts.length === 4 || parts.length === 6) && parts.every(p => /^([0-9]+|X)$/i.test(p.trim()));
  }
  return /^([0-9X]{4}|[0-9X]{6})$/i.test(raw);
}

function CustomChordForm({ onSave, onCancel, theme, tuning, initialName = '', initialFretsStr = '', initialFingersStr = '' }) {
  const [name,       setName]       = useState(initialName);
  const [fretsStr,   setFretsStr]   = useState(initialFretsStr);
  const [fingersStr, setFingersStr] = useState(initialFingersStr);
  const dark = theme === 'dark';
  const { chordColor, chordLabelScale } = usePrefs();

  const previewFrets   = parseFretStr(fretsStr);
  const previewFingers = parseFingerStr(fingersStr);
  const previewChord   = { name: name || '?', frets: previewFrets, ...(previewFingers ? { fingers: previewFingers } : {}) };

  function handleSave(e) {
    e.preventDefault();
    if (!name.trim() || !isValidFretStr(fretsStr.toUpperCase())) return;
    const frets   = parseFretStr(fretsStr.toUpperCase());
    const fingers = parseFingerStr(fingersStr);
    // Canonicalize the name (Am7-5 → Am7b5, Am7(b5) → Am7b5) so the shape matches
    // the same canonical name the song's chords are detected under.
    onSave({ name: normalizeChordName(name.trim()), type: 'custom', frets, ...(fingers ? { fingers } : {}) });
  }

  const inp = `w-full border rounded px-2 py-1.5 text-sm font-mono outline-none focus:border-indigo-500 ${dark ? 'bg-gray-800 border-gray-700 text-white placeholder-gray-600' : 'bg-white border-gray-300 text-gray-900 placeholder-gray-400'}`;
  const lbl = `block text-xs font-medium mb-1 ${dark ? 'text-gray-400' : 'text-gray-600'}`;
  const hint = `text-[0.625rem] mt-0.5 ${dark ? 'text-gray-600' : 'text-gray-400'}`;

  return (
    <form onSubmit={handleSave} className={`border rounded-lg p-3 space-y-3 ${dark ? 'border-gray-700 bg-gray-900' : 'border-gray-200 bg-gray-50'}`}>
      {/* Live preview */}
      <div className="flex justify-center py-1">
        <ChordDiagram chord={previewChord} scale={1.3} nameScale={1 + chordLabelScale / 100} theme={theme} chordColor={chordColor} tuning={tuning} />
      </div>

      <div>
        <label className={lbl}>Chord Name</label>
        <input autoFocus value={name} onChange={e => setName(e.target.value)}
          placeholder="e.g. C, G7, Dm" className={inp} />
      </div>

      <div>
        <label className={lbl}>Fret Numbers <span className={`font-normal ${dark ? 'text-gray-600' : 'text-gray-400'}`}>(G · C · E · A)</span></label>
        <input value={fretsStr}
          onChange={e => setFretsStr(e.target.value.toUpperCase().replace(/[^0-9X\-]/g, '').slice(0, 17))}
          placeholder="0-0-0-3" maxLength={17}
          className={inp} />
        <p className={hint}>0 = open · X = muted · use dashes between strings (e.g. 8-10-11-10)</p>
      </div>

      <div>
        <label className={lbl}>Finger Numbers <span className={`font-normal ${dark ? 'text-gray-600' : 'text-gray-400'}`}>(optional)</span></label>
        <input value={fingersStr}
          onChange={e => setFingersStr(e.target.value.replace(/[^0-4]/g, '').slice(0, 6))}
          placeholder="0000" maxLength={6}
          className={`${inp} tracking-[0.35em]`} />
        <p className={hint}>1=index · 2=middle · 3=ring · 4=pinky · 0=none</p>
      </div>

      <div className="flex gap-2 pt-1">
        <button type="submit" disabled={!name.trim() || !isValidFretStr(fretsStr.toUpperCase())}
          className="flex-1 h-11 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-white rounded-full transition-colors">
          Save
        </button>
        <button type="button" onClick={onCancel}
          className={`flex-1 h-11 text-sm rounded-full transition-colors border ${dark ? 'border-gray-600 text-gray-200 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-100'}`}>
          Cancel
        </button>
      </div>
    </form>
  );
}

// ---- SongChordPanel --------------------------------------------------------

export default function SongChordPanel({ text, semitones = 0, useFlats = false, sizeLevel = 2, onSizeLevelChange, readonly = false, chordPrefs = {}, onChordPrefsChange, extraCustomChords = [], onCustomRemoved, bottomInset }) {
  const { theme, chordColor, instrument, chordLabelScale } = usePrefs();
  const dark = theme === 'dark';
  const tuning = getActiveTuning(instrument);

  // Custom + hidden shapes are scoped to the active instrument. Re-sync when the
  // instrument changes (a live selector arrives in PR3; today it changes only on
  // reload, but this keeps the panel correct either way).
  const [customChords, setCustomChords] = useState(() => loadCustomChords(instrument));
  const [hiddenBuiltins, setHiddenBuiltins] = useState(() => new Set(loadHiddenChords(instrument)));
  useEffect(() => {
    setCustomChords(loadCustomChords(instrument));
    setHiddenBuiltins(new Set(loadHiddenChords(instrument)));
  }, [instrument]);
  const [addingCustom, setAddingCustom] = useState(null); // null = closed, string = open (pre-filled name)
  const [expandedChord, setExpandedChord] = useState(null); // name of chord whose picker is open
  const [editingChord, setEditingChord] = useState(null); // { originalName, originalFrets, isCustom, initialFretsStr, initialFingersStr }
  const [importFmtOpen, setImportFmtOpen] = useState(false);
  const [selectedChordName, setSelectedChordName] = useState(null); // chord highlighted for Edit

  // Detect chord names from source text, then transpose by semitones if a View Key is active.
  const detectedNames = useMemo(() => {
    const raw = detectChords(convertToBrackets(text));
    if (!semitones) return raw;
    const seen = new Set();
    return raw.map(name => transposeChord(name, semitones, useFlats)).filter(name => {
      if (seen.has(name)) return false;
      seen.add(name);
      return true;
    });
  }, [text, semitones, useFlats]);

  // Custom shapes available for display = this device's library plus any shapes
  // carried by a shared/pulled song (extraCustomChords), so a viewer sees the
  // publisher's shapes without them being in their own library. Deduped by
  // name+frets; display-only (never written to localStorage).
  const displayCustoms = useMemo(() => {
    if (!extraCustomChords?.length) return customChords;
    const seen = new Set(customChords.map(c => `${c.name}|${(c.frets || []).join(',')}`));
    const extra = extraCustomChords.filter(c => Array.isArray(c.frets) && !seen.has(`${c.name}|${c.frets.join(',')}`));
    return extra.length ? [...customChords, ...extra] : customChords;
  }, [customChords, extraCustomChords]);

  // THROUGH shapesForName, not a second copy of it. This panel used to rebuild
  // the same lookup inline — built-ins minus hidden, then customs — which is how
  // the two would come to disagree, and did: the slash-chord fallback added to
  // chordLookup reached Present, the PDF and the width measurer, and would have
  // missed the one screen where you actually look chords up.
  const groups = useMemo(() =>
    detectedNames.map(name => ({
      name,
      shapes: shapesForName(name, instrument, displayCustoms, hiddenBuiltins),
    })),
    [detectedNames, displayCustoms, hiddenBuiltins, instrument]
  );

  const scale   = SCALES[Math.max(0, Math.min(4, sizeLevel))];

  // chordPrefs stores the selected shape's frets key (e.g. "0,2,3,1") rather than
  // a positional index, so a choice survives across devices where the custom-chord
  // list (and thus shape order) differs. Older songs stored a numeric index, still
  // honored as a fallback. shapeKey/prefIndex convert between the two.
  const shapeKey = (shape) => (shape?.frets ? shape.frets.join(',') : '');
  // Read/write the voicing pref under the instrument-namespaced key: ukulele uses
  // the bare chord name (existing records), other instruments a prefixed key, so
  // a baritone selection never overwrites the ukulele one (finding 6i).
  function prefIndex(name, shapes) {
    const p = chordPref(chordPrefs, instrument, name);
    if (p == null) return 0;
    if (typeof p === 'number') return Math.min(Math.max(0, p), Math.max(0, shapes.length - 1));
    const i = shapes.findIndex(s => shapeKey(s) === p);
    return i >= 0 ? i : 0;
  }
  function selectShape(name, idx) {
    const shapes = groups.find(g => g.name === name)?.shapes ?? [];
    onChordPrefsChange?.({ ...chordPrefs, [chordPrefKey(instrument, name)]: shapeKey(shapes[idx]) || idx });
    setExpandedChord(null);
  }

  // Every write below goes through mutate*Chords, which re-reads the stored
  // library first. `customChords` is a render snapshot, not the truth: the AI
  // chord tools in the editor write while this panel is mounted, and persisting
  // the snapshot instead would drop whatever they added.
  function handleSaveCustom(chord) {
    setCustomChords(mutateCustomChords(instrument, cur => [...cur, chord]));
    setAddingCustom(null);
  }

  function handleSaveEdited(chord) {
    // Saved as it was: nothing to write, and no second copy of a built-in shape.
    if (chord.name === editingChord.originalName && shapeKey(chord) === editingChord.originalFrets.join(',')
        && (chord.fingers || []).map(f => f || 0).join('') === editingChord.initialFingersStr) {
      setEditingChord(null);
      return;
    }
    setCustomChords(mutateCustomChords(instrument, cur => {
      const updated = [...cur];
      if (editingChord?.isCustom) {
        const origKey = editingChord.originalFrets.join(',');
        const idx = updated.findIndex(c => chordId(c.name) === chordId(editingChord.originalName) && c.frets.join(',') === origKey);
        if (idx !== -1) updated[idx] = chord; else updated.push(chord);
      } else {
        updated.push(chord);
      }
      return updated;
    }));
    if (editingChord?.isCustom) onCustomRemoved?.(editingChord.originalName, editingChord.originalFrets);
    // The shape just edited is the one this song shows, so the song follows it:
    // a song remembers its choice by the frets, and those may have just changed.
    const prefKey = chordPrefKey(instrument, editingChord.originalName);
    const followsAlready = editingChord.isCustom && chordPref(chordPrefs, instrument, editingChord.originalName) == null;
    if (chord.name === editingChord.originalName && !followsAlready && chordPrefs?.[prefKey] !== shapeKey(chord)) {
      onChordPrefsChange?.({ ...chordPrefs, [prefKey]: shapeKey(chord) });
    }
    setEditingChord(null);
  }

  function handleEditSelected() {
    if (!selectedChordName) return;
    const group = groups.find(g => g.name === selectedChordName);
    if (!group) return;
    if (group.shapes.length === 0) {
      setAddingCustom(selectedChordName);
      setExpandedChord(null);
      setImportFmtOpen(false);
      return;
    }
    openEditForm(selectedChordName, group.shapes[prefIndex(selectedChordName, group.shapes)]);
  }

  // DOUBLE-CLICK (or double-tap) A DIAGRAM TO EDIT IT.
  //
  // Not onDoubleClick: the first click swaps the list for that chord's shapes,
  // or the shapes back for the list, so the second lands on whatever is there
  // now and the diagram never hears of it. Each diagram click leaves a note
  // instead, and the panel takes a second click at the same spot, soon after,
  // as the edit, before anything under it can react. The first click still acts
  // at once; nothing waits to see whether another is coming.
  const lastTapRef = useRef(null); // { name, shape, x, y, at }
  function noteTap(e, name, shape) {
    lastTapRef.current = { name, shape, x: e.clientX, y: e.clientY, at: e.timeStamp };
  }
  function catchSecondTap(e) {
    const tap = lastTapRef.current;
    lastTapRef.current = null;
    if (!tap || readonly) return;
    if (e.timeStamp - tap.at > 450 || Math.hypot(e.clientX - tap.x, e.clientY - tap.y) > 25) return;
    e.stopPropagation();
    e.preventDefault();
    setSelectedChordName(tap.name);
    openEditForm(tap.name, tap.shape);
  }

  function openEditForm(name, shape) {
    const fretsStr = shape.frets.map(f => f === -1 ? 'X' : String(f)).join('-');
    const fingersStr = shape.fingers ? shape.fingers.map(f => f || 0).join('') : '';
    setEditingChord({ originalName: name, originalFrets: shape.frets, isCustom: shape.type === 'custom', initialFretsStr: fretsStr, initialFingersStr: fingersStr });
    setExpandedChord(null);
    setAddingCustom(null);
    setImportFmtOpen(false);
  }

  async function handleExportChordsCsv() {
    const allShapes = [...getActiveChords(instrument), ...customChords];
    const rows = allShapes.map(c => {
      const frets   = c.frets.map(f => f === -1 ? 'X' : String(f)).join('-');
      const fingers = c.fingers ? c.fingers.join('') : '';
      return fingers ? `${c.name},${frets},${fingers}` : `${c.name},${frets}`;
    });
    // Header comment names the instrument so a later import isn't silently
    // cross-tuning; import ignores '#' rows and writes to the active instrument.
    const header = `# Cue chords — instrument: ${instrument} (${tuning.join('')})`;
    const date = new Date().toISOString().slice(0, 10);
    await saveFilePicker(new Blob([[header, ...rows].join('\n')], { type: 'text/csv' }), `cue-chords-${date}.csv`);
  }

  function handleDeleteBuiltin(chord) {
    const key = builtinKey(chord);
    setHiddenBuiltins(new Set(mutateHiddenChords(instrument, cur => cur.includes(key) ? cur : [...cur, key])));
  }

  function handleDeleteCustom(name, frets) {
    const key = frets.join(',');
    setCustomChords(mutateCustomChords(instrument, cur =>
      cur.filter(c => !(chordId(c.name) === chordId(name) && c.frets.join(',') === key))));
    // The editor shows the shapes its AI tools added this session through
    // extraCustomChords as well. Gone from the library but still in that list,
    // a deleted shape stayed on screen until the editor was left (Howard,
    // 2026-11-17), so the editor is told to drop it too.
    onCustomRemoved?.(name, frets);
    const next = { ...chordPrefs };
    const before = chordPrefKey(instrument, '');
    for (const k of Object.keys(next)) if (k.startsWith(before) && chordId(k.slice(before.length)) === chordId(name)) delete next[k];
    onChordPrefsChange?.(next);
  }

  function handleImportCsv() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,text/csv';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = async () => {
      document.body.removeChild(input);
      const file = input.files?.[0];
      if (!file) return;
      const lines = (await file.text()).split(/\r?\n/);
      // Fresh read, then one write of the same array: an import must not drop a
      // shape saved since this panel rendered (see mutateCustomChords).
      const existing = loadCustomChords(instrument);
      let added = 0, skipped = 0, invalid = 0;

      for (const line of lines) {
        const cols = line.split(',');
        const name      = normalizeChordName(cols[0]?.trim() ?? '');
        const fretsRaw  = (cols[1]?.trim() ?? '').toUpperCase();
        const fingersRaw = (cols[2]?.trim() ?? '').replace(/-/g, '0');

        if (!name) continue; // blank line
        if (!isValidFretStr(fretsRaw)) {
          // Rows whose field 1 starts with A-G look like attempted chords — count invalid.
          // Other rows (e.g. header "Chord Name, Fret Numbers, …") are silently skipped.
          if (/^[A-Ga-g]/.test(name)) invalid++;
          continue;
        }

        const frets   = parseFretStr(fretsRaw);
        const fingers = parseFingerStr(fingersRaw);
        const key     = frets.join(',');

        if (existing.some(c => c.name === name && c.frets.join(',') === key)) {
          skipped++;
          continue;
        }

        existing.push({ name, type: 'custom', frets, ...(fingers ? { fingers } : {}) });
        added++;
      }

      setCustomChords(mutateCustomChords(instrument, () => existing)); // `existing` is already the fresh library

      const summary = [`${added} shape${added !== 1 ? 's' : ''} added`];
      if (skipped) summary.push(`${skipped} skipped (already present)`);
      if (invalid) summary.push(`${invalid} invalid row${invalid !== 1 ? 's' : ''} skipped`);
      alert(`CSV import: ${summary.join(', ')}.`);
    };
    input.click();
  }

  function handleImportChords() {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'application/json,.json';
    input.style.display = 'none';
    document.body.appendChild(input);
    input.onchange = async () => {
      document.body.removeChild(input);
      const file = input.files?.[0];
      if (!file) return;
      let data;
      try { data = JSON.parse(await file.text()); } catch { alert('Invalid JSON file.'); return; }
      if (data.type !== 'cue-chords' || !Array.isArray(data.chords)) {
        alert('This file is not a Cue chord library export.');
        return;
      }
      // Fresh read, then one write of the same array: an import must not drop a
      // shape saved since this panel rendered (see mutateCustomChords).
      const existing = loadCustomChords(instrument);
      let added = 0, skipped = 0;
      for (const chord of data.chords) {
        const isDupe = existing.some(c => c.name === chord.name && c.frets.join(',') === chord.frets.join(','));
        if (isDupe) { skipped++; continue; }
        existing.push(chord);
        added++;
      }
      setCustomChords(mutateCustomChords(instrument, () => existing)); // `existing` is already the fresh library
      alert(`Import complete: ${added} chord shape${added !== 1 ? 's' : ''} added, ${skipped} skipped (already present).`);
    };
    input.click();
  }

  const border  = dark ? 'border-gray-800' : 'border-gray-200';
  const mutedTx = dark ? 'text-gray-600'   : 'text-gray-400';
  const btnBase = `w-9 h-9 flex items-center justify-center rounded-lg text-xs font-bold transition-colors ${dark ? 'bg-gray-800 hover:bg-gray-700 text-gray-300' : 'bg-gray-200 hover:bg-gray-300 text-gray-600'}`;

  // If the expanded chord disappears from the song, close the picker.
  useEffect(() => {
    if (expandedChord !== null && !groups.some(g => g.name === expandedChord)) {
      setExpandedChord(null);
    }
  }, [groups, expandedChord]);

  // If the selected chord disappears (song/key changed), clear the selection.
  useEffect(() => {
    if (selectedChordName !== null && !groups.some(g => g.name === selectedChordName)) {
      setSelectedChordName(null);
    }
  }, [groups, selectedChordName]);

  // Resolve the group currently in picker mode (null = normal list).
  const pickerGroup = expandedChord !== null
    ? (groups.find(g => g.name === expandedChord) ?? null)
    : null;

  // ── Build inner content outside JSX to avoid IIFE quirks ─────────────────
  let innerContent;

  if (detectedNames.length === 0) {
    innerContent = (
      <div className="flex flex-col items-center justify-center h-full gap-2 px-3 py-6">
        <p className={`text-xs text-center ${mutedTx}`}>No chords detected</p>
        {!readonly && (
          addingCustom !== null
            ? <div className="w-full px-2"><CustomChordForm key={addingCustom} theme={theme} tuning={tuning} initialName={addingCustom} onSave={handleSaveCustom} onCancel={() => setAddingCustom(null)} /></div>
            : <button onClick={() => setAddingCustom('')} className="text-xs text-indigo-600 hover:text-indigo-400 transition-colors">+ Add custom chord</button>
        )}
      </div>
    );
  } else if (pickerGroup !== null) {
    // ── PICKER MODE ──────────────────────────────────────────────────────────
    const pickerName  = pickerGroup.name;
    const pickerShapes = pickerGroup.shapes;
    const selectedIdx = prefIndex(pickerName, pickerShapes);

    innerContent = (
      <>
        {/* Header */}
        <div className={`flex items-center justify-between px-3 py-2 border-b ${border} shrink-0`}>
          <span className={`text-sm font-mono font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>{pickerName}</span>
          <button
            onClick={() => setExpandedChord(null)}
            className={`text-xs h-9 px-3 rounded-lg transition-colors ${dark ? 'text-gray-400 hover:text-white hover:bg-gray-800' : 'text-gray-500 hover:text-gray-900 hover:bg-gray-100'}`}
          >
            ✕ Done
          </button>
        </div>

        {/* Voicings */}
        <div className="flex-1 overflow-y-auto p-3" style={bottomInset ? { paddingBottom: bottomInset } : undefined}>
          <div className="flex flex-wrap gap-2 items-start">
            {pickerShapes.map((shape, idx) => {
              const isSelected = selectedIdx === idx;
              const isCustom   = shape.type === 'custom';
              return (
                <div key={idx} className="relative group/s">
                  <div
                    onClick={(e) => { if (!readonly) noteTap(e, pickerName, shape); selectShape(pickerName, idx); }}
                    className={`cursor-pointer select-none rounded-lg border p-0.5 transition-colors ${
                      isSelected
                        ? dark ? 'border-indigo-500 bg-indigo-950/50' : 'border-indigo-500 bg-white'
                        : dark ? 'border-gray-700 hover:border-gray-500 bg-gray-900/50' : 'border-gray-300 hover:border-gray-400 bg-white'
                    }`}
                  >
                    <ChordDiagram chord={shape} scale={scale} nameScale={1 + chordLabelScale / 100} theme={theme} chordColor={chordColor} tuning={tuning} />
                  </div>
                  {!readonly && (
                    <button
                      onClick={() => isCustom ? handleDeleteCustom(pickerName, shape.frets) : handleDeleteBuiltin(shape)}
                      className={`absolute -top-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center opacity-0 group-hover/s:opacity-100 pointer-coarse:opacity-100 transition-opacity ${dark ? 'bg-gray-800 border-gray-700 text-gray-500 hover:text-red-400' : 'bg-white border-gray-300 text-gray-400 hover:text-red-500'}`}
                      title={isCustom ? 'Delete custom shape' : 'Hide built-in shape'}
                    >
                      <X size={9} />
                    </button>
                  )}
                </div>
              );
            })}

            {/* Add voicing button */}
            {!readonly && addingCustom !== pickerName && (
              <button
                onClick={() => setAddingCustom(pickerName)}
                className={`border border-dashed rounded-lg p-1 text-center transition-colors cursor-pointer ${dark ? 'border-gray-700 hover:border-indigo-600 text-gray-600 hover:text-indigo-400' : 'border-gray-300 hover:border-indigo-400 text-gray-400 hover:text-indigo-600'}`}
                style={{ minWidth: `${Math.round(diagBaseW(tuning.length) * scale)}px`, minHeight: '60px' }}
              >
                <Plus size={14} className="mx-auto mb-0.5" />
                <span className="text-[0.5625rem]">Add</span>
              </button>
            )}
          </div>

          {!readonly && addingCustom === pickerName && (
            <div className="mt-3">
              <CustomChordForm key={pickerName} theme={theme} tuning={tuning} initialName={pickerName} onSave={handleSaveCustom} onCancel={() => setAddingCustom(null)} />
            </div>
          )}
        </div>
      </>
    );
  } else {
    // ── NORMAL MODE ──────────────────────────────────────────────────────────
    innerContent = (
      <>
        {/* Size control */}
        {onSizeLevelChange && (
          <div className={`flex items-center justify-between px-2 py-1.5 border-b ${border} shrink-0`}>
            <span className={`text-[0.625rem] uppercase tracking-wide ${mutedTx}`}>Size</span>
            <div className="flex items-center gap-1">
              <button className={btnBase} onClick={() => onSizeLevelChange(Math.max(0, sizeLevel - 1))} disabled={sizeLevel === 0}>−</button>
              <span className={`text-xs w-4 text-center ${mutedTx}`}>{sizeLevel + 1}</span>
              <button className={btnBase} onClick={() => onSizeLevelChange(Math.min(4, sizeLevel + 1))} disabled={sizeLevel === 4}>+</button>
            </div>
          </div>
        )}

        {/* Chord diagrams */}
        <div className="flex-1 overflow-y-auto p-2" style={bottomInset ? { paddingBottom: bottomInset } : undefined}>
          <div className="grid gap-2 justify-center" style={{ gridTemplateColumns: `repeat(auto-fill, ${Math.round(diagBaseW(tuning.length) * scale)}px)` }}>
            {groups.map(({ name, shapes }) => {
              const selectedIdx = prefIndex(name, shapes);

              if (shapes.length === 0) {
                if (!readonly && addingCustom === name) {
                  return (
                    <div key={name} className="col-span-full">
                      <CustomChordForm key={name} theme={theme} tuning={tuning} initialName={name} onSave={handleSaveCustom} onCancel={() => setAddingCustom(null)} />
                    </div>
                  );
                }
                return (
                  <div
                    key={name}
                    onClick={!readonly ? () => setAddingCustom(name) : undefined}
                    title={!readonly ? `Add shape for ${name}` : undefined}
                    className={`border border-dashed rounded-lg p-1 text-center select-none transition-colors ${
                      !readonly ? `cursor-pointer ${dark ? 'hover:border-indigo-600 hover:bg-indigo-950/40' : 'hover:border-indigo-400 hover:bg-indigo-50'}` : ''
                    } ${dark ? 'border-gray-800' : 'border-gray-300'}`}
                  >
                    <p className={`text-xs font-mono font-semibold ${dark ? 'text-gray-500' : 'text-gray-400'}`}>{name}</p>
                    <p className={`text-[0.5625rem] ${mutedTx}`}>{!readonly ? '+ add' : '?'}</p>
                  </div>
                );
              }

              const selectedShape = shapes[selectedIdx];
              const hasAlternates = shapes.length > 1;
              const isCustom      = selectedShape.type === 'custom';
              return (
                <div key={name} className="relative group">
                  <div
                    onClick={!readonly ? (e) => { noteTap(e, name, selectedShape); setSelectedChordName(name); setExpandedChord(name); } : undefined}
                    className={!readonly ? `cursor-pointer select-none rounded-lg border p-0.5 transition-colors ${
                      name === selectedChordName
                        ? 'border-indigo-500'
                        : dark ? 'border-transparent hover:border-indigo-600' : 'border-transparent hover:border-indigo-400'
                    }` : ''}
                    title={!readonly ? (hasAlternates ? `${shapes.length} voicings — click to pick · double-click to edit` : 'Click to manage voicings · double-click to edit') : undefined}
                  >
                    {/* The name the SONG uses, over the shape you actually play.
                        For a slash chord those differ — Dm7/G is played as a
                        Dm7 — and the chart's name is the one you are scanning
                        for, so that is what goes above the grid. What went
                        missing is said below rather than hidden. */}
                    <ChordDiagram chord={selectedShape.droppedBass ? { ...selectedShape, name } : selectedShape} scale={scale} nameScale={1 + chordLabelScale / 100} theme={theme} chordColor={chordColor} tuning={tuning} />
                  </div>
                  {hasAlternates && (
                    <div className={`absolute bottom-1 right-1 text-[0.5rem] leading-none px-0.5 rounded pointer-events-none ${dark ? 'text-gray-600 bg-gray-950' : 'text-gray-400 bg-white'}`}>
                      {selectedIdx + 1}/{shapes.length}
                    </div>
                  )}
                  {/* The bass note this instrument cannot reach. Worth saying
                      out loud: the grid is the right thing to play and it is
                      also not the whole chord, and a player deciding whether
                      that matters needs to know which note is gone. */}
                  {selectedShape.droppedBass && (
                    <div
                      className={`absolute bottom-1 left-1 text-[0.5rem] leading-none px-0.5 rounded pointer-events-none ${dark ? 'text-gray-600 bg-gray-950' : 'text-gray-400 bg-white'}`}
                      title={`${name} played as ${selectedShape.slashBase} — no string reaches the ${selectedShape.droppedBass} bass`}
                    >
                      no {selectedShape.droppedBass} bass
                    </div>
                  )}
                  {/* No touch (pointer-coarse) reveal in the browse grid: on a
                      touchscreen every tile would show a delete X, inviting
                      accidental deletes. Deleting happens in the picker (tap a
                      chord to open it) instead. Mouse keeps the hover reveal. */}
                  {!readonly && (
                    <button
                      onClick={() => isCustom ? handleDeleteCustom(name, selectedShape.frets) : handleDeleteBuiltin(selectedShape)}
                      className={`absolute -top-1 -right-1 w-4 h-4 rounded-full border flex items-center justify-center opacity-0 group-hover:opacity-100 transition-opacity ${dark ? 'bg-gray-800 border-gray-700 text-gray-500 hover:text-red-400' : 'bg-white border-gray-300 text-gray-400 hover:text-red-500'}`}
                      title={isCustom ? 'Delete custom shape' : 'Hide built-in shape'}
                    >
                      <X size={9} />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottom bar */}
        {!readonly && (
          <div className={`shrink-0 border-t p-2 ${border}`}>
            {editingChord !== null
              ? <CustomChordForm
                  key={`edit-${editingChord.originalName}-${editingChord.originalFrets.join(',')}`}
                  theme={theme}
                  tuning={tuning}
                  initialName={editingChord.originalName}
                  initialFretsStr={editingChord.initialFretsStr}
                  initialFingersStr={editingChord.initialFingersStr}
                  onSave={handleSaveEdited}
                  onCancel={() => setEditingChord(null)}
                />
              : addingCustom === ''
              ? <CustomChordForm key="" theme={theme} tuning={tuning} initialName="" onSave={handleSaveCustom} onCancel={() => setAddingCustom(null)} />
              : (
                <div className="flex items-center gap-0.5">
                  <button onClick={() => { setAddingCustom(''); setEditingChord(null); }}
                    title="Add"
                    className={`w-11 h-11 pointer-fine:w-9 pointer-fine:h-9 flex items-center justify-center rounded-lg transition-colors ${dark ? 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800' : 'text-gray-400 hover:text-indigo-600 hover:bg-gray-100'}`}>
                    <Plus size={18} />
                  </button>
                  <button
                    title={selectedChordName ? `Edit ${selectedChordName}` : 'Select a chord to edit'}
                    disabled={!selectedChordName}
                    onClick={handleEditSelected}
                    className={`w-9 h-9 flex items-center justify-center rounded-lg transition-colors disabled:opacity-30 disabled:cursor-not-allowed ${dark ? 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800' : 'text-gray-400 hover:text-indigo-600 hover:bg-gray-100'}`}>
                    <SquarePen size={18} />
                  </button>
                  <div className="flex-1" />
                  <div className="relative">
                    <button onClick={() => setImportFmtOpen(v => !v)}
                      title="Import"
                      className={`w-11 h-11 pointer-fine:w-9 pointer-fine:h-9 flex items-center justify-center rounded-lg transition-colors ${dark ? 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800' : 'text-gray-400 hover:text-indigo-600 hover:bg-gray-100'}`}>
                      <Download size={18} />
                    </button>
                    {importFmtOpen && (
                      <>
                        <div className="fixed inset-0 z-10" {...dismissOnOutside(() => setImportFmtOpen(false))} />
                        <div className={`absolute bottom-10 right-0 z-20 w-28 rounded-lg shadow-xl overflow-hidden border ${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-200'}`}>
                          <button onClick={() => { handleImportCsv(); setImportFmtOpen(false); }} className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${dark ? 'hover:bg-gray-700 text-gray-300' : 'hover:bg-gray-100 text-gray-700'}`}>CSV</button>
                          <button onClick={() => { handleImportChords(); setImportFmtOpen(false); }} className={`w-full text-left px-3 py-1.5 text-xs transition-colors ${dark ? 'hover:bg-gray-700 text-gray-300' : 'hover:bg-gray-100 text-gray-700'}`}>JSON</button>
                        </div>
                      </>
                    )}
                  </div>
                  <button onClick={handleExportChordsCsv} title="Export"
                    className={`w-11 h-11 pointer-fine:w-9 pointer-fine:h-9 flex items-center justify-center rounded-lg transition-colors ${dark ? 'text-gray-500 hover:text-indigo-400 hover:bg-gray-800' : 'text-gray-400 hover:text-indigo-600 hover:bg-gray-100'}`}>
                    <Upload size={18} />
                  </button>
                </div>
              )
            }
          </div>
        )}
      </>
    );
  }

  return (
    <div className="flex flex-col h-full" onClickCapture={catchSecondTap}>
      {innerContent}
    </div>
  );
}
