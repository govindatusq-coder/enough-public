# Cognitive Capacity Engine

This document covers what was built, what is switched on, what is only scaffolded, and what still needs to happen before any of it is used for research or money claims.

**Status in one line:** Phase 1 and the Phase 2 pairing and feedback are live and optional. The work and time items, money estimates, research mode, calibrated prediction and employer reporting are built but **switched off**. None of the instruments is validated.

## 1. Repository inspection (what was reused)

| Needed | Already there | Decision |
|---|---|---|
| Onboarding sequence | `components/bear/days-flow.tsx`: welcome → AI consent → country/comms → work → people → Proactive Help taps → lists | One optional screen was added after the Proactive Help taps and before the lists summary and first Drop Bear. |
| Event storage | `bear_behaviour_events`: owner-only RLS, free-text `type`, JSON `body`, already included in export and delete-my-data | Answers and prompt marks are stored as `type='capacity'`. **No new table and no migration.** |
| Intervention log | Relief events (`lib/bear/adaptive/relief.ts`), each with a source and a verification level | Reused as the intervention log, mapped to features, mechanisms and stages. |
| Consent and research | Study module (`lib/bear/study`): code plus consent, leave-and-delete, pseudonymised export | Reused. Research-scoped headspace answers join the existing export and withdrawal. |
| Preferences, quiet hours | Profile JSON; `notification.quietStartMinute/EndMinute` | `profile.measure` added (enabled, hideScores, startedAt). Her own quiet hours are reused. |
| Feature flags | `lib/bear/flags.ts` | Six flags added (§9). |
| Owner analytics | `/bear/owner` → `/api/bear/proactive/summary` (owner key) | A "Headspace questions" section was added. |
| Paid work | Onboarding work answer `loadMap.workPattern.type` | WPI-1 is offered only when she said full-time, part-time or shifts. It is never inferred. |

Equivalents of the spec's logical entities:
- `instrument_definitions`: the code in `lib/bear/capacity/instruments.ts` (versioned).
- `cognitive_assessments` and `productivity_assessments`: capacity events with `kind:'assessment'`.
- `intervention_events`: relief events.
- `recovery_pairs`: computed on read (`pairUp`), not stored, so a rule change never leaves stale pairs.
- `economic_estimates`: capacity events with `kind:'estimate'`.
- `measurement_preferences`: `profile.measure`.
- Prompt history: capacity events with `kind:'mark'`.

## 2. Files

**New**
- `lib/bear/capacity/instruments.ts`: CCI-3, CCI-1, WPI-1 and ATI-1 wording, versions and scoring.
- `lib/bear/capacity/policy.ts`: the Measurement Policy Engine.
- `lib/bear/capacity/recovery.ts`: CCRI pairing and Outcome Attribution.
- `lib/bear/capacity/economics.ts`: the Economic Impact Engine.
- `lib/bear/capacity/registry.ts`: the model registry (empty on purpose).
- `lib/bear/capacity/employer.ts`: the aggregate-only employer guard (off).
- `lib/bear/capacity/analytics.ts`: founder aggregates.
- `lib/bear/capacity/service.ts`: storage, status, history, feedback and delete.
- `app/api/bear/capacity/route.ts` and `app/api/bear/capacity/estimate/route.ts` (the latter is off).
- `components/bear/headspace.tsx`: the onboarding screen, the one-question check, the Settings card and the Bear Brain lines.
- `tests/bear-capacity.test.mjs`
- This document and `docs/research/capacity-screens/*.png`.

**Changed**
- `components/bear/days-flow.tsx`: the extra optional onboarding step.
- `components/bear/moment-flow.tsx`: the one-question check under Lighten Load, and the "after" question on the task-done screen.
- `app/bear/(app)/brain/page.tsx`: a few lines on what Bear actually did this week.
- `app/bear/(app)/me/page.tsx`: the "Headspace check-ins" Settings card.
- `app/bear/privacy/page.tsx`: one line describing the answers.
- `lib/bear/flags.ts`, `lib/bear/domain/types.ts`: a new behaviour type and the `profile.measure` field.
- `lib/bear/study/export.ts`, `lib/bear/study/service.ts`: research export and withdrawal.
- `app/api/bear/proactive/summary/route.ts`, `components/bear/owner-summary.tsx`, `app/bear/bear.css`.

