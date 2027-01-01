// Google Drive backup: what to do, worked out from plain values, with no
// network and no storage in here (lib/drive.js talks to Google,
// lib/driveSync.js does what this decides).
//
// A `print` is a fingerprint of everything in a library. Comparing prints, not
// edit times, is what notices a deleted song or one moved to another book:
// neither leaves a date behind.
//
// `base` is the copy in Drive this device last saved or loaded,
// { id, print, seq, at }, or null on a device that has never done either.
// `at` is Google's clock, never a device's, and `seq` counts up by one from
// the copy each was made from.

/**
 * here: this library's print. empty: whether it holds nothing.
 * newest: the newest copy in Drive, { id, print, seq, at }, or null.
 *   'none' nothing to do      'same' already matches: just remember it
 *   'save' put this one up    'load' take that one     'ask' both have changed
 */
export function decide({ base, here, empty, newest, suspect = false }) {
  if (!newest) return empty ? 'none' : 'save';
  if (newest.print === here) return 'same';
  if (!base) return empty ? 'load' : 'ask';
  // Fewer songs than were last saved, and none deleted in Cue: the browser lost
  // them, or a restore was cut short. Never saved over the full one unasked.
  if (suspect) return 'ask';
  const changed = here !== base.print;
  const theirs = newest.id !== base.id && newest.at > base.at;
  if (theirs) {
    // Not a later copy but a second one made from the same start: two devices
    // saved at the same moment. Loading it would drop what this one saved.
    if (changed || newest.seq <= base.seq) return 'ask';
    return 'load';
  }
  // An emptied library is asked about, never saved over the full one: the
  // browser may have cleared it.
  if (changed) return empty ? 'ask' : 'save';
  return newest.id === base.id ? 'none' : 'save';
}

export const KEEP_DAYS = 5;
export const KEEP_MONTHS = 6;
export const KEEP_BEFORE = 10;
const dayOf = (at) => { const d = new Date(at); return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`; };

/**
 * Which backups to put in Drive's trash: ids. Kept are each device's last one
 * from each of the five most recent days with any. Keeping simply the last five
 * would leave five copies of one evening's edits. One set aside when you chose
 * between two libraries is kept beside its device's own.
 *
 * The one from just before songs were deleted (`lost` marks the save after it),
 * for the ten latest of those: the day's last would no longer have them.
 *
 * And the last one of each of the six months before this one, whichever device
 * made it: a song deleted by mistake may not be missed for a while.
 */
export function toPrune(files, keepDays = KEEP_DAYS, keepMonths = KEEP_MONTHS) {
  const sorted = [...files].sort((a, b) => b.at - a.at);
  const days = new Set(), kept = new Set(), out = [];
  const monthOf = (f) => { const d = new Date(f.at); return `${d.getFullYear()}-${d.getMonth()}`; };
  const months = new Map();
  for (const f of sorted) {
    if (f.aside || months.has(monthOf(f)) || monthOf(f) === monthOf(sorted[0])) continue;
    if (months.size < keepMonths) months.set(monthOf(f), f.id);
  }
  const before = new Set();
  const line = sorted.filter(f => !f.aside);
  line.forEach((f, i) => { if (f.lost && line[i + 1] && before.size < KEEP_BEFORE) before.add(line[i + 1].id); });
  for (const f of sorted) {
    const day = dayOf(f.at);
    if (!days.has(day) && days.size < keepDays) days.add(day);
    const slot = `${day}|${f.deviceId}|${f.aside ? 'aside' : ''}`;
    if (!days.has(day) || kept.has(slot)) { if (months.get(monthOf(f)) !== f.id && !before.has(f.id)) out.push(f.id); }
    else kept.add(slot);
  }
  return out;
}

/** A name for this device until you give it one. */
export function guessDevice(ua = '', touchPoints = 0) {
  if (/iPhone/.test(ua)) return 'iPhone';
  // An iPad says it is a Mac; a Mac has no touch screen.
  if (/iPad/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1)) return 'iPad';
  if (/Macintosh/.test(ua)) return 'Mac';
  if (/Android/.test(ua)) return 'Android';
  if (/Windows/.test(ua)) return 'Windows PC';
  return 'This device';
}

/** Drive allows 124 bytes for a property and its name together. */
export function shortName(name, bytes = 90) {
  let out = '';
  for (const ch of String(name || '').trim()) {
    if (new TextEncoder().encode(out + ch).length > bytes) break;
    out += ch;
  }
  return out;
}

export function longWords(ms) {
  const n = (x, word) => `${x} ${word}${x === 1 ? '' : 's'}`;
  const s = Math.max(1, Math.round(ms / 1000));
  return s < 90 ? n(s, 'second') : s < 5400 ? n(Math.round(s / 60), 'minute') : n(Math.round(s / 3600), 'hour');
}
export function whenWords(at, now = Date.now()) {
  const d = new Date(at), n = new Date(now);
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  const days = Math.round((new Date(n.getFullYear(), n.getMonth(), n.getDate()) - new Date(d.getFullYear(), d.getMonth(), d.getDate())) / 86400000);
  if (days <= 0) return `today at ${time}`;
  if (days === 1) return `yesterday at ${time}`;
  return `${d.toLocaleDateString([], { month: 'short', day: 'numeric', ...(d.getFullYear() === n.getFullYear() ? {} : { year: 'numeric' }) })} at ${time}`;
}

// Whether Settings shows its notes on a stuck library and the last load. They
// are for finding a fault, and only worry anyone once it is over: shown while
// it lasts and for a day after (Howard, 2027-01-01). Cue keeps the notes anyway.
const NOTES_MS = 24 * 3600000, LOADING_MS = 60000;
export function notesWorthShowing({ stuckOpen, stuckAt, stuckFor, log }, now = Date.now()) {
  const stuck = !!stuckAt && (!!stuckOpen || now - stuckAt - (stuckFor || 0) < NOTES_MS);
  const last = log?.lines?.at(-1)?.at || 0;
  // A load still going is open too: only one with no news for a minute counts.
  const unfinished = !!log?.open && now - last > LOADING_MS && now - last < NOTES_MS;
  return { stuck, log: !!log && (stuck || unfinished) };
}
