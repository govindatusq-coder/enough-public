# Purchase Intelligence (phase 1: silent)

Load Bear reads each saved responsibility for what it might need: a purchase, a repair, a booking, something to hire, borrow or reuse. Then it records that reading on the task, for counting only. In phase 1 nothing is shown, asked, searched, sent or bought. The aim of this phase is to measure, on real entries, how often responsibilities involve a genuine purchasing need, before anything is built on top.

The guiding rule (spec §44): Bear works out what a person is responsible for and the most effective way to get it done. Sometimes that is a purchase. Often it is a repair, something already at home, a shared resource or nothing at all.

Code: `lib/bear/purchase/`. Tests: `tests/bear-purchase.test.mjs`. Benchmark: `evaluation/purchase/`, `scripts/purchase-eval/`. Status of every component: [DELIVERABLES.md](DELIVERABLES.md). Measured results: [BENCHMARK.md](BENCHMARK.md).

## 1. Architecture

```
Drop Bear (unchanged) ──saves tasks──▶ route returns to her
                                   └─ after() ─▶ purchaseAfter (lib/bear/server/purchase.ts)
                                                   └─ syncPurchase (service.ts)
                                                        ├─ textOf(task)        her words for this one task
                                                        ├─ detect()            tier 1 rules: lexicon, problems, events, negatives, signals
                                                        ├─ templateFor()       decompose bigger jobs (party, move, camping …)
                                                        ├─ resourcesFromTasks  what she recently finished (inferred only)
                                                        ├─ evaluate()          opportunities, states, confidence, policy, intervention
                                                        ├─ recordSchema        validated, then task.purchase = record
                                                        ├─ recordBehaviour     'purchase' event: counts only, no words
                                                        └─ linkAcrossTasks     "cake already ordered" closes the need on the other job
Flagged off, pure functions, no callers yet: ranking · approval · providers (mock) · consolidate · commercial · collective · value · prompts · consent
```

| Module (spec) | File | Phase 1 |
|---|---|---|
| A Economic intent detection | `detect.ts`, `lexicon.ts` | runs |
| B Responsibility decomposition | `decompose.ts` | runs |
| C Resource substitution | `resources.ts`, `taxonomy.ts` (`substitutionLadder`) | runs (inferred alternatives only) |
| D Opportunity evaluation | `evaluate.ts` | runs |
| E Research planning | `prompts.ts` (E), `providers.ts` (`minimalQuery`) | flagged off |
| F Supplier evidence | `providers.ts` (`sanitiseSupplierText`), `prompts.ts` (F) | flagged off, mock only |
| G Decision preparation | `ranking.ts`, `prompts.ts` (G) | flagged off |
| H Clarifying questions | `evaluate.ts` (`questionFor`) | never asks at capture; cards off |
| I Collective demand | `collective.ts` | flagged off |
| J Fulfilment | `model.ts` (states and guards) | guards enforced; tracking off |

## 2. Integration with Drop Bear

- Drop Bear's screen, wording and flow are unchanged. Nothing is added to task entry and there is no shopping tab.
- The analysis runs in `after()` once the response has been sent (`app/api/bear/board/dump/route.ts`), and again after an edit, complete, drop or reopen (`app/api/bear/tasks/[id]/…`). It never delays Drop Bear and never blocks it. Every failure is swallowed and the task stays as she left it.
- It reads the task title, her own words for that task (`sorted.originalInput`, up to 600 characters) and any list items still to get. It never reads or changes the capture (her original brain dump).
- **Idempotent.** A `basis` hash covers the detector version, text, status, due date and corrections. The same basis means nothing is written. Opportunity ids (`taskId:sha(key)`) stay stable across re-analysis.
- **One record per task**, stored on the task (`task.purchase`), so there are no copies and no duplicate tasks. It is exported and erased with the task.

## 2a. Lighten Load: purchase help (phase 2)

