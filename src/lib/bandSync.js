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
// Presence counts who is following, for the leader's "3 following".
//
// PROTOTYPE: the channel is public, so anyone who has the set's id could send
// on it. Before release it wants a private channel that only the set's owner
// may send on (Realtime Authorization, an RLS policy on realtime.messages).

import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from './supabase.js';

/**
 * Join the band channel for `setId` as 'lead' or 'follow' (null: not joined).
 * `onMessage(event, payload)` hears the other side. Returns { send, live,
 * followers }: `live` once joined, `followers` the number following now.
 */
export function useBand(setId, role, onMessage) {
  const [live, setLive] = useState(false);
  const [followers, setFollowers] = useState(0);
  const chRef = useRef(null);
  const liveRef = useRef(false);
  const hear = useRef(onMessage);
  hear.current = onMessage;

  useEffect(() => {
    if (!supabase || !setId || !role) return undefined;
    const me = `${role}-${Math.random().toString(36).slice(2, 10)}`;
    const ch = supabase.channel(`band:${setId}`, {
      config: { broadcast: { self: false, ack: false }, presence: { key: me } },
    });
    ch.on('broadcast', { event: 'pos' }, ({ payload }) => hear.current?.('pos', payload));
    ch.on('broadcast', { event: 'hello' }, ({ payload }) => hear.current?.('hello', payload));
    ch.on('presence', { event: 'sync' }, () => {
      const all = Object.values(ch.presenceState()).flat();
      setFollowers(all.filter(p => p.role === 'follow').length);
    });
    ch.subscribe((status) => {
      const up = status === 'SUBSCRIBED';
      liveRef.current = up;
      setLive(up);
      if (up) {
        ch.track({ role }).catch(() => {});
        // Joined, or back after the tablet slept: ask where the band is.
        if (role === 'follow') ch.send({ type: 'broadcast', event: 'hello', payload: {} }).catch(() => {});
        hear.current?.('joined', null);
      }
    });
    chRef.current = ch;
    return () => {
      chRef.current = null;
      liveRef.current = false;
      setLive(false);
      setFollowers(0);
      supabase.removeChannel(ch);
    };
  }, [setId, role]);

  const send = useCallback((event, payload) => {
    if (!liveRef.current) return;
    chRef.current?.send({ type: 'broadcast', event, payload }).catch(() => {});
  }, []);

  return { send, live, followers };
}
