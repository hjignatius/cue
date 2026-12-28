import { useEffect, useRef } from 'react';
import { driveState, setDrive, signedIn, driveAvailable, goToGoogle, googleReachable, dropPaused, noteLoad, DRIVE_KEY } from '../lib/drive.js';
import { sync, unsaved, newerInDrive, libraryHeld, freeOrRestart, lookOver, setDriveHost, setStatus } from '../lib/driveSync.js';
import { lastWriteAt, letGo } from '../utils/storage.js';
import { flushAllAnnotationQueues } from '../utils/annotations.js';
import { onChordLibraryChange } from '../utils/chordStorage.js';

// WHEN Cue looks at Google Drive (driveSync.js is what it does there): as Cue
// opens or comes back to the front, and a little after you change something.
// Never while presenting.

const AFTER_CHANGE_MS = 15000;
// Going to Google reloads Cue, which takes a moment: not after a mere glance at
// another app.
const AWAY_MS = 2 * 60000;
const RETRY_MS = 120000;   // so a refusal can't send the page round in circles
// With something to save and the permission run out, once you've left Cue alone
// this long. The set, search and scroll you were at come back with it.
const IDLE_MS = 60000;
const AGAIN_MS = 20000;
// While the Library is open, how often to ask if another device has saved; and,
// with the permission run out, how long untouched before renewing it to ask.
const ASK_EVERY_MS = 30000;
const QUIET_MS = 5 * 60000;
const PAUSED_MS = 3000;    // no tick for this long in the background: Cue was paused
const TOUCHED_MS = 3000, RESTART_MS = 10 * 60000, RESTARTS = 3;
const IMPORT_MS = 10000;   // songs written this lately: an import may be going

// The library is let go first (storage.js, letGo), ink still on its way included.
async function leave(quiet) {
  await Promise.race([flushAllAnnotationQueues(), new Promise(done => setTimeout(done, 2000))]);
  await letGo();
  goToGoogle({ quiet });
}

let lastTouch = 0;
if (typeof window !== 'undefined') {
  for (const type of ['pointerdown', 'keydown']) window.addEventListener(type, () => { lastTouch = Date.now(); }, { capture: true, passive: true });
}

// A window, a field being typed in, or a video playing: not the moment.
const nothingOpen = () => !document.querySelector('.fixed.inset-0, [role="dialog"], iframe[src*="youtube"]')
  && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName || '')
  && !document.activeElement?.isContentEditable;
// Songs or sets ticked: a reload would untick them.
const nothingTicked = () => !document.querySelector('input[type="checkbox"][aria-label^="Select "]:checked');

// Goes to Google and straight back, if this is a moment for it.
async function reconnect(okNow) {
  // Only from the front page: a link you followed keeps its address.
  const canGo = () => okNow() && !libraryHeld() && Date.now() - lastWriteAt() > IMPORT_MS && !signedIn() && !driveState().needTap && Date.now() - (driveState().tried || 0) >= RETRY_MS
    && nothingOpen() && document.visibilityState === 'visible' && location.pathname === '/' && !location.search && !location.hash;
  const since = Date.now();
  if (!canGo() || !(await googleReachable())) return;
  // You had started on something while it was finding out: leave you to it.
  if (lastTouch >= since || !canGo()) return;
  await leave(true);
}

// Every fresh start lately, and those Cue made by itself. Both are forgotten once
// a load gets through (driveSync.js, through), so one bad spell doesn't use up
// the next one's.
const lately = (which = 'restarts') => (driveState()[which] || []).filter(t => Date.now() - t < RESTART_MS);

/** Start Cue again to free the library: to Google and straight back. Safari can
 *  take Cue for a page that is asleep and let it at nothing, and it keeps
 *  thinking so through any number of reloads, until Cue comes back from another
 *  site and is given a fresh start (WebKit bug 324058). A plain reload came
 *  first until that was seen to be the wrong way round on an iPhone, an iPad and
 *  a Mac (2026-12-28). It is what's left without Google, and every other time. */
// One at a time: leaving takes a moment, and what is stuck asks again meanwhile.
let starting = 0;
const underWay = () => Date.now() - starting < 15000;
export async function startAgain({ itself = false } = {}) {
  if (underWay()) return;
  starting = Date.now();
  const away = lately().length % 2 === 0 && !driveState().needTap;
  setDrive({ restarted: Date.now(), restarts: [...lately(), Date.now()], ...(itself ? { itself: [...lately('itself'), Date.now()] } : {}), waitingFor: null });
  const google = away && location.pathname === '/' && !location.search && await googleReachable();
  noteLoad(`Restarting ${google ? 'by way of Google' : 'with a reload'}${itself ? '' : ' (you tapped)'}`);
  if (google) await leave(true);
  else location.reload();
}

