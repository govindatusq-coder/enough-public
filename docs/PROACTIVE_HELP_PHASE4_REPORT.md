# Proactive Help, Phase 4: her best time, the owner's numbers, Google Calendar, the timing test

You chose all four. The first three are built and tested. The fourth needs one Vercel setting from you.

## 1. Learning her best time
Bear now notices when she actually answers, and on weekdays sends at that time when the help suits it.
- **What it learns from:** any answer on a weekday in the last 60 days (opening a help, yes, "not today", "not relevant"). A notification she let go counts a little against the window it was sent in. Weekends are left alone.
- **Conservative:**
  - It only picks among the windows she chose (all four if she chose none).
  - It needs at least 3 answers, and one window has to lead by a clear margin.
  - It never moves help to a time that doesn't suit it. Dinner ideas never move to the evening.
- **No AI.** The rules are in `bestWindow` in `lib/bear/systems/opportunities.ts`.
- **She can see it.** Settings → Proactive Help says, for example, "You usually answer Bear in the evening, so on weekdays Bear sends then when it suits."

## 2. The owner's numbers (`/bear/owner`)
A private page for you. It isn't linked from the app and asks for the same owner key as the health check (`BEAR_CRON_SECRET`). The key isn't stored. Behind it is the `/api/bear/proactive/summary` endpoint (`?days=7…180`), which needs `SUPABASE_SERVICE_ROLE_KEY`.

It shows counts and rates only, never a name, task or fact:
- **People:** accounts; how many have Proactive Help on; how often they allow notifications; where they are (new, returning, gone quiet…); how many have a learned best time; how many have calendar reading on or off.
- **What Bear lined up:** opened, helped (yes, kept, already sorted) and not wanted (not relevant, less like this), overall and by kind of help.
- **The timing test:** each group's numbers, plus a plain readout:
  - "Too early to tell" until there are at least 100 notifications in each group.
  - Then "No clear difference yet", or "An hour later helps more/less" once the difference is statistically significant.
- **Gift ideas:** how many were asked for, searched and found, and the measured tokens.
- **Changes people made:** turned it off, changed how often, stopped calendar reading, corrected or forgot a fact.

## 3. Google Calendar (read only)
This works the same way as Outlook. Bear reads the next 35 days at most every six hours, keeps only events it can prepare for (title and day), and skips cancelled and private events. The card says "From your Google calendar…". An event in both calendars counts once. If one calendar can't be reached, what Bear read from it last time is kept.
- **Sign-in:** Google sign-in with PKCE and a one-time state. Only the `calendar.events.readonly` permission is requested. If she unticks it on Google's screen, nothing is saved and Bear says so.
- **Storage:** tokens are encrypted, the same as Outlook.
- **Disconnect:** asks Google to revoke access, deletes the tokens and removes what was kept from that calendar.
- **Settings:** a "Google Calendar" card on Settings, shown only once you've set it up.
- **Your setup:** see "Google Calendar" in `docs/CALENDAR_INTEGRATION.md`. It involves a Google Cloud app, two Vercel settings, and running `supabase/APPLY_PENDING.sql` once. The SQL lets the connected-accounts table hold a Google connection.
- **Google's limits:** while the Google app is in Testing mode, only the up to 100 people you list can connect, and Google signs them out after 7 days. For everyone else, Google has to verify the app, which usually takes a few weeks.

## 4. The timing test
The code was already there (half of people get suggestions an hour into their window, chosen per person). To start it, add `BEAR_EXPERIMENTS=help_window` in Vercel → Settings → Environment Variables, then redeploy.
- The health check now lists the experiments that are on.
- `/bear/owner` shows the results.
- Give it two to three weeks. The page will say "too early" until each group has 100 notifications.

## Also fixed
- **Outlook wording:** the Outlook card still said Bear "never reads" her other events, which stopped being true with yesterday's release. It now says what happens: Bear looks for things to get ready for and keeps only those.
- **Privacy page:** it now covers calendar reading and gift research. It says names are never part of a gift search.

## Checked
- `npm test`: 1018 pass, 2 skipped, 0 fail. `tests/bear-research-calendar.test.mjs` now has 9 tests:
  - **Best time:** learned from evening answers; weekends ignored; not enough answers gives nothing; dinner stays in the afternoon; a window she didn't choose is never used; no clear lead gives nothing.
  - **Owner numbers:** counts and rates, nothing identifying, and the three experiment readouts.
  - **Google sign-in:** read-only scope with PKCE; refused permission saves nothing; tokens are encrypted.
  - **Google reading:** her time zone; token refresh; cancelled and private events skipped; Outlook and Google together counted once; a party offered from Google; an outage keeps the last read; disconnect revokes.
- Lint, type check and build are clean. All replay gates pass.
- Browser check: 10 of 10 steps pass. The two new steps:
  - The Google Calendar card, and Connect going to Google asking only to read events.
  - The owner page refusing a wrong key and reaching the summary with the right one.
- The browser check found one bug, now fixed: the owner page's button didn't submit.
- **Not verified with real accounts:** a real Google sign-in, and the owner page with real data. Both need your Google app and the production database.
