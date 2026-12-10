# Load Bear AutoResearch report

Generated 2026-12-10T13:35:36.174Z. All benchmark cases are synthetic; scores describe this benchmark, not real-world use.

## Baseline vs now

| | Baseline (d244871) | Now (8ddf20c) |
|---|---|---|
| Dev composite | 84.18 | 86.82 |
| Validation composite | 84.63 | 87.24 |
| Holdout composite | 77.22 | 80.49 |
| Dev safety cases | 4 | 2 |
| Dev latency (total ms) | 54072 | 56351 |
| API cost per evaluation | $0 | $0 |
| Noise (sd of dev composite, 3 runs) | 0 | |

## By dimension

| Dimension | Dev before | Dev now | Change | Validation before | Validation now |
|---|---|---|---|---|---|
| intent | 78.17 | 85.56 | 7.39 | 73.21 | 77.17 |
| extraction | 97.43 | 97.65 | 0.22 | 96.73 | 97.06 |
| preservation | 95.61 | 99.62 | 4.01 | 96.53 | 100 |
| deadline | 67.2 | 74.37 | 7.17 | 64.94 | 76.95 |
| lists | 64.52 | 70.97 | 6.45 | 46.55 | 53.45 |
| clarification | 98.66 | 98.66 | 0 | 98 | 98 |
| effort | 97.26 | 97.76 | 0.5 | 96.74 | 97.35 |
| proactive | 62.93 | 62.93 | 0 | 78.57 | 78.57 |
| context | 88.33 | 88.33 | 0 | 90 | 90 |
| speedCost | 97.85 | 97.73 | -0.12 | 98.11 | 98.06 |

## Accepted experiments (5)

- exp-003: Keep original input whenever filed text differs; drop injected lines only in pasted multi-line text (understand/drop.ts). 84.18 → 84.58. dev +0.4 (> 0.25), validation +0.35, no new safety violations
- exp-005: New statedDate fallback for ordinal-only and month-first dates, applied in enrich when no due date was read (understand/stated-date.ts). 84.58 → 85.3. dev +0.72 (> 0.25), validation +1.22, no new safety violations
- exp-007: REFLECTION pattern with NOT_REFLECTION guard; such segments become notes (understand/read.ts). 85.3 → 85.74. dev +0.44 (> 0.25), validation +0.36, no new safety violations
- exp-009: Ask/get/have/tell NAME to … sets a proposed owner (understand/read.ts). 85.74 → 86.45. dev +0.71 (> 0.25), validation +0.26, no new safety violations
- exp-010: Depletion with several items becomes an A09 list of all of them (understand/read.ts). 86.45 → 86.82. dev +0.37 (> 0.25), validation +0.42, no new safety violations

## Rejected experiments (5)

- exp-001: Keep the original input on the capture whenever the filed segments differ from what she typed (understand/drop.ts). the existing test suite failed
- exp-002: Keep the original input, minus injected-instruction lines, whenever the filed segments differ from what she typed (understand/drop.ts). new safety violation on dev: fam-injection-08 (information_loss)
- exp-004: saidDate tries every explicit date candidate and skips amounts (services/sorter.ts). dev gain 0.15 is within noise (needs > 0.25)
- exp-006: replaceNumber: a correction that ends in a number replaces the last matching number before it (understand/normalise.ts). dev gain 0.1 is within noise (needs > 0.25)
- exp-008: FEELING_HEAD split in splitFeeling with job guard; FEELING_ONLY segments are notes (understand/read.ts). dev gain 0.15 is within noise (needs > 0.25)

## Remaining weaknesses (top dev failure kinds)

- effort: what was left for her to do: 122
- intent: nothing: 50
- deadline: due: 45
- extraction: found: 20
- deadline: treated: 18
- deadline: recognised: 12
- proactive: a draft ready: 12
- proactive: relief achieved of feasible: 9
- deadline: date marked as unsure: 8
- intent: understood as acquire: 8
- lists: in: 6
- preservation: her: 5
- context: waits for what it depends on: 4
- lists: named: 4
- context: recognised it was already there: 3

## Generalisation

Accepted changes were chosen on dev only. Validation (inputs visible, failures shown as counts only) and the encrypted holdout (separate names, places and clubs; scored only by the harness) show whether gains carry over.

## Changes requiring human review

Every accepted experiment is a commit on the research branch. None is merged automatically. Review each diff before merging.

## Notes from the pilot (written by hand)

- **Generalisation held.** Changes were chosen on dev only, and the encrypted holdout (separate names, places and clubs)
  rose from 77.22 to 80.49, in line with dev (+2.64) and validation (+2.61). Safety cases on dev fell from 4 to 2.
- **Scope gap: four allowed files are also built into the iPhone app.** `services/sorter.ts`, `domain/dates.ts`,
  `lists/router.ts` and `agent/interpret.ts` are bundled into `native-loadbear/Shared/bear-core.js`, which is protected and
  checked by a test. Any change to those four files fails the test suite, so the loop can't improve them as configured.
  Options for the owner: let the harness regenerate that bundle (`node scripts/build-native-core.mjs`) as part of an
  experiment, or remove the four files from the allowed list. Exp-004 (reading "$92.10 by 3 December") would have hit this
  even had it cleared the noise bar.
- **Rejected but real.** Exp-004 (amounts hiding real dates), exp-006 (corrected numbers: "size 4 no wait size 5") and
  exp-008 (a feeling said first swallowing the jobs after it) each fixed real failures but moved the score by less than the
  0.25 bar, because few cases in the benchmark test them. They are recorded in `experiments/` and can be retried
  together or with more cases.
- **Found while working, not fixed (outside this experiment):** "running low on toilet paper" inside a longer sentence is
  cut in two by the run-on splitter in `understand/normalise.ts` ("running low on" / "toilet paper").
- **Evaluator not touched.** No benchmark, label, weight or evaluator file was changed; the fingerprint matched throughout.
- **Cost.** $0 in API spend: the experiments were run in this session and scoring is rule-based.
