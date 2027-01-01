# Cue

A ChordPro song sheet manager for musicians. Organize your songs into setlists, transpose on the fly, and perform in full-screen mode — all from the browser with no account required.

**Live app:** https://cue-app-nine-sigma.vercel.app

---

## Features

### Song Library
- Store unlimited songs in ChordPro format (`[Chord]` over lyrics or inline)
- Search by title or artist
- Sort by title, artist, key, or date added
- Filter by key — tap any key chip to show only songs in that key
- Single-tap a song to select it for batch export or delete
- Double-tap a song to open it in the editor
- **Present** from any row's ⋯ menu — Next/Previous then navigate the visible list from that song

### Editor
- Full ChordPro editing with live chord preview
- **Chord display modes:** over-lyrics or inline brackets
- **View Key:** transpose the display without altering the saved text — choose any key and the chords render shifted in real time
- **Make Permanent:** writes the transposed chords back into the song text
- **Character ruler:** a passive scale above the text box — ticks every 5 columns, labels every 10, and a marked target width showing where Present wraps lyric lines. Long lines scroll horizontally rather than wrapping, and the ruler scrolls with them
- **Chord diagrams:** fingering diagrams for a selectable instrument — GCEA ukulele, DGBE baritone, or 6-string guitar (EADGBE), or off — with adjustable size; supports a per-instrument custom chord library
- **Imbed (chords as diagrams):** a per-song toggle (boxed with Format, over-lyrics only, wide screens) that renders each chord's *diagram* above the lyric instead of its name — in the Preview, Present, and single-song PDF export. Honors custom shapes and the chosen voicing; undefined chords fall back to the name
- **Readable chord color:** a default black chord color flips to white on a dark theme (and back), so chords and diagrams stay visible; PDFs print black &amp; white
- **Chord label size:** a −30%…+30% preference that sizes chord names above lyrics, and — with Imbed on — the letters above each shape, leaving the shapes themselves unchanged, so a name can be made readable from a stand without the diagrams growing to match
- **Tap Tempo:** tap a button in rhythm to set BPM; pick a real time signature (4/4, 3/4, 6/8, 5/4 …); preview with a metronome click
- **YouTube URL:** paste any YouTube link in the metadata bar; a YouTube button appears in the toolbar to open the embedded player in an overlay
- **Prev / Next navigation:** when a song is opened from the library list or a setlist, arrow buttons let you move between songs without going back to the library
- **Present** button launches full-screen performance mode for the current song or the full setlist

### Metadata fields
Title · Artist · Key · Tempo / BPM · Time Signature · Duration · YouTube URL

### Sets & Setlists
- Create named Sets (one per venue, event, or rehearsal)
- Duplicate a Set (copy icon on the row) — a fresh local set sharing the same songs, under a `(2)` name; never auto-published
- Drag songs within a set to reorder
- Active set loads into the Setlist panel; double-tap any song to open it
- Setlist highlight follows Prev/Next navigation in the editor
- **Present** from the setlist for a continuous full-screen show

### Present Mode
- Full-screen, distraction-free view of chord sheets
- **One floating panel, two tabs** — a draggable panel of 54px round buttons over the song, headed by a single button that switches between them. It shows the icon of where it takes you (a wrench on the controls, a gauge on the tools) and swaps to the other as you press, so one press teaches the pairing without a label:
  - **Controls** — A−/A+ text size, ◀/▶ song navigation, F/S scroll speed, a two-bar count-in, auto-scroll, and Save speed
  - **Tools** — Present settings, Edit, Full Page / Scroll, YouTube, ink annotation, chord diagrams

  These tools used to sit in a fixed column down the left edge. That column needed about 490px and a phone in landscape has 400–440, so the bottom of it fell off the screen; being in a draggable panel also lets them be pulled clear of the dynamic island. Selected tab, position and collapsed state persist per device; the panel fades when idle and wakes on any touch, and collapses to a small pill: a dial or wrench that reopens it on that tab, above Scroll/Pause (the dial or wrench alone where auto-scroll is off). Buttons dim when unavailable (first/last song, min/max size, no tempo).
