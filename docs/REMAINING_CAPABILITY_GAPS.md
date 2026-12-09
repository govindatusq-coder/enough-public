# Remaining capability gaps

1. **Outlook calendar** is built but needs the owner to register the Microsoft app and set the environment variables (`docs/CALENDAR_INTEGRATION.md`), and has not been run against the real service. **No integration** for sending email, forms, booking or payment. Timed events, Google Calendar and availability are not built. Until one exists Bear prepares and hands off. Needs the owner's decision, credentials and authorisation per integration.
2. **Execution on screen**: no approval UI or place for the status card yet (nothing to approve until an integration exists). Wiring `applyConfirmation` to `confirmExecution` is not done.
3. **Context engine**: no household/context tables or generic relationship retrieval.
4. **Free-form outcome inference and plan generation by a model**: today patterns drive this; model-generated plans would go through `validatePlan`.
5. **Attention**: approval bundling and escalation timing are not built.
6. **Learning**: no preference confidence model, no timing adaptation beyond reminders.
7. **Measurement**: no independent real-email set; planning accuracy, autonomous completion and incorrect actions are unmeasured; LLM baselines not run.
8. **Operations**: later migrations not confirmed as applied to production; service-role key missing from the variable list (cron reminders and inbound/enterprise need it).
9. **Settings**: no screen listing remembered offer answers.
10. **Image-only emails** can't be read (no vision step).
11. **Document generation** (filling a school's own form) is not built.

## From the "completion engine" brief (what it asks for that is still open)
- **Connected discovery (email/calendar OAuth):** needs a Microsoft or Google app registration and the owner's consent, which the owner has decided not to do for now. Without it, responsibilities still come from what the person shares, forwards or adds in the Outlook panel.
- **Submission of forms:** no school system offers an API we can use. Handoff only.
- **Subscription entitlements / pricing:** not built (no payment screens by design); no cost-per-household instrumentation yet.
- **Work-removed metrics:** form counts are recorded; a verified-completions-per-household report is not built.
- **Targets in the brief** (95% extraction, 99% approval compliance, 90% happy-path completion) are not claimed: the synthetic suites pass, real-world reliability is unmeasured.
- **The 50% time-saving test with 10 to 20 working parents** has not been run; it needs participants (the study framework exists, off by default).
- **Mental Load Relief (December 2026):**
  - **Gaps:** a standing yes on the other person's side (today she marks a kind of job as theirs after they accept one, and they say yes to each; `lib/bear/board/standing.ts`), scoped standing permission, a single state record per responsibility, are not built. One attention rule now covers iPhone and browser notifications and the top of Drop Bear (`lib/bear/attention/arbiter.ts`); replies to her shares and what the background job finds that could go wrong without her now follow it too. Proactive Help's in-app suggestion already fits it: one at most under a Drop Bear reply, never alongside a tip or question, none on a hard day, three a day at most; Bear Helps is a page she opens. Jobs waiting on a delivery or reply now have a watch contract with the other way and the last safe day, and a warning planned for the phone (`lib/bear/rre/monitor.ts`). What she told Bear about people, leave, form details, system facts and the providers she used now expires and can be seen and forgotten item by item (`lib/bear/memory/context.ts`). Jobs she does on a steady rhythm (not just bills) are spotted from her done jobs and the next one offered through Proactive Help (`lib/bear/understand/repeats.ts`). A hold-back she corrects with “another …”, how often her hand-overs get a yes, and choosing rest are learned from; the burden model has 12 dimensions; so that job isn't held back again. In-app hand-overs count as handed over once the other person says yes, and they get reminders for a dated job they accept. Preparing at the moment of the drop is built (`BEAR_PREPARE_ON_DROP`). Prepared material has one read-only view across its five stores, and Bear's own notes are redone (or flagged, for gift shortlists) when the date, wording or chosen way changes, or after 14 days.
  - **Level 5 ("done for you"):** not feasible for any job until a booking, payment or sending integration exists.
  - **Status and measures:** see `docs/load-bear/23-mental-load-relief.md`.
