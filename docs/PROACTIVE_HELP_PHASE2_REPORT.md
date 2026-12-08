# Proactive Help, Phase 2: moments to help, and when to say something

Phase 2 adds time-based help on top of the hidden Bear Systems layer from Phase 1. It covers daily, weekly and seasonal moments, plus the dates she has given Bear. A deterministic decision picks which of those moments, if any, earns a notification. The help itself is delivered in Bear Helps, the existing assistance page.

No new tab, dashboard or branding was added.

## What was built

| Part | Where |
|---|---|
| Opportunity engine (pure, deterministic) | `lib/bear/systems/opportunities.ts` |
| Her answers and the "Ready for you" data | `lib/bear/systems/help.ts`, `app/api/bear/proactive/help/route.ts` |
| Notifications (one planner for phone and iPhone push) | `lib/bear/services/messages.ts` (new kind `help`), `lib/bear/services/outbox.ts` |
| Bear Helps "Ready for you" | `components/bear/ready-help.tsx` in `app/bear/(app)/helps/page.tsx` |
| Types | `Opportunity`, `Outcome`, `Knowledge`, `Prepared`, `OppAction`, `OppState` in `lib/bear/systems/types.ts`; `Profile.oppHistory` |

## Moments Bear looks for

Each moment only applies if she chose the matching category. Pacing comes afterwards.

| Moment | When | Level | What she gets |
|---|---|---|---|
| Dinner | Working-day afternoons (Mon–Fri if she said so) | General. Personal once she has saved dinners. Confirmed on a swimming night she confirmed | "Dinner sorted?" with three easy ideas. Her saved ones come first, described as "ones you've saved before" (never "favourite"). Otherwise the note reads "Ideas only: Bear doesn't know your family's tastes or dietary needs yet." |
| Shopping | The day before her shop day | Confirmed | Her usual groceries that aren't already on a list. Only once she has saved staples **and** a shop day |
| Next week, a little lighter | Sunday | Confirmed | A plan built only from real things: what's due, confirmed birthdays and activities, her shop day, undated things she started with Bear (for example "Gift for Mum"), and saved easy dinners. Nothing to say means nothing is sent, and the weekly note gives way on that day |
| Christmas | 1–20 December | Contextual | A question only: "Any Christmas gifts still to sort?" Saying yes asks who is still on her list, and each name becomes "Gift for …" in a short list |
| Mother's Day, Father's Day, Easter | AU, US and CA dates only; 3–14 days before | Contextual | A question. No regional date is assumed for any other country |
| Back to school | AU mid-to-late January; US/CA August; primary or teen at home | Contextual | Offers the back-to-school checklist |
| Tax time | AU, July | Contextual | Offers the usual tax checklist |
| Birthdays | 3 weeks ahead (or her chosen notice) | **Confirmed only** | The gift ideas she saved. Becomes a "present" to-do only if she says yes |
| Dates she gave Bear | Rego, renewals, bills, scripts, vet, school forms, trips, parties, camp, moving, leave, hosting, school back, holidays, anniversaries | Confirmed | "Want it on your list with the date?" Skipped if something is already due that day. The car service is worked out from the last service plus her interval |

Guessed (inferred) facts are never planned around. A test checks that a guessed birthday produces nothing.

## The decision (spec section 9)

- **Budget:** at most one unsolicited notification a day, and never two days running. The Sunday plan she picked is the only exception to the gap.
- **Ranking:** prepared help ranks above an offer, and an offer ranks above a question. "More/Less like this" nudges the ranking.
- **Windows:** sent at the start of a window she chose: morning 8:30, lunch 12:30, afternoon 3:30, evening 7:00, weekend 10:00. If she chose none, weekday afternoons and weekend mornings. If the best moment suits none of her windows, the next best one that does is used.
- **Limits that already existed still apply on top:**
  - quiet hours;
  - two notifications a day across everything;
  - "How your days work" (only when open: none; important only: none; daily check-in: one);
  - a wiped-out or chaos day sends nothing.
