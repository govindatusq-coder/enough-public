# Load Bear: commercial defensibility report

Deliverable 6, December 2026. This report assesses Load Bear against the nine categories of the brief, without overstating anything.

**The single most important limit on every claim below:** Load Bear has no real users yet. Every quality figure comes from:
- synthetic benchmarks;
- automated tests;
- the owner's own use.

None of it is evidence of demand, retention or willingness to pay.

## Summary

| | |
|---|---|
| **Current strengths** | **Responsibility management over time.** Reminders, Share Bear with a state machine, the relief policy, Lighten Load and Got a Moment? all work without any AI model. |
| | **A large domain library.** 20 workflow contracts, 23 routes, 144 household systems and 11 load patterns. |
| | **Disciplined safety.** Every external effect needs her tap. Approval and idempotency are recorded. Row-level security covers every table, with a test. |
| | **A real benchmark.** 1,827 cases with an encrypted holdout. |
| **Remaining wrapper dependencies** | **Reading inputs.** Photo, PDF and email reading uses one AI vendor. |
| | **Chat and web research** call that vendor's SDK directly. |
| | **Only one live-model check** exists (the sign-up check). |
| **Proprietary assets** | The workflow library and catalogue. |
| | The rules-first understanding layer. |
| | The relief policy, burden model and attention arbiter. |
| | The benchmark and scorer. |
| | The Share Bear and MandateGuard execution design. |
| **Unvalidated assumptions** | That families will hand over responsibilities rather than just capture them. |
| | That reduced cognitive labour is felt and valued. |
| | That anyone will pay. |
| | That the 12-dimension burden model matches real experience. |
| **Technical risks** | The robot account's borrowed secret (owner action). |
| | Four parallel task models. |
| | No monitoring or paging. |
| | Vendor-specific chat and web code. |
| **Commercial risks** | No distribution channel. |
| | A general assistant could cover capture for free. |
| | No retention data. |
| **Highest-value next steps** | See the end of this report. |

## The nine categories

1. **AI-wrapper risks.**
   - Status: 2 of 15 controlled (hallucination checks, excessive autonomy); the other 13 are partly controlled. None is backed by real-user evidence.
   - Fixed this round:
     - the private-notes leak;
     - Share Bear SMS abuse;
     - prompt injection on five content-reading prompts;
     - raw database errors;
     - the missing RLS guard.
   - See AUDIT.md, Category 1.
2. **Model independence.**
   - Partial. The model choice is now set in one place, by role, with a provider selector, and the logs record the real service.
   - Chat and web research still need their own interfaces (AUDIT C-7) before a second vendor could be added.
3. **Seven moats.**
   - Strongest: the workflow library and household responsibility intelligence.
   - Moderate: the evaluation sets (real but synthetic) and the interface.
   - Weak: prompt engineering.
   - Early: brand and trust.
   - None: distribution.
4. **Responsibility engine.**
   - Rich but split across four models.
   - This round:
     - steps now record when they closed with their job;
     - a helper's "done" is recorded as their word, not hers.
   - Open:
     - one deadline view;
     - guarded transitions;
     - `goals.actionable()` in the agent.
5. **Unit economics.**
   - Every model call is now measurable, including retries, with cost by service from one price list.
   - Rules run before any model.
   - Open:
     - a total budget (not needed yet);
     - the duplicate photo read;
     - cancelling abandoned calls end to end.
   - No real cost per household exists yet, because there are no households.
6. **Learning loop.**
   - Natural signals, relief events and corrections are captured.
   - The reset now clears every kind of learning.
   - The benchmark exceeds 500 cases.
   - Missing: real-user outcome metrics.
7. **Risk management.**
   - Risk register created (RISK_REGISTER.md).
   - Incident runbook extended for key rotation.
   - Analytics are counts only, with no third-party SDKs.
   - Missing: monitoring and paging.
8. **Phased plan.**
   - Phase 0 (audit) is done.
   - Phase 1 (dependency and critical risk) is largely done.
   - Phases 2 to 6 are below.
9. **Defensibility tests.** See below and RUBRIC.md.

## Defensibility tests

These were assessed from the code and tests. Evidence is noted where it exists.

- **9.1 If the AI vendor disappeared tomorrow:**
  - These keep working:
    - all stored data;
    - typed Drop Bear (rules), lists and Bear Brain;
    - reminders and notifications;
    - Share Bear;
    - Lighten Load and Got a Moment?;
    - drafts she writes herself;
    - deletion and export.
  - These stop, with a plain message:
    - reading photos, PDFs and forwarded email;
    - AI drafting;
    - chat (falls back to rules routing);
    - web research.
  - Evidence:
    - all 1,282 automated tests run without any real AI service (about 130 of them use a stand-in model);
    - the rules-only benchmark scores 720 of 898 dev cases.
  - A second vendor needs AUDIT C-7 first.
- **9.2 If a competitor copied every visible prompt and screen:**
  - Hard to reproduce:
    - the workflow library and catalogue;
    - the responsibility ontology (load graph, relief levels, burden model);
    - the decision logic (priority engine, attention arbiter);
    - the benchmark;
    - the Share Bear execution infrastructure.
  - Not hard to reproduce:
    - the prompts;
    - the screens;
    - photo extraction.
  - Customer trust, validated personalisation and distribution do not exist yet.
- **9.3 If a general assistant offered free extraction:**
  - Strong answers:
    - persistent ownership with reminders that respect her attention budget;
    - Share Bear hand-overs that track the other person's answer;
    - Lighten Load's "what can I do in 10 minutes".
  - Weak answers:
    - chat;
    - one-off web research;
    - plain capture.
- **9.4 Does it get better with use?**
  - Yes in mechanism:
    - learned windows and rhythms;
    - area learning;
    - corrected hold-backs;
    - remembered household people and providers.
  - Unproven with real people.
  - There are no artificial switching costs: export and deletion are one tap.
- **9.5 Highest outcome level.**
  - Level 6 (managed over time): reminders, rhythms.
  - Level 5 (outcome verified): Share Bear answers, provider-confirmed Outlook sends.
  - Most features reach Level 2 or 3.
  - Level 4 (executed) exists only where she taps send.
- **9.6 Acquisition value.**
  - Technical potential: proprietary logic, evaluation infrastructure, privacy maturity.
  - Commercially demonstrated value: none yet. No paying customers, retention, distribution or brand recognition.
  - Do not describe Load Bear as acquisition-ready.

## Highest-value next steps

1. **Real users (the biggest gap by far).**
   - Run the existing study framework (off by default) with 10 to 20 households.
   - Measure:
     - first meaningful value;
     - day 7 and day 30 retention;
     - completed responsibilities;
     - reported relief.
   - Turn on activation and retention counts first (AUDIT C-12).
2. **Owner actions that close P0 and P1 risks.**
   - Set `BEAR_SERVER_SECRET`.
   - Add `SUPABASE_SERVICE_ROLE_KEY`.
   - Get a lawyer review of the privacy policy and terms.
3. **Chat and web interfaces (C-7).** These finish model independence.
4. **One deadline view (C-14).** Fewer wrong-time reminders on inferred dates.
5. **A paid live-model regression run (C-13), with approval.** This catches model degradation before she does.
