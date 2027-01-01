// Google Drive backup: what it decides (drivePlan.js), and two devices sharing
// one stand-in Drive through the real code (drive.js, driveSync.js), each in a
// process of its own with its own database.
//
// Run: node scripts/driveCheck.mjs
import { fork } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ME = fileURLToPath(import.meta.url);

if (process.argv[2] === 'device') await device(process.argv[3], process.argv[4]);
else await main();

// ---- one device ----------------------------------------------------------------
async function device(name, drive) {
  await import('fake-indexeddb/auto');
  const mem = new Map([['cue:idb_migrated', '1'], ['cue:schema_version', '3'], ['cue:books_v1', '1']]);
  globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)), removeItem: k => mem.delete(k) };
  const bus = new EventTarget();
  globalThis.window = globalThis;
  globalThis.addEventListener = bus.addEventListener.bind(bus);
  globalThis.dispatchEvent = bus.dispatchEvent.bind(bus);
  Object.defineProperty(globalThis, 'navigator', { value: { userAgent: name, maxTouchPoints: 0 }, configurable: true });
  const real = globalThis.fetch;
  globalThis.fetch = (u, o) => real(String(u).replace('https://www.googleapis.com', drive), o);

  const st = await import('../src/utils/storage.js');
  const { setDrive, driveState, listBackups, waits } = await import('../src/lib/drive.js');
  const s = await import('../src/lib/driveSync.js');
  const chords = await import('../src/utils/chordStorage.js');
  const shares = await import('../src/utils/sharedBookmarks.js');
  const ink = await import('../src/utils/annotations.js');
  console.warn = () => {};
  let may = true, loads = 0, reloads = 0;
  s.setDriveHost({ mayLoad: () => may, presenting: () => false, loaded: async () => { loads++; } });
  setDrive({ on: true, device: name, token: { value: `tok-${name}`, until: Date.now() + 3e6 } });

  const doIt = {
    sync: (o) => s.sync(o), choose: (w) => s.choose(w), combine: (picks) => s.combineBoth(picks),
    lost: async (i) => { const b = (await listBackups())[i]; return (await s.lostSince(b)).songs.map(x => x.id); },
    getBack: async ({ i, ids }) => { const b = (await listBackups())[i]; return s.getSongsBack((await s.lostSince(b)).then, ids); },
    leaveAndReturn: async () => { const out = s.sync({ look: false }), back = s.sync(); await Promise.all([out, back]); },
    clear: () => st.clearLibrary(),
    // A Replace library: `stop` closes Cue part way, `sync` is the look made meanwhile.
    replace: async ({ ids, stop }) => s.replacing(async () => {
      await st.clearLibrary();
      for (const id of ids) { await doIt.song({ id }); if (id === ids[0]) await s.sync({ look: false }); }
      if (stop) throw new Error('closed');
    }).catch(() => {}),
    // An unfinished read, as Safari can leave one, until let go.
    // `other`: in another window, out of this one's reach.
    jam: async (other) => {
      st.patience.tick = 30;
      const db = other ? await (await import('idb')).openDB('cue-db') : await st.getDB();
      const tx = db.transaction(['songs', 'pdfs']);
      let on = true;
      s.setDriveHost({ reload: () => { reloads++; return true; } });
      (async () => { while (on) await tx.objectStore('songs').count(); })().catch(() => {});
      setTimeout(() => { on = false; }, 1500);
    },
    reloads: () => reloads,
    // What is left after a reload: what is remembered, and nothing on screen.
    restart: () => { s.setDriveHost({ reload: () => false }); s.setStatus({ ask: null, askLater: false, error: null, clashes: null }); },
    freeOrRestart: () => s.freeOrRestart(),
    off: async () => (await import('../src/lib/drive.js')).disconnect(),
    retry: (ms) => { s.retrying.ms = ms; },
    screen: () => { const { ask, stuck, chosen, error } = s.driveStatus(); return { ask: !!ask, stuck, chosen, error: error?.code || null, choice: !!driveState().choice }; },
    canWrite: () => st.canWrite(),
    stuck: () => driveState(),
    quiet: (ms) => { waits.quiet = ms; },
    reopen: () => setDrive({}),
    unsaved: () => s.unsaved(),
    lookOver: () => s.lookOver(),
    deleteWhileLooking: async (id) => { const l = s.sync(); while (!driveState().base) await 0; await new Promise(d => setTimeout(d, 5)); await st.deleteSong(id); await l; },
    reconnect: async () => { const { token } = driveState(); (await import('../src/lib/drive.js')).disconnect(); await st.dropHeldPdfs(); setDrive({ on: true, token }); },
    dropBook: async ({ id, after }) => { const p = st.removeBook(id); if (after) await new Promise(d => setTimeout(d, after)); const l = s.sync({ look: false }); await p; await l; },
    comeBack: async () => { (await import('../src/lib/drive.js')).dropPaused(); return s.sync(); },
    pdfsHeld: async () => (await st.heldPdfs()).size + (await st.placedPdfs()).size,
    hold: async (texts) => { for (const t of texts) { const b = new TextEncoder().encode(t); await st.holdPdf([...new Uint8Array(await crypto.subtle.digest('SHA-256', b))].map(x => x.toString(16).padStart(2, '0')).join(''), b.buffer); } },
    dropHeld: () => st.dropHeldPdfs(),
    placeTwice: async () => { for (const p of ['bb', 'aa']) await st.placePdf(['x', 'y'].slice(0, p === 'aa' ? 1 : 2), p, new ArrayBuffer(2)); return [...await st.placedPdfs()]; },
    newer: () => s.newerInDrive(),
    first: () => driveState().firstSaved ?? null,
    back: async (i) => s.bringBack((await listBackups())[i]),
    song: (o) => st.saveSong({ metadata: { title: o.id }, text: '[G]la', type: 'text', ...o }),
    del: async (id) => { await st.deleteSong(id); await st.removeSongFromAllSets(id); },
    set: (o) => st.saveSet(o),
    book: (o) => st.saveBookRecord(o),
    move: (o) => st.putSongsInBooks([o]),
    ink: async (id) => { ink.saveAnnotation(id, [{ id: 'k', points: [{ nx: 1, y: 2 }] }]); await ink.flushAllAnnotationQueues(); },
    pdf: async ({ id, text }) => { await doIt.song({ id, type: 'pdf', text: '', pdf: { filename: `${id}.pdf` } }); await st.savePdfBlob(id, new Blob([text], { type: 'application/pdf' })); },
    chord: (c) => chords.saveCustomChords('guitar', c),
    share: (l) => shares.persistSavedShares(l),
    wipe: () => st.replaceLibrary({ songs: [], sets: [], books: [], annotations: [] }),
    may: (v) => { may = v; },
    drive: (v) => setDrive(v),
    editOnRead: (id) => {
      const was = globalThis.fetch;
      globalThis.fetch = async (u, o) => { if (String(u).includes('alt=media')) { globalThis.fetch = was; await doIt.song({ id }); } return was(u, o); };
    },
    state: async () => ({
      songs: (await st.loadSongs()).map(x => x.id).sort(), sets: (await st.loadSets()).map(x => `${x.name}:${x.songIds}`),
      books: (await st.loadBooks()).map(b => b.name), inBook: (await st.loadSongs()).filter(x => x.bookId).map(x => `${x.id}>${x.bookId}`),
      ink: [...await ink.loadAnnotatedSongIds()], chords: chords.loadCustomChords('guitar').map(c => c.name), shares: shares.loadSavedShares().map(x => x.token),
      pdfs: Object.fromEntries(await Promise.all((await st.listPdfIds()).map(async id => [id, await (await st.loadPdfBlob(id)).text()]))),
      ask: !!s.driveStatus().ask, clashes: (s.driveStatus().clashes || []).map(c => c.id), texts: Object.fromEntries((await st.loadSongs()).map(x => [x.id, x.text])), error: s.driveStatus().error?.code || null, loads, on: driveState().on, seq: driveState().base?.seq ?? null,
      reminder: !!JSON.parse(localStorage.getItem('cue:backup_reminder') || '{}').last,
    }),
    // A record the database can't take, among good ones.
    halfway: async () => {
      try { await st.replaceLibrary({ songs: [{ id: 'x' }, { nothing: 1 }], sets: [], books: [], annotations: [] }); return 'went in'; } catch { return 'refused'; }
    },
  };
  process.on('message', async ({ n, what, arg }) => {
    try { process.send({ n, out: (await doIt[what](arg)) ?? null }); } catch (e) { process.send({ n, err: e.stack }); }
  });
  process.send({ ready: true });
}

