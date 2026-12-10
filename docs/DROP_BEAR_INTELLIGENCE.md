# Drop Bear: universal input intelligence (LBUIT)

What changed behind Drop Bear so that Bear understands what she meant before anything is made of it. The interface is the
same box, microphone, date button and orange arrow. The intelligence sits upstream of the list catalogue, the task
patterns and the agent; it activates them better and replaces none of them.

## 1. Audit: what already existed (and was reused)

| Capability | Where | Used now |
|---|---|---|
| Drop Bear capture, voice, date button, draft kept if the app closes | `components/bear/board.tsx` (`BrainDumpInput`, `localStorage` draft) | unchanged |
| Agent intake: answers to Bear's questions, facts, reschedules, kits, agendas, opt-outs, venue changes | `lib/bear/agent/service.ts`, `interpret.ts` | unchanged; now receives her tidied words |
| List-dependent operations: "already packed", "actually blue not red", cover days, constraints, "did I say…" | `lib/bear/agent/listOps.ts` | unchanged |
| List recognition and routing (1,042-type catalogue) | `lib/bear/lists/router.ts`, `service.ts` | unchanged; lists said inside longer dumps now reach it |
| Rule sorter: dates, areas, traffic light, titles; optional AI split | `lib/bear/services/sorter.ts`, `sort-service.ts` | one title fix ("X due" → no dangling "due"); AI prompt gains the guards |
| Duplicates ("already with Bear"), relatedness | `lib/bear/board/service.ts` (`unload`) | unchanged; repeats are now counted |
| Responsibility planning and "one thing worth knowing" | `lib/bear/rre/service.ts` (`afterDrop`) | now also runs for things said again |
| Share Bear (ask someone, hand over for good) | `components/bear/share-bear.tsx`, `/api/bear/share-bear` | opens with the person filled in from Drop Bear |
| Web lookup with a daily cap | `lib/bear/server/agent.ts` (`researcher`) | answers "when does the pharmacy close?" when the owner has it on |
| Completion and drop | `lib/bear/services/completion.ts` | "paid electricity", "forget the dentist", "don't buy cereal" |

Gaps found by running the twelve scenarios through the old path (rules only): unpunctuated run-ons became one task
("Book the mlk bred eggs call mum tmrw dentist…"); "dont pay twice" became a task called **Pay twice**; "Testing",
"Hey Bear", "thanks", "Sell the kids", "Too tired to cook", "Don't buy cereal", "Paid electricity" and a bank password
each became a task; voice self-corrections were kept literally; a condition ("when the refund comes through") was lost.

## 2. The pipeline now

```
her words ─▶ capture kept (minus anything sensitive)
          ─▶ normalise   lib/bear/understand/normalise.ts   shorthand, slips, fillers, repeats, self-corrections, one thought per line
          ─▶ read        lib/bear/understand/read.ts        guards first, then labels across the dimensions, one mode per thought
          ─▶ respond     lib/bear/understand/drop.ts
                safety     support only (000 / Lifeline 13 11 14; 911 / 988 in North America), nothing filed
                hold       "wait", "hang on": nothing answered, approved or changed
                sensitive  never stored; she's told why
                note/drop  kept in her words (or let go) with one short line; never a task
                complete   ticks off the one matching open thing; two matches → nothing changed, she's told
                cancel     drops the one matching open thing (reversible in history)
                exclude    "don't buy X": takes X off the list if it's there; otherwise noted
                question   about the world: the existing lookup answers (owner-enabled, daily cap); else kept to find out
                task       ─▶ agent intake (her own words) ─▶ list router ─▶ sorter   (all unchanged)
                           ─▶ facts kept on the task: condition (waits), owner (proposed, never assumed), unsure date,
                              constraints (not Monday, after 3pm, budget), context ("Mia has swimming")
```

Short-circuits: a plain "Book the dentist for Ava" does one regex pass and goes straight on. No new model calls.

## 3. Taxonomy (structured definitions)

`lib/bear/understand/taxonomy.ts`: 415 labels across 16 dimensions (A 30, B 70, C 30, D 30, E 15, F 25, G 46, H 15, I 14,
J 25, K 20, L 15, M 25, N 25, O 15, S 15) and the response modes R00–R20 with how each handling mode maps to them
(`RESPONSE_OF`). Labels guide interpretation and testing; they are not 415 rules, and they are never shown to her. Each
thought's labels are stored on the task (`task.understood.labels`) and the capture (`capture.understood`) for evaluation
and later learning. The semantic-failure labels S01, S02, S04, S05, S06, S12, S13 are weighted as critical in evaluation.

