import { GETTING_STARTED_VIDEO, SHARED_SET_VIDEO, IMPORTING_VIDEO, BOOKS_VIDEO, EDITING_VIDEO, AI_VIDEO, INSTALL_VIDEO, EXPORT_VIDEO, DRIVE_VIDEO, PHONE_VIDEO } from './videoLink.js';

function manualHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Cue — User Manual</title>
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    font-size: 13px;
    line-height: 1.6;
    color: #1a1a1a;
    background: #fff;
    padding: 36px 48px;
    max-width: 760px;
    margin: 0 auto;
  }

  /* Cover */
  .cover {
    display: flex;
    flex-direction: column;
    justify-content: center;
    min-height: 220px;
    border-bottom: 2px solid #6366f1;
    padding-bottom: 28px;
    margin-bottom: 36px;
  }
  .cover-title { font-size: 40px; font-weight: 800; color: #6366f1; letter-spacing: -1px; }
  .cover-sub   { font-size: 18px; color: #555; margin-top: 6px; }
  .cover-meta  { font-size: 12px; color: #888; margin-top: 18px; }

  /* Headings */
  h1 { font-size: 22px; font-weight: 700; color: #111; border-bottom: 1.5px solid #e5e7eb;
       padding-bottom: 6px; margin: 32px 0 14px; page-break-after: avoid; }
  h2 { font-size: 15px; font-weight: 700; color: #374151; margin: 22px 0 8px; page-break-after: avoid; }
  h3 { font-size: 13px; font-weight: 600; color: #4b5563; margin: 16px 0 6px; page-break-after: avoid; }

  /* Body */
  p  { margin-bottom: 9px; }
  ul, ol { margin: 8px 0 10px 20px; }
  li { margin-bottom: 4px; }
  strong { font-weight: 600; }

  /* Inline code */
  code {
    font-family: 'Menlo', 'Courier New', monospace;
    font-size: 11.5px;
    background: #f3f4f6;
    border: 1px solid #e5e7eb;
    border-radius: 3px;
    padding: 1px 4px;
    color: #1a1a1a;
  }

  /* Code blocks */
  pre {
    background: #f8f9fa;
    border: 1px solid #e5e7eb;
    border-left: 3px solid #6366f1;
    border-radius: 4px;
    padding: 12px 14px;
    font-family: 'Menlo', 'Courier New', monospace;
    font-size: 11.5px;
    line-height: 1.55;
    overflow: auto;
    margin: 10px 0 14px;
    page-break-inside: avoid;
  }

  /* Tables */
  table { width: 100%; border-collapse: collapse; margin: 10px 0 16px; page-break-inside: avoid; font-size: 12.5px; }
  th { background: #f3f4f6; font-weight: 600; text-align: left; padding: 7px 10px;
       border: 1px solid #d1d5db; }
  td { padding: 6px 10px; border: 1px solid #e5e7eb; vertical-align: top; }
  tr:nth-child(even) td { background: #fafafa; }

  /* Tip callout */
  .tip {
    background: #eff6ff;
    border-left: 3px solid #3b82f6;
    border-radius: 4px;
    padding: 10px 14px;
    margin: 10px 0 16px;
    font-size: 12.5px;
    page-break-inside: avoid;
  }
  .tip strong { color: #1d4ed8; }

  /* Save-as-PDF hint (screen only) */
  .save-hint {
    background: #eef2ff;
    border: 1px solid #c7d2fe;
    border-radius: 6px;
    padding: 10px 14px;
    margin-bottom: 28px;
    font-size: 12.5px;
    color: #3730a3;
  }
  .save-hint strong { color: #312e81; }

  /* TOC */
  .toc { background: #f9fafb; border: 1px solid #e5e7eb; border-radius: 6px;
         padding: 18px 22px; margin-bottom: 32px; page-break-inside: avoid; }
  .toc-title { font-size: 13px; font-weight: 700; color: #374151; margin-bottom: 10px; }
  .toc ul { list-style: none; margin: 0; padding: 0; }
  .toc li { padding: 2px 0; }
  .toc .toc-h1 { font-weight: 600; margin-top: 6px; }
  .toc .toc-h2 { padding-left: 16px; color: #6b7280; font-size: 12px; }

  /* Print — the manual opens as its own standalone document, so there is no app
     chrome or viewport-locked (100vh / overflow) ancestor to escape here. These
     rules are defensive (in case this markup is ever embedded) and set page
     hygiene so the document flows cleanly across pages. */
  @page { margin: 1.6cm; }
  @media print {
    /* Never let any wrapper trap the flow inside a single screen-height box. */
    html, body { height: auto !important; max-height: none !important; overflow: visible !important; }
    body { padding: 0; max-width: 100%; color: #1a1a1a; background: #fff; }

    /* Keep chosen colors (indigo headings, code/table shading) in the PDF. */
    * { -webkit-print-color-adjust: exact; print-color-adjust: exact; }

    /* Screen-only chrome must not print. */
    .save-hint { display: none !important; }

    /* Start each major section on a fresh page; keep headings with their body. */
    h1 { page-break-before: always; break-before: page; }
    h1:first-of-type { page-break-before: avoid; break-before: avoid; }
    h1, h2, h3 { page-break-after: avoid; break-after: avoid; }
    .cover { page-break-after: always; break-after: page; }
    .toc   { page-break-after: always; break-after: page; }
    tr, li { page-break-inside: avoid; break-inside: avoid; }
  }

</style>
</head>
<body>
<!-- COVER -->
<div class="cover">
  <div class="cover-title">Cue</div>
  <div class="cover-sub">User Manual</div>
  <div class="cover-meta">Chord &amp; Lyric App for Live Performance</div>
</div>

<!-- SAVE HINT (screen only) -->
<div class="save-hint">
  <strong>To save this manual as a PDF:</strong> open your browser's Print command (<strong>Cmd/Ctrl&nbsp;+&nbsp;P</strong>) and choose <strong>Save as PDF</strong> as the destination. The manual flows across multiple pages.
</div>

<!-- TOC -->
<div class="toc">
  <div class="toc-title">Contents</div>
  <ul>
    <li class="toc-h1">1. Overview</li>
    <li class="toc-h2">Offline Use &amp; Updates</li>
    <li class="toc-h2">What Cue Runs On</li>
    <li class="toc-h2">When Cue Can't Start</li>
    <li class="toc-h1">2. Settings</li>
    <li class="toc-h2">Appearance</li>
    <li class="toc-h2">Metronome</li>
    <li class="toc-h2">Share Your Sets (Signing In)</li>
    <li class="toc-h2">Supporting Cue and Sending Suggestions</li>
    <li class="toc-h1">3. The Library</li>
    <li class="toc-h2">Song List &amp; Search</li>
    <li class="toc-h2">My Songs, Books &amp; Shelves</li>
    <li class="toc-h2">Backup &amp; Restore</li>
    <li class="toc-h2">Google Drive Sync</li>
    <li class="toc-h2">Importing Songs</li>
    <li class="toc-h2">Importing PDFs</li>
    <li class="toc-h2">Selecting Songs</li>
    <li class="toc-h1">4. Sets &amp; Setlist</li>
    <li class="toc-h2">Creating &amp; Managing Sets</li>
    <li class="toc-h2">Adding Songs to a Set</li>
    <li class="toc-h2">Merging Sets &amp; Making a Book</li>
    <li class="toc-h2">Selecting Sets</li>
    <li class="toc-h2">Searching &amp; Sorting Sets</li>
    <li class="toc-h2">The Setlist Column</li>
    <li class="toc-h1">5. The Editor</li>
    <li class="toc-h2">Metadata Bar</li>
    <li class="toc-h2">Text Editor &amp; Chord Formats</li>
    <li class="toc-h2">Styling Lyrics</li>
    <li class="toc-h2">Toolbar Controls</li>
    <li class="toc-h2">PDF Songs</li>
    <li class="toc-h2">Annotation Overlay</li>
    <li class="toc-h2">Find &amp; Replace</li>
    <li class="toc-h2">Saving &amp; Exporting</li>
    <li class="toc-h2">PDF Export &amp; Chord Charts</li>
    <li class="toc-h1">6. Chord Diagram Sidebar</li>
    <li class="toc-h2">Adding Custom Chord Shapes</li>
    <li class="toc-h2">Exporting &amp; Importing Custom Chords</li>
    <li class="toc-h1">7. Present Mode</li>
    <li class="toc-h2">The Floating Control Panel</li>
    <li class="toc-h2">Seeing a Chord Shape</li>
    <li class="toc-h2">Annotations</li>
    <li class="toc-h2">Count-In</li>
    <li class="toc-h2">Auto-Scroll</li>
    <li class="toc-h2">Navigating a Set</li>
    <li class="toc-h2">Leading the Band</li>
    <li class="toc-h2">Page-Turner Pedals &amp; How Songs Advance</li>
    <li class="toc-h2">Present Settings</li>
    <li class="toc-h2">Editing During Performance</li>
    <li class="toc-h1">8. AI Assistant</li>
    <li class="toc-h2">Setting Up (Your API Key)</li>
    <li class="toc-h2">In the Editor</li>
    <li class="toc-h2">While an AI Action is Running</li>
    <li class="toc-h2">Suggest Songs to Learn</li>
    <li class="toc-h2">In the Setlist</li>
    <li class="toc-h2">Cost &amp; Privacy</li>
    <li class="toc-h1">9. Shared Sets &amp; Cloud Sync</li>
    <li class="toc-h1">10. File Formats</li>
    <li class="toc-h1">11. Keyboard Shortcuts</li>
    <li class="toc-h1">12. Tips</li>
  </ul>
</div>

<!-- 1 -->
<h1>1. Overview</h1>
<p>Cue is a web-based chord and lyric app built for live performance. It stores songs in your browser and presents them full-screen on a TV or projector via screen mirroring. All songs and sets are stored locally on the device — no account is needed to create and perform songs.</p>
<p><strong>New to Cue?</strong> The first time Cue opens, a welcome window offers the videos to start with. Watch the 6-minute <a href="${GETTING_STARTED_VIDEO}" target="_blank" rel="noopener noreferrer">getting-started video</a> (${GETTING_STARTED_VIDEO.replace(/^https:\/\//, '')}). It shows finding songs, adding your own, building a set and playing it in Present mode. The <strong>graduation cap</strong> beside the <strong>?</strong> at the top of the Library opens <strong>Cue University</strong> (CueU for short), a list of all of Cue's videos.</p>
<p>Cue is designed to be fast to set up. Open it in Safari on an iPad, mirror to an Apple TV, and you are ready to go. An optional account lets you share sets with other Cue users via a private link — see <em>Shared Sets</em>.</p>
<p>Appearance preferences (theme, chord color) are controlled from the <strong>Settings</strong> panel, opened with the gear icon (⚙) in the top-right of the Library header. Settings persist in your browser and apply immediately across all views.</p>

<h2>Offline Use &amp; Updates</h2>
<p>After you have opened Cue online once, it keeps a complete copy of itself on the device and <strong>runs without an internet connection</strong> — your songs and sets live in the browser, so they open and edit offline too. (Publishing and viewing <em>shared</em> sets still needs a connection, since those live in the cloud.)</p>
<p>Because Cue caches itself for offline use, a new version does not always appear the instant it is released. Cue checks for an update <strong>each time you open or reload it</strong> while online, and again <strong>whenever you bring it back to the foreground</strong> (reopened from the background). When a newer version is ready, an <strong>Update Cue</strong> button appears — tap it to reload into the latest version. Until you tap it, Cue keeps running the copy you already have, so an update never interrupts a performance. An update that has downloaded but wasn't tapped takes over the next time Cue is opened, with or without internet.</p>
<p><strong>Keeping your library.</strong> Your songs, sets and ink live in the browser on each device, and Cue asks the browser not to clear them. Most browsers agree, especially for Cue added as an app. If a browser won't, <strong>Settings → Data &amp; Account</strong> says <em>This browser may clear your library</em>: it may then clear Cue's storage when the device runs short of space, or (Safari in a tab, not the app) after several days without a visit. Keep a <strong>Backup</strong> either way, or turn on <strong>Google Drive Sync</strong> (chapter 3), which saves your library for you.</p>

<h2>What Cue Runs On</h2>
<p>Cue needs a browser from spring 2023 or later:</p>
<table>
  <tr><th>Device</th><th>Needs</th><th>Too old to run Cue</th></tr>
  <tr><td><strong>iPad</strong></td><td>iPadOS 16.4 or newer. Every iPad from 2017 on can update to it: the iPad 5th generation and later, all iPad Pros, iPad Air 3 and later, iPad mini 5 and later.</td><td>iPad Air 2 (2014), iPad mini 4 (2015) and older stop at iPadOS 15 or earlier.</td></tr>
  <tr><td><strong>iPhone</strong></td><td>iOS 16.4 or newer: iPhone 8 (2017) and later.</td><td>iPhone 7, 6s, first iPhone SE and older.</td></tr>
  <tr><td><strong>Android phone or tablet</strong></td><td>Chrome 111 or newer, from the Play Store. Android 7 and newer get it.</td><td>Android 6 and older (about 2016 and before).</td></tr>
  <tr><td><strong>Amazon Fire tablet</strong></td><td>A recent Fire tablet with its Silk browser up to date.</td><td>Older Fire tablets may be too old: open Cue to find out.</td></tr>
  <tr><td><strong>Mac</strong></td><td>Safari 16.4 or newer, or a current Chrome or Firefox.</td><td>A Mac that can't update Safari can still use Chrome or Firefox.</td></tr>
  <tr><td><strong>Windows PC</strong></td><td>Chrome or Edge 111 or newer, or Firefox 114 or newer.</td><td>Windows 7 and 8: Chrome and Edge stopped updating there before 111.</td></tr>
</table>
<p>Most devices that are too old only need their software updated: <strong>Settings → General → Software Update</strong> on an iPhone or iPad, the Play Store for Chrome on Android. A device from 2016 or earlier may not be able to update far enough.</p>

<h2>When Cue Can't Start</h2>
<p>Instead of a blank white screen, Cue shows a message saying why:</p>
<ul>
  <li><strong>This iPad can't run Cue yet</strong> (or iPhone, phone, computer, browser) — the device's software is older than Cue needs. The message gives the version it found and what to do for that kind of device.</li>
  <li><strong>Cue didn't start</strong> — something stopped Cue opening, often a lost connection during its first download. Check the internet and tap <strong>Reload</strong>.</li>
  <li><strong>Cue is taking a long time to start</strong> — after 15 seconds with nothing yet; it may still be downloading. It goes away by itself when Cue appears.</li>
  <li><strong>Cue stopped</strong> — an error closed Cue after it opened. Your songs and sets are safe; tap <strong>Reload</strong>.</li>
</ul>
<p>The grey line at the bottom of each message names the device, its browser and Cue's version. If a message keeps coming back, send a screenshot of it with <strong>Send a suggestion</strong> (foot of Settings).</p>
<div class="tip"><strong>Tip:</strong> To show someone what a message looks like, add <code>?cue-try=old</code> to the end of Cue's address (or <code>failed</code>, <code>slow</code>, <code>stopped</code> in place of <code>old</code>). <code>?cue-try=cleared</code> shows the library warning in Settings. Reload without it to get plain Cue back.</div>

<h2>Making Cue an App, and Giving It to Someone</h2>
<p>Cue runs in any browser tab, but added to the device as an app it gets its own icon, opens full screen without the browser's bars, and keeps working offline. How to add it:</p>
<table>
  <tr><th>Device</th><th>How</th></tr>
  <tr><td><strong>iPhone or iPad</strong></td><td>Open Cue in Safari and tap <strong>Share</strong>. On a newer iPhone, Share is under the small lines at the left of the address. Then tap <strong>Add to Home Screen</strong>; if it isn't in the list, tap <strong>View More</strong>. Leave <strong>Open as Web App</strong> on, and tap <strong>Add</strong>.</td></tr>
  <tr><td><strong>Mac</strong></td><td>In Safari, click <strong>Share</strong>, then <strong>Add to Dock</strong> (or <strong>File → Add to Dock</strong>; it needs macOS Sonoma or newer). In Chrome, the <strong>Install</strong> button at the right of the address bar.</td></tr>
  <tr><td><strong>Android</strong></td><td>In Chrome, open the <strong>⋮</strong> menu and choose <strong>Add to Home screen</strong> or <strong>Install app</strong>.</td></tr>
  <tr><td><strong>Windows</strong></td><td>In Chrome or Edge, the <strong>Install</strong> button at the right of the address bar. If it isn't there: in Chrome, <strong>⋮ → Cast, save, and share → Install Cue</strong>; in Edge, <strong>⋯ → More tools → Apps → Install Cue</strong>.</td></tr>
</table>
<p><strong>Watch it:</strong> a 5-minute <a href="${INSTALL_VIDEO}" target="_blank" rel="noopener noreferrer">video on making Cue an app</a> (${INSTALL_VIDEO.replace(/^https:\/\//, '')}) shows each device, step by step. It is also under the install steps in the Get Cue window.</p>
<p><strong>Get Cue.</strong> When someone asks to try Cue, tap the <strong>Cue</strong> title in the top-left of the Library — the small QR mark beside it is the hint. It opens a window with the link to Cue itself (no set attached), <strong>Copy</strong> and <strong>Share</strong> buttons, and a QR code they can point a phone camera at. <strong>Share</strong> opens the device's share menu, so you can AirDrop the link to a phone beside you. Under the code, <strong>Copy image</strong> puts the code on the clipboard to paste into a message, and <strong>Save as PDF</strong> writes a printable sheet. The same install steps as above are listed in the window, so you can talk them through making it an app instead of leaving it in a browser tab. On a phone held upright the QR mark is left off for space, but tapping the title still opens the window.</p>
<div class="tip"><strong>Note:</strong> An app added to an iPhone or iPad keeps its own storage, separate from Safari. Anything saved while using Cue in a Safari tab — songs, sets, bookmarks — does not appear in the app. Add Cue as an app first, then use it there.</div>

<!-- 2 -->
<h1>2. Settings</h1>
<p>Tap the <strong>⚙ gear icon</strong> in the top-right of the Library header to open Settings. The same gear icon appears in the shared-set viewer. Settings are stored in your browser's local storage and apply globally — changes take effect immediately.</p>

<h2>Appearance</h2>
<table>
  <tr><th>Setting</th><th>Description</th></tr>
  <tr><td><strong>Theme</strong></td><td>Switch between <strong>Light</strong> and <strong>Dark</strong> mode. The theme applies to every view including the editor, Present mode, and the shared-set viewer.</td></tr>
  <tr><td><strong>Text size</strong></td><td>How big Cue's own text is &mdash; 80%, 90%, 100%, 110% or 125%. It scales the song lists, menus, forms and the editor's text pane, and the spacing around them grows with the type, so the layout reflows rather than simply magnifying. The <strong>song chart</strong> is deliberately not scaled, in the Preview or in Present: Present has its own <strong>A&minus;</strong> / <strong>A+</strong> for that, and keeping the chart fixed is what keeps ink annotations sitting on the words they were drawn over. Useful mainly on an iPad, where an installed app has no pinch-zoom or <strong>aA</strong> menu the way Safari does. Stays on the device you set it on.</td></tr>
  <tr><td><strong>Chord color</strong></td><td>Tap the color swatch to choose any color for chord names. Applied in the editor preview and Present mode. Default is black.</td></tr>
  <tr><td><strong>Chord label size</strong></td><td>Seven-step scale from −30% to +30% that adjusts the size of chord names above lyrics (<strong>Over Lyrics</strong> format only). The center step (0) is the default size. With <strong>Imbed</strong> on, it sizes the letters above each chord shape — the shapes themselves stay put, so you can make the names readable from a stand without the diagrams growing to match. Has no effect on the Brackets format.</td></tr>
  <tr><td><strong>Sharps / Flats</strong></td><td>Controls how transposed chords spell the five ambiguous notes (C♯/D♭, D♯/E♭, F♯/G♭, G♯/A♭, A♯/B♭). <strong>Auto</strong> (default) names each chord the way a musician would in the View Key: B♭ in C, and A/C♯ in Dm. <strong>Flats</strong> and <strong>Sharps</strong> force one spelling for every chord. The stored chords are never changed — this affects display only.</td></tr>
  <tr><td><strong>Chord instrument</strong></td><td>Chooses which instrument's fingering diagrams the Chords panel and PDF chord charts show: <strong>GCEA Ukulele</strong> (default), <strong>DGBE Baritone</strong>, <strong>Guitar</strong> (6-string, E A D G B E), or <strong>None</strong> to hide chord diagrams entirely. Chord <em>names</em> are the same across instruments — only the fingering changes. Your preferred voicing and any custom shapes are remembered <em>per instrument</em>, so switching instruments never disturbs another instrument's choices.</td></tr>
</table>

<h2>Metronome</h2>
<table>
  <tr><th>Setting</th><th>Description</th></tr>
  <tr><td><strong>BPM tap mode</strong></td><td><strong>Sound</strong> — plays audio clicks when you tap the BPM button in Present mode. The downbeat of each measure is a higher pitch; other beats are lower. <strong>Visual</strong> — no sound; the screen flashes once per beat instead.</td></tr>
</table>

<h2>Share Your Sets (Signing In)</h2>
<p>In <strong>Settings → Data &amp; Account</strong>, under <strong>Share your sets</strong>, you sign in to publish and share your own sets, and to lead the band. You don't need it to open a set someone shares with you, or for backups or Google Drive Sync. Accounts are turned on by Cue's developer, so ask first if you don't have one. Enter your email address and Cue emails you a numeric code; type it into the app to sign in. The email also contains a sign-in link, which works on desktop — but on an iPhone or iPad with Cue installed to the Home Screen, use the code. A tapped link always opens in Safari, and the session it creates lives in Safari's storage, not the installed app's, so the app would still show you as signed out. Once signed in, your email is shown with a <strong>Sign out</strong> button.</p>
<p><strong>One device at a time.</strong> Cue keeps one device signed in to your account. Signing in on a second device signs the first one out, and the first one tells you so in Settings. Signing out is how you hand over to another device: if any of your sets have changes the cloud hasn't got, Cue names them and suggests publishing first, because another device that pulls from the cloud would get the older version and offer to replace your work. It is a question, not a block, so you can still sign out.</p>

<h2>Supporting Cue and Sending Suggestions</h2>
<p>At the foot of Settings there is a card with two buttons. <strong>Support Cue</strong> opens PayPal in your browser. The payment happens there: Cue never sees it and stores nothing about it. <strong>Send a suggestion</strong> starts an email to usecueapp@gmail.com, which is also written out with a Copy button.</p>
<p>Beside each button is a QR code button, which shows the same link as a code to scan with your phone. That is useful on a Mac or iPad: you can pay on your phone, or email from it if the device you are using has no mail set up.</p>

<!-- 3 -->
<h1>3. The Library</h1>
<p>The Library is the home screen. It is divided into three columns: <strong>Library</strong> (songs), <strong>Sets</strong>, and <strong>Setlist</strong>.</p>
<p>In <strong>portrait</strong> on a phone or tablet the three columns do not fit side by side, so Cue shows <strong>one at a time</strong> with a floating <strong>Library / Sets / Setlist</strong> selector; landscape and desktop always show all three. On a <strong>tablet</strong> you can override that: <strong>Settings &rarr; Three columns in portrait</strong> keeps all three side by side in portrait as well. It fits, but reads tighter &mdash; at 768&ndash;1024pt each column is a third of the width, so titles truncate sooner. That is why it collapses by default. The setting stays on the device you set it on, and is not offered on a phone, where three columns would not be a layout.</p>
<p><strong>Watch it:</strong> a 3-minute <a href="${PHONE_VIDEO}" target="_blank" rel="noopener noreferrer">video on using Cue on a phone</a> (${PHONE_VIDEO.replace(/^https:\/\//, '')}) shows the lists, playing a song and fixing one, with the phone upright and sideways.</p>

<h2>Song List &amp; Search</h2>
<p>The <strong>Library</strong> column on the left lists your songs. The line under its heading says what you are looking at and how many songs that is (see <em>My Songs, Books &amp; Shelves</em> below). Use the <strong>search bar</strong> to filter by title, artist, or key. Use the <strong>sort menu</strong> to order by:</p>
<ul>
  <li><strong>A–Z</strong> — alphabetical by title</li>
  <li><strong>Newest / Oldest</strong> — by save date</li>
  <li><strong>By Artist</strong> — lists artist names; tap one to see only their songs. Here the search bar looks for artists only, narrowing the list of names (switch to <strong>A–Z</strong> to search for a song by title)</li>
  <li><strong>By Key</strong> — groups songs under their key; tap a key name to see only songs in that key</li>
</ul>
<p><strong>Double-tap</strong> any song row to open it in the editor. Tick its checkbox to select it for batch operations. Tap <strong>New Song</strong> in the Library panel header to create a blank song.</p>
<p>Tap any <strong>key chip</strong> in the count bar (visible after sorting or filtering by key) to filter the list to songs in that key. A <strong>Clear key</strong> button appears to remove the filter.</p>
<p><strong>Which key the Library shows:</strong> the key beside each song title — and the key used for search, the <em>By Key</em> sort, and the key filter — is the song's <strong>View Key</strong> (the key you actually perform it in). If a song has no View Key set, its written key is used instead. So a song written in C but set to play in G shows, sorts, and is found as <strong>G</strong>. Hover the key to see the original written key when the two differ.</p>

<h2>My Songs, Books &amp; Shelves</h2>
<p>A songbook of hundreds of songs shouldn't bury the ones you actually play, so the Library keeps them apart. Tap the line under the <strong>Library</strong> heading to open the <strong>finder</strong>, where you choose which songs you see:</p>
<ul>
  <li><strong>My songs</strong> — the songs you made or imported yourself, plus any song from a book that you have used.</li>
  <li><strong>All songs</strong> — everything, books included. Under each title is the book the song is from, if it's in one. A shelf shows this too.</li>
  <li><strong>A book</strong> — the songs of one book.</li>
  <li><strong>A shelf</strong> — the songs of every book on that shelf. Shelves are yours to name, such as Club or Christmas. Tap <strong>New shelf</strong> to make one. A book doesn't have to be on a shelf.</li>
</ul>
<p><strong>Watch it:</strong> a 4-minute <a href="${BOOKS_VIDEO}" target="_blank" rel="noopener noreferrer">video on books, shelves and My songs</a> (${BOOKS_VIDEO.replace(/^https:\/\//, '')}) shows the finder, how a book's song gets into My songs, Add to Book, and shelves. It is also at the foot of the finder.</p>
<p><strong>How a song from a book becomes one of My songs.</strong> It does so when you put it in a set of your own, ink it, or choose <strong>Add to My songs</strong> from its ⋮ menu (<strong>Take out of My songs</strong> undoes that). Just editing it does not add it. It stays in its book as well: it is one song, seen in both places.</p>
<p><strong>Books get there in four ways:</strong> from a songbook PDF (see <em>Importing PDFs</em>), by putting a single PDF song into a book as you import it, by choosing a book when you copy someone's shared set, or with <strong>Add to Book</strong>.</p>
<p><strong>Add to Book</strong> is <strong>Book…</strong> in the <strong>Add to…</strong> menu under the song list. Tick the songs you want in whichever list you're in, tap <strong>Add to…</strong>, then <strong>Book…</strong>, and choose where they go in <strong>Add to</strong>: a book you have, or <strong>New book…</strong> with a shelf if you like. Ticked in a book, you can also choose <strong>My songs</strong>.</p>
<ul>
  <li><strong>Add</strong> is what it does to start with, or <strong>Create book</strong> when you chose <strong>New book…</strong>. The songs stay where they were and are in the book too. Nothing is copied: it is still <em>one</em> song in both places, never a duplicate, so an edit shows in every place it's in. A song can be in as many books as you like.</li>
  <li>Tick <strong>Remove them from My songs</strong> (or from the book you're in) and the button becomes <strong>Move</strong>: the songs leave that list as they go into the new one. A song in one of your sets always stays in My songs too, so a set never plays a song you can't find.</li>
  <li>Nothing is deleted or duplicated by Add to Book, and it never counts as editing a song, so a published set doesn't show <strong>SEND CHANGES</strong>.</li>
  <li>The window says what it did, and <strong>Open the book</strong> takes you there.</li>
</ul>
<p><strong>Delete in a book's list</strong> takes the ticked songs out of that book. A song that's also in My songs or another book stays there; one that's only in this book, and that you've never used, is deleted. The window says which is which before anything happens, and <strong>Delete everywhere instead</strong> is there if you want the songs gone from every list. A book left with no songs goes by itself. In My songs, All songs or a shelf, Delete deletes the songs everywhere, as before.</p>
<p><strong>A book's or shelf's ⋮ menu</strong> in the finder opens its window. There you can rename it, and put a book on a shelf, a new one included. The buttons on one line below that are:</p>
<ul>
  <li><strong>Merge…</strong> — moves every song of this book into another book and removes this one. No songs are removed.</li>
  <li><strong>Save</strong> — keeps your changes. The X in the corner leaves without saving.</li>
  <li><strong>Trash</strong> — asks first and says exactly what will happen. Deleting a book deletes the songs you never used. The ones you did use stay, in My songs, and a song that's also in another book stays in that one. Removing a shelf removes no songs: its books stay, on no shelf.</li>
</ul>
<p>A book also goes by itself when its last song is deleted.</p>

<h2>Backup &amp; Restore</h2>
<p>Tap <strong>Backup</strong> in the top header to download a complete snapshot of your library. If you use <strong>Google Drive Sync</strong>, a short menu opens: tap <strong>Save a backup file</strong>. The backup file (<code>cue-backup-YYYY-MM-DD.json</code>) contains every song and every set in a single file — including the bytes of any <strong>PDF</strong> lead sheets, so a restore brings the PDFs back too. It also carries your <strong>custom chord shapes for every instrument</strong> — Ukulele, Baritone and Guitar — and the built-in shapes you have deleted, so a restored device looks up chords the same way this one does. Your <strong>ink</strong> and your <strong>Shared with me</strong> list are in it too, so deleting Cue from the home screen and adding it again (which empties that app’s storage on an iPhone or iPad) loses nothing a restore can’t bring back.</p>
<p><strong>A reminder, if you want one.</strong> It is off until you turn it on: in <strong>Settings → Data &amp; Account</strong>, set <strong>Backup reminder</strong> to <strong>Daily</strong>, <strong>Weekly</strong> or <strong>Monthly</strong>. When your last backup is that old and something has changed since, a line at the top of the Library says so. <strong>Save a backup file</strong> on that line saves one straight away. <strong>Skip</strong> passes over this one, and the next comes a day, a week or a month later. Settings also shows when you last made a backup. Each device keeps its own reminder and its own date, so a backup made on your computer doesn’t count on your tablet. Google Drive Sync counts too: while it is working, the reminder stays quiet.</p>
<p>To restore, tap <strong>Import</strong> and select a backup file. Cue asks how to handle the import:</p>
<ul>
  <li><strong>Replace library</strong> — clears all current songs and sets, then loads the backup exactly as it was. Use this when moving to a new device or doing a clean restore.</li>
  <li><strong>Merge into library</strong> — adds the songs and sets you don’t have, and deletes nothing. If a song or set is in both, Cue keeps one copy, whichever was changed last. Two different songs that share a title both stay.</li>
</ul>
<p><strong>Watch it:</strong> a 6-minute <a href="${EXPORT_VIDEO}" target="_blank" rel="noopener noreferrer">video on exporting and backups</a> (${EXPORT_VIDEO.replace(/^https:\/\//, '')}) shows a backup being made and restored, the reminder, and what Replace and Merge do.</p>
<div class="tip"><strong>Tip:</strong> Keep a dated backup before major changes or when moving to a new device. A backup file can be stored in iCloud Drive, Dropbox, or emailed to yourself for safekeeping.</div>

<h2>Google Drive Sync</h2>
<p>Cue can keep your library the same on every device where you turn this on, and save a copy in <strong>your own Google Drive</strong>, with earlier versions you can go back to. It is off until you connect it, and you don't need a Cue account. It covers your whole library: songs, PDFs, ink, sets, books, custom chord shapes and your <strong>Shared with me</strong> list. Your Cue settings and your AI key stay on each device.</p>
<p><strong>Watch it:</strong> a 3-minute <a href="${DRIVE_VIDEO}" target="_blank" rel="noopener noreferrer">video on Google Drive Sync</a> (${DRIVE_VIDEO.replace(/^https:\/\//, '')}) shows connecting, syncing right away, adding a second device, and getting back a song you deleted.</p>
<p><strong>To turn it on:</strong></p>
<ol>
  <li>Go to <strong>Settings → Data &amp; Account</strong> and tap <strong>Connect Google Drive</strong>.</li>
  <li>Choose your Google account and allow Cue to use Google Drive. If Google shows a box to tick, tick it.</li>
  <li>You come back to Cue, and it saves your library. A line at the top says when that is done.</li>
</ol>
<p><strong>To add another device,</strong> connect it the same way with the <strong>same Google account</strong>. If Cue is empty there, your library loads by itself. If it already has songs, Cue asks which library you want.</p>
<p><strong>From then on it looks after itself.</strong> Cue saves shortly after you change something. It loads what another device saved when you open Cue or come back to it, and within about a minute while the Library is on screen. It never swaps the library while you are presenting, editing or have a window open. Without a connection Cue works as always, and catches up when it is next online.</p>
<p><strong>To check on it,</strong> tap <strong>Backup</strong> in the top header. The menu says when Cue last synced, and <strong>Sync with Google Drive now</strong> does it straight away. If Google Drive needs something from you, such as signing in again, it says so there.</p>
<p><strong>Which library do you want?</strong> Cue asks this when both devices changed before either caught up:</p>
<ul>
  <li><strong>Combine them</strong> — keeps what is new in each. If the same song changed on both, Cue shows when each was changed and asks which version to keep. A song deleted on one device stays deleted, unless you changed it on the other.</li>
  <li><strong>Use the one in Google Drive</strong> — replaces the library on this device.</li>
  <li><strong>Keep the one on this device</strong> — replaces the library on your other devices.</li>
</ul>
<p>Whichever you choose, both libraries are kept in Google Drive, under <strong>Earlier versions</strong>. If something interrupts it, such as closing Cue, it is finished the next time you open Cue, unless something has changed since.</p>
<p><strong>If Cue can't save to the library.</strong> Now and then a browser stops letting Cue save on that device. Cue may reload itself to clear it. Otherwise a line at the top of the Library says so while Cue keeps trying, and goes away once it can save again, usually within a few minutes. Don't change anything until then. You can also tap <strong>Reload</strong>. If the message stays, close Cue fully (swipe it away on a phone or tablet) and open it again. Your songs are safe.</p>
<p><strong>Deleting a song deletes it on all your connected devices.</strong> To get one back:</p>
<ol>
  <li>In <strong>Settings → Data &amp; Account</strong>, tap <strong>Earlier versions</strong>.</li>
  <li>Beside one from before you deleted it, tap <strong>Get songs back…</strong> Cue lists the songs that version has and your library doesn't.</li>
  <li>Tick the ones you want and tap <strong>Get back</strong>. Each returns with its ink, its PDF and its book, and goes back into the sets it was in that you still have. Nothing else changes.</li>
</ol>
<p><strong>Bring back all</strong> replaces your whole library with that version, on all your connected devices. The library you have now is kept in Google Drive first.</p>
<p><strong>What is kept.</strong> Each device's last version from the five most recent days with one, the version from just before each recent deletion, and the last one from each of the six months before. Older ones go to your Google Drive's trash. Everything is in one folder called <strong>Cue</strong>, with your PDFs in a folder inside it. You can rename or move the folder, but don't delete it.</p>
<p><strong>What Cue can see.</strong> Only the files it put in your Google Drive itself, and nothing else there. Your library goes straight from your device to your Google Drive, not through Cue's servers.</p>
<p><strong>Google's permission lasts about an hour.</strong> Cue renews it by itself, usually as it opens, before your Library appears. If you come back to Cue after it has been open a while, you may see it reload briefly. If Google wants you to sign in again, a line at the top of the Library says so. <strong>Disconnect</strong> stops syncing that device; your library stays on it, and the saved versions stay in Google Drive.</p>
<div class="tip"><strong>Tip:</strong> On an iPhone or iPad, Safari and Cue on your Home Screen keep separate libraries, so connect the one you play from.</div>

<h2>Importing Songs</h2>
<p>Tap <strong>Import</strong> in the top header to bring in songs from files. Supported formats:</p>
<ul>
  <li><code>.cho</code> / <code>.chopro</code> — standard ChordPro format</li>
  <li><code>.json</code> — a Cue JSON bundle (single song or full set)</li>
  <li><code>.txt</code> — ChordPro saved with a .txt extension, or plain text with the chords on the line above the words, as song websites show them</li>
  <li><code>.pdf</code> — a lead sheet or a whole songbook (see <em>Importing PDFs</em> below)</li>
  <li><code>.msf</code> — a set list exported from MobileSheets (see <em>Importing from MobileSheets</em> below)</li>
  <li><code>.4ss</code> and <code>.4sc</code> — a setlist or a score from forScore (see <em>Importing from forScore</em> below)</li>
  <li><code>.onsong</code> and <code>.backup</code> — a song, a set or a whole library from OnSong (see <em>Importing from OnSong</em> below)</li>
  <li><code>.sbp</code> and <code>.sbpbackup</code> — a set or a whole library from SongbookPro (see <em>Importing from SongbookPro</em> below)</li>
  <li><code>.zip</code> — many songs in one file, such as the ZIP Cue itself exports or a zipped folder of charts</li>
</ul>
<p><strong>Watch it:</strong> an 11-minute <a href="${IMPORTING_VIDEO}" target="_blank" rel="noopener noreferrer">video on bringing songs into Cue</a> (${IMPORTING_VIDEO.replace(/^https:\/\//, '')}) shows each of these, pasting a song into New Song, a songbook PDF going through the page picker, a set from MobileSheets, and backups from SongbookPro and OnSong.</p>
<p>When importing a JSON set bundle, Cue brings in the set and all its songs in a single step.</p>
<p>You can select multiple files in the picker and Cue imports them all in sequence.</p>
<p><strong>A ZIP of songs.</strong> Many apps that use ChordPro can save or share their songs as files, and a ZIP is the easy way to move a lot of them. Cue opens it, looks in every folder inside, and brings in each song as if you had picked it yourself. It first asks whether to keep the songs as a book, named after the ZIP, and what to do about songs you already have. Anything in the ZIP that isn't a song, such as a picture or a recording, is left out, and Cue tells you how many there were. A ZIP locked with a password has to be unzipped first.</p>
<p><strong>The title.</strong> A ChordPro file names its song with a <code>{title:}</code> line, and fills in the artist and key the same way. A file with no title line, such as a plain text chart, is named after the file: <em>Red River Valley.txt</em> comes in as <em>Red River Valley</em>. Change it in the editor if you like.</p>
<h3>Conflict Detection</h3>
<p>When importing a single song whose title matches one already in your library, Cue pauses and asks what to do:</p>
<ul>
  <li><strong>Overwrite existing</strong> — replaces the library version with the imported one</li>
  <li><strong>Import as duplicate</strong> — adds the imported song as a new entry alongside the existing one</li>
  <li><strong>Skip this file</strong> — discards the import and moves on to the next file</li>
</ul>
<div class="tip"><strong>Note:</strong> Individual song files (<code>.cho</code>, <code>.txt</code>, single-song JSON) prompt per song. Every <em>bundle</em> — a set, several sets, a songs-only export, or a ZIP of songs — asks once for the whole file instead: <strong>Skip duplicates</strong> (songs already in your library are reused, so a set still gets the right songs and no copies are made) or <strong>Allow duplicates</strong> (everything comes in as new entries). Either way Cue then tells you how many songs it added and how many it reused. Backup files prompt separately with Replace or Merge options. A file made by a <em>newer</em> Cue than the one you are running is not imported: Cue asks you to update first, so nothing in it is quietly lost.</div>

<h2>Importing from MobileSheets</h2>
<p>In MobileSheets, export the set list as an <code>.msf</code> file, which has the songs in it. Then tap <strong>Import</strong> in Cue and pick that file. Cue makes the set, in the same order, and its songs. As with any set file, it first asks whether to keep the songs as a book and what to do about songs you already have.</p>
<ul>
  <li><strong>A song that is some pages of a book</strong> (a snippet) comes in as just those pages. The rest of the book is left behind.</li>
  <li><strong>A chord chart in a PDF</strong> is yours to decide, as when you import one by itself: <strong>Load as text</strong> makes it a song you can edit and transpose, and <strong>Keep it as a page</strong> keeps it as printed. With several in the set, one tick gives them all the same answer.</li>
  <li><strong>A whole songbook</strong> opens the book report and the page picker (see <em>A songbook</em> below), to split it into its songs. Choose <strong>Keep it as one PDF</strong>, or close the window, and the whole book stays in the set as one song. Tick <strong>Put them in the set</strong> to have the songs you choose take the book’s place in the set. Left unticked, the set goes without them.</li>
  <li><strong>ChordPro and text files</strong> come in as ordinary charts you can edit and transpose.</li>
  <li><strong>Pictures</strong>, and any other kind of file, are left out. Cue tells you which songs those were.</li>
</ul>
<div class="tip"><strong>Note:</strong> Ink you made in MobileSheets doesn’t come across, because the <code>.msf</code> file doesn’t include it. The smaller <code>.mss</code> file can’t be imported: it lists titles and file names, without the songs or their pages.</div>

<h2>Importing from forScore</h2>
<p>In forScore, share the setlist or the score as forScore’s own kind of file. Then tap <strong>Import</strong> in Cue and pick it. Cue takes two kinds:</p>
<ul>
  <li><strong>A setlist</strong> (<code>.4ss</code>). Cue makes the set, named after the file, and its songs, in the same order. It first asks whether to keep the songs as a book and what to do about songs you already have. A bookmark in a book comes in as just its own pages.</li>
  <li><strong>A score</strong> (<code>.4sc</code>). It comes in as its PDF would by itself, so a whole songbook opens the book report and the page picker (see <em>A songbook</em> below).</li>
</ul>
<p><strong>Your markings come too.</strong> Handwriting, white-out, stamps and typed notes are printed on the pages, where you had them in forScore. They are part of the page from then on: you can draw over them in Cue, but not erase them. If Cue offers to load a marked page as text, the markings stay behind, so choose <strong>Keep it as a page</strong> to see them.</p>
<div class="tip"><strong>Note:</strong> The title comes across, and the composer becomes the artist. Genres, links, recordings and other details don’t. A forScore backup (<code>.4sb</code>) can’t be imported.</div>

<h2>Importing from OnSong</h2>
<p>Tap <strong>Import</strong> and pick a file exported from OnSong. Cue takes two kinds:</p>
<ul>
  <li><strong>A song or a set</strong> (<code>.onsong</code>). A set’s file holds all of its songs, and Cue makes the set and names it after the file. A file with one song opens in the editor.</li>
  <li><strong>A backup</strong> (<code>.backup</code>), which holds your whole OnSong library. Cue lists its sets, newest first, and you tick the ones you want. Their songs come with them. If the backup has <strong>books</strong>, switch the list to <strong>Books</strong> and tick those too: each becomes a book in Cue with the same name, or joins the one you already have. Tick <strong>Bring in every song, in a set or not</strong> for the whole library.</li>
</ul>
<p>Before it starts, Cue asks three things:</p>
<ul>
  <li><strong>Put them in</strong> — <strong>My songs</strong>, a book you already have, or a new book, so they stay apart from the rest. When you ticked OnSong books, this is only about the songs that aren’t in one of them.</li>
  <li><strong>Use the songs I already have</strong> — ticked, a song with the same title in your library is used in the set and no second copy is made. You can import the same backup again later for more of its sets.</li>
  <li><strong>Keep both</strong> or <strong>Replace mine</strong> — only when you already have a set with the same name.</li>
</ul>
<p>Each song comes in once, however many sets it is in, with its title, artist, key and chart, and its tempo, time signature, length and capo when OnSong has them. The chart keeps the key it was written in, and Cue shows it in the key you had it transposed to. A Cue song has one key everywhere, so if OnSong had it in different keys in the sets you ticked, Cue uses the song’s own and tells you which songs those are. A PDF with a chord chart in it asks whether to load it as text or keep it as a page.</p>
<div class="tip"><strong>Note:</strong> Drawings, pictures and audio from OnSong don’t come across. Cue tells you about any song it had to leave out, such as one whose PDF isn’t in the backup.</div>

<h2>Importing from SongbookPro</h2>
<p>Tap <strong>Import</strong> and pick a file from SongbookPro. Cue takes two kinds:</p>
<ul>
  <li><strong>A shared set</strong> (<code>.sbp</code>). Cue makes the set and its songs, in the same order.</li>
  <li><strong>A backup</strong> (<code>.sbpbackup</code>), which holds your whole library. Cue lists its sets, newest first, and you tick the ones you want. Their songs come with them. Tick <strong>Bring in every song, in a set or not</strong> for the whole library.</li>
</ul>
<p>The other choices are the same as for OnSong, above. What to expect:</p>
<ul>
  <li><strong>Songs</strong> come with their title, artist, chart and length, and their tempo, time signature, key and YouTube link when SongbookPro has them. A song you had transposed is shown in that key.</li>
  <li><strong>Keys.</strong> SongbookPro calls a song in A minor C, so Cue looks at the chords to tell which it is. It also says A for a song whose key was never set. When the chords don’t agree, Cue leaves the key empty.</li>
  <li><strong>Capo.</strong> SongbookPro’s capo setting becomes Cue’s, and shows the same chords. When it isn’t set but a line in the song says only the capo, such as <em>Capo 3</em>, Cue sets its capo to that and still shows the chords as they were written. If the line says more, or you had moved the song to another key, it is left as words.</li>
  <li><strong>Chords</strong> are shown over the words, as in SongbookPro. In the editor’s Text pane you’ll see them in brackets, which is how SongbookPro stores them. Choose <strong>Inline</strong> to show them that way everywhere.</li>
  <li><strong>Sets with the same name</strong> get their date added, such as <em>Songbirds (Sep 4, 2026)</em>, so you can tell them apart.</li>
  <li><strong>A song listed twice in one set</strong> is in Cue’s set once, and songs you had deleted in SongbookPro are left out.</li>
</ul>
<div class="tip"><strong>Note:</strong> Drawings from SongbookPro don’t come across. Cue puts the songs that had them in a set called <em>Had drawings in SongbookPro</em>, so you know which to mark up again. Take each song out of the set as you finish it; when you’re done, delete the set. Your songs stay in the Library. The subtitle, tags, notes, section order, song number, copyright and links to sites other than YouTube are left behind too.</div>

<h2>Importing PDFs</h2>
<p>Cue reads a PDF before it brings it in, and what happens next depends on what it finds. Every one of these windows is left with the X in its corner.</p>

<h3>One song</h3>
<p>If the PDF holds a chord chart with text Cue can read, either with chords in brackets or with chords above the lyrics, it shows you the first few lines and offers the same choice as Load PDF in the editor: <strong>Load as text</strong> makes it an ordinary song, and <strong>Keep it as a page</strong> keeps the PDF as printed. Otherwise you just see the title Cue found, to check before importing. Either way, <strong>Put it in</strong> says where it goes: <strong>My songs</strong>, a book you already have, or <strong>New book…</strong>. In a book it stays out of My songs until you use it.</p>
<p><strong>The details above the chart.</strong> Cue reads the artist, and looks for a <strong>YouTube link</strong> and a <strong>capo</strong> (<em>Capo 2</em>, <em>CAPO II</em>, <em>Capo on 2nd fret</em>) above the chart or on a line of its own below it, and fills in those fields. A line above the chart holding only the link or the capo is then taken out of the chart. A credit line stays. A kept page gets the link but not the capo, because Cue can't redraw chords printed on a page.</p>
<p><strong>The key.</strong> A key printed above the chart, such as <em>Key: G</em> or <em>Key of D minor</em>, fills in the <strong>Key</strong> field, even from the corner of the page, whether the song comes in as text or as a page. It is left for you to set when the page also gives a capo, since the key could be the one you play in or the one it sounds in, and when it says <em>Original key</em> or gives a choice of two.</p>
<div class="tip"><strong>The chords stay as printed.</strong> A sheet in G that says <em>capo 2</em> means put the capo on and play those G shapes, and that is what Cue shows: the printed chords, with <em>Capo 2</em> beside them. The <strong>Key</strong> is the one it <em>sounds</em> in, A, and so are the chords in the text box. Set Capo to &mdash; to see the chords without one. A capo the sheet calls optional, or gives two of, is left for you to set.</div>

<h3>A songbook</h3>
<p>A PDF of several songs gets a <strong>book report</strong> before anything is imported. It opens straight away and fills in as the pages are read. It says what the book is, how the songs were found, how they will come in, what was tidied and what you already have. Then it gives a verdict in words: <strong>Looks right</strong>, <strong>Check the list</strong> or <strong>Can't split this book</strong>.</p>
<p>Below that is every song Cue found, to tick or untick. Tap a title to fix it, and tap a song's arrow to see its chart. To bring in just one song, type part of its title or artist in <strong>Find a song</strong> and tap <strong>Just this song</strong>: it becomes the only one ticked, and the button below reads <strong>Import 1 song</strong>. When the search finds several, the button reads <strong>Just these</strong> and ticks them all, except any you unticked first. You can still tick and untick by hand as well. A song already in your library starts unticked, so importing the same book twice doesn't double it. So does an entry with no chords, such as a contents page.</p>
<ul>
  <li><strong>Put them in</strong> — for a songbook it starts on <strong>New book…</strong>, named after the file: change the name and choose a shelf. Pick a book you already have and its songs join that one instead, or pick <strong>My songs</strong>. Its songs go into the book rather than My songs. A new book named like one you have joins it too, so you can take songs from a book a few at a time. When some of the songs are already in it, from the same pages with the same titles, Cue asks first: <strong>Skip them</strong> adds only the rest, and <strong>Add them again</strong> puts a second copy of each in the book.</li>
  <li><strong>Put them in a new set</strong> — also makes a set of the songs, with a name you choose.</li>
  <li><strong>Keep it as one PDF</strong> — brings the whole book in as a single PDF song instead.</li>
  <li><strong>Or pick the pages myself</strong> — goes through the book page by page. When Cue can't split a book, this is the main way on.</li>
</ul>

<h3>Picking the pages</h3>
<p>Every page is shown small, already marked with Cue's best guess, so most of the job is fixing rather than starting from nothing. Tap a page to change its mark:</p>
<ul>
  <li><strong>New song</strong> — a song starts on this page.</li>
  <li><strong>Same song</strong> — more of the song before.</li>
  <li><strong>Leave out</strong> — a cover, the contents, an advert.</li>
</ul>
<p>Use a page's expand button to see it large, where choosing a mark moves you on to the next page. A title read from a song's first page can be fixed in place. Each page also says how it will come in: a green <strong>Chart</strong> if Cue can read it, a yellow <strong>Check</strong> if it's a chart worth looking over, or a grey <strong>PDF</strong> if not. Yellow appears on pages with chords above the lyrics, where Cue placed the chords itself and something looks off, such as chords that didn't reach a lyric. Many are fine. The page is still a chart, or you can tap the mark to keep it as a PDF. That covers chords in brackets and chords above the lyrics, including a song set in two columns. A song whose every page reads becomes a chart, and the rest come in as their own PDF, exactly as printed. To keep one song as printed, tap its <strong>Chart</strong> mark to switch it to <strong>PDF</strong>, and tap again to switch back. Tick <strong>Make all PDFs</strong> to bring every song in as a PDF. The <strong>Make</strong> button at the bottom, which shows how many songs you have marked, finishes the job. If you leave after changing any marks, Cue asks first.</p>
<p>Cue learns the book as you go. When you make a page a <strong>New song</strong> that Cue had as more of the song before, it looks for other pages that begin the same way: a first line in the same size, and the same things round it, such as a YouTube link or a row of chord names under the title. If it finds some, a bar names them, and <strong>New song too</strong> makes them new songs as well. Nothing changes unless you tap it, and its X sends the bar away. Cue does some of this before you start: in a book where nearly every song begins the same way, say with a link under the title, a page that begins that way but whose title is set too small to stand out is still marked as a new song. Those pages show a small sparkle beside <strong>New song</strong>, and the report counts them.</p>
<p>To bring in just one song from a big book, type part of its title in <strong>Find a song</strong> and tap <strong>Just this song</strong> (a search you started on the first screen comes with you; so do the book's name, its shelf and the new set, and if you tap <strong>Back</strong> they go back with you, with the first screen's ticks just as you left them): Cue keeps that song, with all its pages, and leaves out every other page. When the search finds several, the button reads <strong>Just these</strong> and keeps them all, except any you leave out first: leaving out a song's first page leaves out the rest of that song too, and the count goes down. It finds a song by its title or artist the same way the first screen does, so both give the same count. It also looks in the words printed on each page, and there it wants the exact words you type, whole and in that order (capitals, accents and punctuation don't matter), so <em>Hey Jude</em> doesn't find a song with <em>hey</em> in one line and <em>Jude</em> in another. Songs found only in their words are shown after the others, under <strong>Not counted</strong>: <strong>Just these</strong> leaves them out, unless nothing was found by title or artist, which is how you find a song by its lyrics or one whose title Cue didn't pick out. Each song comes with all its pages. A contents page that names the song shows up too, but isn't brought in. It can't search a page that's a picture. You can also tap <strong>Leave out all</strong> and then tap a song's first page: that makes it <strong>New song</strong>, and brings back the rest of its pages with it. Shown large, a found page's arrows go to the other songs found, each with its following pages, rather than to the pages beside it in the book. Your marks stay when you clear the search. If you've changed any marks, Cue asks first. With every page left out, the same button becomes <strong>Cue's marks</strong> and puts Cue's guesses back.</p>
<p>The report also says how many of the book's song pages Cue can read, not counting covers and contents. If that's under a quarter, the songs start as PDFs, and you can still tap any page Cue can read to make it a chart. If Cue reads only part of a book and many of those pages need checking, the report says so, and you can tick <strong>Make all PDFs</strong> to bring every song in as its own PDF.</p>
<p>A song printed more than once in a file, one copy after another, opens here too, with its copies split.</p>

<h3>Several PDFs at once</h3>
<p>Pick several PDFs together and each sheet is listed as one song, marked <strong>Chart</strong> or <strong>PDF</strong>. Tick <strong>Make all PDFs</strong> to bring every one in as a PDF. <strong>Put them in</strong> says where they go: <strong>My songs</strong>, a book you already have, or <strong>New book…</strong>, named here and put on a shelf if you like. They can also go in a new set. A songbook among them gets its own report in turn.</p>

<h2>Selecting Songs</h2>
<p>Every song row has a <strong>checkbox</strong> at its left — always visible, with no "Select" mode to turn on. Tick any box and the action bar (just below the search row) lights up. Tapping a row's <em>body</em> (not the checkbox) still just highlights it, and its <strong>⋮</strong> menu carries the per-song actions (Edit, Present, Duplicate).</p>
<ul>
  <li>Tick a checkbox to select / deselect a song. The <strong>select-all checkbox</strong> on the action bar ticks or clears every listed song — so you can search or filter first (for example sort <strong>By Artist</strong> and open one artist) and then select-all to grab that whole group. "<strong>N selected · ✕</strong>" beside it shows the count and clears the selection.</li>
  <li><strong>Export ▾</strong> (in the header, beside <strong>New Song</strong>) — PDF, PDF + Chord Charts, JSON or ChordPro (<code>.cho</code>, or a ZIP of <code>.cho</code> files for several songs). Where your device can share a file (iPad, Android tablet, and most phones), a <strong>Share… (email .json)</strong> option also appears — it opens the share sheet so you can pick Mail and email the <code>.json</code> as an attachment. When a ticked song has ink, the menu starts with <strong>Include my ink</strong> — see <em>Annotations</em>.</li>
  <li><strong>Add to…</strong> (on the right of the action bar) — a small menu: <strong>Set…</strong> adds the selected songs to a set (see <em>Adding Songs to a Set</em> below), and <strong>Book…</strong> puts them in a book (see <em>My Songs, Books &amp; Shelves</em>).</li>
  <li><strong>Delete</strong> — permanently removes the selected songs from the library and any sets they appear in. If you have ticked every song of a book, Cue says so first and offers to keep the ones you have used, as deleting the book would.</li>
</ul>
<p>The <strong>Checked</strong> option in the sort menu floats ticked songs to the top as you select — handy for reviewing a large selection.</p>

<!-- 4 -->
<h1>4. Sets &amp; Setlist</h1>
<p>The <strong>Sets</strong> column (middle) lists all your sets. The <strong>Setlist</strong> column (right) shows the songs inside whichever set is currently selected.</p>

<h2>Creating &amp; Managing Sets</h2>
<p>Tap <strong>New Set</strong> in the Sets panel header, type a name, and press Enter or tap <strong>Create</strong>. You can also create a set on the fly while adding songs — see below.</p>

<h2>Adding Songs to a Set</h2>
<p>Adding songs is driven from the <strong>Library</strong> panel:</p>
<ol>
  <li>Check the songs you want (every row has a checkbox). The <strong>select-all checkbox</strong> checks every song currently listed — so you can search or filter first (for example sort <strong>By Artist</strong> and type part of an artist's name in the search bar and open them) and then select-all to grab that whole group.</li>
  <li>Tap <strong>Add to…</strong> on the right of the action bar, then <strong>Set…</strong>.</li>
  <li>A window opens: type a name and tap <strong>Create</strong> to make a new set from your selection, or tap an existing set in the list to add them there. It always asks, so the songs never land in a set you didn't pick.</li>
</ol>
<p>Songs already in the target set are skipped, and Cue confirms how many were added. A song can live in any number of sets — adding it to a set never removes it from the library or from other sets.</p>
<p>Tap a set row to select it — its songs appear in the Setlist column. Tap it again to deselect.</p>
<p>To <strong>duplicate</strong> a set, tap the copy icon on its row. Cue creates a new set with the same songs under a <em>"(2)"</em> name — the songs are shared, not copied, so nothing is added to your library. The duplicate is a fresh local set: it is <em>not</em> published, even if the original was, so you can edit it and publish it separately when ready.</p>
<p>To delete a set, check its box and tap <strong>Delete</strong> (see <em>Selecting Sets</em> below). Songs stay in your library.</p>

<h2>Merging Sets &amp; Making a Book</h2>
<p>Check a set and tap <strong>Add to…</strong> in the action bar. Its menu has two choices. Both only <em>copy</em>: the sets you checked are never changed or deleted.</p>
<ul>
  <li><strong>Set…</strong> &mdash; merges the checked set into another, just like <em>Add to… &rarr; Set…</em> in the Library: type a name and tap <strong>Create</strong> to make a new set with its songs, or pick one of your sets from the list (most recent first, shared ones marked; a search box appears once you have more than a few). This works with <strong>one</strong> set checked at a time.</li>
  <li><strong>Book…</strong> &mdash; copies the songs of the checked set (or several sets) into a book: one you have, or a new one on a shelf. From one set, Cue offers a new book with the set's name. A song in more than one of the sets goes in once. The songs stay in your sets, and wherever else they were &mdash; still one song each, so an edit shows everywhere. A book lists its songs in the Library's sort order, not the set's running order.</li>
</ul>
<p>The set you merge <em>into</em> holds on to everything: its songs, the order they are in, its name (you can change it in the window if you like) and, if it is shared, its <strong>share link</strong>. The other set's songs go on the end. Any song that is already there is <strong>skipped</strong> rather than added twice, and it stays where it already was &mdash; merging never reorders songs you already had. If that set is sorted <strong>A&ndash;Z</strong>, the new songs sort in by title like everything else.</p>
<p><strong>Nothing is deleted.</strong> The set you checked is still there afterwards, unchanged, and no song leaves your library.</p>
<p>The window tells you how many songs will be added and how many skipped before you commit, and warns you that a shared set needs <strong>Send changes</strong> before anyone holding the link sees the new version. There is no undo, so the numbers are worth a glance. Only your own sets are offered: a set in <em>Shared with me</em> belongs to someone else, so Cue can't change it &mdash; copy it into your sets first if you want to merge into it.</p>
<p>To merge three sets, merge one into another and then the third into the same set.</p>

<h2>Selecting Sets</h2>
<p>Like the Library, every set row has an always-visible <strong>checkbox</strong>. Tapping a set's <em>body</em> still <em>activates</em> it (its songs show in the Setlist); the checkbox is only for multi-select, so a set can be both active and checked. The action bar's Export, <strong>Add to…</strong> and Delete light up once at least one set is checked; in the Add to… menu, <strong>Set…</strong> (merge) needs exactly one.</p>
<ul>
  <li><strong>Select-all checkbox</strong> — ticks / clears all listed sets (respects any active search filter); "<strong>N selected · ✕</strong>" shows the count and clears it.</li>
  <li><strong>Export ▾</strong> (in the header, beside <strong>New Set</strong>) — one set or many as PDF, PDF + Chord Charts, a JSON bundle, or (single set) a Setlist <code>.csv</code>. Where your device can share a file, <strong>Share… (email .json)</strong> also appears to email the bundle as an attachment. When a ticked song has ink, the menu starts with <strong>Include my ink</strong> — see <em>Annotations</em>.</li>
  <li><strong>Delete</strong> (on the right of the action bar) — permanently removes the selected sets; songs stay in your library.</li>
</ul>

<h2>Searching &amp; Sorting Sets</h2>
<p>The Sets column header includes a <strong>search bar</strong> and a <strong>sort menu</strong>, matching the Library panel. Type in the search bar to filter sets by name as you type. Use the sort menu to order by:</p>
<ul>
  <li><strong>A–Z</strong> — alphabetical by set name</li>
  <li><strong>Newest</strong> — most recently created or updated first</li>
  <li><strong>Oldest</strong> — oldest first</li>
  <li><strong>Shared</strong> — only sets you've published (they carry a share link)</li>
  <li><strong>Checked</strong> — floats the sets you've ticked to the top, live as you select</li>
</ul>

<h2>The Setlist Column</h2>
<p>With a set selected, the Setlist column shows its songs. From here you can:</p>
<ul>
  <li><strong>Drag songs</strong> to reorder them using the grip handle on the left (Custom sort mode). With a mouse, drag the handle. <strong>On a touch screen, hold the handle for a moment first</strong> — a flick is a scroll, so brushing a handle while scrolling the list can never move a song. That matters on stage, where a set you are playing from must not quietly reorder itself.</li>
  <li><strong>Sort A–Z</strong> — permanently sorts the set alphabetically</li>
  <li><strong>Tap any song row</strong> — selects that song (highlighted in indigo). Tap the same row again to deselect it.</li>
  <li><strong>Double-tap any song row</strong> — opens it directly in the editor. The setlist highlight follows Prev/Next navigation in the editor.</li>
  <li><strong>Present</strong> — launches Present mode starting at the selected song and continues forward through the rest of the set. Grayed out until a song is selected.</li>
  <li><strong>✎ Edit</strong> — opens the selected song in the Editor. When you return, the Library restores the same set, setlist, and selected song exactly as you left them. Grayed out until a song is selected.</li>
  <li><strong>Export ▾</strong> — export the set as: <strong>PDF</strong> (all songs as consecutive pages), <strong>PDF + Chord Charts</strong> (same, with one deduplicated chord reference page at the end), <strong>JSON bundle</strong>, or <strong>Setlist (.csv)</strong> — a comma-separated file with Title, Artist, and Key columns, one song per row</li>
  <li><strong>Trash icon</strong> — removes a song from the set without deleting it from the library</li>
</ul>

<!-- 5 -->
<h1>5. The Editor</h1>
<p>Tap a song in the Library to open it. Tap <strong>New Song</strong> in the Library panel header to start a blank song.</p>

<p><strong>Watch it:</strong> a 9-minute <a href="${EDITING_VIDEO}" target="_blank" rel="noopener noreferrer">video on editing songs</a> (${EDITING_VIDEO.replace(/^https:\/\//, '')}) shows a song's details, its words and chords, styling, the chord shape editor, and PDF songs.</p>

<h2>Metadata Bar</h2>
<p>Below the header, a row of fields describes the song:</p>
<table>
  <tr><th>Field</th><th>Description</th></tr>
  <tr><td><strong>Artist</strong></td><td>Artist or band name</td></tr>
  <tr><td><strong>Key</strong></td><td>Source key — choose from 24 options covering all major and minor keys. This is the key the song is written in; use <strong>Transpose</strong> (in the toolbar) to shift the display to a different key without changing the saved text.</td></tr>
  <tr><td><strong>Capo</strong></td><td>The fret your capo is on, 1&ndash;12, or &mdash; for none. <strong>A capo changes what you finger, not what you sound.</strong> A song in D with a capo on 2 is fingered in C and still sounds in D &mdash; so <strong>Key stays D</strong> and only the chords <em>drawn</em> come down, one semitone per fret. That applies everywhere they are drawn: the preview, Present, the PDF, and the chord diagrams, which show the shapes you actually finger. It is the opposite of <strong>Transpose</strong>, which changes what you <em>sound</em>; set both and they stack. The capo is shown beside the key in Present and on the PDF, because a chart drawn for a capo you haven't put on is the wrong song in the wrong key.</td></tr>
  <tr><td><strong>Tempo (BPM)</strong></td><td>Beats per minute</td></tr>
  <tr><td><strong>Tap</strong></td><td>Tap repeatedly in rhythm to measure BPM automatically</td></tr>
  <tr><td><strong>▶</strong></td><td>Plays 8 beats of audio to preview the current tempo and time signature</td></tr>
  <tr><td><strong>Time signature</strong></td><td>A picker offering <strong>4/4, 3/4, 2/4, 2/2, 6/8, 9/8, 12/8, 5/4</strong> and <strong>7/8</strong> — stored with the song and used by the metronome in Present mode. (It used to be a 4/4 ↔ 3/4 toggle.) A signature that arrived from an imported file but isn't on the list is shown as-is and left alone.</td></tr>
  <tr><td><strong>Duration (M:SS)</strong></td><td>Song length (e.g. <code>3:30</code>) — used by auto-scroll in Present mode</td></tr>
  <tr><td><strong>Display</strong> (<strong>Scroll</strong> / <strong>Page</strong>)</td><td><strong>Scroll</strong> (default) = the song scrolls in Present. <strong>Page</strong> = it moves a page at a time, or a screen at a time when the page is too big to read whole. Applies to both text and PDF songs. On an upright iPhone it is one button, <strong>SC</strong> or <strong>PG</strong>, showing what the song does now; tap it to change.</td></tr>
  <tr><td><strong>YouTube URL</strong></td><td>Paste any YouTube link (watch URL, short youtu.be link, or playlist link). A YouTube button appears in the editor and Present mode toolbars to open the video in an overlay player while you play along. Beside the label Cue shows the video's title, or says in red why it won't play (for example <strong>Only on YouTube</strong>). <strong>Find another</strong>, there and in the player, opens a YouTube search for the song in your browser; copy a better link and paste it here. When a song has a title and artist but no link, it says <strong>No link yet</strong>, and <strong>Find one</strong> opens the same search.</td></tr>
</table>
<p><strong>On an iPhone held sideways</strong> these fields wait behind a <strong>Details</strong> button on the toolbar, which shows the song's key, so there is room for the song. While you type, everything but your words steps aside; tap <strong>Done</strong>, or the <strong>✓</strong> above the keyboard, to bring the buttons back. With a Bluetooth keyboard or mouse the buttons stay. For more than a quick fix on an iPhone or iPad, a Bluetooth keyboard and mouse make editing much easier.</p>
<p>The song <strong>title</strong> is edited in the large field at the top of the editor header.</p>

<h2>Text Editor &amp; Chord Formats</h2>
<p>The main area is a plain-text editor. Cue supports two chord formats:</p>
<h3>Over-lyrics</h3>
<p>Chords sit on a dedicated line above the lyrics they belong to:</p>
<pre>G          Em         C          D
Here comes the sun, little darlin</pre>
<p>A chord line may carry a <strong>performance note in parentheses</strong> after any chord — <em>(Trill for 5 beats)</em>, <em>(let it ring)</em>, or one after each chord, as in <em>G (Riff)&nbsp;&nbsp;&nbsp;G (Riff)</em>. Leave a space before the opening parenthesis. The note stays in the chord row where you put it, and is never treated as a chord: it gets no diagram and never appears in the Chords panel.</p>
<pre>Dm&#8595;                Am \\\\   (Trill for 5 beats)
Love Potion Number Ni-ah-ah-a-ine</pre>
<p>The parentheses are what mark it. Plain words on a chord line turn the whole line back into lyrics, and deliberately so — a great many lyrics open with a word that is also a chord name (<em>A long time ago</em>, <em>Em and the rain came down</em>), and nothing about the spacing tells those apart from a chord followed by a note. Put a note in parentheses, or on a line of its own.</p>

<h3>Tablature</h3>
<p>Tab sits in a song as it is, in either format: a line that starts with a string name and a bar, with a run of at least four dashes, is kept as text and never searched for chords. Useful for a riff, or an alternate voicing of a chord.</p>
<pre>A|----2-----10----|
E|----3------7----|
C|----2------7----|
G|----0------7----|</pre>
<p>For a blank one, open the <strong>Ω</strong> menu above the text and tap <strong>Blank tab</strong>. It goes in at the cursor, on lines of its own, with one line per string of the instrument set in <strong>Settings</strong> (the GCEA ukulele if none is set), and the cursor on the top string's first dash. To keep the bars lined up, <em>select</em> a dash and type the fret over it rather than typing between dashes — select two dashes for a fret like 10. Tab is not transposed or moved by a capo: the frets stay as you wrote them.</p>

<h3>Inline (brackets)</h3>
<p>Chords are embedded inline within the lyric line:</p>
<pre>[G]Here comes the [Em]sun, [C]little [D]darlin</pre>

<p>A three-position switch in the toolbar sets the chord format for the whole song — <strong>Inline</strong>, <strong>Over</strong>, <strong>Imbed</strong> — converting the text and setting the preview and Present to match. They are ordered by how much room each gives a chord: inline in the lyric, a line of names above it, then a band of chord diagrams.</p>
<p><strong>Imbed</strong> is Over-lyrics with chord shapes drawn instead of names. It only appears when a chord instrument is set in <strong>Settings</strong> and you are not on a phone, since it needs diagrams to draw and the phone layout does not show them. Choosing <strong>Over</strong> turns it off.</p>
<p>On a portrait phone the switch does not fit the toolbar, so the format lives in the <strong>⋯</strong> menu as a two-way toggle (Imbed is not offered there); in phone landscape it is a short <strong>OL</strong> / <strong>IN</strong> button. When you <strong>paste</strong> a song into an empty editor, Cue auto-senses which format it's in and sets the switch for you; an empty editor shows "<strong>Sense Chords</strong>" until there's something to detect.</p>

<h3>Imbed — chords as diagrams</h3>
<p><strong>Imbed</strong> is the third position of the chord format switch. Choose it and, instead of chord <em>names</em> above the lyrics, Cue shows each chord's <em>diagram</em> — a small fingering grid — right where the chord falls, in the style of a printed uke sheet. It's a <strong>per-song</strong> setting saved with the song, and it carries into <strong>Present</strong> (where the diagrams scale up with the font) and into a <strong>single-song PDF export</strong>. It uses your instrument's library, honouring any custom shapes and the voicing you've picked for each chord in the chord panel; a chord with no shape falls back to its name. Imbed is a <strong>wide-screen</strong> feature (Mac, PC, iPad, tablets) — it's hidden on phones, where the diagrams wouldn't fit.</p>

<h2>Styling Lyrics</h2>
<p>You can color words and make them <strong>bold</strong> or <em>italic</em>. Styling applies to <em>lyrics only</em> — chords keep the single chord color set in Settings.</p>
<p>The styling toolbar is at the top of the <strong>Preview</strong>. <strong>Select some words in the preview first, then tap a control:</strong></p>
<ul>
  <li><strong>B</strong> — bold, <strong>I</strong> — italic (each is a toggle: tap again on the same selection to remove it)</li>
  <li><strong>Six color swatches</strong> — red, orange, yellow, green, blue, purple. Tapping the swatch that already matches the selection <em>clears</em> its color.</li>
  <li><strong>Eraser</strong> — removes bold, italic and color from the selection.</li>
</ul>
<p>It works in every chord format. Picking a color clears the selection so you can see it. To combine two styles, say bold <em>and</em> a color, do the color last, and select the words again if the selection has cleared.</p>
<h3>How styling is stored</h3>
<p>Styling is saved as small codes inside the lyric text itself. The Text panel hides them, so you see only your words and chords, with the chords right above their words. When a song has styling, a <strong>Codes</strong> button beside <strong>&Omega;</strong> shows them, and hides them again:</p>
<pre>**bold**   *italic*   {c=#dc2626}colored{/c}</pre>
<p>Because the markers live with the words, your styling survives switching between Over-lyrics and Inline, and renders everywhere the song appears — the preview, Present mode, exported PDFs, and shared sets. You can also type the codes yourself: they disappear, and the words take the style, as soon as you finish the pair.</p>
<div class="tip"><strong>Note:</strong> ChordPro (<code>.cho</code>) export strips these markers so other apps see clean lyrics — the exported file keeps your chords and words but not the colors or bold/italic. Cue's own JSON and Backup exports keep the styling, since they re-import into Cue. See <em>File Formats</em>.</div>

<h2>Toolbar Controls</h2>
<table>
  <tr><th>Control</th><th>What it does</th></tr>
  <tr><td><strong>Transpose</strong></td><td>Sets a saved <em>display key</em> for the song. The preview, Present mode, and the exported set PDF all render transposed to this key, without ever changing the source text or the song's real key. The Library also treats it as the song's key — it is what the key badge shows and what search, the <em>By Key</em> sort, and the key filter use. Saved with the song; choose the top option (the song's own key) to render untransposed. (This was called "View Key".)</td></tr>
  <tr><td><strong>Transpose source</strong></td><td>Bakes the current Transpose <em>into</em> the text: it rewrites the chords to the transposed key, makes that the song's Key, and clears the Transpose lens. Enabled only when a transpose is active; recoverable via <strong>Revert</strong> until you Save.</td></tr>
  <tr><td><strong>Chord format</strong></td><td>A three-position switch — <strong>Inline</strong> / <strong>Over</strong> / <strong>Imbed</strong> — setting the song's chord format for both the text and the preview (see above). Imbed is absent when no chord instrument is set, or on a phone.</td></tr>
  <tr><td><strong>Clear ink</strong></td><td>Deletes the ink drawn on this song in Present mode, after a confirmation. Only appears when the song has ink. The ink itself always shows on the preview, read-only.</td></tr>
  <tr><td><strong>Present</strong></td><td>Launches the current song in full-screen Present mode. If you opened the song from a list &mdash; the Library, a book or a set &mdash; the rest of that list comes too, so ◀ / ▶ carry on through it. When you arrive here via the <strong>Edit</strong> button in Present mode, this button changes to <strong>↩ Return to Performance</strong> — see <em>Editing During Performance</em> below.</td></tr>
  <tr><td><strong>← Prev / Next →</strong></td><td>Moves to the previous or next song. Appears when the editor is opened via the <strong>✎ Edit</strong> button in the Setlist column, the <strong>Edit</strong> button in Present mode, or by double-tapping a song in the Library or Setlist panel. Navigation order follows the list you opened from (or the set you were presenting). If there are unsaved changes, a confirmation dialog appears before navigating.</td></tr>
  <tr><td><strong>YouTube</strong></td><td>Opens the song's YouTube URL in an overlay player. Some videos only play on YouTube itself: tap <strong>Watch on YouTube</strong> under the video to open it there. Only shown when a YouTube URL is saved in the metadata bar. The button is grayed out if no URL is set.</td></tr>
  <tr><td><strong>‹ (back)</strong></td><td>First item in the header, on the <em>left</em>. Returns to the Library; if there are unsaved changes, a confirmation dialog appears first. Deliberately not an ✕ — this takes you back rather than throwing anything away — and deliberately not indigo, because indigo marks the primary action and that is <strong>Save</strong>.</td></tr>
</table>
<div class="tip"><strong>Tip:</strong> Theme and chord color are set in the <strong>Settings</strong> panel (⚙ gear icon in the Library header) and apply globally — you do not need to change them per song.</div>
<p><strong>On a phone,</strong> the header and toolbar buttons collapse to icons to save room — <strong>Present</strong> (TV), <strong>Find</strong> (magnifier), <strong>Save</strong> (disk) and <strong>Revert</strong> (circle-arrow) — and the <strong>Format</strong> toggle moves onto the compact toolbar as <strong>OL/B</strong>.</p>

<h2>PDF Songs</h2>
<p>There are two ways to get a PDF lead sheet into Cue. Use <strong>Import</strong> (see <em>Importing Songs</em>) when you have several files to bring in at once, or start a <strong>New Song</strong> and load the PDF right in the editor:</p>
<ul>
  <li><strong>Load PDF</strong> — a blank new song shows a <strong>Load PDF</strong> button under the placeholder text. Pick a file and the song becomes a PDF song: the sheet appears in the preview panel, and the Title fills in from the filename unless you have already typed one. The button disappears as soon as you type anything, since a chart you have written can't be turned into a PDF.
    <p>If the PDF turns out to hold a chord chart, written in <strong>brackets</strong> &mdash; <code>[C] No one to [C#dim7] talk with</code> &mdash; or with its <strong>chords above the lyrics</strong>, Cue offers you a choice before it commits, and shows the first few lines it found so the choice isn't blind:</p>
    <ul>
      <li><strong>Load as text</strong> &mdash; the chart comes out of the PDF and becomes an ordinary song. You can transpose it, switch its chord format, put a capo on it, Condense it, and ink lands on the words rather than on a picture. Cue puts back the blank lines between verses (a PDF records where each line sits, not that a verse ended) and then opens <strong>Fill in song details</strong> so the title, artist and YouTube link can be filled in and the page's headers and footers removed. The PDF itself is not kept &mdash; a song is text or pages, not both.</li>
      <li><strong>Keep it as a page</strong> &mdash; exactly what Load PDF has always done.</li>
    </ul>
    <p>The offer only appears when there is really a choice to make: the PDF has a text layer, that text is a chord chart, and the editor is empty so nothing can be stranded. A <strong>scanned</strong> PDF &mdash; a photo or a screenshot saved as a PDF &mdash; has no text in it at all, so it is simply loaded as a page. So is anything longer than <strong>12 pages</strong>, on the grounds that a songbook is not a song. To split a songbook into songs, use <strong>Import</strong> (see <em>Importing PDFs</em>).</p>
  </li>
  <li><strong>Replace PDF</strong> — on a song that is already a PDF, tap <strong>Replace PDF</strong> above the sheet in the preview (on a phone it is in the <strong>⋯</strong> menu) to swap in a different file (a rescan, or a cleaner copy) while keeping the song's title, chords, set membership and ink.</li>
  <li><strong>Rotate</strong> — a sheet that came in upside down or sideways: tap <strong>Rotate</strong> above the PDF in the preview to turn it a quarter turn clockwise (twice for upside down), then Save. With more than one page it reads <strong>Rotate all</strong>, and each page has its own rotate button in its top corner for a page that needs turning on its own. Present, the preview and PDF exports all show it that way up. Ink doesn't turn with the page, so rotate before you draw.</li>
  <li><strong>Page stops</strong> — choose where the pedal stops on a PDF that is too big for the screen, as on a tablet held sideways. Tap <strong>Page stops</strong> above the PDF in the preview, then tap the line of music you want at the top of the screen after a press. Cue puts a numbered line just above it. Drag the number to move a stop, tap <strong>✕</strong> to remove it, and tap <strong>Page stops</strong> again when you're done, then <strong>Save</strong>. Set <strong>Display</strong> to <strong>Page</strong> to use them in Present. Pages without stops turn where Cue finds best, and on a smaller screen Cue adds a stop of its own rather than pass music you haven't seen. The stops go with the song when you share or export it as .json. Rotating a page removes its stops.</li>
</ul>
<p>Both are staged until you <strong>Save</strong> — <strong>Revert</strong> discards a PDF you picked by mistake, and nothing is written until you save. If the song is in a published set, saving a replacement re-uploads the new sheet the next time you publish.</p>
<p>Either way, the metadata bar still applies — give it a Title, Artist, Key, Tempo and so on — and the <strong>Display</strong> switch chooses how it shows in Present (scroll through its pages, or Page mode). You don't edit the PDF's contents, but you can:</p>
<ul>
  <li><strong>Show it in another key.</strong> Set the song's <strong>Key</strong> in the metadata bar, then use <strong>Transpose</strong> as on any song. Cue finds the chords printed on the page, covers each one and writes it again in the new key, in the page's own size and colour: rows of chords over the lyrics, chords in brackets, and rows that start with a label such as <code>V1:</code> or <code>Chorus:</code>. It does this in the preview, and in Present (scrolling or Page mode).
    <p><strong>Chord diagrams printed on the page</strong> would teach the old key's shapes, so Cue hides them, and the chord panel shows the new key's shapes instead. A page whose chords are printed only as diagrams, with no chord names, gets Cue's own diagrams of the moved chords drawn in their place.</p>
    <p><strong>A capo</strong> works as it does on a text song: the page is drawn in the shapes you finger, and the chords are spelled for that key (C with a capo on 2 is fingered in B♭, so you see E♭ and B♭, not D♯ and A♯). Present shows <strong>Capo 2</strong> at the top of the page, since a PDF has no Key line to put it beside.</p>
    <p><strong>What can't move.</strong> A <strong>scanned</strong> PDF, a photo of the page, has no text for Cue to read, so it stays in its printed key; the editor says so above the sheet. A word in brackets that isn't a chord, such as <code>[stop]</code>, or a key named in a note (&ldquo;original key (C#)&rdquo;), is left as printed. The exported set PDF prints PDF pages as they were printed.</p>
  </li>
  <li><strong>Add chord diagrams.</strong> Type the chords the song uses into the text box (e.g. <code>[G] [C] [D] [Em]</code>) and their diagrams appear in the chord sidebar and over the sheet in Present, toggled on/off like any song. With nothing typed, the panel lists the chords Cue read off the page. Typed chords move with Transpose only when Cue can move the page's chords too, so the panel always matches the page.</li>
  <li><strong>Annotate it in Present</strong> (see below), and share it in a published set (see <em>Shared Sets</em>).</li>
  <li><strong>Tap its links.</strong> Links in the PDF work in Cue, with a faint blue tint over each so you can see where they are. A web link (a YouTube video, a lesson, a site) opens in Safari; come back to Cue from the app switcher. A link to another page of the same PDF, such as a contents page, goes to that page, in the preview and in Present. In Page mode, a tap on a link opens it, and a tap anywhere else turns the page as usual. While you're drawing, the pen gets the page and links don't respond. Links stay with the PDF only: a page brought in as a chart leaves its links behind. A song cut from a book keeps its web links but not its links to other pages of the book, which would have nowhere to go.</li>
  <li><strong>Use the AI menu.</strong> The tools that <em>research</em> a song work on a PDF, because they go by its title and any chords you typed rather than by reading the sheet: <strong>Fill in song details</strong> (which identifies the song from its title alone when you haven't typed anything), <strong>Find music online</strong>, <strong>Add missing chord shapes</strong>, <strong>Strumming pattern</strong> and <strong>Ask about music</strong>. The tools that <em>rewrite chart text</em> are greyed out, since a PDF has none to rewrite — <strong>Clean up formatting</strong>, <strong>Detect structure</strong> and <strong>Condense</strong>. <strong>Transposing advice</strong> works once Cue has found the chords printed on the page; it is greyed out for a scan, which can't change key.</li>
</ul>

<h2>Annotation Overlay</h2>
<p>Ink drawn over a song in <strong>Present mode</strong> always shows on the editor's preview, so you can see what you marked without doing anything. It is read-only here; drawing is done in Present mode.</p>
<ul>
  <li><strong>Clear ink</strong> — deletes all annotations for the song. A <em>Clear ink?</em> confirmation appears first; once cleared, the button disappears.</li>
</ul>
<p>The ink is drawn on the preview, so keep the <strong>Preview</strong> panel visible to see it.</p>

<h2>Find &amp; Replace</h2>
<p>Tap the <strong>Find</strong> button in the toolbar, or press <strong>Cmd+F</strong> (Mac) / <strong>Ctrl+F</strong> (PC), to open the Find &amp; Replace bar. The button highlights indigo while the bar is open. Buttons: <em>Find next</em>, <em>Replace</em> (one at a time), and <em>Replace all</em>. Press <strong>Escape</strong>, tap ✕, or tap <strong>Find</strong> again to close.</p>
<p>To search for special characters, use these escape sequences in either field:</p>
<ul>
  <li><code>\n</code> — newline (end of line)</li>
  <li><code>\t</code> — tab character</li>
</ul>
<p>For example, to remove blank lines you could replace <code>\n\n</code> with <code>\n</code>.</p>

<h2>Saving &amp; Exporting</h2>
<p>The <strong>song title</strong> sits beside the back button at the top of the editor, in a bordered box — it is an editable field, not a heading, so tap it to rename the song.</p>
<p>The <strong>Save</strong> button is grayed out until you make a change. Once any field is edited — lyrics, chords, title, artist, key, tempo, duration, or time signature — Save activates and turns indigo.</p>
<p>To return to the Library, tap the <strong>‹ back button</strong> at the top <em>left</em> of the editor header — the same corner and the same button as the way out of Present. If there are unsaved changes, a dialog appears with three choices:</p>
<ul>
  <li><strong>Save</strong> — saves your changes and returns to the library</li>
  <li><strong>Discard</strong> — drops changes and returns to the library</li>
  <li><strong>Keep editing</strong> — closes the dialog and stays in the editor</li>
</ul>
<p>To export songs, tick them in the Library panel and use <strong>Export ▾</strong>: <strong>PDF</strong>, <strong>PDF + Chord Charts</strong>, <code>.json</code>, <strong>Share…</strong> (where the device can share files), and ChordPro — a <code>.cho</code> file for one song, or a ZIP of <code>.cho</code> files for several. <em>JSON is the format that keeps everything</em> — lyric styling, per-song display settings, the file behind a PDF lead sheet, and your ink if you ask for it; ChordPro keeps only chords and lyrics, so a PDF song exports as an empty chart. When a ticked song has ink, the menu starts with <strong>Include my ink</strong> — see <em>Annotations</em>.</p>
<p><strong>Watch it:</strong> a 6-minute <a href="${EXPORT_VIDEO}" target="_blank" rel="noopener noreferrer">video on exporting and backups</a> (${EXPORT_VIDEO.replace(/^https:\/\//, '')}) shows each kind of export, sending your ink along, where the file goes on each device, and the save folder.</p>

<h2>PDF Export &amp; Chord Charts</h2>
<p>A set's export is in <strong>Export ▾</strong> at the top of the <strong>Sets</strong> column. Tick a set, then choose from the Export menu:</p>
<ul>
  <li><strong>PDF</strong> — all songs in the set as consecutive A4 pages, each with title, artist, key, tempo, and chord/lyric content.</li>
  <li><strong>PDF + Chord Charts</strong> — same as above, plus a single <em>Chord Reference</em> page at the end listing every unique chord across the entire set as a fretboard diagram, drawn for the instrument chosen in <strong>Settings → Chord instrument</strong> (Ukulele, Baritone, or Guitar). Diagrams respect your preferred voicings and any custom chord shapes you have defined.</li>
  <li><strong>JSON bundle</strong> — the set and all its songs in one portable file.</li>
  <li><strong>Setlist (.csv)</strong> — a spreadsheet file of the set's songs in order, with each one's title, artist and key. It works on one set at a time.</li>
</ul>
<div class="tip"><strong>Tip:</strong> The exported set PDF honors each song's View Key — every song prints in its saved display key, matching Present mode. Songs with no View Key set print in their written key. The stored chords are never changed either way.</div>
<div class="tip"><strong>Tip:</strong> Each song also prints in its own <strong>Format</strong>, as Present shows it: an <strong>Inline</strong> song prints with its chords in brackets inside the words, an <strong>Over Lyrics</strong> song with its chords above them.</div>
<p><strong>Imbed in the PDF:</strong> a single song exported to PDF with <strong>Imbed</strong> on (see <em>The Editor → Imbed</em>) prints its chord <em>diagrams</em> above the lyrics instead of names. PDFs are always <strong>black &amp; white</strong>. (Set PDFs don't inline the diagrams yet — they use the Chord Reference page.)</p>

<!-- 6 -->
<h1>6. Chord Diagram Sidebar</h1>
<p>The <strong>Chords</strong> panel shows a chord diagram for every chord detected in the current song, drawn for the instrument chosen in <strong>Settings → Chord instrument</strong> — Ukulele or Baritone (4 strings) or Guitar (6 strings). There is no separate switch for it: the panel is shown whenever an instrument is set, and setting the instrument to <strong>None</strong> hides it entirely. On a phone it is one of the three panels on the floating <strong>Text / Preview / Chords</strong> selector instead. The selector slides out of the way as you scroll down, and comes back when you scroll up.</p>
<ul>
  <li>Use <strong>−</strong> / <strong>+</strong> at the top to scale diagrams smaller or larger (5 size levels)</li>
  <li>When a chord has multiple voicings, all options are shown — tap one to select it as the preferred shape for that chord name. The preferred voicing is remembered per instrument.</li>
</ul>

<h2>Adding Custom Chord Shapes</h2>
<p>Scroll to the bottom of the Chords panel and tap <strong>Add</strong>. A form appears with a live preview that updates as you type.</p>
<table>
  <tr><th>Field</th><th>Description</th></tr>
  <tr><td><strong>Chord Name</strong></td><td>The label shown above the diagram (e.g. <code>G</code>, <code>Dm7</code>, <code>Bb</code>)</td></tr>
  <tr><td><strong>Fret Numbers</strong></td><td>One fret position per string, in string order, separated by dashes — <strong>4 values</strong> for a ukulele or baritone (G · C · E · A / D · G · B · E) or <strong>6</strong> for a guitar (E · A · D · G · B · E). Use <code>0</code> for open, <code>X</code> for muted, and any number for a fret position. Example: <code>0-0-0-3</code> (ukulele) or <code>X-3-2-0-1-0</code> (guitar C).</td></tr>
  <tr><td><strong>Finger Numbers</strong></td><td>Optional fingering in the same string order (no dashes needed) — 4 or 6 digits to match the frets. Use <code>1</code>=index, <code>2</code>=middle, <code>3</code>=ring, <code>4</code>=pinky, <code>0</code>=none</td></tr>
</table>
<p>Tap <strong>Save</strong> to add the shape. To edit a shape, <strong>double-click</strong> (or double-tap) its diagram in the Chords panel: the form opens with that chord's numbers filled in. A shape you made is changed; one of Cue's own is left as it was, and yours is added beside it. Either way, this song uses the result. You can also tap a chord, then <strong>Done</strong>, then the pencil at the bottom. To delete a custom shape, hover over its diagram and tap the <strong>×</strong> badge in the top-right corner.</p>

<h2>Exporting &amp; Importing Custom Chords</h2>
<p>Custom chord shapes are stored on the device rather than in the cloud. <strong>Google Drive Sync</strong> keeps them the same on your connected devices, and a <strong>Backup</strong> carries them — every instrument's, plus the built-ins you have deleted — so restoring a backup on another device brings your chord library with it. The buttons in the Chords panel footer move or share <em>one</em> instrument's shapes on their own, which is what you want for sending a few shapes to someone else rather than copying a whole library.</p>
<ul>
  <li><strong>Export</strong> — saves every shape the Chords panel uses for this instrument, Cue's own and yours, as a spreadsheet file, <code>cue-chords-YYYY-MM-DD.csv</code>. Its first line names the instrument.</li>
  <li><strong>Import ▾</strong> — opens a format picker. Choose <strong>CSV</strong> for a spreadsheet file like the one Export saves, or <strong>JSON</strong> for a chord library saved by an older Cue. Cue adds the incoming shapes to your library — shapes you already have are skipped. A summary says how many were added.</li>
</ul>
<h3>CSV Format</h3>
<p>Each row in the CSV file represents one chord shape: <code>Name,Frets,Fingers</code>. The Fingers column is optional.</p>
<pre>C,0-0-0-3,0001
G,0-2-3-2,0213
Bb,8-10-11-10,1243</pre>
<p>Frets are dash-separated numbers in string order — 4 values for ukulele/baritone (e.g. G · C · E · A), 6 for guitar (E · A · D · G · B · E). Use <code>0</code> for open, <code>X</code> for muted. Fingers are optional (no dashes): 1=index, 2=middle, 3=ring, 4=pinky. Custom shapes belong to the active <strong>Chord instrument</strong> — export/import while that instrument is selected.</p>
<div class="tip"><strong>Tip:</strong> Open an exported file in any spreadsheet app to see the shapes, change them or add your own, then import it back into Cue.</div>
<p><strong>Watch it:</strong> a 6-minute <a href="${EXPORT_VIDEO}" target="_blank" rel="noopener noreferrer">video on exporting and backups</a> (${EXPORT_VIDEO.replace(/^https:\/\//, '')}) ends with the chord shapes being exported and imported.</p>

<!-- 7 -->
<h1>7. Present Mode</h1>
<p>Present mode is full-screen. It is designed to be mirrored to a TV or projector while you perform.</p>

<p>There is no top bar. Every control lives on the one <em>floating control panel</em> described below, which you can drag wherever suits the stage — the only fixed thing is the <strong>‹ back button</strong> in the top-left corner, level with the song title, which is always the way out (<code>Escape</code> on a keyboard).</p>

<h2>The Floating Control Panel</h2>
<p>A panel of large round buttons floats over the song, in the lower-right corner by default. It is sized for a fingertip on stage — no hunting for small toolbar buttons mid-song.</p>
<p>It holds two sets of buttons, and the <strong>pill at the top switches between them</strong>. The pill always shows the icon of where it will take you: a <strong>wrench</strong> while you are looking at the controls, a <strong>dial</strong> while you are looking at the tools. Press it and it swaps to the other — one press teaches the pairing. Whichever you were last on is remembered.</p>

<h3>Controls</h3>
<table>
  <tr><th>Button</th><th>Action</th></tr>
  <tr><td><strong>A− / A+</strong></td><td>Shrink or enlarge the lyric text. Your size is remembered when you leave and re-enter Present mode. Cue gives each song a column as wide as its own longest line rather than a fixed width, so a song with short lines can be pushed considerably larger than one with long ones before it runs out of room.
  <br><br>The size you set is a preference across the whole set; Cue only overrides it when a song physically cannot fit the width, and then only downwards — which is why <strong>A+</strong> dims on a wide song. It is not broken: that song is already scaled to fit and its longest line is setting the size. Hovering the dimmed button says so. A+ also dims at the largest size, and on a PDF, whose sheet is sized by the page instead.
  <br><br><strong>A−</strong> is the only control over how much of a song you see at once — the automatic fitting is about width and never about height — so it is what you reach for to get more lines on screen and fewer page turns.</td></tr>
  <tr><td><strong>◀ / ▶</strong></td><td>Previous / next song. On a song in Page mode they turn pages first; from a song's first page, ◀ goes to the top of the song before it, or to its last page if you set that in Present settings. Dimmed when there is nowhere further to go.</td></tr>
  <tr><td><strong>Metronome (count-in)</strong></td><td>Plays a <strong>two-bar</strong> count-in, then stops — 8 beats in 4/4, 6 in 3/4, and so on. It counts the pulse you actually feel, so the compound signatures count in groups of three: <strong>6/8 counts 2 to the bar, 9/8 counts 3, 12/8 counts 4</strong> (twelve clicks would be no use to play to). It is a count-in, not a running metronome. Dimmed when the song has no tempo set. Sound or Visual is chosen in <strong>Present → wrench tab → gear → Count-in</strong>.</td></tr>
  <tr><td><strong>F / S</strong></td><td>Faster / slower auto-scroll — about 20% per press, with a brief readout of the current pace. See <em>Auto-Scroll</em>.</td></tr>
  <tr><td><strong>↓ / ❚❚</strong></td><td>Starts auto-scroll; turns into a pause button and lights up while running.</td></tr>
  <tr><td><strong>Save M:SS</strong></td><td>Only on your own songs, and only once you have changed the pace: bakes the current timing into the song's Duration. Otherwise the row just shows the play time.</td></tr>
</table>

<h3>Tools</h3>
<table>
  <tr><th>Button</th><th>Action</th></tr>
  <tr><td><strong>Gear</strong></td><td>Opens <strong>Present settings</strong> — see below.</td></tr>
  <tr><td><strong>E</strong></td><td>Opens the current song in the editor — see <em>Editing During Performance</em>. Hidden on the shared-set viewer.</td></tr>
  <tr><td><strong>PG / SC</strong></td><td>Page mode or Scroll mode for this song. Indigo means a page or a screen at a time; off means continuous scrolling.</td></tr>
  <tr><td><strong>YouTube</strong></td><td>Opens the song's YouTube URL in a small window over the song. Drag it by its title bar; the arrows make it larger or smaller (full width on an upright iPhone), and <strong>⌄</strong> folds it down to the bar while the sound keeps playing. If the video won't play there, tap <strong>Watch on YouTube</strong> under it. Dimmed when the song has no URL saved.</td></tr>
  <tr><td><strong>Ink</strong></td><td>Toggles annotation mode so you can draw over the song — see <em>Annotations</em>. An Apple Pencil always draws even when this is off. It switches itself off in two places: when you move to the <strong>Controls</strong> tab, since the button that armed it is no longer on screen, and when you clear every stroke, since there is nothing left to draw on. Hidden on the shared-set viewer.</td></tr>
  <tr><td><strong>Chords</strong></td><td>Shows or hides the chord diagram panel. A song with no chord names keeps the panel closed, since it would have nothing to list. Press <strong>C</strong> to open it for that song only.</td></tr>
  <tr><td><strong>Lead</strong> (a dot with waves)</td><td>Leads the band: every tablet following this set moves with yours — see <em>Leading the Band</em>. Shown when you present a set you have published.</td></tr>
</table>

<h3>Moving, hiding and fading</h3>
<ul>
  <li><strong>Drag it anywhere.</strong> Press and drag from any part of the panel — including the buttons. A tap is never mistaken for a drag. Its position is saved on this device and stays on-screen if you rotate or resize.</li>
  <li><strong>Collapse it.</strong> The up arrow in the panel's top-right corner shrinks it to a small blue button with two halves. The <strong>dial</strong> or <strong>wrench</strong> on top brings the panel back, on the controls or the tools, whichever you were last on; below it, <strong>↓ / ❚❚</strong> starts and pauses auto-scroll, so pausing mid-song is one tap. On a song in Page mode, or with Pedal paging mode on, there is no auto-scroll, so it is a single round button, the dial or wrench alone. Collapsed or expanded is remembered.</li>
  <li><strong>It fades when idle.</strong> After a few seconds without input (<strong>Controls fade delay</strong> in Present settings) the panel collapses to the blue button and dims, so it does not compete with the lyrics. Any touch brings the button back to full strength; its dial or wrench brings back the panel.</li>
</ul>
<p>The keyboard shortcuts still work too: <code>+</code> / <code>−</code> for text size, the arrow keys (or Page Up / Page Down) for songs, and <code>space</code> for auto-scroll. A page-turner pedal uses these same keys — see <em>Page-Turner Pedals</em>.</p>
<div class="tip"><strong>Note:</strong> On a narrow screen the chord sidebar opens as a panel over the song and covers the floating controls. Close it with its <strong>✕</strong> — or the <strong>Chords</strong> button on the panel's Tools tab — to reach them again.</div>

<h2>Seeing a Chord Shape</h2>
<p><strong>Tap any chord</strong> in the song and its shape appears just above that chord, for five seconds. Tap anywhere else to dismiss it sooner. The diagram follows the lyrics as they scroll, including under auto-scroll, and flips below the chord if you tap one near the top of the screen.</p>
<p>It shows the voicing this song is set to play — your own custom shapes included — and the chord is already transposed, so you get the shape you are actually playing rather than the one that was typed. A chord Cue has no shape for shows its name and <strong>Not listed</strong>, which also covers a chord whose shapes you have hidden.</p>
<p>This is the quickest way to check one shape without giving up screen width, and it is especially handy on a phone, where the chord panel costs a third of the stage. It is off when <strong>Chord instrument</strong> is set to None, and it never fires while you are drawing, or for an Apple Pencil.</p>

<h2>Annotations</h2>
<p>Tap the <strong>ink</strong> button on the panel's Tools tab to draw over the song. A floating tool strip appears at the bottom of the screen with these tools:</p>
<table>
  <tr><th>Tool</th><th>What it does</th></tr>
  <tr><td><strong>Red / Blue pen</strong></td><td>Draw freehand ink in red or blue.</td></tr>
  <tr><td><strong>Highlighter</strong></td><td>Draw a translucent yellow highlight over lyrics or chords.</td></tr>
  <tr><td><strong>Eraser</strong></td><td>Tap any stroke to remove that whole stroke.</td></tr>
  <tr><td><strong>Undo</strong></td><td>Removes the last stroke drawn.</td></tr>
  <tr><td><strong>Clear</strong></td><td>Removes all ink for the current song, after a confirmation.</td></tr>
</table>
<p>An <strong>Apple Pencil</strong> (or other stylus) always draws, even when annotation mode is off — so you can jot a quick note with the pencil and still tap with a finger to navigate. The floating control panel stays put while you draw; drag it aside or collapse it if it sits over the part of the song you want to mark up.</p>
<p>Ink is saved automatically per song and scales with the content as you resize or change the font size — this works over <strong>PDF lead sheets</strong> too, where marks are anchored to the page so they line up whether the PDF is scrolling or in Page mode. To review a text song's ink later without entering Present mode, open it in the editor and tap <strong>Ink</strong> — see <em>The Editor → Annotation Overlay</em>.</p>
<p><strong>Sending your ink with an export.</strong> Ink is yours alone unless you choose otherwise. When a song or set you are exporting has ink, tick <strong>Include my ink</strong> at the top of the <strong>Export ▾</strong> menu. It starts off every time.</p>
<ul>
  <li><strong>.json and Share…</strong> carry the ink on every song. It shows when the file is imported into Cue, and can be added to or rubbed out there.</li>
  <li><strong>PDF</strong> draws the ink onto songs that are PDFs, so it shows in any app and on paper. A chart saved as PDF leaves its ink out, because the PDF lays the words out differently from the screen.</li>
  <li><strong>Importing never replaces your own ink</strong> unless you ask. A song you skip because you already have it gets the ink in the file only if yours has none and is the same version. If you overwrite a single song and both have ink, Cue asks whose to keep.</li>
</ul>
<div class="tip"><strong>Note:</strong> A full <strong>Backup</strong> always includes your ink. ChordPro files, the Setlist file and shared sets never do — a shared set shows no ink to its viewers.</div>

<h2>Count-In</h2>
<p>Tap the <strong>metronome</strong> button on the floating panel to hear or see a two-bar count-in. It plays a fixed number of beats and stops on its own — it does not keep running. The mode is set in <strong>Present settings</strong> (the panel's wrench tab, then the gear) under <strong>Count-in</strong>:</p>
<ul>
  <li><strong>Sound</strong> — plays audio clicks. The downbeat of each measure is a higher pitch; other beats are lower.</li>
  <li><strong>Visual</strong> — no sound. The screen flashes white (dark theme) or black (light theme) once per beat. Downbeats flash at full intensity; other beats flash softer.</li>
</ul>
<p>Tempo and time signature are read directly from the song — 4/4 counts 8 beats across 2 measures, 3/4 counts 6, 6/8 counts 4 (two dotted-quarter pulses a bar), 12/8 counts 8. Set them in the editor and they are used automatically when presenting. With no tempo set, the button is dimmed. In a compound signature the <strong>Tempo</strong> you enter is the pulse you count, not the eighth note.</p>

<h2>Auto-Scroll</h2>
<p>Tap the <strong>↓</strong> button on the floating panel, or on the blue button it collapses to — or press <code>space</code> — to start scrolling. The button becomes <strong>❚❚</strong> while running.</p>
<ul>
  <li><strong>With Duration set</strong> — Cue scrolls at exactly the pace needed to reach the bottom as the song ends.</li>
  <li><strong>Without Duration</strong> — a slow fixed speed is used instead. Set a Duration on the song for pacing that matches the music.</li>
</ul>
<p><strong>Adjust the pace live.</strong> The <strong>F</strong> and <strong>S</strong> buttons speed up / slow the scroll by about 20% per press; a brief <strong>"Scroll 120%"</strong> readout shows the current pace. The bottom row shows the resulting play time — on your own song, once you've changed the pace it becomes a <strong>"Save M:SS"</strong> button that bakes that timing into the song's Duration; otherwise it just shows the time (shared songs included).</p>
<p><strong>Pause leaves you where you are.</strong> Tapping <strong>❚❚</strong> stops the scroll in place, and tapping <strong>↓</strong> again picks up from that same spot — it never jumps back to the top. To restart from somewhere else, scroll the lyrics there yourself and start again. Moving to another song does reset to the top.</p>

<div class="tip"><strong>Screen wake lock:</strong> Cue requests a screen wake lock when entering Present mode so the display does not dim or sleep during a performance.</div>

<h2>Navigating a Set</h2>
<p>When presenting a set, use the <strong>◀</strong> and <strong>▶</strong> buttons on the floating control panel to move between songs. They dim at the first and last song. You can also use the keyboard arrow keys (<code>←</code> <code>↑</code> / <code>→</code> <code>↓</code>), Page Up / Page Down, or a page-turner pedal — see <em>Page-Turner Pedals</em> below.</p>
<p><strong>Starting from any song:</strong> select a song in the Setlist column by tapping its row, then tap <strong>Present</strong>. Presentation starts from that song and continues forward through the rest of the set.</p>

<h2>Leading the Band</h2>
<p>One person leads, and everyone else's tablet follows: the same song, in the same key, scrolled to the same line or turned to the same page. The band shares a set the usual way, and each member opens its link; nobody else needs an account.</p>
<p><strong>Watch it:</strong> a 4-minute <a href="${SHARED_SET_VIDEO}" target="_blank" rel="noopener noreferrer">video on playing from a shared set</a> (${SHARED_SET_VIDEO.replace(/^https:\/\//, '')}) shows following, unfollowing and leading.</p>
<h3>To lead</h3>
<ol>
  <li><strong>Sign in</strong> and <strong>publish and share</strong> the set (see <em>Shared Sets &amp; Cloud Sync</em>). Only the set's owner, signed in, can lead it, so nobody with the link can move everyone's screens.</li>
  <li>Present the set from your Library, open <strong>Tools</strong> and tap <strong>Lead</strong>. A small label at the top reads <strong>Leading · 3 following</strong>, counting the tablets following now.</li>
  <li>Play as usual: change songs, scroll by hand or with auto-scroll, change the key, turn pages with the pedal. Every follower moves with you.</li>
  <li>Tap <strong>Lead</strong> again to stop, or leave Present. Followers' tablets are theirs again at once.</li>
</ol>
<p>If Lead can't start, the label says why for a few seconds: <strong>Sign in to lead the band</strong>, or <strong>Share this set, then lead it</strong>.</p>
<h3>To follow</h3>
<ul>
  <li>Open the set's shared link. While the leader is leading, a green <strong>Follow</strong> button appears at the top of the set; tap it and Present opens wherever the leader is.</li>
  <li>While you follow, the leader moves your song. A finger, the scroll wheel, ◀ / ▶, a pedal and auto-scroll are ignored, so a bump on stage can't throw you out. Try one and a small <strong>Unfollow</strong> button at the top lights up to show why.</li>
  <li>The tablets needn't match. An iPad shows more lines than most other tablets, so yours goes the same share of the way through the song as the leader's: when the leader reaches the end, so do you. If a song fits on the leader's screen but not yours, the leader has nothing to scroll, so you may scroll it with a finger, still following. The leader's next move brings you back.</li>
  <li>Tap <strong>Unfollow</strong> to go your own way, and <strong>Follow</strong> to rejoin. They're small and faded so they take little of the page. You always play in the leader's key.</li>
  <li>While you follow, a PDF in Page mode shows the whole page, so wherever the leader is on it, you can see it.</li>
  <li>If you open a song from the set on your own, you aren't following until you tap <strong>Follow</strong>. When the leader stops, the button goes away; when they start again, you follow again.</li>
</ul>
<div class="tip"><strong>Wi-Fi:</strong> the leader's moves go through Cue's server, so every tablet needs an internet connection, though not the same network. A follower whose tablet went to sleep picks up where the leader is when it wakes.</div>

<h2>Page-Turner Pedals &amp; How Songs Advance</h2>
<p>A Bluetooth page-turner pedal pairs with an iPad as a keyboard, so it works in Present mode with no setup — each press sends a key Cue already listens for. Cue maps <strong>Next</strong> to <code>→</code>, <code>↓</code>, or <code>Page Down</code>, and <strong>Previous</strong> to <code>←</code>, <code>↑</code>, or <code>Page Up</code>. The on-screen ◀ / ▶ and the arrow keys do the same, and a held pedal turns one page, not several. What Next / Previous <em>do</em> is set two ways:</p>
<h3>Page mode — per song</h3>
<p>Turn on <strong>Display → Page</strong> for a song (in the editor's metadata bar, or with the <strong>PG / SC</strong> button in Present) and Present moves through it by the page or the screen. At the end, Next rolls on to the next song. A <strong>PDF</strong> page is shown whole when that is big enough to read, as on an upright tablet, and each press turns the page. When it isn't, as on a tablet held sideways, the page fills the width instead: each press moves down one screen, stopping in the white space between two lines of music so none is cut in half (or where you have set <strong>Page stops</strong> in the editor), and then goes to the next page. Cue finds the spaces itself, on scans too; where there is none, such as in a picture, it moves about one screen. You can move the page with a finger as well, and tapping the page works like the presses: the left third goes back, the rest goes on. A chord song turns by the screen: each press moves down one screen, keeping a line or two in view so you don't lose your place, and goes to the next song once the last line is showing. Previous goes back the same way; from the start of the song it goes to the top of the song before, so you start that song again. To read back through a book page by page instead, set <strong>Previous on Page songs</strong> to <strong>Last page</strong> in Present settings. This is the natural fit for a multi-page <strong>PDF</strong> lead sheet. A chord song that fits on one screen goes straight to the next song.</p>
<p>Page mode was called <strong>Full Page</strong> in earlier versions.</p>

<h3>Long lines</h3>
<p>When a line is wider than the screen, Cue wraps it and continues on the next line, <strong>indented</strong> so you can see at a glance that it's the rest of the line above rather than a new one. It breaks <strong>between words</strong>, keeping a chord welded to the syllable it sits above — so a chord written inside a word, like <code>won[G]derful</code>, can never split the word across two lines. The same applies to exported PDFs. A single stretch with no spaces in it that is wider than the screen is the one case that still can't be broken anywhere.</p>

<h2>Present Settings</h2>
<p>The settings that only matter while you are presenting live <em>in</em> Present, not in the main Settings panel — you cannot sensibly judge a page-turn glide or a fade delay from a settings screen. Tap the <strong>wrench</strong> on the floating panel, then the <strong>gear</strong>:</p>
<table>
  <tr><th>Setting</th><th>What it does</th></tr>
  <tr><td><strong>Controls fade delay</strong></td><td>0–5 seconds before the floating controls and side buttons dim and collapse. 0 hides them straight away. <strong>Keep controls up (practice mode)</strong> stops them fading at all.</td></tr>
  <tr><td><strong>Panel size</strong></td><td><strong>Full</strong> or <strong>80%</strong> — the size of the floating controls and tools panel, and of the blue button it collapses to. 80% is as small as it goes, because that is where the buttons reach the smallest size that is still a reliable tap. Set on each device separately, so a phone and an iPad can differ.</td></tr>
  <tr><td><strong>Scroll start delay</strong></td><td>0–10 seconds of lead-in after you press the scroll button before auto-scroll actually begins — time to get your hands to the instrument.</td></tr>
  <tr><td><strong>Count-in</strong></td><td><strong>♪ Sound</strong> clicks out loud; <strong>⚡ Visual</strong> flashes the button instead, for a quiet stage.</td></tr>
  <tr><td><strong>Pedal paging mode</strong></td><td>See below.</td></tr>
  <tr><td><strong>Previous on Page songs</strong></td><td>Where the pedal, ◀ and the keyboard land when you go back from the first page of a song in Page mode. <strong>Top of song</strong> (default) starts the song before again. <strong>Last page</strong> lands on its last page, for reading back through a book. Scrolling songs always go to the top, and tapping the page never changes songs either way.</td></tr>
</table>
<p>These are <strong>global</strong> — they apply to every song, exactly as they did when they lived in Settings. Changing one here changes it everywhere.</p>

<h3>Pedal paging mode — global (Present settings)</h3>
<p>For songs that <em>aren't</em> in Page mode (ordinary scrolling songs, text or PDF), this one global setting decides what the pedal / ◀ ▶ / keys do:</p>
<ul>
  <li><strong>Off</strong> (default) — Next / Previous jump song-to-song; you read each song by scrolling, and auto-scroll is available.</li>
  <li><strong>On</strong> — Next moves down the current song by about one screen (keeping a line or two of overlap so you don't lose your place); Previous moves back up. At the bottom it rolls to the next song, at the top to the previous — no wrap-around. Auto-scroll is off in this mode. You can still move the song with a finger to bring a verse into view; the next press pages on from wherever you left it.</li>
</ul>
<p>A <strong>PDF</strong> stops in the white space between two lines of music here too, as it does in Page mode.</p>
<p>When it is <strong>On</strong>, two more settings appear under it: <strong>Page turn size</strong> (full / three-quarter / half screen) and <strong>Page turn glide</strong> (0–2000&nbsp;ms — 0 jumps instantly, higher glides smoothly; default 550&nbsp;ms). Crossing into a new song is always an instant cut.</p>
<div class="tip"><strong>Note:</strong> A song in <strong>Page mode</strong> always moves by the page or the screen, whether Pedal paging mode is on or off. The setting applies to the on-screen ◀ / ▶ and the keyboard too, not just a pedal. Leave it <strong>Off</strong> for the usual scroll-and-skip behavior.</div>

<h2>Editing During Performance</h2>
<p>Tap <strong>E</strong> on the panel's Tools tab to open the current song directly in the editor without leaving your performance session. Present mode closes and the editor opens with the song ready to edit.</p>
<p>While in this edit session, the <strong>Present</strong> button in the editor header changes to <strong>↩ Return to Performance</strong>. Tap it to go straight back to Present mode — the song content updates immediately to reflect any changes you made, with no save required.</p>
<p>When you edit from a set, the editor also shows <strong>← Prev / Next →</strong> buttons so you can move through the other songs in the set and edit them too, without leaving the editor. Return to Performance resumes on whichever song you are editing.</p>
<p>If you tap <strong>‹ back</strong> to the Library instead, the performance session ends. The <strong>↩ Return to Performance</strong> button reverts to the normal <strong>Present</strong> button and you would need to restart the presentation from the Sets panel.</p>
<div class="tip"><strong>Tip:</strong> Use this to fix a wrong chord or lyric mid-rehearsal without interrupting the flow. Edits are reflected immediately when you return — save the song separately when you are ready to make the change permanent.</div>

<!-- 8 -->
<h1>8. AI Assistant</h1>
<p>Cue has an optional <strong>AI</strong> assistant that helps with the fiddly parts of preparing songs and sets. It's powered by Claude and is entirely opt-in: it does nothing until you add your own Anthropic API key, and it only ever acts on <em>your</em> songs — it never fetches or reproduces copyrighted charts.</p>

<p><strong>Watch it:</strong> a 10-minute <a href="${AI_VIDEO}" target="_blank" rel="noopener noreferrer">video on using the AI tools</a> (${AI_VIDEO.replace(/^https:\/\//, '')}) shows how to get a key, how to turn the tools on, and what each one does. It is also under <strong>Settings → AI</strong>.</p>

<h2>Setting Up (Your API Key)</h2>
<p>The AI features run on your own <strong>Anthropic API key</strong>, which you provide in <strong>Settings → AI</strong>:</p>
<ol>
  <li>On a computer, go to <strong>platform.claude.com</strong> and sign in, or make an account. This is a pay-as-you-go account, separate from the Claude chat app. Under <strong>Billing</strong>, buy a small amount of credit.</li>
  <li>Open <strong>API keys</strong> and tap <strong>Create key</strong>. If it offers other ways to connect, choose <strong>Somewhere else</strong>. For <strong>Scope</strong>, choose a workspace, such as Default: a key made for the whole Organization doesn't work in Cue. For <strong>Expires</strong>, choose <strong>Never</strong>, or the AI tools stop working on that date. Copy the key right away, since it is shown only once.</li>
  <li>Paste it into <strong>Settings → AI → Anthropic API key</strong> and tap <strong>Save key</strong>.</li>
</ol>
<p>The key is stored <strong>only on this device</strong> — it is never sent to Cue's servers, never included in your exports or backups, and never shared with anyone you send a set to. Treat it like a password; if it ever leaks, delete it in the Console and make a new one. A <strong>Remove key</strong> button clears it from this device.</p>
<p>The same section has a <strong>Model</strong> setting — <strong>Balanced</strong> or <strong>Best</strong> — deciding which Claude model every AI action runs on. <strong>Balanced</strong> (the default) is fast, capable and much cheaper; <strong>Best</strong> is the most capable model, slower and several times the cost per request. Since every action bills your own account, the choice is yours. Cue names these by what you want rather than by model name on purpose, so a model being retired doesn't strand the setting.</p>
<p><strong>Try again</strong>, which appears beside an answer that looks off, re-runs that <em>one</em> answer a step above your setting. In a pop-up it reads <strong>Try again — smarter model</strong>; beside the <strong>AI</strong> button in the editor toolbar it is simply <strong>Try again?</strong>, because stepping up is the only thing a re-run could usefully do and the toolbar's spare width belongs to the buttons. Once an answer has come back from the best model there is nothing above it, so in a pop-up the link is replaced by <em>Best model — nothing smarter to try</em> rather than offering a re-run that would charge you twice for the same answer; in the toolbar it simply goes. On <strong>Best</strong> the link never appears in the first place.</p>
<p>The same section has a <strong>Playing level</strong> — <strong>Beginner / Intermediate / Advanced / Pro</strong> — which tailors how AI answers are pitched (beginners get more explanation and easier options; pros get terse expert replies).</p>
<div class="tip"><strong>Note:</strong> Until a key is saved, the <strong>AI</strong> button is greyed out. Tapping it then just points you to this setup. No AI runs, and nothing is charged, without a key.</div>
<div class="tip"><strong>AI can get things wrong.</strong> Every answer is the model's best effort, not a checked fact — a tempo can be off, a link can point at the wrong recording, a chord shape can be awkward or plain wrong. Cue says so while it's thinking and again beside any result that states something checkable. Nothing an AI action suggests is applied until you apply it, and the in-place tools (Clean up, Detect structure) can be undone with <strong>Revert</strong> before you save — so treat the answers as a well-read friend's suggestion, not gospel.</div>

<h2>In the Editor</h2>
<p>With a key saved, an <strong>AI</strong> button appears in the editor toolbar. It opens a menu of actions for the current song:</p>
<table>
  <tr><th>Action</th><th>What it does</th></tr>
  <tr><td><strong>Find music online</strong></td><td>Searches the web for chord/tab sources for the song, favouring your instrument (e.g. ukulele sites). Returns a list of real links to open — Cue never copies the charts; you decide what to use.</td></tr>
  <tr><td><strong>Clean up formatting</strong></td><td>Tidies a messy pasted chart — fixes chord alignment and strips website clutter — <em>without changing any chord, lyric, or musical mark</em> (slash chords, strum arrows, bar lines, and your Ω symbols are all preserved). Empty ChordPro lines such as <code>{c: }</code> are taken out. Where one is the only thing between two verses, it becomes a blank line, so the break between them stays. In a bracket chart, chords that were pushed off their words for easier reading are put back on them, so they sit over the right syllable when shown over the lyrics: <code>back[C] home</code> becomes <code>back [C]home</code>, and <code>Cali-[C]fornia</code> or <code>Cali-[C]-fornia</code> becomes <code>Cali[C]fornia</code>. A word that is really spelled with a hyphen keeps it, with the chord after it: <code>well-[C]known</code>, <code>twenty-[G]one</code>. A chord spaced off the strum or beat slashes after it is put back on them: <code>[A] \\\\</code> becomes <code>[A]\\\\</code>, and <code>[C] ////</code> becomes <code>[C]////</code>. Cue does what it can be sure of itself, before the AI sees the chart: a word the song spells elsewhere, a known hyphenated word, or a piece that can't be a word on its own (<code>lone-[C]ly</code>). The AI judges the rest, and if it joins a word Cue knows is hyphenated, Cue puts the hyphen back. Bracketed words that aren't chords, such as <code>[Chorus]</code>, are left alone. Cue counts the chords before and after: if the AI dropped or changed one, nothing is applied and Cue says which chord, at which words — press <strong>Try again?</strong>. Review and Save as usual.</td></tr>
  <tr><td><strong>Detect structure</strong></td><td>Labels the song's sections — <strong>Verse 1, Chorus, Bridge</strong>, … — by inserting header lines, <em>without changing any chord or lyric</em> and without altering your chord format. It keeps labels you already added and only fills in the gaps; a short or already-labelled song is left as is. Review and Save.</td></tr>
  <tr><td><strong>Condense (fit to page)</strong></td><td>Shrinks a long song toward one or two pages, instantly and reliably (no AI): converts to compact inline brackets, keeps a repeated chorus <em>once</em> and marks each later repeat with a one-line <code>(Chorus)</code> cue so you still know to sing it, and collapses back-to-back identical lines with an <code>(x2)</code> marker — <em>never changing a chord or word</em>. Only <em>exact</em> repeats are collapsed (sections separated by blank lines). <strong>Expand</strong> (which appears once a song is condensed) writes every cue back out in full.</td></tr>
  <tr><td><strong>Fill in song details</strong></td><td>Works in two steps. First Cue shows <strong>what the song has now</strong> — Title, Artist, Key, Time signature, Tempo, Duration and YouTube, with blanks marked <em>empty</em> — and each has a <strong>tick box</strong>, all ticked to begin with. Untick anything you'd rather keep as it is (a YouTube link you'll choose yourself, say) and Cue looks up <em>only</em> what's ticked. Then it shows what it found. Where a suggestion would <em>change</em> something the song already has, the row shows both — <code>G → Am</code> — so you can judge the change rather than having to remember what was there. A blank field just shows the suggestion, and a row that agrees with your song reads <strong>Matches</strong>. YouTube is the exception: two links either side of an arrow are unreadable, so a replacement says so in words instead. Apply the whole lot, or each row on its own. Nothing changes until you apply it. Key is read from the chords; Time signature, Tempo, Duration and the video are web-searched best guesses about the well-known recording, so check them. A time signature it isn't reasonably sure of is left blank rather than defaulting to 4/4.
  <br><br><strong>Look it up</strong> or <strong>Read the chart</strong>. The first step offers both. <em>Look it up</em> searches the web, and is what you want for a song whose details aren't written down anywhere in it. <em>Read the chart</em> searches for nothing at all: it takes what the text in front of it already says — the title and artist sitting above a chart you pasted from a website, a video link in among the words, the key from the chords — and leaves a field empty when the text doesn't say. Where the paste is <strong>ChordPro</strong> — <code>{t: …}</code>, <code>{artist: …}</code>, <code>{key: …}</code>, <code>{capo: …}</code>, a link on its own line — Cue reads those itself, exactly, and only asks the AI about whatever is left. A key in brackets after the title, as in <code>{t: Hey Jude [F]}</code>, is the song's key, not part of its title. A capo written in plain words is read too — <em>capo 3</em>, <em>Capo: 2nd fret</em>, <em>capo on 4</em> — wherever it appears, though the line it sits on is left alone, since it usually carries a note worth keeping. <strong>Capo is the one field that only reading can fill</strong>: it is absent when you choose <em>Look it up</em>, because what capo a recording used is not a fact about the song. A paste that is proper ChordPro therefore costs nothing at all, because no request is sent. It is the one to use straight after pasting a song in. It costs a small fraction of a look-up, because the slow and expensive part of the other mode is the web searching, and it can't be wrong about a fact that's written on the page.
  <br><br>Reading the chart also offers to <strong>take those lines out of the song</strong>. A title, an artist, a link or a line of website clutter left sitting in the chart gets sung, printed and presented as though it were a lyric. The lines it proposes are listed for you to see before anything happens, and the offer is separate from the fields — applying a suggestion never edits your chart. Cue finds each line itself and refuses any it can't match, or that has chords in it, whatever was proposed: a wrong field costs one tap to put back, a deleted lyric line doesn't. Capo notes, section labels and performance notes count as part of the song and are left alone.</td></tr>
  <tr><td><strong>Add missing chord shapes</strong></td><td>Finds chords in the song that have no diagram for your instrument, proposes a voicing for each, and shows it as a <em>rendered diagram</em> to review before it's added to your custom chord library. Accepted shapes are saved <em>immediately</em>, to the instrument's chord library rather than into the song — which is why <strong>Save</strong> stays grey afterwards; there is nothing about the song to save. They appear in the Chords panel at once, and can be edited or deleted there. When every chord in the song already has a diagram, the dialog says so rather than putting a message beside the AI button. Cue <strong>checks each proposed shape</strong> before showing it: it works out the notes the frets actually play and compares them with the chord's name, and a shape with a note that isn't in the chord, or without the note that makes it that chord, is dropped. Those chords are listed as ones it couldn't work out, with a link to try again on the better model. <strong>Other ways to play it</strong> is checked the same way; there a simpler shape may leave a note out if its label says so, but never adds a wrong one.</td></tr>
  <tr><td><strong>Transposing advice</strong></td><td>Suggests easier keys and capo positions for your instrument, with a one-tap <strong>Apply</strong> that sets Cue's Transpose. Capo tips are advice only.</td></tr>
  <tr><td><strong>Strumming pattern</strong></td><td>One tap suggests a strumming (or picking) pattern for the song, as text — <code>D</code> down, <code>U</code> up, <code>x</code> mute, <code>-</code> rest — matched to the song's time signature, tempo and your instrument and level. Opens in the Ask pop-up.</td></tr>
  <tr><td><strong>Ask about music…</strong></td><td>A pop-up where you type any music question (playing, theory, a chord shape, a strumming pattern) and the answer streams back. It's aware of the current song and your Playing level. Ask as many as you like. When an answer looks off, <strong>Try again — smarter model</strong> re-runs it on the more capable (slower, pricier) model.</td></tr>
</table>
<p><strong>Try again — smarter model:</strong> AI answers run on a fast, economical model by default. When a result looks wrong, this re-runs it on a more capable model (slower and a bit pricier) — available on <em>Ask</em>, <em>Strumming pattern</em>, <em>Transposing advice</em>, <em>Add missing chord shapes</em>, <em>Suggest songs to learn</em>, <em>Suggest songs for this set</em>, and the in-place tools <em>Clean up formatting</em> and <em>Detect structure</em> (where it reads <strong>Try again?</strong> and sits beside the <strong>AI</strong> button). <em>Fill in song details</em> does not offer it: its answers are field-by-field and you can re-run the whole look-up from the menu. <em>Condense</em> needs no model — it runs deterministically.</p>

<h2>While an AI Action is Running</h2>
<p>Every AI action shows a <strong>progress bar</strong>, and nothing on it is guesswork. Each bar advances only when something has actually arrived — a web search that came back, a song or a field that finished, or (for <strong>Clean up formatting</strong> and <strong>Detect structure</strong>, which hand your chart back) characters returned against characters sent. That is why a bar moves in jumps and sometimes pauses: the pause is the model working, and smoothing it over would be a fiction. <strong>Find duplicates</strong> is the one exception — its answer is however many duplicate groups happen to exist, so there is nothing to measure against and its bar sweeps rather than fills.</p>
<p>The actions that search the web — <strong>Fill in song details</strong>, <strong>Find music online</strong> and both suggesters — also show <strong>the search they are running</strong>, in quotes under the bar. During a wait the useful question is rarely "how much longer" but "has it found <em>my</em> song", and the query answers it.</p>
<p><strong>You can stop it.</strong> There is a <strong>Cancel</strong> under every wait, and the pop-up's close box does the same thing: it abandons the request rather than leaving it running in the background. Worth using — a web-searching action buys several searches inside its one request, and cancelling stops that spend. Nothing is applied to your song, and no error is reported; a cancel is not a failure.</p>
<p>The in-place tools (<strong>Clean up formatting</strong>, <strong>Detect structure</strong>) show their bar beside the <strong>AI</strong> button rather than in a pop-up, since they rewrite the chart in front of you. They say nothing else when they finish: the chart has visibly changed and <strong>Save</strong> has lit up, or it has not changed and <strong>Try again?</strong> is sitting there. Failures still speak.</p>

<h2>Recommend a Set</h2>
<p>The Library's <strong>AI</strong> menu also has <strong>Recommend a set</strong>, which picks a set from songs you already have: My songs, or the book you're looking at. It asks:</p>
<ul>
  <li><strong>Theme</strong> (optional): anything you'd say the set is about, in your own words. A subject (<em>love songs</em>), a style (<em>westerns</em>), an occasion, or an artist (<em>the Beatles</em>). Only songs that fit it are chosen.</li>
  <li><strong>Songs in the set</strong>: how many, with − and +.</li>
  <li><strong>Keys</strong>: the keys your songs are in, each with how many songs. Tick none for any key; <strong>Clear all</strong> unticks them. A song with no key set gets one worked out for this window only: from a key in its title, as in <em>Danny Boy [F]</em>, or else from its chords, chiefly its first and last chord. Those keys are marked <em>est.</em>, and are right about nine times in ten. Your songs aren't changed.</li>
  <li><strong>Difficulty</strong>: two sliders, <strong>Most chord shapes</strong> and <strong>Most hard chords</strong>, starting from your <strong>Playing level</strong> (Beginner 5 and 0, Intermediate 8 and 2, higher levels Any). The match count under them changes as you slide, so you can loosen them for more songs or tighten them for fewer. Cue counts the different chord shapes each chart needs on your instrument, each once however often it is played, so C and C/G, or a bass walk Am, Am/G, Am/F#, count as one; a hard chord is one that needs a barre, a stretch or the 5th fret and up, or is an unusual kind such as a dim, an aug or a 9. It goes by the chords you actually play, after the song's View Key and capo. A song with no chords to read (PDF pages, words only) can't be counted, so it is only included when both sliders are on Any.</li>
  <li><strong>Allow transposing</strong>: a song that is too hard as written may move to a key where it fits, the nearest one with the fewest hard chords, and with keys ticked only into one of those keys. A song that already fits is never moved. Your songs aren't changed: the result shows each moved song as, say, <em>Bb → C · up 2</em>, so you can set its View Key when you play it.</li>
  <li><strong>Genres</strong>: the same chips as <strong>Music taste</strong>, starting from yours. Tick none for any genre; <strong>Clear all</strong> unticks them.</li>
</ul>
<p>Keys and difficulty are checked by Cue, exactly. The AI is given only the songs that pass, and chooses from them by theme and genre and for a set that hangs together: a mix of tempos and moods, and no more than two songs by one artist (unless the theme is an artist). It sends the titles and artists of those songs to Claude; from a very big book, 1,200 of them: first any whose title or artist names a word of the theme, then others at random. When no more songs match than you asked for and there's no theme, Cue simply ticks them all and no AI is used, even if that is fewer than you asked for. With a theme the AI always chooses, and it may choose fewer than you asked for rather than add songs that don't fit.</p>
<p>The answer is ticks in your Library: the chosen songs are ticked and float to the top under the <strong>Checked</strong> sort. Untick any that don't belong (or strike them off in the window, below), tick others you'd add, then use <strong>Add to… → Set…</strong> or <strong>Book…</strong> as usual. The window offers <strong>Add to a set…</strong> and <strong>Add to a book…</strong> as a shortcut. A song marked <em>guessed</em> is one the AI didn't recognise and judged from its title and artist alone, so check it.</p>
<p>Each song in the answer has a <strong>✕</strong> to strike it off. The AI sends a few spares with every set (about half as many as you asked for), so the next spare takes the struck song's place straight away, at no extra cost, and new songs are marked <em>new</em>. When the spares run out, the set just gets shorter, and <strong>Find more</strong> asks the AI for the missing songs, keeping the ones you left and putting the whole set back in a good order. A struck song isn't offered again while the window is open, not even by a fresh Recommend; the choices page says how many are left out, with <strong>Bring them back</strong>. Close the window and they're forgotten.</p>

<h2>Write a Song</h2>
<p>The Library's <strong>AI</strong> menu has <strong>Write a song</strong>, with three ways in, chosen at the top of the window:</p>
<ul>
  <li><strong>Known tune</strong>: new words to a tune everyone already knows, for a birthday, a holiday or a club occasion. Choose the tune from the list (Clementine, Red River Valley, Daisy Bell, Bye Bye Blackbird and more), say what the song is about, and how many verses. A Cue chart has no melody in it, and a known tune is the answer to that: the room can sing it without the music in front of them. Every tune on the list is in the public domain in the US, and the words are always new.</li>
  <li><strong>New song</strong>: a song of your own from your ideas, short (two verses and a chorus) or full (three verses, a chorus and a bridge), in the style or mood you give.</li>
  <li><strong>My words</strong>: you paste or type words you have written; Cue adds chords, a key and a strum. Your words are kept exactly: Cue checks that every one came back, in order, and says so if any did not.</li>
</ul>
<p>For all three you choose the <strong>Key</strong> (or <em>Let Cue choose</em>, which picks one that is easy on your instrument), <strong>Chords</strong> (<em>Easy</em>: open shapes, no barres, at most five chords; or <em>Any</em>) and, if you like, a <strong>Title</strong>. Names, places and inside jokes in <em>What it's about</em> make the difference between a song for the day and a greeting card.</p>
<p>The song is shown in the window first, with its key, time signature, tempo, a strum to start with, and its chords. Chords that are hard on your instrument are named. If the AI wrote it in another key, Cue moves it into the one you chose. Nothing is saved until you press <strong>Save to My songs</strong>, which saves it and opens it in the editor. <strong>Change and rewrite</strong> goes back to your answers, and <strong>Try again — smarter</strong> writes it again on the more capable model.</p>

<h2>Suggest Songs to Learn</h2>
<p>In the <strong>Library</strong> header, the <strong>AI</strong> menu's <strong>Suggest songs to learn</strong> recommends real songs to learn next, matched to your instrument, your <strong>Playing level</strong>, and your <strong>Music taste</strong> — and to the songs already in your library (it won't suggest ones you already have). Each pick shows why it fits you, a difficulty note for your level, and a <strong>Find chords</strong> link to a real source. It's discovery only — Cue never copies a chart; you go get the ones you like.</p>
<p>Set your <strong>Music taste</strong> in <strong>Settings → AI</strong>: tap the genre chips you like and, optionally, list a few favourite artists. It's all optional — with nothing set, Cue simply leans on the songs already in your library. A <strong>Personalize from my library</strong> switch (on by default) controls that: when on, Suggest uses your song list to tailor picks and skip ones you already own; turn it off to get suggestions from your genres/artists alone.</p>
<p>The same <strong>AI</strong> menu also has <strong>Find duplicates</strong>, which works in two passes. First Cue finds the <em>certain</em> duplicates itself — songs that are identical, and songs sharing a title <em>and</em> artist — instantly, at no cost, and with no API key needed. Then Claude is asked about what is left, which is where the judgement calls live: alternate spellings, typos, "(Live)"/"(Acoustic)" variants. Each group says which kind it is, and every copy in it shows what deleting it would cost: which sets use it (<em>Not in any set</em> is the safe one), whether it carries ink annotations — those live only on this device and are in no backup, so they are the one thing a delete destroys for good — and when it was created and last edited. Those two dates are shown separately on purpose: an import stamps today's edit date on content that may be months old, so <em>created today</em> is what identifies the imported copy. <strong>Compare</strong> opens the two copies side by side, read-only: a plain column of text each, lined up so the same verse sits opposite itself, and a table of any details that disagree — key, tempo, length, video. The charts are not marked up; you read them and decide. Both sides are shown in the <strong>Over-lyrics</strong> layout — the one you perform from — whatever format each copy is stored in, so a pair written in different formats does not read as entirely different. The details table includes the things that change what you <em>hear</em> rather than just what you read: transpose, chord format, and whether chords show as diagrams. Where a block of lines has been rewritten, the old and new versions sit opposite each other rather than one below the other, so a four-line intro replaced by two lines sits on four rows rather than eight. A blank on one side is a line the other side does not have. Colour and bold markup is left out — it is not part of what gets played. The charts scroll on their own, so the copies you are looking at stay named above them. Where a group holds three or more copies, each pane has a selector so you can look at any pairing without closing the window. On a phone the two columns stay as they are and you scroll sideways, rather than being rearranged into something else.
Each copy can then be <strong>Renamed</strong> or <strong>Deleted</strong> in place, from the list or from the comparison. Rename is the answer when you cannot tell which copy is better: the song keeps its identity, so every set using it still works, and once the two have different titles Cue stops flagging them. It deliberately does not change the song's edit date — that is the evidence telling you which copy came from an import. Two songs with the same title by <em>different</em> artists are never grouped automatically — that genuinely may be two different songs.</p>

<h2>In the Setlist</h2>
<p>The Setlist column's status bar (beside the Gap/estimate) has its own <strong>AI</strong> button with three actions:</p>
<ul>
  <li><strong>Suggest set order</strong> — proposes a running order that flows well (opener, pacing, key transitions, closer), shown in a pop-up with a short rationale and an <strong>Apply</strong> button that reorders the set.</li>
  <li><strong>Estimate set time</strong> — reasons like a gigging musician: fills in lengths for songs without a Duration, estimates the between-song gap time as a range, suggests a break and setup/finish time, and gives a total with practical notes. <strong>Save song estimates</strong> writes the filled-in durations into the songs so the always-on estimate stays accurate.</li>
  <li><strong>Suggest songs for this set</strong> — works out what the set already <em>is</em> (its genre, era, energy, and roughly where it sits in key and tempo) and recommends songs that would sit naturally beside them, each with a chord source to follow. Your genres and favourite artists count, but only as a tiebreaker under the set's own character. It never suggests a song already in the set. Discovery only — Cue never copies a chart.</li>
</ul>

<h2>Cost &amp; Privacy</h2>
<p>Each AI action makes one request to Anthropic billed to <em>your</em> API account — typically a fraction of a cent; the web-search actions (Find, Fill, and the two suggesters) cost a little more, since each buys several searches. Cancelling a running action stops that request, and so stops what is left of its cost. You control the spend, and you can set a monthly budget cap in the Anthropic Console. AI needs an internet connection; the rest of Cue works offline as always. The content you send (your chart, song titles) goes to Anthropic to produce the answer and nowhere else.</p>

<!-- 9 -->
<h1>9. Shared Sets &amp; Cloud Sync</h1>
<p>You can share a set with anyone using a private link — they can view the songs and present them without needing a Cue account. If you sign in, you can also pull your own published sets back down onto your other devices.</p>

<h2>Publishing a Shared Set</h2>
<p>Sharing takes two steps: <strong>publish</strong> the set to the cloud, then <strong>generate a link</strong> to it. Publishing on its own does not create a link — nothing is shared until you generate one. You must be signed in (via Settings → Data &amp; Account) for both.</p>
<table>
  <tr><th>Icon</th><th>Step</th><th>What it does</th></tr>
  <tr><td><strong>☁↑ Publish</strong></td><td>1. Upload</td><td>Copies the set and its songs to the cloud. Use <strong>Republish</strong> later to send edits. When this device has edits you have not sent yet, the set's row reads <strong>· SEND CHANGES</strong> and <strong>Republish</strong> turns bold in its <strong>⋮</strong> menu. When another device has published something newer, it reads <strong>· GET NEWER</strong> in red and <strong>Get latest from cloud</strong> turns bold instead — so the menu points at the one thing worth doing.</td></tr>
  <tr><td><strong>🔗 Share</strong></td><td>2. Link</td><td>Appears once a set is published. Opens the Share dialog with the set's <strong>single link</strong> — Cue keeps one link per set (created the first time, reused after), so just copy it — or tap <strong>Share</strong> beside Copy to open the device's share menu, with AirDrop, Messages and Mail. <strong>Stop sharing</strong> in the dialog revokes the link; the set stays, and sharing again mints a fresh one.</td></tr>
  <tr><td><strong>☁✕ Stop Sharing Set</strong></td><td>Remove</td><td>Deletes the set from the cloud, kills its link, and cleans up any shared PDF files. Your local copy is not affected.</td></tr>
</table>
<p><strong>QR code.</strong> The Share dialog has a <strong>Show QR code</strong> button under the link. It draws the same link as a code anyone in the room can scan with a phone camera — handy at a jam or a workshop, where reading a link aloud is hopeless. It is generated on your device (nothing is sent anywhere to make it), and it is always drawn black-on-white even in dark mode, because that is what phone cameras can actually read. If you <strong>Stop sharing</strong>, the code disappears along with the link. Scanning it opens the same shared-set page the link does.</p>
<p><strong>Share</strong> appears beside Copy wherever the device has a share menu — iPhone, iPad, Android and Safari on a Mac — and is how to <strong>AirDrop</strong> a link: a web page cannot start AirDrop itself, but the share menu can. A link received on an iPhone or iPad opens in Safari, not the Cue app, so for a set the in-app scanner or a file (below) gets it into someone's Cue more directly. To AirDrop a set as a <em>file</em>, select it and use <strong>Export → Share… (email .json)</strong>, then choose AirDrop; the other person opens Cue, taps <strong>Import</strong> and picks the file.</p>
<p><strong>Copy image</strong> under the code puts it on the clipboard as a picture, to paste into a text or an email. Some browsers will not copy images; Cue says so, and Save as PDF or a screenshot does the same job.</p>
<p><strong>Save as PDF</strong> under the code writes a one-page A4 sheet — the set name, the code at about 11cm square, and the link spelled out underneath for anyone whose camera won't cooperate. Print it and prop it on a stand or pin it up. The code is drawn as vector art rather than a picture of one, so it stays sharp at any print size.</p>
<p><strong>A shared set now opens without a connection.</strong> Each time you open one it is saved on your device, so if you arrive somewhere with no signal the songs are still there. A banner says <em>"No connection — showing the copy you last opened today"</em> (or the date), with a <strong>Retry</strong> button for when the signal returns — the publisher may have changed the set since. PDF lead sheets come through too, as long as they finished downloading the first time you opened it. Two things deliberately do <em>not</em> work from the saved copy: a set that has been <strong>unshared</strong> shows as unavailable rather than reappearing from your device, and pulling updates needs the network by definition.</p>
<p>The link stays live until you stop sharing or unpublish the set. Recipients see the set in a read-only viewer — they cannot edit songs or see your full library. Republishing an already-shared set updates what the link shows; it does not invalidate it. <strong>PDF lead sheets in a shared set now come through to recipients</strong> — they render in the viewer and travel with a "Copy to library".</p>

<h2>Pulling a Set to Another Device</h2>
<p>Publishing sends a set <em>up</em> to the cloud. Pulling brings it back <em>down</em> onto another device you own — the same set, not a copy. Use it to carry a set from your desktop to the iPad you perform from. You must be signed in on both devices with the same account.</p>
<table>
  <tr><th>Control</th><th>Where</th><th>What it does</th></tr>
  <tr><td><strong>Get latest from cloud</strong> (cloud with a down arrow)</td><td>In a set row's ⋮ menu</td><td>Pulls that set's cloud copy onto this device, replacing the local one.</td></tr>
  <tr><td><strong>☁ Pull icon</strong></td><td>In the <strong>Sets</strong> column header</td><td>Lists all your cloud sets so you can choose one. Use this on a new device that does not have the set yet.</td></tr>
</table>
<p>A pull is scoped to the one set you choose. Precisely what changes:</p>
<ul>
  <li><strong>The set</strong> — its name and song order are replaced with the cloud copy's.</li>
  <li><strong>Songs in that set</strong> — replaced with the cloud copy. Songs the set references that are missing on this device are added.</li>
  <li><strong>Everything else</strong> — untouched. Songs outside the pulled set are never modified, even if they sit in other sets. A pull is never a whole-library replace.</li>
</ul>
<div class="tip"><strong>Note:</strong> Your annotations stay put. Ink is stored per song on this device, so a song replaced by a pull keeps the drawings you made on it.</div>

<h2>The Pull Warning</h2>
<p>If this device holds edits that are <em>newer</em> than the cloud copy, pulling would overwrite them. Cue checks before writing anything and names what is at risk:</p>
<pre>This device has newer changes to: Blue Moon, Five Foot Two.
Pulling will discard them. Continue?</pre>
<p>The check is per song, not a single date on the set — so a set that looks recent in the cloud cannot hide one song that is older there than here. It is a warning, not a block: if you know the cloud copy is the one you want, tap <strong>Pull anyway</strong>. To keep the local edits instead, cancel and <strong>Publish</strong> first, then pull.</p>
<div class="tip"><strong>Tip:</strong> <strong>· SEND CHANGES</strong> on a set's row means this device has edits you have not published yet. Send them before pulling on another device, or those are the changes at risk. The two states are worded as what to <em>do</em>, not what has happened, and they carry different colours on purpose — sending is your own work waiting; <strong>GET NEWER</strong> is somebody else's work that could overwrite yours.</div>

<h2>Pull vs. Copy to Library</h2>
<p>These look similar and are not the same. <strong>Pull</strong> is for <em>your own</em> set returning to <em>your own</em> device: it matches the set and songs by their identity and overwrites them in place, so the set stays one set across your devices. <strong>Copy to library</strong> (in the shared-set viewer) is for <em>someone else's</em> set: it always creates brand-new songs so it can never overwrite anything of yours. Copied into a book, songs keep their own titles beside yours, since the book says whose they are; copied straight into My songs, Cue asks when a title already exists and a copy you keep gets a numbered name such as “(2)”.</p>

<h2>Viewing a Shared Set</h2>
<p><strong>Watch it:</strong> a 4-minute <a href="${SHARED_SET_VIDEO}" target="_blank" rel="noopener noreferrer">video on playing from a shared set</a> (${SHARED_SET_VIDEO.replace(/^https:\/\//, '')}) shows pasting a link into Cue, copying and changing songs, choosing what Present plays, and following the band.</p>
<p>Open the shared link on any device. On a fresh open a small <strong>landing screen</strong> appears first so the recipient can choose:</p>
<ul>
  <li><strong>Continue to set</strong> — opens the set here in the browser to follow along.</li>
  <li><strong>Copy code</strong> — copies the set's code so they can save it in their own Cue: paste it into <strong>Sets → Shared with me → "Paste a share link"</strong> and tap Open (which also bookmarks it under <em>Shared with me</em> automatically). The screen also suggests the quicker route for next time: open Cue first and use its scan button on the set's QR code.</li>
  <li><strong>Don't have Cue yet?</strong> — opens the install steps for iPhone/iPad, Mac, Android and Windows, with the reason to install <em>before</em> saving anything: on an iPhone or iPad the app and the browser keep separate libraries, so a set saved in the browser does not appear in the app.</li>
</ul>
<p>The landing screen is skipped on repeat visits and for sets you've already bookmarked.</p>
<p>In the viewer you can:</p>
<ul>
  <li><strong>Follow</strong> — shown only while the set's owner is leading the band. It opens Present wherever the leader is, and your tablet follows theirs — see <em>Leading the Band</em>.</li>
  <li><strong>Present All</strong> — launches Present mode from the first song. Tap a song's title to present from that song. PDF lead sheets render just as they do in your own library.</li>
  <li><strong>Key</strong> — each song shows the key it plays in.</li>
  <li><strong>Three symbols per song</strong> — your version on the left, the shared one on the right, and a TV between them pointing at the one that plays. A line under the title says the same thing in words, and a key above the list explains the symbols that set uses.
    <br><br><strong>This device</strong> (left): <strong>+</strong> means you have nothing of this song here. Tap it to copy the shared song into My Songs or a book, your choice, or to use a song you already have with the same title. <strong>=</strong> means your copy is the same as the shared one. <strong>≠</strong> means your copy has changed, by edit or by ink. <strong>?</strong> means there is a choice to make: you have more than one version of this song and haven't said which is yours for this share, or the shared song has changed since you copied it. Tap any of them to see your versions and choose.
    <br><br><strong>The TV</strong> (middle) decides what Present plays. Its arrow points left at your version, or right at the shared one, and tapping switches. Your version can be inked, edited and switched to Page mode in Present; the shared one can't. <strong>Edit</strong> opens your version in the editor; its Present button takes you back to that song, and <strong>Back to the set</strong> returns to the list. It points right until you have a version of your own, and swings left when you copy one.
    <br><br><strong>The share</strong> (right): a cloud, the shared version the arrow points at when it points right. The version that plays is drawn dark.
    <br><br><strong>Your versions.</strong> Tapping the left box lists your copy and your other versions, My Songs first and then books, with the artist and key of each and a small picture of the song, with any ink you added. Tap the picture to read it large, and tap the row to make it yours for this share. Ink on a text song can sit a little off in these pictures, but it shows where it belongs in Present. Your other versions are the songs with the same title, and songs copied from this one, even if you have renamed them. Cue never assumes a song with the same title is the same song: it only counts once you pick it.
    <br><br><strong>When the shared song is newer.</strong> The ? is blue and the window asks first: <strong>Copy it over yours</strong> (your copy keeps its title, its book and your ink) or <strong>Keep using yours</strong>, which puts the ? away until the shared song changes again. If you changed your copy too, copying over it loses your changes, and the window says so. With several copies of the song, it offers to replace every copy you haven't changed at once; any you changed are left for you to do one at a time.
    <br><br><strong>Putting the shared version back.</strong> If you changed your copy and want the shared version again, tap the ≠: the window offers <strong>Copy the shared version over yours</strong>. Your changes go; your copy keeps its title, its book and your ink. With other changed copies of the song, each one has the same offer.
    <br><br><strong>Your own set on another device.</strong> Open your own published set on a device that holds your original songs, after changing and republishing them somewhere else, and the songs you changed show the blue ?: the shared version is newer, and <strong>Copy it over yours</strong> brings that device up to date. Cue tells which side is newer by when each was saved.</li>
  <li><strong>Copy</strong> — the one button above the songs. A shared set always shows the publisher's latest version, so nothing on it needs updating; the only question is what to copy into your library, and <strong>Copy</strong> always opens a list that asks it. (The word <em>update</em> is kept for Cue itself: <strong>Update Cue</strong>.)
  <br><br>Once you have copied a set, the button shows how many songs are new or changed since — <strong>Copy · 3</strong> — and turns blue. On a share you published yourself it is greyed: tap it and Cue says these are already your songs, and offers to <strong>put back</strong> any of them missing from this device, into the set, as published.
  <br><br><strong>Copy into</strong> comes first: <strong>My songs</strong>, one of your books, or <strong>New book…</strong> (with a shelf if you like). It starts at the book this set's earlier copies are in. Where the songs go decides everything below it, because each song is compared only with the songs already in that place. A song you have in another book is no duplicate here.
  <br><br>The list then says what is in it — <em>2 not in My songs yet · 1 newer than your copy · 2 that differ from yours · 1 same as yours</em> — plus a line if the running order moved. Each row has the same symbols as the set: <strong>+</strong> not there yet (<strong>Copy</strong> or <strong>Leave it</strong>), <strong>=</strong> the same as yours (nothing to do), and <strong>≠</strong> yours differs (<strong>Replace mine</strong> or <strong>Keep mine</strong>). A ≠ that is just an older copy you haven't changed starts on Replace mine; one you changed, or your own song with that title, starts on Keep mine. Replace mine keeps your title and ink.
  <br><br>Into a new book every song is a <strong>+</strong>, so the whole set simply copies. <strong>Copy all</strong> picks every + and every older copy you haven't changed; it never replaces a song you changed or one of your own. There is no "second song": to have their version beside yours, copy into a book. After copying, the set uses the songs just copied. Songs copied earlier stay where they are.
  <br><br>A song's cloud also turns blue when it has changed in the share — one tap on it copies the newer version. Your copies keep their place in your library and your ink is kept throughout; songs you made yourself are never touched.</li>
  <li><strong>Pull down on the song list to refresh.</strong> The share is fetched when you open it and not re-checked while you sit there, so this is how you pick up a change the publisher has just made — previously you had to leave the page and come back.</li>
  <li><strong>Keep these as a book</strong> — when you copy a set, you can put its songs in a book. They then stay out of My songs until you use them. Otherwise they go straight into My songs.</li>
  <li><strong>Bookmark</strong> — save the link to a <em>Shared with me</em> list for quick access later.</li>
  <li><strong>⚙ Settings</strong> — theme, chord color, and chord label size, applied immediately.</li>
  <li><strong>Go to my Library</strong> (a house) — top left. If you have neither bookmarked the set nor copied anything from it, Cue asks first, since you would have no way back to the link.</li>
</ul>
<div class="tip"><strong>Note:</strong> Viewing a shared set is entirely read-only. Nothing the viewer does (key changes, bookmarks, copies) is written back to the shared set or the publisher's account.</div>

<h2>Shared with Me</h2>
<p>Sets other people have shared with you are listed under <strong>Sets → Shared with me</strong>. Tap a name to open it.</p>
<ul>
  <li><strong>Pass it on</strong> — the share icon on a row opens <strong>Pass this set on</strong>: the set's link, <strong>Copy</strong> and <strong>Share</strong> buttons, and <strong>Show QR code</strong>, with <strong>Copy image</strong> and <strong>Save as PDF</strong> under the code. It is the same window as Share for your own sets, minus <strong>Stop sharing</strong> — the set is not yours to stop. Anyone you pass it to sees the same set, and if its owner stops sharing it, the link stops working for everyone.</li>
  <li><strong>Paste a share link</strong> — the box at the foot of the list opens a set someone sent you without leaving Cue, and adds it to the list. This matters most on an iPhone or iPad: a link tapped in Messages or Mail opens in Safari, not in the Cue app on your Home Screen, and the two keep separate storage. Copy the link, open Cue, paste it here.</li>
  <li><strong>Scan a QR code</strong> — the scan button beside the paste box opens the camera inside Cue. Point it at a set's code — in someone's Share or Pass this set on window, or on a printed sheet — and the set opens as soon as the code is read, and is added to the list. Use this rather than your device's own camera app: on an iPhone or iPad, the camera app opens the link in Safari, where the set lands in Safari's copy of Cue instead of yours. The first time, the device asks to allow the camera; an iPhone or iPad may ask again after Cue has been closed. A code that is not a Cue share — a menu, a website, or the <em>Get Cue</em> code itself — is named and ignored, and the camera keeps looking. Phones and tablets use the back camera; on a Mac it is the built-in camera, so hold the phone showing the code up to the screen.</li>
  <li><strong>Remove</strong> — the bin on a row takes it off your list. It does not affect the set or anyone else's copy of the link.</li>
</ul>

<!-- 10 -->
<h1>10. File Formats</h1>

<h2>ChordPro (.cho / .chopro)</h2>
<p>The standard ChordPro format. Cue reads and writes these directives at the top of the file:</p>
<pre>{title: Here Comes the Sun}
{artist: The Beatles}
{key: A}
{tempo: 129}
{duration: 3:06}
{timesig: 3/4}</pre>
<p>The <code>{timesig:}</code> directive is written whenever the song is in anything other than 4/4 — 4/4 is the default and is omitted to keep files compatible with other apps. An incoming <code>{timesig:}</code> is accepted in any form and kept.</p>
<p>Over-lyrics songs are converted to inline brackets on export (ChordPro is a bracket format). Any lyric styling you added in Cue is stripped, so the <code>.cho</code> contains clean chords and lyrics that any ChordPro reader can open — see <em>Styling Lyrics</em>. To keep styling, use a JSON or Backup export instead.</p>

<h2>JSON Bundle (.json)</h2>
<p>Cue's portable format. A <strong>song bundle</strong> contains one song with all its metadata:</p>
<pre>{ "type": "cue-song", "version": 2, "song": { ... }, "pdfs": { ... } }</pre>
<p>A file made with <strong>Include my ink</strong> ticked also has an <code>annotations</code> list, as in a backup.</p>
<p>A <strong>set bundle</strong> contains the set order plus all its songs:</p>
<pre>{ "type": "cue-set", "version": 2, "set": { ... }, "songs": [ ... ], "pdfs": { ... } }</pre>
<p>Import a set bundle to restore the entire set and all songs in one step — useful for moving to a new device or sharing a gig setlist.</p>
<p><strong>PDF lead sheets travel with the bundle.</strong> Any PDF song in the export carries its actual file inside the <code>pdfs</code> section, so importing it elsewhere brings the sheet itself, not just the song's title. This makes those files noticeably larger — a PDF adds roughly a third again its own size — which is worth knowing if you are emailing a big set. (Bundles written by Cue 1.5.16 and earlier were <code>version 1</code> and carried no PDFs; they still import fine, the PDF songs simply arrive empty.)</p>

<h2>Backup File (.json)</h2>
<p>A full library export created by the <strong>Backup</strong> button:</p>
<pre>{ "type": "cue-backup", "version": 3, "exportedAt": "...", "songs": [ ... ], "sets": [ ... ],
  "customChordsByInstrument": { "ukulele_gcea": [ ... ], "guitar": [ ... ] },
  "hiddenChordsByInstrument": { "ukulele_gcea": [ ... ] },
  "pdfs": { "songId": "base64..." },
  "annotations": [ { "songId": "...", "strokes": [ ... ], "updatedAt": "..." } ],
  "sharedWithMe": [ { "token": "...", "setName": "..." } ] }</pre>
<p>Chord shapes are tagged by instrument so a guitar shape is never read as a ukulele one. Older backups carry a single untagged <code>customChords</code> list instead; those are treated as Ukulele, exactly as they always were, and still restore correctly.</p>
<p>Import a backup file via <strong>Import</strong> to restore all songs and sets in one step.</p>

<h2>Chord Library Export (.json / .csv)</h2>
<p>The chord shapes of one instrument. <strong>Export</strong> in the Chords panel saves a CSV with one shape per row: <code>Name,Frets,Fingers</code> (Fingers optional), after a first line starting with <code>#</code> that names the instrument. Older Cues saved JSON instead:</p>
<pre>{ "type": "cue-chords", "version": 1, "chords": [ ... ] }</pre>
<p>Import either format via <strong>Import ▾</strong> in the Chords panel footer. Song and set imports (via the main header Import button) do not accept chord library files — use the Chords panel Import button instead.</p>

<!-- 11 -->
<h1>11. Keyboard Shortcuts</h1>
<table>
  <tr><th>Key</th><th>Action</th></tr>
  <tr><td><code>Cmd / Ctrl + F</code></td><td>Open Find &amp; Replace in the editor (also available via the <strong>Find</strong> toolbar button)</td></tr>
  <tr><td><code>Space</code></td><td>Start / pause auto-scroll in Present mode (inactive in Pedal paging mode)</td></tr>
  <tr><td><code>← / ↑ / Page Up</code></td><td>Present mode: previous song — or page up within the song in Pedal paging mode. Also sent by a page-turner pedal.</td></tr>
  <tr><td><code>→ / ↓ / Page Down</code></td><td>Present mode: next song — or page down within the song in Pedal paging mode. Also sent by a page-turner pedal.</td></tr>
  <tr><td><code>+ / =</code></td><td>Increase font size in Present mode</td></tr>
  <tr><td><code>−</code></td><td>Decrease font size in Present mode</td></tr>
  <tr><td><code>Escape</code></td><td>Exit Present mode / close Find bar</td></tr>
</table>

<!-- 12 -->
<h1>12. Tips</h1>
<ul>
  <li><strong>Transpose without rewriting</strong> — set the song’s written key in the metadata bar, then use <strong>View Key</strong> in the editor toolbar to display it in any other key. The chords render shifted in real time and the saved text is untouched, so you can perform in a singer-friendly key without altering the original.</li>
  <li><strong>Theme and chord color</strong> — open Settings (⚙ gear in the Library header) to switch between Light and Dark mode and to choose a chord color. These settings apply everywhere including Present mode and the shared-set viewer.</li>
  <li><strong>Chord label size</strong> — use the Chord label size control in Settings to make chord names above lyrics larger or smaller. This is useful if your display is small or if you are mirroring to a screen from a distance. With Imbed on it enlarges the chord letters above the shapes, leaving the shapes at their own size.</li>
  <li><strong>YouTube URL</strong> — paste a YouTube link into the metadata bar to keep a reference track alongside the song. Tap the YouTube button in the editor or Present mode toolbar to open it in an overlay player. Useful for learning a song or playing along during rehearsal. The button is grayed out when no URL is set.</li>
  <li><strong>Non-destructive key changes</strong> — use View Key in the editor to render a song in a different key for you or your bandmates. It changes only how the song displays in the preview, Present mode, and the exported set PDF, never the stored chords, and is saved per song so it reopens the same way.</li>
  <li><strong>Waltzes, jigs and slow 12/8 blues</strong> — pick the signature in the Tempo row (3/4, 6/8, 12/8 …) and save. The metronome and flash mode count the right pulse when you present it, with no further setup.</li>
  <li><strong>Floating controls in Present mode</strong> — text size, song navigation, count-in and auto-scroll sit on a draggable panel of large round buttons. Drag it wherever suits your stage setup; it fades when idle and wakes on any touch. Collapse it to the small blue button if you want the screen clear; auto-scroll still starts and pauses from there.</li>
  <li><strong>Starting a set at any song</strong> — tap a song row in the Setlist column to select it (highlighted in indigo), then tap <strong>Present</strong>. Presentation starts from that song and continues forward; the set does not restart from the top.</li>
  <li><strong>iPad editing space</strong> — use the <strong>Preview</strong> and <strong>Chords</strong> toggle buttons to hide panels and give the text editor more room.</li>
  <li><strong>Set PDF with chord charts</strong> — select the set in the Sets panel, then tap <strong>Export ▾ → PDF + Chord Charts</strong> in the Setlist column. Every song becomes a page, and a single chord reference page listing all unique chords across the set is added at the end — useful as a printed reference for rehearsals.</li>
  <li><strong>Exporting a full set as JSON</strong> — select the set, tap <strong>Export ▾ → JSON bundle</strong> in the Setlist column. This creates one file containing the set order plus all the songs, which you can import on another device or keep as a backup.</li>
  <li><strong>Exporting multiple sets</strong> — tick the sets you want in the <strong>Sets</strong> panel, and tap <strong>Export</strong>. All selected sets and their songs are bundled into a single JSON file.</li>
  <li><strong>Custom chord shapes</strong> — define the shape once, and it is available any time that chord name appears in any song. Custom shapes appear at the top of the voicing options. They travel in a <strong>Backup</strong>; <strong>Export</strong> and <strong>Import</strong> in the Chords panel footer move one instrument's shapes on their own.</li>
</ul>

</body>
</html>`;
}

export function openManualPDF() {
  const html = manualHTML();
  const blob = new Blob([html], { type: 'text/html' });
  const url = URL.createObjectURL(blob);
  const win = window.open(url, '_blank');
  if (win) {
    win.addEventListener('load', () => {
      URL.revokeObjectURL(url);
    });
  } else {
    URL.revokeObjectURL(url);
  }
}