**Database migrations:** none. Everything fits the existing tables, and there is nothing for the owner to run.

## 3. Updated onboarding flow

1. Welcome
2. AI consent (once)
3. Country / how Bear helps
4. Your work
5. Who you look after
6. Proactive Help taps
7. **How's your headspace?** (optional)
8. Lists summary
9. Home / Drop Bear

The screen uses the existing Mama Bear "resting with tea" art, with the heading and subheading as specified. All three questions are on one screen, with 5 single-tap choices each and nothing preselected. Every choice has an accessible label ("0: Very little" and so on), and each question is a labelled radio group.

"Done" is enabled once at least one question is answered. A partial set is saved as **incomplete with no score**. "Skip for now" needs no reason, and the screen is not shown again in onboarding. Time to complete is recorded with every answer (owner analytics show the median). It hasn't been measured with real people yet, so the 10-second target is unconfirmed.

## 4. Scoring

| Instrument | Formula | Notes |
|---|---|---|
| CCI-3 `1.0.0`, scoring `cci3-score-1` | ((4 − occupancy) + (4 − interference) + reserve) / 12 × 100 | Raw items and the unrounded score are stored. It is rounded only for display. Any missing item means incomplete, with no score and nothing imputed. |
| CCI-1 `1.0.0`, scoring `cci1-score-1` | reserve × 25 | Kept as its own series and never paired with CCI-3. No internal consistency is computed. |
| WPI-1 `1.0.0`, scoring `wpi1-fraction-1` | answer / 10 = provisional impairment fraction | "Not working" and "prefer not" are kept as missingness reasons. It is not the WPAI. |
| ATI-1 `1.0.0`, scoring `ati1-band-1` | none | The chosen band is stored, not a number. An exact duration is optional. |

Equal weighting is a provisional research assumption, so item-level data is kept for reflective-versus-composite analysis. There are no thresholds, norms, diagnoses or suitability inferences. Settings tells her: "These are new questions Bear is trying out. They aren't a test, a diagnosis or a score of you."

## 5. Measurement scheduling (`policy.ts`, version `measure-policy-1`)

Questions are never asked if she turned them off, while she is busy, or in her quiet hours (except during onboarding). Help is always shown first; the question sits below it.

- **CCI-3:** once in onboarding, once about 7 days later, then no more often than every 30 days.
- **CCI-1:** at most once every 20 hours.
- **Prompts in total:** one a day across all instruments. An onboarding answer counts.
- **Pairs:** the "after" question only appears if she answered a "before" in the last 30 minutes, and at most one pair a week.
- **Dismissals:** three "not now"s in a row pause the questions for 30 days. Any answer resets the count.
- **WPI-1 and ATI-1:** weekly, never in the first week. WPI-1 only for people who told Bear they do paid work. Both are behind a flag (off).
- **No pressure:** no streaks, rewards or guilt copy anywhere.

All caps are in `DEFAULT_POLICY` and can be configured.

## 6. CCRI and attribution (`recovery.ts`, rule `pair-rule-1`)

**CCRI = after − before.** It requires the same instrument and the same version, and negative changes are kept.

A pair needs both of these:
- A relief event within 5 minutes after the "before".
- The "after" within 5 minutes of the last relief event.

Each pair records:
- the elapsed seconds,
- the intervention bundle (features, stages and event ids),
- whether each answer was prompted or self-initiated,
- flags: `multiple_features`, `other_answer_between`, `rest_in_bundle` and `unverified_event`.

Unusable pairs are reported with a reason: `no_before`, `version_mismatch`, `incomplete`, `no_help_between`, `outside_window` or `pre_used`.

**Stages are kept apart:**

