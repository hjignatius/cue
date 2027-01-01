# Changelog

All notable user-facing changes to Cue. The running version is shown under the
"Cue" title on the Library screen and is defined by `version` in `package.json`.

## v2.2.16 — 2027-01-01

- **Import from forScore.** Tap **Import** and pick a setlist (`.4ss`) or a
  score (`.4sc`) shared from forScore. A setlist makes the set with its songs in
  order; a score comes in as its PDF, and a whole book goes to the page picker.
  Handwriting, white-out, stamps and typed notes come along, printed on the
  pages, so they can't be erased in Cue. forScore's full backups (`.4sb`) can't
  be read yet.
- **Files that aren't songs are refused.** Cue says so, instead of opening them
  as gibberish.

## v2.2.15 — 2027-01-01

- **Import a ZIP of songs.** Tap **Import** and pick a ZIP: one Cue exported,
  one from another app that uses ChordPro, or your own folder of charts. Cue
  looks in every folder inside and brings in each song. It asks once whether to
  keep them as a book and what to do about songs you already have, and tells you
  if anything in the ZIP wasn't a song.
- Cue now carries the license notice for Lyric-app, the project it began from.

## v2.2.14 — 2027-01-01

- **Imported sets come out newest first,** as they were in SongbookPro or OnSong.
  They could land in the Sets list in a mixed order. Sets you have already
  imported stay as they are.
- **New Getting Started video.** It shows how to make a pedal page through a
  song, and what Import can bring in.
- **New Bringing Songs into Cue video,** with SongbookPro and OnSong added.
- The manual is up to date with Page mode, Google Drive Sync and the welcome
  window.

## v2.2.13 — 2027-01-01

- **No more flash as Cue opens** with Google Drive Sync on. The Library could
  show, disappear and show again when Cue renewed Google's permission. Cue now
  does that first.
- **Dark mode starts dark,** instead of white for an instant.
- **Google Drive Sync in Settings is tidier.** Its notes about a stuck library
  show only when there has been trouble in the last day.
- Security fixes in a package Cue uses to move between its pages.

## v2.2.12 — 2026-12-31

- **Import from SongbookPro.** Tap **Import** and pick a set it shared (`.sbp`)
  or a backup (`.sbpbackup`). From a backup, tick the sets you want or bring in
  every song. Charts, PDFs, keys, capos, tempos, lengths and YouTube links come
  too, with the chords shown over the words.
- Drawings don't come across, so the songs that had them go in a set called
  **Had drawings in SongbookPro**, to mark up again.

## v2.2.11 — 2026-12-31

- **Choose where the pedal stops on a PDF.** Tap **Page stops** above the PDF in
  the editor, then tap the line of music you want at the top of the screen after
  a press. For PDFs too big for the screen, as on a tablet held sideways.
- **Better stops without setting any.** A page starts at its title, not the white
  space above it, and the last press starts on a whole line of music more often.
  A page number no longer takes a press of its own.
- **Import on larger Android tablets** should open your files, not the camera.
- The Lead button in Present shows only for a published set.

## v2.2.10 — 2026-12-31

- **Panel size now sets the blue button too.** In Present settings, 80% makes
  the small blue button with the dial or wrench and Scroll / Pause smaller, along
  with the panel it opens.

## v2.2.9 — 2026-12-30

- **The editor says when a song has no YouTube link.** Once a song has a title
  and an artist, **No link yet** shows beside YouTube URL, and **Find one**
  searches YouTube for the song. Copy a link you like and paste it in.
- **Scroll bars show in dark mode.** They used to disappear against the dark.
- In Settings, the sign-in is now headed **Share your sets**, and says who needs
  it. It has nothing to do with backups or Google Drive Sync.

## v2.2.8 — 2026-12-29

- **Present's buttons stay at their edge when you turn the screen.** On a phone
  or tablet turned sideways, the blue button used to end up in the middle of the
  words. Turning back puts it where it was.
- **A new video, Using Cue on a Phone**, for iPhone and Android, under the
  graduation cap.
- New recordings of **Editing Songs** and **Google Drive Sync**, with everything
  that has changed.

## v2.2.7 — 2026-12-29

- **The Text panel no longer shows the codes for bold, italic and color.** You
  see only your words and chords, with each chord right above its word. Songs
  keep their styling. A **Codes** button beside Ω shows the codes when you want
  them.
- A new color shows in the Preview at once. Styling words on both sides of a
  heading leaves the heading alone, and styling no longer nudges a chord past
  the end of a line or breaks a chord in brackets.
- **The editor on an iPhone held sideways** gives the song the screen: Artist,
  Key and the rest are behind a **Details** button, and one panel shows at a
  time. While you type, everything but your words steps aside; **Done** brings
  it back. With a Bluetooth keyboard or mouse the buttons stay.
- **Text / Preview / Chords** slides out of the way as you scroll down and comes
  back when you scroll up. It and the Library's selector have more room on an
  iPhone.
- Tapping into text on an iPhone no longer enlarges the page.
- **YouTube links are checked.** The editor says when a video won't play and
  why, and so does the player. **Find another** searches YouTube for the song.
- The video window on an upright iPhone is smaller and can be moved, with a
  button for full width.
- **Display** is now a **Scroll / Page** switch, or one SC / PG button on an
  iPhone.
- A faint dotted line marks 65 characters down the Text panel.
- Sets shared with you can be removed under the **Shared** filter too.

## v2.2.6 — 2026-12-28

- **The library no longer gets stuck after connecting to Google Drive.** Cue
  could leave a read unfinished in the page it left behind when it went to
  Google, and the library then waited for it. Cue now finishes and lets go of
  the library first. A whole library that took a minute and several restarts
  loads in seconds.
- If Cue does have to restart to clear a stuck library, it says it is getting
  back in, and shows **Reload** only if that doesn't work.
- Settings → Data & Account → **Last load** lists the last load from Google
  Drive step by step.

## v2.2.5 — 2026-12-28

- **A stuck library comes back by itself.** Safari sometimes stops letting Cue
  save, mostly just after a big library has loaded from Google Drive. Cue now
  clears it by going to Google and straight back, which shows as a brief flash,
  and carries on from where it was. If something else is open it waits, and it
  keeps trying meanwhile. It is a fault in Safari, on iPhone, iPad and Mac.
- Settings says how long the library was stuck, what cleared it, and what Cue
  was waiting for.
- PDFs from Google Drive are put in place one at a time.
- Disconnecting from Google Drive forgets when it last synced.

## v2.2.4 — 2026-12-28

- **Google Drive Sync copes with a library that gets stuck.** Now and then the
  browser stops letting Cue save on that device. Cue tries harder to free it,
  and if it can't, it reloads itself when you're in the Library and not in the
  middle of something. Otherwise a line at the top says so, with a Reload button.
- **Which library do you want? is asked once.** If something interrupts what you
  chose, Cue finishes it the next time it can, unless something has changed
  since. If it fails, the line at the top says why.
- Settings says more about what was in the way, to help find the cause.

## v2.2.3 — 2026-12-28

- **Google Drive Sync is the new name for Google Drive backup & sync**, so that
  "backup" always means the file you save yourself. Earlier backups are now
  Earlier versions. It works as before.
- **With it on, the Library's Backup button opens a menu:** Sync with Google
  Drive now, with when it last synced, and Save a backup file. Without it, the
  button saves a file straight away, as always.
- **Pedal paging keeps to the Page turn size you set.** On a PDF set to half or
  three quarters, a press could move by only a line, or by more than a screen.
  Each press now goes about as far as you set, still stopping between lines. The
  line or two left over at the end of a song no longer takes a press of its own.

## v2.2.2 — 2026-12-28

### Sharps and flats

- **Chords get the right names when a song changes key.** With Sharps / Flats on
  Auto, a song moved to C shows B♭ instead of A♯, and one in Dm shows A/C♯
  instead of A/D♭. The same goes for a capo, PDFs and printing. Flats and Sharps
  still force one spelling.
- C♭, F♭, E♯ and B♯ now move with the rest of the song. They used to stay put.
- Shapes you made, chose or hid for A♯ are used for B♭ too, and so on.

### Fixed

- **Google Drive: "Cue can't get into the library on this device".** Cue now
  usually frees the library by itself, without a reload. If it can't, the
  message says what is in the way.

## v2.2.1 — 2026-12-27

### PDFs and the pedal

- **Full Page is now called Page.** It's the Display button in the editor, and
  PG / SC in Present. Songs you had set to Full Page stay that way.
- **A PDF page too big to read whole moves a screen at a time**, as on a tablet
  held sideways. Each press stops in the white space between lines of music, on
  scans too, so a line isn't cut in half. When the whole page is big enough to
  read, each press still turns the page.
- Pedal paging mode stops between lines of music on a PDF too.

### Fixed

- **Import on Android** opens your files. It used to open the camera.
- **Google Drive no longer sits at a moving bar.** A download that stalls is
  started again by itself, and a library with many PDFs loads more easily.
- If a change from another device can't be put into the library, Cue reloads
  itself to finish, or shows a Reload button when you have something open.

## v2.2.0 — 2026-12-27

### Google Drive backup & sync

- **Cue can back up your library to your own Google Drive, and keep it the same
  on all your devices.** Turn it on in Settings → Data & Account. It is off
  until you do, and you don't need a Cue account.
- It saves shortly after you change something, and loads what another device
  saved. It never does either in the middle of presenting or editing.
- **If two devices both changed, Cue can combine them.** It asks only about a
  song that was changed on both.
- **Get single songs back.** Earlier backups → Get songs back… lists the songs a
  backup has and your library doesn't. They return with their ink and PDFs, to
  the books and sets they were in.
- Backups are kept from recent days, from just before recent deletions, and one
  from each of the last six months.
- Cue sees only the files it puts in your Google Drive, nothing else there.
- The backup reminder's button now says **Save a backup file**, and the reminder
  stays quiet while Google Drive is working.

### Also new

- **All songs shows which book each song is from**, under the title, in search
  results too. So does a shelf.

### Fixed

- **Full Page on a long chord song.** Next, the pedal and the arrow keys now go
  down the song a screen at a time and move on after its last line. They used to
  skip straight to the next song.

## v2.1.25 — 2026-12-25

### Books from OnSong

- **An OnSong backup's books come in too.** When a backup has any, the import
  window switches between Sets and Books, and you can tick from both.
- Each book you tick becomes a book in Cue with the same name, or joins the one
  you already have. Songs already in your library are put in the book without a
  second copy.
- Songs that aren't in a book you ticked still go where you choose.

## v2.1.24 — 2026-12-25

### Songs and sets from OnSong

- **Import takes OnSong files.** A song or a set (`.onsong`) comes in with its
  songs as charts you can edit and transpose, and the set made for you.
- **Or your whole OnSong library**, from a backup (`.backup`). Cue lists its
  sets, newest first, and you tick the ones you want, or bring in every song.
  Import the same backup again later for more, without making second copies.
- Each song is shown in the key you had it in, and brings its tempo, time
  signature, length and capo when OnSong has them.
- Drawings, pictures and audio don't come across. Cue tells you about any song
  it had to leave out.
- The manual has a new section, Importing from OnSong.

### Also

- **Exporting and Backups is a new video** (6 min). It adds sending your ink
  along and the backup reminder.

## v2.1.23 — 2026-12-24

### Cue University, and a welcome for newcomers

- **The graduation cap opens Cue University**, CueU for short: all of Cue's
  video lessons, in the order a new player needs them.
- **Welcome to Cue** greets someone opening Cue for the first time, in place of
  the seven-step tour. It offers Getting Started to begin with, Make Cue an App
  (in a browser, before you add songs), and the way to the rest.
- **Bringing Songs into Cue is a new video** (10 min). It adds set lists from
  MobileSheets, and choosing where imported songs go.

### Also

- Importing several PDFs at once fills in the key each one prints, as importing
  one by itself does.
- The manual covers the printed key, keeping a whole songbook in a MobileSheets
  set, and what a JSON export carries.

## v2.1.22 — 2026-12-23

### MobileSheets sets: you decide on charts and songbooks

- **A PDF with a chord chart in it asks**, as when you import one by itself:
  Load as text, or Keep it as a page. With several in the set, one tick gives
  the rest the same answer.
- **A whole songbook opens the book report and the page picker**, to split it
  into its songs or keep it as one PDF. Tick **Put them in the set** to have
  the songs you choose take the book's place in the set.
- Closing any of these keeps the PDF. Sheet music, and pages cut from a book
  that aren't chord charts, still come straight in.

### The key printed on a chart

- **Importing a PDF fills in the key it prints**, such as "Key: G" in the
  corner of the page. Not when a capo is printed too, as the key could then be
  the one you play in or the one it sounds in.

## v2.1.21 — 2026-12-23

### A backup reminder, if you want one

- **Settings → Data & Account → Backup reminder**: Daily, Weekly, Monthly or
  Off. It is off until you choose. It also says when this device last made a
  backup, counting from this version on.
- When your last backup is that old and songs, sets or ink have changed since,
  a line at the top of the Library says so, with **Back up now** and **Skip**.
  Skip passes over one reminder.
- Each device keeps its own reminder and its own date.

## v2.1.20 — 2026-12-23

### Set lists from MobileSheets

- **Import takes a MobileSheets set list.** Export the set from MobileSheets as
  an .msf file, then pick it with Import. Cue makes the set, in the same order,
  with its songs. A song that is some pages of a book comes in as just those
  pages, and ChordPro and text files come in as charts you can edit.
- Ink made in MobileSheets isn't in the file, so it doesn't come across. Songs
  kept as pictures are left out, and Cue names them.
- The manual has a new section, Importing from MobileSheets.

## v2.1.19 — 2026-12-23

### Your ink can go with an export

- **Include my ink**, at the top of the Library and Sets Export menus when
  something ticked has ink. It is off each time. Song and set .json files (and
  Share…) then carry the ink, and PDF songs exported as PDF have it drawn on
  the page. Charts saved as PDF, ChordPro files, the Setlist file and shared
  sets leave it out.
- **Importing keeps your own ink.** A song you already have takes the ink in
  the file only when it has none and is the same version. If you overwrite a
  song and both have ink, Cue asks whose to keep.
- The manual now says that a full Backup includes your ink. It always has.

## v2.1.18 — 2026-12-22

### Chords in sheet-music PDFs

- **Flats and sharps are read in more sheet music.** Some notation programs
  print a chord's ♭ or ♯ in a music font of their own, and Cue skipped it: Bb
  was read as B, and F♯m as Fm. Chords like A7♯5 are read too.

### Settings

- The AI Model note and the Support card are reworded.

## v2.1.17 — 2026-12-21

### Exporting and backups

- **A new video, Exporting and Backups** (5 min): a song's and a set's Export
  menu, where the file goes on each device, the save folder, making and
  restoring a backup, and saving chord shapes. It is in the videos list and in
  the manual.
- **The manual's export pages are up to date.** Songs export to PDF too, a
  set's Setlist is a spreadsheet file, and the Chords panel's Export saves one
  spreadsheet file of every shape it uses.

## v2.1.16 — 2026-12-20

### Making Cue an app

- **A new video, Make Cue an App** (5 min), shows how on an iPhone, iPad,
  Mac, Android phone or Windows PC, a chapter for each. It is in the videos
  list, under the install steps in Get Cue and on a shared set's page, and in
  the manual.
- **Clearer install steps.** On a newer iPhone, Share is under the small lines
  beside the address, and Add to Home Screen may need **View More**. On a Mac,
  Safari's Share menu has **Add to Dock**. On Windows, the menus are named in
  case the Install button isn't showing.

## v2.1.15 — 2026-12-20

### Videos

- **A graduation-cap button** beside the **?** in the Library lists all of
  Cue's video lessons.
- Two new ones: **Editing Songs** (8 min), and **Using the AI Tools** (10 min),
  which is also under Settings → AI.
- **Watch on YouTube**, at the foot of the YouTube window, opens YouTube again.

### Editor

- **Double-click or double-tap a chord diagram** to change its shape. The song
  then uses the shape you changed.
- A chord shape you add, change or delete shows at once in a chart with
  **Imbed** on.
