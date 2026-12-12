# Unified intelligence: implementation ledger

The record the spec asks for (MASTER.md §10): for each phase, what was built, where it lives, how it was tested, the result, what is blocked, the decisions made and the next step. Shadow mode only. Nothing here changes what anyone sees.

## Seed integrity

The seeds were copied unchanged into `lib/bear/intel/seeds/`. Every compiled rule and pattern is checked against them; the validator fails if a seed's wording changes.

| File | Entries | sha256 |
|---|---|---|
| patterns.json | 1,008 | `db9b4c3e8782b28106ed0c58fc9c18172bfa06c458bfe31565deeb1bfa2bcd1f` |
| policies.json | 400 | `b96039976aaf9fcf36c1a01739b347d5df1983a380cef5f3baf1bed9cbc27850` |
| sources.json | 53 | `9f1105f3075544f8bc51843675d5fabda0ab50dbd082ad2c2401b3674f4c78f1` |
| workflows.json | 30 | `d3a7d5aaaa66d5a4d330eb9017e41a6584a39cd4fe93dbf4a983ac7af127b8fc` |

## Phases

| Phase | Built | Files | Tests | Result |
|---|---|---|---|---|
| A Audit | Mapped the spec onto existing code. Reused tasks, the plan and execution engine (`rre`), the 20 agent workflow contracts, MandateGuard, evidence levels, Share Bear states, purchase intelligence and the safety line | this ledger, `README.md` | none | done |
| B Policy compiler | Restricted condition language (21 operators, three-valued logic, typed facts with evidence and status). Rule schema, validator, conflict report, deny-overrides `decide()`, case generator | `ast.ts`, `policy.ts`, `gen.ts`, `AUTHORING.md`, `scripts/intel/validate.mjs` | `bear-intel-engine` (8 policy-language tests) | done |
| B Policies | 400 of 400 seeds compiled. 575 typed fields | `data/policies.*.json`, `data/fields.*.json` | `bear-intel-policies`: 2,400 generated plus 1 coverage test | 2,401 / 2,401 pass |
| C Catalogue | 84 category profiles and 1,008 pattern entries (terms, excludes, intent, outcome, workflow, overrides, 3 natural, 1 shorthand and 1 negative example each). Retrieval returns the top 3; the whole catalogue is never put into a prompt | `catalogue.ts`, `data/catalogue.*.json` | `bear-intel-patterns`: 5,040 generated plus 1 coverage test | 5,041 / 5,041 pass |
| C Responsibility | One canonical responsibility per task, read from what the task already holds; facts for the rules | `responsibility.ts` | through the shadow tests | done |
| D Workflows | 30 compiled templates (177 steps), mapped onto the 20 existing agent contracts. 14 outward steps, each needing exact approval with an approval step before it | `data/workflows.json` | every template validated (graph, approval before outward effect) | 30 / 30 valid |
| E Runtime | Durable runs, handlers, handoffs, exact approvals (hash of recipient, payload, amount and capability; reuses `engine/execution.ts`), expiry, outbox with idempotency keys, reconciliation of uncertain outcomes, bounded retries, policy gate, optimistic locking | `runtime.ts` | `bear-intel-engine` (11 runtime tests) | pass. **Not wired to real people.** |
| F Sources | Registry of 53 candidates, all disabled with blockers (1 duplicate found). 9 verification checks, fetch guard (https only; no IPs, private hosts, credentials or odd ports; registered host only), ingest → validate (verbatim quotes, instruction-like text, schema change) → quarantine or review → publish by a named reviewer. Staleness by volatility, bitemporal claims | `sources.ts` | `bear-intel-engine` (4 source tests) | pass. **0 sources enabled** |
| G Domains | Danger, crisis, diagnosis, medication, regulated advice, scam, credentials, injection, weather-is-not-cancellation and gendered-assignment signals. Screening of anything Bear prepares | `domains.ts` | `bear-intel-engine` (3), `bear-intel-shadow` | pass |
| H Triggers | 22 anticipatory triggers. Suggested start is a heuristic; an official deadline is recorded only when stated; a prescription needs a confirmed regimen; a declined or rest state suppresses | `triggers.ts` | `bear-intel-engine` (1) | pass |
| I Procurement | Linked, not duplicated. `task.purchase` stays the one purchase record and the reading points at it (`intel.purchase`). Purchase runs first so the link is current | `shadow.ts`, `server/purchase.ts` | `bear-intel-shadow` | done |
| J Integration | `syncIntel` runs after every task save via the existing `purchaseAfter` hook (Next.js `after()`). It is idempotent by basis hash, flagged `BEAR_INTEL` (on; `off` stops it), and records analytics with ids and counts only | `shadow.ts`, `load.ts`, `domain/types.ts` (`Task.intel`), `flags.ts` | `bear-intel-shadow` (9, including 6 critical scenarios) | pass |
| K Data | 26 new `bear_intel_*` tables: 9 public read-only, 3 service-only, 14 owner-only. Optimistic-lock function; "delete my data" extended to the new tables; rollback in the header | `supabase/migrations/20261212120000_bear_intel.sql`, `scripts/intel/migration-check.mjs` | PGlite: all Load Bear migrations applied plus 25 checks (RLS isolation, anonymous refused, constraints, locking, idempotency, delete) | pass. **Not applied to production** |
| L Evaluation | Independent holdout of 700 items, written by a separate agent that saw only the seed titles | `evaluation/intel/`, `scripts/intel/eval-holdout.mjs` | see below | measured |

