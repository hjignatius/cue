import { useEffect } from 'react';
import { PlayCircle } from 'lucide-react';
import { VIDEOS } from '../utils/videoLink.js';
import { CloseCircle } from './CornerClose.jsx';
import { usePrefs } from '../context/PrefsContext.jsx';
import { dismissOnOutside } from '../utils/overlayDismiss.js';

// Cue University: every Cue video in one list, from the graduation cap beside the ? in the
// Library header. Each opens on YouTube, in its own tab.
export default function VideosDialog({ onClose }) {
  const { theme } = usePrefs();
  const dark = theme === 'dark';

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-6" {...dismissOnOutside(onClose)}>
      <div role="dialog" aria-label="Cue University" onClick={e => e.stopPropagation()}
        className={`w-[26rem] max-w-[92vw] max-h-[calc(100dvh-3rem)] overflow-y-auto rounded-2xl shadow-2xl flex flex-col ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <div className={`flex items-center justify-between px-6 pt-5 pb-4 border-b ${dark ? 'border-gray-800' : 'border-gray-100'}`}>
          <div>
            <h2 className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Cue University</h2>
            <p className={`mt-0.5 text-xs ${dark ? 'text-gray-500' : 'text-gray-400'}`}>Short lessons, on YouTube</p>
          </div>
          <CloseCircle dark={dark} onClick={onClose} className="-mt-3 -mb-1 -mr-4" />
        </div>
        <ul className="p-3 flex flex-col gap-1">
          {VIDEOS.map(v => (
            <li key={v.url}>
              <a href={v.url} target="_blank" rel="noopener noreferrer"
                className={`flex items-center gap-3 px-3 py-3 rounded-xl select-none transition-colors ${dark ? 'hover:bg-gray-800' : 'hover:bg-gray-100'}`}>
                <PlayCircle size={26} className={`shrink-0 ${dark ? 'text-indigo-400' : 'text-indigo-600'}`} />
                <span className="flex-1 min-w-0">
                  <span className={`block text-sm font-medium ${dark ? 'text-gray-100' : 'text-gray-900'}`}>{v.title}</span>
                  <span className={`block text-xs ${dark ? 'text-gray-400' : 'text-gray-500'}`}>{v.about}</span>
                </span>
                <span className={`shrink-0 text-xs tabular-nums ${dark ? 'text-gray-500' : 'text-gray-400'}`}>{v.minutes} min</span>
              </a>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
