import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import CornerClose from './CornerClose.jsx';
import FindSong, { SEARCH_FROM } from './FindSong.jsx';
import LongList from './LongList.jsx';
import { lostSince, getSongsBack, driveStatus } from '../lib/driveSync.js';
import { whenWords } from '../utils/drivePlan.js';

const count = (n) => `${n.toLocaleString()} song${n === 1 ? '' : 's'}`;

// Songs that are in an earlier backup and not in the library now, to get back
// one by one (utils/getBack.js). Drawn on the page itself: Settings slides, and
// a window inside something that slides is placed against it, not the screen.
export default function GetSongsBack({ backup, dark, onClose }) {
  const [found, setFound] = useState(null);     // null while reading | { then, songs }
  const [error, setError] = useState('');
  const [ticked, setTicked] = useState(new Set());
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(0);
  const box = useRef(null);

  useEffect(() => {
    let current = true;
    lostSince(backup).then(f => { if (current) setFound(f); }, err => {
      console.warn('[drive]', err);
      if (current) setError(err.message);
    });
    return () => { current = false; };
  }, [backup]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (found?.songs || []).filter(s => !q || `${s.title} ${s.artist}`.toLowerCase().includes(q));
  }, [found, search]);

  const toggle = (id) => setTicked(t => { const n = new Set(t); if (!n.delete(id)) n.add(id); return n; });
  async function go() {
    setBusy(true); setError('');
    const ok = await getSongsBack(found.then, [...ticked]);
    setBusy(false);
    if (ok) setDone(ticked.size);
    else setError(driveStatus().error?.message || 'Your library changed while this was working. Try again.');
  }

  const strong = dark ? 'text-white' : 'text-gray-900', soft = dark ? 'text-gray-400' : 'text-gray-500';
  const any = !!found?.songs.length;
  return createPortal(
    <div className="fixed inset-0 z-[60] flex items-center justify-center" role="dialog" aria-labelledby="songs-back">
      <div className={`relative w-[26rem] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-3rem)] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <CornerClose dark={dark} label="Close" onClick={onClose} />
        <div className="flex flex-col gap-1 pr-9">
          <h2 id="songs-back" className={`text-base font-semibold ${strong}`}>Get songs back</h2>
          <p role="status" className={`text-sm ${soft}`}>
            {done ? `${count(done)} back in your library, and in any sets ${done === 1 ? 'it was' : 'they were'} in that you still have.`
              : !found ? (error ? 'That version couldn’t be read.' : 'Reading that version…')
              : any ? `In the version from ${backup.device}, ${whenWords(backup.at)}, but not in your library now. Nothing else changes.`
              : `Every song in the version from ${backup.device}, ${whenWords(backup.at)}, is in your library.`}
          </p>
        </div>
        {any && !done && (<>
          {found.songs.length >= SEARCH_FROM && <FindSong value={search} onChange={setSearch} dark={dark} />}
          <div ref={box} className={`flex-1 min-h-0 overflow-y-auto rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
            <LongList count={rows.length} scrollRef={box} estimate={() => 52} keyOf={i => rows[i].id}
              renderRow={i => (
                <label key={rows[i].id} className={`flex items-center gap-3 px-3 min-h-[3.25rem] cursor-pointer select-none border-b ${dark ? 'border-gray-800' : 'border-gray-100'}`}>
                  <input type="checkbox" checked={ticked.has(rows[i].id)} disabled={busy} onChange={() => toggle(rows[i].id)} className="w-5 h-5 shrink-0 accent-indigo-600" />
                  <span className="min-w-0">
                    <span className={`block text-sm truncate ${strong}`}>{rows[i].title}</span>
                    {rows[i].artist && <span className={`block text-xs truncate ${soft}`}>{rows[i].artist}</span>}
                  </span>
                </label>
              )} />
            {!rows.length && <p className={`px-3 py-4 text-sm ${soft}`}>No song matches.</p>}
          </div>
        </>)}
        {error && <p className="text-xs text-red-600 dark:text-red-400">{error}</p>}
        {any && !done && (
          <button type="button" disabled={busy || !ticked.size} onClick={go}
            className="min-h-11 pointer-fine:min-h-9 px-4 rounded-full text-sm font-medium transition-colors disabled:opacity-50 bg-indigo-600 hover:bg-indigo-500 text-white">
            {busy ? 'Getting back…' : ticked.size ? `Get ${count(ticked.size)} back` : 'Get back'}
          </button>
        )}
      </div>
    </div>, document.body);
}
