/* Cue's startup check: what shows instead of a white screen.
 *
 * Loaded by index.html as a PLAIN script before the app, and written in old
 * JavaScript on purpose (var, no arrows, no template strings), so it runs on
 * browsers far too old for Cue itself. When Cue can't start, Safari and Chrome
 * just show nothing; this shows why, and what to do.
 *
 *  - Too old: the browser lacks what Cue is built for (Safari/iOS 16.4, Chrome
 *    and Edge 111, Firefox 114: Vite's build target and Tailwind 4's). Said at
 *    once, with advice for this kind of device. John Muir's iPad (2026-11-25)
 *    was the case that started this.
 *  - Didn't start: an error stopped Cue, or a file it needs didn't arrive.
 *  - Slow: nothing yet after 15s and no error, so it may still be downloading;
 *    this one goes away by itself when Cue appears.
 *  - Stopped: Cue started, then an error left the page empty.
 *
 * Cue says it has started by calling window.__cueStarted() (main.jsx).
 */
(function () {
  var started = false;
  var problem = null;        // the first error, as text
  var shown = null;          // which message is up: 'old' | 'failed' | 'slow' | 'stopped'
  var version = document.documentElement.getAttribute('data-cue-version') || '';
  var ua = navigator.userAgent || '';

  // ── What this device is ────────────────────────────────────────────────
  // iPads ask for the desktop site by default, so they say "Macintosh"; a Mac
  // has no touch screen, which tells them apart. Safari's own version follows
  // iOS's (Safari 16.4 is iOS 16.4); Chrome on an iPhone carries the iOS
  // version in "OS 16_4". A Home Screen app may carry neither.
  function num(re) { var m = ua.match(re); return m ? m[1] : null; }
  var iPad = /iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  var iPhone = /iPhone|iPod/.test(ua);
  var ios = iPad || iPhone;
  var osWord = iPad ? 'iPadOS' : 'iOS';
  var iosVersion = ios ? (num(/Version\/(\d+(?:\.\d+)?)/) || (num(/OS (\d+_\d+)/) || '').replace('_', '.') || null) : null;
  var android = num(/Android (\d+(?:\.\d+)?)/);
  var oldWindows = /Windows NT (5\.|6\.[0-3])/.test(ua);   // XP, Vista, 7, 8, 8.1
  var edge = num(/Edg\/(\d+)/);
  var chrome = !edge && num(/(?:Chrome|CriOS)\/(\d+)/);
  var firefox = num(/(?:Firefox|FxiOS)\/(\d+)/);
  var macSafari = !ios && !chrome && !edge && !firefox && /Macintosh/.test(ua) && num(/Version\/(\d+(?:\.\d+)?)/);

  function deviceLine() {
    var parts = [];
    if (version) parts.push('Cue ' + version);
    if (ios) parts.push(osWord + (iosVersion ? ' ' + iosVersion : ''));
    else if (android) parts.push('Android ' + android);
    else if (oldWindows) parts.push('Windows 7 or 8');
    if (edge) parts.push('Edge ' + edge);
    else if (chrome) parts.push((ios ? 'Chrome (iOS)' : 'Chrome') + ' ' + chrome);
    else if (firefox) parts.push('Firefox ' + firefox);
    else if (macSafari) parts.push('Safari ' + macSafari);
    return parts.join(' · ');
  }

  // ── Can this browser run Cue? ──────────────────────────────────────────
  // Tested, not guessed from version numbers: a look-behind pattern arrived in
  // Safari 16.4 (Cue's code has two), and color-mix() in Chrome/Edge 111,
  // Firefox 113 and Safari 16.2 (Cue's styles are built on it).
  function canRun() {
    try { new RegExp('(?<=a)b'); } catch (e) { return false; }
    try {
      if (!(window.CSS && CSS.supports && CSS.supports('color', 'color-mix(in srgb, red, blue)'))) return false;
    } catch (e) { return false; }
    return true;
  }

  function tooOldAdvice() {
    if (ios) {
      var thing = iPad ? 'iPad' : 'iPhone';
      return [
        'Cue needs ' + osWord + ' 16.4 or newer' + (iosVersion ? ', and this ' + thing + ' has ' + iosVersion + '.' : '.'),
        'Update it in Settings → General → Software Update, then open Cue again.',
        'If no update to 16.4 or later is offered, this ' + thing + ' is too old to run Cue. Cue will run on a newer phone, tablet or computer.'
      ];
    }
    if (oldWindows) return [
      'Chrome and Edge stopped updating on Windows 7 and 8, and Cue needs a newer version of them.',
      'Use Cue on a newer computer, a phone or a tablet.'
    ];
    if (android) return [
      'Cue needs a newer version of this browser.',
      'Update Chrome from the Play Store, then open Cue again. If no update is offered, this phone is too old to run Cue.'
    ];
    if (macSafari) return [
      'Cue needs Safari 16.4 or newer, and this Mac has Safari ' + macSafari + '.',
      'Update macOS in System Settings → General → Software Update, or open Cue in Chrome or Firefox.'
    ];
    return [
      'Cue needs Chrome or Edge 111, Firefox 114 or Safari 16.4, or newer.',
      'Update this browser, then open Cue again.'
    ];
  }

  // ── Showing a message ──────────────────────────────────────────────────
  // Its own styles, inline: when Cue can't start, its stylesheet may not have
  // arrived either. No dimmed backdrop; a card where the app would be.
  var css =
    '#cue-boot{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;padding:16px;' +
      'background:#fff;color:#111827;font:15px/1.45 -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;z-index:2147483647}' +
    '#cue-boot .card{max-width:380px;width:100%;border:1px solid #e5e7eb;border-radius:16px;padding:20px;box-shadow:0 10px 30px rgba(0,0,0,.12)}' +
    '#cue-boot h1{font-size:17px;margin:0 0 8px;font-weight:600}' +
    '#cue-boot p{margin:0 0 8px;color:#4b5563}' +
    '#cue-boot .small{font-size:12px;color:#6b7280;word-break:break-word;margin-top:12px}' +
    '#cue-boot button{display:block;width:100%;min-height:44px;margin-top:12px;border:0;border-radius:9999px;' +
      'background:#4f46e5;color:#fff;font:600 15px -apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;cursor:pointer}' +
    '@media (prefers-color-scheme: dark){#cue-boot{background:#0a0a0a;color:#f9fafb}' +
      '#cue-boot .card{border-color:#374151;background:#111827}#cue-boot p{color:#d1d5db}#cue-boot .small{color:#9ca3af}}';

  function show(kind, title, lines, withReload) {
    if (shown === kind) return;
    hide();
    shown = kind;
    var put = function () {
      if (shown !== kind || document.getElementById('cue-boot')) return;
      var style = document.createElement('style');
      style.id = 'cue-boot-style';
      style.appendChild(document.createTextNode(css));
      document.head.appendChild(style);
      var box = document.createElement('div');
      box.id = 'cue-boot';
      box.setAttribute('role', 'alert');
      var card = document.createElement('div');
      card.className = 'card';
      var h = document.createElement('h1');
      h.appendChild(document.createTextNode(title));
      card.appendChild(h);
      for (var i = 0; i < lines.length; i++) {
        var p = document.createElement('p');
        p.appendChild(document.createTextNode(lines[i]));
        card.appendChild(p);
      }
      var small = document.createElement('p');
      small.className = 'small';
      small.appendChild(document.createTextNode(deviceLine() + (problem ? ' · ' + problem : '')));
      card.appendChild(small);
      if (withReload) {
        var b = document.createElement('button');
        b.type = 'button';
        b.appendChild(document.createTextNode('Reload'));
        b.onclick = function () { location.reload(); };
        card.appendChild(b);
      }
      box.appendChild(card);
      document.body.appendChild(box);
    };
    if (document.body) put(); else document.addEventListener('DOMContentLoaded', put);
  }

  function hide() {
    shown = null;
    var box = document.getElementById('cue-boot');
    if (box) box.parentNode.removeChild(box);
    var style = document.getElementById('cue-boot-style');
    if (style) style.parentNode.removeChild(style);
  }

  function failed() {
    show('failed', 'Cue didn’t start', [
      'Check the internet connection, then tap Reload.',
      'If this keeps happening, send a screenshot of this message to Cue support.'
    ], true);
  }

  // Is the page empty: no Cue on it at all?
  function empty() {
    var root = document.getElementById('root');
    return !root || root.childElementCount === 0;
  }

  // ── Watching ───────────────────────────────────────────────────────────
  // Seeing a message on a device that doesn't need it: add ?cue-try=old
  // (too old), failed, slow or stopped to Cue's address. Harmless to leave in:
  // nobody lands on it by accident, and a reload without it is plain Cue.
  var tryIt = (location.search.match(/[?&]cue-try=(\w+)/) || [])[1] || null;
  if (tryIt && !problem) problem = 'test: cue-try=' + tryIt;

  var old = !canRun() || tryIt === 'old';
  var thisOne = iPad ? 'iPad' : iPhone ? 'iPhone' : android ? 'phone' : oldWindows ? 'computer' : 'browser';
  if (old) show('old', 'This ' + thisOne + ' can’t run Cue' + (thisOne === 'browser' ? '' : ' yet'), tooOldAdvice(), false);

  // Errors: a script that throws, and (capture) a file that didn't load.
  window.addEventListener('error', function (e) {
    var t = e && e.target;
    // A picture that didn't load is Cue's business, not a failed start.
    if (t && t !== window && t.tagName !== 'SCRIPT' && t.tagName !== 'LINK') return;
    var text = t && t !== window && (t.src || t.href)
      ? 'Couldn’t load ' + String(t.src || t.href).replace(location.origin, '')
      : (e && e.message) || 'Error';
    if (!problem) problem = text;
    if (old) return;
    if (!started) failed();
    else setTimeout(function () {
      if (empty()) show('stopped', 'Cue stopped', [
        'Something went wrong and Cue closed. Your songs and sets are safe on this device.',
        'Tap Reload to open Cue again. If it keeps happening, send a screenshot of this message to Cue support.'
      ], true);
    }, 500);
  }, true);
  window.addEventListener('unhandledrejection', function (e) {
    if (started || old) return;
    var r = e && e.reason;
    if (!problem) problem = (r && (r.message || String(r))) || 'Error';
  });

  setTimeout(function () {
    if (started || old || shown) return;
    if (problem) { failed(); return; }
    show('slow', 'Cue is taking a long time to start', [
      'It may still be downloading. If nothing happens, check the internet connection and tap Reload.'
    ], true);
  }, 15000);

  window.__cueStarted = function () {
    started = true;
    if (shown === 'failed' || shown === 'slow') hide();
    // The test switch shows its message once Cue is up, as it would really
    // look (stopped empties the page first, as a real crash would).
    if (tryIt === 'failed') failed();
    if (tryIt === 'slow') show('slow', 'Cue is taking a long time to start', [
      'It may still be downloading. If nothing happens, check the internet connection and tap Reload.'
    ], true);
    if (tryIt === 'stopped') {
      var root = document.getElementById('root');
      if (root) root.style.display = 'none';
      show('stopped', 'Cue stopped', [
        'Something went wrong and Cue closed. Your songs and sets are safe on this device.',
        'Tap Reload to open Cue again. If it keeps happening, send a screenshot of this message to Cue support.'
      ], true);
    }
  };
})();
