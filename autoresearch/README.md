# Load Bear AutoResearch

A development-only research loop for Load Bear's intelligence, following Karpathy's AutoResearch method: one bounded change,
a fixed evaluation, keep it only if it is measurably better and safe, otherwise revert, and record everything.
It never touches the live app, a database, the network, `main` or a deploy.

## Layout

```
autoresearch/
  program.md            the research agent's brief (edited by the owner)
  config.json           limits, acceptance rules, weights, editable and protected paths
  cli.mjs               the harness (bench, holdout:init, baseline, eval, failures, try, start, report, status)
  benchmark/            the cases and how they're made (protected)
    build.mjs           builds dev/validation from existing sets + new families; --holdout writes holdout.enc
    families.mjs        new scenario families (synthetic)
    vocab.mjs, util.mjs names, places and calendar helpers (separate pools for the holdout)
    dev.jsonl, validation.jsonl, holdout.enc, summary.json
    LABELS.md           what every expect key means and which dimension it scores
  evaluator/            how a case is run and scored (protected)
    run-case.mjs        runs one case through the real Drop Bear path with mocked outside services
    score.mjs           ten dimensions, the effort proxies, the safety gates
    evaluate.mjs        runs a split; fingerprints the protected files
    holdout.mjs         AES-256-GCM encryption for the holdout; the key lives outside the repo
  experiments/          one note per experiment
  results.tsv           every experiment, accepted or not
  baseline.json         the accepted score to beat (moves only on acceptance)
  baseline-original.json  the score before any experiment
  report.md             written by `cli.mjs report`
```

## One command

```
node autoresearch/cli.mjs start --tag <name>                 # headless agent loop (needs a budget in config.json)
node autoresearch/cli.mjs start --tag <name> --agent none    # worktree only; a person or session runs `try` by hand
```

`start` makes a git worktree beside the repo on branch `autoresearch/<name>`, takes the baseline there if needed, then
repeats: the research agent proposes one change (it may only edit `editable` paths), and the harness (not the agent) runs
the typecheck, the evaluation and the test suite, then keeps or reverts the change and logs it. It stops at any limit.
Nothing is merged.

## Files built from allowed files

`sorter.ts`, `dates.ts`, `router.ts` and `interpret.ts` are also built into the iPhone app (`native-loadbear/Shared/bear-core.js`).
That copy is listed under `derived` in `config.json`: before every experiment is scored, the harness rebuilds it with
`node scripts/build-native-core.mjs`, so it always matches the change. It is committed with an accepted experiment and
reverted with a rejected one, and never counts as an out-of-scope edit.

## How the holdout is kept from the research agent

- It is encrypted; the key is in `~/.loadbear-autoresearch/holdout.key` or `AUTORESEARCH_HOLDOUT_KEY`, never in the repo.
- The agent runs with `AUTORESEARCH_AGENT=1` and an empty key variable; the harness refuses holdout commands in that mode
  and `readKey()` returns nothing.
- The agent's tools exclude reading the key and the holdout file, the web, and any shell command except evaluation,
  failure listing and read-only git.
- The harness re-checks the fingerprint of the benchmark, evaluator, config and program after every agent turn, and stops
  the run if anything changed, and stops if `baseline.json` differs from its committed version. A halted experiment is
  reverted before the harness stops, so nothing half-applied is left behind.
- Harness-written files (`baseline.json`, `results.tsv`, `experiments/`, `report.md`, `STOP`) are never counted as part of
  an experiment; any other file outside the editable scope makes the experiment fail and be reverted.
- Limitation: the log files (`results.tsv`, `experiments/`) are committed after every experiment, so tampering shows in
  `git log`, but nothing physically stops an agent with shell access editing them between commits.
- Limitation: on one machine this is policy plus encryption, not a hardware boundary. For a stronger boundary, keep the key
  only in CI and score the holdout there.

## Scoring

See `benchmark/LABELS.md`. The composite is the weighted mean of ten dimensions (weights in `config.json`). Rules mode
(the default) makes no model calls and costs $0 per evaluation. AI mode (`evaluation.mode: "ai"`) would need a key and a
budget, and is not wired to run unattended.
