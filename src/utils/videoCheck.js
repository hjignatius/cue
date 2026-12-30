// Can Cue play this video, and if not, why not?
//
// TWO QUESTIONS, because neither of YouTube's answers is enough alone
// (tried against the real thing 2026-12-29):
//
//   oEmbed  — "is there such a video?" Gives its title, or 404/400 when there is
//             none. But it says 200 for a video whose owner blocks other apps.
//   player  — "will it play here?" But it reports the SAME error, 150, for a
//             blocked video and for one that doesn't exist.
//
// Together: no video -> gone; a video the player refuses -> only on YouTube.
// Anything unclear (offline, YouTube busy) is 'unknown', and Cue says nothing
// rather than call a good link bad.

import { youtubeEmbedUrl } from './youtubeEmbed.js';

const YT = 'https://www.youtube.com';

// The plain address of what a link points at, or null when Cue can't read one.
// A playlist-only link gives the playlist's address.
export function videoPage(rawUrl) {
  const embed = youtubeEmbedUrl(rawUrl);
  if (!embed) return null;
  const u = new URL(embed);
  const id = u.pathname.split('/')[2];
  if (id) return `${YT}/watch?v=${encodeURIComponent(id)}`;
  return `${YT}/playlist?list=${encodeURIComponent(u.searchParams.get('list'))}`;
}

// A link that belongs to a list: one bad video there is skipped, not the end.
export function isPlaylist(rawUrl) {
  const embed = youtubeEmbedUrl(rawUrl);
  return !!embed && new URL(embed).searchParams.has('list');
}

// YouTube's own search, already filled in with the song; its front page when the
// song has no name yet.
export function youtubeSearch(metadata) {
  const words = [metadata?.artist, metadata?.title].map(v => (v || '').trim()).filter(Boolean).join(' ');
  return words ? `${YT}/results?search_query=${encodeURIComponent(words)}` : `${YT}/`;
}

// Enough to look a song up by: a title alone finds too many others.
export function canSearch(metadata) {
  return !!((metadata?.title || '').trim() && (metadata?.artist || '').trim());
}

export function stateOfStatus(status) {
  if (status === 200) return 'ok';
  if (status === 400 || status === 404) return 'gone';
  if (status === 403) return 'private';
  if (status === 401) return 'blocked';
  return 'unknown';
}

// What the player's error means, given what oEmbed said about the video.
export function reasonFor(code, listed) {
  if (listed === 'gone' || listed === 'private' || listed === 'blocked') return listed;
  if (code === 101 || code === 150) return listed === 'ok' ? 'blocked' : 'failed';
  if (code === 100) return 'gone';
  return 'failed';
}

export const VIDEO_WORDS = {
  gone:    { short: 'No such video',         long: 'This video is gone, or its link is wrong.' },
  private: { short: 'Private video',         long: 'This video is private.' },
  blocked: { short: 'Only on YouTube', long: 'The owner of this video lets it play only on YouTube.' },
  failed:  { short: 'Won’t play here',       long: 'YouTube can’t play this video here.' },
  link:    { short: 'Cue can’t play this link', long: 'Cue can’t play this link.' },
};

// { state, title } from YouTube's list of videos.
export async function lookUpVideo(rawUrl) {
  const page = videoPage(rawUrl);
  if (!page) return { state: 'link', title: '' };
  try {
    const res = await fetch(`${YT}/oembed?format=json&url=${encodeURIComponent(page)}`, { signal: AbortSignal.timeout(6000) });
    const state = stateOfStatus(res.status);
    const title = state === 'ok' ? (await res.json()).title || '' : '';
    return { state, title };
  } catch { return { state: 'unknown', title: '' }; }
}

// Ask a hidden player, which is never told to play, so there is no sound.
// Resolves to an error code, 0 when it is happy, or null when it didn't say.
function askPlayer(rawUrl, signal) {
  return new Promise(resolve => {
    const u = new URL(youtubeEmbedUrl(rawUrl));
    u.searchParams.delete('autoplay');
    const frame = document.createElement('iframe');
    let timer = null;
    const done = (answer) => {
      clearTimeout(timer);
      window.removeEventListener('message', onMessage);
      signal?.removeEventListener('abort', stop);
      frame.remove();
      resolve(answer);
    };
    const stop = () => done(null);
    function onMessage(e) {
      if (e.origin !== YT || e.source !== frame.contentWindow) return;
      let d;
      try { d = typeof e.data === 'string' ? JSON.parse(e.data) : e.data; } catch { return; }
      if (d?.event === 'onError') done(d.info);
      else if (d?.info?.videoData?.isPlayable === true) done(0);
    }
    if (signal?.aborted) return resolve(null);
    window.addEventListener('message', onMessage);
    signal?.addEventListener('abort', stop);
    timer = setTimeout(stop, 8000);
    frame.title = 'Video check';
    frame.setAttribute('aria-hidden', 'true');
    frame.tabIndex = -1;
    frame.width = 200;
    frame.height = 200;
    frame.style.cssText = 'position:fixed;left:-9999px;top:0;visibility:hidden;pointer-events:none';
    frame.onload = () => frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YT);
    frame.src = u.href;
    document.body.append(frame);
  });
}

// Answers kept while Cue is open, so going in and out of a song asks once.
const known = new Map();

// { state: 'ok' | 'gone' | 'private' | 'blocked' | 'failed' | 'link' | 'unknown', title }
export async function checkVideo(rawUrl, signal) {
  const page = videoPage(rawUrl);
  if (!page) return { state: 'link', title: '' };
  if (known.has(page)) return known.get(page);
  let answer = await lookUpVideo(rawUrl);
  if (answer.state === 'ok' && !isPlaylist(rawUrl)) {
    const code = await askPlayer(rawUrl, signal);
    // No word from the player: the video is there, so its title still stands,
    // but it isn't kept as settled.
    if (code === null) return answer;
    if (code !== 0) answer = { ...answer, state: reasonFor(code, 'ok') };
  }
  if (answer.state !== 'unknown' && answer.state !== 'failed') known.set(page, answer);
  return answer;
}