| Stage | Comes from |
|---|---|
| captured | Drop Bear |
| organised | sorting, extraction, memory, Lighten Load decisions |
| prepared | Bear prepared something |
| monitoring | follow-ups |
| transferred_accepted | only when the other person accepted (`recipient_confirmed`); a suggested hand-over is not counted |
| completed | finished, with its verification level kept |
| rest | Recharge |

Preparing is never counted as finishing. "Approved" and "executed" will come from the execution layer, which is switched off.

**Pairing is association, not causation.**

## 7. Economic calculations (`economics.ts`, `econ-1`; switched off)

These are deterministic and run on the server. Nothing is sent to an AI.

**Hourly labour cost** comes only from what she gives: an hourly rate, or an annual salary ÷ (weeks × hours), plus an optional on-cost, or an employer labour cost.

| Quantity | Formula | What it is |
|---|---|---|
| A. Productivity-equivalent cost | hours worked × hourly cost × WPI fraction | A modelled equivalent, not lost revenue. |
| B. Change | hours × hourly cost × (baseline fraction − follow-up fraction) | Periods must be the same length. Negatives are kept. It says nothing about cause. |
| C. Time value | confirmed hours saved × chosen hourly value | Valued by personal time, replacement service or paid-work opportunity cost. A valuation, not cash. Her wage is used only if she picks opportunity cost. |

**Modes:**
- `scenario`: labelled illustrative.
- `self_report`: labelled as a self-report estimate.
- `calibrated`: refuses to run. There is no CCI-to-money or CCI-to-productivity conversion anywhere.

**Combining amounts:** time saved during paid work is excluded as overlapping, currencies must match, and a cost and a change can't be summed.

**Employer program metrics:**
- benefit-to-cost = benefit / cost
- net ROI = (benefit − cost) / cost × 100

Both are labelled scenario-based, and the label says not all recovered capacity becomes extra output.

## 8. Privacy and consent

- **Storage and access:** answers sit in the owner-only events table, under the same row-level security as everything she gives Bear.
- **Her own controls:** answers are included in "Download my data" and removed by "Delete my data". In Settings she can turn questions off, hide numbers, check in herself, or delete just these answers.
- **Research:** answers are only tagged research when research mode is on **and** she joined the study with the study code and consent. Leaving the study with deletion removes research-tagged answers and keeps her ordinary ones. The export is pseudonymised and numbers only.
- **Not done in this release:** salary is never requested; the economic profile has no screen and its endpoint is off.
- **Never done:** scores are not used for advertising, pricing, subscription prompts or anything sold.
- **Owner analytics:** counts, distributions and intervals only, with no user ids. Test and developer accounts are excluded with `BEAR_ANALYTICS_EXCLUDE` (comma-separated user ids).
- **Privacy policy:** one line was added.
- **Not reviewed yet:** Australian privacy, employment and research-ethics requirements have not been reviewed for this feature (see §12).

## 9. Feature flags

