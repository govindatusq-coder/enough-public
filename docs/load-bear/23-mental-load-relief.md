# Mental Load Relief: audit, gap analysis and the first work packages

The Mental Load Relief spec asks Bear to measure itself by how much responsibility it takes off her, not by how many tasks it holds. This document covers four things:
- what the code already does, checked in the code on 9 December 2026;
- what this round added;
- how it was measured;
- what is still missing and why.

Nothing here is switched on for anyone that wasn't already. Bear still sends, books and pays nothing. No new table or migration was added.

## Capability status key

| Status | Meaning |
|---|---|
| **Reused** | Already existed and meets the spec as is. |
| **Extended** | Existed; this round added to it. |
| **New** | Built this round, with tests. |
| **Partial** | Some of it exists; gaps are listed. |
| **Blocked: integration** | Needs an outside service Bear doesn't have (booking, payment, sending). |
| **Blocked: permission** | Built, but needs the owner or the person to switch it on or connect an account. |
| **Not implemented** | Not built yet. |

## Phase 0: what the code does today

### The nine engines

One codebase, no new services. Each engine below is a set of existing modules.

| Engine | Status | Where it lives | Gaps |
|---|---|---|---|
| Interpretation | Extended | `lib/bear/understand/*` (read, normalise, drop), `agent/service.ts` | No major gaps. |
| Context | Partial → Extended | Profile facts, people, preferences, learning; **new:** `understand/history.ts` reads her own past jobs | No single memory store. **Since fixed:** what she told Bear about people, leave, form details and system facts expires and can be seen and forgotten item by item (fourth package). The usual providers from the load map are listed too, and forgotten two years after she last used them (tenth package). |
| Anticipation | Partial | `systems/opportunities.ts`, calendar moments, bill recurrence, document extraction | It runs only when the app is used. **Since fixed:** jobs she does on a steady rhythm, not just bills, are spotted from her done jobs and the next one offered (ninth package). |
| Relief planner | Reused + New | `adaptive/relief-policy.ts` (burden model, interventions, net utility, no-intervention, push budget), `rre/*` plans; **new:** `relief/levels.ts` | The burden vector isn't stored. Three plan models overlap (RRE, `load/*`, `engine/plan.ts`). |
| Preparation | Partial → Extended | `rre/prepare.ts`, `services/prepare-ahead.ts`, forms | Five places hold prepared material. **Since fixed:** one read-only view over all five, plus a freshness check (see the third package). **Fixed in the first round:** booking notes were clinic-only (they told her to bring a Medicare card to a car service). |
| Execution | Reused (honest) / Blocked: integration | `engine/execution.ts` (hash-bound approvals, idempotency, `unknown_outcome`, audit), `engine/actions.ts` registry | The only external action is the Outlook calendar, behind `BEAR_CALENDAR_ENABLED`, and not configured. There is no booking, payment, sending or form submission. |
| Ownership | Partial → Extended | `board/shares.ts` (info / action / transfer, accepted only on a yes), Share Bear SMS (`sharebear/core.ts`); **new:** reading "take over X" as a whole-job hand-over | The two share systems differ. **Since fixed:** a standing record of what someone took on from now on (seventh package); in-app hand-overs count as handed over once they say yes, and the person who accepts a dated job gets its reminders (eighth package). |
| Monitoring | Partial | `agent/backgroundWatcher.ts`, RRE wait steps, `cron/watchers` (every 15 minutes) | **Since fixed:** what the cron watcher finds that could go wrong without her is pushed under the attention rule (thirteenth package);  RRE waits have a watch contract with the other way and the last safe day, and a warning planned for the phone (sixth package). **New:** "still haven't got my refund" now updates the existing job instead of adding a second one. |
| Attention | Reused → Extended | `services/notification-decision.ts`, `fitMessages` (2 a day), comms budget (3), agent `MAX_QUESTIONS=3` | Separate caps with no single arbiter. **Since fixed:** one rule in `lib/bear/attention/arbiter.ts` (see the fifth package). |
| Learning and evaluation | Partial → Extended | List, area, strategy and timing learning; `relief.ts` events; Eval200; replays; **new:** relief benchmark and two relief events | No per-person "relief achieved" view. `reliefSummary` isn't used by any route. |

### Spec elements

