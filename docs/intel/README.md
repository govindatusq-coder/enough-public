# Load Bear unified intelligence

This is the shared engine behind Drop Bear, My Brain Dump, My Lists, Lighten Load, Bear Brain and Share Bear. It runs in **shadow mode**:

- After a task is saved, Bear reads it through the engine and keeps the reading on the task (`task.intel`).
- Nothing the person sees changes.
- Nothing is sent, booked, paid or notified because of the reading.

The spec is in `MASTER.md`, and the contract it was built under is in `SPEC-CONTRACT.md`. This page describes what was actually built.

## What is live and what is not

| Part | State |
|---|---|
| Shadow reading on every saved or changed task (`BEAR_INTEL`, on by default; `off` stops it) | **Live**, invisible |
| Pattern catalogue (1,008 slots), policy engine (400 rules), 30 workflow templates, triggers, domain guards | **Live in shadow**: read only, never shown |
| Workflow runtime (durable runs, outbox, exact approvals, reconciliation) | **Built and tested, not wired.** No run is started for a real person. |
| Source registry (53 candidates) and ingestion pipeline | **Built and tested. All 53 sources are disabled**, each with a blocker. Nothing is fetched. |
| Database tables (`supabase/migrations/20261212120000_bear_intel.sql`) | **Written and tested on PGlite. Not applied to production** and not in `APPLY_PENDING.sql`. |
| Live adapters (send, book, pay, submit) | **None.** Without an adapter every outward step becomes a handoff to the person. |

## How it fits together

```
task saved ─► purchaseAfter() (lib/bear/server/purchase.ts, Next.js after())
              ├─ syncPurchase  → task.purchase   (procurement: the one purchase record)
              └─ syncIntel     → task.intel      (lib/bear/intel/shadow.ts)
                   ├─ retrieve()        catalogue.ts   top 3 of 1,008 patterns (never the whole catalogue)
                   ├─ canonical()       responsibility.ts   one responsibility per outcome, read from the task
                   ├─ factsOf()         responsibility.ts   the typed facts the rules read; unknown stays unknown
                   ├─ decide() × 6      policy.ts      capture, classify, plan, prepare, execute, notify
                   ├─ workflow          data/workflows.json (FLOW-001..030 mapped to the 20 agent contracts)
                   ├─ triggersFor()     triggers.ts    anticipatory triggers, suggested start ≠ official deadline
                   └─ screen()/signals() domains.ts    safety screen of anything Bear prepared; urgent danger first
```

The procurement link is deliberate. The purchase reading (`lib/bear/purchase`) remains the only procurement record. The responsibility points at it (`intel.purchase`) rather than copying it, so the two can never disagree.

## Files

| File | What it does |
|---|---|
| `lib/bear/intel/ast.ts` | The restricted policy language: 21 operators, three-valued (Kleene) logic, typed facts carrying evidence and status, structural checks |
| `lib/bear/intel/policy.ts` | Rule schema and validator, conflict report, `decide()` (deny overrides), `permits`, `allows` |
| `lib/bear/intel/gen.ts` | Generates contexts that make a condition true, false or unknown; feeds the generated tests |
| `lib/bear/intel/catalogue.ts` | Category profiles plus pattern entries assembled into 1,008 patterns; index and retrieval |
| `lib/bear/intel/responsibility.ts` | The canonical responsibility and the fact context |
| `lib/bear/intel/runtime.ts` | Durable workflow runs: graph check, handlers, handoffs, exact approvals, outbox, reconciliation, bounded retries, optimistic locking |
| `lib/bear/intel/sources.ts` | Source registry, verification checks, fetch guard (SSRF), ingest → quarantine/review → publish, staleness, bitemporal claims |
| `lib/bear/intel/domains.ts` | Danger, health, advice, scam, credential, injection and weather signals; screening of prepared text |
| `lib/bear/intel/triggers.ts` | 22 anticipatory triggers |
| `lib/bear/intel/load.ts` | Loads and re-validates the compiled knowledge once per server instance |
| `lib/bear/intel/shadow.ts` | `readIntel`, `syncIntel`, analytics summary (ids and counts only, never the person's words) |
| `lib/bear/intel/data/` | Compiled knowledge: `fields.*`, `policies.*`, `catalogue.*`, `workflows.json` |
| `lib/bear/intel/seeds/` | The spec's seed files, unchanged (checksums in `implementation-ledger.md`) |
| `scripts/intel/validate.mjs` | Validates every data file against the seeds and the schemas |
| `scripts/intel/eval-holdout.mjs` | Scores retrieval against the independent holdout |
| `scripts/intel/migration-check.mjs` | Applies the migrations to PGlite and checks RLS, constraints, locking and delete-my-data |

## Policy semantics

Rules are data, never code. Each rule has:

- **Scope:** priority (P0–P6), stages, patterns, jurisdiction and effective dates.
- **Logic:** a `when` and an optional `unless`, written in the restricted language.
- **Outcome:** effects (with targets), prohibited behaviours, the evidence it needs, an optional workflow, and `failClosed`.

How a rule is evaluated:

- **Unknown is not false.** A missing fact never satisfies a rule.
- **Fail closed.** A P0/P1 rule marked `failClosed` applies its gates (BLOCK, DEFER, VERIFY, CLARIFY, REAUTHORISE, ESCALATE, SUPPRESS, CANCEL) when it cannot tell.
- **Unconfirmed exceptions.** If nobody can confirm an exception, a restriction still holds but a permission does not.
- **Deny overrides.** Any gate on a target holds unless a *strictly higher-priority* ALLOW marked `override` lifts it. A same-priority permission never lifts a gate.
- **Inference has limits.** An inference never verifies, authorises or confirms completion. Only `confirmed_household_fact`, `authorised_document`, `authoritative_source`, `provider_confirmation`, `transaction_receipt`, `execution_result` or `professional_instruction` evidence verifies.

The authoring rules are in `AUTHORING.md`.

## Running the checks

```
node --experimental-strip-types --no-warnings scripts/intel/validate.mjs
node --experimental-strip-types --no-warnings scripts/intel/eval-holdout.mjs --misses 40
node --test --experimental-strip-types --no-warnings tests/bear-intel-*.test.mjs
npm i --prefix /tmp/pg @electric-sql/pglite && PGLITE=/tmp/pg/node_modules/@electric-sql/pglite/dist/index.js node scripts/intel/migration-check.mjs
```

## Honest limits

- **Generated tests show form, not correctness.** The 2,400 policy tests show each rule is well formed and behaves exactly as written. They do not show that it is the right rule.
- **The pattern self-check is not independent.** The 5,040 pattern tests use examples written alongside the catalogue. The independent measure is the holdout, and it is synthetic: written by an AI agent of the same model family, with one annotator.
- **Some fields have no data source yet.** Rules that read a field with `populatedBy: "none"` cannot fire until something supplies that field. The validator counts them.
- **Sources are unverified.** No source is verified, licensed or enabled, so no rule rests on retrieved official data. Anything official ("the term starts on…", "you are eligible…") must still come from the person or a page they open.
