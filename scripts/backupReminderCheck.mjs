// When the Library reminds you to make a backup (backupReminder.js).
//
// Run: node scripts/backupReminderCheck.mjs
import { backupDue, dueByDate, dueWords, daysBetween, backupState, noteBackup, skipBackup, setBackupEvery } from '../src/utils/backupReminder.js';

let pass = 0, fail = 0;
const check = (label, got, want) => {
  const ok = JSON.stringify(got) === JSON.stringify(want);
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
};

const at = (d, h = 12) => new Date(2026, 11, d, h).toISOString();      // December, local time
const NOW = Date.parse(at(31));
const song = (id, updatedAt, createdAt = at(1)) => ({ id, createdAt, updatedAt });
const lib = (over = {}) => ({ songs: [song('a', at(2)), song('b', at(3))], sets: [], ink: [], ...over });
const st = (every, last, skipped = null) => ({ every, last, skipped });

// Calendar days, not 24 hours.
check('late last night is a day ago', daysBetween(Date.parse(at(30, 23)), Date.parse(at(31, 6))), 1);
check('the same day is none', daysBetween(Date.parse(at(31, 1)), Date.parse(at(31, 23))), 0);

// By the date.
check('daily: yesterday', dueByDate(st('daily', at(30, 23)), NOW), true);
check('daily: today', dueByDate(st('daily', at(31, 1)), NOW), false);
check('weekly: 6 days', dueByDate(st('weekly', at(25)), NOW), false);
check('weekly: 7 days', dueByDate(st('weekly', at(24)), NOW), true);
check('monthly: 29 days', dueByDate(st('monthly', at(2)), NOW), false);
check('monthly: 30 days', dueByDate(st('monthly', at(1)), NOW), true);
check('off: never', dueByDate(st('off', null), NOW), false);

// Skipping passes over one.
check('skipped today', dueByDate(st('daily', at(1), at(31, 8)), NOW), false);
check('skipped yesterday, daily', dueByDate(st('daily', at(1), at(30)), NOW), true);
check('skipped yesterday, weekly', dueByDate(st('weekly', at(1), at(30)), NOW), false);
check('skipped a week ago, weekly', dueByDate(st('weekly', at(1), at(24)), NOW), true);

// Only when something changed.
const week = st('weekly', at(20));
check('nothing changed', backupDue(week, lib(), NOW), null);
check('a song changed', backupDue(week, lib({ songs: [song('a', at(25)), song('b', at(3))] }), NOW), { days: 11, songs: 1, sets: 0 });
check('a set changed', backupDue(week, lib({ sets: [{ id: 's', updatedAt: at(22) }] }), NOW), { days: 11, songs: 0, sets: 1 });
check('ink counts as its song, once', backupDue(week, lib({ songs: [song('a', at(25)), song('b', at(3))], ink: [{ songId: 'a', updatedAt: at(26) }, { songId: 'b', updatedAt: at(26) }] }), NOW), { days: 11, songs: 2, sets: 0 });
check('old ink, or ink of a deleted song', backupDue(week, lib({ ink: [{ songId: 'a', updatedAt: at(5) }, { songId: 'gone', updatedAt: at(26) }] }), NOW), null);
check('a song from before updatedAt', backupDue(week, lib({ songs: [{ id: 'old', savedAt: Date.parse(at(28)) }] }), NOW), { days: 11, songs: 1, sets: 0 });
check('an empty library', backupDue(st('daily', at(1)), { songs: [], sets: [] }, NOW), null);

// No backup on record.
const many = (n, created) => Array.from({ length: n }, (_, i) => song(`s${i}`, created, created));
check('none yet, a real library', backupDue(st('monthly', null), { songs: many(12, at(10)) }, NOW), { first: true, songs: 12 });
check('none yet, few songs', backupDue(st('monthly', null), { songs: many(9, at(10)) }, NOW), null);
check('none yet, new library', backupDue(st('monthly', null), { songs: many(12, at(29)) }, NOW), null);
check('none yet, skipped', backupDue(st('monthly', null, at(30)), { songs: many(12, at(10)) }, NOW), null);

// What it says.
check('says so', dueWords({ days: 34, songs: 12, sets: 1 }), 'Last backup 34 days ago. 12 songs and 1 set changed since.');
check('yesterday, a set only', dueWords({ days: 1, songs: 0, sets: 2 }), 'Last backup yesterday. 2 sets changed since.');
check('the first', dueWords({ first: true, songs: 1047 }), 'No backup made on this device yet. You have 1,047 songs here.');

// What the device remembers.
const mem = new Map([['cue:backup_reminder', '{"every":"hourly"}']]);
globalThis.localStorage = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
check('off until chosen', backupState(), { every: 'off', last: null, skipped: null });
skipBackup();
check('skipping is remembered', !!JSON.parse(mem.get('cue:backup_reminder')).skipped, true);
setBackupEvery('daily');
check('choosing again undoes a skip', [backupState().every, backupState().skipped], ['daily', null]);
skipBackup(); noteBackup(at(30));
check('so does a backup', [backupState().last, backupState().skipped, backupState().every], [at(30), null, 'daily']);

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
