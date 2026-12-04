-- Trenches v0.1 — self-service account deletion (SPEC.md 5.7)
-- Run once in Supabase Dashboard → SQL Editor.
--
-- Lets a signed-in user delete their own login without the app holding the
-- Supabase secret key. Deleting the auth user cascades to their profile,
-- babies and activities (see the foreign keys in the initial schema).

create function public.delete_my_account()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    raise exception 'Not signed in' using errcode = '42501';
  end if;
  delete from auth.users where id = uid;
end;
$$;

-- Only signed-in users may call it, and it only ever deletes the caller.
revoke execute on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;