- **Exit is pinned alone in the top-left** and never moves — it is the only pointer route out of Present (`Esc` is the keyboard fallback)
- **Nothing renders under the chord panel.** The content area stops where the docked panel starts. Opening the panel **scales the type** rather than re-wrapping it: column and font shrink together, so characters-per-line is unchanged, every line break stays where it was, and annotations scale with the words. Where there is too little room to split the stage — a phone in portrait — the panel floats over full-width lyrics instead, and the lyrics can be scrolled out from under it
- **The lyric column is sized per song**, to its own widest rendered line rather than a fixed 65 characters — on every layout, so the chord panel shrinks the type only as far as the song's longest line actually requires (capped there, and floored by the title block so a narrowing column can never wrap the header and strand ink). A narrow song is no longer capped at a smaller font than it needs
- **Tap any chord to peek at its shape** — the diagram appears just above that chord (flipping below near the top of the screen) and follows the lyrics as they scroll; it goes away on the next tap or after five seconds. Uses the same resolver as the chord panel, so it honours custom shapes and the song's chosen voicing; a chord with no shape says "Not listed". The tap is read in the capture phase, so the ink overlay keeps every pen event
- Auto-scroll **pauses in place** and resumes from that point — only a song change resets to the top
- Keyboard: `←`/`→` songs, `+`/`−` text size, `space` auto-scroll, `Esc` exit
- Edit drops back into the editor at the current song; Save returns to presentation
- YouTube player available per song during performance
- **Present from the Library** walks the library: Next/Previous move through the list in the order and filter on screen, starting from the song you picked — the same way presenting from a setlist does

### Cloud Sync & Sharing
Optional, and off unless Supabase env vars are set. The tables, the Storage bucket and what a *new* table needs granted since Supabase's 2026-10-30 change are documented in [`supabase/README.md`](supabase/README.md). Everything above works with no account; an account is only needed to publish or pull. Sign in via **Settings → Cloud Account (Optional)** (magic link — `signInWithOtp` with `shouldCreateUser: false`; accounts are provisioned in the Supabase dashboard, not by self-signup).

| Action | Control | Effect |
|---|---|---|
| **Publish** | ☁↑ on a set row | Upserts the set + its songs to the cloud (`sets`, `songs`, `set_songs`). Republish to sync later edits — an amber dot marks unpublished local changes |
| **Share** | 🔗 on a published set | Generates a private `/shared/:token` link (`crypto.randomUUID()`, 32 hex chars). Multiple links per set; each can be revoked individually |
| **Revoke** | Revoke in the Share dialog | Sets `revoked = true` on that token; the link stops resolving. Revoked links are hidden from the list |
| **Unpublish** | ☁✕ on a set row | Deletes the cloud set; `set_songs` and `set_shares` go via `ON DELETE CASCADE`, and orphaned songs are cleaned up. The local copy is untouched |
| **Pull** | ☁↓ on a set row, or in the Sets header | Brings your own cloud set back onto this device |

**Pull** matches on **set id and overwrites in place** — it's your set returning to another of your devices, deliberately unlike the shared viewer's *Copy to library*, which mints fresh ids because it's someone else's set. The Sets-header control lists your cloud sets (`listCloudSets`) for a device that has no local copy yet.

Scope of a pull: the set's name/order and the songs it references are overwritten by id; referenced songs missing locally are added; **songs outside the set are never touched** — it is never a library-wide replace. **Annotations survive** — ink lives in a separate IndexedDB store keyed by song id, and a pull only writes the `songs`/`sets` stores.

**Staleness guard** — before overwriting, Cue compares **per entity**, not in aggregate: the local set's `updatedAt` against the cloud set's `updated_at`, and each shared song id against its cloud counterpart. Aggregate max-vs-max would let a newer cloud *set row* mask an older cloud *song* and silently destroy a local edit. If anything local is newer it names it — *"This device has newer changes to: Blue Moon, Five Foot Two. Pulling will discard them. Continue?"* — and is **advisory**, not a block.

> The shared viewer (`/shared/:token`) is deliberately auth-free: it renders no sign-in affordance and passes `hideAccount` to the Settings panel. Annotations are never included in a shared set.

### Export
| Command | Output | Contents |
|---|---|---|
| Export Song (.cho) | `.cho` ChordPro file | Single song |
| Export Song (.json) | `.json` bundle | Song with all metadata and settings |
| Export Songs (.zip) | `.zip` of `.cho` files | Selected songs |
| Export Songs (.json) | `.json` bundle | Selected songs |
| Export Set (.json) | `.json` bundle | Set + all its songs + custom chords |
| Export Sets (.json) | `.json` bundle | All sets + songs + custom chords |
| Export Setlist (.csv) | `.csv` | Title, Artist, Key — one row per song |
| Export PDF | `.pdf` | Formatted chord sheet via @react-pdf/renderer |
| Backup | `.json` backup | All songs + sets + custom chords |

