// Google Drive: signing in, and the few calls Cue makes. What is saved and when
// is driveSync.js; how it is decided is utils/drivePlan.js.
//
// SIGNING IN. The whole page goes to Google and comes back to Cue's own front
// page with a permission after the #, good for about an hour. Google gives a
// web app nothing longer without a server. When it runs out, the same trip made
// with prompt=none and the account named comes straight back with a new one and
// no tap; that was proved on an installed iPad app a day later (2026-12-26).
//
// The scope is drive.file: Cue can see only the files it made itself.
//
// This file must not import anything that starts Supabase: it reads the address
// first (see takeReply).

const env = import.meta.env || {};
export const CLIENT_ID = env.VITE_GOOGLE_CLIENT_ID?.trim() || '';
// A stand-in for Google, for trying this on localhost. Never in a build.
const STAND_IN = env.DEV ? env.VITE_DRIVE_STAND_IN : '';
const SIGN_IN = STAND_IN ? `${STAND_IN}/auth` : 'https://accounts.google.com/o/oauth2/v2/auth';
const API = STAND_IN || 'https://www.googleapis.com';
const REACH = STAND_IN ? `${STAND_IN}/generate_204` : 'https://accounts.google.com/generate_204';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
// openid gives a number for the account, no name or address. Naming the account
// is what lets Google answer without asking which one.
const SCOPE = `openid ${DRIVE_SCOPE}`;

export const driveAvailable = () => !!CLIENT_ID && !!globalThis.crypto?.subtle;

