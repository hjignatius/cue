// Band sync: the leader's tablet and every follower's, on one live channel.
//
// A browser can't talk to the other tablets in the room directly (no local
// network discovery, and Safari has no Bluetooth), so the leader's place goes
// through Supabase Realtime: a broadcast channel named for the set. Nothing is
// stored; each message is a few numbers (bandPosition.js says what they mean).
//
// Messages:
//   pos   leader -> everyone: { songId, index, key, at?, v?, page?, t }, when
//         their place strays from what followers predict, and every 2s
//   hello member -> leader: "I've just joined, where are we?"
//   here  follower -> leader: { id, following }, every 10s and on any change
//   bye   either way: { id }, on leaving
//
// Who is there is told by these messages, not by the server's list of who is
// connected. A tablet that goes to sleep drops off the network without a word,
// and the server goes on listing it until it times the connection out; if it
// wakes as a new page, it was listed twice (Howard saw "4 following" from 3
// tablets, 2026-11-30). So: the leader counts the followers heard from in the
// last 25s, and a member takes it someone is leading while their place keeps
// arriving. A sleeping tablet isn't following anyone, and drops off the count.
// Each tab keeps one id (sessionStorage), so a page that reloads on waking is
// the same follower, not a second one.
//
// PROTOTYPE: the channel is public, so anyone who has the set's id could send
// on it. Before release it wants a private channel that only the set's owner
// may send on (Realtime Authorization, an RLS policy on realtime.messages).

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';

const HERE_EVERY_MS = 10000;   // a follower says it's there
const HERE_FOR_MS = 25000;     // and counts this long after (two missed, and some)
const LEADER_FOR_MS = 6000;    // the leader sends every 2s; 6s of nothing is gone

// This tab's id on the channel: the same across a reload, new in a new tab.
function tabId() {
  try {
    let id = sessionStorage.getItem('cue:band-id');
    if (!id) { id = Math.random().toString(36).slice(2, 10); sessionStorage.setItem('cue:band-id', id); }
    return id;
  } catch {
    return Math.random().toString(36).slice(2, 10);
  }
}

/**
 * Join the band channel for `setId` as 'lead', 'follow', or 'watch' (only
 * listening for a leader: the shared set's page), or null for not joined.
 * `onMessage(event, payload)` hears the other side; `following` is what a
 * follower tells the leader. Returns { send, live, followers, leading }:
 * `live` once joined, `followers` (the leader's) the number following now,
 * `leading` (everyone else's) whether someone is leading this set now.
 */
export function useBand(setId, role, onMessage, following = true) {
  const [live, setLive] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [leading, setLeading] = useState(false);
  const chRef = useRef(null);
  const liveRef = useRef(false);
  const hear = useRef(onMessage);
  hear.current = onMessage;
  const followingRef = useRef(following);
  followingRef.current = following;
  const me = useRef(null);
  if (!me.current) me.current = tabId();

  useEffect(() => {
    if (!supabase || !setId || !role) return undefined;
    let gone = false;
    let ch = null;
    const timers = [];
    const say = (event, payload) => ch?.send({ type: 'broadcast', event, payload }).catch(() => {});

    // The leader's roll of followers: id -> { following, t }.
    const roll = new Map();
    const count = () => {
      const now = Date.now();
      let n = 0;
      for (const [id, f] of roll) {
        if (now - f.t > HERE_FOR_MS) roll.delete(id);
        else if (f.following) n++;
      }
      setFollowers(n);
    };
    // A member's sense of whether someone is leading.
    let leaderGone = null;
    const leaderHeard = () => {
      setLeading(true);
      clearTimeout(leaderGone);
      leaderGone = setTimeout(() => setLeading(false), LEADER_FOR_MS);
    };

    (async () => {
      // supabase hands back a channel already open on this topic rather than a
      // new one. One still leaving (Lead off and on again, or Present closed and
      // opened) would take this one down with it, so wait for it to go first.
      const stale = supabase.getChannels().find(c => c.topic === `realtime:band:${setId}`);
      if (stale) await supabase.removeChannel(stale).catch(() => {});
      if (gone) return;
      ch = supabase.channel(`band:${setId}`, { config: { broadcast: { self: false, ack: false } } });
      ch.on('broadcast', { event: 'pos' }, ({ payload }) => {
        if (role === 'lead') return;
        leaderHeard();
        hear.current?.('pos', payload);
      });
      ch.on('broadcast', { event: 'hello' }, ({ payload }) => hear.current?.('hello', payload));
      ch.on('broadcast', { event: 'here' }, ({ payload }) => {
        if (role !== 'lead' || !payload?.id) return;
        roll.set(payload.id, { following: payload.following !== false, t: Date.now() });
        count();
      });
      ch.on('broadcast', { event: 'bye' }, ({ payload }) => {
        if (role === 'lead') { roll.delete(payload?.id); count(); return; }
        if (payload?.role === 'lead') { clearTimeout(leaderGone); setLeading(false); }
      });
      ch.subscribe((status) => {
        const up = status === 'SUBSCRIBED';
        liveRef.current = up;
        setLive(up);
        if (!up) return;
        // Joined, or back after the tablet slept: ask where the band is.
        if (role !== 'lead') say('hello', {});
        if (role === 'follow') say('here', { id: me.current, following: followingRef.current });
        hear.current?.('joined', null);
      });
      chRef.current = ch;
      if (role === 'lead') timers.push(setInterval(count, 2000));
      if (role === 'follow') {
        timers.push(setInterval(() => {
          if (liveRef.current) say('here', { id: me.current, following: followingRef.current });
        }, HERE_EVERY_MS));
      }
    })();

    return () => {
      gone = true;
      timers.forEach(clearInterval);
      clearTimeout(leaderGone);
      if (ch && liveRef.current && role !== 'watch') say('bye', { id: me.current, role });
      chRef.current = null;
      liveRef.current = false;
      setLive(false);
      setFollowers(0);
      setLeading(false);
      if (ch) supabase.removeChannel(ch);
    };
  }, [setId, role]);

  // Following or not, told at once rather than at the next check-in.
  useEffect(() => {
    if (live && role === 'follow') {
      chRef.current?.send({ type: 'broadcast', event: 'here', payload: { id: me.current, following } }).catch(() => {});
    }
  }, [live, role, following]);

  const send = useCallback((event, payload) => {
    if (!liveRef.current) return;
    chRef.current?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }, []);

  return { send, live, followers, leading };
}
