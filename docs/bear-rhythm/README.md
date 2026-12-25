# Bear Rhythm

Background intelligence that recognises the household responsibilities that keep coming round, and the routines they are
already done in. It has no new page and asks for no setup. Whatever it offers is one tap to accept and one tap to wave away.
It is all rules: no generative AI, no embeddings, no external AI service.

Code: `lib/bear/rhythm/`. Tests: `tests/bear-rhythm-engine.test.mjs`, `tests/rhythm/cases.mjs`. Results: [results.md](results.md).

## 1. Audit: what was already there, and what Rhythm reuses

| Existing | What it does | Bear Rhythm |
|---|---|---|
| `understand/rhythm.ts` | Reads repeats from her own words ("bins every Tuesday") | Kept. Rhythm never asks about a job she has already said repeats |
| `understand/repeats.ts` | Repeats from history (3 steady gaps) for opportunities and messages | Kept. Rhythm's detector is separate because it works per responsibility, not per title |
| `understand/history.ts` `doneHistory` | Finished jobs with when they were finished | Reused as Rhythm's only input |
| Routines fold in Bear Brain (`routines.ts`, `routine-chips.ts`) | Jobs that repeat by date | Extended: Rhythm's routines (things done on the same occasion) sit in the same fold |
| `understand/drop-asks.ts` (Drop Bear "does this come round?", master lists) | Word rules | Kept for rollback. With Rhythm on, the repeat question comes from Rhythm and the master-list offer only appears when Rhythm asked nothing |
| `services/when.ts` `applyWhen`, `/api/bear/tasks/{id}/repeat` | Makes a job repeat | Reused: accepting a repeat goes through the same path as before |
| `systems/*` (144 systems, `suggestFor`) | Proactive system ideas, 3/day | Kept. At most one idea per drop: when Rhythm asks, no system idea is shown beside it |
| Profile `dayMode` | "Wiped" or "chaos" day | Reused: no Rhythm suggestions on those days |
| Share Bear standing arrangements | Someone takes on a kind of job | Untouched. The leverage ideas name it, behind a flag that is off |

**Conflicts found and resolved**
- Drop Bear could show two questions after one drop (repeat and master list). The brief says one per capture, so now it shows one.
- The supplied seed CSV carried Windows line endings into the routine labels ("Admin batch\r"). These were stripped. Nothing else in the seed was changed.
- Cancellation suppression would have silenced "cancel subscriptions" and "cancel the appointment", where the cancellation is itself the job. Those two are exempt.
- Petrol, milk and other depletion needs are never offered as fixed repeats. They are needs met on a trip, not weekly purchases.

## 2. How it works

```
her finished jobs ──► occurrences (one per responsibility per local day)
                         │
                         ├──► recurrence: median gap, MAD, weekday/time agreement, months
                         └──► routines: same-day baskets → support, confidence (both ways), lift → core / usual / sometimes
a new drop ──► match (library, rules, abstains) ──► one question at most, if the limits allow
```

**Matching** (`match.ts`). Evidence, strongest first:

| Evidence | Score |
|---|---|
| Whole task is the canonical name | 100 |
| Whole task is an alternative phrase | 95 |
| A wording she confirmed | 90 |
| Phrase inside the task (longer scores higher) | 70–90 |
| Required keyword combination | 60–70 |
| Any of the above after a one-letter typo fix | −15 |

Below 60 means no match. If two different responsibilities score within 8 of each other, Bear abstains. These are rule
scores, not probabilities. The normaliser handles case, punctuation, Australian terms and shorthand (appt, tmrw, arvo,
chemist, servo, rego, woolies), lead-ins ("need to", "remind me to"), plurals, and names ("Lily's", "for Max", which are
kept aside rather than matched). It also detects negation ("don't need", "skip … this week") and cancellation, and splits
compound entries ("milk and petrol") into separate parts without merging them. A task Bear can't place works exactly as
before.

**Recurrence** (`history.ts`). Needs 3 or more distinct days. It is steady if the median absolute deviation of the gaps is at
most max(1 day, 25% of the median). An irregular responsibility still counts as recurring, but no next date is guessed. A
weekday or time of day is reported only when 70% or more of occurrences agree. Time zone and daylight saving come from
`Intl` in her own zone.

**Routines** (`history.ts`). Each active day is a basket of what she finished that day. A routine needs:
- an anchor done with something else on 3 or more days;
- members that go with the anchor both ways (min(confidence a→b, b→a)): core at 80% or more, usual at 50–80%;
- "sometimes" members: on 2 or more of the anchor's days and mostly only then;
- lift above 1.