// ---- What this device remembers ---------------------------------------------
// { on, who, token: { value, until }, going, tried, needTap, base, device,
//   deviceId, savedAt, folders, pdfPrints, checkWho, firstSaved: songs in the
//   first backup until its message is OK'd, offerDone: the Library's one-time
//   line about all this isn't wanted, gone: songs deleted here since the
//   last save, seen: { deviceId: seq }, the latest of each device's backups
//   that this library has in it, doubt: songs went missing by themselves or a
//   Replace library was cut short, until you choose, log: the last load, step
//   by step (noteLoad) }
export const DRIVE_KEY = 'cue:drive';
const KEY = DRIVE_KEY;
let state = null;
const listeners = new Set();
function read() {
  try { return JSON.parse(localStorage.getItem(KEY) || 'null') || {}; } catch { return {}; }
}
export const driveState = () => (state ||= read());
export function setDrive(patch) {
  state = { ...read(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* remembered until a reload */ }
  listeners.forEach(l => l());
}
export function onDriveState(l) {
  const other = (e) => { if (e.key === KEY || e.key === null) { state = null; l(); } };
  listeners.add(l);
  globalThis.addEventListener?.('storage', other);
  return () => { listeners.delete(l); globalThis.removeEventListener?.('storage', other); };
}

// The last load, step by step, for Settings: where a library sticks, and what
// clears it, can only be seen on the device itself. Kept through restarts, and
// closed once the load is through. `begin` starts one if none is under way.
const LOAD_MS = 30 * 60000, LOAD_LINES = 40;
export function noteLoad(what, { begin = false, end = false } = {}) {
  const { log } = driveState();
  const under = log?.open && Date.now() - log.lines[0]?.at < LOAD_MS;
  if (!under && !begin) return;
  setDrive({ log: { open: !end, lines: [...(under ? log.lines : []), { at: Date.now(), what }].slice(-LOAD_LINES) } });
}
// How this page of Cue came to be open.
let fromGoogle = false;
export const openedHow = () => (fromGoogle ? 'back from Google' : globalThis.performance?.getEntriesByType?.('navigation')[0]?.type === 'reload' ? 'reloaded' : 'opened afresh');

const token = () => { const t = driveState().token; return t && t.until > Date.now() ? t.value : null; };
export const signedIn = () => !!token();

// ---- Signing in ---------------------------------------------------------------

export function goToGoogle({ quiet = false } = {}) {
  const nonce = [...crypto.getRandomValues(new Uint32Array(4))].join('');
  const { who } = driveState();
  setDrive({ going: { nonce, quiet, at: Date.now() }, tried: Date.now() });
  location.assign(`${SIGN_IN}?${new URLSearchParams({
    client_id: CLIENT_ID, redirect_uri: `${location.origin}/`, response_type: 'token', scope: SCOPE, state: nonce,
    ...(who ? { login_hint: who } : {}),
    ...(quiet ? { prompt: 'none' } : {}),
  })}`);
}

// Google's reply, if this page load is one. Run before anything else in Cue
// (lib/driveReply.js): it takes the # off the address, which Supabase would
// otherwise read as a Cue sign-in, since both call it access_token. Only a
// reply carrying the number this device sent is touched, so a real Cue sign-in
// link passes by untouched.
export function takeReply(loc = location, hist = history) {
  const back = new URLSearchParams(loc.hash.slice(1));
  const { going } = driveState();
  if (!going || !back.get('state') || back.get('state') !== going.nonce) return false;
  hist.replaceState(null, '', loc.pathname + loc.search);
  fromGoogle = true;
  const granted = back.get('access_token') && (back.get('scope') || '').split(' ').includes(DRIVE_SCOPE);
  if (granted) {
    const secs = Number(back.get('expires_in')) || 3600;
    // Signed in by hand, it could be another account (driveSync.js, rightAccount).
    setDrive({ going: null, on: true, needTap: null, ...(going.quiet ? {} : { checkWho: true }), token: { value: back.get('access_token'), until: Date.now() + secs * 1000 - 60000 } });
  } else {
    const why = back.get('access_token') ? 'unticked' : back.get('error') || 'unknown';
    // Turning it on and saying no leaves it off. A quiet no needs a tap next.
    setDrive({ going: null, needTap: why });
  }
  return true;
}

// So a refusal can't send the page round in circles.
export const RETRY_MS = 120000;
const justTried = () => Date.now() - (driveState().tried || 0) < RETRY_MS;
/** Whether a quiet trip to Google is wanted and would leave nothing behind. */
export const mayRenew = (loc = location) => !signedIn() && !driveState().needTap && !justTried()
  && document.visibilityState === 'visible' && loc.pathname === '/' && !loc.search && !loc.hash;

/** As Cue opens with the permission run out: get a new one BEFORE anything is
 *  drawn. Going once the Library was up drew it twice, a flash at every start
 *  (Howard, 2027-01-01). Null when there's no need, so nothing waits; otherwise
 *  a promise that resolves if Cue is to open here after all: Google isn't
 *  answering, or its page is slow to come. A library that was stuck is left to
 *  driveSync.js (lookOver), which has its own way out. */
export function renewFirst({ reachMs = 1000, leaveMs = 3000 } = {}) {
  const s = driveState();
  if (!driveAvailable() || !s.on || s.stuckOpen || fromGoogle || navigator.onLine === false || !mayRenew()) return null;
  return (async () => {
    if (!(await googleReachable(reachMs)) || !mayRenew()) return;
    goToGoogle({ quiet: true });
    await new Promise(done => setTimeout(done, leaveMs));
    window.stop();   // still here: don't be taken away once Cue is in use
  })();
}

/** Whether Google answers at all. Leaving for a page that never loads would
 *  strand Cue at a gig with poor Wi-Fi. */
export async function googleReachable(ms = 3000) {
  if (navigator.onLine === false) return false;
  const stop = new AbortController();
  const timer = setTimeout(() => stop.abort(), ms);
  try {
    await fetch(REACH, { mode: 'no-cors', cache: 'no-store', signal: stop.signal });
    return true;
  } catch { return false; } finally { clearTimeout(timer); }
}

export function disconnect() {
  const { device, deviceId, pdfPrints } = driveState();
  setDrive({ on: false, who: null, token: null, going: null, tried: 0, needTap: null, base: null, savedAt: null, syncedAt: null, restarts: null, itself: null, waitingFor: null, folders: null, firstSaved: null, gone: 0, seen: null, doubt: null, choice: null, log: null, offerDone: true, device, deviceId, pdfPrints });
}

// ---- Calls --------------------------------------------------------------------

export class DriveError extends Error {
  constructor(message, code) { super(message); this.code = code; }
}

// A device that freezes Cue in the background can leave a request that never
// ends, and everything after it waiting. Files get longer than questions.
const ASK_MS = 30000, FILE_MS = 10 * 60000;
// A file on its way down that sends nothing for this long isn't coming: the
// connection can go quiet without being cut. It used to be waited for the full
// ten minutes, with the bar still moving (2026-12-27).
export const waits = { quiet: 15000 };
const TRIES = 3;

// So whatever was on its way when the device paused Cue is dropped as Cue comes
// back, and asked for again, rather than waited for: a PDF part way down kept
// the iPad waiting until Cue was reloaded (2026-12-27).
const going = new Set();
export function dropPaused() { for (const g of going) { g.paused = true; g.stop.abort(); } }

// A file, piece by piece, saying each time that something came.
async function pieces(res, came) {
  if (!res.body?.getReader) return res.arrayBuffer();
  const reader = res.body.getReader(), got = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    came();
    if (done) break;
    got.push(value);
    size += value.length;
  }
  const out = new Uint8Array(size);
  let at = 0;
  for (const g of got) { out.set(g, at); at += g.length; }
  return out.buffer;
}