When she asks Bear to help with one job (Lighten Load → Let's do it, or Give it to Bear), and the job needs a trade, a repair, something hired or a tutor, Bear prepares a message she can send herself (`lib/bear/purchase/assist.ts`, wired in `lib/bear/rre/service.ts`). This uses the existing prepared card and one-tap send, so there is no new screen.

- **Shown only when she asks.** It is never prepared while she is just dropping things in, and it never asks her a question.
- **Only where Bear has nothing more specific.**
  - A sign-up, a bill or a shopping list wins.
  - If what Bear found online is already there, the message and its check-first lines are added beneath it.
  - The note handing a job on to family gives way only when she said she wants to pay someone ("book a cleaner", "need someone to…").
- **What it contains:**
  - a quote request in her words ("Hi, our kitchen tap is leaking. Could you come and take a look? When could you do it, and roughly what would it cost?");
  - what to have ready (brand and model, rego);
  - what to check first (warranty, landlord if renting, repair or replace, and the safety step for a burst pipe or sparking);
  - "ask two or three";
  - a Google Maps search, labelled as a search.
  For a tutor, it lists the teacher and the library first, then an enquiry.
- **What it never does:** no supplier, price, stock or availability is named or claimed. The recipient is left blank, and nothing is sent, booked or paid.
- **It reads only her own task.** Text that looks like an instruction, or that mentions credentials, gets nothing. So does anything the policy restricts.
- **Fix in the same release:** "need a plumber", "need someone to clean the gutters" and "get a quote" are no longer treated as things to order online (they used to get "Order plumber → Delivery").
- **Off switch:** `BEAR_PURCHASE_ASSIST=off`, or the master flag.
- **Tests:** `tests/bear-purchase-assist.test.mjs`.

## 3. Data model

`model.ts` (zod, `schema: 'pie-1'`). `Task.purchase` holds the reading:

- **Opportunity**: id, key, title, desiredOutcome, resourceRequirement, domain, subcategory, opportunityTypes, intentSource (explicit | inferred | conditional), acquire (false for an existing bill, a sale or a cancellation), necessity, confidence plus separate scores (intent, resource, necessity, timing), evidence quotes, estimatedCost and budget (integer cents, null unless known), timing (dates only from her due date), dependencies, alternatives, existing resources, recurrence, state, resolution, privacy and risk class.
  - The permissions (research, execution, aggregation) are always false.
  - Also: commercialAllowed, collectiveEligible, a benefit estimate (minutes, labelled "estimate"), template, constraints, history (capped at 20) and timestamps.
- **Lifecycle**: 18 states with an explicit transition table. Guards:
  - approved needs `user_approval` with a reference to the approval record;
  - execution needs approval;
  - `transaction_confirmed` needs `external_confirmation`;
  - `fulfilled` needs fulfilment confirmed, her report, or the responsibility closing. Payment alone is never fulfilment.
- **Corrections**: not_needed, have_it, needed, someone_else, wrong_reading. Her correction always overrides Bear's reading and survives re-analysis.
- **Profile**: `profile.purchase.consent` holds a consent map per kind, with version and expiry (`consent.ts`).
- **No migration.** Supabase stores a JSON body per row, so the new optional fields need no schema change. Older rows simply have no `purchase` field.

## 4. Opportunity taxonomy

`taxonomy.ts` (`pie-tax-1`):

- **34 opportunity types**, from explicit_purchase to no_purchase.
- **7 necessity classes**: required, likely_required, conditional, optional, substitutable, unnecessary, unknown.
- **6 privacy classes**: standard, personal, child_sensitive, health, regulated, restricted.
- **12 domains with 110 subcategories**: food_household, children_education, home_property, transport, events_relationships, health_wellbeing, financial_admin, travel_leisure, work_professional, clothing_personal, digital, restricted_goods.
- Privacy is set per subcategory where it differs from the domain. For example, childcare and tutoring are child_sensitive and medicines is restricted.
- Domains are configurable with `withDomains()`.

## 5. Responsibility decomposition

`decompose.ts` covers templates for a birthday party, Christmas, camping, moving, back to school, a holiday and other occasions. Each part has a necessity, dependencies, alternatives and an "existing" hint (for example, decorations: check what's at home). Parts start as `waiting_for_dependency` when they depend on something (venue before catering). A plain birthday with no party gives one tentative gift at necessity `unknown`. It is never assumed.

## 6. Resource substitution

Every opportunity carries an ordered list of alternatives: use what she has, reuse, repair, borrow, share, community, entitlement, free service, second-hand, hire, buy new, delegate, outsource, defer, simplify, cancel. In phase 1 these are inferred from the kind of need, never confirmed.

- `resourcesFromTasks` treats a recently finished task that met the same need as "recently acquired". This lowers readiness. It never closes anything on its own.
- Negative evidence in her words suppresses a need: already done, have it, borrowing, someone else is doing it, not needed, cancelled, making it, no spending, can't afford, reusing last year's.

## 7. Recommendation ranking

`ranking.ts` (flagged off):

- **Hard limits first**, and never relaxed: meets requirements, safety, her exclusions, budget, currency, and no subscription when a one-off would do. If nothing qualifies, it says so.
- **Then weights**: suitability 0.30, cost 0.25, effort 0.20, reliability 0.15, preference 0.10. These are initial assumptions, not tuned values. Context presets cover urgent repairs and replenishment; her stated priority overrides them.
- An unverified price counts for less than a verified one.
- **Commission is not an input.** The option type has no field for it. `auditCommissionIndependence` attaches arbitrary commissions and checks that the order cannot move, and a test runs it.

## 8. AI prompts and model routing

`prompts.ts` holds a shared core instruction and versioned prompts A–K (intent, decomposition, substitution, evaluation, research planning, supplier evidence, decision, question, demand standardisation, fulfilment, benefit), each with a strict zod schema.

- `validateOutput` rejects malformed output, extra fields and any permission or `surfaceImmediately` set to true.
- Supplier text is wrapped as `<untrusted>`.
- **Tiers.** Tier 1 (these rules) is the only tier that runs. Tier 2 (a small model for ambiguous entries) and tier 3 (a larger model for research and decisions) are defined but not wired. **No model is called in phase 1, so the model cost is $0.**

## 9. Consent and privacy

- **Consent** is granular per kind: task analysis, personalisation, resource inference, product and service research, location, supplier communication, execution, commercial, collective and analytics. Each consent is versioned; execution lasts 30 days, collective 180, supplier communication 90 and location 365.
- **Policy** (`policy.ts`) is a matrix of privacy class × stage (detect, prepare, research, commercial, aggregate, execute):
  - Health, child-sensitive, regulated and restricted subjects are never commercial and never pooled.
  - Distress, fatigue, no-spend and can't-afford block commercial, aggregate and execute.
  - Injected instructions or requests for credentials block everything except detection.
  - Every stage after detection needs its flag and her consent.
- **Phase 1 runs detection only.** It is deterministic code on Bear's own servers on text Bear already processes, with no third party, nothing shown and only counts in analytics.
- **Analytics events** carry counts, categories, flags and a one-way task tag. They never carry her words, names or the task id (tested).

## 10. External provider integrations

`providers.ts` defines interfaces for product search, service search, offer verification, availability, quote requests, checkout handoff and fulfilment status.

- The only implementation is `MockProvider`. It is labelled as a development mock (`mock: true`, `live: false`), has null prices and makes no network calls.
- `providerUsable()` refuses a mock for any person.
- `sanitiseSupplierText` drops injected instructions and credential requests.
- `minimalQuery` sends a short need and a category, never her dump, names, children or calendar.
- No live integration exists. See §19.

## 11. Execution approval

`approval.ts` binds an approval to the exact transaction with a hash covering supplier, offer, items, total, fees, currency, recurring commitment, delivery and terms.

- Totals must be integer cents that add up.
- A recurring commitment needs its terms shown first.
- Approvals last at most one day, with headroom of no more than 5%.
- `checkExecution` refuses while `purchaseLiveExecution` is off (the default) or while the emergency stop is on. It then checks the user, status, expiry, action, a duplicate idempotency key, totals, currency, a price increase, a change of commitment, and any change of supplier, offer, delivery or items.
- Standing authorisations are modelled and refused while their flag is off.

## 12. Collective purchasing

`collective.ts` (flagged off):

- **Interest needs** the feature on, her explicit consent, a poolable category (standard privacy only) and an approved community for that category. Names are stripped.
- **Thresholds**: pools under 10 households are suppressed. Organisation views (a separate portal flag) show only categories with 20 or more, rounded to 5, with a differencing hold.
- **Supplier requests** carry category, rough volume, window and broad area only.
- Interest is not a commitment. A commitment needs its own approval and a verified offer.

## 13. Commercial attribution

`commercial.ts` (flagged off) defines the attribution states, from eligible through click, transaction pending, verified and commission confirmed, to refunded or reversed.

- The verified states need evidence from outside Load Bear. Amounts are integer cents.
- Realised revenue counts confirmed commission, less refunds and the community share. Clicks are never sales, and gross transaction value is never revenue.
- Attribution is never allowed for health, child-sensitive, regulated or restricted subjects, or when the relationship is not disclosed.
- `revenueScenario` is labelled as a scenario built from the user's own assumptions.

## 14. Testing benchmark

See [BENCHMARK.md](BENCHMARK.md). In short:

- **The cases.** "LoadBear Household Procurement Intelligence Eval-1000": 1,030 synthetic, seeded cases, split by family into dev 673, holdout 327 and the 30 required §50 cases. There is also an independent set of 300 cases written blind to the rules.
- **The test file.** `tests/bear-purchase.test.mjs` has 20 tests.

## 15. Security model

- Supplier text and anything she pastes is untrusted. Injected instructions are detected and never acted on, and credential requests are dropped.
- No path can spend money. Live execution is off, there is an emergency stop, approvals are bound to the transaction and idempotent, and lifecycle guards prevent a payment counting as fulfilment.
- Data stays in each user's own store. Cross-task linking only sees the same user's open tasks from the last 90 days (tested with two users on one backend).
- Model outputs, when used, go through strict schemas. Nothing is executed from model text.

## 16. Feature flags

On unless switched off (`=off`):

| Flag | Env var |
|---|---|
| purchaseIntelligence | `BEAR_PURCHASE_INTELLIGENCE` (master) |
| purchaseDetection | `BEAR_PURCHASE_DETECTION` |
| purchaseDecomposition | `BEAR_PURCHASE_DECOMPOSITION` |
| purchaseResourceInference | `BEAR_PURCHASE_RESOURCE_INFERENCE` |
| purchaseCombination | `BEAR_PURCHASE_COMBINATION` |
| purchase help in Lighten Load | `BEAR_PURCHASE_ASSIST` |

Rollout by person: `BEAR_PURCHASE_COHORT_PERCENT` (default 100).

Off unless switched on (`=on`): `BEAR_PURCHASE_RESEARCH`, `BEAR_PURCHASE_CARDS`, `BEAR_PURCHASE_FORECASTING`, `BEAR_PURCHASE_LOCATION`, `BEAR_PURCHASE_HANDOFF`, `BEAR_PURCHASE_FULFILMENT`, `BEAR_PURCHASE_COMMERCIAL`, `BEAR_PURCHASE_COLLECTIVE`, `BEAR_PURCHASE_COMMUNITY_PORTAL`, `BEAR_PURCHASE_LIVE_EXECUTION`, `BEAR_PURCHASE_STANDING_AUTH`.

Emergency stop for anything external: `BEAR_PURCHASE_EXTERNAL_KILL=on`.

## 17. Deployment and rollback

- **Deploy**: this is an ordinary release. There is no migration, no new service and no new secret.
- **Turn it off**: set `BEAR_PURCHASE_INTELLIGENCE=off` in Vercel and redeploy. The pipeline stops at once. Existing `task.purchase` readings stay where they are and nothing reads them.
- **Partial rollout**: set `BEAR_PURCHASE_COHORT_PERCENT`.
- **Full rollback**: revert the commit. The optional `purchase` field on older tasks is ignored by the previous code.

## 18. Known limitations

- **Rules only.** English, tuned on Australian household phrasing, with no model fallback. Accuracy drops on phrasing unlike the lexicon. On the independent set:
  - detection F1 was 0.80 (P 82%, R 78%) against 0.94 on the generated holdout;
  - notes saying something is already done or duplicated reached only 48% agreement, as did joking or adversarial notes and implied needs at 57%;
  - domain agreement was 60%, type 50% and necessity 41%.
- **Benchmark limitations.** The benchmark labels, and the independent set, were written by AI agents. The independent set was written by a separate agent that never saw the rules, but it is from the same model family. No human labelled any case, and no real entry has been labelled.
- **Not calibrated.** Confidence values are uncalibrated estimates.
- **Inferred only.** Resources and alternatives are inferred from her tasks, never confirmed. Timing comes only from a due date.
- **Typo repair** covers two swapped neighbouring letters in Bear's own vocabulary only.
- **Collective eligibility is broad**: it includes gardening, so precision against labels is 55% on dev and 77% on the independent set.
- **Nothing beyond detection is live**: no cards, questions, research, suppliers, prices, approvals, payments, collective pools or attribution.

## 19. Future integration requirements

Each of these needs your approval first:

- live product and service providers (catalogue or affiliate APIs, trade directories), with terms and costs;
- a supplier handoff or checkout partner;
- a payment provider for verified attribution;
- a community organisation (P&F, P&C or school) agreement for pooling;
- a tier 2 or tier 3 model budget;
- legal review of disclosure wording and consumer law (ACL);
- a privacy policy update before any commercial or collective feature;
- human-labelled real entries (with consent) to calibrate confidence.

## 20. Business analytics

The owner summary (`/api/bear/proactive/summary`) has a "Buying needs (silent)" section, built by `analytics.ts`. Each task counts once (its latest reading) and test accounts are left out. It shows:

- entries with a buying need, as a share with a 95% interval;
- needs said outright versus only implied;
- more than one need;
- needs ruled out by her own words;
- existing bills or selling;
- high confidence;
- commercially eligible and pooling eligible;
- would-have-offered (cards off) and how many were shown (always 0);
- breakdowns by area, privacy class, reason for no offer, signals and her corrections.

These are Bear's readings, not confirmed purchases.
