import './lib/driveReply.js';   // first: reads the address before Supabase does
import { renewFirst } from './lib/drive.js';
import { StrictMode, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { PrefsProvider } from './context/PrefsContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { YouTubeProvider } from './context/YouTubeContext.jsx';
import YouTubePlayer from './components/YouTubePlayer.jsx';
import DbNotice from './components/DbNotice.jsx';
import App from './App.jsx';
import SharedSetView from './views/SharedSetView.jsx';
import { registerSw } from './swUpdate.js';
import { migrateChordLibraries } from './utils/chordStorage.js';
import { askToKeepData } from './utils/keepData.js';

// One-time, localStorage-only migration to per-instrument chord keys. Runs before
// React mounts (and thus before any chord read); non-destructive and idempotent.
migrateChordLibraries();

// Ask the browser not to clear the library (keepData.js). Settings says so
// under Data & Account if it won't.
askToKeepData();

// Offline launch + user-controlled updates. Registers public/sw.js on window
// load; never reloads without a user tap (see swUpdate.js).
registerSw();

// iOS/iPadOS only paints :active (and Tailwind's active:/group-active:) styles
// during a tap when the document carries a touch listener. Without this, press
// feedback — the round buttons' scale, the menu highlights — silently never
// shows on iPad. One empty passive listener is enough to enable it globally.
document.addEventListener('touchstart', () => {}, { passive: true });

// Tells the startup check (public/boot-check.js) that Cue is on screen, so it
// doesn't say Cue failed to start. An effect, so it runs only once the first
// render has committed: an error in that render leaves the check to speak.
function Started() {
  useEffect(() => { window.__cueStarted?.(); }, []);
  return null;
}

const start = () => createRoot(document.getElementById('root')).render(
  <StrictMode>
    <Started />
    <BrowserRouter>
      <PrefsProvider>
        <AuthProvider>
          <YouTubeProvider>
            <Routes>
              <Route path="/shared/:token" element={<SharedSetView />} />
              <Route path="/*" element={<App />} />
            </Routes>
            <YouTubePlayer />
            <DbNotice />
          </YouTubeProvider>
        </AuthProvider>
      </PrefsProvider>
    </BrowserRouter>
  </StrictMode>,
);

// With Google Drive Sync on and its permission run out, to Google and back first
// (drive.js). Otherwise, or if that comes to nothing, Cue starts right here.
const trip = renewFirst();
if (trip) trip.catch(() => {}).then(start); else start();