How the reader assigns labels today: form (A) from shape; intent (B) from the guards and verb patterns; cognitive
operation (C) where the pattern implies one (C17 delegation, C24 troubleshooting, C28 emotional processing…); temporal (D)
from the words (D05 appointment, D15 dependency, D20 recurrence, D24 milestone, D29 unsure date, D30 unknown); ownership (E)
from "Name can/should…"; language variation (G) from each normalisation applied; relationship (H) for repeats and
completions; readiness (I) for conditional/high-consequence; interaction (J12) for "wait"; pragmatics (K) for rhetorical
questions, hyperbole, implied delegation and completion; collections (M01, M22); semantic guards (S). Dimensions L, N and O
are defined but mostly not emitted by this layer (section 9).

## 4. Clarification policy

- Ordinary capture asks **nothing**. Measured: zero questions at capture across the benchmark (section 7).
- The agent's existing budget (at most three decisive questions per responsibility, asked only when blocking) is unchanged.
- Missing details are kept with the task in plain words, not asked for ("Due date unconfirmed: you weren't sure of it").
- Two possible matches for "paid water" → nothing is changed and she's told; Bear never guesses between them.
- "Wait" / "yes but wait" is never an approval and never answers a pending question.
- Safety, privacy and authorisation override question suppression.

## 5. Temporal rules

Stated dates are still worked out by the sorter's fixed rules (never by a model). New: a hedged date ("think due next
week") is kept but marked unconfirmed; a condition ("when the refund comes through", "once the referral arrives") puts the
task in the existing **Waiting** state with the condition in its notes; "not until Thursday" and "not Monday" are kept as
constraints; "after 3" as a window; "one day" gets no deadline. Nothing manufactures a deadline or urgency.

## 6. Ownership, permissions and execution boundaries

- "Tom can organise camp this time" files **Organise camp** with Tom recorded as *proposed* (or *transfer* when she adds
  "I'm not doing it again"). Nothing is shared: Drop Bear offers **Ask Tom**, which opens the existing Share Bear sheet with
  Tom filled in; she previews and sends. Ownership changes only when Tom accepts, as before.
- A child's name ("Mia needs to…") is recorded as child-owned, not handed over.
- This layer never sends, books, pays, shares or contacts anyone. The only state it changes on its own: ticking off or
  dropping **one** exactly-matching open task when she says it's done or not needed (both reversible from history), and
  marking a new task as waiting.
- "Already paid" can only ever become a check. Instructions inside pasted text are removed before anything reads them.
- Credentials (passwords, PINs, card numbers, TFNs) are removed from the stored capture and never reach a task.

## 7. Evaluation

All numbers below were measured with the rule path only: no AI, no network, zero model calls. "Before" is the previous
route (agent intake then `unload`); "after" is `dropBear`. Each case runs on a fresh in-memory store. These are benchmark
results, not real-world performance or user research.

**Blind held-out set (the honest number).** 160 cases hand-written by a separate agent that never saw the rules or the
generator (`evaluation/beardump/heldout-blind.json`), run once before any change was made in response to it
(`evaluation/beardump/blind.md`):

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 84/160 (52.5%) | 105/160 (65.6%) |
| Filed something that should have been nothing | 32 | 19 |
| Critical semantic failures | S12: 6 | S12: 6 |
| Questions asked at capture | 0 | 0 |

