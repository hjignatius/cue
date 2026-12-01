import { createClient } from '@supabase/supabase-js';

// Trimmed: the live site's key was set with a line break after it (2026-12-01).
// A request header loses it on the way out, so sets, sign-in and publishing
// all worked, but the live channel puts the key in its web address, where it
// stays ("...%0A"), and Supabase refused every band sync connection.
const url = import.meta.env.VITE_SUPABASE_URL?.trim();
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim();

// supabase is null when env vars are not set — all auth features silently no-op.
export const supabase = url && key ? createClient(url, key) : null;
