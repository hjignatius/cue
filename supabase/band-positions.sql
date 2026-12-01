-- Band sync: the leader's place, which only the set's owner can write.
--
-- Run this ONCE in the Supabase dashboard (SQL editor). It adds one small
-- table and changes nothing that exists.
--
-- WHY a table: band sync first sent the leader's place on an open Realtime
-- channel named for the set. Anyone with the shared link has the set's id, and
-- anyone with the id could send on that channel, so a band member (or anyone
-- the link was forwarded to) could move every screen. Here the leader writes
-- the place to a row, the row's rules let only the set's owner write it, and
-- members hear each change through Realtime's database changes. Members need
-- no account: they read it the way they read the shared set.
--
-- One row per set, overwritten as the leader moves: nothing piles up.
-- `set_id` is text, compared as text, so it works whatever type sets.id is.
-- There's no foreign key for the same reason; a row left by a deleted set is a
-- few bytes and nobody can read it once its share link is gone.

create table if not exists public.band_positions (
  set_id   text primary key,
  pos      jsonb,                         -- { songId, index, key, at?, v?, page?, t }
  is_leading boolean not null default false -- false once the leader stops ("leading" is a reserved word)
);

alter table public.band_positions enable row level security;

-- Is this set shared right now? SECURITY DEFINER for the same reason as
-- is_song_in_shared_set (stage2-shared-pdf-read.sql): a member can't read
-- set_shares, whose rules are owner-only, so an inline subquery would see
-- nothing and the read rule would deny everyone.
create or replace function public.is_set_shared(p_set_id text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from set_shares
    where set_id::text = p_set_id and revoked = false
  );
$$;

grant execute on function public.is_set_shared(text) to anon, authenticated;

-- Reading: anyone, while the set is shared; and its owner.
drop policy if exists "read band position of shared sets" on public.band_positions;
create policy "read band position of shared sets"
  on public.band_positions for select
  to anon, authenticated
  using (
    public.is_set_shared(set_id)
    or exists (select 1 from public.sets s where s.id::text = set_id and s.owner_id = auth.uid())
  );

-- Writing: the set's owner only. (sets' own rules let the owner see their row,
-- so this subquery needs no definer function.)
drop policy if exists "owner writes band position" on public.band_positions;
create policy "owner writes band position"
  on public.band_positions for insert
  to authenticated
  with check (exists (select 1 from public.sets s where s.id::text = set_id and s.owner_id = auth.uid()));

drop policy if exists "owner updates band position" on public.band_positions;
create policy "owner updates band position"
  on public.band_positions for update
  to authenticated
  using (exists (select 1 from public.sets s where s.id::text = set_id and s.owner_id = auth.uid()))
  with check (exists (select 1 from public.sets s where s.id::text = set_id and s.owner_id = auth.uid()));

-- New tables get no Data API access on their own since 2026-10-30 (README.md).
grant select on public.band_positions to anon;
grant select, insert, update on public.band_positions to authenticated;
grant select, insert, update, delete on public.band_positions to service_role;

-- Send this table's changes over Realtime.
alter publication supabase_realtime add table public.band_positions;

-- To remove later:
--   alter publication supabase_realtime drop table public.band_positions;
--   drop table public.band_positions;
--   drop function public.is_set_shared(text);
