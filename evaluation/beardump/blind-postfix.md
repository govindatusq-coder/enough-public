# Blind held-out set: after fixing general bugs it exposed (not blind any more)

Hand-written by a separate agent that never saw the rules or the generator (evaluation/beardump/heldout-blind.json). Rules only: no AI, no network.
After the first run (blind.md, 105/160), general bugs it exposed were fixed in two rounds. Round one: spoken punctuation, wake words, "no wait the…" corrections, conditions said first, completions by someone else, "X is handling the…", login redaction, asides (139/160). Round two: venting idioms kept in her words, a list followed by "and remind…" kept apart from the job, whole sentences split into separate jobs, hedges after a "?" kept as an unsure date, waits that name who the job is ("book him" → "Book the plumber"), "got X" and "X's done" as completions, more appliance noises, the same thing said twice as one job, "phone charger" kept whole, spelling that swapped singular and plural, and "something for dinner" keeping its occasion (159/160). Every round-two rule was checked against the 10K set with no case newly failing.
This set has now been seen and tuned against, so this number overstates real performance; blind.md is the honest one. A fresh blind set from real dumps is needed for an honest number. These are benchmark results, not real-world performance or user research.

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 86/160 (53.8%) | 159/160 (99.4%) |
| Held-out group passing | 86/160 | 159/160 |
| False tasks (should be nothing) | 32 | 0 |
| Questions asked at capture | 0 | 0 |
| Critical semantic failures | S12: 6 | 0 |
| Median / p95 time per entry | 1.3 / 153.4 ms | 1.8 / 167.7 ms |

## By group

| Group | Cases | before | after |
|---|---|---|---|
| blind | 160 | 53.8% | 99.4% |

## Failure kinds

- before: false task 32, forbidden 30, not reconciled 11, missing 9, new task 8, not waiting 6, owner lost 5, date certainty lost 4, secret stored 3
- after: missing 2

## Sample failures (after)

- blind-039 (blind): missing: assembly; missing: washing machine — “i feel like I'm drowning. work deadline thursday, school assembly wednesday where emma gets an award, and the ”