// A file from Drive. One that goes quiet is asked for afresh, which is all that
// reloading Cue did for it.
async function download(id) {
  for (let left = TRIES - 1; ; left--) {
    try { return await call(`/drive/v3/files/${id}?alt=media`, {}, 'file'); } catch (err) {
      if (!err.quiet || !left) throw err;
    }
  }
}

// `as` reads the answer too ('json', or 'file' for its bytes): the connection
// can go in the middle of a file as easily as before it.
async function call(url, options = {}, as = null) {
  const value = token();
  if (!value) throw new DriveError('Google Drive needs to reconnect.', 'signed-out');
  let res;
  const g = { stop: new AbortController(), paused: false };
  const timer = setTimeout(() => g.stop.abort(), options.method === 'PUT' || as === 'file' ? FILE_MS : ASK_MS);
  let hush = null, quiet = false;
  const came = () => { clearTimeout(hush); hush = setTimeout(() => { quiet = true; g.stop.abort(); }, waits.quiet); };
  if (as === 'file') came();
  going.add(g);
  try {
    res = await fetch(url.startsWith('http') ? url : API + url, { ...options, signal: g.stop.signal, headers: { ...options.headers, Authorization: `Bearer ${value}` } });
    if (res.ok) return as === 'file' ? await pieces(res, came) : as ? await res[as]() : res;
  } catch (err) {
    console.warn('[drive] no answer', err);
    if (g.paused) throw new DriveError('That was interrupted when you left Cue. Please try again.', 'paused');
    throw Object.assign(new DriveError('Google Drive couldn’t be reached.', 'offline'), { quiet });
  } finally { clearTimeout(timer); clearTimeout(hush); going.delete(g); }
  const body = await res.json().catch(() => null);
  const reason = body?.error?.errors?.[0]?.reason || '';
  console.warn('[drive]', res.status, reason, body?.error?.message);
  if (res.status === 401) {
    setDrive({ token: null });
    throw new DriveError('Google Drive needs to reconnect.', 'signed-out');
  }
  if (reason === 'storageQuotaExceeded') throw new DriveError('Your Google Drive is full.', 'full');
  if (res.status === 404) throw new DriveError('That file is no longer in Google Drive.', 'gone');
  throw new DriveError(`Google Drive answered ${res.status}${body?.error?.message ? `: ${body.error.message}` : ''}`, 'failed');
}

export async function whoAmI() {
  return (await call('/oauth2/v3/userinfo', {}, 'json')).sub;
}

