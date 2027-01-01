import { useEffect, useState, useSyncExternalStore } from 'react';
import { CloudUpload } from 'lucide-react';
import CornerClose from './CornerClose.jsx';
import GetSongsBack from './GetSongsBack.jsx';
import { driveAvailable, driveState, onDriveState, setDrive, signedIn, disconnect, listBackups } from '../lib/drive.js';
import { driveStatus, onDriveStatus, setStatus, sync, choose, combineBoth, bringBack, deviceName } from '../lib/driveSync.js';
import { dropHeldPdfs } from '../utils/storage.js';
import { connectDrive, startAgain } from '../hooks/useDriveBackup.js';
import { whenWords, longWords, notesWorthShowing } from '../utils/drivePlan.js';
import { FIRST_SONGS } from '../utils/backupReminder.js';

const STUCK_MS = 60000;
// "Sync" for Google Drive and "backup" for the file you save yourself, so that
// each word means one thing (Howard, 2026-12-28). The files in Drive are still
// named "Cue backup", and the code still calls them backups.
const NAME = 'Google Drive Sync';

export const useDrive = () => useSyncExternalStore(onDriveState, driveState);
export const useDriveStatus = () => useSyncExternalStore(onDriveStatus, driveStatus);
const count = (n, word) => `${n.toLocaleString()} ${word}${n === 1 ? '' : 's'}`;
const holds = (b) => `${count(b.songs, 'song')}, ${count(b.sets, 'set')}`;
const pill = 'min-h-11 pointer-fine:min-h-9 px-4 rounded-full text-sm font-medium transition-colors disabled:opacity-50';

function working(status) {
  const n = status.progress ? ` ${status.progress.done.toLocaleString()} of ${count(status.progress.total, 'PDF')}` : '';
  if (status.doing === 'saving') return `Saving to Google Drive…${n}`;
  if (status.placing && status.doing === 'loading') return 'Putting your library in place…';
  if (status.doing === 'loading') return `Loading from Google Drive…${n}`;
  return status.doing ? 'Checking Google Drive…' : null;
}

const lastSynced = (drive) => {
  const at = Math.max(drive.savedAt || 0, drive.syncedAt || 0);
  if (!at) return 'Nothing synced from here yet.';
  return Date.now() - at < 60000 ? 'Synced just now.' : `Last synced ${whenWords(at)}.`;
};

const STUCK = 'Cue can’t save to the library on this device just now, and keeps trying. Don’t change anything until this message goes; your songs are safe. If it stays, close Cue fully and open it again.';

const FREEING = 'Cue is getting back into the library on this device. There’s nothing to do: it carries on by itself. Your songs are safe.';

/** The Backup menu's Google Drive line: what a tap does now, and how it stands. */
export function driveLine(drive, status) {
  const now = 'Sync with Google Drive now';
  if (status.doing) return { action: now, note: working(status), busy: true };
  if (status.freeing) return { action: now, note: FREEING, busy: true };
  if (status.stuck) return { action: 'Reload Cue', note: STUCK, warn: true, run: () => startAgain() };
  if (drive.needTap) return { action: 'Sign in to Google', note: 'Google Drive Sync has stopped until you sign in again.', warn: true, run: connectDrive };
  if (status.ask) return { action: 'Choose a library…', note: status.chosen && status.error ? `That didn’t finish: ${status.error.message}` : 'Google Drive Sync is waiting for you to choose which library to keep.', warn: true, run: () => setStatus({ askLater: false }) };
  if (!signedIn()) return { action: 'Reconnect to Google Drive', note: status.error?.message || lastSynced(drive), warn: !!status.error, run: connectDrive, stays: true };
  return { action: now, note: status.error?.message || lastSynced(drive), warn: !!status.error, run: () => sync({ asked: true }), stays: true };
}

// How far along: by PDFs when there are some to send or fetch. The library itself
// is one file, with no telling how much has gone, so then the bar just moves.
function Bar({ progress, dark }) {
  const part = progress ? progress.done / progress.total : null;
  return (
    <div role="progressbar" aria-label="Google Drive" aria-valuemin={0} aria-valuemax={100} aria-valuenow={part === null ? undefined : Math.round(part * 100)}
      className={`w-full h-1.5 rounded-full overflow-hidden ${dark ? 'bg-gray-700' : 'bg-indigo-100'}`}>
      <div className={`h-full rounded-full bg-indigo-600 ${part === null ? 'ai-sweep' : 'transition-[width] duration-300'}`}
        style={part === null ? undefined : { width: `${part * 100}%` }} />
    </div>
  );
}