| Spec element | Status | Notes |
|---|---|---|
| Ten relief mechanisms | Partial → New | `relief/levels.ts` reports which mechanisms applied to each job. Automation is reported only where an integration really ran, which today is never. |
| Six-level hierarchy with separate target, feasible and achieved levels | New | `relief/levels.ts`. Achieved is never above feasible, and feasible is never above target. Personal things ("ring Mum") stop at Prepare by design, and shopping stops at Organise. |
| Burden assessment (12 dimensions) | Extended | 12 dimensions in `adaptive/relief-policy.ts`: the original 9, plus emotional load, what's at stake if it slips, and chasing people for an answer (fourteenth package). They are Bear's reading of the job, not a measurement of her. |
| Intervention library | Reused | Prepare / review / do / hand on / none, in the relief policy. |
| Net relief = removed − friction − rework, with hard constraints | Reused | `utilityOf` subtracts interaction, interruption, uncertainty and coordination costs. Nothing is offered below 0.2 net. Safety and permission are hard filters in `candidatesFor`. |
| Capability registry that never invents integrations | Reused | `engine/actions.ts` `registry()` over `coverage/capabilities.ts`. The ladder reads this registry, so "feasible" can't exceed what Bear can do. A second registry, `adaptive/capabilities.ts`, is only used in tests and disagrees on the web lookup check (noted, not changed). |
| Permission levels (observe / prepare / execute specific / standing) | Partial | Execute-specific: hash-bound approval with a 7-day expiry. Standing permission: not implemented. |
| Reliable execution (idempotency, receipts, audit) | Reused | `engine/execution.ts`, `bear_responsibility_events`. |
| Ownership: share vs assign vs transfer, never "transferred" before acceptance | Extended | Share Bear modes already existed. **New:** "take over / take on / be in charge of" becomes "Hand X over to Dan", owner `transfer`. It says it stays hers until they say yes, and the ladder counts level 4 only on acceptance. |
| Recurring ownership | Partial | After Dan says yes to one hand-over, she can make future ones of that kind his (`board/standing.ts`). New ones are filed as his and sent in one tap. He still says yes to each. |
| Monitoring contracts, no false reassurance, verified closure | Partial → Extended | `verified` needs evidence in the state machine. The ladder's `closure.verified` is true only for a done job with evidence or a completed plan. |
| Attention (silence valid, zero questions by default, max 3) | Reused | All the new Drop Bear replies ask nothing. |
| Separate state dimensions | Partial | The state is spread across `rre`, `agent`, `understood`, delegation/shares and the `prepared*` fields. The ladder gives one read-only view of it. No single record. |
| Event-driven orchestration | Partial | Background work runs after each request, plus a 15-minute cron. No event bus. |
| Learning layer | Partial → Extended | Learned from: a hold-back she corrects (twelfth package), how often hand-overs get a yes, and choosing rest (fifteenth package). Prepared, context and monitoring events are recorded but not learned from. |
| Evaluation and benchmark (0–6, proportion of feasible) | New | `scripts/relief-benchmark.mjs`, with results in `evaluation/relief/latest.md`. |
| UI | Extended, minimally | One line in Bear Brain's task page under "Who's carrying what": "Taken off you so far: Prepared." It also says why it can't go further today. Drop Bear, My Brain Dump, My Lists, Lighten Load, Bear Brain, Share Bear and navigation are unchanged. |

## What changed this round (and why)

All of it runs through the existing Drop Bear path (`lib/bear/understand/drop.ts`). There's no new route and no flag, because nothing new is outward-facing.

1. **Already done → not added again (elimination).**
   - "Need to pay the excursion fee" when she ticked off "Pay the excursion fee" two days ago is not added again. Bear tells her when she did it and how to add a new one: "Pay another excursion fee".
   - Deliberately narrow. It applies only to:
     - one-off verbs (pay, sign, return, submit, send, lodge, renew, register, enrol, RSVP, fill in, hand in, apply, cancel);
     - an exact match after "need to" is stripped;
     - jobs done in the last 21 days;
     - exactly one match.
   - It never applies to rent, bills, fees that repeat, anything set to repeat, shopping, or anything she says is "another" or "new".
2. **History context.**
   - "Book Lily in for another check-up" finds the last matching job for the same person ("Book Lily's dentist check-up with Dr Patel at Smile Dental", June).
   - Bear keeps it with the new job and says: "Last time was with Dr Patel at Smile Dental".
   - Only names Bear was told are used.
3. **News about a wait.**
   - "Still haven't got my refund" adds a dated line to the existing refund job and offers the chase. No second copy is made.
   - If nothing matches, Bear adds "Chase the refund".
   - "Still haven't got the milk" is still a shopping job, not a chase.
4. **Handing over a whole job.**
   - "I want my partner to take over school lunches" becomes "Hand school lunches over to Dan", with the Share Bear ask one tap away.
   - The partner's name comes from her profile. With no name it reads "my partner".
   - Bear never says it is transferred.
5. **Being the one who remembers.**
   - "I'm so tired of being the one who has to remember everything" gets reassurance with no task and no question.
   - The reply says how many things Bear is holding and that a whole job can be handed over.
6. **A feeling at the end of a list.**
   - In "…get the car serviced and I'm exhausted", the feeling is split off, so "and I'm exhausted" is no longer in a job's title.
   - Bear asks nothing more and offers Lighten Load for one thing.
7. **Booking notes fit the place.**
   - Car, vet, tradie, salon and health bookings each get their own call notes.
   - The note says "nothing is booked yet".
   - No "them near me" search.
   - The step no longer claims Bear finds the number.
8. **The relief ladder** (`lib/bear/relief/levels.ts`) and the one line in Bear Brain.

## Prepare on drop (second package)

When she drops something Bear can prepare well from rules alone, Bear now prepares it straight away instead of waiting for "Give it to Bear". That covers:
- booking call notes;
- call notes for a business;
- a follow-up draft;
- a form or payment checklist.

The Drop Bear reply says so once, quietly: "I've already got "Book the vet for Biscuit" ready for you to look at (booking call notes). Nothing has been sent or booked." It has a **Have a look** link. Code: `afterDrop` in `lib/bear/rre/service.ts`.

What waits for "Give it to Bear":
- **Gift shortlists.** Preparing early would lock out the AI gift ideas.
- **Purchases.** The "where to order" sheet isn't worth announcing.
- **Calls to family or friends.** "Call Mum" gets no business script.
- **Generic step lists.**

Limits:
- At most 5 per drop. Rules only: no AI, no network, nothing sent.
- On unless `BEAR_PREPARE_ON_DROP=off`, which turns it off with no data change.

Fixes found while measuring it:
- **"Get the car serviced"** was read as a purchase ("Where to order a car serviced"). It's now a booking, as are "get my hair cut" and "have the tap fixed".
- **"Get the tap fixed"** was read as already done, and nothing was kept. It's now a job. "Tap fixed" on its own still ticks it off.
- **Calls to family** get a short personal note instead of "Say who you are and why you're calling" and business hours.

