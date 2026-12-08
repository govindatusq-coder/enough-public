# Proactive Help, Phase 3: events, learning, engagement, measurement

Phase 3 builds on Phase 2's moments and decision engine. No new tab, dashboard or branding was added.

## 1. Calendar, location and event moments ("where supported")

**Calendar.** Load Bear's calendar connection only *writes* events: it adds a task to Outlook once she approves. It doesn't read her calendar. The calendar Bear can read is her own dated items, which are what the Calendar page shows, so event moments come from those.

- **What happens.** When something dated on her list is a kind of event that a checklist system prepares for, Bear offers that checklist a set time before:
  - camp: 7 days;
  - a child's party: 14 days;
  - a trip: 4 days (overseas: 14);
  - hosting: 5 days;
  - moving: 28 days;
  - leave: 7 days;
  - a long weekend: 3 days;
  - a day out or the beach: 1 day;
  - a meeting: 1 day.

  Example: "Emma’s school camp: Fri 18 Dec. A list is ready to tick through: Emma’s camp."
- **Matching.** Uses Bear's own catalogue rules, never a model.
- **When it's offered.** Only if she asked for that kind of help. Never offered again once she has set it up for that event.
- **Saying yes.** Only the items she ticks become tasks, in that list. A list she used before comes back with the usual items added.
- **Wording change.** "Fly to", "trip to", "holiday to/in", "moving day" and "move house" are now strong phrases for the travel and moving systems. All Phase 1 matching tests still pass.

**Location.** No new location notifications. The spec says never to send on proximity alone, and Load Bear's existing place reminders already follow that rule: "Remind me at my shops" only prompts once per visit, and only for things she put on a list. What Proactive Help adds is upstream of that. When she says yes to "Shopping tomorrow?", her usual groceries go onto her ordinary Groceries list, which the existing shop reminders already use.

## 2. Cross-system learning (one record)

Everything Bear learns is held in one place (`profile.facts`), and each fact records:
- who it's about;
- what it is;
- the value;
- the level (confirmed, observed or inferred);
- the source;
- which system it came from;
- when.

Every system reads the same record. Examples:
- **Emma's birthday,** given when saving a gift idea, also times the birthday moment and appears in the week ahead.
- **Swimming on Wednesdays** changes Wednesday's dinner offer ("Swimming tonight. Dinner sorted?") and adds a line to the weekly plan.
- **Dinners she keeps** from a dinner offer come first next time, and appear in the Sunday plan.
- **Her staples and shop day** drive the shopping moment and the plan.
- **A camp list she used before** comes back for the next camp.

**Settings › Proactive Help › What Bear has learned** lists each fact with where it came from ("You told Bear", "From what you added", "Bear’s guess") and when. She can tap **Not right, forget it**, and the API can also correct a value, after which it is treated as confirmed. Either way, every system stops using the old value at once.

## 3. Engagement states (spec section 18)

`engagementOf()` works these out from what she has actually done, not from the number of days since she installed. There is no 7-day campaign.

| State | Meaning | Effect |
|---|---|---|
| new | Set up in the last fortnight, no help yet | Normal pacing (one a day at most, never two days running) |
| first | Had help once | Normal |
| returning | Some help, fewer than three kinds | Normal |
| established | Says yes to three or more kinds | Normal. More-liked kinds rank higher |
| low | Two ignored in a row | Every three days at most |
| dormant | Four or more ignored and no yes for three weeks | Once a fortnight at most, and only something already prepared. Never "we miss you" |

**Her own setting:** "How often may Bear send a notification?" She can choose:
- about once a day at most (default);
- a couple of times a week;
- none (Bear Helps only).

**Paused** lists the kinds of help she said weren't relevant, or wanted less of, with when they come back, and a **Bring it back** button.

## 4. Experiments and analytics

**Analytics** (`lib/bear/systems/insights.ts`):
- **What's recorded.** Every step is recorded as a `proactive` behaviour event:
  - `help_planned`, when a notification is lined up;
  - `help_opened`;
  - one event per answer.
- **What each event carries.** The system, the kind of moment, the knowledge level, her engagement state and the experiment arm.
- **What's measured.** `helpFunnel()` turns these into an open rate, a help rate (help me sort it, remember, already sorted) and an annoyance rate (not relevant, less like this). It can be broken down by system, moment, knowledge level, engagement state and experiment arm. It measures relief and annoyance, never time in the app.
- **Her own numbers** are at `GET /api/bear/proactive/stats`.

**Experiments:**
- **Assignment.** Arms are assigned deterministically per person: the same person always gets the same arm, and the arm is recorded on every event.
- **First experiment, `help_window`.** "control" sends at the start of her chosen window; "later" sends an hour in.
- **Off by default.** This matches the existing rule in `lib/bear/adaptive/flags.ts` that people aren't enrolled without being asked. Nobody is in any experiment unless the team sets `BEAR_EXPERIMENTS=help_window`. Production stays on control until then. Turning it on is a product decision for you.

