import { useEffect, useRef } from 'react';
import { driveState, setDrive, signedIn, driveAvailable, goToGoogle, googleReachable, DRIVE_KEY } from '../lib/drive.js';
import { sync, setDriveHost, setStatus } from '../lib/driveSync.js';
import { onChordLibraryChange } from '../utils/chordStorage.js';

// WHEN Cue looks at Google Drive (driveSync.js is what it does there): as Cue
// opens or comes back to the front, and a little after you change something.
// Never while presenting.

const AFTER_CHANGE_MS = 15000;
// Going to Google reloads Cue. As it opens, or back after a good while, nothing
// is lost by that; after a glance at another app, your place in the Library is.
const AWAY_MS = 30 * 60000;
const RETRY_MS = 120000;   // so a refusal can't send the page round in circles

let lastTouch = 0;
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
}

// A window, a field being typed in, or a video playing: not the moment.
const nothingOpen = () => !document.querySelector('.fixed.inset-0, [role="dialog"], iframe[src*="youtube"]')
  && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')
  && !document.activeElement?.isContentEditable;

export function useDriveBackup({ ready, inLibrary, presenting, changed, onLoaded }) {
  const now = useRef({});
  now.current = { ready, inLibrary, presenting, onLoaded };

  useEffect(() => {
    if (!driveAvailable()) return;
    setDriveHost({
      mayLoad: (asked) => now.current.ready && now.current.inLibrary && (asked || nothingOpen()),
      presenting: () => now.current.presenting,
      loaded: () => now.current.onLoaded(),
    });
  }, []);

  // As it opens, and each time it comes back.
  useEffect(() => {
    if (!ready || !driveAvailable()) return;
    let hiddenAt = 0;
    async function look(mayLeave) {
      const s = driveState();
      if (!s.on || now.current.presenting) return;
      if (signedIn()) { sync(); return; }
      if (!mayLeave || s.needTap || Date.now() - (s.tried || 0) < RETRY_MS) return;
      // Only from the front page: a link you followed keeps its address.
      const canGo = () => now.current.inLibrary && !now.current.presenting && nothingOpen()
        && document.visibilityState === 'visible' && location.pathname === '/' && !location.search && !location.hash;
      const since = Date.now();
      if (!canGo() || !(await googleReachable())) return;
      // You had started on something while it was finding out: leave you to it.
      if (lastTouch >= since || !canGo() || Date.now() - (driveState().tried || 0) < RETRY_MS) return;
      goToGoogle({ quiet: true });
    }
    const onShow = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = Date.now();
        // On the way out, anything not yet saved. The device may stop it part
        // way; then it goes the next time Cue opens.
        if (!now.current.presenting) sync({ look: false });
        return;
      }
      look(hiddenAt && Date.now() - hiddenAt > AWAY_MS);
    };
    look(true);
    document.addEventListener('visibilitychange', onShow);
    // Another tab loaded or saved: this one's list may be out of date.
    let base = driveState().base?.id;
    const onOther = (e) => {
      if (e.key !== DRIVE_KEY) return;
      const id = JSON.parse(e.newValue || '{}').base?.id;
      if (id !== base) { base = id; now.current.onLoaded(); }
    };
    window.addEventListener('storage', onOther);
    return () => { document.removeEventListener('visibilitychange', onShow); window.removeEventListener('storage', onOther); };
  }, [ready]);

  // A little after the last change. Leaving the editor or Present counts, for ink.
  useEffect(() => {
    if (!ready || presenting || !driveAvailable()) return;
    let timer = null;
    const soon = () => { clearTimeout(timer); timer = setTimeout(() => sync({ look: false }), AFTER_CHANGE_MS); };
    soon();
    const off = onChordLibraryChange(soon);
    return () => { clearTimeout(timer); off(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, presenting, ...changed]);
}

/** The Connect and Reconnect buttons. */
export async function connectDrive() {
  if (!(await googleReachable(5000))) {
    setStatus({ error: Object.assign(new Error('Google couldn’t be reached. Check the internet connection and try again.'), { code: 'offline' }) });
    return;
  }
  setDrive({ needTap: null });
  goToGoogle();
}