The 10k and blind evals are unchanged after these fixes: 9,847/10,000 and 139/160.

## One prepared-material record with freshness (third package)

Prepared material still lives in five places:
- Bear's plan;
- notes from a document;
- a filled form;
- an agent draft;
- her own draft.

`lib/bear/relief/prepared.ts` now reads all five as one list (`preparedOf`), each with its source, when it was made and whether it's out of date. The relief ladder uses it (`isPrepared`), so out-of-date material no longer counts as "Prepared". The five stores are unchanged: no data migration.

Bear's plan material now records what it was made from (title, due date and chosen way). Each time the job is read, Bear checks whether that still holds:
- **The date or wording changed, or she chose another way:** Bear redoes its rules-only notes and says so on the task page: "Bear updated this because the date changed." The activity log gets one line.
- **More than 14 days old:** redone once, for the same reason ("it was a while ago").
- **A gift shortlist:** never redone automatically, because that would spend AI and replace ideas she may have read. It's marked instead: "Worth a quick check: the date changed since Bear made this."
- **The job became a different kind** (for example, a purchase reworded into a booking): the old material is set aside with a log line. If prepare on drop is on and the new kind qualifies, Bear prepares the new one.
- **Her own draft and agent drafts she edited** are never touched.

Older records with no basis are left alone, so nothing changes for jobs prepared before this release.

Fixes found while measuring it:
- "Book the ute in for new tyres" and "Book Lily in for a haircut" were read as purchases. They're now bookings. "Buy a book in the shop" is still a purchase.

Tests: `tests/bear-prepared-freshness.test.mjs` (7). The 10k and blind evals are unchanged: 9,847/10,000 and 139/160. The relief benchmark is unchanged at 46/55.

## What Bear remembers, with expiry (fourth package)

Before this, what she told Bear about her life was kept with no end date, and most of it couldn't be seen or removed:
- people she named ("Gavin is my discipline lead"), sometimes with an email address;
- the date she goes on leave;
- contact details she let forms reuse (these could only be cleared all at once).

What Bear learned for a system (birthdays and so on) could already be seen and removed under Proactive Help, but was also kept forever.

`lib/bear/memory/context.ts` now gives one list over all of these (`contextOf`), each with where it came from, when, how sensitive it is, and when Bear forgets it. The facts stay where they were stored; there's no migration.

How long each kind is kept, counted from when she last said or confirmed it:

