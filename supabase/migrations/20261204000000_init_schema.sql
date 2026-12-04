-- Trenches v0.1 — initial schema + Row-Level Security (SPEC.md section 4)
-- Run once in Supabase Dashboard → SQL Editor. Wrapped in a transaction:
-- if anything fails, nothing is applied.

begin;

-- ---------------------------------------------------------------------------
-- profiles: one row per auth user, created automatically on sign-up
-- ---------------------------------------------------------------------------
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text,
  timezone     text not null default 'UTC',   -- app overwrites with browser tz
  units        text not null default 'metric'
               check (units in ('metric', 'imperial')),
  created_at   timestamptz not null default now()
);

-- Create a profile whenever a user signs up. Sign-up can pass
-- { display_name, timezone } in options.data (raw_user_meta_data).
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name, timezone)
  values (
    new.id,
    new.raw_user_meta_data ->> 'display_name',
    coalesce(nullif(new.raw_user_meta_data ->> 'timezone', ''), 'UTC')
  );
  return new;
end;
$$;

revoke execute on function public.handle_new_user() from public, anon, authenticated;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- babies
-- ---------------------------------------------------------------------------
create table public.babies (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null default auth.uid()
                 references auth.users (id) on delete cascade,
  name           text not null check (length(trim(name)) > 0),
  date_of_birth  date not null,
  feeding_method text check (feeding_method in ('breast', 'formula', 'mixed')),
  created_at     timestamptz not null default now()
);

-- v0.1 is one parent, one baby. Drop this index when multi-child lands.
create unique index babies_one_per_user on public.babies (user_id);

-- ---------------------------------------------------------------------------
-- activities: feed / sleep / nappy events in one table
-- ---------------------------------------------------------------------------

-- Validates the `details` jsonb shape for each activity type.
create function public.activity_details_valid(p_type text, d jsonb)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(
    jsonb_typeof(d) = 'object'
    and case p_type
      when 'feed' then
        d ->> 'method' in ('breast', 'bottle', 'formula')
        and (
          coalesce(jsonb_typeof(d -> 'side'), 'null') = 'null'
          or d ->> 'side' in ('left', 'right', 'both')
        )
      when 'sleep' then
        coalesce(jsonb_typeof(d -> 'location'), 'null') = 'null'
        or d ->> 'location' in ('crib', 'arms', 'stroller', 'other')
      when 'nappy' then
        d ->> 'contents' in ('wet', 'dirty', 'both')
      else false
    end
    and case
      when p_type <> 'feed' then true
      when coalesce(jsonb_typeof(d -> 'amount_ml'), 'null') = 'null' then true
      when jsonb_typeof(d -> 'amount_ml') = 'number' then (d ->> 'amount_ml')::numeric >= 0
      else false
    end,
    false
  );
$$;

create table public.activities (
  id         uuid primary key default gen_random_uuid(),
  baby_id    uuid not null references public.babies (id) on delete cascade,
  type       text not null check (type in ('feed', 'sleep', 'nappy')),
  started_at timestamptz not null default now(),
  ended_at   timestamptz,                      -- null while in progress
  details    jsonb not null default '{}'::jsonb,
  note       text,
  created_at timestamptz not null default now(),
  constraint activities_end_after_start check (ended_at is null or ended_at >= started_at),
  constraint activities_details_valid check (public.activity_details_valid(type, details))
);

-- Today view + history: newest first per baby, optionally filtered by type.
create index activities_baby_started_idx on public.activities (baby_id, started_at desc);
create index activities_baby_type_started_idx on public.activities (baby_id, type, started_at desc);

-- ---------------------------------------------------------------------------
-- Row-Level Security
-- ---------------------------------------------------------------------------
alter table public.profiles   enable row level security;
alter table public.babies     enable row level security;
alter table public.activities enable row level security;

-- Signed-out (anon) users get nothing at all; signed-in users go through RLS.
revoke all on public.profiles, public.babies, public.activities from anon;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.babies, public.activities to authenticated;

-- profiles: own row only. No delete policy: deleting the auth user cascades.
create policy "profiles: read own" on public.profiles
  for select to authenticated
  using (id = (select auth.uid()));

create policy "profiles: insert own" on public.profiles
  for insert to authenticated
  with check (id = (select auth.uid()));

create policy "profiles: update own" on public.profiles
  for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

-- babies: rows the user owns.
create policy "babies: read own" on public.babies
  for select to authenticated
  using (user_id = (select auth.uid()));

create policy "babies: insert own" on public.babies
  for insert to authenticated
  with check (user_id = (select auth.uid()));

create policy "babies: update own" on public.babies
  for update to authenticated
  using (user_id = (select auth.uid()))
  with check (user_id = (select auth.uid()));

create policy "babies: delete own" on public.babies
  for delete to authenticated
  using (user_id = (select auth.uid()));

-- activities: rows whose baby the user owns. WITH CHECK on insert/update
-- stops a user attaching an activity to someone else's baby.
create policy "activities: read own" on public.activities
  for select to authenticated
  using (exists (
    select 1 from public.babies b
    where b.id = baby_id and b.user_id = (select auth.uid())
  ));

create policy "activities: insert own" on public.activities
  for insert to authenticated
  with check (exists (
    select 1 from public.babies b
    where b.id = baby_id and b.user_id = (select auth.uid())
  ));

create policy "activities: update own" on public.activities
  for update to authenticated
  using (exists (
    select 1 from public.babies b
    where b.id = baby_id and b.user_id = (select auth.uid())
  ))
  with check (exists (
    select 1 from public.babies b
    where b.id = baby_id and b.user_id = (select auth.uid())
  ));

create policy "activities: delete own" on public.activities
  for delete to authenticated
  using (exists (
    select 1 from public.babies b
    where b.id = baby_id and b.user_id = (select auth.uid())
  ));

commit;
