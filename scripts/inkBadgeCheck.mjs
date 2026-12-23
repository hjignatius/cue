// Does the Library's ink badge tell the truth right after Present?
//
// Ink is written through a queue, so "draw a stroke, then ask which songs have
// ink" is a race: the canvas unmounts and starts its write, and the query can
// run before it lands. That is precisely the moment the badge is read — coming
// back from Present — and it is why annotating straight from the Library left no
// badge while going via the editor worked.
//
// Runs against a real IndexedDB (fake-indexeddb in memory), so this exercises the
// actual queue rather than a model of it.
//
// Run: node scripts/inkBadgeCheck.mjs
import 'fake-indexeddb/auto';

// storage.js runs a one-time localStorage migration when the database opens, and
// Node has no localStorage. A few lines of it is all that is needed — and the
// modules must be imported AFTER it exists, so these are dynamic imports.
const mem = new Map();
globalThis.localStorage = {
  getItem: (k) => (mem.has(k) ? mem.get(k) : null),
  setItem: (k, v) => mem.set(k, String(v)),
  removeItem: (k) => mem.delete(k),
  key: (i) => [...mem.keys()][i] ?? null,
  clear: () => mem.clear(),
  get length() { return mem.size; },
};

const { saveAnnotation, deleteAnnotation, loadAnnotatedSongIds, flushAllAnnotationQueues, loadAnnotation, inkFor, importInk, sameSheet } =
  await import('../src/utils/annotations.js');

let pass = 0, fail = 0;
const check = (label, ok, detail) => {
  if (ok) pass++; else { fail++; console.log(`FAIL  ${label}${detail ? `\n      ${detail}` : ''}`); }
};
const stroke = () => ([{ id: '1', color: '#f00', width: 3, tool: 'pen', captureWidth: 400, points: [{ nx: 0.1, y: 10 }] }]);
const ids = async () => [...await loadAnnotatedSongIds()].sort();

// The bug, reproduced: ask without flushing and the write may not have landed.
saveAnnotation('song-a', stroke());
const unflushed = await ids();

// The fix: wait for the queue, then ask.
await flushAllAnnotationQueues();
check('after a flush, a song that was just annotated has ink', (await ids()).includes('song-a'),
  `got ${JSON.stringify(await ids())}`);
void unflushed;

// Clearing ink — the other half of his report: the badge must go away too.
deleteAnnotation('song-a');
await flushAllAnnotationQueues();
check('after clearing, it has no ink', !(await ids()).includes('song-a'), `got ${JSON.stringify(await ids())}`);

// An empty stroke list is not ink. Present's trash writes one of these.
saveAnnotation('song-b', []);
await flushAllAnnotationQueues();
check('an empty stroke list does not count as ink', !(await ids()).includes('song-b'), `got ${JSON.stringify(await ids())}`);

// Several songs annotated in one Present run — the queue is per song.
saveAnnotation('song-c', stroke());
saveAnnotation('song-d', stroke());
saveAnnotation('song-e', stroke());
await flushAllAnnotationQueues();
{
  const got = await ids();
  check('every song annotated in one sitting is reported',
    ['song-c', 'song-d', 'song-e'].every(id => got.includes(id)), `got ${JSON.stringify(got)}`);
}

// Draw then immediately clear: the last word wins, not whichever write is quicker.
saveAnnotation('song-f', stroke());
deleteAnnotation('song-f');
await flushAllAnnotationQueues();
check('draw then clear leaves no ink', !(await ids()).includes('song-f'), `got ${JSON.stringify(await ids())}`);

// And flushing when nothing is queued must not hang or throw.
await flushAllAnnotationQueues();
check('flushing an idle queue resolves', true);

// The share panel asks the same question the Library badge does, and got the
// same answer wrong for the same reason: Present renders over the page, so a
// one-shot load on mount is the last word it ever hears. Both now flush and
// re-read when Present closes. The behaviour under test is identical, so the
// check is too — clearing ink must be visible to the very next read.
{
  saveAnnotation('shared-copy', stroke());
  await flushAllAnnotationQueues();
  check('a shared copy with ink reads as inked', (await ids()).includes('shared-copy'));
  // What Present's trash does, then what the share panel asks straight after.
  deleteAnnotation('shared-copy');
  await flushAllAnnotationQueues();
  check('and reads as clean the moment the ink is cleared', !(await ids()).includes('shared-copy'),
    `got ${JSON.stringify(await ids())}`);
}

// ---- "Include my ink": out with a song or set file, and back in --------------------
{
  const by = (who) => [{ ...stroke()[0], id: who }];
  const who = async (id) => (await loadAnnotation(id))?.strokes?.[0]?.id ?? null;
  saveAnnotation('out-1', by('me'));
  // No flush here: an export straight after a stroke must still carry it.
  const out = await inkFor([{ id: 'out-1' }, { id: 'out-2' }, { id: 'out-1' }]);
  check('an export takes the ink of its own songs, once each', JSON.stringify(out.map(r => r.songId)) === '["out-1"]', JSON.stringify(out));

  const file = ['new', 'dup', 'marked', 'other', 'gone'].map(songId => ({ songId, strokes: by('file'), updatedAt: '2030-01-01' }));
  saveAnnotation('here-marked', by('me'));
  const r = await importInk(file, {
    made: { new: 'here-new' },
    reused: { dup: { id: 'here-dup' }, marked: { id: 'here-marked' }, other: { id: 'here-other' } },
    fits: async (id) => id !== 'other',
  });
  check('a song the import made gets the file’s ink', await who('here-new') === 'file');
  check('a song already here with no ink gets it too', await who('here-dup') === 'file');
  check('a song already here with ink keeps its own, however old', await who('here-marked') === 'me');
  check('a different version of the song gets none', await who('here-other') === null);
  check('and it is all counted', r.inked === 2 && r.left === 2, JSON.stringify(r));

  await importInk([file[0]], { made: { new: 'here-marked' } });
  check('overwriting a song keeps your ink', await who('here-marked') === 'me');
  await importInk([file[0]], { made: { new: 'here-marked' }, replace: new Set(['here-marked']) });
  check('…unless you ask for the file’s', await who('here-marked') === 'file');
  check('a file with no ink is no trouble', (await importInk(undefined, { made: {} })).inked === 0);

  const song = { text: '[C]Hi', chordStyle: 'over' };
  check('the same words and layout are the same sheet', sameSheet(song, { ...song, previewMode: 'over', id: 'x' }));
  check('other words, or chords laid out another way, are not',
    !sameSheet(song, { ...song, text: '[G]Hi' }) && !sameSheet(song, { ...song, previewMode: 'brackets' }) && !sameSheet(song, { ...song, type: 'pdf' }));
}

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
