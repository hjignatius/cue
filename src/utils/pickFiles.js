// Asks for files to import, any kind, and hands them to `onFiles`. Nothing is
// called when none are chosen. Call it straight from a tap: a browser opens a
// picker only then.
//
// Android is asked differently. For a plain file input that takes any file,
// Chrome there offers the camera and sound recorder, and asks to use them, in
// place of going to the files (a tester's tablet, 2026-12-27). Its newer picker
// (showOpenFilePicker) opens the file list and never the camera. An Android
// browser without that one gets the input, limited to files that aren't
// pictures, video or sound, which is what keeps the camera out of it. Android
// calls a file it doesn't know (.cho, .onsong) application/octet-stream, so
// those are still offered.
//
// Chrome on the bigger Android tablets asks for desktop sites, and then says it
// is a Linux computer, with no "Android" anywhere (the same tablet, 2026-12-31).
// The touch screen gives it away. A Linux laptop with one is asked this way too,
// which does it no harm.
const isAndroid = ({ userAgent = '', maxTouchPoints = 0 }) =>
  /Android/i.test(userAgent) || (/X11; Linux/i.test(userAgent) && maxTouchPoints > 0);
const ANDROID_TYPES = 'application/*,text/*';

export function pickFiles(onFiles, win = window) {
  const android = isAndroid(win.navigator);
  if (android && win.showOpenFilePicker) {
    return win.showOpenFilePicker({ multiple: true })
      .then(handles => Promise.all(handles.map(h => h.getFile())))
      .then(
        files => (files.length ? onFiles(files) : undefined),
        // Closed without choosing. Anything else: the input, as before.
        err => (err?.name === 'AbortError' ? undefined : pickByInput(onFiles, win, android)),
      );
  }
  return pickByInput(onFiles, win, android);
}

function pickByInput(onFiles, win, android) {
  const input = win.document.createElement('input');
  input.type = 'file';
  input.multiple = true;
  // No accept filter elsewhere — iOS doesn't recognise .cho/.chopro MIME types
  // and grays them out even when listed. Removing the filter lets the Files app
  // show all files; the import handler validates content after loading.
  if (android) input.accept = ANDROID_TYPES;
  // The input MUST be attached to the DOM before .click(): a detached input
  // can be garbage-collected before its change event fires on iOS Safari, so
  // the import silently no-ops the first time and only "takes" on a retry.
  input.style.display = 'none';
  win.document.body.appendChild(input);
  input.oncancel = () => input.remove();
  input.onchange = () => {
    input.remove();
    const files = Array.from(input.files || []);
    if (files.length) return onFiles(files);
  };
  input.click();
}
