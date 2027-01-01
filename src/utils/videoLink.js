// Cue's narrated videos, on YouTube (unlisted).
//
// The getting-started video: a 6-minute tour of Cue for new users. Linked from
// the Get Cue window and the manual.
//
// The shared-set video: 4 minutes on opening a set someone shared, copying and
// changing its songs, choosing what Present plays, and following or leading the
// band. Linked from the shared set's landing screen and the manual.
//
// The importing video: 11 minutes on bringing songs in, from ChordPro and text
// files, a song pasted into New Song, a PDF lead sheet, songbooks (the book
// report and the page picker), a MobileSheets set, and SongbookPro and OnSong
// backups. Linked from the empty Library and the manual.
//
// The books video: 4 minutes on My songs, books and shelves: the Library's
// finder, how a book's song becomes one of My songs, Add to Book, a book's
// window, and New shelf. Linked from the foot of the finder and the manual.
//
// The editing video: 9 minutes on changing a song in the editor: its details,
// chords and styling, chord shapes, and PDF songs. Linked from the manual.
//
// The AI video: 10 minutes on getting a key, turning the AI tools on, and what
// each one does. Linked from Settings → AI and the manual.
//
// The app video: 5 minutes on making Cue an app, a chapter for each kind of
// device. Linked under the install steps (InstallTips.jsx: Get Cue and a shared
// set's landing screen) and the manual.
//
// The export video: 6 minutes on getting songs and sets out of Cue (PDF,
// JSON, ChordPro, Setlist, with your ink or without), where the file goes on each device, a save folder,
// Backup, its reminder and restoring it, and saving chord shapes. Linked from the manual.
//
// The Google Drive video: 3 minutes on connecting, syncing from the Backup menu,
// a second device, Combine them, and getting a deleted song back. Linked from the manual.
//
// The phone video: 3 minutes on how Cue is arranged on an iPhone or an Android
// phone: the lists, Present, and the editor, upright and sideways. Linked from the manual.
//
// Hosted there rather than shipped with Cue: Cue keeps a copy of itself on
// every device for offline use, and a 19 MB video in that copy would ride
// along with every install and update.
export const GETTING_STARTED_VIDEO = 'https://youtu.be/9WMdDBdojeI';
export const SHARED_SET_VIDEO = 'https://youtu.be/QOZk9ldsMII';
export const IMPORTING_VIDEO = 'https://youtu.be/qUHYtagS0Vw';
export const BOOKS_VIDEO = 'https://youtu.be/429haHwE3q0';
export const EDITING_VIDEO = 'https://youtu.be/5WiRuOkysvY';
export const AI_VIDEO = 'https://youtu.be/UX-wsav1NCE';
export const INSTALL_VIDEO = 'https://youtu.be/zomANhzXZcA';
export const EXPORT_VIDEO = 'https://youtu.be/uJnKSFpM7qI';
export const DRIVE_VIDEO = 'https://youtu.be/LodArlOn7pk';
export const PHONE_VIDEO = 'https://youtu.be/aOyQ6k0DocQ';

// All of them, in the order a new player needs them, for the graduation-cap
// button in the Library header (VideosDialog.jsx). A new video goes here too.
export const VIDEOS = [
  { title: 'Make It an App', minutes: 5, about: 'On an iPhone, iPad, Mac, Android or Windows', url: INSTALL_VIDEO },
  { title: 'Getting Started', minutes: 6, about: 'From your first song to playing on stage', url: GETTING_STARTED_VIDEO },
  { title: 'Using Cue on a Phone', minutes: 3, about: 'What is different on an iPhone or Android phone', url: PHONE_VIDEO },
  { title: 'Bringing Songs into Cue', minutes: 11, about: 'Files, PDFs, songbooks, and sets from MobileSheets, SongbookPro and OnSong', url: IMPORTING_VIDEO },
  { title: 'Editing Songs', minutes: 9, about: 'Words, chords, chord shapes and PDFs', url: EDITING_VIDEO },
  { title: 'Books, Shelves and My Songs', minutes: 4, about: 'Keeping a big library in order', url: BOOKS_VIDEO },
  { title: 'Playing from a Shared Set', minutes: 4, about: 'Copy its songs, follow or lead the band', url: SHARED_SET_VIDEO },
  { title: 'Exporting and Backups', minutes: 6, about: 'PDFs, files to send, and keeping your library safe', url: EXPORT_VIDEO },
  { title: 'Google Drive Sync', minutes: 3, about: 'Your library the same on every device, with a copy in your Google Drive', url: DRIVE_VIDEO },
  { title: 'Using the AI Tools', minutes: 10, about: 'Getting a key, and what each tool does', url: AI_VIDEO },
];