export function useDriveBackup({ ready, inLibrary, presenting, changed, onLoaded }) {
  const now = useRef({});
  now.current = { ready, inLibrary, presenting, onLoaded };

  useEffect(() => {
    if (!driveAvailable()) return;
    setDriveHost({
      mayLoad: (asked) => now.current.ready && now.current.inLibrary && (asked || nothingOpen()),
      presenting: () => now.current.presenting,
      loaded: () => now.current.onLoaded(),
      // What you had on screen comes back with it. A few times at most: a big
      // library can stick again as the rest of it goes in, and starting again is
      // what clears it (2026-12-28), but it mustn't go round for ever.
      reload: () => {
        if (underWay()) return true;
        // What it is waiting for goes in Settings.
        const not = !now.current.inLibrary || now.current.presenting ? 'you weren’t in the Library'
          : libraryHeld() || Date.now() - lastWriteAt() < IMPORT_MS ? 'songs were being saved'
            : !nothingOpen() ? 'a window or a box was open'
              : !nothingTicked() ? 'songs or sets were ticked'
                : document.visibilityState !== 'visible' ? 'Cue wasn’t on screen'
                  : Date.now() - lastTouch < TOUCHED_MS ? 'you were using it'
                    : lately('itself').length >= RESTARTS ? `it had already done so ${RESTARTS} times` : null;
        if (not) { if (driveState().waitingFor !== not) setDrive({ waitingFor: not }); return false; }
        startAgain({ itself: true });
        return true;
      },
    });
  }, []);

  // As it opens, and each time it comes back.
  useEffect(() => {
    if (!ready || !driveAvailable()) return;
    let hiddenAt = 0;
    // Opened or reloaded in the background: coming to it is when it opens.
    let unseen = document.visibilityState !== 'visible';
    let tick = Date.now(), paused = false;
    const beat = () => { if (hiddenAt && Date.now() - tick > PAUSED_MS) paused = true; tick = Date.now(); };
    const beating = setInterval(beat, 1000);
    async function look(mayLeave) {
      const s = driveState();
      if (!s.on || now.current.presenting) return;
      if (signedIn()) { sync(); return; }
      if (mayLeave) await reconnect(() => now.current.inLibrary && !now.current.presenting);
    }
    const onShow = () => {
      if (document.visibilityState !== 'visible') {
        hiddenAt = tick = Date.now();
        paused = false;
        // On the way out, anything not yet saved. The device may stop it part
        // way; then it goes the next time Cue opens.
        if (!now.current.presenting) sync({ look: false });
        return;
      }
      beat();
      if (hiddenAt) noteLoad(`Cue was off screen for ${Math.round((Date.now() - hiddenAt) / 1000)} s`);
      const mayLeave = unseen || (hiddenAt && Date.now() - hiddenAt > AWAY_MS);
      // A pause is what seems to leave a read unfinished: see to it now, before
      // a song you save has to wait behind it.
      if (paused) { dropPaused(); if (driveState().on) freeOrRestart().catch(() => true).then((on) => { if (on) look(mayLeave); }); }
      else look(mayLeave);
      paused = false;
      unseen = false;
    };
    lookOver().catch(() => {}).then((on) => { if (on !== false) look(true); });
    const ask = setInterval(async () => {
      const s = driveState(), calm = () => now.current.inLibrary && !now.current.presenting && document.visibilityState === 'visible';
      if (!s.on || s.needTap || !calm()) return;
      if (signedIn()) { if (await newerInDrive() && calm()) sync(); }
      else await reconnect(() => calm() && Date.now() - lastTouch >= QUIET_MS && nothingTicked());
    }, ASK_EVERY_MS);
    document.addEventListener('visibilitychange', onShow);
    // Another tab loaded or saved: this one's list may be out of date.
    let base = driveState().base?.id;
    const onOther = (e) => {
      if (e.key !== DRIVE_KEY) return;
      const id = JSON.parse(e.newValue || '{}').base?.id;
      if (id !== base) { base = id; now.current.onLoaded(); }
    };
    window.addEventListener('storage', onOther);
    return () => { clearInterval(ask); clearInterval(beating); document.removeEventListener('visibilitychange', onShow); window.removeEventListener('storage', onOther); };
  }, [ready]);

  // A little after the last change. Leaving the editor or Present counts, for ink.
  useEffect(() => {
    if (!ready || presenting || !driveAvailable()) return;
    let timer = null, turn = 0;
    async function save(mine, waiting = false) {
      if (!driveState().on) return;
      if (signedIn()) { sync({ look: false }); return; }
      const idle = () => Date.now() - lastTouch >= IDLE_MS && nothingTicked();
      if (!waiting && idle()) waiting = await unsaved().catch(() => true);
      else if (!waiting) { if (mine === turn) timer = setTimeout(() => save(mine), AGAIN_MS); return; }
      if (!waiting || mine !== turn) return;
      await reconnect(() => mine === turn && now.current.inLibrary && idle());
      if (mine === turn) timer = setTimeout(() => save(mine, true), AGAIN_MS);
    }
    const soon = () => { clearTimeout(timer); const mine = ++turn; timer = setTimeout(() => save(mine), AFTER_CHANGE_MS); };
    soon();
    const off = onChordLibraryChange(soon);
    return () => { turn++; clearTimeout(timer); off(); };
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
  await leave(false);
}
