import { useMemo, useState } from 'react';
import { Search } from 'lucide-react';
import BookChoice, { startBook, bookChoice } from './BookChoice.jsx';
import CornerClose from './CornerClose.jsx';
import { normalizeTitle } from '../utils/contentHash.js';
import { songsOf } from '../utils/onSong.js';

// What to bring in from OnSong. A backup lists its sets, none ticked and the
// newest first, since a library of years of them would bury your own; and it
// can bring every song, in a set or not. A set file has just the one, so it is
// asked only the rest: where the songs go, whether ones you have are used again,
// and what becomes of a set of yours with the same name.
//
// onImport({ sets, everything, reuse, replace, book })
export default function OnSongDialog({ dark, fileName, library, records, setNames, onImport, onCancel }) {
  const backup = library.backup;
  const [ticked, setTicked] = useState(() => new Set(backup ? [] : library.sets.map(s => s.id)));
  const [everything, setEverything] = useState(false);
  const [reuse, setReuse] = useState(true);
  const [replace, setReplace] = useState(false);
  const [find, setFind] = useState('');
  const [book, setBook] = useState(() => startBook(true, backup ? 'OnSong' : library.sets[0].name));

  const mine = useMemo(() => new Set(setNames.map(normalizeTitle)), [setNames]);
  const have = (s) => mine.has(normalizeTitle(s.name));
  const shown = library.sets.filter(s => normalizeTitle(s.name).includes(normalizeTitle(find)));
  const chosen = library.sets.filter(s => ticked.has(s.id));
  const count = useMemo(() => songsOf(library, library.sets.filter(s => ticked.has(s.id)), everything).length, [library, ticked, everything]);
  const clash = chosen.filter(have).length;
  const into = bookChoice(book);
  const allShown = shown.length > 0 && shown.every(s => ticked.has(s.id));

  const toggle = (id) => setTicked(t => { const n = new Set(t); if (!n.delete(id)) n.add(id); return n; });
  const toggleShown = () => setTicked(t => { const n = new Set(t); for (const s of shown) if (allShown) n.delete(s.id); else n.add(s.id); return n; });

  const n = (k, word) => `${k.toLocaleString()} ${word}${k === 1 ? '' : 's'}`;
  const muted = dark ? 'text-gray-400' : 'text-gray-500';
  const strong = dark ? 'text-gray-100' : 'text-gray-900';
  const tick = 'h-4 w-4 shrink-0 accent-indigo-600';
  const row = `flex items-center gap-2 text-sm ${strong}`;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
      <div role="dialog" aria-label="Import from OnSong" className={`relative w-[28rem] max-w-full rounded-2xl shadow-2xl ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <CornerClose dark={dark} label="Cancel" onClick={onCancel} />
        <div className="max-h-[90dvh] overflow-y-auto rounded-2xl p-5 flex flex-col gap-4">
          <div className="pr-9">
            <h2 className={`text-base font-semibold ${strong}`}>{backup ? 'Import from OnSong' : 'Import OnSong set'}</h2>
            <p className={`text-xs break-words ${muted}`}>{fileName} · {n(library.songs.size, 'song')}{backup ? `, ${n(library.sets.length, 'set')}` : ''}</p>
          </div>

          {backup && (
            <div className="flex flex-col gap-2">
              {library.sets.length > 0 && <>
                <p className={`text-sm ${muted}`}>Tick the sets to bring in. Their songs come with them.</p>
                <div className="flex items-center gap-2">
                  <label className={`flex-1 min-w-0 flex items-center gap-2 rounded-full border px-3 h-9 ${dark ? 'bg-gray-800 border-gray-700' : 'bg-white border-gray-300'}`}>
                    <Search size={15} className={`shrink-0 ${muted}`} />
                    <input value={find} onChange={e => setFind(e.target.value)} placeholder="Find a set" aria-label="Find a set" className={`flex-1 min-w-0 bg-transparent text-sm outline-none ${strong}`} />
                  </label>
                  <button onClick={toggleShown} disabled={!shown.length} className={`h-9 px-3 text-sm font-medium rounded-full disabled:opacity-40 ${dark ? 'text-indigo-400 hover:bg-gray-800' : 'text-indigo-600 hover:bg-gray-100'}`}>{allShown ? 'Untick all' : 'Tick all'}</button>
                </div>
                <div className={`h-56 max-h-[35dvh] shrink-0 overflow-y-auto rounded-xl border ${dark ? 'border-gray-700' : 'border-gray-200'}`}>
                  {shown.map(s => (
                    <label key={s.id} className={`flex items-center gap-3 px-3 py-2 border-b last:border-b-0 ${dark ? 'border-gray-800 hover:bg-gray-800' : 'border-gray-100 hover:bg-gray-50'}`}>
                      <input type="checkbox" checked={ticked.has(s.id)} onChange={() => toggle(s.id)} className={tick} />
                      <span className="flex-1 min-w-0">
                        <span className={`block text-sm truncate ${strong}`}>{s.name}</span>
                        <span className={`block text-xs ${muted}`}>
                          {[n(s.items.length, 'song'), s.made?.toLocaleDateString(undefined, { month: 'short', year: 'numeric' }), have(s) && 'you have a set with this name'].filter(Boolean).join(' · ')}
                        </span>
                      </span>
                    </label>
                  ))}
                  {!shown.length && <p className={`p-4 text-sm text-center ${muted}`}>No set has that name.</p>}
                </div>
              </>}
              <label className={row}>
                <input type="checkbox" checked={everything} onChange={e => setEverything(e.target.checked)} className={tick} />
                Bring in every song, in a set or not
              </label>
            </div>
          )}

          <div className="flex flex-col gap-2">
            <BookChoice dark={dark} records={records} value={book} onChange={setBook} into label="Put them in" />
            <p className={`text-xs ${muted}`}>{book.on ? 'They stay out of My songs until you put one in a set of your own, ink it, or add it to My songs.' : 'They go straight into My songs.'}</p>
          </div>

          <div className="flex flex-col gap-2">
            <label className={row}>
              <input type="checkbox" checked={reuse} onChange={e => setReuse(e.target.checked)} className={tick} />
              Use the songs I already have
            </label>
            <p className={`text-xs ${muted}`}>{reuse ? 'A song with the same title in your library is used in the set, and no second copy is made.' : 'Every song comes in as a new one, beside any you have with the same title.'}</p>
          </div>

          {clash > 0 && (
            <fieldset className="flex flex-col gap-2">
              <legend className={`text-sm mb-1 ${strong}`}>{clash === 1 ? 'You already have a set with that name.' : `You already have sets with ${clash} of these names.`}</legend>
              {[[false, 'Keep both'], [true, clash === 1 ? 'Replace mine' : 'Replace mine with these']].map(([v, words]) => (
                <label key={words} className={row}><input type="radio" name="onsong-clash" checked={replace === v} onChange={() => setReplace(v)} className={tick} />{words}</label>
              ))}
            </fieldset>
          )}

          <button disabled={!count || (book.on && !into)} onClick={() => onImport({ sets: chosen, everything, reuse, replace, book: into })}
            className="w-full min-h-11 px-4 text-sm font-medium bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 text-white rounded-full transition-colors">
            {!count ? 'Import' : backup && chosen.length ? `Import ${n(chosen.length, 'set')}, ${n(count, 'song')}` : `Import ${n(count, 'song')}`}
          </button>
        </div>
      </div>
    </div>
  );
}
