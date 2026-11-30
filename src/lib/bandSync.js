// Band sync: the leader's tablet and every follower's, on one live channel.
//
// A browser can't talk to the other tablets in the room directly (no local
// network discovery, and Safari has no Bluetooth), so the leader's place goes
// through Supabase Realtime: a broadcast channel named for the set. Nothing is
// stored; each message is a few numbers (bandPosition.js says what they mean).
//
// Messages:
//   pos   leader -> followers: { songId, index, key, at?, page?, t }
//   hello follower -> leader: "I've just joined, where are we?"
// Presence says who is there: the leader's "3 following" (a member with the
// set open in Present but not following isn't counted), and, for everyone
// else, whether anyone is leading right now. A member's Follow buttons show
// only while someone is (Howard, 2026-11-30).
//
// PROTOTYPE: the channel is public, so anyone who has the set's id could send
// on it. Before release it wants a private channel that only the set's owner
// may send on (Realtime Authorization, an RLS policy on realtime.messages).

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';

/**
 * Join the band channel for `setId` as 'lead', 'follow', or 'watch' (only
 * listening for a leader: the shared set's page), or null for not joined.
 * `onMessage(event, payload)` hears the other side; `following` is what this
 * tablet tells the others about itself. Returns { send, live, followers,
 * leading }: `live` once joined, `followers` the number following now,
 * `leading` whether someone else is leading this set now.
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

  useEffect(() => {
    if (!supabase || !setId || !role) return undefined;
    let gone = false;
    let ch = null;
    const me = `${role}-${Math.random().toString(36).slice(2, 10)}`;
    (async () => {
      // supabase hands back a channel already open on this topic rather than a
      // new one. One still leaving (Lead off and on again, or Present closed and
      // opened) would take this one down with it, so wait for it to go first.
      const stale = supabase.getChannels().find(c => c.topic === `realtime:band:${setId}`);
      if (stale) await supabase.removeChannel(stale).catch(() => {});
      if (gone) return;
      ch = supabase.channel(`band:${setId}`, {
        config: { broadcast: { self: false, ack: false }, presence: { key: me } },
      });
      ch.on('broadcast', { event: 'pos' }, ({ payload }) => hear.current?.('pos', payload));
      ch.on('broadcast', { event: 'hello' }, ({ payload }) => hear.current?.('hello', payload));
      ch.on('presence', { event: 'sync' }, () => {
        // One entry per tablet, but a tablet that tracks again (following
        // turned off or on) can briefly show both its old and new state: the
        // newest one, by `at`, is the one that counts.
        const now = Object.values(ch.presenceState())
          .map(metas => metas.reduce((a, b) => ((b.at ?? 0) >= (a.at ?? 0) ? b : a)));
        setFollowers(now.filter(p => p.role === 'follow' && p.following !== false).length);
        setLeading(now.some(p => p.role === 'lead'));
      });
      ch.subscribe((status) => {
        const up = status === 'SUBSCRIBED';
        liveRef.current = up;
        setLive(up);
        if (up) {
          // A watcher is only listening, so it isn't one of the band.
          if (role !== 'watch') ch.track({ role, following: followingRef.current, at: Date.now() }).catch(() => {});
          // Joined, or back after the tablet slept: ask where the band is.
          if (role === 'follow') ch.send({ type: 'broadcast', event: 'hello', payload: {} }).catch(() => {});
          hear.current?.('joined', null);
        }
      });
      chRef.current = ch;
    })();
    return () => {
      gone = true;
      chRef.current = null;
      liveRef.current = false;
      setLive(false);
      setFollowers(0);
      setLeading(false);
      if (ch) supabase.removeChannel(ch);
    };
  }, [setId, role]);

  // Following or not, as the leader's count should see it.
  useEffect(() => {
    if (live && role === 'follow') chRef.current?.track({ role, following, at: Date.now() }).catch(() => {});
  }, [live, role, following]);

  const send = useCallback((event, payload) => {
    if (!liveRef.current) return;
    chRef.current?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }, []);

  return { send, live, followers, leading };
}
