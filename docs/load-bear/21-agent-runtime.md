# Agent runtime

This is how the agent works, following the workbook `research/agent-workbook/Load_Bear_Agent_Architecture.xlsx`. Nothing on screen was redesigned. The new state appears inside the existing cards: the agent card on a task, amber pills on triage cards, the Share Bear message, and home notices.

## Where it lives (`lib/bear/agent/`)

| Part | File | What it does |
|---|---|---|
| Workflow registry | `workflowRegistry.ts`, `data/workflows.json` | Holds the 20 workflow contracts (S, P, K, R, O, Q, C, B, F, W, M, D, T, A, I, H, L, Y, X, V), imported by `scripts/import-agent-workbook.py`. A task stores only its own workflow, route, risk tier, source quote and confidence. The shared logic is loaded by key. |
| Route adapters | `routes.ts`, `routeAdapters.ts` | Hold the 23 external-app routes. Each button opens a target that's already filled in (see the route rules below). A field Bear couldn't verify is listed as missing. |
| Goal plan | `goals.ts`, `goalDecomposer.ts` | Turns one capture into linked steps (see the goal-plan rules below). |
| Permission guard | `mandateGuard.ts` | Applies the four tiers to every action, in plain code outside the AI. See the permission rules below. |
| Checker | `deterministicCritic.ts` | Plain code, no AI. See the checker rules below. |
| Watchers | `backgroundWatcher.ts` | Stored "check at" times. Run when she captures something, when she opens the app, and on the 15-minute schedule (`/api/bear/cron/watchers`). Uncertain sends are reconciled first. Follow-ups back off and land before the latest safe moment. Each watcher says when it can't see the data it needs. |
| Applying it | `service.ts`, `sync.ts`, `listOps.ts`, `staged.ts`, `mirror.ts` | Intake on Drop Bear, the chat screen and the AI chat; one next action on the task page. Keeps the goal and watches in step with what happened. Handles the routing cases that depend on existing lists, staged triage batches, and copies to the indexed tables. |

## The rules

**Routes**
- The calendar route (CAL) changes one occurrence only, never a series unless she asks.
- The phone route (TEL) only dials a number from her contacts or an official source.
- The bank routes (Y, M) never link to a bank.

**Goal plan**
- **Link types:** hard, optional, alternative or conditional.
- **Working backwards:** each step's latest safe moment is the due time minus lead time, transit and handover. An unknown lead time stays unknown.
- **When something changes:** only the steps after it reopen, and verified steps are kept.
- **A changed requirement** replaces the old step, and the old evidence never closes the new requirement.

**Permission tiers**

| Tier | What it covers |
|---|---|
| 0 | Private notes never reach anything shared unless she promotes them herself. |
| 1 | Preparation that can be undone. |
| 2 | A standing permission she set herself: approved merchant or payee, spending limit, address, allowed substitutions, price no more than 10% above the quote, not expired or revoked. |
| 3 | Her one tap. Needed for heightened risk, messages outside the household, money, and anything that can't be undone. |

A "permission" found in a notice, email or text never counts.

**Checker**
- Catches duplicates within 48 hours, or with the same retry key.
- Flags overlaps, and gaps under 20 minutes between places, as conflicts.
- Enforces the task states: Captured, Prepared, Ready, Running, Awaiting evidence, Verified, plus Blocked, Waiting for approval and Waiting for a person.
- **Strict completion:** sending a message, opening a link or starting a checkout never verifies anything. A step is verified only by the right kind of evidence about the right thing. Delivered to one house is not "at Dad's by Thursday".

**What the badges mean**
- **Verified:** independent evidence for every part of the commissioned outcome.
- **You confirmed:** done on her word.
- **Awaiting evidence:** still waiting.

## Database (`supabase/migrations/20261129120000_bear_agent_runtime.sql`)

- **New tables:** `workflow_contracts` (the 20 contracts), `goals`, `staged_actions`, `evidence_records` (append-only), `watches`, `mandates` (from her only), `intake_items` and `calendar_events`, all owner-only.
- **Privacy guard:** a database trigger refuses a share of a private task unless she promoted it.
- **One-tap approval:** `bear_commit_staged_batch` commits a triage batch in one transaction and can't run twice.
- **Delete my data** now covers the new tables.
- **Before the SQL is run:** the app keeps working, because each task holds its own agent state.
- **Tested** on a throwaway Postgres: `scripts/test-agent-migration.sh`.

## Tests

| Command | What it covers |
|---|---|
| `npm run test:replays` | The 13 pilot replays and 24 routing cases, with simulated providers, a mock clock and injected failures. Writes a risk-tier scorecard to `evaluation/replays/latest.md`. It's part of `npm run verify` in CI. The run fails on any unauthorised effect, a premature-closure rate above 0.5% in any tier, any duplicate write, or any case failing its pass condition. |
| `tests/bear-agent*.test.mjs` | Unit and flow tests. |
| `scripts/test-bear-agent.mjs` | Real-browser walkthrough. |

Simulated results are labelled as simulated and never count as provider evidence in the app. The workbook's 99% verified completion is a product target. Replays can't establish it: they show behaviour against fixtures, not live outcomes.

## Not live-verified

- **Outlook:** sending, Sent Items readback and cancelled-invite lookup are built for Microsoft Graph, but tested only against simulated Outlook.
- **Shopping, booking and payment:** there are no live connections, so automatic actions under a standing permission run only against simulated providers. In the app, every external action is her tap.
- **Triage pills:** they need the AI reading service, so they're checked in unit tests, not in the browser walkthrough.