async function listAll(kind, fields, trashed = false) {
  const files = [];
  let pageToken = '';
  do {
    const page = await call(`/drive/v3/files?${new URLSearchParams({
      q: `appProperties has { key='cue' and value='${kind}' }${trashed ? '' : ' and trashed = false'}`,
      orderBy: 'createdTime desc', pageSize: '1000', fields: `nextPageToken,files(${fields})`,
      ...(pageToken ? { pageToken } : {}),
    })}`, {}, 'json');
    files.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return files;
}

const asBackup = (f) => {
  const p = f.appProperties || {};
  return {
    id: f.id, at: Date.parse(f.createdTime), print: p.print || '', seq: Number(p.seq) || 0,
    device: p.device || 'another device', deviceId: p.deviceId || '', app: p.app || '',
    aside: p.aside === '1', lost: p.lost === '1', songs: Number(p.songs) || 0, sets: Number(p.sets) || 0,
  };
};

/** Every backup in Drive, newest first; with `trashed`, those tidied away too. */
export async function listBackups({ trashed = false } = {}) {
  return (await listAll('library', 'id,createdTime,appProperties', trashed)).map(asBackup).sort((a, b) => b.at - a.at);
}

/** The PDFs in Drive: a Map of fingerprint to file id. */
export async function listPdfs() {
  return new Map((await listAll('pdf', 'id,appProperties')).map(f => [f.appProperties?.print, f.id]));
}

// "Cue" in your Drive, with "PDFs" inside it. Found again by their marks, so
// renaming or moving them breaks nothing.
//
// One look at a time: four PDFs go up at once, and each used to find no folder
// and make its own, so a first backup left four called Cue (2026-12-27).
const finding = {};
function folder(which) {
  const known = driveState().folders?.[which];
  if (known) return Promise.resolve(known);
  return (finding[which] ||= findFolder(which).finally(() => { delete finding[which]; }));
}
async function findFolder(which) {
  // The oldest, so that devices which find two settle on the same one.
  const oldest = async () => (await listAll(`folder-${which}`, 'id')).at(-1)?.id;
  let id = await oldest();
  if (!id) {
    const mine = (await call('/drive/v3/files?fields=id', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: which === 'main' ? 'Cue' : 'PDFs', mimeType: 'application/vnd.google-apps.folder', appProperties: { cue: `folder-${which}` },
        ...(which === 'main' ? {} : { parents: [await folder('main')] }),
      }),
    }, 'json')).id;
    // Another device may have made one at the same moment. Mine is still empty.
    id = await oldest() || mine;
    if (id !== mine) await trash(mine).catch(() => {});
  }
  setDrive({ folders: { ...driveState().folders, [which]: id } });
  return id;
}

/** Before a save: a remembered folder that has been put in Drive's trash takes
 *  files without complaint, and they are in the trash too. Forget it. */
export async function checkFolders() {
  const ids = Object.values(driveState().folders || {});
  const fine = await Promise.all(ids.map(async (id) => {
    try { return !(await call(`/drive/v3/files/${id}?fields=trashed`, {}, 'json')).trashed; } catch (err) {
      if (err.code === 'gone') return false;
      throw err;
    }
  }));
  if (fine.includes(false)) setDrive({ folders: null });
}

// In two steps: say what is coming, then send it. The file doesn't exist until
// the last byte arrives, so no other device can see half a backup.
async function create(where, name, type, appProperties, body) {
  let used;
  const start = async () => call('/upload/drive/v3/files?uploadType=resumable&fields=id,createdTime,appProperties', {
    method: 'POST', headers: { 'Content-Type': 'application/json; charset=UTF-8', 'X-Upload-Content-Type': type },
    body: JSON.stringify({ name, mimeType: type, parents: [used = await folder(where)], appProperties }),
  });
  let begun;
  try { begun = await start(); } catch (err) {
    // The folder was deleted in Drive meanwhile: make another, once between
    // the files going up together.
    if (err.code !== 'gone') throw err;
    if (driveState().folders?.[where] === used) setDrive({ folders: null });
    begun = await start();
  }
  const to = begun.headers.get('Location');
  if (!to) throw new DriveError('Google Drive didn’t say where to send the file.', 'failed');
  return call(to, { method: 'PUT', headers: { 'Content-Type': type }, body }, 'json');
}

export async function createBackup(name, props, json) {
  return asBackup(await create('main', name, 'application/json', { cue: 'library', ...props }, json));
}
export async function createPdf(name, print, bytes) {
  return (await create('pdfs', name, 'application/pdf', { cue: 'pdf', print }, bytes)).id;
}
export const readJson = async (id) => JSON.parse(new TextDecoder().decode(await download(id)));
export const readBytes = download;
// To Drive's trash, where it can be got back for 30 days; never deleted outright.
export const trash = (id) => call(`/drive/v3/files/${id}`, { method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: '{"trashed":true}' });
