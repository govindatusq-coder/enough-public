# Blind held-out set: after fixing general bugs it exposed (not blind any more)

Hand-written by a separate agent that never saw the rules or the generator (evaluation/beardump/heldout-blind.json). Rules only: no AI, no network.
After the first run (blind.md, 105/160), general bugs it exposed were fixed in three rounds. Round one: spoken punctuation, wake words, "no wait the…" corrections, conditions said first, completions by someone else, "X is handling the…", login redaction, asides (139/160). Round two: venting idioms kept in her words, a list followed by "and remind…" kept apart from the job, whole sentences split into separate jobs, hedges after a "?" kept as an unsure date, waits that name who the job is ("book him" → "Book the plumber"), "got X" and "X's done" as completions, more appliance noises, the same thing said twice as one job, "phone charger" kept whole, spelling that swapped singular and plural, and "something for dinner" keeping its occasion (159/160). Round three: one thing said about several ("A, B and C are all due…"), shared verbs ("get the filter changed and the snow blower gassed up"), "printer out of ink and…", ", and the X needs to be in…", a leading "note to self", jobs that borrow their thing from a vent, and shopping typed straight before a job (159/160; strict 156/160, up from 152/160). Every round-two and round-three rule was checked against the 10K set with no case newly failing.
This set has now been seen and tuned against, so this number overstates real performance; blind.md is the honest one. A fresh blind set from real dumps is needed for an honest number. These are benchmark results, not real-world performance or user research.

| Measure | after |
|---|---|
| Cases passing all checks | 159/160 (99.4%) |
| Strict: passing with no title merging two expected things | 156/160 (97.5%) |
| Held-out group passing | 159/160 |
| False tasks (should be nothing) | 0 |
| Questions asked at capture | 0 |
| Critical semantic failures | 0 |
| Median / p95 time per entry | 2.3 / 161.6 ms |

## By group

| Group | Cases | after |
|---|---|---|
| blind | 160 | 99.4% |

## Failure kinds

- after: missing 2

## Passed, but a title merges two things (after)

- blind-035 (blind): “Return the signed consent form and the $25 payment via Qkr” — “Dear Families, / Year 3 will visit the Museum on Thursday 18 December. Please return the signed consent form a”
- blind-057 (blind): “Pick up milk n bread before skool pickup” — “pick up mlk n bred b4 skool pickup”
- blind-156 (blind): “Buy pañales and leche on the way home” — “need to buy pañales and leche on the way home”

## Sample failures (after)

- blind-039 (blind): missing: assembly; missing: washing machine — “i feel like I'm drowning. work deadline thursday, school assembly wednesday where emma gets an award, and the ”
