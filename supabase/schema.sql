-- Apply this schema in the Supabase SQL Editor after creating the project.
-- Every exposed table has RLS enabled and owner-scoped policies.
-- This file is the initial schema source; generate a timestamped CLI migration
-- from it when the Supabase project is connected to local development.

create table if not exists public.game_saves (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  name text not null check (char_length(trim(name)) between 1 and 80),
  schema_version integer not null default 1 check (schema_version > 0),
  payload jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists game_saves_user_updated_idx
  on public.game_saves (user_id, updated_at desc);

alter table public.game_saves enable row level security;

drop policy if exists "Players can read their own saves" on public.game_saves;
create policy "Players can read their own saves"
  on public.game_saves
  for select
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

drop policy if exists "Players can create their own saves" on public.game_saves;
create policy "Players can create their own saves"
  on public.game_saves
  for insert
  to authenticated
  with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);

drop policy if exists "Players can update their own saves" on public.game_saves;
create policy "Players can update their own saves"
  on public.game_saves
  for update
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id)
  with check ((select auth.uid()) is not null and (select auth.uid()) = user_id);

drop policy if exists "Players can delete their own saves" on public.game_saves;
create policy "Players can delete their own saves"
  on public.game_saves
  for delete
  to authenticated
  using ((select auth.uid()) is not null and (select auth.uid()) = user_id);

grant select, insert, update, delete on public.game_saves to authenticated;
