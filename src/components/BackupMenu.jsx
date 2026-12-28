import { Archive, CloudUpload } from 'lucide-react';
import RowMenu from './RowMenu.jsx';
import { useDrive, useDriveStatus, driveLine } from './DriveBackup.jsx';

// The Library's Backup button. Without Google Drive Sync it saves a file at once,
// as it always has. With it there are two things "back up" could mean, so it asks
// (Howard, 2026-12-28): it never picks one by itself, since whether Drive is
// working can change by the hour, and where a backup went must not be a guess.
// The menu stays open while it syncs, to say how that went.
export default function BackupMenu({ dark, onFile, children }) {
  const drive = useDrive();
  const status = useDriveStatus();
  if (!drive.on) return children({ onActivate: onFile });
  const { action, note, run, busy, stays, warn } = driveLine(drive, status);
  return (
    <RowMenu dark={dark} trigger={children} width={288} items={[
      { id: 'sync', label: action, note, warn, icon: CloudUpload, onSelect: run, disabled: busy, keepOpen: stays },
      { id: 'file', label: 'Save a backup file', note: 'Your whole library in one file, to keep where you like.', icon: Archive, onSelect: onFile },
    ]} />
  );
}
