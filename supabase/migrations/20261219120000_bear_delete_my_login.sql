-- "Delete my account" removes the sign-in too, without the server holding the service-role key.
-- A signed-in person can delete only their own sign-in (auth.uid()); nobody else's, and nothing when signed out.
-- Their Load Bear records are already erased by the app first; rows that reference auth.users cascade.
-- Additive: one function, nothing existing changes.
--
-- Rollback (safe at any time; deletion then keeps the sign-in again, as before):
--   drop function if exists public.bear_delete_my_login();

create or replace function public.bear_delete_my_login()
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  uid uuid := auth.uid();
begin
  if uid is null then
    return false;
  end if;
  delete from auth.users where id = uid;
  return true;
end;
$$;

revoke all on function public.bear_delete_my_login() from public;
revoke all on function public.bear_delete_my_login() from anon;
grant execute on function public.bear_delete_my_login() to authenticated;