// ---- Settings → Data & Account -------------------------------------------------

export default function DriveSettings({ dark, label, muted, btnBorder }) {
  const drive = useDrive();
  const status = useDriveStatus();
  const [earlier, setEarlier] = useState(null);      // null | 'reading' | backups
  const [sure, setSure] = useState(null);            // the one about to be brought back
  const [steps, setSteps] = useState(false);         // the last load, step by step
  const [from, setFrom] = useState(null);            // the one songs are being got back from
  const small = `text-[0.6875rem] ${muted}`;
  const plain = `${pill} border ${btnBorder}`;

  if (!drive.on) {
    return (
      <div className="flex flex-col gap-2">
        <span className={`text-sm ${label}`}>{NAME}</span>
        <p className={small}>
          Keeps your library the same on every device where you turn this on with the same Google account, and saves a
          copy in your own Google Drive, with earlier versions you can go back to. Cue can see only the files it puts there.
        </p>
        {drive.needTap && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            {drive.needTap === 'unticked'
              ? 'Not connected: the box that lets Cue use Google Drive wasn’t ticked. Try again and tick it.'
              : 'Not connected: Google didn’t give permission.'}
          </p>
        )}
        {status.error && <p className="text-xs text-red-600 dark:text-red-400">{status.error.message}</p>}
        <button type="button" onClick={connectDrive} className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white flex items-center justify-center gap-2`}>
          <CloudUpload size={16} /> Connect Google Drive
        </button>
      </div>
    );
  }

  const ready = signedIn();
  // Says whether the cure for a stuck library (storage.js, canWrite) is being needed.
  const reloaded = drive.restarted >= drive.stuckAt;
  const stuckEnd = drive.stuckFreed ? ', and Cue freed it.'
    : drive.stuckFor ? `, and was free again ${longWords(drive.stuckFor)} later${drive.stuckEnd === 'waited' ? ', without a reload' : drive.stuckEnd ? ', once Cue was reloaded' : ''}.`
      : drive.stuckOpen ? `, and Cue is still trying.${drive.waitingFor ? ` It didn’t restart itself because ${drive.waitingFor}.` : ''}` : reloaded ? ', and Cue reloaded to clear it.' : ', and Cue couldn’t free it.';
  const notes = notesWorthShowing(drive);
  const stuckOn = notes.stuck ? ` The library on this device got stuck ${whenWords(drive.stuckAt)}${drive.stuckWhy ? ` (${drive.stuckWhy})` : ''}${stuckEnd}` : '';
  return (
    <div className="flex flex-col gap-2">
      <span className={`text-sm ${label}`}>{NAME}</span>
      <p role="status" className={small}>
        {working(status) || (status.ask ? 'Waiting for you to choose which library to keep.' : lastSynced(drive))}
        {!status.doing && !ready && !drive.needTap && ' Cue reconnects by itself while you’re in the Library.'}
        {stuckOn}
      </p>
      {!status.doing && status.error && <p className="text-xs text-red-600 dark:text-red-400">{status.error.message}</p>}
      {drive.needTap && <p className="text-xs text-amber-700 dark:text-amber-300">Google needs you to sign in again.</p>}
      <label className={`flex items-center gap-3 text-sm ${label}`}>
        <span className="shrink-0">This device</span>
        <input type="text" defaultValue={deviceName()} maxLength={40} onBlur={(e) => setDrive({ device: e.target.value.trim() || null })}
          className={`flex-1 min-w-0 min-h-11 pointer-fine:min-h-9 px-3 rounded-lg border bg-transparent text-base pointer-fine:text-sm ${btnBorder}`} />
      </label>
      <div className="flex flex-wrap gap-2">
        {status.ask
          ? <button type="button" onClick={() => setStatus({ askLater: false })} className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white`}>Choose…</button>
          : ready
            ? <button type="button" disabled={!!status.doing} onClick={() => sync({ asked: true })} className={plain}>Sync now</button>
            : <button type="button" onClick={connectDrive} className={plain}>Reconnect</button>}
        {ready && !status.ask && (
          <button type="button" disabled={!!status.doing || earlier === 'reading'} className={plain}
            onClick={async () => {
              if (earlier) { setEarlier(null); setSure(null); return; }
              setEarlier('reading');
              try { setEarlier(await listBackups()); } catch (error) { setEarlier(null); setStatus({ error }); }
            }}>
            {earlier === 'reading' ? 'Looking…' : earlier ? 'Hide versions' : 'Earlier versions'}
          </button>
        )}
        <button type="button" disabled={!!status.doing} onClick={() => { disconnect(); dropHeldPdfs().catch(() => {}); setStatus({ ask: null, error: null, loaded: null }); setEarlier(null); }} className={plain}>Disconnect</button>
        {notes.log && <button type="button" aria-expanded={steps} onClick={() => setSteps(!steps)} className={plain}>{steps ? 'Hide last load' : 'Last load'}</button>}
      </div>
      {steps && notes.log && (
        <ol aria-label="Last load" className={`flex flex-col gap-1 rounded-xl border px-3 py-2 text-xs ${label} ${btnBorder}`}>
          {drive.log.lines.map(({ at, what }, i) => <li key={i} className="break-words"><span className="tabular-nums">{new Date(at).toLocaleTimeString()}</span> {what}</li>)}
          <li className={muted}>{/Version\/[\d.]+/.exec(navigator.userAgent)?.[0].replace('Version/', 'Safari ') || 'Not Safari'}{drive.log.open ? ' · not finished' : ''}</li>
        </ol>
      )}
      {Array.isArray(earlier) && (
        <ul className="flex flex-col gap-2">
          {earlier.map(b => (
            <li key={b.id} className={`flex flex-col gap-2 rounded-xl border px-3 py-2 ${btnBorder}`}>
              <div className="flex items-center gap-2">
                <div className="flex-1 min-w-0">
                  <p className={`text-sm break-words ${label}`}>{b.device}, {whenWords(b.at)}</p>
                  <p className={small}>{holds(b)}{b.aside ? ' · set aside' : ''}{b.id === drive.base?.id ? ' · in use here' : ''}</p>
                </div>
              </div>
              {sure !== b.id && b.id !== drive.base?.id && (
                <div className="flex flex-wrap gap-2">
                  <button type="button" disabled={!!status.doing} onClick={() => setFrom(b)} className={plain}>Get songs back…</button>
                  <button type="button" disabled={!!status.doing} onClick={() => setSure(b.id)} className={plain}>Bring back all</button>
                </div>
              )}
              {sure === b.id && (<>
                <p className={`text-xs ${label}`}>
                  This replaces the library on this device, and on your others when they next open. The library here now is kept in Drive.
                </p>
                <div className="flex gap-2">
                  <button type="button" className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white`}
                    onClick={async () => { setSure(null); setEarlier(null); await bringBack(b); }}>Bring back all</button>
                  <button type="button" className={plain} onClick={() => setSure(null)}>Not now</button>
                </div>
              </>)}
            </li>
          ))}
          {!earlier.length && <li className={small}>No versions in Google Drive yet.</li>}
        </ul>
      )}
      <p className={small}>
        Cue saves shortly after you change something, and loads the newest when it opens. Never while you’re presenting.
        Earlier versions are in the Cue folder in your Drive: up to five days’ worth, the one from before each recent deletion, and one from each of the last six months.
      </p>
      {from && <GetSongsBack backup={from} dark={dark} onClose={() => { setFrom(null); setEarlier(null); }} />}
    </div>
  );
}

// ---- The line under the Library's header -----------------------------------------

export function DriveLine({ dark }) {
  const drive = useDrive();
  const status = useDriveStatus();
  // Said and gone: it isn't asking for anything. A combining stays until OK:
  // you asked for it, and are likely looking through the songs for the result.
  useEffect(() => {
    if (!status.loaded || status.loaded.combined) return;
    const t = setTimeout(() => setStatus({ loaded: null }), 12000);
    return () => clearTimeout(t);
  }, [status.loaded]);
  // Nothing has moved for a minute: say so, with the way out. Until the last
  // step nothing here has changed, and that step is all or nothing.
  const [stuck, setStuck] = useState(false);
  const waiting = status.doing === 'loading', sofar = status.progress?.done;
  useEffect(() => {
    if (!waiting) return;
    const t = setTimeout(() => setStuck(true), STUCK_MS);
    return () => { clearTimeout(t); setStuck(false); };
  }, [waiting, sofar, status.placing]);
  if (!drive.on) return null;

  let text = null, button = null, close = null, bar = false;
  const quietError = status.error && ['offline', 'signed-out'].includes(status.error.code);
  // Big enough to wait for, so worth showing.
  if (status.progress || status.doing === 'loading' || (status.doing && status.chosen)) {
    text = working(status); bar = true;
    if (stuck) { text += ' This is taking longer than it should. You can reload Cue to start again; your songs are safe.'; button = ['Reload', () => location.reload()]; }
  }
  else if (status.freeing) { text = FREEING; bar = true; }
  else if (status.stuck) { text = STUCK; button = ['Reload', () => startAgain()]; }
  else if (drive.needTap) { text = 'Google Drive Sync has stopped until you sign in to Google again.'; button = ['Sign in', connectDrive]; }
  else if (status.ask && status.askLater && status.chosen && status.error) { text = `That didn’t finish, and nothing here was changed. ${status.error.message}`; button = ['Choose…', () => setStatus({ askLater: false, error: null })]; }
  else if (status.ask && status.askLater) { text = 'Google Drive Sync is waiting for you to choose which library to keep.'; button = ['Choose…', () => setStatus({ askLater: false })]; }
  else if (status.error && !quietError) { text = status.error.message; button = ['Try again', () => sync({ asked: true })]; close = () => setStatus({ error: null }); }
  else if (drive.firstSaved != null) {
    text = `Your library is in your Google Drive: ${count(drive.firstSaved, 'song')}. To have it on another device too, connect Google Drive there with the same Google account.`;
    close = () => setDrive({ firstSaved: null });
  }
  else if (status.loaded?.combined) { text = `Combined this library with the one from ${status.loaded.device}. ${status.loaded.fromTheirs ? `${count(status.loaded.fromTheirs, 'song')} came from there.` : ''}`; close = () => setStatus({ loaded: null }); }
  else if (status.loaded) { text = `Loaded your library as ${status.loaded.device} saved it, ${whenWords(status.loaded.at)}.`; close = () => setStatus({ loaded: null }); }
  if (!text) return null;
  return (
    <div role="status" className={`shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-2 border-b ${dark ? 'border-gray-700 bg-indigo-950/40 text-gray-200' : 'border-gray-200 bg-indigo-50 text-gray-700'}`}>
      <p className="flex-1 min-w-[14rem] text-sm">{text}</p>
      <div className="flex items-center gap-2">
        {button && <button type="button" onClick={button[1]} className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white`}>{button[0]}</button>}
        {close && <button type="button" onClick={close} className={`${pill} border ${dark ? 'border-gray-600 hover:bg-gray-800' : 'border-gray-300 hover:bg-white'}`}>OK</button>}
      </div>
      {bar && <Bar progress={status.progress} dark={dark} />}
    </div>
  );
}

// One time, for a library worth keeping, until you say either way. Connecting
// answers it too, so disconnecting later doesn't bring it back.
export function DriveOffer({ dark, songs, onSetUp }) {
  const drive = useDrive();
  if (!driveAvailable() || drive.on || drive.offerDone || songs.length < FIRST_SONGS) return null;
  return (
    <div role="status" className={`shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-2 border-b ${dark ? 'border-gray-700 bg-indigo-950/40 text-gray-200' : 'border-gray-200 bg-indigo-50 text-gray-700'}`}>
      <p className="flex-1 min-w-[14rem] text-sm">New: Cue can keep your library the same on all your devices, with a copy in your own Google Drive.</p>
      <div className="flex items-center gap-2">
        <button type="button" onClick={onSetUp} className={`${pill} bg-indigo-600 hover:bg-indigo-500 text-white`}>Set up</button>
        <button type="button" onClick={() => setDrive({ offerDone: true })} className={`${pill} border ${dark ? 'border-gray-600 hover:bg-gray-800' : 'border-gray-300 hover:bg-white'}`}>No thanks</button>
      </div>
    </div>
  );
}

// ---- Both changed: which one? ------------------------------------------------------

export function DriveChoice({ dark }) {
  const status = useDriveStatus();
  const [picking, setPicking] = useState(false);
  const [picks, setPicks] = useState({});
  const { ask, clashes } = status;
  if (!ask || status.askLater) return null;
  // The later change, until you say otherwise.
  const pickOf = (c) => picks[c.id] || (Date.parse(c.theirs || '') > Date.parse(c.mine || '') ? 'theirs' : 'mine');
  const chosen = Object.fromEntries((clashes || []).map(c => [c.id, pickOf(c)]));
  const pick = async (which) => {
    setPicking(true);
    // Out of the way first: the library can't be swapped under an open window.
    setStatus({ askLater: true });
    try { await (which === 'both' ? combineBoth(chosen) : choose(which)); } finally { setPicking(false); }
  };
  const box = `rounded-xl border px-3 py-2 ${dark ? 'border-gray-700' : 'border-gray-200'}`;
  const strong = `text-sm font-medium ${dark ? 'text-white' : 'text-gray-900'}`;
  const soft = `text-xs ${dark ? 'text-gray-400' : 'text-gray-500'}`;
  const other = `${pill} w-full ${dark ? 'bg-gray-700 hover:bg-gray-600 text-white' : 'bg-gray-100 hover:bg-gray-200 text-gray-700'}`;
  if (clashes) {
    const all = (side) => setPicks(Object.fromEntries(clashes.map(c => [c.id, side])));
    const option = (c, side, name, at) => {
      const on = pickOf(c) === side;
      return (
        <button type="button" role="radio" aria-checked={on} onClick={() => setPicks(p => ({ ...p, [c.id]: side }))}
          className={`min-h-11 px-3 py-1.5 rounded-xl border text-left transition-colors ${on ? 'bg-indigo-600 border-indigo-600 text-white' : dark ? 'border-gray-600 text-gray-300 hover:bg-gray-800' : 'border-gray-300 text-gray-700 hover:bg-gray-50'}`}>
          <span className="block text-sm font-medium break-words">{name}</span>
          <span className="block text-xs opacity-80">{at ? whenWords(Date.parse(at)) : 'date unknown'}</span>
        </button>
      );
    };
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-labelledby="drive-choice">
        <div className={`relative w-[26rem] max-w-[calc(100vw-2rem)] max-h-[calc(100dvh-3rem)] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
          <CornerClose dark={dark} label="Back" onClick={() => setStatus({ clashes: null })} />
          <div className="flex flex-col gap-1 pr-7">
            <h2 id="drive-choice" className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>{clashes.length === 1 ? 'This song changed on both' : `${clashes.length.toLocaleString()} songs changed on both`}</h2>
            <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>Choose which version to keep. Everything else is combined for you.</p>
          </div>
          {clashes.length > 2 && (
            <div className="flex gap-2">
              <button type="button" onClick={() => all('mine')} className={other}>All from here</button>
              <button type="button" onClick={() => all('theirs')} className={other}>All from {ask.newest.device}</button>
            </div>
          )}
          <ul className="flex-1 min-h-0 overflow-y-auto flex flex-col gap-3">
            {clashes.map(c => (
              <li key={c.id} className="flex flex-col gap-1.5">
                <p id={`clash-${c.id}`} className={strong}>{c.title}{c.inkOnly ? ' (ink)' : ''}</p>
                <div role="radiogroup" aria-labelledby={`clash-${c.id}`} className="grid grid-cols-2 gap-2">
                  {option(c, 'mine', 'This device', c.mine)}
                  {option(c, 'theirs', ask.newest.device, c.theirs)}
                </div>
              </li>
            ))}
          </ul>
          <button type="button" disabled={picking} onClick={() => pick('both')} className={`${pill} w-full bg-indigo-600 hover:bg-indigo-500 text-white`}>Combine</button>
        </div>
      </div>
    );
  }
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center" role="dialog" aria-labelledby="drive-choice">
      <div className={`relative w-[22rem] max-w-[calc(100vw-2rem)] rounded-2xl shadow-2xl p-6 flex flex-col gap-4 ${dark ? 'bg-gray-900 border border-gray-700' : 'bg-white border border-gray-200'}`}>
        <CornerClose dark={dark} label="Decide later" onClick={() => setStatus({ askLater: true })} />
        <div className="flex flex-col gap-1 pr-7">
          <h2 id="drive-choice" className={`text-base font-semibold ${dark ? 'text-white' : 'text-gray-900'}`}>Which library do you want?</h2>
          <p className={`text-sm ${dark ? 'text-gray-400' : 'text-gray-500'}`}>This device and Google Drive each have something the other doesn’t. Combine them to keep what’s new in each, or choose one. Both stay in Google Drive, under Earlier versions.</p>
        </div>
        <div className={box}>
          <p className={strong}>In Google Drive</p>
          <p className={soft}>{holds(ask.newest)}. Saved from {ask.newest.device} {whenWords(ask.newest.at)}.</p>
        </div>
        <div className={box}>
          <p className={strong}>On this device</p>
          <p className={soft}>{holds(ask)}.</p>
        </div>
        <div className="flex flex-col gap-2">
          <button type="button" disabled={picking} onClick={() => pick('both')} className={`${pill} w-full bg-indigo-600 hover:bg-indigo-500 text-white`}>Combine them</button>
          <button type="button" disabled={picking} onClick={() => pick('drive')} className={other}>Use the one in Google Drive</button>
          <button type="button" disabled={picking} onClick={() => pick('here')} className={other}>Keep the one on this device</button>
        </div>
      </div>
    </div>
  );
}
