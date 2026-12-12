# Owner actions (one list)

Only you can do these: they need your accounts or decisions. "App works without it?" says what a parent experiences if you skip it.

| # | Action | Why only you | Enables | Works without it? |
|---|---|---|---|---|
| 1 (optional) | In Supabase SQL editor, paste and run `supabase/APPLY_PENDING.sql` (safe to run twice) | Your database | Reminder run records, health check detail, and full removal of the status-change log when someone deletes their data. Also the agent tables: indexed goals, append-only evidence, watches checked every 15 minutes, database-level privacy for private notes, and one-tap atomic approval of triage batches | **Yes.** Delete-my-data works without it (it removes rows directly and tells the person if the status log remains); reminders run without the record |
| 2 (needed for the App Store) | Vercel env: add `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Settings → API) | Secret | Cron reminders, and "Delete my account" removing the sign-in (Apple requires full account deletion; checked live on 12 Dec 2026 and the sign-in was NOT removed without it) | In-app reminders only; the sign-in stays after deletion |
| 3 | Vercel env: `BEAR_CRON_SECRET` (any long random string), and the same value as GitHub secret `BEAR_CRON_SECRET`; GitHub secret `BEAR_APP_URL`; GitHub variable `BEAR_REMINDERS_ENABLED=true` | Secrets/accounts | Push reminders every 15 min, health check | In-app reminders only |
| 4 | Vercel env: VAPID keys `BEAR_VAPID_PUBLIC_KEY`, `BEAR_VAPID_PRIVATE_KEY`, `BEAR_VAPID_SUBJECT` | Secret | Push notifications | In-app reminders only |
| 5 | Vercel env: rename `Bear_Model` to `BEAR_MODEL` (names are case-sensitive) | Your Vercel | Chosen AI model is used | Uses the default model |
| 6 | Confirm Supabase plan has backups (Pro) | Billing | Recovery from data loss | Works, but no safety net |
| 7 | Vercel env: `NEXT_PUBLIC_BEAR_SUPPORT_EMAIL`, `NEXT_PUBLIC_BEAR_OPERATOR` (your legal or business name), `NEXT_PUBLIC_BEAR_ABN`, `NEXT_PUBLIC_BEAR_PLACE` (e.g. "Queensland, Australia"), then redeploy | Your details | Privacy policy and terms name who runs Load Bear and how to contact you (Australian Privacy Principle 1) | Pages say "the Load Bear team" and point to the App Store listing for contact |
| 8 | Have `/bear/privacy` and `/bear/terms` reviewed by a lawyer (questions in `docs/launch/LEGAL_REVIEW.md`) | Legal responsibility | Safe public launch | Pages describe what the app does, but are unreviewed |
| 9 | Test push on a real phone (install to home screen, allow notifications) | Needs your device | Confirms reminders buzz | Unverified until done |
| 10 | Test the Outlook add-in on your own account after any deploy | Your account | Confirms Give to Bear still works | Paste the email instead |
| 12 | App Store Connect: fill in the listing, privacy answers and review notes from `docs/launch/APP_STORE_SUBMISSION.md`, add the reviewer account, upload the screenshots, choose the build, submit | Your Apple account | Load Bear on the App Store | n/a |
| 11 | Say "merge it" to release to production | Your decision | Parents get this version | n/a |
| Optional | Microsoft app registration for calendar creation | Your Microsoft tenant | Auto-create Outlook events | Parents download an .ics file instead |
| Optional | Google Cloud app for Google Calendar (steps in `docs/CALENDAR_INTEGRATION.md`), then `BEAR_GOOGLE_CLIENT_ID` and `BEAR_GOOGLE_CLIENT_SECRET` in Vercel, and run `supabase/APPLY_PENDING.sql` | Your Google account | Proactive Help prepares for events in her Google calendar | Outlook and her own dated items still work |
| Optional | Vercel env `BEAR_EXPERIMENTS=help_window`, then redeploy | Your decision | The timing test (half of people get suggestions an hour into their window); results at `/bear/owner` | Everyone gets the usual time |
