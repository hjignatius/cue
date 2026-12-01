// Band sync: the leader's tablet and every follower's.
//
// A browser can't talk to the other tablets in the room directly (no local
// network discovery, and Safari has no Bluetooth), so everything goes through
// Supabase Realtime, in two ways:
//
// The leader's PLACE goes through the database. The leader writes it to the
// set's row in band_positions (supabase/band-positions.sql), whose rules let
// only the set's owner write; members hear each change through Realtime's
// database changes, which they may read while the set is shared. So only the
// owner, signed in, can move the band. (It first went on the open channel
// below, where anyone with the set's id, which every shared link carries,
// could have sent a place too.) The row holds { pos, is_leading }:
//   pos      { songId, index, key, at?, v?, page?, t }, written when the
//            leader's place strays from what followers predict, and every 2s
//   is_leading  false once the leader stops
// One write at a time, the latest waiting, so the band sees them in order.
//
// CHECK-INS go on an open broadcast channel named for the set. A fake one
// could only make the leader's count wrong.
//   hello  member -> leader: "I've just joined, where are we?"
//   here   follower -> leader: { id, following }, every 10s and on any change
//   bye    follower -> leader: { id }, on leaving
//
// Who is there is told by these, not by the server's list of who is
// connected. A tablet that goes to sleep drops off the network without a word,
// and the server goes on listing it until it times the connection out; if it
// wakes as a new page, it was listed twice (Howard saw "4 following" from 3
// tablets, 2026-11-30). So: the leader counts the followers heard from in the
// last 25s, and a member takes it someone is leading while their place keeps
// arriving. A sleeping tablet isn't following anyone, and drops off the count.
// Each tab keeps one id (sessionStorage), so a page that reloads on waking is
// the same follower, not a second one.

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';

const HERE_EVERY_MS = 10000;   // a follower says it's there
const HERE_FOR_MS = 25000;     // and counts this long after (two missed, and some)
const LEADER_FOR_MS = 6000;    // the leader writes every 2s; 6s of nothing is gone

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

// The leader's writes, one at a time. While one is on its way, the next waits,
// and a newer one replaces it: the band wants where the leader is now, and
// writes that overlapped could land out of order. Kept outside the hook so
// stopping and starting again (two hooks' worth) still queue in order.
const waiting = new Map();   // setId -> { row, done }
let writing = false;
async function writeRows() {
  if (writing) return;
  writing = true;
  while (waiting.size) {
    const [setId, { row, done }] = waiting.entries().next().value;
    waiting.delete(setId);
    const { error } = await supabase.from('band_positions')
      .upsert({ set_id: setId, ...row }, { onConflict: 'set_id' })
      .then(r => r, err => ({ error: err }));
    done?.(error || null);
  }
  writing = false;
}
function writeRow(setId, row, done) {
  waiting.set(setId, { row, done });
  writeRows();
}

/**
 * Why a write of the leader's place failed, in words for the leader.
 */
export function whyNotLeading(error) {
  const code = error?.code || '';
  if (code === '42501' || /row-level security|permission denied/i.test(error?.message || '')) {
    return 'Only the set’s owner, signed in, can lead it';
  }
  if (code === '42P01' || code === 'PGRST205' || /band_positions/.test(error?.message || '')) {
    return 'Band sync isn’t set up on the server yet';
  }
  return 'Can’t reach the band right now';
}

/**
 * Join the band for `setId` as 'lead', 'follow', or 'watch' (only listening
 * for a leader: the shared set's page), or null for not joined.
 * `onMessage(event, payload)` hears the other side; `following` is what a
 * follower tells the leader. Returns { send, live, followers, leading, failed }:
 * `live` once joined, `followers` (the leader's) the number following now,
 * `leading` (everyone else's) whether someone is leading this set now, and
 * `failed` (the leader's) the error when their place couldn't be written.
 */
export function useBand(setId, role, onMessage, following = true) {
  const [live, setLive] = useState(false);
  const [followers, setFollowers] = useState(0);
  const [leading, setLeading] = useState(false);
  const [failed, setFailed] = useState(null);
  const chRef = useRef(null);
  const liveRef = useRef(false);
  const hear = useRef(onMessage);
  hear.current = onMessage;
  const followingRef = useRef(following);
  followingRef.current = following;
  const me = useRef(null);
  if (!me.current) me.current = tabId();
  const roleRef = useRef(role);
  roleRef.current = role;

  useEffect(() => {
    if (!supabase || !setId || !role) return undefined;
    let gone = false;
    let ch = null;
    const timers = [];
    const say = (event, payload) => ch?.send({ type: 'broadcast', event, payload }).catch(() => {});
    setFailed(null);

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
    const leaderStopped = () => { clearTimeout(leaderGone); setLeading(false); };

    (async () => {
      // supabase hands back a channel already open on this topic rather than a
      // new one. One still leaving (Lead off and on again, or Present closed and
      // opened) would take this one down with it, so wait for it to go first.
      const stale = supabase.getChannels().find(c => c.topic === `realtime:band:${setId}`);
      if (stale) await supabase.removeChannel(stale).catch(() => {});
      if (gone) return;
      ch = supabase.channel(`band:${setId}`, { config: { broadcast: { self: false, ack: false } } });
      if (role !== 'lead') {
        ch.on('postgres_changes',
          { event: '*', schema: 'public', table: 'band_positions', filter: `set_id=eq.${setId}` },
          ({ new: row }) => {
            if (!row) return;
            if (!row.is_leading) { leaderStopped(); return; }
            if (!row.pos) return;
            leaderHeard();
            hear.current?.('pos', row.pos);
          });
      }
      ch.on('broadcast', { event: 'hello' }, ({ payload }) => hear.current?.('hello', payload));
      ch.on('broadcast', { event: 'here' }, ({ payload }) => {
        if (role !== 'lead' || !payload?.id) return;
        roll.set(payload.id, { following: payload.following !== false, t: Date.now() });
        count();
      });
      ch.on('broadcast', { event: 'bye' }, ({ payload }) => {
        if (role === 'lead') { roll.delete(payload?.id); count(); }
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
      if (ch && liveRef.current && role === 'follow') say('bye', { id: me.current });
      // The leader stops: told through the row, so only the owner can say it.
      if (role === 'lead') writeRow(setId, { is_leading: false });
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

  // The leader's place goes to the row; anything else on the channel.
  const send = useCallback((event, payload) => {
    if (!liveRef.current) return;
    if (event === 'pos') {
      if (roleRef.current !== 'lead' || !setId) return;
      writeRow(setId, { pos: payload, is_leading: true }, (error) => {
        if (error && roleRef.current === 'lead') setFailed(error);
      });
      return;
    }
    chRef.current?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }, [setId]);

  return { send, live, followers, leading, failed };
}