All export functions read fresh data from IndexedDB at export time, so recently saved changes (including YouTube URLs) are always included.

### Import
- **ChordPro files** (`.cho`, `.chopro`, `.txt`) — parses `{title:}`, `{artist:}`, `{key:}`, `{tempo:}`, `{duration:}`, `{timesig:}` directives
- **Song JSON** (`.json`, type `cue-song`) — single song with conflict prompt (overwrite / duplicate / skip)
- **Set JSON** (`.json`, type `cue-set`) — set + songs + custom chords; always imports as new entries
- **Multi-set JSON** (`.json`, type `cue-sets`) — multiple sets + songs + custom chords; prompts to **skip duplicates** (reuse existing songs by title match) or **allow duplicates** (import everything as new)
- **Backup JSON** (`.json`, type `cue-backup`) — prompts to replace library (preserves original UUIDs and timestamps) or merge: merge resolves conflicts by UUID, keeping the copy with the newer `updatedAt`; shows a summary of added / updated / unchanged records
- **PDF** (`.pdf`) — read before it comes in: a chord chart can be loaded as text or kept as a page, and a songbook gets a report and a page picker to split it into songs. Artist, YouTube link, capo and a printed key ("Key: G") are filled in
- **MobileSheets set list** (`.msf`) — the set and its songs. Snippets come in as only their own pages; chord charts and whole songbooks ask, as a PDF does
- **OnSong** (`.onsong`, `.backup`) — a song, a set, or a library backup whose sets and books you choose from. Reads the backup's SQLite database itself (`sqliteRead.js`); keeps each song's written key and shows the key OnSong had it in
- **SongbookPro** (`.sbp`, `.sbpbackup`) — a shared set, or a library backup whose sets you choose from. Chords are shown over the words; drawings don't come across, so the songs that had them go in a set named *Had drawings in SongbookPro*
- **ZIP** (`.zip`) — songs of any kind above, in any folder, such as Cue's own ZIP export. Opened first (`zipImport.js`), then each goes in as if picked itself; asks about a book and duplicates once. An OnSong backup named `.zip` is still read as one
- Multi-file import: select multiple files at once; each is processed in turn

### AI Assistant (optional, bring-your-own-key)
Opt-in Claude-powered helpers, gated on a user-supplied Anthropic API key saved in **Settings → AI** (`cue:anthropic_key`, device-only). Calls go directly from the browser to the Anthropic Messages API (no backend); a **Playing level** pref (`aiLevel`) tunes the tone. All AI access is behind `src/lib/ai.js`, so a future move to a shared-key server proxy is a localized change.
- **Editor** (AI menu): Find music online (web search, instrument-aware), Clean up formatting, Fill in song details (title/artist/key/tempo/duration/YouTube), Add missing chord shapes (writes to the per-instrument custom library after review), Transposing advice (key/capo, one-tap Apply), Ask about music (streaming Q&A)
- **Setlist**: Suggest set order (with Apply), Estimate set time (reasoned breakdown that fills unknown song durations), Suggest songs for this set (recommendations scoped to what the set already is — its genre, era, energy and key/tempo range — rather than to your taste)
- Model: Claude Sonnet 5. The AI button is muted (not hidden) without a key; nothing runs or is billed until a key is saved.
- **Every tool streams**, even the ones that want JSON rather than live text, because a non-streamed call can say nothing about its own progress — the web searches happen inside the one request and only the finished answer comes back. `streamClaude` reports text deltas and server-side search (`server_tool_use` → `web_search_tool_result`) separately.
- **Progress is counted, never estimated.** `jsonProgress`/`countKeys`/`countItems`/`countOrder` in `src/lib/ai.js` supply the numerator; the denominator is exact where the reply's shape is fixed (its keys; a permutation of *n* songs) and a documented cap where it is not (8 suggestions, 5 sources). `echoProgress` covers the two tools that hand the chart back, measuring characters returned against characters sent. `src/utils/aiStage.js` turns an event into a label, a detail line and a percentage, and is shared by both views so no two bars can disagree. Find duplicates has no denominator and renders indeterminate (`AiProgress percent={null}`).
- **Cancellable.** Both transports take an `AbortSignal` in the body; `useAiAbort` holds one controller per named action, and every dialog's close path cancels. `aborted` is the one error code callers swallow — no message, no retry offer, and no result state, which is what stops a closed dialog reopening when its request lands.

