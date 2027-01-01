// Opens a ZIP of songs picked in Import: what Cue's own ZIP export writes, and
// how other ChordPro apps, or anyone with a folder of charts, pass many on at
// once. Its songs take the ZIP's place among the files picked, so each then goes
// the way it would have by itself.
//
// An OnSong backup can be called .zip too. It is known by the library inside it,
// and stays whole for readOnSongBackup.
import { unzipSync } from 'fflate';
import { LIBRARY } from './onSong.js';

export const isZip = (name = '') => /\.zip$/i.test(name);

// A ZIP is often somebody's whole folder, so only what Cue can read is taken.
// (.zip is not here: a ZIP inside a ZIP is left out, and said to be.)
const SONG_FILE = /\.(?:cho|chopro|chordpro|chord|crd|pro|txt|onsong|pdf|json|msf|4ss|4sc|sbp|sbpbackup|backup)$/i;

// A name without the "this is UTF-8" mark comes back a letter per byte. A Mac
// leaves the mark off, and "Café" would be "CafÃ©".
function nameOf(name) {
  if (!/[\u0080-\u00ff]/.test(name) || /[\u0100-\uffff]/.test(name)) return name;
  try { return new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(name, c => c.charCodeAt(0))); } catch { return name; }
}
const lastPart = (path) => path.split(/[\\/]/).pop();
// Folders, and the hidden files a Mac or Windows tucks in.
const isClutter = (path) => /[\\/]$/.test(path) || /(?:^|[\\/])(?:__MACOSX[\\/]|\.)/.test(path) || /^(?:thumbs\.db|desktop\.ini)$/i.test(lastPart(path));

/**
 * A ZIP's bytes → { songs: [{ name, bytes }], left }, `left` counting the files
 * that aren't songs, or null for an OnSong backup. Throws when it can't be opened.
 */
export function readZip(data) {
  const zip = data instanceof Uint8Array ? data : new Uint8Array(data);
  // "Encrypted", in the first file's own header: its bytes would be nonsense.
  if (zip[0] === 0x50 && zip[1] === 0x4b && zip[2] === 3 && (zip[6] & 1)) throw new Error('locked');
  let onSong = false, left = 0;
  const found = unzipSync(zip, { filter: ({ name }) => {
    const path = nameOf(name);
    if (path.normalize() === LIBRARY.normalize()) onSong = true;
    if (onSong || isClutter(path)) return false;
    if (SONG_FILE.test(path)) return true;
    left++;
    return false;
  } });
  if (onSong) return null;
  return { songs: Object.entries(found).map(([name, bytes]) => ({ name: lastPart(nameOf(name)), bytes })), left };
}

/**
 * The files picked, with each ZIP replaced by the songs in it.
 * → { files, zips: the names of those opened, notes: what to tell the user }
 */
export async function openZips(picked) {
  const files = [], zips = [], notes = [];
  for (const file of picked) {
    if (!isZip(file.name)) { files.push(file); continue; }
    let read;
    try { read = readZip(await file.arrayBuffer()); } catch (e) {
      console.error('[zip]', e);
      notes.push(e.message === 'locked'
        ? `“${file.name}” is locked with a password. Unzip it first, then import the songs in it.`
        : `Cue couldn’t open “${file.name}”. It may be damaged.`);
      continue;
    }
    if (!read) { files.push(file); continue; }
    const { songs, left } = read;
    if (!songs.length) { notes.push(`There are no songs Cue can read in “${file.name}”.`); continue; }
    zips.push(file.name);
    files.push(...songs.map(({ name, bytes }) => new File([bytes], name)));
    if (left) notes.push(`${left} file${left === 1 ? '' : 's'} in “${file.name}” ${left === 1 ? 'isn’t a song' : 'aren’t songs'} Cue can read, and ${left === 1 ? 'was' : 'were'} left out.`);
  }
  return { files, zips, notes };
}