| Flag | Default | Controls |
|---|---|---|
| `BEAR_CAPACITY` | **on** (`off` disables everything) | Onboarding CCI-3, CCI-1, pairing, Bear Brain lines, Settings card |
| `BEAR_CAPACITY_WEEKLY` | off | WPI-1 and ATI-1 |
| `BEAR_CAPACITY_ECONOMICS` | off | `/api/bear/capacity/estimate` |
| `BEAR_CAPACITY_RESEARCH` | off | Tagging answers as research (also needs the study's own `BEAR_STUDY_ENABLED` + code + her consent) |
| `BEAR_CAPACITY_CALIBRATED` | off | Calibrated mode (also needs an approved, externally validated model in `registry.ts`, and there are none) |
| `BEAR_EMPLOYER_REPORTING` | off | `aggregateReport` (minimum group 20, which can't be lowered; differencing and complement suppression) |

## 10. Tests

`tests/bear-capacity.test.mjs` has 19 tests, all passing. They cover:
- all 125 CCI-3 combinations, reverse scoring, and missing or invalid items;
- CCI-1 and WPI-1 scoring, and the version on every instrument;
- the policy: onboarding once, skipped onboarding, off, busy, quiet hours, the daily cap including an onboarding answer the same day, the CCI-3 follow-up and monthly gap, dismissal rest, the pair cap, and WPI-1 gating;
- pairing: positive and negative CCRI, bundles, every unavailable reason, no CCI-1/CCI-3 pairing, and duplicates;
- attribution: a hand-over not accepted is not a transfer, and preparing is not finishing;
- economics: the three quantities, zero hours, negative change, bad inputs, calibrated refusal, double counting, mixed currencies, ratio versus ROI;
- employer: off by default, the minimum of 20 enforced, small, complement and differencing suppression;
- flags and the registry, where a good training fit alone is refused;
- the service end to end on the in-memory store: storage with versions, preferences, hide numbers, delete, pairing around real relief events, and feedback that never mentions time or money;
- research withdrawal;
- analytics: test-account exclusion, no ids in the output, no interval for small samples.

The full suite passes; the counts are in the release notes for the commit. The Drop Bear, Lighten Load, Share Bear and onboarding regression tests are all included.

**Browser check:** the dev server was run on the in-memory store and the full onboarding was driven by script. The answer saved as 50, which matches the formula. Lighten Load did not add a second question that day. There were no console errors.

## 11. Screens

- `docs/research/capacity-screens/onboarding-headspace.png`
- `docs/research/capacity-screens/lighten-load-room-check.png` (taken before the daily-cap fix; on a normal day the check appears here, but not on the day of onboarding)
- `docs/research/capacity-screens/settings-headspace.png`

## 12. Remaining dependencies (not done)

- **Ethics and governance:** ethics review and approval before research mode is switched on, including updating `PARTICIPANT_INFORMATION_AND_CONSENT.md` for the headspace items.
- **Legal:** privacy and legal review (APPs, health-adjacent information, employment law) before WPI-1, the economic profile or anything employer-facing.
- **Missing screens:**
  - the economic calibration profile (fields, decline-any-field, currency);
  - the ATI-1 exact-minutes entry (the API accepts it);
  - research-specific EMA schedules;
  - randomised item order;
  - comparison conditions or allocation.
- **Execution layer:** "approved" and "executed" stages depend on it, and it is off.
- **Employer reporting:** a consent record, a data path and an endpoint. Only the aggregation guard exists.
- **Analytics gaps:** retention and subscription associations are not computed (there is no subscription data, and retention needs a defined measure). Owner analytics read at most 20,000 capacity events and 50,000 relief events per window.

## 13. Research and validation still needed

The following are needed before any score is interpreted beyond "her own answers over time":
- content and response-process validity (cognitive interviews on the wording);
- CCI-3 structure: whether it is reflective or formative (no internal consistency is assumed for a composite);
- within- and between-person reliability, and test-retest under stable conditions;
- convergent validity (e.g. against NASA-TLX in the existing study) and discriminant validity;
- criterion validity against work outcomes;
- responsiveness and minimal important change;
- measurement invariance;
- floor and ceiling effects, and missingness and burden (the owner analytics already report floor and ceiling counts, missing items, dismissal rate and median seconds).

WPI-1 needs its own validation against established work-productivity measures. Any calibrated model must be externally validated, recorded in the registry with intervals and limitations, and approved before the calibrated flag can do anything.

## 14. Known limitations and decisions

- **No new tables.** This keeps the owner's setup at zero steps. The trade-off is that answers share the generic events table, so a future research database may want its own table, which is backward compatible to add.
- **The "before" question is not asked before help.** Bear never delays help to get a baseline, so pairs only form when she happens to answer on Lighten Load and then finishes something within about 5 minutes. Pairs will be rare by design.
- **Bear Brain feedback is factual.** It counts recorded relief events from the past 7 days. "Your reported headspace has improved" appears only when two CCI-3 answers of the same version are at least 3 weeks apart within 6 weeks and the later one is higher. It never mentions hours or money.
- **Nothing is validated.** No instrument here is validated, and no output should be presented as a measure of productivity or capacity in any objective sense.