### Supporting Cue and suggestions
- A card at the foot of Settings has a **Support Cue** button, which opens PayPal in the browser, and a **Send a suggestion** button, which starts an email to usecueapp@gmail.com. Each also has a QR code to scan with a phone. Cue takes no payment, runs no payment code and stores nothing — both are outbound links and nothing more.

### Welcome and Cue University
The first time Cue opens, a welcome window offers the Getting Started video, the Make It an App video (unless Cue is already installed) and **Cue University**, the list of narrated videos. It shows once (remembered in `localStorage`); the graduation cap in the Library header opens the videos at any time.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Framework | React 19 + Vite 8 |
| Styling | TailwindCSS 4 |
| Storage | IndexedDB via `idb` |
| PDF | `@react-pdf/renderer` v4 |
| Icons | `lucide-react` |
| Zip export | `fflate` |
| Deploy | Vercel |

### Platform-adaptive UI

Cue uses CSS pointer/hover media queries — not user-agent sniffing — to serve appropriate sizing for each input type:

| Tailwind variant | CSS | Behaviour |
|---|---|---|
| `pointer-coarse:` | `@media (pointer: coarse)` | Touch primary (phone, iPad without Pencil): 44 px+ targets, no hover reliance |
| `pointer-fine:` | `@media (pointer: fine)` | Mouse/trackpad: denser toolbar sizing (h-8/h-9), hover states meaningful |

**Convention:** write the base class at touch size (44 px), add a `pointer-fine:` shrink for desktop density.  Any button hidden by `opacity-0 group-hover:opacity-100` must also carry `pointer-coarse:opacity-100` so it remains reachable on touch.

Variants are defined in [`src/index.css`](src/index.css).

### Round-button controls

Menu and toolbar actions across the app share one control — [`RoundButton`](src/components/RoundButton.jsx) — which owns the fill palette and size tiers so no surface re-derives them. Two shapes: a **circle** for icon-only actions, and an auto-width **pill** (`pill`) for icon + label. The hit area is always padded to at least `MIN_TOUCH_TARGET` (44 px) even when the visual is smaller, and it uses `aria-disabled` rather than the `disabled` attribute so a disabled control still receives pointer events (the Present panel must stay draggable from any point).

| Size tier | px | Used by |
|---|---|---|
| `ROUND_SIZE_ACTION` | 44 | Top app headers (Library, editor, shared-set), Present's pinned Exit, chord strip |
| `ROUND_SIZE_COMPACT` | 36 visual / 44 hit | Dense panel & toolbar sub-headers (Select / New Song, Select / New Set, Setlist Present / Edit, editor Preview / Chords toggles) |

| Fill | Value | When |
|---|---|---|
| `ROUND_FILL_NIGHT` | translucent grey | Dark chrome, and any control sitting over content |
| `ROUND_FILL_DAY_CHROME` | `#374151` opaque slate | Light **chrome** (menu bars) — the translucent day fill composites muddy on light backgrounds, so buttons on solid chrome use an opaque slate for legible white glyphs |
| `ROUND_FILL_DAY` | translucent grey | Light surfaces that sit **over content** (e.g. lyrics) rather than chrome |
| `ROUND_FILL_ACTIVE` | indigo | On / anchor states — active toggles (Preview On, Chords On), primary actions (New Song, New Set, Present), the editor Exit anchor, a set bookmark when saved |

Icon-only anchor and toggle circles turn indigo when active; neutral actions keep the chrome fill. Present-launching buttons everywhere use the same `Tv` glyph; navigation uses the shared `TriangleLeft` / `TriangleRight` leaves. `PillLabel` is the shared white label span inside a pill.

### Segmented selectors

Tab-style choices share one control — [`SegmentedControl`](src/components/SegmentedControl.jsx): a rounded track of equal segments with a single thumb that slides behind the active one. The track is an inline **grid** of `1fr` columns rather than flex, so every segment takes the widest label's width and the thumb's "one Nth of the track" maths stays true; with flex, segments settle at their own label widths and the thumb drifts off its label.

| Size | Height | Used by |
|---|---|---|
| `sm` | 32 | Compact inline choices (setlist and sharing order) |
| `lg` | 44 | Text-only bars; equals `MIN_TOUCH_TARGET`, so it needs no extra hit padding |
| `stack` | 42 | Icon above label — Library / Sets / Setlist, the editor's Text / Preview / Chords, the Setlist's Custom / A–Z, a shared set's Original / A–Z. (Present's panel switches with a single swapping button instead, to save height in landscape.) |

An option may carry an `icon`. At `stack` it sits above the label; at the other sizes it replaces the text and `label` becomes the accessible name.

