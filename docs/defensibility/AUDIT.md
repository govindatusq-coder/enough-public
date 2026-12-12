# Load Bear: existing system audit, gap analysis and minimal-change plan

Deliverables 1 to 3 of the AI independence and commercial defensibility brief (December 2026).

**Method.** Three read-only reviews of the code at commit `5eba4d8`:
- the AI layer;
- the responsibility engine;
- security, privacy, operations and commercial instrumentation.

Each finding was then checked against the code before anything was changed. Two findings were downgraded after checking; the reasons are under "Findings reassessed".

**Status words.**
- **Implemented**: works and has tests.
- **Partial**: some of it exists, or it exists without tests.
- **Missing**: not built.
- **Needs checking**: could not be confirmed from the code alone.

**Priorities.**
- **P0**: security, privacy, data integrity or unauthorised execution.
- **P1**: dependency, reliability or cost risk.
- **P2**: proprietary intelligence and user value.
- **P3**: commercial and distribution readiness.

Other documents already cover parts of this audit; they are not repeated here:
- docs/RESPONSIBILITY_ENGINE_ARCHITECTURE.md, RESPONSIBILITY_DATA_MODEL.md, RESPONSIBILITY_STATE_MACHINE.md
- docs/EXECUTION_AND_APPROVAL_SECURITY.md
- docs/security/*
- docs/acquisition/*
- docs/AI_EVALUATION_FRAMEWORK.md
- docs/REMAINING_CAPABILITY_GAPS.md

---

## Deliverable 1: existing system audit

### Category 1: the 15 AI-wrapper risks

| # | Requirement | Existing implementation | Files | Status | Evidence | Risk | Recommended change | Pri | Size |
|---|---|---|---|---|---|---|---|---|---|
| 1.1 | Platform encroachment | The value sits in persistent responsibilities, reminders, Share Bear, a 144-system catalogue and 20 workflow contracts, not in text generation. | lib/bear/systems, agent/workflowRegistry.ts, sharebear/ | Partial | See the replication test in DEFENSIBILITY.md | Assistants with memory and tasks overlap with capture | Keep investing in persistence, coordination and verified completion; see Deliverable 6 | P2 | – |
| 1.2 | Low barriers to entry | The rules engine, catalogue, benchmark (1,827 cases) and relief policy took sustained work. | lib/bear/understand, engine, autoresearch | Partial | Rules-only dev split 720/898 | Visible screens are easy to copy | Strengthen what is not visible: evaluation sets and household learning | P2 | – |
| 1.3 | AI vendor dependency | `StructuredModelProvider` covers about half of all model call types. Chat and 4 web-lookup factories call the vendor SDK directly. | ai/provider.ts, ai/chat.ts, ai/web-lookup.ts | Partial | AI audit §1–2 | One vendor's outage or price change hits chat and research directly | Role-based model map and provider selector (C-6); chat and web interfaces (C-7) | P1 | M |
| 1.4 | Margin erosion | Per-service daily caps. Web budget of $2 per user per day. Usage is logged for some services. | ai/spend.ts, routes | Partial | AI audit §5 | Triage, chat and capture are not priced; no total cap | Usage on every call, cost per call, an optional total budget (C-8) | P1 | M |
| 1.5 | Weak customer retention | Reminders, Proactive Help, recurring rhythms and learned windows exist. There are no retention metrics. | systems/insights.ts | Partial | Owner summary has no cohorts | Retention cannot be measured | Activation and retention counts in the owner summary (C-12) | P3 | S |
| 1.6 | Weak intellectual property | docs/acquisition/IP_INVENTORY.md exists. | docs/acquisition | Partial | Not legally reviewed | Ownership claims unverified | Lawyer review (owner action) | P3 | – |
| 1.7 | Distribution disadvantage | App Store submission prepared; enterprise API behind a flag. | docs/launch, app/api/v1 | Partial | No partners | No channel beyond direct | Out of scope until real users validate value | P3 | – |
| 1.8 | Feature commoditisation | Features are tied to the responsibility model rather than standalone prompts. | lib/bear/engine | Partial | – | – | Apply the feature rubric to new work (RUBRIC.md) | P2 | S |
| 1.9 | Hallucinations and factual errors | Rules run first. Zod checks every model output. Word-provenance checks on sorting and page events. Search URLs must appear in returned results. | services/sort-service.ts, page-events.ts, lookup.ts | Implemented | AI audit §3 | Free-text chat replies are unchecked | Keep; chat stays advisory | P1 | – |
| 1.10 | Model degradation | Only one live-model eval (sign-up check, about 52 notes). Everything else is rules-only. | scripts/signup-ai-eval.mjs | Partial | autoresearch config mode `rules` | A model change could silently worsen extraction | A paid live-model regression run, with approval (C-13) | P1 | M |
| 1.11 | Privacy and data security | RLS on all 40 `bear_` tables. AI consent gate. Deletion. Private-notes rule. | supabase/migrations, ai/consent.ts | Partial | Security audit §1–8 | Household share leaked notes (fixed, C-1). Robot account key (C-4). No data export | C-1, C-4, C-9 | P0 | S–M |
| 1.12 | Prompt injection | The "untrusted data" clause existed in 2 prompts. Tool allowlist, strict schemas, MandateGuard on external effects. | ai/general-schema.ts, chat-tools.ts, agent/mandateGuard.ts | Partial → improved | AI audit §7 | Triage, page reader, lookup, research and chat could be steered into internal writes | Clause added to all content-reading prompts (C-5, done) | P0 | S |
| 1.13 | Excessive autonomy | Every external effect (send, open bank, calendar write) needs her tap. Standing permission is flagged and narrow. | agent/service.ts, engine/standing.ts | Implemented | See "Findings reassessed" | – | Keep | – | – |
| 1.14 | Service outages | Rules fallbacks for text capture, sorting, chat and moment chat. Photo, PDF and triage have no fallback. No circuit breaker. | services/*, server/context.ts | Partial | AI audit §4, §6 | AI outage means no photo/PDF reading | Clear message already shown; second-provider failover after C-6/C-7 | P1 | M |
| 1.15 | Uncontrolled agent costs and execution | Per-service caps. Web budget. Execution idempotency (Graph mail, Twilio token, 3 attempts). | spend.ts, sharebear, agent | Partial | Share Bear had no SMS cap (fixed, C-2). `Promise.race` timeouts don't cancel calls | Fixed SMS cap; AbortSignal (C-10) | P0/P1 | S–M |

### Category 2: model-independent architecture

| Requirement | Existing | Status | Gap | Change |
|---|---|---|---|---|
| 2.1 Target architecture | Rules and engine first, then the model behind an interface for extraction | Partial | Chat and web bypass the interface | C-7 |
| 2.2 Provider interface | `StructuredModelProvider.extract`, `ProviderError` taxonomy, `FakeProvider` | Partial | No tool-loop or web-search interface; Anthropic types in two routes | C-7 |
| 2.3 Model routing | Per-call `model` override; coach and sign-up use a cheaper model | Partial | Default model string in 7 places; provider hardcoded | C-6 |
| 2.4 Prompt registry | Hand-written ids (`triage-1`, `chat-1`); one hashed prompt | Partial | Ids don't change when prompts change | C-11 (hash the template text) |
| 2.5 Portability acceptance tests | 130 tests run against `FakeProvider` | Partial | No test proves chat and research run on a non-Anthropic provider | C-7 adds them |

### Category 3: the seven moats

| Moat | What exists | Strength today |
|---|---|---|
| 3.1 Prompt engineering | About 15 prompts with schemas and checks | Weak as a moat (copyable); useful as quality |
| 3.2 Interface and experience | Drop Bear, Got a Moment?, Lighten Load, Bear Brain, Share Bear; low-friction onboarding | Moderate; screens are copyable, the flow and restraint less so |
| 3.3 Brand and trust | Approval before anything leaves; AI consent; plain privacy policy | Early; no real users yet |
| 3.4 Specialised workflow library | 20 workflow contracts, 23 routes, 11 load patterns, 10 RRE kinds, 144 systems | Strongest technical asset |
| 3.5 Proprietary evaluation datasets | 1,827-case benchmark (encrypted holdout), eval200, blind sets | Real but synthetic; no real-user data |
| 3.6 Household responsibility intelligence | Profile, learned windows, area learning, expiring context | Partial; learning has gaps (reset coverage, expiry) |
| 3.7 Distribution and partnerships | None | Missing |

### Category 4: responsibility engine

The responsibility review found the model already rich, but held in four parallel places:
- `task.load`
- `task.rre`
- `task.agent`
- `task.sorted`, `understood` and `readiness`

`services/responsibility-state.ts` joins them read-only.

| Requirement | Existing | Status | Gap | Pri |
|---|---|---|---|---|
| 4.2 Responsibility record | Task plus load, rre, agent and sorted fields; provenance at extraction level | Partial | Household system not on the task; patterns in 3 places | P2 |
| 4.3 Readiness state | `checkTransition` (engine/state.ts), advisory and flag-gated | Partial | Readiness and status are written directly in 5 places | P2 |
| 4.4 Deadline intelligence | `sorted.deadlineSource`, `rre.deadlineSource`, `understood.unsureDate`, `dueDateBasis` | Partial | Fragmented; reminder timing ignores "inferred" | P2 (C-14) |
| 4.5 Dependency engine | Goal DAG with `goals.actionable()` | Partial | `agentAct` doesn't use it; completing a parent closes prerequisites without evidence (completion.ts:37) | P2 (C-15) |
| 4.6 Clarification engine | `MAX_QUESTIONS=3`, one question per reply | Implemented | – | – |
| 4.7 Contextual prioritisation | Priority engine, burden model (12 dimensions), relief policy | Implemented | – | – |
| 4.8 Got a Moment? / Lighten Load | Built, tested, benchmarked (relief 8/8) | Implemented | – | – |
| 4.9 Share Bear | SMS delegation with state machine; household shares | Implemented | Fixed: notes leak, SMS cap. Open: Share Bear COMPLETED not stored as completion evidence | P2 |
| 4.10 Completion verification | Evidence records; provider-confirmed sends | Partial | Calendar event id not stored (execution.ts:90,103) | P2 |

### Category 5: unit economics

| Requirement | Existing | Status | Gap |
|---|---|---|---|
| 5.1 Cost observability | `ai_inferences` with usage for 6 services; health estimate | Partial | 8 call types log no usage; retries lose usage; two pricing sources |
| 5.2 Conventional code first | Rules run before any model for text, sorting, chat routing and lists | Implemented | – |
| 5.3 Context optimisation | Email cleaning; image downscaling | Partial | Every photo goes to 2 parallel calls (captures/route.ts:59-62) |
| 5.4 Caching | Prompt cache on extract; research, sign-up and coach keyed to content | Partial | No content hash on re-uploaded photos or PDFs |
| 5.5 Cost budgets | Web budget of $2 per user per day; per-service daily counts | Partial | No total AI budget |
| 5.6 Commercial analytics | Owner summary (counts only) | Partial | No activation, retention or cost per active household |

### Category 6: learning loop

| Requirement | Existing | Status | Gap |
|---|---|---|---|
| 6.2 Preferences | Profile prefs, area learning, rre preferences, learned windows | Partial | `resetLearning('all')` misses areaLearning and rre preferences |
| 6.3 Natural signals | Relief events, Something's wrong / Dismiss, corrections, hold-back corrections | Implemented | – |
| 6.4 Cognitive labour | 12-dimension burden model | Implemented | Not validated with real users |
| 6.5 Metrics | Proactive Help funnel, A/B readout | Partial | No outcome metrics from real users |
| 6.6 Friction budget | Attention arbiter (2 pushes a day, one suggestion) | Implemented | – |
| 6.7 Benchmark (500+) | 1,827 cases, 10 scoring dimensions, encrypted holdout | Implemented (synthetic) | Not real-user data |
| 6.8 Controlled improvement | AutoResearch loop with holdout protection | Implemented | – |

### Category 7: risk management

| Requirement | Existing | Status |
|---|---|---|
| 7.1 Risk register | Threat model and known limitations | Missing → RISK_REGISTER.md added |
| 7.2 Commercial validation | Study framework (off by default) | Partial |
| 7.3 Privacy-preserving analytics | Counts only; pseudonymous study export; no third-party SDKs | Implemented. Exception: `reminder_snoozed.detail` free text (needs checking) |
| 7.4 Incident management | security/INCIDENT_RESPONSE.md, RUNBOOK.md | Partial: no paging or monitoring |
| 7.5 Strategic review | – | Missing → RUBRIC.md decision gate added |

### Security and privacy (cross-cutting, from the security review)

| Item | Status | Pri |
|---|---|---|
| `withBear` on 152 of 164 routes; the other 12 use their own checks | Implemented | – |
| RLS on every `bear_` table; static guard test | Implemented (test added, C-3) | P0 |
| Robot account derives from `serverSecret()`, which borrows `ANTHROPIC_API_KEY` | Partial. Now flagged by health and the runbook (C-4); re-keying needs approval | P0 |
| Raw database errors shown to users | Fixed (C-3b) | P0 |
| User data export | Missing (C-9) | P1 |
| Retention schedule | Missing | P1 |
| AI consent `at` comes from the client; no history | Partial (C-9) | P1 |
| Delete-my-data doesn't revoke Google/Microsoft grants | Partial | P1 |
| Secret comparisons not timing-safe (cron, health, summary) | Partial | P2 |
| libvips (LGPL) missing from the dependency inventory | Partial | P3 |

### Findings reassessed after checking the code

- **"MandateGuard is not a gate"** (responsibility review): downgraded from P0 to P2.
  - The only caller of `agentAct` is `POST /api/bear/agent/[id]`, which runs when she taps a button on that exact action. So `tapped=true` is true.
  - With no mandates loaded, every external effect lands on "needs her tap", and she has tapped.
  - Every external send therefore still needs her explicit action.
  - What is true: the guard log records decisions rather than enforcing standing permissions (there are none in use), and the "open your bank" result isn't checked (opening a link is her action, not Bear's).
  - Kept as hygiene: pass real mandates once standing permissions widen.
- **"Unauthenticated SMS sends via `cron/share-bear`"** (security review): downgraded from P0 to P2.
  - The route sends only follow-ups that are already due, at most once per 10-minute window (database lock).
  - That is the same thing the 15-minute scheduler does; an outside caller cannot add texts, choose recipients or change wording.
  - `cron/reminders` has the same owner-approved design, documented in the route and workflow.
  - Requiring a secret now would stop Share Bear follow-ups unless the owner adds `BEAR_CRON_SECRET` to both GitHub and Vercel, so it is listed as an owner decision.

---

## Deliverable 2: architecture gap analysis

**Current AI dependencies.**
- One vendor (Anthropic) for:
  - extraction and triage (through the interface);
  - chat and all web research (direct SDK);
  - server-side web search and fetch tools.
- Without the vendor, these keep working:
  - typed capture, sorting and lists;
  - reminders, Share Bear, Lighten Load and Got a Moment?;
  - all stored data.
- Photo, PDF and email triage stop, with a clear message.

**Existing proprietary assets.**
- Workflow library: 20 contracts, 23 routes, 144 systems.
- Rules-first understanding layer.
- Relief policy and burden model.
- Attention arbiter.
- Benchmark: 1,827 cases with an encrypted holdout and a 10-dimension scorer.
- Share Bear state machine.
- MandateGuard and execution idempotency.

**Missing abstractions.**
- A tool-loop (chat) interface.
- A web-search and fetch interface.
- A role-based model map.
- Prompt versions derived from content.
- A logging wrapper that records usage and cost for every call.

**Security vulnerabilities.**
- Fixed in this round:
  - household share notes;
  - SMS spam vector;
  - raw database errors;
  - injection clauses.
- Open:
  - robot account secret (needs the owner);
  - timing-safe compares;
  - `SECURITY DEFINER` search_path (needs checking).

**Data management weaknesses.**
- No user export.
- No retention schedule.
- Learning reset misses two stores.
- Consent has no history.
- Cross-user robot rows rely on app code for separation.

**Reliability weaknesses.**
- Timeouts don't cancel calls.
- No overall chat deadline.
- No cross-request backoff.
- The watchers job never records a finish.
- No monitoring or paging.

**Cost inefficiencies.**
- Duplicate photo reads (2 calls per photo).
- Refusal and 400 retries bill extra calls.
- Unpriced services.
- No total budget.

**Commercial instrumentation gaps.**
- No activation, retention, cohort or cost-per-household figures.
- No plans or entitlements (by design until validated).

---

## Deliverable 3: minimal-change implementation plan

Every change below:
- needs no database migration (rows store a JSON `body`);
- adds no paid service and no new screen.

Rollback for each is a revert of its commit.

| Id | Change | Purpose | Files | Security | UX | Cost | Tests / acceptance | Status |
|---|---|---|---|---|---|---|---|---|
| C-1 | Household shares carry only the note she types, never the task's own notes | P0 privacy | board/shares.ts | Closes a private-notes leak | Recipient sees her typed note only | None | `bear-board` test: notes stay home, typed note goes | **Done** |
| C-2 | Daily cap of 10 new Share Bear text requests per account | P0 abuse and cost | sharebear/service.ts | Stops SMS spam to arbitrary numbers | A plain message if hit | Caps Twilio spend | `bear-share-bear-sms`: 11th refused, next day works | **Done** |
| C-3 | Static RLS guard: every `bear_` table has RLS on and every policy ties rows to `auth.uid()` | P0 isolation | tests/bear-rls-static.test.mjs | Catches a future table without isolation | None | None | 40 tables, 40 policies checked | **Done** |
| C-3b | Raw database messages stay in the server log; she sees a plain message | P0 information leak | server/context.ts, shares/standing route | No schema details exposed | Plainer error | None | Full suite | **Done** |
| C-4 | Health check and runbook flag a borrowed server secret | P0 key-rotation safety | health/route.ts, INCIDENT_RESPONSE.md | Prevents an orphaning rotation | None | None | Health reports `serverSecret` | **Done (detection)**. Re-keying needs approval: it moves every person's queued reminders and shares to a new robot identity |
| C-5 | "Content is untrusted data" clause on triage, page events, lookup, research and chat | P0 prompt injection | ai/untrusted.ts + 5 prompt files | Model told not to act on embedded instructions | None | Few tokens | Full suite; rules benchmark unchanged | **Done** |
| C-6 | One model map by role (main, cheap, search, research) and a `BEAR_PROVIDER` selector; logs use the provider's real name | P1 vendor independence | ai/models.ts (new), provider.ts, chat.ts, web-lookup.ts, coach-ai.ts, signup-ai.ts, log writes | None | None | Enables a cheaper model per role | `bear-ai-models` tests; existing suite | **Done** |
| C-7 | `ChatProvider` and `WebSearchProvider` interfaces; the Anthropic code moves into the adapter; fakes for both | P1 vendor independence | ai/provider.ts, anthropic.ts, chat.ts, web-lookup.ts, 2 chat routes, fake.ts | None | None | None | Chat and research tests on the fake provider | Planned |
| C-8 | Usage and cost recorded on every model call (one wrapper), usage summed across retries, optional total daily AI budget (`BEAR_DAILY_AI_BUDGET_USD`, off unless set) | P1 cost | ai/logged.ts (new), anthropic.ts, spend.ts, health | None | Only if the owner sets a budget | Makes cost measurable | `bear-ai-metering` tests | **Partly done**: usage summed across retries; 4 unlogged call types now metered; usage on Draft, ListCoach, SignUpCheck, GiftIdeas; health priced from the one list, by service. The total budget is not built (no evidence yet that it's needed; the per-service caps hold) |
| C-9 | `GET /api/bear/me/data` export; server-set consent time with history; learning reset covers every store | P1 privacy rights | me/data route, services/profile.ts, adaptive/service.ts | Data portability (APP 12) | None (Settings link later) | None | `bear-privacy-rights` tests; browser check of the Settings button | **Done**: Download my data (JSON, her rows plus her Share Bear requests and shares; sign-in tokens and push keys left out); consent timed by the server with history and notice version; reset covers word learning and inferred preferences (stated ones kept). Revoking Google/Microsoft grants on delete is not done |
| C-10 | `AbortSignal` through the provider; overall chat deadline | P1 cost and reliability | provider.ts, anthropic.ts, chat.ts, 4 callers | None | Faster failure | Stops billing for abandoned calls | Timeout tests | **Partly done**: `signal` passes through `extract`; the existing `Promise.race` callers and the chat deadline are not changed yet |
| C-11 | Prompt version = hash of the template text | P1 evaluation traceability | logging wrapper from C-8 | None | None | None | Changing a prompt changes its id | **Done for metered calls** (`promptVersion`, digits ignored); services that log themselves keep their hand-written ids |
| C-12 | Activation, 7/28-day retention and cost per active household, counts only, in the owner summary | P3 commercial | systems/insights.ts | Counts only | None | None | Insights tests | Planned |
| C-13 | Live-model regression run on a small labelled set | P1 model degradation | scripts | – | – | **Paid: needs approval** (about $1–3 per run) | Scores per prompt version | Needs approval |
| C-14 | One deadline view (`due`: date, kind hard/soft/inferred, source), read by reminders and risk | P2 | domain + reminders/timing.ts | None | None | None | Inferred dates get gentler reminders | Planned |
| C-15 | Prerequisites close only with their own evidence; `agentAct` uses `goals.actionable()` | P2 integrity | engine/completion.ts, agent/service.ts | None | None | None | Parent done ≠ prerequisites done | **Partly done**: steps closed with their job now record `closedWith` (not shown as separately confirmed); a Share Bear or household "done" is stored as the helper's word (`source:'helper'`, inferred), no longer as hers. `agentAct` and `goals.actionable()` not changed. The provider's event id stays out of the append-only log by design (tests/bear-execution.test.mjs); keeping it on the task instead is deferred |

### Owner decisions (not done without approval)

- **Robot account re-key.** Set `BEAR_SERVER_SECRET`. Copying the current value keeps everything working and makes rotation safe. A fresh value needs a planned move of queued reminders and shares.
- **Cron secret on `cron/share-bear` and `cron/reminders`.** Requires `BEAR_CRON_SECRET` in GitHub and Vercel first.
- **Paid live-model regression runs (C-13).**
- **Retention periods.** A legal and product decision.
