import { useEffect } from 'react';
import { ChevronRight, GraduationCap, PlayCircle, SquarePlus } from 'lucide-react';
import { GETTING_STARTED_VIDEO, INSTALL_VIDEO, VIDEOS } from '../utils/videoLink.js';
import { CloseCircle } from './CornerClose.jsx';
import { usePrefs } from '../context/PrefsContext.jsx';
import { dismissOnOutside } from '../utils/overlayDismiss.js';

const minutes = (url) => VIDEOS.find(v => v.url === url)?.minutes;

// Running as an app (Home Screen, Dock, installed), not in a browser tab.
const installed = () => window.navigator.standalone === true
  || !!window.matchMedia?.('(display-mode: standalone)').matches;

// What a newcomer sees the first time the Library opens: one lesson to start
// with, and the way to the rest. It replaced a seven-step tour of the screen,
// whose tips fell out of date where nobody who already had Cue would see them.
//
// Tapping a lesson opens YouTube and leaves this up, for the next one; `onSeen`
// keeps it from coming back on the next visit, `onClose` also puts it away.
export default function WelcomeDialog({ onSeen, onClose, onAllLessons }) {
  const { theme } = usePrefs();
  const dark = theme === 'dark';

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const row = `w-full flex items-center gap-3 px-3 py-3 rounded-xl text-left select-none transition-colors ${dark ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`;
  const icon = `shrink-0 ${dark ? 'text-indigo-400' : 'text-indigo-600'}`;
  const name = `block text-sm font-medium ${dark ? 'text-gray-100' : 'text-gray-900'}`;
  const about = `block text-xs ${dark ? 'text-gray-400' : 'text-gray-500'}`;
  const faint = dark ? 'text-gray-500' : 'text-gray-400';

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(onClose)}>
      <div role="dialog" aria-label="Welcome to Cue" onClick={e => e.stopPropagation()}
        className={`w-96 max-w-[92vw] max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-2xl shadow-2xl flex flex-col ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className={`flex items-center justify-between px-6 pt-5 pb-4 border-b ${dark ? 'border-gray-800' : 'border-gray-100'}`}>
          <div>
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Welcome to Cue</h2>
            <p className={`mt-0.5 text-xs ${faint}`}>Your songs, chords and sets, ready to play</p>
          </div>
          <CloseCircle dark={dark} onClick={onClose} className="-mt-3 -mb-1 -mr-4" />
        </div>

        <div className="px-6 pt-5 pb-2 flex flex-col gap-3">
          <p className={`text-sm ${dark ? 'text-gray-300' : 'text-gray-600'}`}>New here? A short video shows you around, from your first song to playing on stage.</p>
          <a href={GETTING_STARTED_VIDEO} target="_blank" rel="noopener noreferrer" onClick={onSeen}
            className="h-11 flex items-center justify-center gap-2 text-sm font-medium rounded-full bg-indigo-600 hover:bg-indigo-500 text-white transition-colors">
            <PlayCircle size={18} aria-hidden="true" /> Start here: Getting Started ({minutes(GETTING_STARTED_VIDEO)} min)
          </a>
        </div>

        <div className="px-3 pb-2 flex flex-col">
          {!installed() && (
            <a href={INSTALL_VIDEO} target="_blank" rel="noopener noreferrer" onClick={onSeen} className={row}>
              <SquarePlus size={24} className={icon} aria-hidden="true" />
              <span className="flex-1 min-w-0">
                <span className={name}>Make Cue an App</span>
                <span className={about}>Best done before you add songs. On an iPhone or iPad, the app keeps its own library.</span>
              </span>
              <span className={`shrink-0 text-xs tabular-nums ${faint}`}>{minutes(INSTALL_VIDEO)} min</span>
            </a>
          )}
          <button type="button" onClick={onAllLessons} className={row}>
            <GraduationCap size={24} className={icon} aria-hidden="true" />
            <span className="flex-1 min-w-0">
              <span className={name}>Cue University</span>
              <span className={about}>All {VIDEOS.length} lessons, to watch when you need them</span>
            </span>
            <ChevronRight size={18} className={`shrink-0 ${faint}`} aria-hidden="true" />
          </button>
        </div>

        {/* The cap isn't in the header on the narrowest phones. */}
        <p className={`px-6 py-3 text-xs border-t max-[359px]:hidden ${dark ? 'border-gray-800' : 'border-gray-100'} ${about}`}>
          Come back any time: tap the graduation cap at the top of Cue.
        </p>
      </div>
    </div>
  );
}
