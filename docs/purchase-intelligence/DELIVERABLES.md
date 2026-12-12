# Purchase Intelligence: deliverables and status

**Status key:**

- **Implemented + tested**: running code with automated tests that were executed and passed.
- **Not fully tested**: running code with partial tests.
- **Mocked**: a development stand-in.
- **Flagged**: code exists but is off by default and has no live caller.
- **Blocked**: needs something outside this codebase.
- **Not implemented**.

Phase 1 is silent. Detection runs; nothing is shown.

| # | Deliverable (spec §43) | Where | Status |
|---|---|---|---|
| 1 | Architecture assessment | README §1–2 | Done: rules-first pipeline after the response, on the existing task store |
| 2 | Implementation summary | README | Done |
| 3 | Architecture diagram | README §1 | Done (text diagram) |
| 4 | Database schema changes | `model.ts`; optional `Task.purchase` and `Profile.purchase` in `domain/types.ts` | Implemented + tested. JSON body, no table change |
| 5 | Migration files | – | None needed (JSON body per row). No production migration was applied |
| 6 | Purchasing intelligence modules A–D | `detect.ts`, `lexicon.ts`, `decompose.ts`, `resources.ts`, `evaluate.ts`, `service.ts` | Implemented + tested, running silently |
| 6 | Modules E–J | `providers.ts`, `ranking.ts`, `collective.ts`, `model.ts` | Flagged (E–I), with lifecycle guards (J) implemented + tested |
| 7 | AI instruction templates | `prompts.ts` (A–K, versioned) | Implemented + tested (output validation). Flagged: no model is called |
| 8 | Structured output schemas | `prompts.ts`, `model.ts` | Implemented + tested |
| 9 | Policy enforcement rules | `policy.ts`, `consent.ts` | Implemented + tested |
| 10 | Lighten Load integration | `assist.ts` + `rre/service.ts` (quote requests); `evaluate.ts` (`interventionFor`, `questionFor`) | Phase 2: quote and tutor requests are implemented and tested (on, `BEAR_PURCHASE_ASSIST`), and shown in the existing prepared card. Separate purchase cards, comparisons and prepared shopping baskets are not built (`BEAR_PURCHASE_CARDS` off) |
| 11 | Procurement provider interfaces | `providers.ts` | Implemented + tested (interfaces, sanitising, minimal query); provider is mocked |
| 12 | Household demand consolidation | `consolidate.ts` | Implemented + tested at function level. Flagged (`purchaseCombination` computes; nothing is shown) |
| 13 | Feature flags | `lib/bear/flags.ts` | Implemented + tested (off, cohort and live execution) |
| 14 | Commercial attribution foundations | `commercial.ts` | Flagged. State and revenue rules tested. Blocked on a payment or affiliate partner |
| 15 | Collective purchasing foundations | `collective.ts` | Flagged. Thresholds, consent and privacy tested. Blocked on a community partner |
| 16 | Synthetic benchmark dataset | `evaluation/purchase/eval-1000.jsonl` (1,030), `holdout-independent.jsonl` (300) | Done. Synthetic; labels written by AI agents |
| 17 | Automated tests | `tests/bear-purchase.test.mjs` (20 tests) | Executed and passing |
| 18 | Test results | BENCHMARK.md; `evaluation/purchase/results-tier1.json` | Measured. The independent set misses the §51 F1, explicit-recall and false-positive targets |
| 19 | Security assessment | README §15 | Done |
| 20 | Inference and operating costs | BENCHMARK.md | Tier 1 only: $0 model cost, about 0.1 ms per entry |
| 21 | Known limitations | README §18 | Done |
| 22 | External integration requirements | README §19 | Done (none connected) |
| 23 | Deployment instructions | README §17 | Done |
| 24 | Rollback instructions | README §17 | Done (`BEAR_PURCHASE_INTELLIGENCE=off`, or revert) |
| 25 | Modified files | Below | Done |

## Per component

| Component | Status |
|---|---|
| Economic intent detection, negatives, signals, typo repair | Implemented + tested |
| Responsibility decomposition (7 templates) | Implemented + tested |
| Existing-resource inference from finished tasks | Implemented, not fully tested (inferred only; no test of the 14/30/90-day windows) |
| Opportunity states, guards, corrections, reconciliation, cross-task linking | Implemented + tested |
| Silent pipeline (`after()` on dump, edit, complete, drop, reopen) | Implemented + tested at service level. Route wiring was type-checked but not exercised in a browser |
| Owner analytics ("Buying needs (silent)") | Implemented + tested (aggregation). UI section type-checked, not viewed |
| Clarifying questions | Implemented (never at capture), not fully tested. Not surfaced |
| Lighten Load purchase help: quote request, hire enquiry, tutor enquiry, have-ready and check-first lines, labelled map search | Implemented + tested end to end at service level (`tests/bear-purchase-assist.test.mjs`). Not viewed in a browser |
| Supplier comparisons, verified supplier links, prices | Not implemented: no live provider. Only a labelled map search is given |
| Separate purchase cards, Got a Moment actions, Bear Brain preference learning | Not implemented (flag exists, no UI) |
| Research, supplier search, price verification | Mocked (`MockProvider`). Live providers blocked on external services |
| Ranking with commission audit | Flagged; implemented + tested |
| Approval binding and execution checks | Flagged; implemented + tested. Live execution is off and nothing can spend money |
| Standing authorisation | Flagged; refuses while off (tested) |
| Fulfilment tracking | Not implemented beyond the state guards |
| Commercial attribution and revenue scenario | Flagged; implemented + tested (scenario model not tested) |
| Collective demand, pools, organisation view, commitments | Flagged; implemented + tested |
| Tier 2 and 3 models | Not implemented (prompts and schemas only) |
| Forecasting and location context | Not implemented (flags only) |

## Files

**New:**

- `lib/bear/purchase/`: assist (phase 2), taxonomy, lexicon, detect, decompose, resources, model, policy, consent, evaluate, service, analytics, ranking, approval, providers, commercial, collective, consolidate, value, prompts
- `lib/bear/server/purchase.ts`
- `scripts/purchase-eval/generate.mjs`, `run.mjs`
- `evaluation/purchase/`
- `tests/bear-purchase.test.mjs`, `tests/bear-purchase-assist.test.mjs`
- `docs/purchase-intelligence/`

**Modified:**

- `lib/bear/domain/types.ts`: optional `Task.purchase`, `Profile.purchase`, and the `purchase` behaviour type
- `lib/bear/flags.ts`: the `purchase*` flags
- `app/api/bear/board/dump/route.ts` and `app/api/bear/tasks/[id]/{route,complete,drop,reopen}`: one `purchaseAfter()` call each
- `app/api/bear/proactive/summary/route.ts` and `components/bear/owner-summary.tsx`: counts only
- `lib/bear/rre/service.ts` (phase 2): adds the quote request when she gives a job to Bear, and merges it with research
- `lib/bear/rre/model.ts` (phase 2): "need a plumber" or "get a quote" is no longer classed as something to order