## 5. Gift ideas she asks for (spec section 19, Thursday)

This covers the Thursday step of the first-week scenario. On Wednesday she answers "Any Christmas gifts still to sort?" with the people still on her list. The card then offers **Find a few ideas for each**.

If she taps it:
- Bear makes a note of the request, and Thursday afternoon brings "Gift ideas are ready. A few ideas each for Mum, Emma and the teacher, as you asked."
- This is the one time Bear may send on the day after another notification, because she asked for it.

How the ideas work (`lib/bear/systems/gifts.ts`):
- **No AI and no paid calls.** They are common starting points chosen by who each person is to her: teacher, Mum, Dad, grandparent, partner, a child (from the family she told Bear about) or anyone else.
- **Labelled honestly:** "Common starting points for each person, not researched products or prices."
- **Nothing without a request.** If she didn't ask, Thursday stays silent, as before.

## Verified

- `npm test`: 1004 pass, 2 skipped, 0 fail. `tests/bear-opportunities.test.mjs` now has 14 tests. Six are new in this phase:
  - **Event moments:** camp a week before and a trip four days before, with the list ready; the dentist gets no list; only on the right day; only the ticked items become tasks; not offered again once set up; nothing for kinds of help she didn't ask for.
  - **Engagement states:** all six worked out from her history; dormant means once a fortnight and prepared-only; "a couple a week" sets a 4-day gap; "none" sends nothing, but Bear Helps still has it.
  - **One record:** a fact is shown with its source, used by a second system, corrected (the old date stops being used) and forgotten. Paused help shows up and can be brought back.
  - **Experiments:** control unless switched on, both arms used, stable per person; the funnel's rates and breakdowns.
  - **The "later" arm:** moves the notification an hour into the window only when the experiment is on.
  - **Thursday gift ideas:** sent only because she asked on Wednesday, ready the next day, honestly labelled, and normal pacing resumes afterwards.
- `npm run lint`, `npx tsc --noEmit`, `npm run build`: clean.
- Real browser (`scripts/test-bear-proactive-browser.mjs`): 8 of 8 steps pass. The new step shows "What Bear has learned" ("When is Emma’s birthday: 14 March 2027 · You told Bear") and saves "A couple of times a week".

## Not done, and why

- **Reading her Outlook or Google calendar.** The connection is write-only, so reading events would need new permission scopes and her consent. Event moments use her dated items instead.
- **New location triggers.** These are deliberately left out, per the spec's proximity rule. The existing place reminders already cover shops.
- **Turning experiments on.** This is left to you, as described above.
- **Researched gift ideas** (specific products, prices, stock). These would need AI and a paid service, which needs your approval. For now, Bear offers honest starting points and says that's what they are.

## Fixes after an independent review

A separate review of the live code found nine bugs. All are fixed, and each has a regression test (`tests/bear-opportunities.test.mjs`, tests 15–19).

1. **Lost birthdays and dated offers.** A confirmed birthday, rego date or event list could be lost if something less important had been sent the day before. These offers now stay available from their lead day for up to three more days, never on the day itself.
2. **"Not today" on a dated offer.** The offer is now back the next day. Seasonal ones still wait three days.
3. **"Not relevant" was too broad.** It now mutes that moment only: one person's birthday, one bill, or Christmas. It no longer mutes every birthday or every bill. Muted moments appear under **Paused** with **Bring it back**. "Less like this" is still the answer about a whole kind of help.
4. **Withdrawn re-offers.** If a re-offer is withdrawn before its time, her earlier answer is put back, and so is the count of times she didn't answer.
5. **Repeat notifications from the server.** A re-offer of the same seasonal moment on another day is now a new notification, so the server's "already sent" list no longer swallows it.
6. **Birthdays with saved ideas can become a to-do.** "Add it to my list" now appears. The task keeps the exact wording she said yes to.
7. **Unrelated tasks hid dated offers.** Only a task about the same thing (the same kind of help, or the same words) now hides a dated offer. A dentist appointment that day no longer hides the rego.
8. **Late opens.** Opening a notification after two days now counts as opened, not ignored.
9. **A background re-plan could overwrite her answer.** The planner now writes onto a fresh copy of her profile and only touches its own planned entries, so an answer given meanwhile is never overwritten.

Two minor fixes:
- Pacing now counts notifications, not answers she gives while browsing Bear Helps.
- After "More/Less like this", a later answer now closes the card as it should.

Checked: `npm test` 1009 pass, 0 fail; lint, typecheck and build are clean; the browser check passes 8 of 8; all replay gates pass.