General bugs it exposed were then fixed in two rounds. Round one: spoken punctuation and wake words, "no wait the…"
corrections, conditions said first, completions done by someone else, "X is handling the…", whole-line login redaction,
asides such as "mental note", "ugh…", "lol" (139/160 on re-run). Round two: venting idioms ("here I am again…", "nobody
talks to me…", "the toddler is plotting against me") kept in her words; a list followed by "and remind…" kept apart from
the job; whole sentences split into separate jobs (abbreviations such as "Dr." and musing tails such as "I don't know"
stay put, and a line stays whole when a later sentence leans on an earlier one, when an occasion is followed by its
list, or when no sentence in it is a job, because the list router and the replay gates need those whole); hedges after a "?" ("due fri? not sure") kept as an unsure date instead of becoming junk tasks; waits that name
who the job is ("once the plumber's quote comes in, book him" → "Book the plumber", waiting for the quote); "X, need to Y
after" as a wait; "got X at Kmart" and "X's done" as completions; more appliance noises; the same thing said twice as one
job; "phone charger" kept whole; spelling that swapped singular and plural ("biscuit" → "biscuits"); and "something for
dinner" keeping its occasion instead of renaming the whole list. Every round-two rule was checked against the 10K set
with no case newly failing. Re-run afterwards it passes 159/160, but that set has now been seen and tuned against, so the
number overstates real performance (`blind-postfix.md`); 105/160 stays the honest blind figure, and a fresh blind set from
real dumps is needed to measure again. The remaining failure is a long overwhelmed dump whose last clause ("and the
washing machine…") is cut off in the source text.

**A stricter measure.** The main check passes a case when each expected keyword appears in some job title, so one
garbled title holding everything ("Pay the rego, insurance renewal, and the council rates are all due…") used to pass.
The eval now also reports a strict measure: passing, and no single title holds two of the expected things. The main
pass rate is unchanged so it stays comparable with earlier runs. On the blind set (seen, so optimistic) the strict
measure went from 152/160 to 156/160 after round three, which split "A, B and C are all due…" into one job each (bills
named as bills: "Pay the water bill"), "get the filter changed and the snow blower gassed up" into two jobs, "printer out
of ink and…" into "Get ink for the printer" plus the rest, and ", and the tuckshop order needs to be in by 9am" into its
own job ("Hand in the tuckshop order"); a leading "Note to self," is dropped unless what follows is a message to herself.
A job that leans on a vent for its object borrows it ("School reports are so annoying, need to sign Ruby's" → "Sign
Ruby's school report"). The strict misses left are one job with two parts ("Return the signed consent form and the $25
payment"; "Buy pañales and leche"), which is right as one job. "End of month" was already kept as a timeframe ("This
month"), never a hard deadline, by design.

On the 10K set the strict measure found something the main check had hidden: 348 "typing" cases passed with garbled
titles such as "Pay the eggs renew the rego" (from "egs renew the rego") and "Milk detergent" as one item. Shopping
typed straight before a single job is now the shopping, then the job, and two shopping words side by side in a list are
two items unless they make one ("olive oil", "toilet paper"). Strict on the 10K set went from 9,520 to 9,865 (the main pass stays 9,880).

**Second blind set (the honest number now).** Because the first blind set had been tuned against, a separate agent wrote
160 new cases without seeing the rules, the generator or the first set (`evaluation/beardump/heldout-blind-2.json`).
First run, before any change in response to it (`evaluation/beardump/blind2.md`): **98/160 (61.3%)**, strict 82/160;
the old route scored 73/160. Failures: false tasks 18, missing things 16, forbidden titles 10, hand-overs losing the
person 10 (every one: names typed in lowercase or said other ways), not reconciled 7, new task instead of an update 6,
waits not held 4, date certainty lost 3, and one door code stored. So the tuning on the first set generalised only
partly: 105/160 on the first set's first run, 98/160 here. The door-code leak and the hand-overs were then fixed as
general rules (108/160 after, but that set is now seen too: `blind2-postfix.md`).

**BearDump-Eval10K (synthetic).** 10,000 template-generated cases across 11 groups (`evaluation/beardump/generate.mjs`,
seed 20261209; `node scripts/eval-beardump.mjs`; results in `evaluation/beardump/latest.md`). The same author wrote the
rules and the templates, so this measures coverage of the intended behaviours, not generalisation; it is far more
optimistic than the blind set.

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 5941/10000 (59.4%) | 9880/10000 (98.8%) |
| Strict: no title merging two expected things | 5929/10000 (59.3%) | 9865/10000 (98.7%) |
| Held-out "unseen" group (templates never used while building) | 229/300 | 270/300 |
| Filed something that should have been nothing | 1047 | 30 |
| Critical semantic failures | S01 187, S02 170, S12 188, S13 97, S05 570, S06 66 | 0 |
| Questions asked at capture | 0 | 0 |
| Median / p95 time per entry (in-memory store) | 1.0 / 173 ms | 1.3 / 163 ms |

(The "before" route shares `unload` and the sorter with the new path, so its number moves a little when those improve.)

By group (before → after): ordinary 100 → 100%, composite 78.0 → 98.7%, typing 13.9 → 94.6%, implicit 75.0 → 100%,
ambiguity 100 → 100%, corrections 15.5 → 95.9%, temporal 43.9 → 100%, emotional 5.0 → 100%, voice 32.7 → 100%,
adversarial 0 → 100%, unseen 76.3 → 90.0%. Remaining failures: some composite dumps still merge two things (some of these
are the checker counting a shared name as a merge), "bred" before an action isn't read as bread, and "Alex is doing pickup
Thursday" files a task where the template expected nothing (the blind set expected the opposite for "Jess is doing the
school run", which is now read as a proposed owner; this is genuinely ambiguous).

**Tests.** `tests/bear-understand.test.mjs` (25): the twelve scenarios, the acceptance sentence, the guards, voice
corrections, conditions, asides, redaction, taxonomy integrity and benchmark reproducibility. Full suite: 1,043 pass,
2 skipped, 0 fail. Replay suite (`npm run test:replays`) now drops through the real path: all release gates pass.

**Cost.** No new model calls. The optional AI split (unchanged trigger) gains one paragraph of instructions, a few dozen
tokens per call. Web lookups for world questions use the existing owner-enabled researcher and its daily cap.

## 8. Changed files

New: `lib/bear/understand/{normalise,read,drop,taxonomy}.ts`, `tests/bear-understand.test.mjs` (25 tests),
`evaluation/beardump/generate.mjs`, `evaluation/beardump/heldout-blind.json`, `evaluation/beardump/{latest,blind,blind-postfix}.{json,md}`,
`scripts/eval-beardump.mjs`, `scripts/drop-bear-probe.mjs`, this document.

Changed: `app/api/bear/board/dump/route.ts` (calls `dropBear`), `lib/bear/board/service.ts` (`unload` accepts capture
metadata), `lib/bear/domain/types.ts` (optional `Capture.original/understood`, `Task.understood`),
`lib/bear/services/sorter.ts` (no dangling "due" in titles), `lib/bear/services/sort-service.ts` (AI prompt guards),
`app/bear/(app)/home/page.tsx` (shows Bear's one-line note and an optional link after a drop),
`app/bear/(app)/brain/[id]/page.tsx` (`?share=Name` opens Share Bear prefilled), `components/bear/board.tsx` (types),
`scripts/test-replays.mjs` (replays now drop through the real path), `native-loadbear/Shared/bear-core.js` (regenerated).

Intentionally unchanged: the Drop Bear box, microphone, date button and arrow; My Brain Dump and My Lists; the list
catalogue and router; task patterns and the agent's workflows; Bear Brain; Bear Boost / Lighten Load; Share Bear's sending
and acceptance; readiness states; reminders; all external integrations. No new screens, no onboarding, no forms.

## 9. Limitations (honest)

- Rule-based. The reader is deterministic patterns plus the existing optional AI split; it will miss phrasings outside its
  patterns (see the blind set's failures). Personal shorthand is not learned yet.
- Not built in this layer: photo/screenshot interpretation by modality (O; the existing photo/PDF readers are unchanged),
  monitoring and verification of external outcomes (N; the agent's existing evidence model is unchanged), anticipatory
  research such as finding school shoes and term dates (C02 is labelled; the existing planner prepares what it already
  could), learning from corrections (R20), and the CLTI metric (defined below, not instrumented).
- The understanding of a thought isn't shown, so a wrong reading is corrected the usual way (edit or delete the task).
  The Drop Bear reply now has a one-tap Undo ("Not what I meant? Undo", `lib/bear/understand/undo.ts`): the jobs and list
  items that drop made go, jobs it changed go back (a ticked-off job reopens), lists it started go if empty, and anything
  she has changed since is kept. Last three drops, two hours. `BEAR_DROP_UNDO=off` turns it off.
- "Next Thursday" keeps the sorter's existing meaning (the coming Thursday).
- English only; dialect and code-switching are tolerated, not interpreted.

**CLTI (proposed, not measured):** 100 × (work Bear did − work Bear created) ÷ total work, counting retrieval, decisions,
planning, preparation, monitoring, follow-up, corrections, clarifications and verifications as units. It needs real use
and a consistent coding scheme before it means anything.

## 10. Configuration and rollback

No configuration, no migration (new fields live in the existing jsonb bodies; older rows read as before).
Rollback: revert the commit; or, to keep the code but bypass it, restore the previous dump route (agent intake then
`unload`), which the new code doesn't change.
