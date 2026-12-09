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

RESULTS_PLACEHOLDER

## 8. Changed files

New: `lib/bear/understand/{normalise,read,drop,taxonomy}.ts`, `tests/bear-understand.test.mjs` (22 tests),
`evaluation/beardump/generate.mjs`, `evaluation/beardump/heldout-blind.json`, `evaluation/beardump/{latest,blind}.{json,md}`,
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
  A dropped task can be restored from history, but the Drop Bear reply has no one-tap Undo.
- "Next Thursday" keeps the sorter's existing meaning (the coming Thursday).
- English only; dialect and code-switching are tolerated, not interpreted.

**CLTI (proposed, not measured):** 100 × (work Bear did − work Bear created) ÷ total work, counting retrieval, decisions,
planning, preparation, monitoring, follow-up, corrections, clarifications and verifications as units. It needs real use
and a consistent coding scheme before it means anything.

## 10. Configuration and rollback

No configuration, no migration (new fields live in the existing jsonb bodies; older rows read as before).
Rollback: revert the commit; or, to keep the code but bypass it, restore the previous dump route (agent intake then
`unload`), which the new code doesn't change.