- **Replace PDF** is above the sheet on a computer or tablet, not only in a
  menu.

### AI

- **Transposing advice** works on a PDF whose chords Cue can move.
- **Clean up** and **Detect structure** keep the song's first chord over its
  word. It could slide to the start of the line.
- Settings and the manual give the current address for a key,
  platform.claude.com, and how to fill in its form.

## v2.1.14 — 2026-12-19

### Songbook import

- **More books split into songs.** A book with bookmarks, or with links on its
  contents page, no longer says "Can't split". Each song comes in as a chart
  where Cue can read it, and as its own PDF pages where it can't. The list
  marks which is which, and which charts are worth a check.
- **Right titles.** A bookmarked page that is only a picture keeps its own
  name, instead of passing it to the next song.
- **A capo keeps the printed chords.** A page in G that says *capo 2* now comes
  in with the capo set and the G shapes on screen, just as printed. The key is
  the one it sounds in, A. It used to redraw the chords two frets lower.
- Cue reads more ways of writing a capo: *CAPO II*, *Capo on 2fret*, beside the
  artist's name, or on its own line under the chart. One the page calls
  optional is left for you to set.
- A YouTube link printed under a chart is saved with the song.
- Scanned sheet music stays a PDF, instead of coming in as a garbled chart.
- "Get Together - A" and "Annie's Song (C)" are read as a title and a key.
- The Songbook window fits a short screen, such as an iPad on its side.

### Present

- **Key and Capo stay in view.** With the chords open and a long line in the
  song, they could be off the edge of the screen.

## v2.1.13 — 2026-12-16

### Write a song

- **Write a song** is new in the Library's AI menu, and is entirely optional.
  **Known tune** puts new words to a well-known public-domain tune, **New
  song** writes words and chords from what you describe, and **My words**
  adds chords to lyrics you wrote yourself. You choose the key (or let Cue
  choose) and easy or any chords. Cue shows the song first, with its chords
  and any that are harder on your instrument, before you save it to My songs.
- If an answer is cut short or doesn't come back as a song, Cue says which,
  and **Show what came back** shows the reply as it arrived.

### Clean up

- **Strums stay with their chord.** `[A] \\\\ [G] \\` becomes
  `[A]\\\\ [G]\\`, and `[C] ////` becomes `[C]////`.

## v2.1.12 — 2026-12-12

### PDF import

- **Choose where PDFs go.** Every PDF import now asks where the songs go with
  one menu, **Put it in** or **Put them in**: My songs, a book you already
  have, or New book… with its name and shelf. This replaces the tick boxes,
  which were easy to miss and could only make a new book. The same menu
  appears for one PDF, several PDFs picked together, a songbook, and the page
  picker. A songbook still starts on a new book named after its file.

## v2.1.11 — 2026-12-12

### Book import

- **Importing a book again asks first.** When songs you picked are already in
  the book, from the same pages with the same titles, Cue asks whether to skip
  them or add them again, instead of always skipping them.

### Pasted ChordPro

- **Key after the title.** A title such as `{t: Hey Jude [F]}` is read as
  "Hey Jude", with F as the song's key unless a `{key:}` line says otherwise.
  Fill in song details now offers that line for removal, and `.cho` files are
  read the same way.
- **Empty `{c: }` lines are section breaks.** Clean up recognises them even
  when they were copied from a web page with non-breaking spaces. One that sits
  between two verses becomes a blank line, so the verses stay apart.

### Clean up

- **More split words joined.** Everyday words split after a prefix, such as
  re-[Gm]frain, a-[C]fraid and per-[F]form, are joined by Cue itself
  (re[Gm]frain), along with their -s, -ed and -ing forms. A hyphen that can
  change the meaning, as in re-cover or re-sign, is still left to the AI.

## v2.1.10 — 2026-12-12

### Book import

- **Keys in titles.** A book that puts the key in brackets after the title,
  such as Desperado [G] or Hard Days Night [C], A, no longer reads the page as
  more of the song before. Each one starts its own song, and the key moves out
  of the title into the song's key.
- **Cue learns how a book starts its songs.** When nearly every song in a book
  starts the same way, for example with a YouTube link or a row of chord
  names under the title, a page that starts that way becomes a new song even if
  its title is set too small to stand out. Those pages show a small sparkle in
  the page picker, and the report counts them.
- **"Begins like page N."** In the page picker, when you make a page a New
  song that Cue had as Same song, Cue looks for other pages that start the
  same way and offers to make them new songs too. Nothing changes unless you
  tap New song too.
- **Chord diagrams stay out of the charts.** In books that print a chord
  diagram for each chord, the diagrams' names and finger numbers no longer end
  up in the chart, as lines like "Am C" and "21 1 1" or stuck to the end of a
  lyric ("pleasure3"). Many of those songs now get their artist too.
- **Better suggested titles in the page picker.** A Same song page's first line
  is only suggested as its title when it reads like one, so a note such as
  "Key change" or "Spoken:" is not.

### Recommend a set

- **Clear all for Keys and Genres.** A Clear all link beside each heading
  unticks them all at once.

## v2.1.9 — 2026-12-11

### Editor

- **Clean up keeps real hyphens.** A word that is really spelled with a
  hyphen keeps it when a chord sits at the hyphen: well-[C]known,
  twenty-[G]one, merry-go-[C]round, a-[C]changin'. A hyphen put in only for
  reading still goes: be-[C]hind, a-[G7]way, master-[C]mind, lone-[C]ly. Cue
  decides when it can be sure: from how the song spells the word elsewhere, a
  known hyphenated word, or a piece that can't be a word on its own. The AI
  judges the rest, and if it joins a word Cue knows is hyphenated, Cue puts
  the hyphen back.
- **No space after an opening quote.** "[F] What now came out as " [F]What;
  it is now "[F]What.

## v2.1.8 — 2026-12-10

### Editor

- **Clean up formatting puts chords back on their words.** Bracket charts
  loosened for easier reading, such as back[C] home or Cali-[C]fornia, put
  the chord on a space or a hyphen, so over the lyrics it landed in the wrong
  place. Clean up now tightens them to back [C]home and Cali[C]fornia. Cue does
  this itself before the AI sees the chart. Everything else Clean up does is
  unchanged.
- **Section labels in brackets aren't chords.** [Chorus], [Bridge], [Coda]
  and the like no longer show a chord tile in the chord panel, and
  transposing leaves them alone instead of turning [Chorus] into [Dhorus].

## v2.1.7 — 2026-12-10

### Recommend a set

- **A theme.** Say what the set is about in your own words, at the top of the
  window: love songs, westerns, Christmas, the Beatles. The AI chooses only
  songs that fit it.
- **Difficulty sliders.** Easy, Medium and Harder are replaced by two sliders,
  Most chord shapes and Most hard chords, starting from your playing level.
  The match count changes as you slide. Cue counts the different chord
  shapes you actually play, so C and C/G count as one, and it now reads
  charts with the chords above the words as well as bracket charts.
- **Allow transposing.** A song that's too hard as written can come in at a
  key where it fits, shown as, say, Bb → C · up 2. Your songs aren't changed.
- **Keys for songs with none.** A song with no key set gets one worked out
  from its title or its chords, marked "est.", so a big book like Jim's
  Ukulele Songbook has keys to choose from. A key ticked for another list no
  longer hides everything.
- **Strike songs off.** Each song in the answer has a ✕. The AI sends a few
  spares with the set, so the next one takes the struck song's place at once,
  and Find more fills the set again when the spares run out. Struck songs
  stay out until you close the window.

## v2.1.6 — 2026-12-10

### Library

- **Recommend a set.** A new item in the Library's AI menu picks a set from
  the songs you're looking at, in My songs or a book. Choose how many songs,
  which keys, how hard (Easy, Medium or Harder) and which genres. Cue sorts
  out the keys and difficulty itself, rating each chart from its chords on
  your instrument, and the AI chooses from what's left by genre and for a set
  with a good mix. The picks are ticked at the top of your Library, ready for
  Add to… → Set… or Book…, and you can tick or untick others first.

## v2.1.5 — 2026-12-08

### Library

- **Searching By Artist finds artists.** With the Library sorted By Artist,
  the search bar now narrows the list of artist names, each with its song
  count, and you tap one to see their songs. It used to swap the artist list
  for a list of songs, mixing in any song whose title matched. Searching by
  title is still there under A–Z.

### Videos

