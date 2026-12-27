import { useEffect, useState } from 'react';
import { Archive } from 'lucide-react';
import { backupDue, dueByDate, dueWords, useBackupState, skipBackup } from '../utils/backupReminder.js';
import { loadAllAnnotations } from '../utils/annotations.js';

// The line under the Library's header saying a backup is due (backupReminder.js).
// A line and not a window: nothing is wrong, and it can wait.
// `otherwise` is what may have the place when it isn't.
export default function BackupReminder({ dark, songs, sets, onBackup, otherwise = null }) {
  const state = useBackupState();
  const [due, setDue] = useState(null);
  const [busy, setBusy] = useState(false);
  // Cue is often left open for days, so look again when it comes back.
  const [looked, look] = useState(0);
  useEffect(() => {
    const on = () => { if (document.visibilityState === 'visible') look(n => n + 1); };
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);

  useEffect(() => {
    let current = true;
    if (!dueByDate(state)) { setDue(null); return; }
    // The ink is only read once the date says it could matter.
    loadAllAnnotations().catch(() => []).then(ink => { if (current) setDue(backupDue(state, { songs, sets, ink })); });
    return () => { current = false; };
  }, [state, songs, sets, looked]);

  if (!due) return otherwise;
  const pill = 'min-h-11 pointer-fine:min-h-9 px-4 rounded-full text-sm font-medium whitespace-nowrap transition-colors';
  return (
    <div role="status" className={`shrink-0 flex flex-wrap items-center gap-x-4 gap-y-2 px-4 sm:px-6 py-2 border-b ${dark ? 'border-gray-700 bg-indigo-950/40 text-gray-200' : 'border-gray-200 bg-indigo-50 text-gray-700'}`}>
      <p className="flex-1 min-w-[14rem] text-sm">{dueWords(due)}</p>
      <div className="flex items-center gap-2">
        <button type="button" disabled={busy}
          onClick={async () => { setBusy(true); try { await onBackup(); } finally { setBusy(false); } }}
          className={`${pill} inline-flex items-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-50`}>
          <Archive size={16} aria-hidden="true" />Save a backup file
        </button>
        <button type="button" onClick={skipBackup}
          className={`${pill} border ${dark ? 'border-gray-600 hover:bg-gray-800' : 'border-gray-300 hover:bg-white'}`}>
          Skip
        </button>
      </div>
    </div>
  );
}