- **Back-off:**
  - Unanswered for two days counts as **ignored**. This is weak evidence, never treated as a dislike.
  - Two ignored in a row: at most every three days.
  - Four ignored in a row: rests for about a week.
  - Something offered in the last five days isn't offered again.
- **Not answered vs not sent:** Bear never sends anything because she hasn't opened the app, and nothing runs in the background. The plan is worked out whenever she uses Bear or her phone syncs, and is delivered by the phone itself or by the existing iPhone push job. Bear records what it lined up, so tomorrow's plan knows today's was sent. A plan that changes before its time is replaced, not counted.

## Her answers (spec section 20)

Each answer is distinguished from the others:

| Button | Meaning | Effect |
|---|---|---|
| Show me | Opened | Shows what's prepared |
| Help me sort it / Add it to my list | Accepted | A to-do (with its date), her groceries onto the Groceries list, a checklist, or a question first (Christmas names). Only now does anything become a task |
| Already sorted | Done | Not asked again |
| Not today | Timing | Waits three days, then may come back |
| Not relevant | The moment doesn't apply | Seasonal moments wait until next year, others six months. Applies in Bear Helps too |
| Remember for next time | Keep it | Saved to that system (dinners become "Your easy dinners") |
| More like this / Less like this | Preference | Ranks that kind of help up or down. Twice "less" stops it |
| (silence) | Ignored | Weak evidence only |

Every answer is recorded (`proactive` behaviour: `help_show`, `help_sort`, …) together with the system, the kind of moment and the knowledge level.

## Bear Helps

"Ready for you" sits at the top of Bear Helps and shows up to three items. A notification opens Bear Helps at the help it was about (`/bear/helps?help=<id>`), with the prepared ideas already showing. The page still works when notifications are off ("only when I open the app"): it shows what's ready, it just doesn't send anything.

## Verified

- `npm test`: 998 pass, 2 skipped, 0 fail. This includes 8 new tests in `tests/bear-opportunities.test.mjs`:
  - **The first-week reference scenario (section 19):**
    - Monday 3:30 pm "Dinner sorted?" with three ideas and the honest dietary note; kept on request.
    - Tuesday: nothing.
    - Wednesday: "Any Christmas gifts still to sort?"; "Mum, Emma and the teacher" become three "Gift for …" tasks.
    - Thursday: nothing, because no gift research was asked for or prepared.
    - Saturday: nothing, because there are no staples or shop day.
    - Sunday 10 am: "Next week, a little lighter." built from her real items, and the weekly note gives way.
    - No dietary claims, no "favourite", no "haven't opened", and no invented birthdays.
  - Saturday shopping appears only once she has staples and a shop day, and "sort" adds them to Groceries.
  - Four weeks of silence produce only a handful of notifications, never on consecutive days, and a week's rest after four ignored.
  - "Not relevant" to Christmas stops it for the season, including in Bear Helps. "Not today" only waits.
  - Birthdays: confirmed only, three weeks ahead, with saved ideas; no task until yes.
  - Rego and car service: on the right day only, never duplicated.
  - Regional dates are calculated for AU, US and CA (including Easter) and none are assumed elsewhere.
  - Off, her window, "only when I open the app" and wiped-out days are all respected.
  - Two days unanswered counts as ignored; "Less like this" twice stops dinner ideas.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`: clean.
- `npm run test:replays`: all release gates passed.
- Real browser (`scripts/test-bear-proactive-browser.mjs`, 7 steps, all pass). The new step opens Bear Helps from a notification link, sees the three ideas, and keeps them.

## Not done, and why

- **Gift research.** There is no AI preparation of gift ideas. Thursday's "deliver gift research" stays silent because nothing was prepared, and Bear never claims it was.
- **Calendar, location and event moments, cross-system learning, engagement states, experiments.** These are Phase 3.
- **iPhone app.** No native change was needed: help notifications go through the same planner and push path, and open the web page in the app.
