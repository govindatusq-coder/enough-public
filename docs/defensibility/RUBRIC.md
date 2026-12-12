# Feature assessment rubric and development decision gate

Use the rubric to rank work. It does not replace customer evidence: a high score on paper is not demand.

## Decision gate (answer before any substantial feature)

1. What specific cognitive labour does it remove?
2. Is it a real user problem or a speculative capability?
3. Could ordinary code solve it more reliably?
4. Does it strengthen Load Bear's own intelligence: the workflow library, the responsibility model, evaluation sets or household learning?
5. Does it need information she hasn't already given?
6. Does it add or remove friction (taps, questions, notifications)?
7. What are its privacy and execution risks? Does anything leave without her tap?
8. What does it cost to run, per active household per month?
9. How will a successful outcome be verified?
10. How will real user value be measured?
11. Does it duplicate something that already exists?
12. Is it needed now?

Defer anything that adds complexity without demonstrated, or plausibly testable, value.

## Rubric (0 to 5 each)

Dimensions: model independence, proprietary intelligence, domain specificity, persistent context, execution, outcome verification, cognitive labour reduction, reliability, privacy and security, commercial differentiation, retention potential, cost efficiency.

### Current major features (December 2026)

These scores are evidence-based judgements from code and synthetic tests. None is backed by real-user data.

| Feature | Indep. | Proprietary | Domain | Context | Exec. | Verify | Labour | Reliab. | Privacy | Differ. | Retention | Cost | Highest outcome level |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Drop Bear (typed) | 5 | 4 | 5 | 4 | 1 | 1 | 4 | 4 | 4 | 3 | 4 | 5 | 2: decision supported |
| Drop Bear (photo/PDF triage) | 1 | 3 | 5 | 3 | 1 | 1 | 4 | 3 | 4 | 3 | 3 | 2 | 3: action prepared |
| Lighten Load / Got a Moment? | 5 | 4 | 5 | 4 | 2 | 2 | 4 | 4 | 4 | 4 | 4 | 5 | 3: action prepared |
| Reminders and proactive timing | 5 | 4 | 4 | 4 | 3 | 2 | 3 | 3 | 4 | 3 | 4 | 5 | 6: managed over time |
| Share Bear (SMS and household) | 5 | 4 | 5 | 4 | 4 | 3 | 4 | 4 | 4 | 4 | 4 | 3 | 5: outcome verified (her helper's reply) |
| Agent drafts and send (Outlook) | 2 | 4 | 4 | 4 | 4 | 4 | 3 | 3 | 4 | 3 | 3 | 3 | 5: provider-confirmed send |
| Chat | 1 | 2 | 3 | 2 | 1 | 1 | 2 | 3 | 3 | 1 | 2 | 2 | 1: information organised |
| Web research on tasks | 1 | 2 | 3 | 2 | 0 | 1 | 3 | 3 | 3 | 2 | 2 | 2 | 2: decision supported |

### What the scores say

- **Strongest:** Share Bear, reminders and Lighten Load. They are model-independent, domain-specific and manage responsibilities over time.
- **Weakest:** chat and web research. They are wrapper-like (one vendor, little proprietary logic, low outcome level). Don't add features there until the vendor-independence changes (AUDIT C-6, C-7) are in.
- **Biggest gap across all features:** real-user evidence of reduced cognitive labour.
