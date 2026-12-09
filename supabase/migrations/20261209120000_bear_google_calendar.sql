-- Proactive Help: Google Calendar (read only) can be connected as well as Outlook. Additive: the provider list grows from
-- ('microsoft') to ('microsoft','google'); nothing existing changes. Tokens stay encrypted in the body, as for Outlook.
--
-- Rollback (Google connections must be removed first):
--   delete from public.bear_connected_accounts where provider='google';
--   alter table public.bear_connected_accounts drop constraint if exists bear_connected_accounts_provider_check;
--   alter table public.bear_connected_accounts add constraint bear_connected_accounts_provider_check check (provider in ('microsoft'));
alter table public.bear_connected_accounts drop constraint if exists bear_connected_accounts_provider_check;
alter table public.bear_connected_accounts add constraint bear_connected_accounts_provider_check check (provider in ('microsoft','google'));
