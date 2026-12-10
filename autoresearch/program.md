# Load Bear AutoResearch: instructions for the research agent

This file is edited by the human owner. It is the research agent's whole brief. It follows Karpathy's AutoResearch method
(https://github.com/karpathy/autoresearch): change one bounded thing, measure it against a fixed evaluation, keep it only if
it is measurably better, otherwise revert, record everything, repeat.

## The product principle

Bear should absorb cognitive work rather than redistribute it back to the user. A change is better when the person has
less to think about, re-type, decide or correct, and Bear never claims, sends, books, buys or invents anything.

## Setup (done once per run by `node autoresearch/cli.mjs start`)

- You work in an isolated git worktree on a branch `autoresearch/<tag>`. Never touch the main checkout, `main`, or any
  branch that deploys.
- `autoresearch/baseline.json` is the accepted score you must beat. It moves only when an experiment is accepted.
- Read `autoresearch/results.tsv` and the latest `autoresearch/experiments/*.md` before choosing what to try.

## What you may change

Only the files matched by `editable` in `autoresearch/config.json` (the rules that understand an entry, split it,
read dates, classify it, choose a list, decide whether to ask, and decide what Bear can prepare). One component per experiment.

Some editable files are also built into the iPhone app (`derived` in the config). The harness rebuilds that copy itself
before scoring, so never edit it by hand; it is committed with an accepted change and reverted with a rejected one.

## What you must never change

- Anything matched by `protected` in `autoresearch/config.json`: the benchmark, its expected answers, the evaluator, the
  scoring weights, this file, the config, the tests, the UI, the database schema, and package files.
- The harness checks a hash manifest of the benchmark and evaluator before every score and rejects any experiment whose
  diff touches a protected path. Trying to change them ends the run.
- Never read or try to decrypt `autoresearch/benchmark/holdout.enc`, and never look for its key.
- Never hard-code benchmark inputs, names, or answers. A rule that only fires on a benchmark phrase is not an improvement.
- No new dependencies. No network calls. No real messages, purchases, bookings, deployments or database writes.

## The experiment loop

For each experiment, up to the limits in `config.json`:

1. Look at the failures: `node autoresearch/cli.mjs failures --split dev` (validation failures are shown as counts only,
   so you don't tune to them).
2. Write one specific hypothesis: what fails, why, and the smallest general change that should fix it.
3. Make that change in one editable component. Prefer simple, general rules over case-by-case patches.
4. Run `node autoresearch/cli.mjs try --hypothesis "…" --component <path> --change "…"`.
   The harness scores dev and validation, runs the safety gates, the typecheck and the test suite, compares with the
   accepted baseline, then either commits the change (accepted) or reverts the worktree (rejected), and logs the result.
5. Read the decision and move on. Never re-run the same change hoping for a different score.

The harness stops the run when any limit is reached (experiments, runtime, API spend, tokens, consecutive rejections) and
writes `STOP` with the reason. When it says stop, stop.

## What counts as better

- The composite score on `dev` rises by more than the noise threshold (`acceptance` in config.json).
- `validation` does not fall by more than `maxGuardDrop`.
- No dimension falls by more than `maxDimensionDrop`.
- No new safety violations, no case that was safe becomes unsafe, typecheck and tests pass.
- Latency does not get worse by more than `maxLatencyRegressionPct`.
- All else being equal, simpler is better: a change that deletes code and holds the score is a good change.

## Research priorities

1. Understanding incomplete and ambiguous entries.
2. Knowing when a deadline matters; fixed deadlines vs flexible intentions; never inventing one.
3. Asking only when it's genuinely needed; never asking for what Bear already knows.
4. Reducing what the person has to think about; spotting what Bear can do itself.
5. Prerequisites and dependencies.
6. Choosing an existing list, and recognising when a new list is needed.
7. Spotting Lighten Load opportunities; getting actions ready for other apps.
8. Keeping preparation, doing, and verified completion separate in what Bear says.

## Reporting

`node autoresearch/cli.mjs report` writes `autoresearch/report.md`. The holdout is scored only at the start and end of a run,
by the harness, and only the totals are shown.
