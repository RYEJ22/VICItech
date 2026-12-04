-- =====================================================================================
-- ViciTech OS Migration 20261204: Public Profile Visual Customization & RLS Check
-- Safe to re-run (idempotent). Stores public cross-user profile aesthetics separately
-- from private viewer/UU PDP preferences in `public.profiles.settings`.
-- =====================================================================================

alter table public.profiles
  add column if not exists visual_customization jsonb not null default '{}'::jsonb;

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conrelid = 'public.profiles'::regclass
      and conname = 'profiles_visual_customization_is_object'
  ) then
    alter table public.profiles
      add constraint profiles_visual_customization_is_object
      check (jsonb_typeof(visual_customization) = 'object');
  end if;
end $$;

-- Backfill any previously stored settings.profileVisualStyle payloads into visual_customization
do $$
begin
  if exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'profiles'
      and column_name = 'settings'
  ) then
    update public.profiles
    set visual_customization = settings -> 'profileVisualStyle'
    where visual_customization = '{}'::jsonb
      and jsonb_typeof(settings -> 'profileVisualStyle') = 'object';
  end if;
end $$;

-- Enforce strict per-operation RLS: public read, owner-only update
alter table public.profiles enable row level security;

grant select on table public.profiles to anon, authenticated;
grant update (visual_customization, updated_at) on table public.profiles to authenticated;

drop policy if exists "profiles_select_public" on public.profiles;
create policy "profiles_select_public"
  on public.profiles
  for select
  to anon, authenticated
  using (true);

drop policy if exists "profiles_update_owner" on public.profiles;
create policy "profiles_update_owner"
  on public.profiles
  for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);