Things done on most calendar days (dishes, walking the dog) are never routine members. Preparation is a preparatory job done
1–2 days before on half or more of the routine's days. Names come from the weekday, time of day and what it is ("Saturday
morning errands"). Completion times are not proof that things were done together, so the copy says "often".

**Opportunity.** A routine's next opportunity is its usual weekday. Bear never claims a shop is quiet, uses no location, and
shows nothing as "overdue" because of Rhythm. A routine she hasn't done for 8 weeks is shown as resting, with no prompt.

## 3. What she sees

- **Drop Bear**, after a drop, at most one of:
  - "Part of your usual **Saturday morning errands**? With Groceries." [Add to routine] [Just this once] · Don't ask again
  - "You've done this about every fortnight (5 times). Make **Mow the lawn** repeat?" [Every fortnight] [Every week] … [Just once] · Don't ask again
  - "Does **Restock stimulant medication** come round regularly?" (from the library, when there's no history)
  - the existing master-list offer, only when none of the above applies
- **Bear Brain → Routines:**
  - her routines: when they usually happen, the next opportunity, what's usually in them, what's on her list for them now;
    Pause, Remove;
  - now and then one Bear noticed: "Bear noticed on Saturday mornings you often do Groceries and Refuel car together
    (12 times). Sometimes Prescription collection too. Keep it as **Saturday morning errands**?" [Keep it] [Not now] ·
    Don't suggest this;
  - "Stop Bear suggesting routines" turns it all off; her routines stay.

## 4. Limits ([limits.md](limits.md))

These are proposed starting defaults, not validated settings:
- one Rhythm suggestion per drop, and two a day;
- "Not now" or "Just once" rests a suggestion for 30 days; "Don't ask again" means never;
- a suggestion she turned down only returns with 2 or more new occurrences since;
- none on a wiped or chaotic day, and none when she has switched it off.

## 5. Flags and rollback

| Flag | Default | Off means |
|---|---|---|
| `BEAR_RHYTHM_ENGINE` | on | Drop Bear goes back to the earlier word rules (`drop-asks.ts`, both questions as before); Bear Brain shows no Rhythm routines |
| `BEAR_RHYTHM_ROUTINES` | on | No routine discovery or routine questions; repeat questions still come from Rhythm |
| `BEAR_RHYTHM_LEVERAGE` | **off** | Higher-leverage ideas (deliveries, direct debits, handing it over) are data only and never shown |

To roll back, set `BEAR_RHYTHM_ENGINE=off` in Vercel and redeploy. No data needs undoing: routines she kept stay on her
profile, unused, and `routineId` on a task is ignored.

## 6. Migration

None needed. Profiles and tasks are stored as JSON (`body`), so the new optional fields (`profile.rhythm`, `task.routineId`)
need no schema change and are absent for everyone until used. The behaviour event type `rhythm` goes in a text column with
no constraint. Older clients ignore the new `asks.rhythm` field.

## 7. Phases

1. Library, matcher, recurrence, routine discovery, limits, the Drop Bear question and the Bear Brain routines. **Done (this
   release).**
2. Routine anatomy she can edit (rename in the app, owner, purpose, reusable resources). The API takes rename now; there is
   no UI yet.
3. Preparation hints before a routine's day ("meal plan before Saturday's shop") as a quiet line in Got a Moment.
4. Share Bear: offer a routine's jobs to someone as a standing arrangement (consensual, through the existing flow).
5. Higher-leverage ideas (`BEAR_RHYTHM_LEVERAGE`), once routine discovery has real-world evidence behind it.

## 8. Limitations (honest)

- All results are on synthetic data. The generated phrasings reuse the library's own vocabulary, so the 99–100% figures are
  an upper bound, not real-world accuracy. Real validation needs consented use, which hasn't happened.
- A job Bear can't name is invisible to routine discovery. Discovery only works across the 144 responsibilities and wordings
  she has confirmed.
- Vehicle and pet names aren't known. "Service the Corolla" isn't recognised as a car service.
- Completion time is used as a stand-in for when something was done. Someone who ticks things off in a batch later will
  look as if they did them together.
- A 90-day (quarterly) repeat can't be offered, because the app's repeats are day / weekday / week / fortnight / month / year.
- Seasonal and event-based recurrence (Christmas, school terms, rego month) is detected and kept, but not yet used to time
  anything.
- The leverage ideas are curated per domain and are generic. They are not verified providers and are off by default.