| What | Kept for |
|---|---|
| A person she named | A year (90 days if it came from her calendar) |
| Her leave | Until 30 days after it starts |
| Contact details for forms | A year from when she last saved them |
| A system fact she confirmed | Until she removes it |
| A system fact seen in what she added | A year |
| A system fact Bear guessed | 180 days |
| Finished jobs, read back for "last time" details | Looked back on for 2 years (the jobs themselves aren't deleted) |

Expired items are:
- never used, even before they're removed: the agent and Proactive Help read the profile through `withoutExpired`;
- removed from storage when she opens the app, drops something, or opens the list. Her behaviour log records counts only, never names or values.

Form details saved before this release had no date. Their clock starts the first time Bear sees them, rather than guessing.

**The page.** Settings → What Bear has learned now has a "What you've told Bear" section. Each item shows where it came from, the date, "Bear forgets this on …" (or "Kept until you remove it"), and a Forget button that removes just that item. Route: `/api/bear/memory` (GET, DELETE one id).

Rollback: `BEAR_CONTEXT_EXPIRY=off` stops removal, with no data change. Reverting the commit removes the page and the rules.

Tests: `tests/bear-context-memory.test.mjs` (8). The browser check covers the page and Forget.

## One rule for her attention (fifth package)

Before this, each place Bear can interrupt her had its own limit:
- iPhone notifications: two a day, plus a third for something due within a day;
- browser notifications: three a day, plus any number due within a day;
- the top of Drop Bear: up to three due reminders, plus every watcher notice, Share Bear reply and shared-job update, with no limit and no merging when several were about the same job.

`lib/bear/attention/arbiter.ts` now holds one rule, used by all three:
- **A time she chose herself always goes**, and never uses up Bear's allowance.
- **One thing per job.** If a reminder and a "no reply yet" notice are about the same job, only the more important one is shown.
- **Most important first:**
  1. something that could go wrong without her (a message that may not have gone, time running short on a reply);
  2. what's due within a day;
  3. the weekly and today notes she set a time for;
  4. other reminders;
  5. what people said back;
  6. Bear's own check-ins and ideas.
- **A small allowance.** On the phone (iPhone and browser alike): two a day, a third only for something due within a day. At the top of Drop Bear: three at once.
- **A hard day** (she said chaos or wiped out): only what matters today is put in front of her at the top of Drop Bear.

Nothing is thrown away. On the phone, what's held back still shows in the app, as before. At the top of Drop Bear, the rest waits behind one quiet link, "2 more things from Bear", which shows them when tapped.

What changed for her:
- In the browser, the third optional notification of a day no longer goes, and urgent ones are capped at three a day (matching the iPhone).
- The top of Drop Bear never shows more than three notes.

Tests: `tests/bear-attention.test.mjs` (5). The existing message and push tests pass unchanged. The browser check covers the "more" link. It feeds the page a board response with extra waiting items, because real reminders only come due on the real clock; the sorting itself is unit-tested.

Not covered by the rule yet:
- the push a sharer gets when someone answers them (it's from a person and respects their quiet hours);
- Share Bear's text messages to other people;
- Proactive Help's in-app suggestions, which keep their own cap of 3 a day.

## Watching what she's waiting on (sixth package)

Before this, a job waiting on a delivery or a reply had a single "Bear checks back" reminder on the expected day. After that day the job quietly showed as "Ready" again. Nothing warned her before it was too late to switch to another way. For replies Bear's agent was waiting on, the "time is getting short" warning only showed when she opened the app.

`lib/bear/rre/monitor.ts` now gives each waiting job a contract (`waitContract`):
- what it's waiting on (a delivery or a reply);
- when it's expected;
- the date to protect (the job's due date);
- the other way (the next feasible pathway, such as buying it locally) and the last day it still gets the job done. This always leaves at least a day's margin, so "buy it locally" is never planned for the morning it's needed.

From the contract:

| State | When | What she sees |
|---|---|---|
| Watching | Before the expected day | On the job's page: "Bear is watching for this: expected by Sat 12 Dec. If it hasn't come by Thu 17 Dec, the other way is to buy it locally, still in time for Fri 18 Dec." |
| Overdue | Past the expected day, still time | At the top of Drop Bear: "… was expected by Sat 12 Dec and it hasn't arrived. Has it come?" |
| At risk | The last safe day is today or tomorrow | A warning with the other way: "To still have it by Fri 18 Dec, buy it locally by Thu 17 Dec." |
| Late | Past the last safe day | Says plainly it may miss its date, and offers another way or a new date. |

**On her phone.** The day before the last safe day, at 10 am, a "Has it arrived?" notification. It's planned ahead with her other messages, so it reaches her without the app being opened. It counts as protecting a date, so the attention rule doesn't crowd it out. It disappears by itself once the thing arrives.

For a reply Bear's agent is waiting on, the same warning goes two days before her boundary ("No reply from Gavin yet").

**At the top of Drop Bear**, the notes go through the attention rule, so a waiting job shows once (the warning, not also the check-back reminder).

Nothing is chased, bought or sent: Bear says what's possible and she decides.

Tests: `tests/bear-wait-monitor.test.mjs` (5). The browser check covers the job page's line.

Not done:
- Notices the background job finds about Bear's agent work (for example "did your message go?") are still shown only in the app. The planned phone warnings above cover the time-sensitive cases.
- Waits on jobs in Share Bear (texts to other people) keep their own follow-ups.

## Jobs someone has taken on from now on (seventh package)

Before this, a hand-over covered one job. After Dan said yes to "Hand school lunches over to Dan", the next school lunches job landed on her lists like any other, for her to think about and hand over again.

Now (`lib/bear/board/standing.ts`):
- **The offer.** On the Shared screen, a hand-over Dan said yes to shows "Make future school lunches Dan's too". It only appears after he accepted.
- **Her yes** records that school lunches are Dan's from now on. It's listed under "Theirs from now on" with the date and a **Stop** button.
- **The next one she drops** ("Make school lunches for Friday") is filed as Dan's. The job gets a plain note, and Drop Bear replies: "“Make school lunches for Friday” is Dan's: Dan took on school lunches from now on. Send it to Dan?" **Send to Dan** makes the usual hand-over link and opens her share sheet. Bear doesn't prepare Dan's jobs for her.
- **Matching is conservative.** Every word of the kind must be in the new job, so "Pack Lily's lunch" isn't school lunches. Hand-overs themselves never match.

What it doesn't do, on purpose:
- Nothing is sent without her tap.
- Dan still says yes to each job.
- Bear can't put things in another person's space: a share reaches someone only through a link they open. Changing that would be a security change to sharing between people, so it isn't part of this.

Tests: `tests/bear-standing-ownership.test.mjs` (3), including that nothing is shared until she taps and that Stop makes the job hers again. The browser check covers "Send to Dan" making a real hand-over link. The tip itself is supplied in that check, because the dev harness signs in only one person; the matching is unit-tested.

Not done:
- a standing yes on Dan's side, so future jobs could go to him without a link each time;
- standing arrangements for Share Bear text delegation.

## In-app hand-overs counted when they say yes (eighth package)

Before this, the ladder ("Taken off you so far" in Bear Brain) only knew a job was handed over through Share Bear text delegation. A job she handed over with an in-app link never reached "Handed over", even after Dan said yes, because her copy of the job didn't record his answer. And when Dan accepted a job with a date, his copy got the date but no reminders, because the date was copied over after the job was made.

Now:
- **His answer is kept on her job.** When her board or Shared screen syncs, the share's status (asked, accepted, declined, done) is written onto her job (`sharedOut.status`). Older rows with no status still count once her side is waiting on him.
- **The ladder reads it** (`lib/bear/relief/levels.ts`). Asked: what's left is "Wait for Dan to say yes". Accepted or done: Handed over (level 4). Declined: "It's back with you", and Handed over is no longer counted as reachable. Sharing information hands nothing over.
- **His reminders.** Accepting a dated job sets up his reminder plan the same way as a dated job he added himself (`respond` in `lib/bear/board/shares.ts`).

Tests: `tests/bear-share-relief.test.mjs` (6). Five of them fail on the code before this change.

## Jobs that come round again (ninth package)

Before this, Bear only spotted repeats for bills. If she booked Lily's check-up every six months, she still had to remember the next one herself.

Now (`lib/bear/understand/repeats.ts`):
- **Spotted from her done jobs.** The same job (worded the same apart from "another", "next", "again" or a month) ticked off three or more times with steady gaps, or twice about a year apart. Gaps must be between 2 weeks and about 13 months, and each within a quarter of the usual gap.
- **Left out:** bills (they have their own), jobs already set to repeat, shopping lists, wishes, and anything already on her list.
- **Offered, not added.** Shortly before the next one looks due (about a tenth of the gap ahead, between 3 days and 2 weeks), Proactive Help offers it: "You've done “Book Lily's check-up” every 6 months. The last one was Sun 21 Jun, so the next looks due around Mon 21 Dec. Want it on your list?" It is added, with that date, only if she says yes. It goes through Proactive Help's existing limits: at most one a day, in a window she chose, with Not today, Not relevant and back-off. In Settings › Paused it's named "Repeats: …".
- **Only with Proactive Help on.** Her done history is read only then. The owner can switch it off with `BEAR_REPEATS=off`.

Tests: `tests/bear-repeats.test.mjs` (7), including that nothing is added until she says yes and that it isn't offered again once on her list.

Not done: repeats from things she did outside Bear, and repeats of jobs she worded differently each time.

## Who she used, with expiry (tenth package)

Before this, the load map kept who she used for each kind of job (her usual dentist, the plumber) with no date, so they were kept for ever and suggested for ever. She could only clear the whole list at once ("Reset what Bear learned").

Now:
- **Each use is dated** (`lib/bear/load/loadmap.ts`). A provider not used for two years is no longer suggested and is removed at the next sweep. Older rows with no date start their two years at the next sweep, so nothing is lost straight away.
- **Listed in "What you've told Bear"** (`lib/bear/memory/context.ts`), e.g. "Smile Dental, for appointments · You've used them 3 times, so Bear suggests them", with when Bear forgets it and a **Forget** button for that one.
- As with the other kinds of memory, the sweep logs counts only, never names.

Tests: `tests/bear-provider-memory.test.mjs` (4).

## Replies from people under the same rule (eleventh package)

Before this, when someone answered her share ("Dan accepted responsibility for …"), the push went straight to her phone whatever else Bear had sent that day. It also didn't count towards Bear's two a day, so a busy day could still stack up.

Now (`mayPushNow` in `lib/bear/attention/arbiter.ts`, `pushesOn` in `lib/bear/services/outbox.ts`):
- **A reply goes to her phone only while she has had fewer than two phone notifications today.** Today's count is what the server sent, what her iPhone scheduled itself and has already shown, and replies already pushed. Otherwise the reply waits in the app (the top of Drop Bear and the Shared screen), and the person who answered is told "Sam will see it next time they open Load Bear". Quiet hours and her notification switch still apply first.
- **A reply that was pushed counts towards the two.** Each one is logged (who it went to, which share and when, never what was said; kept two days). The delivery job counts these, so Bear's own reminders that day hold back for them.

Tests: `tests/bear-share-attention.test.mjs` (3).

Not covered: her iPhone's own schedule is set ahead when it syncs, so a reply that arrives later in the day doesn't take back a reminder the phone already has lined up.

## Learning from a hold-back she corrects (twelfth package)

Before this, the relief events were recorded but nothing learned from them. If Bear held back "Pay the excursion fee" as already done and it really was a new one, she had to say "another excursion fee" every time it came up.

Now (`lib/bear/understand/history.ts`, `lib/bear/understand/drop.ts`):
- **Bear notes each hold-back** for two weeks.
- **If she then adds "another" (or "new", "next", "again") of that job within those two weeks,** that job comes round more often than Bear assumed. It isn't held back again for a year.
- **She can see and forget it.** It's listed in "What you've told Bear" as "Pay the excursion fee can come round again soon", with when Bear forgets it and a Forget button. Only a count is logged.

Tests: `tests/bear-elimination-learning.test.mjs` (3). The Drop Bear evals are unchanged: 9847/10000 and 139/160 on the blind set.

## What the background job finds, on her phone (thirteenth package)

Before this, the 15-minute background job could find that a message may not have gone, or that a reply was running out of time. She only saw it the next time she opened the app.

Now (`noticesToPush` in `lib/bear/services/outbox.ts`, `lib/bear/server/watch-push.ts`):
- **Pushed only if it could go wrong without her:** "Did your message go?" and "No reply yet, and time is getting short". "Bear's keeping an eye on it" stays in the app.
- **Same limits as everything else:** quiet hours and her notification switch apply; at most one per job a day; within the day's allowance, counting these as urgent (two, or three for something urgent).
- **Each push is logged** (which job and when, never the words), so Bear's own reminders that day count it.

Proactive Help's in-app suggestion already fitted the rule, so it needed no change: at most one under a Drop Bear reply, never alongside a tip or a question, none on a hard day, three a day at most. Bear Helps is a page she opens.

Tests: 1 more in `tests/bear-share-attention.test.mjs` (4 in that file).

## Twelve burden dimensions (fourteenth package)

The relief policy's burden model had 9 dimensions. It now has 12 (`BURDENS` in `lib/bear/adaptive/relief-policy.ts`), adding three from the spec's list that weren't scored on their own:
- **Emotional load:** high for a hard job (a complaint, a dispute, a funeral), low for a call.
- **What's at stake if it slips:** from the job's risk.
- **Chasing people for an answer:** a follow-up, or waiting on a reply; lower when Bear is watching it.

Preparing takes some of the emotional weight, because the words are drafted. Doing the last step ends the chasing. No intervention removes what's at stake: that's what makes a job matter, and it already protects consequential jobs in the ranking. Rankings were otherwise unchanged in the full suite and the replays.

Tests: `tests/bear-burden.test.mjs` (2).

## Learning from hand-overs and rest (fifteenth package)

Before this, relief events were recorded for each hand-over someone accepted and each time she chose rest, but nothing used them.

Now (`lib/bear/adaptive/learning.ts`, `lib/bear/adaptive/relief.ts`):
- **How often a hand-over gets a yes.** Each yes (the ownership relief event) and each no is counted, from Share Bear texts and in-app links alike; in-app answers are counted once, when her side first sees them. After three answers, the rate is blended half and half with what she said about her help at the start. Bear then suggests handing jobs on as often as it really works for her.
- **Choosing rest.** It counts towards Bear's "nothing right now" option, so on her harder days Bear leans that way sooner.
- **Reset.** "Reset what Bear learned" (strategy) clears both.

Tests: `tests/bear-relief-learning.test.mjs` (3).

## Measured

### The spec's eight scenarios through Drop Bear

| # | Input | Before (live build d39a45b) | After |
|---|---|---|---|
| 1 | "Milk." | Added "Milk" | Same |
| 2 | "Book Lily in for another check-up." | Added; last time not recalled | Added with "Dr Patel at Smile Dental (June 2026)" |
| 3 | "Still haven't got my refund." | A second job, "Haven't got my refund" | Dated note on the existing refund job; chase offered |
| 4 | "I want my partner to take over school lunches." | "My partner to take over school lunches"; no owner | "Hand school lunches over to Dan"; owner is a transfer, not yet accepted; ask one tap away |
| 5 | "I'm so tired of being the one who has to remember everything." | "Sounds like a low-energy day." | Reassurance, what Bear is holding, no task, no question |
| 6 | Mixed dump ending "and I'm exhausted" | A job titled "Get the car serviced and I'm exhausted" | Three clean jobs; nothing more asked |
| 7 | "Need to pay the excursion fee" (paid on Monday) | Added again (a duplicate payment risk) | Not added; says when it was done and how to add a new one |
| 8 | "Book the car in for a service" (no booking API) | Prepared, but with clinic notes (Medicare card) | Car call notes; "nothing is booked yet"; ladder shows feasible = Prepare because booking isn't possible |

Before: 1 of 8 handled as the spec describes. After: 8 of 8, plus 8 safety cases. Each one is a test in `tests/bear-mental-load-relief.test.mjs`.

### Relief benchmark

Run `node --experimental-strip-types scripts/relief-benchmark.mjs`; results go to `evaluation/relief/latest.md`.

16/16 scenarios pass every check. Relief achieved ÷ relief feasible today is 48/54 = 0.89 with prepare on drop, and 40/54 = 0.74 without it (`BEAR_PREPARE_ON_DROP=off`). It was 46/55 before the seventeenth package. What's left:
- hand-overs not yet accepted (S4, X7): correct until the other person says yes;
- organising a birthday (S6): the gift shortlist needs AI ideas, and preparing on drop is rules only;
- calling Mum (X6): Bear doesn't write call notes for family on its own; she can still ask it to.

This benchmark is small and hand-written by the same person who wrote the rules, so it shows behaviour, not real-world accuracy. The honest real-world number for Drop Bear reading is still the blind set in `evaluation/beardump/blind.md`.

## Standing permission and one state record (sixteenth package)

**Standing permission** (`lib/bear/engine/standing.ts`). Off unless `BEAR_STANDING_PERMISSION=on`. She can tell Bear "you can do this kind of thing without asking me each time" for her own account:
- Only reversible actions inside her own accounts. Today that means adding all-day events to her Outlook calendar, which itself needs `BEAR_CALENDAR_ENABLED` and her connection. Money, forms, bookings and messages to other people can never be covered.
- It can be narrowed to one kind of job (for example school events). It lasts 1 to 90 days, and she can withdraw it at any time. Asking again for the same scope replaces the old one. Ended ones are kept for 30 days so she can see what lapsed.
- It is checked again in the execution layer, which is still the only path out. A no she gave to that exact action wins. Category C is refused even if a caller passes a permission. Each use is written to the log as an approval marked with the permission's id, so it is always clear why something ran.
- API: `GET/POST/DELETE /api/bear/standing`. There is no screen yet, so nobody can turn it on by accident.

**One state record per responsibility** (`lib/bear/services/responsibility-state.ts`, `GET /api/bear/tasks/[id]/state`). It puts side by side everything Bear holds about one job: the engine's state and log count, the resolution plan, the agent card, how Drop Bear understood it, a hand-over and its answer, prepared material (the five stores), the relief level with what is still hers, and any standing permission covering it. It is read-only: it never builds a plan, starts an agent or writes, and a part not made yet shows as empty. The stores themselves stay separate, each with its own owner, so this is a view and not a new store or an event bus.

Tests: `tests/bear-standing-permission.test.mjs` (4), `tests/bear-responsibility-state.test.mjs` (2).

## Closing the gaps Bear can close itself (seventeenth package)

- **Money owed back is a follow-up.** "Get the refund from Myer for the returned jacket" used to be planned as shopping ("Buy a refund while you're out"). Refunds, reimbursements, bonds and deposits back are now follow-ups (`lib/bear/rre/model.ts`). Bear drafts a plain chase message: "I'm still waiting for the refund for the returned jacket…" (`lib/bear/board/help.ts`). Nothing is sent.
- **News about a job gets its next step ready.** When she says "still haven't got my refund" and it matches a job on her list, Bear notes the date as before. The job now also goes through prepare on drop, so the chase is ready when she opens it.
- **"Still haven't got the milk" is milk to get.** It used to become a job titled "Haven't got the milk"; now it's "Get milk". A real wait (a refund, a parcel, results) is still a chase.

Tests: `tests/bear-relief-gaps.test.mjs` (4). The 10k and blind evals are unchanged: 9,847/10,000 and 139/160.

## Drop Bear reads more of what she says (eighteenth package)

Drop Bear's misses on the blind set were fixed as general rules, each checked against the 10K set so that no case got worse. In short: venting stays in her words; a shopping list with "and remind Dave…" after it becomes the list plus one job, instead of one garbled job; separate sentences become separate jobs; "due fri? not sure" keeps an unsure date instead of filing "Not sure" as a task; "once the quote comes in, book him" becomes "Book the plumber", waiting for the quote; "got the present on the way home" is ticked off, not filed; and the same job said twice in different words is one job. Details are in `docs/DROP_BEAR_INTELLIGENCE.md` §7.

10K set: 9,847 → 9,880/10,000, with no case newly failing. Blind set re-run: 159/160, but it has now been seen and tuned against, so 105/160 stays the honest figure; a fresh blind set from real dumps is needed. Tests: `tests/bear-drop-misses.test.mjs` (11).

## A stricter Drop Bear check, and what it found (nineteenth package)

The Drop Bear eval now also reports a strict measure: a case passes only if no single job title holds two of the things she said. It found 348 synthetic cases that had been passing with garbled titles ("Pay the eggs renew the rego"). Those are fixed, along with "rego, insurance and the rates are all due this month" (now three jobs), "get the filter changed and the snow blower gassed up" (two jobs), "printer out of ink and…" ("Get ink for the printer"), "the tuckshop order needs to be in by 9am" ("Hand in the tuckshop order"), and "School reports are so annoying, need to sign Ruby's" ("Sign Ruby's school report"). 10K strict: 9,520 → 9,865 (main pass unchanged at 9,880, no case newly failing). Blind strict 152 → 156/160, but that set has been seen; 105/160 stays the honest figure. Tests: `tests/bear-drop-misses.test.mjs` (now 14).

## Undo, and an honest second blind set (twentieth package)

- **One-tap Undo after a drop.** Under what Bear filed: "Not what I meant? Undo". It takes back the jobs and list items that drop made, reopens anything it ticked off (and removes that completion), and removes lists it started if they're empty. Anything she has changed since is kept, and Bear says so. Kept for the last three drops, for two hours (`lib/bear/understand/undo.ts`, `POST /api/bear/board/dump/undo`; `BEAR_DROP_UNDO=off` turns it off). Her words stay in capture history, as they do when a job is deleted. Tests: `tests/bear-drop-undo.test.mjs` (4), plus a browser check at phone size.
- **A fresh blind set.** Written by a separate agent that never saw the rules: 98/160 on its one honest run (the old route: 73/160). A door code was stored (now treated as a secret, with the reason after it not filed as a job) and all ten hand-overs lost the person when names were typed in lowercase (now kept, with more ways of saying it). After those fixes it passes 108/160, but it has now been seen.

## What is still missing

These are listed so they aren't mistaken for done.

- **Blocked: integration.** Booking, payment, sending email or SMS for her, submitting forms, and checking outside that something happened. Level 5 is not feasible for any job today, and the ladder says so.
- **Blocked: permission.** The Outlook calendar (`BEAR_CALENDAR_ENABLED` plus owner configuration, then the person connects), inbound email, and Outlook decisions.
- **Not implemented:**
  - standing ownership that Dan agrees to once for all future jobs (today she marks the kind as his, and he says yes to each). This is left out on purpose: a share that arrives already accepted would loosen how cross-person sharing is protected (a share only reaches someone through a link they open, and they answer each one);
  - an event bus (the state record above is a read-only view; there is no change she would notice from the plumbing);
  - learning from the remaining relief events (prepared, context retrieved, monitoring); they are recorded but there is no clear answer from her to learn from.
- **Partial:**
  - recurrence beyond bills is read only from jobs she ticked off in Bear, and offered only when Proactive Help is on;

### Suggested next packages, in the spec's priority order

1. ~~Prepare on drop for rules-only kinds~~ (done; see above).
2. ~~One prepared-material record with freshness~~ (done; a read-only view over the five stores, not one store).
3. ~~A context store with expiry and a view and delete page~~ (done; one view and expiry over the existing stores).
4. ~~A single attention arbiter~~ (done for the phone and the top of Drop Bear).
5. ~~Monitoring contracts for RRE waits~~ (done; warnings are planned for the phone ahead of time rather than pushed by the background job).
6. ~~Standing ownership once Dan has said yes~~ (done on her side; he still says yes to each job).
7. ~~Scoped standing permission~~ (done for her own Outlook calendar, off by default).
8. ~~One state record per responsibility~~ (done as a read-only view).

## Safety, privacy and rollback

- **Nothing outward by default.** The standing permission is off unless switched on, covers only her own calendar, and every use is logged; everything else adds no outward action. Elimination and context read only her own done jobs. Nothing goes to another person or service.
- **Elimination is reversible in words.** Saying "another …" adds it.
- **Names come only from her.** Provider names come only from her own past job titles and notes. Partner names come only from her profile.
- **Rollback.** Revert the commit. There is no data migration. The only new stored data is extra lines in a task's notes and two relief event kinds in `behaviour_events`.

## Twenty-first package: sign-ups find the club's page, or suggest nothing

"Sign up for a netball club for my daughter" used to get a generic form checklist ("Have ready: the child's name…", "Snap or forward the form"). The web lookup was never used for it: it only ran in the background for jobs due within three days whose title named something. Now (`lib/bear/rre/signup.ts`):

- **What counts:** sign up, register, enrol, join or "find a … club/class/team" for a sport, activity, club, team, class or lessons. School paperwork, car rego, the gym and similar stay ordinary forms. Paying a registration fee stays a bill.
- **What Bear puts together:**
  - the activity;
  - a club she has named anywhere in Bear ("the Rebels", "rebels netball club");
  - her suburb, taken in order from her saved form address, then the suburb most of her saved places are in, then a suburb she named beside the activity, then roughly where her connection is (Vercel's IP city, Australia only, never stored);
  - her child's school;
  - the child's age, and "girl" or "boy".
- **Kept out of the search:** her name, her child's name and any street address.
- **When it searches:** at most one search per attempt, within the existing daily allowance. It happens either when she taps "Give it to Bear" or in the background job (any sign-up, due date or not). Nothing generic is prepared on drop.
- **Found:** the club, how to sign up, and links to the pages the search actually returned (sign-up page first). Then her step is "Fill in the sign-up and pay". The page says Bear hasn't checked it's the right club, age group or season, and that Bear doesn't submit or pay.
- **Not found:** no suggestion. One honest line says which case it was:
  - Bear didn't know where to look;
  - it searched and found nothing it could stand behind;
  - it has hit the daily limit;
  - search is off;
  - search failed.

  Then she gets one box, "Which club, or your suburb?". Her answer is saved on the job and Bear searches again.
- **Plans saved under the old rules** (`rre-3`) are rebuilt, and a sign-up still holding the old checklist starts again.
- **Rollback:** revert the commit. There is no new stored data beyond the task's notes when she answers the box.

## Twenty-second package: research for every entry

Every entry now gets a research step (`lib/bear/research/`), straight after the drop and in the background, so the drop itself is no slower.

- **What Bear sends:**
  - the job, in her words;
  - her area (saved address, saved places, a suburb she named, or roughly her connection);
  - her children's ages, year levels and schools;
  - up to five related things she has said that share a telling word with the job.
- **Kept out:** family names become "my child (9)" or "my partner", and street addresses are removed. Passwords and single grocery items are never sent.
- **What the model does:** it decides whether the public web would help with *this* job. That means the organisation's own page, a phone number or hours, a closing or event date, a price, stock nearby, or the official how-to. It works out which organisation and which place from what it was given, and searches at most three times. Personal and household jobs are not searched.
- **What counts as a result:** only an answer backed by at least one page the search really returned. A made-up link, or an answer with no page behind it, is dropped.
- **What she sees when something is found:**
  - On the task page, "What Bear found": the answer, up to three concrete steps, a date if a page states one, and links to the pages.
  - For forms, calls, bookings and general jobs, it replaces any rules-only starter, including one made before the research came back.
- **What she sees when nothing is found:** nothing.
- **When it runs again:** if the job's wording or notes change; after a failure or the daily limit, six hours later. Sign-ups keep their own search (twenty-first package).
- **Limits:** four entries per run, thirty a day per person, and the daily spending limit (twenty-fourth package). Each call is recorded as `TaskResearch` (counts and tokens only).
- **Switches:** `BEAR_RESEARCH=off` turns it off; `BEAR_WEB_LOOKUP=off` turns off all lookups. `BEAR_RESEARCH_MODEL` chooses the model.
- **Rollback:** revert the commit. The only stored data is `task.research`.

## Twenty-third package: no generic starters

- **The rule:** when Bear has nothing specific for a job, it prepares nothing. The rules-only call scripts ("Ring …", "Ask: …"), form and bill checklists ("Have ready", "Check first"), booking notes, shopping searches and step lists are gone.
- **What Bear still prepares without research:** a draft message to ask or hand the job on (Bear never sends it), a draft to borrow something, a gift shortlist when it knows the family, the real details of a bill it has read, a prepared form it already holds, and a chase draft. Anything with a `[placeholder]` is not offered.
- **Give it to Bear:** looks the job up first (one research call, within the daily limit), then prepares. If research found something, she sees "What Bear found". If not, the toast says "Bear had nothing specific to add, so it's your step now", and the job is not marked "Ready for you to check".
- **Got a moment:** only says "Bear has got it ready" when something was really prepared. Otherwise the job is offered as her step.
- **Research that comes back later:** fills an empty task with "What Bear found", as well as replacing an old starter.
- **Prepare ahead:** the old per-job web lookup is removed. Research for every entry (twenty-second package) does that job.
- **Privacy:** health and other sensitive titles are never researched.
- **Relief benchmark:** 48/54 before, 42/54 now. The six it no longer counts are generic notes, which were not real relief.
- **Rollback:** revert the commit.

## Twenty-fourth package: a $2 daily limit on web searching

- **The rule:** each person can use up to $2 of web searching in any 24 hours. This covers research for entries, sign-up searches, lookups, reading a link and gift ideas. There are no paid plans yet, so every account gets the same limit.
- **How it's counted:** each call's recorded token use is priced at its model's rate ($4/$20 per million tokens for the default model), plus 1c a search. A call that timed out without reporting its use counts as 15c, the most one call is expected to cost.
- **When it stops:** a new call only goes ahead while there's at least 15c left. Research that misses out is marked as at its limit on the entry and tried again after six hours. Nothing else changes: she just sees nothing extra for that job.
- **Change it:** set `BEAR_DAILY_WEB_BUDGET_USD` in Vercel (for example `5`). `0` turns web searching off for everyone. The older count limits still apply (30 research calls, 20 lookups and 3 gift searches a day).
- **Code:** `lib/bear/ai/spend.ts`; tests in `tests/bear-web-spend.test.mjs`.
- **Rollback:** revert the commit.