`stack` is 42 rather than a rounder number because it heads Present's floating panel, whose Controls tab then comes to exactly 402px — a phone's landscape viewport. One notch taller and the Save speed row starts leaving the screen. The editor's Chords tab uses a hand-drawn chord diagram on lucide's 24px grid; fret lines and lucide's 2px stroke are deliberately absent, because at 18px a dot on a 2px string is just a thickening of it.

### Storage layout
| Store | Key | Contents |
|---|---|---|
| IndexedDB `songs` | song id | `{ id, metadata, text, type ('text'\|'pdf'), pdf?, fullPage?, embed?, chordStyle, previewMode, diagramScale, chordPrefs, displayKey, copiedFrom?, createdAt, updatedAt }` |
| IndexedDB `sets` | set id | `{ id, name, songIds[], sortMode, createdAt, updatedAt }` |
| IndexedDB `pdfs` | song id | Raw PDF bytes for `type: 'pdf'` songs (`{ songId, blob }`). Local-only; synced to Supabase Storage on publish, pulled when missing. Falls back to an in-memory cache where IndexedDB blob writes are refused (e.g. Safari Private) |
| IndexedDB `annotations` | song id | Device-local ink strokes (text and PDF songs). **Never** exported, published, or shared; survives a cloud pull overwriting its song |
| `localStorage` | `cue_custom_chords:<instrument>` | Custom chord fingerings, namespaced per instrument (`ukulele_gcea`, `baritone_dgbe`, `guitar`) |
| `localStorage` | `cue_hidden_chords:<instrument>` | Built-in shapes the user has hidden, per instrument |
| `localStorage` | `cue:schema_version` | Current schema version (integer) |
| `localStorage` | `cue:onboarding_done` | Flag — the welcome window has been seen |
| `localStorage` | `cue_prefs` | Theme and other user preferences (incl. `aiLevel` — the AI Playing level) |
| `localStorage` | `cue:anthropic_key` | User's own Anthropic API key for the optional AI features — device-only, never exported/backed up or synced |
| `localStorage` | `cue:draft` | In-progress editor text, written on every keystroke |
| `localStorage` | `cue:published_sets` | `{ [setId]: isoTimestamp }` — last publish/pull per set; drives the amber "unpublished changes" dot |
| `localStorage` | `cue:shared_with_me` | Bookmarked `/shared/:token` links (viewer side) |
| `localStorage` | `cue:shared_continued` | Share tokens whose landing gate the viewer has passed (skips the gate on repeat visits) |
| `localStorage` | `cue:present_font_px` | Present-mode lyric font size |
| `localStorage` | `cue:present_controls_pos` | `{ x, y }` — floating control panel position |
| `localStorage` | `cue:present_controls_collapsed` | `'1'` / `'0'` — panel collapsed to its pill |
| `localStorage` | `cue:yt_player_pos` | `{ size, x, y }` — YouTube mini-player position |
| `sessionStorage` | `cue:setlist_selected_id` | Highlighted song in Setlist panel |
| `sessionStorage` | `cue:lib_highlighted_id` | Highlighted song in Library panel |

### Schema versioning & migrations

The current schema version is **3**. Migrations run automatically on app load, guarded by `cue:schema_version` in `localStorage`.

| Version | Change |
|---|---|
| 1 | Initial IndexedDB schema; songs and sets identified by `crypto.randomUUID()` IDs; sets reference songs by UUID in `songIds[]` |
| 2 | Added `createdAt` / `updatedAt` ISO-8601 timestamps to every song and set. Existing records are stamped at migration time using the legacy `savedAt` field where available. Backup exports include `schemaVersion`; backup merge resolves conflicts by UUID, keeping whichever copy has the newer `updatedAt`. |
| 3 | Added the song `type` discriminator (`'text'` \| `'pdf'`), the per-song `fullPage` flag, and a new `pdfs` object store for PDF lead-sheet bytes. Existing songs migrate to `type: 'text'`. Backups are `version: 3` and embed PDF bytes as base64 under `pdfs`; older backups (no `pdfs`) still restore. |

---

## Development

```bash
npm install
npm run dev       # start dev server
npm run build     # production build → dist/
vercel --prod     # deploy to production
```

---

## Credits

Cue began as a fork of [Lyric-app](https://github.com/mwazl/Lyric-app) by mwazl. The parts that remain are used under the MIT License; its copyright and permission notice is in [third-party-notices.txt](public/third-party-notices.txt), which also ships with the app. That license covers those parts only, not the rest of Cue.
