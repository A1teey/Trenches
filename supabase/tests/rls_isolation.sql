-- Trenches v0.1 — RLS isolation test (SPEC.md section 8: "A user cannot see
-- or access another user's baby or activity data, verified via RLS testing").
--
-- Run in Supabase Dashboard → SQL Editor. Safe to re-run:
--  * creates two throwaway users (A and B) with a baby and an activity each,
--  * acts as each user through the same RLS the app uses, trying to read,
--    change, delete and add data on the other's side,
--  * deletes both throwaway users (and, by cascade, their data),
--  * shows a pass/fail table.
-- Real users' rows are never targeted. If anything errors, the whole test
-- rolls back.

drop table if exists pg_temp.rls_results;
create temp table rls_results (n serial, check_name text, passed boolean, detail text);

do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  a_baby uuid; b_baby uuid; a_act uuid; b_act uuid;
  n int;
  r text[] := '{}'; -- "name|pass|detail" entries (recorded while not postgres)
begin
  -- ---------- setup (as postgres) ----------
  insert into auth.users (id, email, aud, role, raw_user_meta_data) values
    (a, 'rls-test-a-' || a || '@example.invalid', 'authenticated', 'authenticated', '{"timezone":"Europe/London"}'),
    (b, 'rls-test-b-' || b || '@example.invalid', 'authenticated', 'authenticated', '{"timezone":"Europe/London"}');
  insert into public.babies (user_id, name, date_of_birth) values (a, 'Test Baby A', current_date - 10) returning id into a_baby;
  insert into public.babies (user_id, name, date_of_birth) values (b, 'Test Baby B', current_date - 20) returning id into b_baby;
  insert into public.activities (baby_id, type, details) values (a_baby, 'nappy', '{"contents":"wet"}') returning id into a_act;
  insert into public.activities (baby_id, type, details) values (b_baby, 'sleep', '{"location":null}') returning id into b_act;

  -- ---------- as user A ----------
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  set local role authenticated;

  select count(*) into n from public.profiles;
  r := r || format('A sees exactly 1 profile (own)|%s|saw %s', n = 1, n);
  select count(*) into n from public.babies;
  r := r || format('A sees exactly 1 baby (own, no one else''s)|%s|saw %s', n = 1, n);
  select count(*) into n from public.activities;
  r := r || format('A sees exactly 1 activity (own)|%s|saw %s', n = 1, n);

  begin
    insert into public.activities (baby_id, type, details) values (a_baby, 'nappy', '{"contents":"purple"}');
    r := r || 'DB rejects invalid details shape|false|insert succeeded';
  exception when check_violation then
    r := r || 'DB rejects invalid details shape|true|check constraint';
  end;

  -- ---------- as user B, going after A's data ----------
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);

  select count(*) into n from public.babies where id = a_baby;
  r := r || format('B cannot read A''s baby|%s|saw %s', n = 0, n);
  select count(*) into n from public.activities where baby_id = a_baby;
  r := r || format('B cannot read A''s activities|%s|saw %s', n = 0, n);
  select count(*) into n from public.profiles where id = a;
  r := r || format('B cannot read A''s profile|%s|saw %s', n = 0, n);

  update public.activities set note = 'hacked' where baby_id = a_baby;
  get diagnostics n = row_count;
  r := r || format('B cannot edit A''s activities|%s|%s rows changed', n = 0, n);
  delete from public.activities where baby_id = a_baby;
  get diagnostics n = row_count;
  r := r || format('B cannot delete A''s activities|%s|%s rows deleted', n = 0, n);
  update public.babies set name = 'hacked' where id = a_baby;
  get diagnostics n = row_count;
  r := r || format('B cannot edit A''s baby|%s|%s rows changed', n = 0, n);
  delete from public.babies where id = a_baby;
  get diagnostics n = row_count;
  r := r || format('B cannot delete A''s baby|%s|%s rows deleted', n = 0, n);
  update public.profiles set display_name = 'hacked' where id = a;
  get diagnostics n = row_count;
  r := r || format('B cannot edit A''s profile|%s|%s rows changed', n = 0, n);

  begin
    insert into public.activities (baby_id, type, details) values (a_baby, 'nappy', '{"contents":"wet"}');
    r := r || 'B cannot log an activity on A''s baby|false|insert succeeded';
  exception
    when insufficient_privilege then r := r || 'B cannot log an activity on A''s baby|true|blocked by RLS';
    when others then r := r || ('B cannot log an activity on A''s baby|false|unexpected: ' || sqlerrm);
  end;

  begin
    update public.activities set baby_id = a_baby where id = b_act;
    get diagnostics n = row_count;
    r := r || format('B cannot move own activity onto A''s baby|%s|%s rows moved', n = 0, n);
  exception
    when insufficient_privilege then r := r || 'B cannot move own activity onto A''s baby|true|blocked by RLS';
    when others then r := r || ('B cannot move own activity onto A''s baby|false|unexpected: ' || sqlerrm);
  end;

  begin
    insert into public.babies (user_id, name, date_of_birth) values (a, 'Sneaky', current_date);
    r := r || 'B cannot create a baby owned by A|false|insert succeeded';
  exception
    when insufficient_privilege then r := r || 'B cannot create a baby owned by A|true|blocked by RLS';
    when others then r := r || ('B cannot create a baby owned by A|false|unexpected: ' || sqlerrm);
  end;

  select count(*) into n from public.activities;
  r := r || format('B still sees only own activity|%s|saw %s', n = 1, n);

  -- ---------- signed out (anon) ----------
  reset role;
  perform set_config('request.jwt.claims', '{"role":"anon"}', true);
  set local role anon;
  begin
    perform 1 from public.activities limit 1;
    r := r || 'Signed-out visitor cannot read activities|false|read succeeded';
  exception when insufficient_privilege then
    r := r || 'Signed-out visitor cannot read activities|true|permission denied';
  end;

  -- ---------- verify A's data survived, then clean up (as postgres) ----------
  reset role;
  select count(*) into n from public.babies where id = a_baby and name = 'Test Baby A';
  r := r || format('A''s baby unchanged after attacks|%s|', n = 1);
  select count(*) into n from public.activities where baby_id = a_baby and note is null;
  r := r || format('A''s activity unchanged after attacks|%s|%s intact', n = 1, n);

  delete from auth.users where id in (a, b); -- cascades to profiles, babies, activities

  insert into rls_results (check_name, passed, detail)
  select split_part(x, '|', 1), split_part(x, '|', 2)::boolean, split_part(x, '|', 3)
  from unnest(r) as x;
end;
$$;

select
  case when passed then '✅ pass' else '❌ FAIL' end as result,
  check_name,
  detail
from rls_results
order by n;
