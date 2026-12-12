# Load Bear risk register

A living register: update it when a control changes, a risk materialises or at each review.

**Ratings.**
- Likelihood and impact: L (low), M (medium), H (high).
- Detectability: how quickly we would know.
- **Type**: A means an assessed risk; I means a verified incident.

To date there are no verified incidents with real users: there are no real users yet. The verified defects found in the December 2026 audit are recorded as A, with the fix as evidence.

**Owner and review.**
- "Owner" means the app's owner unless a role is named.
- Next review: **12 March 2027**, or at the first 50 real households, whichever is sooner.

| Id | Risk | Category | L | I | Detect | Existing controls | Residual | Proposed mitigation | Evidence | Status | Type |
|---|---|---|---|---|---|---|---|---|---|---|---|
| R1 | A general assistant (phone OS or chat app) offers free capture and reminders | Platform competition | H | H | Slow | Persistent responsibilities, Share Bear, workflow library, relief policy | H | Prove outcomes beyond capture with real users (DEFENSIBILITY.md) | No user data yet | Open | A |
| R2 | People stop using it after the first week | Customer retention | M | H | Medium (no metric yet) | Reminders, Proactive Help, rhythms | Unknown | Day 7 and day 30 retention counts (AUDIT C-12); first study | Not measured | Open | A |
| R3 | People won't pay | Willingness to pay | M | H | Slow | None (no plans by design) | Unknown | Price tests only after retention is shown | commercial/ is hypothetical | Open | A |
| R4 | Visible screens and prompts are copied | Feature replication | H | M | Slow | Value sits in the engine, catalogue and evaluation sets | M | Keep proprietary work off the client | IP_INVENTORY.md | Open | A |
| R5 | No channel to reach families | Distribution | H | H | Fast | App Store submission prepared | H | One partner pilot after real-user evidence | – | Open | A |
| R6 | Private household detail reaches someone it shouldn't | Privacy | L (after fix) | H | Medium | RLS on every table (static test), private-notes rule, consent gate, counts-only analytics | L | Data export, retention schedule, consent history | Household-share notes leak found and fixed Dec 2026 | Mitigated | A |
| R7 | Leaked AI key exposes queued reminders and shares in the robot account | Security | L | H | Slow | Key held only in Vercel; health now flags the borrowed secret | M | Owner sets `BEAR_SERVER_SECRET`; later move robot data to server-only tables | AUDIT C-4 | Open (owner) | A |
| R8 | Bear sends, books or pays something she didn't mean | Agent reliability | L | H | Fast | Every external effect needs her tap; idempotency keys; duplicate guard; "Bear won't send twice" | L | Keep MandateGuard central as standing permissions widen | agent/service.ts, mandateGuard.ts | Controlled | A |
| R9 | AI or SMS costs spike | Financial costs | M | M | Medium | Per-service daily caps; web budget of $2 per user per day; Share Bear cap of 10 per day | M | Usage and cost on every call; optional total budget (C-8) | spend.ts | Partly controlled | A |
| R10 | The AI vendor changes price or terms, or has an outage | Provider dependency | M | H | Fast | Rules fallbacks for text, sorting and chat; provider interface for extraction | M | Role map and selector (C-6); chat and web interfaces (C-7) | AI audit | Open | A |
| R11 | A model update quietly worsens extraction | Model degradation | M | M | Slow | Rules-first; zod checks; benchmark (rules-only) | M | Paid live-model regression run (C-13, needs approval) | Only one live eval | Open | A |
| R12 | Breach of the Privacy Act (APPs), Spam Act or App Store rules | Regulatory exposure | M | H | Slow | Privacy policy to APP; consent; deletion; SMS only on her tap | M | Lawyer review; data export (APP 12); retention schedule | LEGAL_REVIEW.md | Open (owner) | A |
| R13 | Four parallel task models drift apart | Technical debt | M | M | Medium | Read-only joined state view | M | One deadline view (C-14); guarded transitions | Responsibility audit | Open | A |
| R14 | Twilio, Outlook, Google or Apple changes break a flow | Integration dependency | M | M | Fast | Adapters with mocks; handoff fallback (her own phone or mail app) | L | Keep handoff fallbacks | sharebear/sms.ts, agent routes | Controlled | A |
| R15 | Reminders stop and nobody notices | Operational continuity | M | H | Medium | Health check, GitHub schedule goes red on total failure | M | Monitoring or paging; watchers record finishes | INCIDENT_RESPONSE.md | Open | A |

## Incident procedures

docs/security/INCIDENT_RESPONSE.md covers detection, containment, rotation (now including the server-secret warning), assessment, notification and recovery. Specific cases:

- **Incorrect or duplicate external action.**
  - Look up the handoff record and its idempotency key in `task.agent.handoffs` and `bear_responsibility_events`.
  - Tell her plainly what went and to whom.
  - Pause the route with its feature flag.
- **Provider outage.**
  - Text capture, sorting and chat fall back to rules automatically.
  - Photos and PDFs show "AI is off" wording; nothing is lost.
  - Health shows the failure rate.
- **Cost spike.**
  - Health shows 24-hour tokens and, with prices set, a dollar estimate.
  - Lower `BEAR_DAILY_WEB_BUDGET_USD`, or turn web lookups off.
- **Data corruption.**
  - Migrations are additive with rollback SQL.
  - Supabase point-in-time restore (owner's plan permitting).
- **Model degradation.**
  - Switch `BEAR_MODEL` back to the last good model (no deploy needed).
  - Re-run the benchmark.
