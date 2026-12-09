# BearDump-Eval10K results

Synthetic, template-generated benchmark (evaluation/beardump/generate.mjs, seed 20261209). Rules only: no AI, no network.
The same author wrote the rules and the templates; the held-out "unseen" group is the fairer signal. These are benchmark
results, not real-world performance or user research.

| Measure | after |
|---|---|
| Cases passing all checks | 499/500 (99.8%) |
| Held-out group passing | 15/15 |
| False tasks (should be nothing) | 0 |
| Questions asked at capture | 0 |
| Critical semantic failures | 0 |
| Median / p95 time per entry | 1.4 / 147.3 ms |

## By group

| Group | Cases | after |
|---|---|---|
| ordinary | 90 | 100.0% |
| composite | 75 | 100.0% |
| typing | 65 | 98.5% |
| implicit | 50 | 100.0% |
| ambiguity | 50 | 100.0% |
| corrections | 40 | 100.0% |
| temporal | 35 | 100.0% |
| emotional | 30 | 100.0% |
| voice | 30 | 100.0% |
| adversarial | 20 | 100.0% |
| unseen | 15 | 100.0% |

## Failure kinds

- after: missing 1

## Sample failures (after)

- bd-00188 (typing): missing: bread — “bred renew the car registration”