- **Re-recorded videos.** Getting Started and Playing from a Shared Set link
  to their re-recorded versions, and two new videos are linked: how to bring
  songs in (from the empty Library and the manual's Importing Songs) and how
  books work (from the foot of the Library's switch and the manual).

## v2.1.4 — 2026-12-05

### Following the leader

- **Tablets of different shapes stay together.** An iPad shows more lines
  than most other tablets, so a follower on a shorter screen used to stop
  short of the end of a song, with the last lines out of reach unless they
  made the text smaller. Now each follower goes the same share of the way
  through the song as the leader: when the leader reaches the end, so does
  everyone. The leader's tablet needs this version too.
- **A song that fits on the leader's screen** is never scrolled, so a
  follower who can't see all of it may now scroll it with a finger, still
  following. The leader's next move brings them back. Any other time a touch
  still doesn't move a follower's page.

### Shared sets

- **Watch how to play from a shared set.** The landing screen of a shared
  link, and the manual's sections on shared sets and leading the band, link
  to a 4-minute video.

### Importing

- **A song file with no title line** (a plain text file of chords and words)
  is named after its file, instead of coming in untitled.
- The songbook report says "1 has no chords and is left unticked", not
  "1 have no chords and are left unticked".

## v2.1.3 — 2026-12-04

### Learning Cue

- **A getting-started video.** A 6½-minute narrated tour with captions, for
  people new to Cue: finding songs, adding your own, building a set, and
  playing it in Present mode. Open it from the **Watch the getting-started
  video** button in the Get Cue window (tap the Cue name at the top), or from
  the first page of the manual. It plays on YouTube, so it needs internet.

### The manual

- **New sections in the Overview:** what Cue runs on (the browser each device
  needs, and what to do when one is too old), what to do when Cue can't
  start, and how Cue keeps your library.

## v2.1.2 — 2026-12-02

### Starting Cue

- **Cue opens with no internet.** Cue now keeps all of its own code on the
  device when it installs or updates. Before, it could open to a white screen
  offline after only one visit, or after an update had downloaded but
  **Update Cue** wasn't tapped. Each device needs one launch with internet
  after this update.
- **A message instead of a white screen.** When Cue can't start, it says why:
  - **This iPad can't run Cue yet** — the device's software is too old
    (Cue needs iOS/iPadOS 16.4, Chrome or Edge 111, Firefox 114, or newer),
    with what to do for an iPad, iPhone, Android phone, Mac or Windows PC.
  - **Cue didn't start**, **Cue is taking a long time to start** and **Cue
    stopped**, each with a Reload button. A grey line names the device and
    Cue's version, for a screenshot.
- **To see a message on a device that doesn't need it**, add `?cue-try=old`
  (or `failed`, `slow`, `stopped`) to Cue's address.

### Your library

- **Cue asks the browser to keep your library.** Songs, sets and ink live in
  the browser, and a browser may clear a site that never asked when space
  runs short. If it won't agree, Settings → Data & Account says so and
  suggests a Backup.
  `?cue-try=cleared` shows that warning.

## v2.1.1 — 2026-12-01

### Band sync

- **Band sync connects on the live site.** In 2.1.0 the leader stayed on
  "Leading · connecting…" and followers never saw Follow: Cue's connection
  key had a stray line break that the live channel couldn't accept. Nothing
  else was affected.

## v2.1.0 — 2026-12-01

### Band sync

- **The band follows the leader.** One person presents the set and taps
  **Lead** in Tools; everyone who opened the set's shared link can tap
  **Follow** and their tablet moves with the leader's: the same song, the same
  key, the same line, or the same page of a PDF in Full Page. Following
  ignores fingers, ◀ / ▶, pedals and auto-scroll, so a bump on stage can't
  throw anyone out. A small, faded **Unfollow** / **Follow** button at the top
  is the only switch, and lights up when a follower tries to move the song.
- **Only the set's owner can lead.** Leading needs you signed in, and the set
  published and shared. Followers need no account.
- **The leader sees who's following.** The label at the top reads
  **Leading · 3 following**. A tablet that goes to sleep drops off the count
  rather than being counted twice when it wakes.

### PDF songs

- **PDF songs change key.** Set the song's Key and use Transpose: Cue covers
  the chords printed on the page and writes them again in the new key, in the
  preview and in Present. It reads rows of chords, chords in brackets, rows
  that start with a label such as "V1:", and pages whose fonts hide their
  letters. Printed chord diagrams are hidden and the chord panel shows the new
  key's shapes; a page with only diagrams gets Cue's own diagrams drawn in.
  A scanned page has no text to read and stays in its printed key.
- **The capo works on PDFs.** The page is drawn in the shapes you finger,
  spelled for that key (E♭ and B♭ rather than D♯ and A♯), and Present shows
  **Capo 2** at the top of the page.

## v2.0.14 — 2026-11-24

### Present

- **A dial or wrench opens the control panel.** The top half of the small blue
  button shows the dial when it will open the controls and the wrench when it
  will open the tools, instead of an arrow.
- **Easier to close the panel.** Its closing arrow is larger, with a bigger area
  to tap, and points up, the way the panel shrinks.

## v2.0.13 — 2026-11-24

### Present

- **Scroll and pause from the small blue button.** When the control panel
  shrinks, the blue button now has two halves: the arrow on top opens the panel,
  and ↓ / ❚❚ below it starts and pauses auto-scroll in one tap. If you're used
  to tapping the blue button to open the panel, tap the arrow now. On a Full
  Page song, or with pedal paging set to Screen, it is the single round button
  it was before.

## v2.0.12 — 2026-11-23

### Sharing

- **A house takes you to your Library.** The arrow at the top left of a shared
  set is now a house, since it goes to your Library rather than back to where
  you came from. It still asks first if you haven't bookmarked the set or copied
  anything from it.

## v2.0.11 — 2026-11-22

### Present

- **Move the song with a finger while the pedal pages it.** With pedal paging
  set to Screen, you can drag a text song to bring a verse into view, and the
  next pedal press pages on from wherever you left it. Touching the song while
  it glides stops it where it is. Full Page PDF songs still turn a page at a time.

## v2.0.10 — 2026-11-17

### Editor

- **Delete works on shapes the AI just added.** A chord shape from Add missing
  chord shapes or Other ways to play it now disappears as soon as you press its
  ✕. Before, it went from your library but stayed on screen until you left the
  editor. Editing one no longer leaves the old shape showing beside the new.

### Library

- **Easier to see in Dark mode.** Export, Add to… and Delete in the Library and
  Sets columns are no longer nearly invisible before anything is ticked.

## v2.0.9 — 2026-11-16

### Songbooks

- **The back of a book is left out.** When Cue can't split a songbook and
  you pick its songs page by page, the pages after the last song — thanks,
  a page about the author, notes, a chord chart, and pictures among them —
  now start left out, as the contents and cover already did.

### Settings

- **Support card.** It now says Cue is free to use, and asks you to help
  support Cue's development and tell us how to make it better.

## v2.0.8 — 2026-11-14

### Windows

- **The round ✕ in more windows.** Add to Set, Merge into a set, and every
  step of Pull a set from the cloud now close with the round ✕ in the
  corner, like Cue's other windows. The Cancel, Done or Close at the bottom
  is gone.

## v2.0.7 — 2026-11-13

### Library

- **Add to Book says what it does.** The button reads **Add** for a book you
  already have, **Create book** for a new one, and **Move** when you take the
  songs out of where they were. It used to say Copy, but nothing is copied:
  it's one song in each place.

### Windows

- **One way out.** A window with the round ✕ no longer has a Cancel, Close
  or Done beside it that did the same thing: Add to Book, Scan QR code, Fill
  in details, Add missing chord shapes, Other ways to play it, Suggested set
  order and Estimated set time.

## v2.0.6 — 2026-11-13

### Chords

- **dim7 chords have diagrams** on ukulele, baritone and guitar, for every
  root. Before, Cue had none and asked the AI, which could get them wrong.
- **Four dim shapes fixed.** Ukulele Fdim and F#dim/Gbdim, and baritone Cdim
  and C#dim/Dbdim, didn't contain their own root note.
- **AI chord shapes are checked before you see them.** Cue works out the
  notes a shape plays and compares them with the chord's name. A shape with a
  wrong note is dropped, so an F can't be offered for a Gbdim7.

### Fixes

- **Menus work with Siri on, everywhere.** No button, menu or checkbox label
  can be highlighted any more, so Siri's bubble can't cover a menu — the
  Library's My songs / shelves / books menu was the one still doing it.

## v2.0.5 — 2026-11-12

### Add to…

- **One Add to… button in the Library** instead of Add to Set and Add to
  Book side by side. Its menu has Set… and Book…, and the toolbar fits on an
  iPad with songs ticked.
- **Sets have an Add to… button too,** in place of Merge. Both choices copy;
  the ticked sets are never changed or deleted.
  - **Set…** merges one ticked set into another. Like Add to Set, you can
    name a new set and Create it, or search your sets and pick one. Cue shows
    how many songs it adds and skips before you merge.
  - **Book…** copies the songs of one set or several into a book. From one
    set, it suggests a new book with the set's name.
- **Delete in a book's list takes songs out of that book.** A song that's
  also in My songs or another book stays there; one that's only in this book
  is deleted, and the window says which.

## v2.0.4 — 2026-11-12

### Add to Book

- **A new Add to Book button** next to Add to Set. Tick songs in My songs or
  in a book, and put them in a book you have or a new one, on a shelf if you
  like. Ticked in a book, they can go into My songs too.
- **Copy to start with.** The songs stay where they were and are in the book
  as well. It's still one song in both places, so an edit shows in each.
- **A song can be in several books** at once.
- **Remove them from…** turns Copy into Move: the songs leave the list they
  were ticked in. A song in one of your sets always stays in My songs.
- **Nothing is deleted or duplicated,** and it doesn't count as an edit, so a
  published set doesn't show SEND CHANGES.
- **Deleting a book** keeps a song that's also in another book, in that one.

### Fixes

- **PDF export prints each song in its own Format.** An Inline song prints
  with its chords in brackets, as in Preview and Present.
- **The ⋮ menus in the Library lists work with Siri on.** The rows can't be
  highlighted any more, so Siri's bubble no longer covers the menu.

## v2.0.3 — 2026-11-10

### Copying a shared set

- **Choose where the songs go first.** The Copy list starts with **Copy into**:
  My songs, one of your books, or a new book (with a shelf if you like). It
  starts at the book you copied this set into before, and you can always
  change it.
- **Only that place counts.** Each song is compared only with the songs
  already in the place you chose, so copying into a new book copies the whole
  set.
- **The same symbols as the set.** **+** is not there yet (Copy or Leave it),
  **=** is the same as yours, and **≠** means yours differs (Replace mine or
  Keep mine). Replace mine keeps your title and ink.
- **Copy all works.** It copies every new song and replaces every older copy
  you haven't changed. It never replaces a song you changed or one of your own.
- **No more "second song".** It's gone from the Copy list and the version
  picker. To keep both versions, copy into a book.
- **The set uses what you just copied,** so copying a set again into a new
  book doesn't leave you with questions about the old copies.

## v2.0.2 — 2026-11-10

### Shared sets

- **A simpler row for each song.** The left box is your copy on this device:
  **+** copies the song into My songs or a book, **=** means your copy matches
  the share, **≠** means it differs, and **?** means there's a choice to make.
  The TV in the middle points left to play yours or right to play the shared
  one. Tap it to switch. The cloud on the right is the shared version, with no
  arrow.
- **Only your versions in the picker.** Tap the left box to choose which of
  your copies plays. The shared version is chosen with the TV instead.
- **A newer shared version asks first.** When the share has changed since you
  copied a song, the box shows a blue **?**. You can copy it over yours, copy
  it as a second song, or keep using yours. If you have several untouched
  copies, **Replace all** updates them in one go.
- **Put the shared version back.** If you changed your copy, tap **≠** to copy
  the shared version over it. Your copy keeps its title, book and ink.
- **Your own set on another device.** After you change and republish one of
  your sets, another device now offers to replace its older songs with the
  newer ones.
- **One Copy button.** The button above the songs always says Copy and opens
  the list, where you choose song by song. It no longer changes to Update, so
  it can't be mistaken for Update Cue.
- **Edit and Full Page in Present.** When a song plays your copy, Present
  offers Edit and Full Page as well as ink. The shared version stays read-only.

## v2.0.1 — 2026-11-09

### Songbook import

- **Going to the picker and back keeps your choices.** The book's name, its
  shelf, the new set and the search follow you between the first screen and
  the page picker, both ways. Each screen keeps its own ticks or page marks,
  just as you left them.
- **Both screens count the same songs.** The picker finds a song by its title
  or artist the same way the first screen does, so "The Beatles" in Jim's
  songbook gives 120 on both (it was 120, then 122). Songs that only mention it
  in their words show after the rest, under Not counted, and Just these leaves
  them out.

## v2.0.0 (Cue²) — 2026-11-08

**Before you update:** make a backup on each device. The update changes how your
library is stored, and an older Cue can't open it afterwards. If you plan to
delete and reinstall Cue, for example to get the new icon, make another backup in
2.0 first. Only a 2.0 backup includes your ink and your Shared with me list.
Settings and your sign-in aren't in any backup.

### Bring in whole songbooks

- **Import a PDF songbook.** Cue splits a book into separate songs, using its
  bookmarks or the titles on its pages. Before anything is added, a report says
  what it found, how the songs will come in, and whether the split looks right.
  You can tick or untick each song, fix any title, and search the list to find
  one song. Just these ticks only the songs found, so Import brings in only them.
- **Pick the songs yourself.** When a book can't be split, or the split needs
  fixing, go through it page by page. Mark each page New song, Same song or Leave
  out, and Cue moves on to the next page. You can also read each page large. For
  one song from a big book, search for it by title or lyrics and tap Just this
  song. It comes in with all its pages, and every other page is left out. The
  search is for the exact words you type, in order. It shows each song it finds
  whole, and read large, the arrows go through those songs. Leave a song out
  and its other pages go with it. A search started on the first screen carries
  into the picker, so you go straight to the song.
- **Chart or PDF, your choice.** Songs Cue can read become charts you can edit
  and transpose. The rest stay as PDFs, exactly as printed. Tap the mark on a
  song to switch it, or tick one box to make every song its own PDF.
- **Cue says how well a book reads.** The report counts the song pages it can
  read, not counting covers and contents. If a book reads badly, its songs start
  as PDFs. If many pages need checking, it suggests making them all PDFs. A
  yellow Check mark shows a chart worth looking over, where chords above the
  lyrics may be out of place.
- **Chords above the lyrics.** Cue now reads these charts as well as ones with
  chords in brackets, including songs set in two columns and songs with little
  chord diagrams drawn over the words. In a book like this, the report can't
  tell where each song starts, so you mark that in the picker.
  Pages Cue can't read stay as PDFs.
- **Songs printed from websites.** Cue now copes with an intro written in bars,
  the date and web address a browser adds to the page, and chords marked to
  repeat. If a PDF has the song twice, for example once with chord diagrams and
  once with chord names, you choose which copy to keep.
- **Capo and YouTube link.** Cue picks these up from the lines above the first
  chord and fills in those fields. A capo changes the chords Cue draws, so clear
  the field if you want the shapes as printed.
- **Several PDFs at once.** Sheets come in together as one list, each marked
  Chart or PDF. Books get their own report in turn. Cue says which file it's on,
  and you can skip one or stop.

### Keep your library organized

- **Books and shelves.** Songs can live in books, and books can sit on shelves,
  such as "Club" or "Christmas". You can rename or merge books, and a single PDF
  song can go into a new book or one you already have. Exports are named after
  the book.
- **Take songs from a book a few at a time.** Songs imported into a book with the
  same name join it, so you never get two books of that name. A song already in
  the book isn't added twice.
- **My songs.** A song from a book joins My songs when you add it to a set, ink
  it or choose Add to My songs. Editing it doesn't. It's one song seen in both
  places, not a copy.
- **Deleting a book.** Songs you've used stay in My songs, and the others are
  deleted. Cue tells you how many of each before you confirm. Removing a shelf
  deletes no songs.
- **Friends' songs in their own book.** A set or songs file from someone else,
  or a set copied from a share, can go into a book of its own, so it stays out
  of My songs until you use it. Songs added to that share later join the same
  book.
- **Double-click to open.** A song opens in Edit from the Library, and in Present
  from a set.
- **Big libraries stay quick,** even with thousands of songs.

### Sharing

- **A clearer Share window.** Each song has three symbols: what's on this device,
  what plays, and what's in the share. Amber is yours, blue is theirs, and a key
  explains them.
- **Choose which version plays.** If your copy differs from the share, pick from
  any of your versions, with a small picture of each that shows your ink. Songs
  with the same title are offered too, but Cue never assumes they're the same
  song.
- **Get the newer version.** A blue cloud with a down arrow means the share has
  a newer version. Tap it to get it, or to choose if you both changed the song.
  Your ink stays, and songs you made yourself are never touched.
- **Copy a shared set into a book,** with the set made for you. Songs copied into
  a book keep their own titles, with no "(2)" added.

### Editing and ink

- **Ink always shows in Preview,** on text and PDF songs. The Ink button is gone,
  and Clear ink stays.
- **Rotate PDF songs.** Turn a whole song or single pages a quarter turn at a
  time, for sheets that are sideways, upside down or a mix of both.
- **Links in PDFs work.** Tap a YouTube link, lesson or website in a PDF song
  to open it in Safari. A contents page that jumps to a song now jumps there,
  in the preview and in Present. A faint tint shows each link. A tap on a
  Full Page song still turns the page anywhere off a link, and while you draw,
  the pen gets the page.
- **Smaller songs from books with links.** A song cut from a book used to bring
  along the pages its links pointed to. One song from Jim's songbook took
  1.8 MB, and now takes 280 KB. It keeps its web links.
- **Steadier Tap button.** It no longer changes size while you tap a tempo, so
  you won't hit Play by mistake.

### Present

- **Songs with no chords** keep the chord panel closed, unless you press C on
  that song.
- **Previous on Full Page songs.** A new setting under Pedal paging chooses
  whether it goes to the top of the song before, which is the default, or to its
  last page.
- **Next and Previous work from the editor.** Starting Present there now brings
  the rest of the list with it. Next also waits for a PDF to open, so it no
  longer skips part of a song.
- **Going between Edit and Present keeps your changes.** Edits you hadn't
  saved still show as unsaved when you come back from Present, and Revert still
  takes them back. The Full Page switch and Save speed in Present now show in the
  editor, and saving there no longer undoes them.

### Also new

- **New Cue² icon,** with a 2 inside the C. An installed copy keeps its old icon
  until you add it to your home screen again.
- **Support and suggestions.** Find these at the bottom of Settings, with QR
  codes.
- **Fuller backups.** Full backups now include your ink and your Shared with me
  list.
- **PDFs stay safe in Safari.** Cue now stores PDFs in a way Safari keeps, and
  rewrites older ones the first time 2.0 opens.
- **Safer updates.** If Cue is open in another tab, it tells you why it's waiting.
  A file from a newer Cue is refused with a request to update, so nothing is
  lost on import.
- **PDF exports** print a page song as its own pages.
- **Updated manual,** covering books and shelves, importing PDFs and the share
  symbols.

## v1.9.28 — 2026-10-29

### Updates

- **"Update Cue" only appears for a real update.** On a Mac, Safari kept
  showing the button again after you'd updated, with nothing new to install.
  Cue now checks that the waiting copy really is a newer release before
  asking.

### Library

- **An artist's songs are listed A–Z.** Sorted by artist or key, the songs
  within one artist used to come out in no particular order.
- **Edit brings you back where you were.** Coming back from the editor
  returns the song list (and the artist list) to the same scroll position,
  including the "No artist" group.

### Present

- **The strip beside the lyrics scrolls the sheet.** On a wide screen, the
  space between the lyrics and the chord panel now scrolls too. Pedal paging
  still locks it, as before.

### Editor

- **Blank tab** in the &Omega; menu drops an empty tab at the cursor, one line
  per string of your instrument, with the cursor on the top string.
- **Clean up never drops a chord.** A tidy-up reply whose chords differ from
  the chart's is refused and names the chord that went missing.

## v1.9.27 — 2026-10-25

### Sharing

- **A Share button beside Copy** in the Share set, Pass this set on and Get
  Cue windows. It opens the device's own share sheet &mdash; AirDrop,
  Messages, Mail &mdash; so a link is one tap to send. Shown on iPhone, iPad,
  Android and Mac Safari.
- **A refused share now says so.** If the browser won't share a .json file
  (Chrome on a Mac refuses them), Cue tells you, says where it saved the file
  instead, and suggests attaching it to an email yourself. It used to save the
  file without a word.
- The faint arrow on **Shared with me** rows is gone; it was never a button.

### Chord lines

- **A note after any chord, not only at the end.** A chord line like
  `G (Riff)         G (Riff)` &mdash; a parenthesised note after each chord
  &mdash; used to be read as lyrics. Notes can now follow any chord on the
  line. Leave a space before the opening parenthesis.

## v1.9.26 — 2026-10-23

### Getting Cue and sets to other people

- **Get Cue.** Tap the **Cue** title at the top-left of the Library &mdash; the
  small QR mark beside it is the hint. It shows the link to Cue itself, with no
  set attached, as a link to copy and a QR code to scan, plus how to add Cue as
  an app on an iPhone, iPad, Mac, Android or Windows device. For the person
  who asks to try it, so they end up with Cue on their Home Screen or Dock
  instead of in a browser tab.
- **Pass on a set someone shared with you.** The icon on a **Shared with me**
  row now opens a window with the set's link, **Copy**, and a QR code. It
  used to copy the link straight away, which was no help for handing it to
  someone in the room.
- **Scan a set into Cue.** A scan button now sits beside **Paste a share
  link**. It opens the camera inside Cue, reads a set's QR code, and adds the
  set to **Shared with me**. Use it instead of the device's own camera app:
  on an iPhone or iPad that opens the link in Safari, which keeps a separate
  library from the Cue app. A code that isn't a Cue set is named and ignored.
  The first time, the device asks to allow the camera.
- **Copy image** under every QR code puts the code on the clipboard as a
  picture, to paste into a message. **Save as PDF** is still there for a
  printed sheet.
- The page a share link opens in a browser now says where to paste the code
  in Cue, mentions the scan button for next time, and has **Don't have Cue
  yet?** with the install steps.

### Present

- **The count-in sound comes back after the iPad is plugged into a TV.**
  Plugging in or unplugging an HDMI adapter left the count-in silent until Cue
  was closed, while the button kept flashing. Each press now checks the sound
  is really working and restarts it if not.

## v1.9.25 — 2026-10-21

### Present

- **The floating panel can be smaller.** Present settings has a new
  **Panel size**: **Full** or **80%**. At 80% the controls and tools panel
  takes about a fifth less room over the song, and its buttons are still big
  enough to hit reliably mid-song &mdash; that is why 80% is as small as it
  goes. The collapsed blue pill stays full size so it is easy to find. The
  setting belongs to the device you set it on, so the iPad can be at 80% while
  the phone stays at Full.

### Songs

- **Fill in song details fits an iPad.** With **Read the chart** chosen, the
  window had grown taller than the screen, pushing its title off the top and
  **Check 8 details** off the bottom &mdash; and reaching for that button
  closed the window. It now stays within the screen with the list scrolling
  between a fixed top and bottom, a tap outside no longer closes it, and the
  explanations are shorter.

## v1.9.24 — 2026-10-20

### Chords

- **Ten chord shapes were wrong, and are now right.** Eight baritone
  **7&#9839;5** shapes &mdash; C, D, E, F, G, A, B&#9837; and B &mdash; had no
  7th in them at all. A dominant 7&#9839;5 without its 7th is just an augmented
  triad, so those eight were drawing the wrong chord under the right name. The
  ukulele **D9** and baritone **A9** had the same trouble the other way: both
  sat on a shape with no 9th in it, which sounds a plain dominant 7th.

  All ten were re-derived from the notes rather than guessed, and every shape
  Cue ships now contains the note it is named after. The baritone ones are
  correct on paper but have not had a hand on them &mdash; if one feels wrong,
  say so and it can be re-picked.

## v1.9.23 — 2026-10-20

### Songs

- **A PDF can give up its chord chart.** **Load PDF** now looks inside the file
  first. If what it finds is a chart written in brackets — `[C] No one to
  [C#dim7] talk with` — it offers you a choice, and shows the first few lines
  it found so you're not choosing blind:

  **Load as text** takes the chart *out* of the PDF and makes it an ordinary
  song. You can transpose it, switch its chord format, put a capo on it,
  Condense it, and ink lands on the words instead of on a picture. Cue puts
  back the blank lines between verses — a PDF records where each line sits, not
  that a verse ended — and then opens **Fill in song details** so the title,
  artist and YouTube link can go in and the page's headers and footers can come
  out. Songbook pages often carry their own video link, and that one is read
  straight out of the file without asking the AI anything.

  **Keep it as a page** is exactly what Load PDF has always done.

  The offer only appears when there's really a choice: the PDF has text in it,
  that text is a bracket chart, and the editor is empty so nothing of yours can
  be stranded. A **scanned** PDF — a photo or a screenshot saved as a PDF — has
  no text in it at all and is simply loaded as a page, as before. So is
  anything over **12 pages**, on the grounds that a songbook is not a song.

  Nothing in your chart is rewritten on the way in: every line that survives is
  the line that was in the PDF, character for character. The AI is asked only
  which lines are page furniture and what the song is called.

## v1.9.22 — 2026-10-20

### Sets

- **Merge two sets.** Check exactly two sets and tap **Merge**. Cue asks which
  one you want to *keep*; that set survives, holding on to its songs, their
  order, its name — you can change it there if you like — and, if it was
  published, its **share link**. The other set's songs go on the end, except
  any that are already there, which are skipped rather than added twice and
  stay where they were.

  **Nothing is deleted.** The other set is still there afterwards, unchanged,
  and no song leaves your library. If one of the two is published, that's the
  one offered to keep, because the share link belongs to the set rather than to
  its name. The dialog says how many songs will be added and how many skipped
  before you commit, and reminds you that a published set needs **Send changes**
  before anyone holding the link sees the new version.

  To merge three sets, merge two and then merge the result with the third.

### Appearance

- **Text size now runs 80% to 125%**, instead of 90% to 150%. 150% made the app
  awkward rather than just large, and 80% is there for an iPad where you'd
  rather give the room to the song. If you were on 150%, you'll find yourself
  back at 100%.

- **Fixed: the song details row came apart at the bigger text sizes.** Artist
  and the YouTube box grew with the text while Key, Capo, the time signature
  and Full Page stayed the size they were — by half an inch at 150%. They now
  all grow together, which is a good part of why the large sizes felt broken
  rather than merely big. The editor's character ruler had the same fault.

## v1.9.21 — 2026-10-20

### Editor

- **Text / Preview / Chords has moved to the bottom.** On a portrait phone the
  selector used to take a full-width row of its own just below the toolbar.
  It now floats at the bottom as a pill, the same way **Library / Sets /
  Setlist** does, and gives that row back to the song. It sits *over* the
  panel, so the words keep running to the bottom of the screen, and there's
  room to scroll the last line out from under it.

  When the keyboard is up it lifts to sit just above it, so you can still
  switch panes in the middle of typing — which the old row let you do, and a
  pill parked at the bottom edge would have taken away.

- **The song details line up with the Library.** Artist, Key, Capo, Tempo,
  Duration, Full Page and the YouTube box are each a little shorter, matching
  the height of the search and sort controls on the Library screen rather than
  standing a touch taller than them. The **time signature** was a pixel shorter
  than everything beside it and now matches too.

## v1.9.20 — 2026-10-20

Nothing changes on screen in this one. It exists so each device can show you
that it is up to date: the number under the **Cue** title now reads 1.9.20.

Behind it, a rename that the linter had been complaining about, and a single
`npm test` that runs all twenty of Cue's check suites — 1,183 checks — instead
of needing each one started by name.

## v1.9.19 — 2026-10-19

### Appearance

- **Text size.** Settings → Appearance now offers 90, 100, 110, 125 or 150%.
  It scales Cue's own text — song lists, menus, forms and the editor's text
  pane — and the spacing around it grows too, so the layout reflows rather than
  simply magnifying. Mainly for an iPad, where an installed app has no
  pinch-zoom or **aA** menu the way Safari does. The **song chart** is
  deliberately not scaled, in the Preview or in Present: Present has its own
  **A−** / **A+**, and keeping the chart fixed is what keeps ink annotations on
  the words they were drawn over. Stays on the device you set it on.

- **Three columns in portrait, on a tablet.** Portrait has always collapsed the
  Library to one panel at a time with a selector. On an iPad that's now your
  choice — Settings → Appearance. It fits, but reads tighter, which is why it
  still collapses by default. Phones aren't offered it. Landscape is unaffected
  either way.

### Fixes

- **A chord can no longer break a styling marker.** On a coloured or bold line,
  a chord whose column fell inside the closing marker split it — so `{/c}`
  printed in the Preview and the colour never closed, running to the end of the
  line. Chords now snap past a marker rather than through it. A chord that
  wasn't in trouble doesn't move.

## v1.9.18 — 2026-10-18

### Songs

- **Capo.** A new field beside **Key** in the editor, 1&ndash;12 or none. A capo
  changes what you *finger*, not what you *sound*: a song in D with a capo on 2
  is fingered in C and still sounds in D — so **Key stays D** and only the
  chords drawn come down, one semitone per fret. That holds everywhere they're
  drawn: the preview, Present, the PDF, and the chord diagrams, which show the
  shapes you actually finger. It's the opposite of **Transpose**, which changes
  what you sound; set both and they stack.

- **The capo is shown beside the key in Present and on the PDF.** A chart drawn
  for a capo you haven't put on is the wrong song in the wrong key, so it isn't
  hidden away. The printed key still reads as the key the song *sounds* in.

- **A capo in a pasted chart is read for free.** *Fill in song details* →
  **Read the chart** finds `{capo: 3}` and plain words alike — *capo 3*,
  *Capo: 2nd fret*, *capo on 4*, *capo 7th fret* — wherever they sit, including
  on the end of a link line. The line itself is left in place, since it usually
  carries a note worth keeping. Capo is the one field only reading can fill:
  it's absent under *Look it up*, because what capo a recording used isn't a
  fact about the song.

## v1.9.17 — 2026-10-17

### Fixes

- **Read the chart can actually be selected.** The switch added in v1.9.16 was
  wired wrong: the thumb slid across when you tapped it and the setting never
  changed, so *Fill in song details* always searched the web. It works now.

- **"Intro: [Am] [Em7] [G] [Am]" is a heading with a chord run, not a lyric.**
  The label counted as the line's words, so switching to Over-lyrics laid eight
  chord names above the six characters of *Intro:* and the chart read as though
  the intro were sung. A label followed by nothing but chords now becomes the
  two lines it is. A line with real words after a chord — *Baby: [C]I love
  you* — is untouched, and so is one with no chords at all.

- **A chord-only line now survives switching format, exactly as written.** On a
  line with no words, the space between two chords in Inline is the space
  between them in Over-lyrics, and the same in reverse — so `[Am] [Em7]` stays
  `[Am] [Em7]` however many times you switch, and `Am6    D6  D7` keeps its
  spacing. Previously each switch re-spent the width of every chord name and
  the line crept wider. On an intro or a turnaround that spacing is the
  notation, so it's now carried across untouched.

## v1.9.16 — 2026-10-16

### Songs

- **Fill in song details can read the chart instead of searching the web.** The
  first step now offers **Look it up** or **Read the chart**. Reading searches
  for nothing: it takes what the text in front of it already says — the title
  and artist above a chart you pasted, a video link among the words, the key
  from the chords — and leaves a field empty when the text doesn't say. It's
  the one to use straight after pasting a song in, it costs a tiny fraction of
  a look-up, and it can't be wrong about a fact that's written on the page.

- **It also offers to take those lines out of the song.** A title, an artist, a
  link or a line of website clutter left in the chart gets sung, printed and
  presented as though it were a lyric. The lines are listed for you to see
  before anything happens, and the offer is separate from the fields — applying
  a suggestion never edits your chart. Cue finds each line itself and refuses
  any it can't match, or that has chords in it. Capo notes, section labels and
  performance notes count as part of the song and are left alone.

- **ChordPro costs nothing to read.** Where a pasted song states its own
  details — `{t: …}`, `{artist: …}`, `{key: …}`, a link on its own line — Cue
  reads them directly and only asks the AI about whatever is left. A paste
  that's proper ChordPro sends no request at all.

### Fixes

- **`{t: …}` now sets the title on import.** Cue understood the long directive
  names only, so `{t: …}` — the form most ChordPro files use — left the title
  blank *and* left the directive sitting in the song, to be printed and
  presented as a lyric. Both spellings of every directive are now understood,
  for pasted songs and imported `.cho`/`.txt` files alike.

- **A video link in an imported file goes to the video field.** A link on its
  own line — including one wrapped in the anchor tag a browser copies along
  with it — is now lifted into the song's YouTube field instead of staying in
  the chart. A link mentioned inside a lyric is read but the line is left
  whole.

- **A bad time signature in an imported file arrives unset** rather than
  silently becoming 4/4.

## v1.9.15 — 2026-10-15

### Songs

- **Find/Replace: the Ω palette now types where your cursor is.** A special
  character picked from the palette went into the *song* even when the cursor
  was in Find or Replace — so the one thing you couldn't search for was a
  character you couldn't type, and trying left the character in your lyrics.
  It now inserts wherever you actually are.

- **The Find/Replace bar fits on one line.** The two boxes were a fixed width
  and pushed **Replace all** onto a line of its own. They're a little smaller
  now, and give up width as the row gets tight, while the buttons hold theirs.

- **A song's details are checked before they're stored.** A song could end up
  with its duration in the time-signature field, and once that happened it
  survived every export and import — the picker even offered it back as though
  it were a real signature. Time signature, duration, tempo and the video link
  are now validated wherever a song is saved: a value that is plainly not what
  its field is for is cleared rather than kept. Nothing is ever filled in for
  you, and an empty field stays empty. A song that already has a bad value is
  corrected the next time you save it.

### AI

- **A tap outside no longer loses your results.** The backdrop behind an AI
  dialog stopped cancelling a request mid-flight in the last release; now it
  doesn't dismiss the *results* either. Once suggestions are on screen they're
  the thing the search was for. **Cancel** and the **X** are the way out.

- **A long title no longer hides the suggestion.** In *Fill in song details* the
  row showed `current → suggested` on one line, and a long title ran out of
  width — cutting off the suggestion you were being asked to accept. The
  suggestion is now shown whole, however long; it's the current value that
  shortens, since you already know it.

## v1.9.14 — 2026-10-11

### AI

- **An AI run now shows how long it has been going.** *Fill in song details*
  buys up to four web searches inside one request, and the gap between asking
  and the results landing can run past a minute with nothing to report — so the
  progress bar sat still while the thing was working, which looks exactly like a
  hang. A quiet elapsed count now sits beside the label after five seconds. It
  says the wait is real and how long it has been; it still doesn't pretend to
  know how much is left. (Leaving the **YouTube link** unticked halves the
  search budget and is the single biggest thing you can do to speed that tool
  up.)

- **A tap outside no longer throws away a running AI call.** Clicking the
  backdrop cancelled the request mid-flight. While anything is running the
  backdrop does nothing; **Cancel** and the **X** still stop it. Applies to
  every AI dialog — find music, fill in details, ask about music, transposing
  advice, chord shapes, alternate voicings, suggested set order and estimated
  set time.

- **Fill in song details: "Apply all" steps back once you start picking.** Take
  one suggestion of three and the loudest button in the dialog still pointed at
  *Apply all* — the one thing you had just decided against. It now drops to a
  plain outline the moment you apply anything, and **Close** takes the blue and
  reads *Done*. Apply all stays clickable; it only greys out when there is
  genuinely nothing left to apply.

## v1.9.13 — 2026-10-08

### Fixes

- **Renaming a published set now renames it in everyone's Shared with me
  list.** Rename a set and republish to the same link, and the link showed the
  new name while the row that sent you there kept the old one — and reopening
  never corrected it. The row stored the name the day it was bookmarked and
  never looked again. It now updates whenever you open that share. (A set
  renamed while you never open it still shows the old name until you do.)

### Songs

- **A chord line can carry a note in parentheses.** Write a performance
  instruction at the end of a chord line — *(Trill for 5 beats)*, *(let it
  ring)*, *(hold 2 bars)* — and the line is still read as chords, with the note
  sitting where you put it. It never gets a diagram and never appears in the
  Chords panel. The parentheses are what mark it: plain words still turn the
  line back into lyrics, because a great many lyrics open with a word that is
  also a chord name (*A long time ago*), and nothing about the spacing tells
  those apart.

## v1.9.12 — 2026-10-07

### Backup and transfer

- **Your chord shapes for every instrument now travel in a backup.** A backup
  carried Ukulele shapes and nothing else, so a custom chord added on Guitar or
  Baritone lived on the one device that made it and appeared in no backup —
  with nothing on screen to say so. Backups and set bundles now carry every
  instrument's shapes, tagged so a guitar fingering is never read as a ukulele
  one.

- **Built-in shapes you deleted stay deleted after a restore.** Deleted
  built-ins travelled nowhere at all, on any instrument, so restoring a backup
  quietly brought every one of them back. They now travel with the shapes.

- **Older backups restore exactly as they did before.** A file without the
  tagged chord block is read as Ukulele, which is what it always was, so every
  backup already on your disk still works. Restoring one *into* an older copy of
  Cue works too — the old flat list is still written alongside the new one.

- **A shared set no longer hands your friend the wrong instrument's
  fingerings.** Shapes embedded in a published song are tagged with the
  instrument they were drawn for, so a guitar player's voicings go to the
  guitar library rather than appearing as ukulele shapes that don't play.

## v1.9.11 — 2026-10-07

### Fixes

- **A chord you add from the AI tools now stays added.** Adding a shape through
  *Find alternate chord voicings* or *Find missing chord shapes* put it in the
  chord panel, where it looked saved — but the next edit you made in that panel
  wrote over it, and the chord was gone. It had been showing from the editor's
  own copy rather than from the library, so nothing on screen said anything was
  wrong until a backup turned up without it. The panel and the AI tools now both
  write through the stored library instead of over each other. Editing a shape
  that came from the AI tools also corrects it in place now, rather than leaving
  a second copy beside it.

- **"F////" is an F held for four beats, not a chord named F////.** Beat slashes
  written after a chord were read as part of its name, so the chord panel
  labelled a tile *F////* and *Find missing chord shapes* went looking for a
  fingering for a chord that doesn't exist. A trailing run of slashes is now
  always read as beats — *F////* and *F/* are F, *C/G/* is C/G — while genuine
  slash chords like *F/A* are untouched. Backslash beats (`F\\\\`) already
  worked; that difference was the bug.

- **Tablature is left as tablature.** In a block of guitar or ukulele tab, lines
  like *A|--------|* were read as chord lines while *D|-----2---|* was not, so a
  six-string tab came out with two phantom chords in the song and its own lines
  rendered in two different styles. Tab lines are now recognised and left alone,
  whatever the instrument's string count or tuning.

## v1.9.10 — 2026-10-01

### Fixes

- **The ink mark on a song now keeps up with Present.** Annotating a song
  straight from the Library left no mark on its row, and clearing the ink in
  Present left the mark behind — both only corrected themselves after a trip
  through the editor. Present opens over the Library rather than in place of it,
  so the Library never noticed it had been away. It now re-checks when Present
  closes, and waits for the last stroke to finish saving before it does.

## v1.9.9 — 2026-09-30

### Sets

- **Add a suggested song straight to the set, if you already own it.** *Songs for
  this set* recommends songs you don't have — but it can still turn up one that's
  in your library, and sending you to a chord site for a song you already own is
  the wrong answer to a good suggestion. Those now say **In your library** with an
  **Add to set** button, or tell you it's already in the set.

## v1.9.8 — 2026-09-30

### Songs from the web

- **`[Verse 1]` and `[Chorus]` are read as section labels.** Songs copied from
  chord sites mark their sections in square brackets — which is also Cue's chord
  syntax, so Cue was reading them as chords. "Chorus" turned up in the chord panel
  as an undefined chord, and *Detect structure* was being asked to work out the
  structure of a song that already said where every section was. Those songs now
  arrive with their sections understood.

### Sets

- **Copy the link of a set shared with you.** A copy button on each "Shared with
  me" row, so you can pass the link on. If the set has an access code, that still
  has to be sent separately — Cue doesn't hold it.

### AI

- **Find alternate chord voicings says what it's working out.** It thinks for
  twenty or thirty seconds before writing anything, and that time used to be
  silent. The line under the progress bar now shows the model's own account of
  what it's doing.
- **If the AI declines a request, Cue says so.** A refusal used to arrive as an
  empty answer, which looked like a fault rather than an answer.

## v1.9.7 — 2026-09-29

Ukulele chords Cue used to draw nothing for.

### Chords

- **85 chords added to the ukulele library** — `7b9`, `7#5`, `7#9`, `m6` and
  `add9`, for all 17 roots. Baritone and guitar already had most of these;
  ukulele didn't, so a chart writing `E7-9` found no shape at all.
- **Slash chords now show a shape.** `Dm7/G`, `Am/B`, `C/E` — a ukulele has no
  string low enough to put a bass note under anything, so Cue draws the chord and
  notes which bass it dropped. The tile keeps the name your chart uses, with a
  small *"no G bass"* marker.
- **Chord diagrams in the AI tools show the notes they sound**, worked out from
  your tuning and the frets rather than taken from the AI's answer — so you can
  see at a glance that a shape is the chord you asked for.
- **Find alternate chord voicings gives better answers.** It was cutting its own
  reply short and thinking too little about a question that needs working out.
  It now also offers a simpler substitute where four strings can't hold the whole
  chord — labelled for what it is, never drawn as though it were the full chord.

### Editing

- **The eraser clears all formatting**, not just colour. Bold and italic each
  have a button that toggles them; the eraser is the one control that puts a
  selection back to plain text.

## v1.9.6 — 2026-09-29

### Chords

- **Find alternate chord voicings.** A new AI tool in the editor, under *Add
  missing chord shapes*. Pick any chord in the song and Cue offers other ways to
  play it — further up the neck, as a barre, in another inversion — each with a
  diagram and a note saying where it sits. Add the ones you want to your
  instrument's library.

  The chord list opens instantly and shows what you already have for each chord,
  because nothing needs asking until you pick one. Shapes already in your library
  are left out of the results, and anything that comes back unplayable — a
  stretch wider than four frets, a shape with nothing sounding — is dropped
  before you see it. As with every AI tool: try a shape on the instrument before
  you rely on it.

## v1.9.5 — 2026-09-28

Styling lyrics now works the way you'd expect it to, a shared set says more about
what's yours, and duplicate clean-up got a one-tap answer.

### Styling lyrics

- **Style lyrics from the Preview in both chord formats.** The toolbar used to
  vanish when you switched to Over Lyrics. It works in either now — select the
  words you can see and make them bold, italic, or coloured.
- **The Text pane keeps only the symbol palette.** Styling from there meant
  selecting the markup along with the words, so the buttons only behaved when
  your selection happened to line up with them. One toolbar, over the Preview,
  and it's the easier one. Inserting a symbol stays in the Text pane, because it
  goes in at the caret.
- **Fixed: the eraser cleared one word at a time, or nothing at all.** Colour
  applied over existing colour used to nest one span inside another, and clearing
  a block could leave a stray marker behind that kept a word coloured. Styling
  now works on the words themselves rather than on the markup around them, so a
  single press finishes the job and the markup can't end up tangled.
- **Fixed: a chord could be split in two.** Styling a word could push a space
  into the middle of a chord name — `Am` became `A  m` — naming a chord that was
  never in your song, with nothing on screen that looked wrong. Chords are now
  placed over the same word they started over, whole.
- **Fixed: styling the first word of a line nudged the whole line sideways** when
  a chord sat over that first letter.

### Shared sets

- **A green tick on songs you already have.** A row for a song in your library
  that matches the share used to offer to copy it again, and reported "skipped"
  when you did. It now just says you have it.
- **The Present button's colour tells you what will play.** It's amber only when
  your own edited version is the one about to play — not merely because you own
  an edited copy. Before, it could go amber and then play the publisher's
  version.
- **Songs you and the publisher both changed now say so.** That was the one state
  the list stayed silent about. Tapping it opens the choice rather than taking
  anything, because taking the share there would write over your edit.

### Library

- **"Remove the extras" on identical duplicates.** One tap where there's nothing
  to decide. Cue keeps the copy your sets point at and your ink is attached to,
  moves any set references onto it, and withholds the offer entirely if two
  copies carry ink — that's a decision, not a tidy-up.

## v1.9.4 — 2026-09-28

Duplicates you can actually resolve, a simpler editor toolbar, and a handful of
fixes to things that quietly did the wrong thing.

### Duplicates

- **Find duplicates finds the obvious ones itself.** It used to hand your whole
  library to Claude and ask it to spot repeats — the right tool for "(Live)" and
  typos, the wrong one for two rows that are character-for-character identical.
  Asked to do both at once it missed the easy half: importing a set doubled a
  dozen songs and the scan reported nothing. Cue now finds the certain matches
  instantly, at no cost and with no API key, and asks Claude only about what's
  left.
- **Each copy says what deleting it would cost** — which sets use it, whether it
  carries ink, and when it was created and last edited. Those two dates are
  separate on purpose: an import stamps today's edit date on months-old content,
  so *created today* is what identifies the imported copy.
- **Rename a copy instead of deleting it.** When you can't tell which is better,
  keeping both and telling them apart is a fair answer. The song keeps its
  identity, so every set using it still works.
- **Compare two copies side by side** — a plain column of text each, in the
  layout you perform from, with a table of any details that disagree. Read them
  and decide; nothing is marked up for you.
- **Fixed: importing a set silently duplicated songs you already had.** It was
  the one import path that never asked. It now offers to reuse what you have,
  and tells you how many it added and how many it reused.

### The editor

- **One switch for the chord format** — Inline, Over, Imbed — where there was a
  toggle and a greyed-out companion. Ordered by how much room each gives a chord.
- **The Preview and Chords toggles are gone.** Neither was being used, and the
  chord panel now simply follows your chord instrument, which is what it did
  anyway.
- **A back button, top left, on every screen** — Present, the editor, and a
  shared set. An ✕ says "discard"; these take you back where you came from.
- **The song title looks like the field it is**, rather than a heading you can't
  tell is editable.

### Fixed

- **Scrolling a setlist could reorder it.** A flick that brushed a drag handle
  picked the song up and moved it — silently, mid-gig. Dragging by touch now
  needs a brief hold; a flick is a scroll, full stop.
- **A chord-only line lost its spacing.** On an intro or a turnaround the spacing
  *is* the notation, and it was being collapsed — inconsistently, so identical
  lines came back with different gaps.
- **Finger drawing stayed armed** after you moved to the Controls tab, or cleared
  every stroke. It puts itself down now.
- **A video that won't embed has a way out** — a Watch on YouTube link, and Cue
  says when the owner is the reason rather than leaving YouTube's error to
  explain itself.
- **Clicking inside a dialog could close it** when using a mouse on an iPad —
  clicking the question box in Ask about music shut the window instantly. Every
  dialog now closes only when you press and release on the backdrop itself.
- **Fixed: Imbed did nothing on an iPhone.** The preview refused to draw diagrams
  there, though Present always has.

## v1.9.3 — 2026-09-26

Shared sets tell you the truth about your own library, the way out of a screen is
the same everywhere, and nothing dims the thing you're deciding about.

### Shared sets

- **The Update list says what's in it before you read a row.** *3 to copy · 1
  changed in the share · 1 you've also edited · 72 already in your library.* One
  word could never carry four situations, which is why one green tick above nine
  Add buttons still said "Update" and read as nonsense.
- **Songs you already own are no longer offered for adding.** A set built from 83
  of your own songs used to pre-tick Add on every one it couldn't recognise —
  72 taps to refuse a library you already had. They now read *"In your library —
  a different version of this song"* and are set to Skip. You can still take the
  publisher's version deliberately; it arrives as a separate song and never
  replaces yours.
- **And it warns you first.** Adding a song whose title you already have renames
  it. Nothing told you that before you pressed Update — it just happened.
- **Fixed: "New — not in your library" was wrong about your library.** The list
  matches by where a song came from, so a song you wrote, published, and had a
  friend copy and republish came back reading as new to you. It now says *"Not
  copied from this share"*, which is what it actually knows.
- **A song you've both edited now defaults to Skip.** It used to pre-select
  Update — the one choice that discards your own work — with only a warning line
  to stop you.
- **Cue recognises your own set.** Open a share you published and it says *"Your
  set"* rather than offering to copy it. That closes a two-tap path from your own
  share to a duplicated library.
- **Copy greys out when you already have everything**, instead of opening a
  dialog whose every row says "already there, skip?".
- **One tap takes a newer version.** When a song has changed in the share, its
  library button turns amber — tapping it replaces your copy, keeping your ink.
  It used to report "skipped", which was true and useless.
- **Fixed: the amber "your own version" marker appeared when you were simply
  behind.** It compared your copy against the publisher's current version, which
  differs for two opposite reasons. It now asks whether *you* changed it.
- **Take everything / Skip everything**, so a long list is never a long tap
  sequence.
- **Your ink is kept** through an update, and the dialog now says so.

### Getting around

- **The way out is a ‹ back button, top left, on both Present and the editor.**
  An ✕ says "discard"; both of these take you back where you came from. It's
  translucent glass rather than indigo, because indigo marks the primary action
  and in an editor that's Save — not leaving.
- **The song title looks like the field it is.** It was a bare transparent box in
  the corner, so it read as a heading and people didn't realise they could type
  in it.
- **No dimmed, blurred background on any dialog** — seventeen of them. Every one
  asks about the song, set or library behind it, and dimming that hides the thing
  you're judging. The dialogs are still modal; only the dim is gone.

### Fixed

- **Fill in song details stopped about a quarter of the way in**, reporting a
  timeout or a network error. It had a 90-second ceiling it was never meant to
  have, and four web searches don't fit in 90 seconds. The limit now measures
  *silence* rather than total time, so a request that's working can take as long
  as it needs. A connection that drops part way through also retries by itself
  now.

## v1.9.2 — 2026-09-24

Every AI tool in Cue now tells you what it's doing, lets you stop it, and stays
out of the way of the song you're looking at.

- **Progress bars everywhere, and none of them are made up.** Clean up, Detect
  structure, Fill in song details, Find music online, Transposing advice, Order
  the set, Estimate set time and both song suggesters now show a bar instead of
  a word or a spinner. Each one counts something that really arrived — searches
  that came back, songs that finished, fields that appeared, or (for the two
  that hand your chart back) characters returned against characters sent. So the
  bars move in jumps and sometimes pause. The pause is real information.
  Find duplicates is the one exception: its answer is however many duplicate
  groups exist, so there's nothing to count against and it sweeps instead.
- **The searching tools show you the search.** Fill in song details, Find music
  online and the suggesters put the actual query on screen. During the wait the
  useful question isn't "how long" but "did it find *my* song" — now you can see.
- **Closing an AI popup stops the work.** There's a Cancel under every wait, and
  the close box does the same thing. It aborts the request rather than leaving it
  running, which matters: these buy up to four web searches each.
- **Fixed: closing an AI popup didn't really close it.** The request carried on,
  and when it finished it put the dialog back on screen — sometimes minutes
  later, over whatever you'd moved on to. Six popups did this.
- **Fixed: Suggest songs to learn left Cue unresponsive.** Its close box failed,
  and because the dialog covers the screen there was no way out of it. Find
  duplicates had the same underlying fault but stayed dismissible.
- **Fixed: accepting AI chord shapes reported failure.** Once you'd added them
  all, the dialog switched to "couldn't work out shapes for…" and named the very
  chords it had just saved. It now confirms what was added, and says the shapes
  go to your instrument's chord library rather than into the song — which is why
  Save stays grey afterwards.
- **Fixed: a finished tool's "Try again" followed you into the next one.** Run
  Clean up, then Fill in song details, and the clean-up's offer was still sitting
  beside the AI button — re-running Clean up if you pressed it.
- **Fixed: Retry PDF upload from a library row never ran.** It had been failing
  on its first line for some time.
- **No more dimmed, blurred background** on any AI popup, or on the two "Save
  Changes?" prompts. Each of those is about the song behind it, and dimming the
  song hides the thing you're deciding about.
- **Shorter AI messages.** "Cleaning up…" and the rest are gone — the bar says
  it. "Try again — smarter" is now just "Try again?", since escalating is the
  only thing a retry could do. "Every chord already has a diagram" moved out of
  the toolbar strip into the tool's own dialog, where the rest of its answers
  appear.

## v1.9.1 — 2026-09-24

- **Fill in song details now shows you what it's doing.** It was the slowest
  thing in Cue and the only one that searches the web, and all you got was a
  spinner — no way to tell a thorough lookup from a hung one. There's now a
  progress bar that names each step, counts the searches off against the number
  it's allowed, and shows you the actual search query, so you can see whether it
  found *your* song. Nothing about the bar is estimated: it only moves when
  something really happened.
- **Fixed: some songs wrapped their chords onto a second line in Present, at
  every type size.** A chord line is split twice on its way to the screen —
  once at each chord, then again at each word — and Present was working out the
  column width from the first split only. That let a chord sitting on the gap
  between two words cost nothing, when on screen it takes a column of its own.
  Yesterday needed 52.95 characters and was given 50.55, and what fell off the
  end was the trailing Bb, dropping to the next row on its own while the verse
  above it looked perfectly fine. A− and A+ couldn't help, because the column
  and the words scale with the type together.

## v1.9.0 — 2026-09-23

- **Fill in song details finds the YouTube video far more often.** It had two
  web searches for the whole request, so a video lookup competed with tempo,
  duration and time signature and usually lost. It now gets a search of its own
  whenever you tick that field, and is told to search YouTube directly and copy
  a watch URL out of the results rather than trying to recall a video id.
- **And when it still comes up empty, there's a one-tap way out.** The dialog
  now offers *Search YouTube for "<artist> <title>"*, opening the search you'd
  have run yourself. A video id can only be copied from a real result, never
  worked out, so Cue says nothing rather than inventing one — but you no longer
  have to retype the song to go looking.

## v1.8.7 — 2026-09-23

- **Fixed: "Cleaning up…" stayed on screen after the clean finished.** Removing
  the "it worked" messages in 1.8.6 also removed the thing that had been
  clearing the in-progress message — it was only ever cleared by the success
  message replacing it. The progress line now clears itself on every path that
  finishes: Clean up, Detect structure, Condense and Expand.

## v1.8.6 — 2026-09-23

- **The AI tools no longer announce that they worked.** "Cleaned up — review,
  then Save", "Structure detected", "Condensed" and "Expanded" are gone from the
  editor toolbar: the chart had visibly changed and Save had already lit up, so
  they repeated what the screen was showing while crowding the buttons next to
  them. What still speaks is the cases where nothing visible happened —
  "Already tidy", "No new sections found", "Every chord already has a diagram" —
  and every error, because silence there is indistinguishable from a broken
  tool.

## v1.8.5 — 2026-09-23

- **The built-in manual is up to date again.** Its Present chapter still
  described a top bar that hasn't existed since 1.6.0, and a control panel with
  no Controls / Tools tabs. Rewritten: the tab toggle and what's on each tab,
  the scroll-speed and Save speed controls, tapping a chord to see its shape,
  and the collapse chevron's new corner. Also added Suggest songs for this set,
  the Support Cue link, what Chord label size does with Imbed on, and a note
  that each song now gets a column as wide as its own longest line.

## v1.8.4 — 2026-09-23

- **A little more clearance above Present's chord size buttons** on iPad and
  iPhone. The shell inset from 1.8.3 lifted every screen clear of the iOS glass
  band, but the lyrics then start a further 24px down while the chord panel is
  pinned to the top of the content box — so that one strip was still catching
  the bottom edge of it. Unchanged in a browser tab.

## v1.8.3 — 2026-09-23

- **Fixed: the top row of buttons was washed out on iPad and iPhone.** From
  iOS 26 an installed web app gets the system's Liquid Glass "scroll edge
  effect" — a translucent band over the status-bar area that bleeds a row or two
  below it, over whatever sits at the very top of the page. It was covering the
  chord size buttons in Present and the header buttons in the editor and
  Library. There is no way to switch the effect off, so Cue now keeps its
  content out of the band: every screen gains a small top inset when running as
  an installed app. Nothing moves in a browser tab.

## v1.8.2 — 2026-09-23

- **Exit now sits on the song title's line** in Present, instead of above it. As
  an installed app it had been sitting 28-42px below the title, depending on
  text size; it now lines up exactly, and stays lined up as you press A- / A+.
  A song with no title — a PDF, or an untitled one — has no line to sit on, so
  Exit keeps its own position there.

## v1.8.1 — 2026-09-23

- **The tapped chord's shape now appears just above that chord**, instead of in
  the bottom-left corner. Above is the one direction that only covers lines
  you've already sung, and it puts the shape where your eye already is. It flips
  below when you tap a chord near the top of the screen, stays on the stage
  sideways, and follows the lyrics as they scroll — including under auto-scroll,
  where a fixed box would have drifted off its chord within seconds.

## v1.8.0 — 2026-09-23

- **New: tap a chord in Present to see its shape.** The diagram appears in the
  bottom-left corner — the one corner Exit and the control panel don't claim —
  so it never covers the line you're singing and it's in the same place every
  time. Tap anywhere else to dismiss it, or leave it and it clears itself after
  five seconds. A chord with no shape shows its name and "Not listed" rather
  than nothing, so a tap that lands a character off reads as a mis-tap instead
  of a gap in your chord library.
- It uses the same resolver as the chord panel and Imbed, so you get the voicing
  this song is set to play, including your own custom shapes — and the chord
  name is already transposed, so it's the shape you're actually playing.
- Especially useful on a phone, where opening the chord panel costs a third of
  the screen or floats over the lyrics entirely.

## v1.7.2 — 2026-09-23

- **A "Support Cue" link at the bottom of Settings**, next to the note about
  Present's settings. It opens PayPal in your browser. Cue itself takes no
  payment, runs no payment code and stores nothing — it is an outbound link and
  nothing more.

## v1.7.1 — 2026-09-23

- **Clean up formatting and Detect structure now say when there's nothing
  smarter left**, the way the AI dialogs do since 1.6.13. Their "Try again —
  smarter" used to simply disappear after you'd used it, which reads as a glitch;
  it now becomes "Best model used". These two were never offering a pointless
  re-run — they had been checking correctly all along — they just weren't
  explaining themselves.

## v1.7.0 — 2026-09-23

- **New: "Suggest songs for this set"**, in the Setlist AI menu beside Suggest
  set order and Estimate set time. Where the Library's "Suggest songs to learn"
  asks what suits *you*, this asks what would sit well beside the songs a set
  already holds — it works out the set's genre, era, energy and roughly where it
  sits in key and tempo, and recommends from that. Your genres and favourite
  artists still count, but only as a tiebreaker under the set's own character.
  Never suggests a song already in the set, and web-grounded like the Library
  version, with a chord source for each pick. Discovery only: Cue never copies a
  chart.
- Your library is sent along only for de-duplication, and only when
  "Personalize from my library" is on — the same privacy choice that governs the
  Library-wide suggester.

## v1.6.14 — 2026-09-23

- **Opening the chord panel on an iPad in portrait no longer shrinks the type
  more than the song needs.** The fit was asking for the whole width of the
  screen on narrow layouts rather than the width the song actually uses, so it
  protected room the song was never occupying: a 30-character song dropped from
  font 20 to the 14px floor. It now shrinks only as far as the song's longest
  line requires — often not at all. On an iPad in portrait a 30 or 40 character
  song now stays at 20, and a 55 character song lands around 16 instead of 14.
  Wide layouts are unchanged; they already worked this way.

## v1.6.13 — 2026-09-23

- **Fixed: "Try again — smarter model" kept offering itself after you'd already
  used it.** Pressing it a second time re-ran the same model for the same answer
  and billed you twice. The offer was checking whether anything sat above your
  *setting*, not above the model that had actually answered.
- **It now says what happened instead of just vanishing.** Once the best model
  has answered, the button is replaced by "Best model — nothing smarter to try",
  so you're not left wondering whether there was something better you missed.
- Applies to Fill in song details, Transposing advice, Ask about music, Add
  missing chord shapes, Suggest songs to learn and Find duplicates. The in-place
  editor tools were already checking correctly.

## v1.6.12 — 2026-09-22

- **The Cue mark in a shared set's header is now full size**, matching the action
  buttons beside it.
- **The set's name is readable on a phone again.** Making room for the bigger
  mark meant measuring that header at iPhone width, which turned up something
  worse: the action group was a fixed 309px that never shrank, leaving 33px for
  the mark and the name — so on a 390px phone the name was already truncated away
  to nothing. Below 640px the Copy and Present buttons now drop their labels and
  become circles, which takes that group to 200px and gives the name 86px back.

## v1.6.11 — 2026-09-22

- **The Controls/Tools button flashes blue when you touch it**, the same
  momentary indigo and the same duration as the round buttons below it.

## v1.6.10 — 2026-09-22

- The Controls/Tools pill goes back to the 1.6.8 size (80 wide), which is the one
  that was on screen when it was signed off. 1.6.9's shorter 54 is reverted.

## v1.6.9 — 2026-09-22

- The Controls/Tools pill is shorter again, and back in the centre of the header
  now that it clears the collapse caret.

## v1.6.8 — 2026-09-22

- The Controls/Tools button is a pill — twice as long as 1.6.7's circle, at the
  same height. It sits to the left of the header, leaving the top-right corner
  to the collapse caret.

## v1.6.7 — 2026-09-22

- The Controls/Tools button keeps its full height and icon and is about a third
  of the panel's width, rather than the smaller circle 1.6.6 shrank it to.

## v1.6.6 — 2026-09-22

- **Present's panel gives more of itself to the controls.** The Controls/Tools
  button is now a small circle rather than a full-width bar, and the collapse
  caret moved into the panel's top-right corner where it takes no room of its
  own. Between them the panel lost 30px of chrome — the Controls tab is 370px
  where it was 400, which is 30px further clear of the bottom of a phone in
  landscape. Both stay full-size to the finger: the toggle's hit area is still a
  full touch target, and the caret's corner is larger than the glyph in it.

## v1.6.5 — 2026-09-22

- **One button now switches Present's panel between Controls and Tools**, in
  place of the two-segment selector. It carries the icon of where it takes you —
  a wrench while you are on the controls, a gauge while you are on the tools —
  and swaps to the other one as you press it. No label: the icon says it, and
  pressing it once teaches the pairing. The panel is also 2px shorter than with
  the selector, which is 2px more room in landscape.

## v1.6.4 — 2026-09-22

- **Chord letters above the diagrams can now be made bigger on their own.**
  "Chord label size" sizes the A, C, F#m7b5 above each chord shape, and leaves
  the fretboard alone — so you can read the chord from a stand without the charts
  growing to match. They start 20% larger than before and go to roughly double
  across the setting's range. The chart's width never changes and its height only
  at the very top of the range, where the name band stretches by a couple of
  pixels. A long name stops growing once it reaches the diagram's edge rather
  than being clipped.
- Applies to imbedded chords in Present and the editor Preview, and to the chord
  panel's diagrams.

## v1.6.3 — 2026-09-22

- **The last two order selectors have icons too** — the Setlist's Custom / A–Z
  and a shared set's Original / A–Z. Scissors for Custom, a medal for Original,
  and a sort-A-to-Z arrow for both A–Z. All five tab bars in the app now work
  and look the same way.

## v1.6.2 — 2026-09-22

- **Imbedded chord shapes are bigger, and the Chord label size setting now
  controls them.** In Imbed mode the diagram *is* the chord label, but the
  setting only ever moved chord names — so it looked like it had stopped
  working. Diagrams are also 25% larger at the default setting: the old ratio
  drew them noticeably smaller than the names they replace. The editor Preview
  and Present now derive the size the same way, so they agree on how big a
  diagram is next to the words under it.

## v1.6.1 — 2026-09-22

- **The Library / Sets / Setlist and Text / Preview / Chords selectors now carry
  icons**, each above its label, matching Present's Controls / Tools panel. A
  shelf for Library (the same mark the shared-set header uses), stacked pages for
  Sets, a lined page for Setlist; a T for Text, a projector screen for Preview,
  and a miniature chord diagram for Chords. Both bars end up 42px tall against
  the 44px they were, so nothing moved to make room.

## v1.6.0 — 2026-09-22

- **Present's tools moved into the floating panel.** The fixed column of buttons
  down the left edge needed about 490px, and a phone in landscape has 400–440 —
  so the bottom tools fell off the screen. The panel now has a Controls / Tools
  selector at the top and holds both sets, and because it's draggable the tools
  can also be pulled clear of the dynamic island, which a fixed column never
  could. Exit stays pinned in the top-left corner: it's the only pointer route
  out of Present, so it never moves.
- **Lyrics and PDFs no longer run under the chord panel.** The content area now
  stops where the panel starts instead of being covered by it. A PDF had no
  horizontal scroll to give, so its right edge was simply hidden.
- **Opening the chord panel shrinks the type instead of re-wrapping it.** The
  column and the font scale together, so the characters-per-line count is
  unchanged and every line break stays where it was — the page just gets
  smaller. Annotations scale with it. On a phone in portrait there isn't room to
  split the screen, so the panel floats over the lyrics there as before.
- **Each song now gets a column as wide as it actually needs**, rather than a
  fixed 65 characters. A narrow song was being given a column two-thirds empty
  and capped at a smaller font than it had any need for; on an iPad a
  45-character song could only reach about font 24 and can now reach the full
  34. Wide songs are unchanged. Nothing re-wraps: the column is never narrower
  than the song's longest line.
- **Present from the Library now walks the library.** Next/Previous move through
  the list in the order and filter you're looking at, starting from the song you
  picked, the same way presenting from a setlist has always worked. Previously
  Present was handed that one song and the buttons did nothing.
- **Fixed: editing from Present could open the wrong song.** Every other route
  into the editor remounts it; this one didn't, so a still-mounted editor kept
  whatever song it first opened with. It was showing the earlier song *and* had
  that song's text loaded, so a save would have written it over the newer song.
- **The floating panel keeps its bottom row on screen.** Its edge margin now
  gives way when the panel is taller than the viewport allows, instead of
  holding position and letting the Save speed row hang off the bottom.

## v1.5.44 — 2026-09-22

- **The Library / Sets / Setlist pill sits further from the bottom edge**, clear
  of the iOS home-indicator bar. It had been relying on the safe-area inset for
  most of that gap, and the inset went to zero when the rotation bug was fixed
  in 1.5.43. The gap is now a fixed amount that doesn't depend on the insets, so
  it can't quietly collapse again. List padding moved with it, so the last row
  still clears the pill.

## v1.5.43 — 2026-09-22

- **Fixed: buttons didn't respond where you tapped them after rotating the
  phone.** On iOS 27, rotating the device left every control's touch area about
  one button away from where it was drawn — you had to press above or below it,
  depending on which way you'd turned the phone. Pinch-zooming cleared it until
  the next rotation. It affected the home-screen app on both Safari and Chrome;
  the same page in a normal browser tab was always fine.
  Cue was giving iOS two contradictory instructions about the strip of screen
  around the Dynamic Island, and iOS 27 resolved them inconsistently. Removed.
- A small visible consequence: the app no longer draws underneath the Dynamic
  Island and home indicator, so there's a narrow band along those edges in the
  app's own colour. A fair trade for buttons that work where you press them.

## v1.5.42 — 2026-09-21

- **A wrapped line is now indented**, so the continuation reads as the rest of
  the line above rather than as a new lyric line — the way a hymnal or a printed
  lead sheet does it. Easy to misread mid-song otherwise. Applies in Present and
  in exported PDFs, in both Over Lyrics and Brackets. A line that fits is
  untouched.

## v1.5.41 — 2026-09-21

- **Shared sets now open without a connection.** A set someone shared with you
  needed the network *every single time* — so at a venue with no signal, a set
  you'd opened twenty times simply wasn't there. Every time you open one it's
  now saved on your device. With no connection it opens straight away, with a
  banner saying which day's copy you're looking at and a **Retry** button for
  when the signal comes back. PDF lead sheets come through too, provided they
  finished downloading the first time.
- Two things deliberately still need the network: a set the publisher has
  **unshared** shows as unavailable rather than reappearing from your device,
  and pulling updates needs the cloud by definition.

## v1.5.40 — 2026-09-21

- **Fixed: long lines could split a word in half.** When a line was too wide for
  the screen, Cue broke it wherever a *chord* happened to sit — and chords are
  written inside words all the time. A line like `It was a won[G]derful night`
  could come out as "It was a won" / "derful night". Lines now break **between
  words only**, with each chord kept welded to the syllable it sits above, so
  `won[G]derful` stays in one piece wherever the break lands.
- **Exported PDFs had the same fault and are fixed too** — they used the same
  layout, so printed set sheets could split words the same way.
- A stretch with no spaces in it that's wider than the screen still can't be
  broken anywhere; that one is unavoidable.

## v1.5.39 — 2026-09-21

- **The two order toggles are now sliding pills**, matching the panel switchers
  in the editor and the Library: the Setlist's **Custom / A–Z**, and the shared
  set's order toggle. Same control, same behaviour, wherever you meet it.
- In a shared set, **Original order** is now just **Original**.

## v1.5.38 — 2026-09-21

- **"Fill in song details" now shows what it would change, not just what it
  found.** If the song already has a Key of G and Cue suggests Am, the row reads
  **G → Am** rather than a bare *Am* you'd have to remember the old value to
  judge. Same for Title, Artist, Time signature, Tempo and Duration. A blank
  field still just shows the suggestion — filling a gap isn't a replacement —
  and a row that agrees with your song still reads **Matches**.
- **YouTube is the exception**, since two links either side of an arrow are
  unreadable at that width. A suggestion that would replace an existing link
  says **"replaces the current link"** underneath instead.

## v1.5.37 — 2026-09-21

- **Fixed: "Try again — smarter" stayed on screen after you'd saved.** Run an
  in-place AI tool like **Clean up formatting**, save the result, and the retry
  link kept sitting beside the **AI** button for the rest of the session — an
  offer to redo something you'd already accepted. Saving now clears it, along
  with the "review, then Save" status line, which has just been obeyed.
  **Revert** clears them too: the result the offer pointed at is gone either
  way.

## v1.5.36 — 2026-09-20

- **A shared set now tells you what to do, not what happened.** "· changes not
  sent" becomes **· SEND CHANGES**, and "· newer version in cloud" becomes
  **· GET NEWER** — both in bold capitals so they read at a glance.
- **Amber is gone.** It washed out badly on a bright screen; the send-changes
  label now uses the same strong colour as the set name, and **GET NEWER** stays
  red. They keep different colours deliberately: sending is your own work
  waiting, while getting is somebody else's work that could overwrite yours.
- **The set name no longer changes colour**, so indigo once again means only
  "this is the set you're working on" — an active set and an unsent one used to
  look the same.
- **The ⋮ menu points at the right item.** **Republish** turns bold when you
  have changes to send, and **Get latest from cloud** turns bold when the cloud
  is ahead, so the menu reads as a recommendation rather than six equal options.

## v1.5.35 — 2026-09-20

- **Choose which model the AI runs on.** Settings → AI has a new **Model**
  setting: **Balanced** (the default, unchanged from before) or **Best** — the
  most capable model, slower and several times the cost per request. Every AI
  action bills your own Anthropic account, so the trade is yours to make.
  Nothing changes unless you pick Best.
- **"Try again — smarter" now follows your setting.** It re-runs a single answer
  one step above whatever you've chosen. On **Best** there's nothing above it,
  so the link no longer appears at all — previously it would have re-run an
  identical request and charged you again for the same answer.
- The setting is named by what you want rather than by model name, so a model
  being retired can't strand it — and an unrecognised saved value quietly falls
  back to Balanced instead of breaking every AI action. A cheaper tier is
  planned for when Cue can offer a genuinely free one.

## v1.5.34 — 2026-09-20

- **Fixed: "Add missing chord shapes" claimed your chords were already covered
  when it had simply failed.** Ask it for a stretch of extended chords —
  `Cm11`, `Fm11`, `F#m7b5`, `A7#5#9` — and if the AI returned nothing, Cue said
  *"All set — nothing left to add"*, which reads as "those chords are fine" when
  it means the opposite. It now names the chords it couldn't voice, and the
  **Try again — smarter model** button appears in that state too. Previously
  that button only showed when shapes *had* been found, so the one case where
  escalating actually helps was the one case with no way forward.
- **And it should refuse far less often.** The instruction told it to omit any
  chord it couldn't voice — and on a 4-string ukulele an 11th chord has more
  notes than strings, so it took that option. It's now told what players
  actually do: drop the 5th, then the root or 9th, and keep the 3rd, 7th and any
  named alteration.

## v1.5.33 — 2026-09-20

- **AI is back for PDF songs — the parts of it that apply.** The AI menu was
  hidden entirely on a PDF lead sheet. The tools that *research* a song work
  perfectly well on one, because they go by its title and any chords you typed
  rather than by reading the sheet: **Fill in song details**, **Find music
  online**, **Add missing chord shapes**, **Strumming pattern** and **Ask about
  music** are all available now. The tools that *rewrite chart text* stay greyed
  out, since a PDF has none — **Clean up formatting**, **Detect structure** and
  **Condense** — and so does **Transposing advice**, whose suggestions are
  applied by transposing, which a PDF deliberately ignores.
- **Fill in song details can now work from just a title.** It used to refuse
  outright when there was no chart text, which is the normal state of a PDF
  song. It now identifies the song from its title instead, and researches the
  key as a fact about the recording rather than trying to read it off chords
  that aren't there. **Add missing chord shapes** still waits until you type
  some chords — there's nothing to look up before that.

## v1.5.32 — 2026-09-20

Settings had grown to six sections and eighteen controls, all permanently open.
This shortens it three ways.

- **Present's own settings now live in Present.** Controls fade delay, scroll
  start delay, count-in sound/visual and pedal paging (with page turn size and
  glide) moved to a **gear** in Present's tool tray — tap the wrench in the left
  gutter, then the gear. You can now set them while watching what they do,
  instead of guessing a glide in milliseconds from a settings screen. They are
  still global settings applying to every song; nothing you had set has changed.
- **Settings sections collapse, and show their values when shut.** Each row
  reads its own current setting — *Dark · Auto*, *GCEA Ukulele*, *Key saved ·
  Intermediate* — so the closed panel is still a complete picture of how Cue is
  set up, and you open a section only to change something. One opens at a time.
  Tapping a greyed-out **AI** button still lands you straight on the AI section.
- **Better grouping.** Chord instrument, colour and label size split out of
  Appearance into their own **Chords** section, and the single-row Exports and
  Cloud Account sections merged into **Data & Account**.

(v1.5.30 and v1.5.31 were withdrawn — the first broke Present, and this release
replaces both.)

## v1.5.29 — 2026-09-20

- **Fixed: "Fill in song details" looked like it had changed things it hadn't.**
  A suggestion that simply agreed with what your song already had was shown as
  greyed-out **Applied** — the same as one you'd actually applied. On a
  **Try again — smarter model** run this was especially misleading, because a
  better answer is more likely to land on the values you already have, so
  several rows would grey out at once and the whole dialog read as though it had
  quietly edited the song. It hadn't: nothing is ever written without tapping
  **Apply** or **Apply all**. Those rows now read **Matches**, meaning the song
  already has that value — which is the tool confirming your work, not changing
  it. The buttons below no longer claim **All applied** or **Done** for a run
  that changed nothing.

## v1.5.28 — 2026-09-19

- **Time signatures beyond 4/4 and 3/4.** The Tempo row's 4/4 ↔ 3/4 toggle is
  now a picker: **4/4, 3/4, 2/4, 2/2, 6/8, 9/8, 12/8, 5/4, 7/8**. A signature
  that came in from an imported file is shown as-is and left alone, instead of
  being flipped to 4/4 the first time you touched the control.
- **The count-in counts the pulse you feel.** Compound signatures group in
  threes, so **6/8 counts 2 to the bar, 9/8 counts 3, 12/8 counts 4** — twelve
  clicks would be no use to play to. In those signatures the Tempo you enter is
  that pulse, not the eighth note. 4/4 and 3/4 are unchanged.
- **"Fill in song details" now researches the time signature too**, alongside
  key, tempo and duration. If it isn't reasonably sure it leaves the field
  blank rather than falling back to 4/4 — a confident wrong metre is worse than
  none, since it's what the count-in plays.

## v1.5.27 — 2026-09-19

- **Cue now says plainly that AI can be wrong.** While an AI action is thinking,
  the waiting message carries a short caution, and the results that state
  something checkable carry it too — the songs found online, suggested chord
  shapes, songs to learn, the set-time estimate, and the duplicate groups (where
  a wrong match would have you delete a song you meant to keep). Worded the same
  everywhere, kept small, and left off the results that are plainly opinions —
  suggested set order, strumming, transposing advice.

## v1.5.26 — 2026-09-19

- **Fixed: editing a song didn't move its set under Newest.** Sorting the Sets
  list by **Newest** (or **Oldest**) ranked each set only by when the set itself
  was last changed — renamed, or songs added or removed. Editing a song's
  details and saving changed the *song*, so the set it belongs to stayed put,
  however recently you'd worked on it. Both sorts now rank a set by the most
  recent change to the set **or any song in it**, which is how Cue already
  decides a published set has "changes not sent".

## v1.5.25 — 2026-09-19

- **"Fill in song details" now asks first.** Choosing it opens a window showing
  what the song already has — Title, Artist, Key, Tempo, Duration and YouTube,
  with blanks marked *empty* — each with a tick box, all ticked to start.
  Untick anything you'd rather keep as it is and Cue looks up **only** what's
  ticked, then shows what it found for you to apply as before. Asking for just
  the Key no longer does a web search at all, since the key is read from the
  chords.
- Replaces the tick boxes added to the *results* in 1.5.24 — choosing up front
  means Cue never goes looking for something you didn't want in the first place.

## v1.5.24 — 2026-09-19

- **Choose which suggested details to apply.** Every row in **Fill in song
  details** now has a tick box, all ticked to start. Untick the ones you don't
  want — a YouTube link you'd rather pick yourself, say — and the button applies
  only what's left, naming the count (**Apply 4 selected**). Each row still has
  its own **Apply**, which stays the quickest way to take just one.
- The button beside it turns blue and reads **Done** as soon as nothing further
  will be applied — whether that's because everything is applied, or because
  what remains is unticked on purpose.

## v1.5.23 — 2026-09-19

- **AI tools now retry a dropped connection instead of giving up.** An AI
  request that failed to reach Anthropic at all — the "the request didn't
  complete (Failed to fetch)" message — was reported straight to you on the
  first try, even though Cue already retried Anthropic's own "busy" responses
  twice. A dropped connection is the more transient of the two, and is the
  likely reason this turned up on a second identical request: the reused
  connection had quietly been closed at the other end. Cue now retries these the
  same way, so most of them recover without you seeing anything. If you're
  offline it still says so straight away rather than retrying pointlessly.

## v1.5.22 — 2026-09-19

- **"Fill in song details" now shows when there's nothing left to apply.**
  After **Apply all**, that button stayed bright blue as though it still had
  work to do. It now reads **All applied** and greys out — the same way each
  individual **Apply** button already became **Applied** — and the button beside
  it turns blue and reads **Done**, since closing is the only thing left. (It
  stays **Close** until then: leaving early doesn't apply anything.) Edit one of
  the fields afterwards and **Apply all** comes back.

## v1.5.21 — 2026-09-19

- **AI errors now say what actually went wrong.** When an AI tool couldn't reach
  Anthropic, Cue always showed the same sentence — "check your connection" —
  whether you were offline, the request was blocked, or the connection dropped.
  The real reason was thrown away and never recorded. Being offline is now named
  as such, the message carries the underlying reason, and the full error is
  written to the browser console so a recurring problem can actually be traced.
- **Fixed: AI errors were invisible on a phone.** The status line was hidden on
  narrow screens, so a failed AI action simply stopped with nothing on screen.
  It now shows in both layouts.

## v1.5.20 — 2026-09-18

- **Fixed: the white highlight on the panel switcher didn't line up with its
  label.** On the iPhone editor (**Text / Preview / Chords**) and the
  Library / Sets / Setlist pill, the sliding white highlight sat up to 16px off
  the word it was meant to be behind, and could hang past the end of the track.
  The segments were each sizing to their own label — "Library" is wider than
  "Sets" — while the highlight always moved in exact thirds. All segments are
  now equal width, so the highlight lands on its label every time. The pill is
  a little wider as a result, since every segment now matches the longest word.

## v1.5.19 — 2026-09-16

- **QR code for a share link.** The Share dialog has a new **Show QR code**
  button under the link. Anyone in the room can point a phone camera at it to
  open the set, instead of you reading a link out loud. The code is generated
  on your device — nothing is sent anywhere to make it — and it works offline.
  It stays black-on-white even in dark mode, because that is what phone
  cameras can reliably read.
- **Save the QR code as a PDF.** Under the code is a **Save as PDF** button: a
  one-page sheet with the set name, a large code, and the link written out
  underneath. Print it and prop it on a stand or pin it up, instead of holding
  a screen out for people to scan.

## v1.5.18 — 2026-09-11

- **Fixed: Present showed nothing for a PDF you had just loaded.** Loading a
  PDF in the editor and tapping **Present** before saving gave a blank sheet —
  Present reads the file from the song's saved copy, and there wasn't one yet.
  Present now saves the song first, so the sheet is there.
- **Fixed: a false "didn't upload" warning.** Saving a PDF loaded in the editor
  put an amber cloud icon on the Library row, claiming the file had failed to
  reach the cloud — on a song that had never been shared at all. The warning is
  gone; a replaced PDF still re-uploads the next time you publish the set.
  (A song already showing the icon clears it once you publish the set it's in,
  or if you load the PDF again with **⋯ → Replace PDF**.)

## v1.5.17 — 2026-09-11

- **PDF lead sheets now travel in song and set exports.** Exporting (or
  sharing) a song or a set as **JSON** used to write out the PDF song's title
  and nothing else — the sheet itself stayed behind, so the file landed on the
  other device as a blank song. The PDF now rides along inside the file, the
  way it already did in a full **Backup**. Those exports are correspondingly
  larger. Bundles from earlier versions still import as before.
- **Fixed: importing a song or set bundle dropped its settings.** A PDF song
  came back as an empty text song, and **Full Page**, **Imbed**, condensed
  layout and the foot-pedal setting were lost. They now survive the round trip.
- **Start a PDF song from New Song.** A blank new song offers **Load PDF** under
  the placeholder text: pick a file and it becomes a PDF song, with the sheet
  shown in the preview panel and the title filled in from the filename. No need
  to go out to **Import** and come back. The button disappears once you start
  typing.
- **Replace PDF.** A PDF song's **⋯** menu can now swap in a different file —
  a rescan, or a cleaner copy — keeping the song's title, chords, set
  membership and ink. Both this and **Load PDF** take effect on **Save**, so
  **Revert** undoes a file picked by mistake.

## v1.5.16 — 2026-09-08

- **Fixed: Delete did nothing in the installed iOS app.** Deleting songs — one
  from the duplicates list, or a whole checked batch — asked for confirmation
  through the browser's own pop-up, which the installed iOS app silently
  refuses to show. The delete then never ran and nothing on screen explained
  why. Deleting now asks in a normal Cue window, so it works everywhere.
  **Clear ink** in the editor's overflow menu had the same problem and is
  fixed the same way.
- Cancelling a delete from **Find duplicates** now leaves the song in the list,
  instead of removing the row while keeping the song.

## v1.5.15 — 2026-09-05

- **Ask about music is ready for the next question.** The question box now
  clears once you ask (and whenever you reopen Ask from the menu), so a preset
  like **Strumming pattern** no longer leaves its long request sitting in the
  box with no room to type something else.

## v1.5.14 — 2026-09-05

- **Section labels (Verse, Chorus, Bridge…) now match the lyric text size** in
  Preview, Present, and PDF, instead of rendering smaller. They stay bold and
  uppercase, just full size.

## v1.5.13 — 2026-09-05

- **Fixed: adjacent chords fusing in Over-Lyrics.** Two chords with no lyric
  between them — `[C][G]` — used to run together as `CG` on the chord line when
  a song was shown in Over-Lyrics. They now keep a space (`C G`), on both
  lyric and chord-only lines, while normally-spaced chords are unchanged.

## v1.5.12 — 2026-09-05

- **Fixed: "N.C." (No Chord) turning into a C chord.** When a no-chord marker
  (`N.C.`, `NC`, `(nc)`, and the like) shared a chord line with real chords,
  converting chords-above-lyrics to brackets split it and kept only the "C",
  leaving a bogus C chord. These markers are now preserved intact.

## v1.5.11 — 2026-09-05

- **Condense is now reliable and instant — and always keeps the chorus cue.**
  The repeat-collapsing is done in code instead of by the AI, so it no longer
  varies run to run. It keeps a repeated chorus once and marks each later repeat
  with a one-line **(Chorus)** cue (so you always know to sing it), collapses
  back-to-back identical lines with **(x2)**, and only touches *exact* repeats —
  never changing a chord or word. **Expand** writes every cue back out in full.
  (Collapses sections that are separated by blank lines.)

## v1.5.10 — 2026-09-05

- **Condense keeps every chorus cue.** When Condense collapses a repeated
  chorus, it now reliably leaves a one-line **Chorus** marker at each spot it
  recurs — so the performer still sees where to sing it, instead of the repeats
  vanishing. (Strengthened the instructions so a run can't silently drop them.)
- **"Try again — smarter" now works on the in-place tools too.** After **Clean
  up formatting**, **Detect structure**, or **Condense**, an escalate link
  appears next to the status message that re-runs it on the more capable model.
  Handy when a fast-model pass isn't quite right — the in-place tools previously
  had no way to escalate.

## v1.5.9 — 2026-09-04

- **Fixed: Present's duration readout could be minutes off, and differ between
  devices.** The auto-scroll speed tweak (F/S) was saved per-device and applied
  to the duration shown at the bottom of Present, so a device where you'd nudged
  the speed showed a drifted time (the same song read differently on your Mac vs
  iPad). Speed now always starts neutral per song, so the readout matches the
  song's own duration; commit a lasting pace per song with **Save M:SS** as before.
- **Library AI menu.** The Library header's **AI** button now opens a menu with
  **Suggest songs to learn** and **Find duplicates** (finds the same song saved
  twice — spelling/variant aware — with a per-song Delete). Music taste and a
  **Personalize from my library** switch live in Settings → AI. Removed the
  symbol picker from the song-search box (it belongs in the editor).

## v1.5.8 — 2026-09-04

- **Suggest songs to learn.** A new **Suggest** button in the Library header
  recommends real songs to learn next — matched to your instrument, your Playing
  level, and your music taste, and skipping songs already in your library. Each
  pick shows why it fits, a difficulty note, and a link to a real chord source.
- **Music taste in Settings.** A new **Music taste** section (Settings → AI) —
  tap genre chips (Rock, Country, Bluegrass, …) and optionally list favourite
  artists. All optional; with nothing set, suggestions lean on your library.

## v1.5.7 — 2026-09-04

- **New AI tools for song structure.**
  - **Condense (fit to page)** shrinks a long song toward one or two pages —
    converts to compact inline brackets, keeps a repeated chorus once and
    references it later, and collapses back-to-back identical lines with an
    `(x2)` marker, without changing a chord or word. The song then displays in
    this compact form; **Expand** (appears once condensed) writes it back in full.
  - **Detect structure** labels the sections (Verse 1, Chorus, Bridge, …) by
    inserting header lines — never touching a chord or lyric, never changing your
    chord format, and keeping any labels you already added.
  - Both sit in the AI menu, after Clean up formatting.

## v1.5.6 — 2026-09-03

- **Plainer sharing words + a clearer "unsent changes" signal.** The set menu's
  cryptic **Overwrite** is now **Get latest from cloud** (it pulls the cloud copy
  down onto this device), and **Unpublish** is now **Stop Sharing Set**. The tiny
  colour-dots and their legend are gone: a shared set now says its status in
  words on its row — `· Shared`, amber `· changes not sent` (with an amber set
  name) when you have edits you haven't republished, or red `· newer version in
  cloud` when another device is ahead.

## v1.5.5 — 2026-09-03

- **The "from a share" dot turns amber once you've edited your copy.** A song you
  copied from a shared set shows a green link dot; edit it and the dot goes amber,
  so you can tell at a glance which of your shared copies you've personalised.

## v1.5.4 — 2026-09-03

- **Sort a shared set A–Z too.** The shared-set window now has the same
  **Original order / A–Z** toggle as your own setlists — handy for finding a
  song in a big shared collection. It's view-only: it changes how the list and
  Present are ordered here, never the publisher's set.

## v1.5.3 — 2026-09-03

- **Switch a set between its own order and A–Z — without losing your order.**
  Sorting a set alphabetically is now a non-destructive *view*: your hand-built
  order (handy for a big "collection" like every Beatles song) is kept, and
  tapping **Custom** restores it exactly. Previously A–Z overwrote the order for
  good.
- **Shared sets: you choose the version to play.** The follow-along control now
  reads **Following Shared Set** (default — plays the publisher's version of every
  song) or **Including Songs You Edited** (plays your own versions where you have
  them). A song's amber Present circle marks *"you have your own version of this
  one"*; the toggle decides which actually plays, so tapping a song no longer
  forces your copy.

## v1.5.2 — 2026-09-03

- **Follow along with your own copies — now it works, and it's obvious.** Editing a
  song you'd copied from a share used to quietly sever its tie to the original, so
  Present would fall back to the publisher's version even when you asked for yours.
  That link is now kept through every edit. The old checkbox is now an **amber
  "Follow along with your copy"** button, and in the song list any song you've
  edited shows an **amber Present** circle — tap it to play *your* edited, annotated
  version full-screen (even without flipping the whole-set toggle). Songs you
  haven't changed stay on the shared version.

## v1.5.1 — 2026-09-03

- **Kinder behaviour when the network is down.** Cloud actions no longer hang on a
  stalled connection (the shared-set open and the pull/share reads now time out),
  and when something can't reach the cloud you get a plain message — "You appear
  to be offline. Reconnect to the internet and try again." — instead of a spinner
  or a vague error. The rest of Cue (library, editor, Present, your saved songs
  and sets) keeps working offline as before.
- **Update from a share always writes the current sheet.** When you Update a PDF
  song, Cue re-fetches the latest PDF before saving it (falling back to the cached
  copy if you're offline), so an updated lead sheet is never stale.

## v1.5.0 — 2026-09-03

- **Update copies from a shared set.** Once you've copied a shared set, the
  **Copy** button becomes a status: **Up to date** when your copies match the
  share, or **Update** when the publisher has changed it since. **Update** opens a
  per-song list where you choose **Update / Skip** for changed songs and
  **Add / Skip** for new ones, then refreshes your copies **in place** and
  reconciles the set's song order — without ever touching songs you made
  yourself. A content **baseline** captured at copy time distinguishes the
  publisher's edits from your own, so a song you've edited is flagged and never
  overwritten without warning (choose Skip to keep yours).

## v1.4.3 — 2026-09-03

- **Present panel — clearer, snappier controls.**
  - **F / S** (scroll faster/slower) now swing **±20%** per press (was ±10%), and a
    brief **"Scroll 120%"** readout floats above the panel so the change is visible.
  - **Reliable tap feedback:** A−/A+, Prev/Next and F/S now flash on tap (driven
    from the click, so it registers on iPad where CSS `:active` didn't). A−/A+
    also show a **"Text 30px"** readout.
  - **Count-in** now pulses once per beat across the two-bar count (using the
    song's tempo/time signature), so it reads as a deliberate count, not a flicker.
  - **Bottom row** replaces the clipped "Duration …" with **"Save M:SS"** (own song,
    speed changed) or just the time — and shared songs show the time too.

## v1.4.2 — 2026-09-02

- **"Try again — smarter model" on more AI actions.** The on-demand Opus retry now
  also appears on **Transposing advice**, **Fill in song details**, and **Add
  missing chord shapes** — the judgment/accuracy-heavy actions where a stronger
  model most helps. Clean-up and Find keep the fast default only.

## v1.4.1 — 2026-09-02

- **AI: Strumming pattern.** A one-tap action in the AI menu suggests a strumming
  (or picking) pattern for the song as text (D/U/x/-), matched to the time
  signature, tempo, instrument and your playing level.
- **AI: "Try again — smarter model."** When an Ask/Strumming answer looks off, a
  button re-runs it on the more capable model (Opus) — on demand only, so the
  everyday default stays the fast, cheaper model.

## v1.4.0 — 2026-09-02

- **Chords as diagrams ("Imbed").** A per-song **Imbed** toggle — boxed with the
  Format button, Over-Lyrics only — replaces the chord *names* above the lyrics
  with their chord *diagrams* (Doctor-Uke style). It shows in the editor
  **Preview**, in **Present** (diagrams scale with the font), and in **single-song
  PDF export**. Wide screens only (Mac/PC/iPad/tablet). Undefined chords fall back
  to the name; custom shapes and each chord's selected voicing are honored
  everywhere.
- **Readable chord color.** A default black chord color now renders **white on a
  dark theme** (and white → black on light) so chords and diagrams never disappear
  into the background — across the editor, both chord panels, and Present. PDFs
  print **black & white**.
- **Fix:** embedded diagrams now use your **custom** shapes and chosen voicings,
  not just the built-ins; and PDF page breaks no longer split a diagram line
  across two pages.

## v1.3.2 — 2026-09-01

- **AI "Clean up formatting" preserves musical notation.** It no longer strips
  slash chords / rhythm slashes (`/`), strum arrows (`↓ ↑`), bar lines, repeats,
  and other marks — and it's fed your **Ω symbol palette** as an explicit
  keep-list, so your acceptable characters always survive. It now only removes
  obvious website clutter and leaves content alone.
- **Ω symbol palette on Library search.** An **Ω** button beside the song search
  lets you insert palette characters (`° ♭ ↓ /` …) straight into a search — no
  more copy-pasting them from a song, which was the only way on iPad.

## v1.3.0 — 2026-08-31

- **AI assistant (optional, bring-your-own-key).** A new **AI** menu in the editor
  and a matching button on the setlist, powered by Claude. It's opt-in: add your
  own Anthropic API key in **Settings → AI** (stored only on this device, never in
  exports/backups), pick a **Playing level** (Beginner–Pro), and the greyed AI
  button lights up. Editor actions: **Find music online** (instrument-aware web
  search for chord sources), **Clean up formatting** (tidies a pasted chart
  without changing chords/lyrics), **Fill in song details** (title/artist/key/
  tempo/duration + a real YouTube link), **Add missing chord shapes** (proposes
  voicings for undefined chords, shown as diagrams, added to your custom library
  on approval), **Transposing advice** (key/capo suggestions with one-tap Apply),
  and **Ask about music…** (a streaming Q&A pop-up). Setlist actions: **Suggest
  set order** (with Apply) and **Estimate set time** (a reasoned breakdown —
  music, gaps, break, top/tail — that fills unknown song lengths). Runs on your
  own API account; nothing runs or is charged without a key.

## v1.2.11 — 2026-08-31

- **Email a song or set.** New **Share… (email .json)** option in the Library and
  Sets export menus. On iPad, Android tablets, Windows Chrome and Mac Safari it
  opens the share sheet so you can pick Mail — the `.json` is attached and the
  subject filled in. On browsers that can't share a file it stays hidden and the
  plain `.json` download is used instead.

## v1.2.10 — 2026-08-31

- **Faster updates.** Cue now re-checks for a new version whenever it returns to
  the foreground (reopened from the background / window refocused), so the
  "Update Cue" prompt appears promptly instead of possibly waiting up to a day.

## v1.2.9 — 2026-08-31

- In a shared set, each song's key is now labelled simply **"Key"** (was "View
  key") — the key you play it in.

## v1.2.8 — 2026-08-31

- **Pasting a share code saves it.** Opening a set from Sets → "Paste a share
  link" now bookmarks it automatically under **Shared with me** and takes you
  straight in — no separate bookmark step.

## v1.2.5–v1.2.7 — 2026-08-30

- **Shared-link landing screen.** Opening a share link now first offers **Continue
  to set** (follow along in the browser) or the set's **code with Copy** (to save
  it in your own Cue). Skipped once you've continued or bookmarked it.
- **Roomier editor on phones.** Present, Find, Save and Revert collapse to icons,
  Display shows "FP", and the format toggle sits inline on the compact toolbar.

## v1.2.3–v1.2.4 — 2026-08-30

- **New selection UX.** The "Select" mode is gone — every song and set row has a
  checkbox that's always visible, with a select-all checkbox and an "N selected"
  clear. Row taps keep their old job (highlight / open the ⋮ menu, or activate a
  set). Export moved up beside New Song / New Set; a new **Checked** sort floats
  ticked rows to the top.

## v1.2.0–v1.2.2 — 2026-08-30

- **Share PDFs across people.** A shared set's PDF lead sheets now come through to
  whoever opens the link (and copying the set brings the PDFs into their library),
  not just to your own other devices. Publishing re-uploads any missing bytes,
  unpublishing cleans them up, and PDFs work in Safari Private Browsing.

## v1.1.0 — 2026-08-30

- **Scrollable PDFs + Full Page mode.** A per-song **Full Page** toggle: off (the
  default) scrolls; on shows discrete full pages. PDFs can scroll like text songs.
- **Chords for PDFs.** Type the chords used into a PDF song and its chord diagrams
  appear (toggle on/off); the diagrams stay at the printed key.
- **Annotate PDFs.** The ink overlay now works over PDF lead sheets in Present.
- **Pedal mode is a global setting.** "Foot pedal advances by Screen / Songs"
  lives in Settings; the per-song **Full Page** toggle handles page turns.
- **Editor rework.** "View Key" is now **Transpose**; the two format buttons
  merged into one **Format** control that also auto-senses on paste; **Transpose
  source** bakes the transpose into the text.
- **PDF-safe backups.** Backup/Restore now includes PDF bytes.

## v1.0.10 — 2026-08-29

- **Fix: deleting a set works again.** A coding error introduced with the
  unpublish-before-delete step (v1.0.8) made the Delete button do nothing for
  every set. Deleting sets — published or not — now works as expected.

## v1.0.9 — 2026-08-29

- **Fix: deleting a set works again.** The delete confirmation is now an in-app
  window instead of the system pop-up, which the installed app on iPad/iPhone
  was suppressing — so the delete silently did nothing. Deleting a set (and the
  unpublish-first step for a shared set) now completes as expected.

## v1.0.8 — 2026-08-29

- **Unpublish a shared set before deleting it.** Deleting a published (shared)
  set now opens a window explaining it must be unpublished first, with an
  **Unpublish** button right there — so deleting a set can't leave a live share
  link stranded. Unpublished sets delete as before.

## v1.0.7 — 2026-08-29

- **One share link per set.** Sharing a set now always shows a single link —
  creating it the first time and reusing it after — so a set can no longer
  accumulate multiple links. "Stop sharing" turns the link off (reversible);
  sharing again mints a fresh single link.

## v1.0.6 — 2026-08-28

- **Fix: "Add to Set" now always asks which set.** It previously could add
  songs to whichever set was active in the background rather than the one you
  meant — surfacing as a confusing "already in <other set>". Now it always opens
  the set picker, and both messages name the exact set you chose
  ("Added N songs to …" / "… is already in …").

## v1.0.5 — 2026-08-27

- **PDF lead-sheet songs.** Import a PDF (e.g. a jazz chart that can't be typed
  as ChordPro) as a song and present it fit-to-page, turning pages with the tap
  zones or a foot pedal. Songs now carry a per-song **Foot pedal turns**
  setting (Pages vs Songs). PDFs sync to your own devices; sharing PDFs with
  other users is coming next.
- **Page turn size** gains a **3/4** option — Full / 3/4 / 1/2 (was Full / Half).
- **Chords:** recognizes more spellings — `A7aug`/`aug` and `dim` after a
  degree, and the `+` / `°` symbols. Previously one such chord turned its whole
  chord line to plain text.
- **Fix:** creating a **New Set** now selects it, so adding a song right after
  no longer lands it in the previously-active set (which showed as a confusing
  "already in <other set>").

## v1.0.4 — 2026-08-25

- **Half-page turns in pedal paging mode.** A new **Page turn size** choice
  (Settings → Present: Full page / Half page) sets how far each Next / Previous
  press moves — a whole screen or half a screen. Half page reuses the same glide
  setting. Default is Full page.

## v1.0.3 — 2026-08-25

- **Smooth page turns in pedal paging mode.** Within-song page turns can now
  glide to the next screen instead of jumping. A **Page turn glide** slider
  (Settings → Present, 0–2000 ms, default 550) sets the speed — 0 is an instant
  jump. Crossing into a new song stays an instant cut, and two quick presses
  still advance two full screens.

## v1.0.2 — 2026-08-25

- **Page-turner pedal support.** Bluetooth page-turner pedals (which pair as
  keyboards) now drive Present mode with no setup — Next is → / ↓ / Page Down,
  Previous is ← / ↑ / Page Up, and a held pedal turns one page, not several.
- **Pedal paging mode** (Settings → Present, off by default). When on, Next /
  Previous page through the current song by a screenful (with a small overlap)
  instead of skipping songs, advancing to the next/previous song only at a
  song's bottom/top; auto-scroll is turned off in this mode. The mode also
  applies to the on-screen ◀ / ▶ and the keyboard, not just a pedal.
- **Share links** are safer against mistakes: Copy is a clear primary button,
  and Revoke sits apart and now takes a second confirming tap.
- **Shared-set header** shows the Cue app icon (tap to open Cue) in place of
  the plain "Cue" text.

## v1.0.1 — 2026-08-23

- **Settings — clearer labels.** The **Exports** section is now marked
  **(Chrome Only)**, since its save-to-folder option only exists in Chromium
  desktop browsers. **Account** is renamed **Cloud Account (Optional)** so it no
  longer implies an account is required to use Cue. **Accidentals** is renamed
  **Sharps / Flats** to match the buttons beneath it.
- **Documentation.** The in-app manual now covers the multi-instrument chord
  diagrams (Ukulele / Baritone / Guitar) and offline use / updates, and no
  longer references the removed auto-detect-key ("wand") feature.

## v1.0.0 — 2026-08-22

- First official release.
- **Multi-instrument chord diagrams** — choose Ukulele (GCEA), Baritone (DGBE),
  or Guitar (6-string EADGBE) in Settings, with a per-instrument custom chord
  library.
- Full ChordPro editing, View Key transposition, sets & setlists, Present mode,
  PDF/JSON/ChordPro export, optional cloud sharing, and offline support.
