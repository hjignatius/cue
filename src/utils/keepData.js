import { useSyncExternalStore } from 'react';

// Asks the browser to keep Cue's library: songs, sets and ink live in this
// browser's storage, and without asking, a browser may clear it. Chrome on a
// phone that runs short of space clears sites that never asked; Safari clears a
// site in a TAB after seven days without a visit (a Home Screen app is exempt).
// Asked at every start until the browser agrees, since Chrome decides by how
// much Cue is used and may say yes later. Firefox asks the person once.
//
// 'kept' the browser agreed · 'at-risk' it said no · 'unknown' it can't say
// (no navigator.storage.persist, or still asking).

let state = 'unknown';
const listeners = new Set();

export async function askToKeepData() {
  // ?cue-try=cleared shows Settings' warning on a browser that agreed.
  if (/[?&]cue-try=cleared\b/.test(location.search)) {
    state = 'at-risk';
    listeners.forEach((l) => l());
    return state;
  }
  const storage = navigator.storage;
  if (!storage?.persist || !storage?.persisted) return state;
  try {
    const kept = (await storage.persisted()) || (await storage.persist());
    state = kept ? 'kept' : 'at-risk';
  } catch {
    state = 'unknown';
  }
  listeners.forEach((l) => l());
  return state;
}

export function useKeepData() {
  return useSyncExternalStore(
    (l) => { listeners.add(l); return () => listeners.delete(l); },
    () => state,
  );
}
