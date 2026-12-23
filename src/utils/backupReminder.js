import { useSyncExternalStore } from 'react';

// The reminder to make a Backup: a line at the top of the Library when the last
// one was a day, a week or a month ago, as chosen in Settings → Data & Account,
// and something has changed since. Kept per device, in localStorage and not in the
// prefs, since it is about what THIS device holds.
//
// Days are calendar days, so a daily reminder is there the next morning however
// late last night's backup was.

export const BACKUP_EVERY = [
  { id: 'daily',   label: 'Daily',   days: 1 },
  { id: 'weekly',  label: 'Weekly',  days: 7 },
  { id: 'monthly', label: 'Monthly', days: 30 },
  { id: 'off',     label: 'Off',     days: 0 },
];
// Off until someone asks for it (Howard, 2026-12-23: "for now").
export const DEFAULT_EVERY = 'off';
// With no backup on record, a new library is left alone until it holds this
// many songs and is this many days old: there is little to lose before that.
export const FIRST_SONGS = 10;
export const FIRST_DAYS = 7;

const daysOf = (every) => (BACKUP_EVERY.find(e => e.id === every) || BACKUP_EVERY.find(e => e.id === DEFAULT_EVERY)).days;

/** Calendar days from one moment to another, in local time. */
export function daysBetween(from, to) {
  const day = (ms) => { const d = new Date(ms); return Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86400000; };
  return day(to) - day(from);
}

const ms = (v) => { const t = typeof v === 'number' ? v : Date.parse(v || ''); return Number.isFinite(t) ? t : 0; };
const editedAt = (r) => ms(r.updatedAt) || ms(r.savedAt);

/** Whether the date alone calls for a reminder, before anything is counted. */
export function dueByDate({ every, last, skipped }, now = Date.now()) {
  const days = daysOf(every);
  if (!days) return false;
  // Skipping passes over one reminder: the next comes a day, week or month on.
  if (skipped && daysBetween(ms(skipped), now) < days) return false;
  return !last || daysBetween(ms(last), now) >= days;
}

/**
 * What the reminder has to say, or null for none.
 * { first: true, songs } when no backup is on record, else
 * { days, songs, sets }: how long ago, and what has changed since.
 * `ink` is the annotation records; ink on a song counts as a change to it.
 */
export function backupDue(state, { songs = [], sets = [], ink = [] }, now = Date.now()) {
  if (!songs.length || !dueByDate(state, now)) return null;
  if (!state.last) {
    if (songs.length < FIRST_SONGS) return null;
    const oldest = songs.reduce((t, s) => Math.min(t, ms(s.createdAt) || editedAt(s) || now), now);
    return daysBetween(oldest, now) >= FIRST_DAYS ? { first: true, songs: songs.length } : null;
  }
  const since = ms(state.last);
  const here = new Set(songs.map(s => s.id));
  const changed = new Set(songs.filter(s => editedAt(s) > since).map(s => s.id));
  for (const a of ink) if (here.has(a.songId) && ms(a.updatedAt) > since) changed.add(a.songId);
  const changedSets = sets.filter(s => editedAt(s) > since).length;
  if (!changed.size && !changedSets) return null;
  return { days: daysBetween(since, now), songs: changed.size, sets: changedSets };
}

export const agoWords = (days) => (days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days.toLocaleString()} days ago`);

export function dueWords(due) {
  const n = (k, word) => `${k.toLocaleString()} ${word}${k === 1 ? '' : 's'}`;
  if (due.first) return `No backup made on this device yet. You have ${n(due.songs, 'song')} here.`;
  const what = [due.songs && n(due.songs, 'song'), due.sets && n(due.sets, 'set')].filter(Boolean).join(' and ');
  return `Last backup ${agoWords(due.days)}. ${what} changed since.`;
}

// ---- What this device remembers --------------------------------------------

const KEY = 'cue:backup_reminder';
function read() {
  let v = null;
  try { v = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch { /* unreadable, so the defaults */ }
  return { every: BACKUP_EVERY.some(e => e.id === v?.every) ? v.every : DEFAULT_EVERY, last: v?.last || null, skipped: v?.skipped || null };
}
let state = null;
const listeners = new Set();
export const backupState = () => (state ||= read());
function write(patch) {
  state = { ...backupState(), ...patch };
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* private mode: remembered until a reload */ }
  listeners.forEach(l => l());
}

// `at` is when the backup's contents were read, not when the file was saved: a
// song changed in between isn't in it.
export const noteBackup = (at = new Date().toISOString()) => write({ last: at, skipped: null });
export const skipBackup = () => write({ skipped: new Date().toISOString() });
export const setBackupEvery = (every) => write({ every, skipped: null });

const subscribe = (l) => {
  // Another tab made the backup, or changed the setting.
  const onStorage = (e) => { if (e.key === KEY || e.key === null) { state = null; l(); } };
  listeners.add(l);
  window.addEventListener('storage', onStorage);
  return () => { listeners.delete(l); window.removeEventListener('storage', onStorage); };
};
export const useBackupState = () => useSyncExternalStore(subscribe, backupState);
