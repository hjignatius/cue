// Import's file picker (pickFiles.js): Android goes to the files, never the
// camera, and every other device is asked exactly as before.
//
// Run: node scripts/pickFilesCheck.mjs

import { pickFiles } from '../src/utils/pickFiles.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);
}

const ANDROID = 'Mozilla/5.0 (Linux; Android 14; SM-X710) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';
const TABLET = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/143.0.0.0 Safari/537.36';   // Android, asking for desktop sites
const IPAD = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/27.0 Safari/605.1.15';
const MAC_CHROME = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/143.0.0.0 Safari/537.36';

// A stand-in browser. `picker` is what showOpenFilePicker does, if it has one.
function browser(userAgent, picker, maxTouchPoints = 0) {
  const seen = { inputs: [], asked: [] };
  const body = [];
  const win = {
    navigator: { userAgent, maxTouchPoints },
    document: {
      createElement() {
        const el = { style: {}, remove() { const i = body.indexOf(el); if (i >= 0) body.splice(i, 1); }, click() { seen.attached = body.includes(el); } };
        seen.inputs.push(el);
        return el;
      },
      body: { appendChild: (el) => body.push(el) },
    },
  };
  if (picker) win.showOpenFilePicker = (o) => { seen.asked.push(o); return picker(); };
  return { win, seen, body };
}
const handle = (name) => ({ getFile: async () => ({ name }) });
const refuse = (name) => () => Promise.reject(Object.assign(new Error(name), { name }));
const names = (files) => files.map(f => f.name);

{ // Android, Chrome: the file list, and no input at all
  const { win, seen } = browser(ANDROID, async () => [handle('a.cho'), handle('b.msf')]);
  let got = null;
  await pickFiles(f => { got = names(f); }, win);
  check('android: files arrive', got, ['a.cho', 'b.msf']);
  check('android: several at once, any kind', seen.asked, [{ multiple: true }]);
  check('android: no file input', seen.inputs.length, 0);
}
{ // closed without choosing
  const { win, seen } = browser(ANDROID, refuse('AbortError'));
  let called = false;
  await pickFiles(() => { called = true; }, win);
  check('android closed: nothing imported', called, false);
  check('android closed: not asked again', seen.inputs.length, 0);
}
{ // the picker refused for another reason
  const { win, seen } = browser(ANDROID, refuse('SecurityError'));
  await pickFiles(() => {}, win);
  check('android refused: falls back to the input', seen.inputs.length, 1);
  check('android refused: still no camera', seen.inputs[0].accept, 'application/*,text/*');
}
{ // an import that fails must not open a second picker
  const { win, seen } = browser(ANDROID, async () => [handle('a.cho')]);
  let threw = false;
  try { await pickFiles(async () => { throw new Error('bad file'); }, win); } catch { threw = true; }
  check('android: import error is not swallowed', threw, true);
  check('android: import error opens nothing', seen.inputs.length, 0);
}
{ // an Android browser without the newer picker
  const { win, seen } = browser(ANDROID);
  pickFiles(() => {}, win);
  check('older android: no pictures, video or sound', seen.inputs[0].accept, 'application/*,text/*');
}
{ // a tablet that says it is a Linux computer
  const { win, seen } = browser(TABLET, async () => [handle('a.pdf')], 10);
  let got = null;
  await pickFiles(f => { got = names(f); }, win);
  check('tablet as desktop: the file list, no input', [got, seen.inputs.length], [['a.pdf'], 0]);
  const older = browser(TABLET, null, 10);
  pickFiles(() => {}, older.win);
  check('tablet as desktop, no picker: no camera', older.seen.inputs[0].accept, 'application/*,text/*');
}
for (const [label, ua, picker, touch] of [['linux, no touch', TABLET, async () => [handle('x')]], ['ipad', IPAD, null, 5], ['mac chrome', MAC_CHROME, async () => [handle('x')]]]) {
  const { win, seen, body } = browser(ua, picker, touch);
  let got = null;
  pickFiles(f => { got = names(f); }, win);
  const [input] = seen.inputs;
  check(`${label}: the file input`, [input.type, input.multiple, seen.asked.length], ['file', true, 0]);
  check(`${label}: no filter`, input.accept, undefined);
  check(`${label}: in the page when opened`, seen.attached, true);
  input.files = [{ name: 'a.cho' }];
  input.onchange();
  check(`${label}: files arrive`, got, ['a.cho']);
  check(`${label}: input tidied away`, body.length, 0);
}

console.log(`${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
