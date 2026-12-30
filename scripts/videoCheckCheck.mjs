// What Cue makes of YouTube's two answers about a video (src/utils/videoCheck.js).
//
// Run: node scripts/videoCheckCheck.mjs

import { youtubeSearch, canSearch, videoPage, isPlaylist, stateOfStatus, reasonFor, lookUpVideo, VIDEO_WORDS } from '../src/utils/videoCheck.js';

let pass = 0, fail = 0;
function check(label, got, want) {
  if (JSON.stringify(got) === JSON.stringify(want)) { pass++; return; }
  fail++;
  console.log(`FAIL  ${label}\n      got:  ${JSON.stringify(got)}\n      want: ${JSON.stringify(want)}`);
}

const W = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ';
check('short link',        videoPage('https://youtu.be/dQw4w9WgXcQ?si=abc'), W);
check('long link',         videoPage('https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=30'), W);
check('phone link',        videoPage('https://m.youtube.com/watch?v=dQw4w9WgXcQ'), W);
check('spaces round it',   videoPage(`  ${W} `), W);
check('playlist only',     videoPage('https://www.youtube.com/playlist?list=PL1'), 'https://www.youtube.com/playlist?list=PL1');
check('another site',      videoPage('https://vimeo.com/1'), null);
check('half typed',        videoPage('https://youtu'), null);
check('nothing',           videoPage(''), null);
check('in a playlist',     isPlaylist(`${W}&list=PL1`), true);
check('not in one',        isPlaylist(W), false);

check('search by song',    youtubeSearch({ artist: 'Eagles ', title: 'Desperado' }), 'https://www.youtube.com/results?search_query=Eagles%20Desperado');
check('title alone',       youtubeSearch({ title: 'Me & You' }), 'https://www.youtube.com/results?search_query=Me%20%26%20You');
check('no name yet',       youtubeSearch({}), 'https://www.youtube.com/');

check('title and artist',  canSearch({ artist: 'Eagles', title: 'Desperado' }), true);
check('no artist',         canSearch({ artist: '  ', title: 'Desperado' }), false);
check('no title',          canSearch({ artist: 'Eagles' }), false);

check('200',               stateOfStatus(200), 'ok');
check('404',               stateOfStatus(404), 'gone');
check('400',               stateOfStatus(400), 'gone');
check('403',               stateOfStatus(403), 'private');
check('401',               stateOfStatus(401), 'blocked');
check('YouTube is busy',   stateOfStatus(429), 'unknown');
check('YouTube is down',   stateOfStatus(503), 'unknown');

check('150 on a real one',    reasonFor(150, 'ok'), 'blocked');
check('150 on a missing one', reasonFor(150, 'gone'), 'gone');
check('150, lookup failed',   reasonFor(150, 'unknown'), 'failed');
check('101 on a real one',    reasonFor(101, 'ok'), 'blocked');
check('100',                  reasonFor(100, 'unknown'), 'gone');
check('153',                  reasonFor(153, 'ok'), 'failed');

const answer = (status, body) => { globalThis.fetch = async () => ({ status, json: async () => body }); };
answer(200, { title: 'A Song' });
check('finds the title',   await lookUpVideo(W), { state: 'ok', title: 'A Song' });
answer(404);
check('finds it gone',     await lookUpVideo(W), { state: 'gone', title: '' });
globalThis.fetch = async () => { throw new TypeError('offline'); };
check('offline is no verdict', await lookUpVideo(W), { state: 'unknown', title: '' });
check('not a link it plays',   await lookUpVideo('https://vimeo.com/1'), { state: 'link', title: '' });

for (const s of ['gone', 'private', 'blocked', 'failed', 'link']) check(`words for ${s}`, !!(VIDEO_WORDS[s]?.short && VIDEO_WORDS[s]?.long), true);

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
