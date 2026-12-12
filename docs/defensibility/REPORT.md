# AI independence and defensibility: evaluation results and final report

Deliverables 5 and 7, 12 December 2026. Five releases, all live on the production web app:

| Commit | What it did |
|---|---|
| `5d6431e` | Security and privacy fixes |
| `bda96a9` | Model map and metering |
| `9f35943` | Privacy rights |
| `66ca306` | Completion evidence |
| (this report) | Documents |

## Deliverable 5: evaluation and regression results

| Check | Baseline (5eba4d8) | After (66ca306) | Status |
|---|---|---|---|
| Typecheck (`tsc --noEmit`) | clean | clean | Passed |
| Lint (changed files) | clean | clean | Passed |
| Unit and scenario tests (`npm test`) | 1267 pass, 0 fail | 1282 pass, 0 fail | Passed |
| Native core bundle up to date | yes | yes | Passed |
| AutoResearch dev split (rules-only, 898 cases) | 720 passed, composite ≈ 86.85 | 720 passed, composite ≈ 86.85 | Passed (no change; the composite moves in the second decimal with machine speed, which the scorer counts) |
| Relief benchmark (8 scenarios) | no failed checks | no failed checks | Passed |
| Browser check: Settings "Download my data" | – | renders in the existing style; downloads a JSON file; no page errors | Passed |
| Live: unauthenticated export and health requests refused | – | both return 401; privacy page shows the download line | Passed |
| Validation and holdout splits | – | – | Not executed (holdout is reserved; running it for routine changes would spend it) |
| Live-model regression (extraction quality on the real model) | – | – | Blocked: paid, needs approval (AUDIT C-13) |
| RLS against a real Postgres database | – | – | Requires external integration (the static guard runs instead) |
| Reduced cognitive labour, retention, willingness to pay | – | – | Requires real-user validation |

### New tests (15)

| File | Tests | What they check |
|---|---|---|
| `tests/bear-rls-static.test.mjs` | 3 | Every `bear_` table has RLS on, and every policy is tied to `auth.uid()` |
| `tests/bear-ai-models.test.mjs` | 3 | Model per role, setting overrides, unknown provider turns AI off |
| `tests/bear-ai-metering.test.mjs` | 4 | One row per metered call, tokens recorded, no content; failures still logged; prompt version follows wording not date |
| `tests/bear-privacy-rights.test.mjs` | 3 | Export holds her rows only, with no tokens or push keys; consent timed by the server with history; full reset |
| `tests/bear-board.test.mjs` | +1 | Task notes never travel with a share |
| `tests/bear-share-bear-sms.test.mjs` | +1 | 11th text request in a day refused; works the next day |

Added assertions inside existing tests:
- steps record `closedWith`;
- a helper's "done" is stored as the helper's word.

## Deliverable 7: final implementation report

### Summary of changes

**Security and privacy.**
- Household shares no longer copy her private task notes.
- Share Bear text requests are capped at 10 per account per day.
- Raw database errors no longer reach the screen.
- A static RLS guard test.
- Five content-reading prompts now treat outside content as data, not instructions.
- The health check and runbook warn before a key rotation that would orphan queued reminders.

**Model independence.**
- One model map by role, with a provider selector.
- The real provider name in every AI log row.
- No model names left in the services.

**Cost.**
- Tokens are added up across retries.
- Every previously unlogged call type is metered.
- Usage is recorded for four more services.
- Health prices cost by service from the single price list.
- `extract` accepts an AbortSignal.

**Privacy rights.**
- Download my data.
- AI consent timed by the server, with history and the version of the wording she saw.
- The learning reset now covers every store.

**Responsibility engine.**
- Steps closed with their job say so.
- A helper's "done" is recorded as theirs.

**Documents** (docs/defensibility):
- AUDIT.md (Deliverables 1 to 3);
- RISK_REGISTER.md;
- RUBRIC.md (rubric and decision gate);
- DEFENSIBILITY.md (Deliverable 6);
- this report.

### Files created

- lib/bear/ai/models.ts
- lib/bear/ai/logged.ts
- lib/bear/ai/untrusted.ts
- lib/bear/services/export.ts
- 4 test files
- 5 documents

### Files modified

44 files, including tests and documents:
- AI layer: provider, anthropic, chat, web-lookup.
- Services: profile, completion, adaptive, sharebear, shares, the 5 prompt files.
- Routes: health, me/data, standing, board, share-bear, chat, moment chat.
- Settings component and privacy page.
- Docs: runbook, incident response, spec.

### Database migrations

None. New fields live in the existing JSON `body`:
- `aiConsentHistory`
- `closedWith`
- the `helper` evidence source

Old rows read as before.

### New dependencies and paid services

None.

### Security improvements

See the summary above.

**Reassessed, not changed:**
- The MandateGuard "not a gate" finding. Every external effect already needs her tap.
- The unauthenticated `cron/share-bear` finding. It can only send what is already due, once per window.

The reasons are in AUDIT.md.

### Performance and cost

- Each metered call adds one small database insert.
- Health's cost estimate now matches the web budget's price list.
- No model or prompt change affects output length.
- The injection clause adds roughly 60 tokens to five prompts.

### Preserved functionality

Nothing she sees changed except:
- the "Download my data" button;
- one privacy-policy sentence;
- a household share no longer carrying the task's own notes. She still adds a note in the share sheet.

Drop Bear, Got a Moment?, Lighten Load, Bear Brain, Share Bear, lists, systems, patterns and readiness states are unchanged.

### Remaining limitations and deferred items

**Model independence.**
- Chat and web research still call the vendor SDK directly (C-7).
- No second adapter exists.

**Cost.**
- No total AI budget (C-8 remainder).
- Duplicate photo read.
- Cancellation not wired into the existing timeouts.

**Responsibility engine.**
- One deadline view (C-14).
- Guarded transitions.
- `goals.actionable()` in the agent.
- The provider event id kept on the task.

**Privacy.**
- No retention schedule.
- Google/Microsoft grants not revoked on delete.
- Timing-safe secret comparisons.

**Commercial.**
- No activation or retention counts (C-12).
- No real users.

**Needs the owner.**
- `BEAR_SERVER_SECRET`.
- `SUPABASE_SERVICE_ROLE_KEY`.
- Cron secret decision.
- Lawyer review.
- Approval for paid live-model runs.

### Recommended next priorities

1. Real users: run the study with 10 to 20 households, with activation and retention counts on.
2. The owner actions above.
3. C-7 (chat and web interfaces).
4. C-14 (one deadline view).
5. C-13 (live-model regression), with approval.