// ---- the checks ------------------------------------------------------------------
async function main() {
  // Without the songs every pair starts with.
  const own = async (x) => (await x.state()).songs.filter(id => !/^s\d$/.test(id));
  let pass = 0, fail = 0;
  const check = (label, got, want) => {
    if (JSON.stringify(got) === JSON.stringify(want)) pass++;
    else { fail++; console.log(`FAIL  ${label}\n      got  ${JSON.stringify(got)}\n      want ${JSON.stringify(want)}`); }
  };

  const { decide, toPrune, guessDevice, shortName, whenWords, notesWorthShowing } = await import('../src/utils/drivePlan.js');
  const base = { id: 'a', print: 'P', seq: 3, at: 100 };
  const theirs = { id: 'b', print: 'Q', seq: 4, at: 200 };
  const d = (o) => decide({ base, here: 'P', empty: false, newest: base, ...o });
  check('nothing new', d({}), 'same');
  check('changed here', d({ here: 'X' }), 'save');
  check('changed there', d({ newest: theirs }), 'load');
  check('changed both', d({ here: 'X', newest: theirs }), 'ask');
  check('both changed to the same', d({ here: 'Q', newest: theirs }), 'same');
  check('two saves at once', d({ newest: { ...theirs, seq: 3 } }), 'ask');
  check('emptied here is never saved over', d({ here: 'X', empty: true }), 'ask');
  check('first time, Drive empty', d({ base: null, newest: null }), 'save');
  check('first time, both empty', d({ base: null, newest: null, empty: true }), 'none');
  check('first time, new device', d({ base: null, newest: theirs, empty: true }), 'load');
  check('first time, two libraries', d({ base: null, newest: theirs }), 'ask');
  check('songs gone by themselves', d({ here: 'X', suspect: true }), 'ask');
  check('mine was deleted in Drive', d({ newest: { id: 'z', print: 'O', seq: 2, at: 50 } }), 'save');

  const at = (day, h) => new Date(2026, 11, day, h).getTime();
  const f = (id, day, h, deviceId = 'm', aside = false) => ({ id, at: at(day, h), deviceId, aside });
  check('keeps the last of each day', toPrune([f('1', 1, 9), f('2', 1, 10), f('3', 2, 9)]), ['1']);
  check('and of each device', toPrune([f('1', 1, 9), f('2', 1, 10, 'i'), f('3', 1, 11, 'm', true)]), []);
  check('five days, not in a row', toPrune([1, 3, 5, 7, 9, 11].map(x => f(`${x}`, x, 9))), ['1']);
  const on = (id, month, day, o = {}) => ({ id, at: new Date(2026, month, day, 9).getTime(), deviceId: 'm', aside: false, ...o });
  const year = [0, 1, 2, 3, 4, 5, 6, 7].flatMap(m => [on(`${m}a`, m, 5), on(`${m}b`, m, 25)]);
  const daily = [1, 2, 3, 4, 5, 6].map(x => on(`9-${x}`, 8, x));
  check('and the last of each of six months', [...year, ...daily].map(x => x.id).filter(id => !toPrune([...year, ...daily]).includes(id)), ['2b', '3b', '4b', '5b', '6b', '7b', '9-2', '9-3', '9-4', '9-5', '9-6']);
  check('one set aside is no month’s backup', toPrune([on('x', 1, 20), on('y', 1, 25, { aside: true }), ...daily]).sort(), ['9-1', 'y']);
  check('and the one before songs were deleted', toPrune([f('1', 1, 9), f('2', 1, 10), { ...f('3', 1, 11), lost: true }, f('4', 1, 12)]), ['3', '1']);
  check('iPad says it is a Mac', guessDevice('Mozilla/5.0 (Macintosh; Intel', 5), 'iPad');
  check('a Mac', guessDevice('Mozilla/5.0 (Macintosh; Intel', 0), 'Mac');
  check('a long name in emoji', new TextEncoder().encode(shortName('🎸'.repeat(40))).length <= 90, true);
  check('yesterday', whenWords(at(25, 23), at(26, 1)).startsWith('yesterday at '), true);

  // The notes on a stuck library: while it lasts, and for a day after.
  const T = Date.parse('2027-01-01T12:00:00Z'), H = 3600000;
  const notes = (d) => { const n = notesWorthShowing(d, T); return [n.stuck, n.log]; };
  const log = (open, ago) => ({ open, lines: [{ at: T - ago, what: 'x' }] });
  check('notes: never stuck', notes({ log: log(false, H) }), [false, false]);
  check('notes: stuck days ago', notes({ stuckAt: T - 96 * H, stuckFor: 39000, log: log(false, 96 * H) }), [false, false]);
  check('notes: stuck this morning', notes({ stuckAt: T - 3 * H, stuckFor: 39000, log: log(false, 3 * H) }), [true, true]);
  check('notes: stuck for days and not over', notes({ stuckAt: T - 96 * H, stuckOpen: true }), [true, false]);
  check('notes: a load going on', notes({ log: log(true, 5000) }), [false, false]);
  check('notes: a load that never finished', notes({ log: log(true, H) }), [false, true]);
  check('notes: one from last week', notes({ log: log(true, 170 * H) }), [false, false]);

  // Google's reply, and a Cue sign-in link that must be left alone.
  const mem = new Map();
  globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v), removeItem: k => mem.delete(k) };
  const dr = await import('../src/lib/drive.js');
  let cleaned = null;
  const reply = (hash) => { cleaned = null; return dr.takeReply({ hash, pathname: '/', search: '' }, { replaceState: (_a, _b, u) => { cleaned = u; } }); };
  const scope = encodeURIComponent('openid https://www.googleapis.com/auth/drive.file');
  dr.setDrive({ going: { nonce: '42', quiet: false } });
  check('a Cue sign-in link', [reply('#access_token=abc&refresh_token=d&type=magiclink'), cleaned], [false, null]);
  check('someone else’s reply', reply(`#access_token=abc&state=41&scope=${scope}`), false);
  check('a yes', [reply(`#access_token=abc&state=42&expires_in=3599&scope=${scope}`), cleaned, dr.signedIn(), dr.driveState().on], [true, '/', true, true]);
  check('used once', reply(`#access_token=abc&state=42&scope=${scope}`), false);
  dr.setDrive({ on: false, token: null, going: { nonce: '43' } });
  reply('#access_token=abc&state=43&scope=openid');
  check('box not ticked', [dr.signedIn(), dr.driveState().on, dr.driveState().needTap], [false, false, 'unticked']);
  dr.setDrive({ on: true, going: { nonce: '44', quiet: true } });
  reply('#error=interaction_required&state=44');
  check('a quiet no', [dr.driveState().on, dr.driveState().needTap], [true, 'interaction_required']);

  // ---- two devices ----
  const { standIn } = await import('./driveStandIn.mjs');
  const { ctl, server } = standIn();
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const url = `http://127.0.0.1:${server.address().port}`;
  const procs = [];
  const start = async (name, to = url) => {
    const p = fork(ME, ['device', name, to]);
    procs.push(p);
    let n = 0; const waiting = new Map();
    await new Promise((resolve) => p.on('message', m => {
      if (m.ready) return resolve();
      const w = waiting.get(m.n); waiting.delete(m.n);
      if (m.err) w.reject(new Error(m.err)); else w.resolve(m.out);
    }));
    return new Proxy({}, { get: (_t, what) => (what === 'then' ? undefined : (arg) => new Promise((resolve, reject) => { waiting.set(++n, { resolve, reject }); p.send({ n, what, arg }); })) });
  };
  const live = (kind) => [...ctl.files.values()].filter(x => !x.trashed && x.appProperties?.cue === kind);
  try {
    const mac = await start('Mac'), pad = await start('iPad');
    await mac.song({ id: 'one' }); await mac.song({ id: 'two' });
    await mac.pdf({ id: 'sheet', text: 'PDF-A' });
    await mac.book({ id: 'bk', kind: 'book', name: 'Club' });
    await mac.set({ id: 'gig', name: 'Gig', songIds: ['one', 'sheet'] });
    await mac.ink('one'); await mac.chord([{ name: 'G', frets: [3, 2, 0, 0, 0, 3] }]); await mac.share([{ token: 'tk', setName: 'S' }]);
    await mac.sync();
    let m = await mac.state();
    check('first save', [m.error, m.seq, m.reminder, live('library').length, live('pdf').length], [null, 1, true, 1, 1]);
    await pad.sync();
    let p = await pad.state();
    const same = ({ songs, sets, books, ink, chords, shares, pdfs }) => ({ songs, sets, books, ink, chords, shares, pdfs });
    check('a new device gets everything', same(p), same(m));
    check('and nothing to ask', [p.ask, p.error, p.loads], [false, null, 1]);
    await pad.sync(); await mac.sync();
    check('settled: no more saves', live('library').length, 1);
    check('an unchanged library asks Drive nothing', await (async () => { const n = ctl.calls.length; await mac.sync({ look: false }); return ctl.calls.length - n; })(), 0);

    await pad.del('two'); await pad.sync(); await mac.sync();
    check('a deleted song goes', (await mac.state()).songs, ['one', 'sheet']);
    await mac.move({ id: 'one', bookId: 'bk' }); await mac.sync(); await pad.sync();
    check('a song put in a book', (await pad.state()).inBook, ['one>bk']);
    await pad.share([]); await pad.chord([]); await pad.sync(); await mac.sync();
    m = await mac.state();
    check('a share and a chord removed', [m.shares, m.chords], [[], []]);
    await mac.pdf({ id: 'sheet', text: 'PDF-B' }); await mac.sync(); await pad.sync();
    check('a PDF replaced', [(await pad.state()).pdfs, live('pdf').length], [{ sheet: 'PDF-B' }, 2]);

    // Both change.
    await mac.song({ id: 'fromMac' }); await mac.sync();
    await pad.song({ id: 'fromPad' }); await pad.sync();
    p = await pad.state();
    check('both changed: asks, changes nothing', [p.ask, p.songs], [true, ['fromPad', 'one', 'sheet']]);
    await pad.choose('drive');
    p = await pad.state();
    check('took Drive’s', [p.ask, p.songs], [false, ['fromMac', 'one', 'sheet']]);
    check('its own was set aside', live('library').filter(x => x.appProperties.aside).length, 1);
    await mac.sync();
    check('one set aside is nobody’s newest', (await mac.state()).songs, ['fromMac', 'one', 'sheet']);
    await mac.song({ id: 'm2' }); await mac.sync(); await pad.song({ id: 'p2' }); await pad.sync(); await pad.choose('here'); await mac.sync();
    check('kept this device’s', (await mac.state()).songs, ['fromMac', 'one', 'p2', 'sheet']);

    // Not now, and interruptions.
    await pad.song({ id: 'p3' }); await pad.sync();
    await mac.may(false); await mac.sync();
    check('nothing swaps while something is open', (await mac.state()).songs.includes('p3'), false);
    await mac.may(true); await mac.editOnRead('edited'); await mac.sync();
    m = await mac.state();
    check('an edit made while it loads is kept', [m.songs.includes('edited'), m.songs.includes('p3'), m.error], [true, false, null]);
    await mac.sync();
    check('and then it asks', (await mac.state()).ask, true);
    await mac.choose('here'); await pad.sync();

    await mac.pdf({ id: 'new', text: 'PDF-C' }); await mac.sync();
    ctl.failNext = /GET \/drive\/v3\/files\/f/;
    await pad.sync();
    p = await pad.state();
    check('a failed load changes nothing', [p.error, p.songs.includes('new')], ['failed', false]);
    await pad.sync();
    check('and works the next time', (await pad.state()).pdfs.new, 'PDF-C');
    ctl.failNext = /PUT \/sent/;
    const before = live('library').length;
    await pad.song({ id: 'p4' }); await pad.sync();
    check('a failed save leaves no half backup', [(await pad.state()).error, live('library').length], ['failed', before]);
    await pad.sync(); await mac.sync();
    check('and goes the next time', (await mac.state()).songs.includes('p4'), true);

    const whole = (await mac.state()).songs;
    check('a bad record: refused', await mac.halfway(), 'refused');
    check('and the library still whole', (await mac.state()).songs, whole);

    // A browser that lost the library, and going back.
    await pad.wipe(); await pad.sync();
    check('an emptied library asks', (await pad.state()).ask, true);
    await pad.choose('drive');
    check('and comes back', (await pad.state()).songs, whole);
    ctl.advance(86400000);
    await mac.del('one'); await mac.sync();
    await mac.back(1);
    check('an earlier backup', (await mac.state()).songs.includes('one'), true);
    await pad.sync();
    check('reaches the other device', (await pad.state()).songs.includes('one'), true);

    // Both change, and both are wanted.
    await mac.song({ id: 'cm', text: 'mac' }); await mac.song({ id: 'fromMac', text: 'mac' }); await mac.pdf({ id: 'macPdf', text: 'PDF-M' }); await mac.del('p4'); await mac.sync();
    await pad.song({ id: 'cp', text: 'pad' }); await pad.ink('one'); await pad.pdf({ id: 'padPdf', text: 'PDF-P' }); await pad.del('p2'); await pad.sync();
    check('combine: asks first', (await pad.state()).ask, true);
    await pad.combine();
    p = await pad.state();
    check('combined, nothing to choose', [p.ask, p.error, p.clashes], [false, null, []]);
    check('what each added is in, what each deleted is out', ['cm', 'cp', 'macPdf', 'padPdf', 'p4', 'p2'].map(x => p.songs.includes(x)), [true, true, true, true, false, false]);
    check('with both PDFs', [p.pdfs.macPdf, p.pdfs.padPdf], ['PDF-M', 'PDF-P']);
    await mac.sync();
    m = await mac.state();
    check('and the other device follows', [same(m), m.ask], [same(p), false]);
    await mac.song({ id: 'cm', text: 'mac 2' }); await mac.sync();
    await pad.song({ id: 'cm', text: 'pad 2' }); await pad.song({ id: 'extra' }); await pad.sync(); await pad.combine();
    p = await pad.state();
    check('the same song on both: asked, nothing done yet', [p.clashes, p.texts.cm, p.ask], [['cm'], 'pad 2', true]);
    ctl.failNext = /POST \/upload/;
    await pad.combine({ cm: 'theirs' });
    check('a combine that fails changes nothing', [(await pad.state()).texts.cm, (await pad.state()).error], ['pad 2', 'failed']);
    await pad.combine({ cm: 'theirs' });
    p = await pad.state();
    check('and settled', [p.texts.cm, p.songs.includes('extra'), p.clashes, p.ask], ['mac 2', true, [], false]);
    await mac.sync();
    check('on both', same(await mac.state()), same(p));

    // The folder thrown away, a signed-out answer, another account.
    for (const x of live('folder-main')) ctl.files.delete(x.id);
    await mac.song({ id: 'again' }); await mac.sync();
    check('a deleted folder is made again', [(await mac.state()).error, live('folder-main').length], [null, 1]);
    await pad.drive({ token: { value: 'bad', until: Date.now() + 1e6 } }); await pad.sync();
    check('a refused permission', (await pad.state()).error, 'signed-out');
    ctl.sub = 'someone else';
    await pad.drive({ token: { value: 'tok', until: Date.now() + 1e6 }, checkWho: true }); await pad.sync();
    p = await pad.state();
    check('another account asks first', p.ask || p.error, true);

    // ---- the folders: one Cue, one PDFs in it ----
    {
      const { ctl, server } = standIn();
      await new Promise(done => server.listen(0, '127.0.0.1', done));
      const url = `http://127.0.0.1:${server.address().port}`;
      const live = (kind) => [...ctl.files.values()].filter(x => !x.trashed && x.appProperties?.cue === kind);
      try {
        const [one, two] = await Promise.all([start('Mac', url), start('iPad', url)]);
        for (let i = 0; i < 6; i++) await one.pdf({ id: `p${i}`, text: `pdf ${i}` });
        await one.sync();
        check('a first save says so, with how many', await one.first(), 6);
        check('a first save with PDFs makes one of each folder', [live('folder-main').length, live('folder-pdfs').length, live('pdf').length, live('library').length], [1, 1, 6, 1]);
        // One song deleted, and got back from the backup before.
        await one.set({ id: 'gig', name: 'Gig', songIds: ['p0', 'p1', 'p2'] }); await one.ink('p1'); await one.sync();
        await two.sync();
        check('a second device isn’t told it was the first', [(await two.state()).songs.length, await two.first()], [6, null]);
        await one.del('p1'); await one.song({ id: 'later' }); await one.sync();
        const all = await one.lost(1);
        const was = await one.getBack({ i: 1, ids: ['p1'] });
        await one.sync({ asked: true });
        const o = await one.state();
        check('one song back, with its set, PDF and ink, and the rest as it was', [all, was, o.songs, o.sets, o.pdfs.p1, o.ink, o.error], [['p1'], true, ['later', 'p0', 'p1', 'p2', 'p3', 'p4', 'p5'], ['Gig:p0,p1,p2'], 'pdf 1', ['p1'], null]);
        await two.sync();
        const t = await two.state();
        check('and on the other device', [t.songs, t.sets, t.pdfs.p1, t.ink], [o.songs, o.sets, 'pdf 1', ['p1']]);
        // Left and come back to while the check made on leaving is still going.
        await one.song({ id: 'while-away' }); await one.sync();
        await two.leaveAndReturn();
        check('coming back looks, even while leaving is being dealt with', (await two.state()).songs.includes('while-away'), true);
        check('nothing newer once it has it', await two.newer(), false);
        await one.song({ id: 'and-again' }); await one.sync();
        check('told of a newer one', [await two.newer(), await one.newer()], [true, false]);
        // Put in the trash by hand: a new save must not follow it in there.
        const old = live('folder-main')[0].id;
        live('folder-main')[0].trashed = true;
        await one.song({ id: 'after' }); await one.sync();
        const main = live('folder-main');
        const kept = live('library').filter(x => main.some(m => x.parents[0] === m.id));
        check('a folder in the trash is made again', [main.length, main[0]?.id !== old, kept.length, live('pdf').filter(x => live('folder-pdfs').some(m => x.parents[0] === m.id && m.parents[0] === main[0]?.id)).length], [1, true, 1, 6]);
        // Two devices connected at the same moment.
        ctl.files.clear();
        await Promise.all([one.drive({ folders: null, base: null }), two.drive({ folders: null, base: null })]);
        for (let i = 0; i < 3; i++) await two.pdf({ id: `q${i}`, text: `q ${i}` });
        await Promise.all([one.sync(), two.sync()]);
        check('two devices at once share one Cue folder', live('folder-main').length, 1);
      } finally { server.close(); }
    }

    // ---- what an independent review found (2026-12-27) ----
    const pair = async (job, songs = ['s1', 's2', 's3']) => {
      const { ctl, server } = standIn();
      await new Promise(done => server.listen(0, '127.0.0.1', done));
      const to = `http://127.0.0.1:${server.address().port}`;
      try {
        const [a, b] = await Promise.all([start('Mac', to), start('iPad', to)]);
        for (const id of songs) await a.song({ id });
        await a.sync(); await b.sync();
        await job({ a, b, ctl });
      } finally { server.close(); }
    };
    // Two devices save beside each other, neither having seen the other's.
    const beside = async ({ a, b, ctl }) => {
      await a.song({ id: 's1', text: 'A words' }); await a.song({ id: 'a1' }); await b.song({ id: 'b1' });
      let go; ctl.held = new Promise(done => { go = done; });
      let there; const arrived = new Promise(done => { there = done; });
      ctl.hold = (meta) => { if (meta.appProperties.device !== 'iPad') return false; there(); return true; };
      const slow = b.sync();
      await arrived; await a.sync(); go(); await slow; ctl.hold = null;
    };
    await Promise.all([
      pair(async (o) => {
        await beside(o);
        await o.a.sync();
        check('saved beside each other: asked', (await o.a.state()).ask, true);
        await o.a.combine();
        const x = await o.a.state();
        check('combined: nothing of either is lost', [x.songs, x.texts.s1, x.clashes], [['a1', 'b1', 's1', 's2', 's3'], 'A words', []]);
        await o.b.sync();
        check('and the other has it all', same(await o.b.state()), same(x));
      }),
      pair(async (o) => {
        await beside(o);
        await o.b.song({ id: 'b2' }); await o.b.sync();
        await o.a.sync();
        const x = await o.a.state();
        check('a later save made beside mine is not loaded unasked', [x.ask, x.songs.includes('a1'), x.texts.s1], [true, true, 'A words']);
        await o.a.combine();
        check('and combines', (await o.a.state()).songs, ['a1', 'b1', 'b2', 's1', 's2', 's3']);
      }),
      pair(async ({ a, b }) => {
        await a.wipe(); await a.sync();
        check('emptied by the browser: asked', (await a.state()).ask, true);
        await a.combine();
        check('combining an emptied library brings it all back', (await a.state()).songs, ['s1', 's2', 's3']);
        await a.wipe(); await a.sync(); await a.song({ id: 'n1' }); await a.sync();
        await b.sync();
        check('decided later, a song added: still asked, the other untouched', [(await a.state()).ask, (await b.state()).songs], [true, ['s1', 's2', 's3']]);
        await a.choose('drive');
        await a.del('s1'); await a.sync(); await b.sync();
        check('songs deleted in Cue go without a question', [(await a.state()).ask, (await b.state()).songs], [false, ['s2', 's3']]);
      }),
      pair(async ({ a, b }) => {
        await a.replace({ ids: ['r1', 'r2'], stop: true }); await a.reopen(); await a.sync(); await b.sync();
        check('a restore cut short is asked about, not sent out', [(await a.state()).ask, (await b.state()).songs], [true, ['s1', 's2', 's3']]);
        await a.replace({ ids: ['r1', 'r2'] }); await a.sync({ asked: true }); await b.sync();
        check('one that finishes goes as it is', [(await a.state()).ask, (await b.state()).songs], [false, ['r1', 'r2']]);
      }),
      pair(async ({ a, b }) => {
        await a.wipe(); await a.sync(); await a.song({ id: 'n1' }); await a.song({ id: 'n2' }); await a.del('n2'); await a.sync(); await b.sync();
        check('emptied, then one deleted: still asked', [(await a.state()).ask, (await b.state()).songs], [true, ['s1', 's2', 's3']]);
        for (const id of ['n3', 'n4', 'n5']) await a.song({ id });
        await a.sync(); await b.sync();
        check('emptied, then as many added: still asked', [(await a.state()).ask, (await b.state()).songs], [true, ['s1', 's2', 's3']]);
        await a.combine(); await b.sync();
        check('and combining has everything', (await b.state()).songs, ['n1', 'n3', 'n4', 'n5', 's1', 's2', 's3']);
      }),
      pair(async ({ a, b }) => {
        await a.wipe(); await a.lookOver();
        for (const id of ['n1', 'n2', 'n3', 'n4']) await a.song({ id });
        await a.sync(); await b.sync();
        check('emptied while signed out, noticed as Cue opens', [(await a.state()).ask, (await b.state()).songs], [true, ['s1', 's2', 's3']]);
      }),
      pair(async ({ a, b }) => {
        await a.deleteWhileLooking('s2'); await a.sync(); await b.sync();
        check('deleted while Cue was looking: no question', [(await a.state()).ask, (await b.state()).songs], [false, ['s1', 's3']]);
        // Away while the other saves many times.
        for (let i = 0; i < 30; i++) { await a.song({ id: 'x', text: `v${i}` }); await a.sync(); }
        await a.del('s1'); await a.sync(); await a.reconnect(); await a.sync(); await a.song({ id: 'y' }); await a.sync();
        await b.sync();
        check('long away, and the other reconnected: loads without asking', [(await b.state()).ask, (await b.state()).songs], [false, ['s3', 'x', 'y']]);
      }),
      pair(async ({ a, b, ctl }) => {
        // Back to a library with fewer songs (s1, s2) than now (s2, x, y, z).
        await a.del('s3'); await a.sync(); await a.del('s1'); await a.sync();
        for (const id of ['x', 'y', 'z']) await a.song({ id });
        await a.sync();
        let n = 0; ctl.hold = (meta) => { if (meta.appProperties.cue === 'library' && !meta.appProperties.aside && !n++) ctl.failNext = /PUT/; return false; };
        await a.back(1); ctl.hold = null;
        check('brought back fewer songs, and the save did fail', [(await a.state()).songs, await a.unsaved(), n > 0], [['s1', 's2'], true, true]);
        await a.sync();
        const x = await a.state(); await b.sync();
        check('brought back, the save failed: saved next time, no question', [x.ask, x.songs, (await b.state()).songs], [false, ['s1', 's2'], ['s1', 's2']]);
      }),
      ...[0, 2, 5, 9, 14].map(after => pair(async ({ a, b }) => {
        await a.book({ id: 'big', kind: 'book', name: 'Big' });
        await Promise.all(Array.from({ length: 400 }, (_, i) => a.song({ id: `k${i}`, bookId: 'big' })));
        await a.sync(); await a.song({ id: 'e' });
        await a.dropBook({ id: 'big', after }); await a.sync(); await b.sync();
        check(`a book removed as Cue looks (${after} ms): no question`, [(await a.state()).ask, (await b.state()).songs], [false, ['e', 's1', 's2', 's3']]);
      })),
      pair(async (o) => {
        const { a, b, ctl } = o;
        for (let i = 0; i < 6; i++) { await a.song({ id: 'x', text: `v${i}` }); await a.sync(); }
        await b.sync();
        // Both sign in to another Google account, with nothing in it yet.
        ctl.files.clear(); ctl.sub = 'other';
        await a.drive({ checkWho: true }); await b.drive({ checkWho: true });
        await a.sync(); await b.sync();
        await beside(o); await b.song({ id: 'b2' }); await b.sync(); await a.sync();
        const x = await a.state();
        check('another account, then saved beside each other: asked', [x.ask, x.songs.includes('a1')], [true, true]);
      }),
      pair(async ({ a, ctl }) => {
        for (let i = 0; i < 5; i++) await a.pdf({ id: `p${i}`, text: `pdf ${i}` });
        let go; ctl.held = new Promise(done => { go = done; });
        let there; const arrived = new Promise(done => { there = done; });
        ctl.hold = () => { there(); return true; };
        const slow = a.sync();
        await arrived; await a.song({ id: 'during' }); const missed = a.sync({ look: false });
        ctl.hold = null; go(); await slow; await missed;
        await new Promise(done => setTimeout(done, 1500));
        check('changed during a long save: saved after it', await a.unsaved(), false);
      }),
      ...[false, true].map(cut => pair(async ({ a, b, ctl }) => {
        for (let i = 0; i < 6; i++) await a.pdf({ id: `p${i}`, text: `pdf ${i}` });
        await a.sync();
        ctl.cut = cut; ctl.half = (f) => f.body.toString() === 'pdf 4';
        const load = b.sync();
        while (!ctl.halves) await new Promise(done => setTimeout(done, 10));
        await new Promise(done => setTimeout(done, 150));
        ctl.half = null;
        if (cut) { await load; check('cut off part way through a PDF: said as offline', (await b.state()).error, 'offline'); }
        // Coming back to Cue, with nothing pressed.
        const t = Date.now(); await b.comeBack(); await load;
        while (Object.keys((await b.state()).pdfs).length < 6 && Date.now() - t < 4000) await new Promise(done => setTimeout(done, 50));
        const x = await b.state();
        check(`${cut ? 'cut off' : 'paused'} part way through a PDF: carries on by itself`, [Object.keys(x.pdfs).length, x.pdfs.p4, x.error], [6, 'pdf 4', null]);
      })),
      pair(async ({ a, b, ctl }) => {
        for (let i = 0; i < 6; i++) await a.pdf({ id: `p${i}`, text: `pdf ${i}` });
        await a.sync();
        const pdfs = [...ctl.files.values()].filter(x => x.appProperties?.cue === 'pdf');
        const last = pdfs.at(-1), whole = last.body;
        last.body = Buffer.from('cut'); await b.sync();
        const some = await b.pdfsHeld();
        check('a load cut short keeps the PDFs that came, and the old library', [some > 0, (await b.state()).songs.length], [true, 3]);
        last.body = whole;
        const before = ctl.calls.length; await b.sync();
        const x = await b.state();
        check('and carries on from there', [ctl.calls.slice(before).filter(c => c.startsWith('GET /drive/v3/files/f')).length < 7 + 1, x.pdfs.p5, Object.keys(x.pdfs).length, await b.pdfsHeld()], [true, 'pdf 5', 6, 0]);
      }),
      // Two songs with one PDF, one PDF replaced, and one left held by 2.2.0.
      pair(async ({ a, b, ctl }) => {
        await a.pdf({ id: 'old', text: 'first' }); await a.sync(); await b.sync();
        await a.pdf({ id: 'old', text: 'second' });
        for (const id of ['t1', 't2']) await a.pdf({ id, text: 'twin' });
        await a.pdf({ id: 'h', text: 'was held' }); await a.sync();
        await b.hold(['was held']);
        const before = ctl.calls.length; await b.sync();
        const media = ctl.calls.slice(before).filter(c => /^GET \/drive\/v3\/files\/f/.test(c)).length;
        const x = await b.state();
        check('new, twin, replaced and held PDFs all arrive, each fetched once', [x.pdfs, media, await b.pdfsHeld(), await b.unsaved()],
          [{ h: 'was held', old: 'second', t1: 'twin', t2: 'twin' }, 3, 0, false]);
      }),
      // A download that goes quiet part way, without being cut: the library file,
      // then a PDF, once each; then one that never comes.
      ...['library', 'pdf'].map(kind => pair(async ({ a, b, ctl }) => {
        await a.pdf({ id: 'p', text: 'pdf p' }); await a.sync(); await b.quiet(200);
        let times = 0; ctl.half = (f) => f.appProperties?.cue === kind && !times++;
        const t = Date.now(); await b.sync(); const x = await b.state();
        check(`a ${kind} download gone quiet is asked for again`, [x.pdfs, x.error, times > 1, Date.now() - t < 3000], [{ p: 'pdf p' }, null, true, true]);
      })),
      pair(async ({ a, b, ctl }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.quiet(100);
        ctl.half = (f) => f.appProperties?.cue === 'library';
        await b.sync(); const x = await b.state();
        check('one that never comes: three tries, then offline, nothing changed', [x.error, ctl.halves, x.songs.includes('one')], ['offline', 3, false]);
        ctl.half = null; await b.sync();
        check('and the next look has it', [(await b.state()).songs.includes('one'), (await b.state()).error], [true, null]);
      }),
      // Held by a read of this window's own: let go, and the change arrives.
      pair(async ({ a, b }) => {
        await a.song({ id: 'one' }); await a.sync();
        await b.jam(); await b.sync();
        const x = await b.state(), s = await b.stuck();
        check('a stuck read of ours is let go, with no reload', [x.songs.includes('one'), x.error, await b.reloads(), s.stuckFreed, /still reading .*songs/.test(s.stuckWhy)], [true, null, 0, true, true]);
      }),
      // The library held from another window: nothing changed, Cue
      // starts again, and further looks only ask for that.
      pair(async ({ a, b }) => {
        await a.song({ id: 'one' }); await a.sync();
        check('a library that can be written to', await b.canWrite(), true);
        await b.jam(true); await b.sync();
        const n = await b.reloads(); await b.sync();
        check('one that can’t: Cue starts again', [n, await b.reloads()], [1, 2]);
        await new Promise(done => setTimeout(done, 1700));
        check('and nothing here had changed', [(await b.state()).songs.includes('one'), await b.canWrite()], [false, true]);
      }),
      // A choice the library got in the way of is finished after the restart.
      ...['drive', 'both'].map(which => pair(async ({ a, b, ctl }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.song({ id: 'two' }); await b.sync();
        await b.jam(true); await (which === 'both' ? b.combine() : b.choose('drive'));
        check(`${which}: stuck, so nothing changed, and what you chose is kept`, [(await own(b)), await b.reloads(), await b.screen()], [['two'], 1, { ask: true, stuck: true, chosen: true, error: null, choice: true }]);
        await new Promise(done => setTimeout(done, 1700));
        await b.restart(); await b.sync();
        const aside = [...ctl.files.values()].filter(x => x.appProperties?.aside).length;
        check(`${which}: carried on with, not asked again`, [(await own(b)), await b.screen(), aside], [which === 'both' ? ['one', 'two'] : ['one'], { ask: false, stuck: false, chosen: true, error: null, choice: false }, 1]);
      })),
      // Not if either side has changed since you chose.
      ...['here', 'there'].map(side => pair(async ({ a, b }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.song({ id: 'two' }); await b.sync();
        await b.jam(true); await b.choose('drive');
        await new Promise(done => setTimeout(done, 1700));
        if (side === 'here') await b.song({ id: 'three' }); else { await a.song({ id: 'four' }); await a.sync(); }
        await b.restart(); await b.sync();
        const x = await b.state();
        check(`changed ${side} since: asks again, and nothing is replaced`, [x.ask, await own(b)], [true, side === 'here' ? ['three', 'two'] : ['two']]);
      })),
      pair(async ({ a, b, ctl }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.song({ id: 'two' }); await b.sync();
        ctl.failNext = /PUT \/sent/; await b.choose('drive');
        check('a choice that failed says why', await b.screen(), { ask: true, stuck: false, chosen: true, error: 'failed', choice: false });
        await b.sync();
        check('and isn’t made again by itself', (await own(b)), ['two']);
      }),
      // It comes free by itself: Cue finds out, and carries on.
      ...['load', 'choice'].map(kind => pair(async ({ a, b }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.retry(150);
        if (kind === 'choice') { await b.song({ id: 'two' }); await b.sync(); }
        await b.jam(true); await b.restart();
        await (kind === 'choice' ? b.choose('drive') : b.sync());
        const during = [(await b.screen()).stuck, (await b.stuck()).stuckOpen];
        await new Promise(done => setTimeout(done, 3000));
        const x = await b.stuck();
        check(`${kind}: free later, and carried on with, unasked`, [during, await own(b), (await b.screen()).stuck, x.stuckOpen, x.stuckFor > 200 && x.stuckFor < 3000, x.stuckEnd], [[true, true], ['one'], false, false, true, 'waited']);
        const steps = x.log.lines.map(l => l.what.split(/[:.]/)[0]);
        check(`${kind}: the record says so, and is closed`, [steps.filter(w => /^(Stuck|Free again|Finished)$/.test(w)), steps.at(-1), x.log.open], [['Stuck', 'Free again', 'Finished'], 'Finished', false]);
      })),
      // Emptied, then connected again: the other device loses nothing.
      pair(async ({ a, b }) => {
        await a.song({ id: 'one' }); await a.sync(); await b.sync();
        const before = (await b.stuck()).syncedAt > 0;
        await b.off(); const after = (await b.stuck()).syncedAt;
        await b.clear(); await b.sync(); await b.drive({ on: true, token: { value: 'tok-b', until: Date.now() + 3e6 } }); await b.sync(); await a.sync();
        check('disconnected, emptied, connected: it all comes back, and nothing went from the other', [before, after, await own(b), await own(a)], [true, null, ['one'], ['one']]);
      }),
      // Back from a pause to a library that can’t be written to.
      pair(async ({ b }) => {
        await b.jam(true);
        check('back to a stuck library: starts again', [await b.freeOrRestart(), await b.reloads(), (await b.screen()).stuck], [false, 1, true]);
        await b.restart();
        check('or, if it isn’t the moment, says so', [await b.freeOrRestart(), (await b.screen()).stuck], [true, true]);
        await new Promise(done => setTimeout(done, 1700));
        check('until it is free', [await b.freeOrRestart(), (await b.screen()).stuck], [true, false]);
      }),
      pair(async ({ b }) => { check('placed twice: which one is there can’t be told', await b.placeTwice(), [['x', null], ['y', 'bb']]); }),
      // Disconnected part way: nothing left behind, and nothing of yours taken.
      pair(async ({ a, b, ctl }) => {
        for (let i = 0; i < 6; i++) await a.pdf({ id: `p${i}`, text: `pdf ${i}` });
        await a.sync();
        const last = [...ctl.files.values()].filter(x => x.appProperties?.cue === 'pdf').at(-1);
        last.body = Buffer.from('cut'); await b.sync();
        const some = await b.pdfsHeld();
        await b.pdf({ id: 'mine', text: 'mine' }); await b.dropHeld();
        check('a load given up leaves only your own PDFs', [some > 0, (await b.state()).pdfs, await b.pdfsHeld()], [true, { mine: 'mine' }, 0]);
      }),
    ]);

  } finally { procs.forEach(x => x.kill()); server.close(); }

  console.log(`${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}
