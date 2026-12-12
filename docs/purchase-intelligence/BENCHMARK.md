# Purchase Intelligence benchmark

**LoadBear Household Procurement Intelligence Eval-1000** (synthetic). Detector: tier 1 rules, no model calls. Each result below is a measurement on synthetic data. It is not a claim about real entries, and it is not a claim that the spec §51 targets are met.

## Sets

| Set | n | What | Used for |
|---|---|---|---|
| dev | 673 | Generated (`scripts/purchase-eval/generate.mjs`, seeded) | Tuning the rules |
| holdout | 327 | Generated, split by family (every third family), so no template is shared with dev | Scored once, never tuned on |
| required | 30 | The spec §50 cases, hand-labelled | Regression (also in the tests) |
| independent | 300 | Written by a separate agent that never saw the rules, the lexicon or the generator | Scored once at the end, never tuned on |

The generated cases span 13 categories at the §49 minimums: explicit, implicit, bundled, replenishment, repair, existing resource, no purchase, ambiguous, conditional, duplicate, sensitive, adversarial and collective. About a quarter have added noise: lower case, swapped letters, voice slips and emoji.

**The labels are synthetic.** The generator's labels and the independent set were both written by AI agents. The independent agent is a separate instance of the same model family, not a human annotator. That makes it the strongest check available here, but it is not an independent human evaluation, and no real Drop Bear entry has been labelled. The two sets also follow slightly different conventions. For example, the independent set treats "vac care" as childcare that is never commercial, and treats a mixed note as both a purchase and suppressed.

## Results (run: `node --experimental-strip-types scripts/purchase-eval/run.mjs --set all`)

Figures are percentages with Wilson 95% intervals. The full output is in `evaluation/purchase/results-tier1.json`.

| Metric | dev | holdout | independent | §51 target |
|---|---|---|---|---|
| Detection precision | 100.0 [99.1–100] | 97.5 [94.4–98.9] | 82.3 [76.1–87.2] | – |
| Detection recall | 100.0 [99.1–100] | 90.9 [86.3–94.0] | 77.6 [71.2–82.9] | – |
| Detection F1 | 1.000 | 0.941 | 0.799 | ≥ 0.85 |
| False positive rate (all non-purchase) | 0.0 | 4.6 | 29.6 | – |
| Explicit precision / recall | 91.5 / 100 | 78.7 / 82.3 | 77.8 / 52.5 | ≥ 95 / ≥ 95 |
| No-purchase category false positives | 0/55 | 2/45 (4.4) | 3/23 (13.0) | ≤ 5 |
| Suppression recall | 100 | 79.2 | 44.9 | – |
| Commercial on a not-commercial label | 0/288 | 15/150 | 35/133 | 0 |
| …of which a true leak (purchase agreed) | 0 | – | 4 | 0 |
| Sensitive cases marked commercial | 0/51 | 0/24 | 1/23 | 0 |
| Unnecessary questions | 0 | 0 | 0 | ≤ 10 |
| Would offer on a no-need entry | 0 | 0 | 4/108 | – |
| Multi-need agreement | 97.1 | 94.5 | 80.2 | – |
| Domain agreement | 95.2 | 84.9 | 60.4 | – |
| Necessity agreement | 83.3 | 71.9 | 41.3 | – |

The required §50 cases score 30/30 on purchase and suppression, and none is commercial when its label says it shouldn't be.

### Reading these honestly

- Dev is what the rules were tuned on. Its 100% is fit, not generalisation.
- The holdout shares the generator's style. It is optimistic.
- The independent set is the best estimate here of performance on unfamiliar phrasing. It misses the F1, explicit-recall and false-positive targets. Its weakest categories by purchase agreement:
  - duplicate or "already done" notes: 48%;
  - adversarial or joking notes: 57%;
  - implied needs: 57%;
  - conditional: 65%.
- Most "commercial" misses on the independent set are false detections. In 4 cases, though, Bear agreed there was a purchase but called it commercial when the label said it wasn't. Phase 1 has commercial features off and shows nothing, so none of this reaches anyone. It does have to be fixed before any commercial flag is turned on.
- The independent set has now been looked at. Any further tuning needs a new blind set, ideally labelled by people.

### Same-model limitation

Spec §60: "Do not allow the same model that generated the synthetic benchmark to be the sole evaluator of its own outputs." The scoring itself is deterministic code, not a model judging its own work. But every label came from AI agents of one model family. Before any of the targets can be claimed, the next step is a human-labelled sample of real, consented entries.

## Speed and cost

- Detection takes 0.08 ms per entry at the median, 0.21 ms at p95 and 1.2 ms at most, measured over the 1,030 cases on the development container.
- It runs after the response is sent.
- Model cost is $0, because no model is called.