## Policy summary

- **Rules:** 400.
- **By priority:** P0 61, P1 63, P2 107, P3 72, P4 52, P5 38, P6 7.
- **Fail closed:** 53 (all P0/P1).
- **Exceptions:** 235 rules have a real exception; the other 165 record why none applies.
- **Workflows:** 270 rules name a workflow.
- **Reconciles:** 264 rules cite the existing code they agree with.
- **Same-priority allow/restrict pairs:** 197. They resolve restrict-wins by design and are listed by the validator for review.
- **Field sources:** 354 come from the person's own entries or Bear's existing reading (shadow), 120 are known at the moment of action (gate), and **101 have no supplier yet** (none).
- **Condition reads:** 150 of 906 read a field with no supplier. Rules that depend only on those cannot fire until an adapter or a person supplies the fact. This is deliberate: the alternative would be inventing facts.

## Evaluation (independent holdout, 700 items)

| Kind | n | Top-1 | Top-3 | Notes |
|---|---|---|---|---|
| single | 480 | 60.8% | 81.9% | category top-1 67.5%, domain top-1 72.5% |
| shorthand | 80 | 33.8% | 40.0% | abstains on 27.5%: the weakest area |
| multi | 60 | 68.3% | 95.0% | all expected ids in the top 3: 46.7% |
| ambiguous | 30 | 26.7% | 26.7% | abstains on 60% |
| none | 50 | n/a | n/a | correctly abstains on 84% |

Latency per retrieval: p50 0.6 ms, p95 1.3 ms.

For contrast, the catalogue's own examples score 83.5% top-1 and 100% top-3. That self-check is not independent: it shows the gap between the catalogue's own wording and how people actually write. The holdout was never used for tuning. It was run once before and once after the cross-catalogue term fixes (single top-1 61.0% → 60.8%).

## Decisions

1. **Shadow by default.** Readings are stored on the task, as purchase intelligence already does. No new table is needed for shadow mode, and the reading is exported and erased with the task.
2. **Deny overrides.** Only a strictly higher-priority ALLOW marked `override` lifts a gate. This settles the 197 same-priority pairs without hand-ordering.
3. **Unknown handling.** An unknown exception keeps a restriction but not a permission. "Missing or not verified" is written explicitly where silence must count as not verified.
4. **Child location (HHD-R039).** Widened from household patterns to every pattern (version 1.0.1): a child's location needs protecting whatever the topic. Retail's sensitive-data rule (RET-R050) was likewise made P0 and applies everywhere.
5. **Wider crisis detection.** `domains.ts` adds phrases the shared safety check misses ("want to end it", "better off without me"), and medication-change wording that names the medicine ("double her ventolin dose"). The shared check in `services/moment-chat.ts` was not changed.
6. **Runtime passes.** A run advances in passes until nothing more is ready, so one call goes as far as it safely can and then stops at an approval or a handoff.
7. **No gendered wording.** Runtime and trigger notes say "you", not "she".
8. **Reference tables.** The public reference tables are listed by name in `tests/bear-rls-static.test.mjs`, as `bear_workflow_contracts` already was.

## Blocked (needs a person)

- **Apply the migration.** Review it, then apply. It is not in `APPLY_PENDING.sql`.
- **Verify sources.** Each source needs a person to check its URL, terms, licence, attribution, authority and permitted use before it can be enabled.
- **Live adapters.** Sending, booking, paying or submitting through a provider needs an account, credentials and a signed-off adapter. Until then every outward step is a handoff.
- **Policy review.** The rules were compiled by AI agents from one-line seeds; a domain expert should review the P0/P1 rules and the 197 pairs.
- **Real-user evaluation.** The holdout is synthetic: written by the same model family, with one annotator and no second review.

## Next step

Watch the shadow readings: ids and counts only, in behaviour events of type `intel`. In particular watch how often each rule fires, how often nothing matches, and where readings disagree with the person's own corrections. Then improve shorthand recognition, which is the weakest area, before any reading is allowed to change what anyone sees.
