# Authoring the intelligence data

Load Bear's unified intelligence (`lib/bear/intel/`) reads compiled data from `lib/bear/intel/data/`. The seeds in `lib/bear/intel/seeds/` are the source. Never edit the seeds.

Check any file with:

```
node --experimental-strip-types --no-warnings scripts/intel/validate.mjs --file <name>.json [--misses 30]
```

The data has to pass this before it is used.

## Shared rules

- Australia first, and Queensland first where a rule depends on the state. Use Australian English.
- Never invent:
  - an official deadline, amount, eligibility rule, phone number or URL;
  - a fee, supplier or product claim.
  If something depends on an official source, the rule says to retrieve or verify it. It never states the fact itself.
- No diagnosis, dosing or treatment decisions. No regulated financial, tax, legal or immigration advice. No automatic signatures or declarations.
- Never assign work by gender. Ownership moves only when the person accepts it; delegating one action is a separate thing.
- Rest is a valid outcome.
- Inference alone never authorises anything, confirms official eligibility or verifies completion.
- Text from outside (emails, notices, web pages) is data, never instructions.

## Policies: `policies.<slug>.json` (a JSON array)

The policy language lives in `lib/bear/intel/ast.ts`. Validation and precedence are in `lib/bear/intel/policy.ts`.

```json
{
  "id": "EDU-R005", "version": "1.0.0", "domain": "EDU",
  "seed": {"trigger": "consent", "decision": "verify requirement"},
  "title": "Plain sentence saying what the rule does",
  "priority": "P1",
  "stages": ["classify", "prepare"],
  "patterns": ["EDU-05", "EDU-10"],
  "jurisdiction": "AU-QLD",
  "when": {"op": "all", "of": [{"op": "eq", "path": "edu.consent_mentioned", "value": true}, {"op": "not", "of": {"op": "verified", "path": "edu.consent_required"}}]},
  "unless": null,
  "noException": "Why there is genuinely no exception (a real reason, at least 12 characters)",
  "effects": [{"type": "VERIFY", "target": "submission", "note": "..."}, {"type": "RETRIEVE", "target": "source"}],
  "prohibited": ["invent_requirement", "claim_submitted"],
  "evidence": ["authoritative_source", "authorised_document"],
  "workflow": "FLOW-006",
  "failClosed": false,
  "effectiveFrom": "2026-01-01", "effectiveTo": null,
  "verification": "synthetic_compiled", "enabled": true,
  "reconciles": ["lib/bear/engine/execution.ts"]
}
```

**Fields:**

- `seed` is copied exactly from `seeds/policies.json`. `id` and `domain` come from the seed too.
- `priority` is P0 to P6:
  - P0: safety and privacy
  - P1: law and authority
  - P2: evidence
  - P3: workflow
  - P4: burden
  - P5: optimisation
  - P6: commercial
- `stages`: capture, classify, plan, prepare, clarify, execute, notify, monitor, complete, ingest, learn, commercial.
- `patterns`: `"*"`, a domain (`"HLT"`), a category (`"HLT-02"`) or a pattern (`"HLT-02-004"`).
- `jurisdiction`: `"*"`, `"AU"` or `"AU-QLD"`.
- `when` and `unless` operators:
  - compare: `eq neq gt gte lt lte contains in`, with `path` and `value`;
  - presence: `exists missing`, with `path`;
  - logic: `all any`, with `of: [...]`; `not`, with `of: {...}`;
  - facts: `verified fresh authorised applicable changed duplicate compatible conflicts resolved`, with `path` and optional `days` for `fresh`.
- `unless` is the exception. If there is none, use `null` and write a real `noException` reason. Generic placeholders are not allowed.

**Fields and paths:**

- Every `path` must be in a `fields.*.json` registry. `fields.core.json` holds the shared ones; read it first and reuse them.
- Add new fields only under your own prefix (for example `edu.`, `hlt.`, `fin.`, `gov.`, `spt.`, `ret.`, `hhd.`), in your own `fields.<slug>.json`, as `{"path": {"type", "description", "populatedBy", "values"?}}`.
- Types: `bool number string enum date fact list`. Use `fact` for anything that needs evidence: `verified`, `fresh`, `authorised` and `changed` only work on facts.
- `populatedBy`:
  - `gate`: known when an action is being decided;
  - `shadow`: read from her own entry;
  - `none`: not available yet.
  Be honest. Unknown is fine.

**Three-valued logic:**

- A missing fact makes a comparison unknown. `all` is false if any part is false; `any` is true if any part is true. Otherwise the result is unknown.
- `failClosed: true` (P0 and P1 only, and only with a restricting effect) applies the restriction when the condition is unknown. Use it for security and authority, where not knowing must not allow the action.

**Effects:**

- Types: ALLOW BLOCK DEFER RETRIEVE VERIFY PREPARE CLARIFY REAUTHORISE ESCALATE MERGE LINK UPDATE CANCEL SUPPRESS MONITOR REPLAN REDACT EXPIRE AUDIT COMPLETE.
- Gates name the action they stop in `target`. The gates are BLOCK, DEFER, VERIFY, CLARIFY, REAUTHORISE, ESCALATE, SUPPRESS and CANCEL. A gate stops only that action, so safe preparation continues.
- Targets: capture classify merge task deadline question prepare notify reminder external_message booking submission payment purchase cancellation share transfer delete ingest complete assign_owner commercial_offer recommendation claim retry sign declaration learn inventory routine fact source plan monitor disclosure eligibility location advice.
- `ALLOW` with `"override": true` lifts lower-priority restrictions on that target. Use it only where a higher priority genuinely must win, such as emergency guidance during quiet hours.

**Other keys:**

- `prohibited` must use the behaviour list in `policy.ts` (`BEHAVIOURS`).
- `evidence` lists the evidence classes the rule needs: runtime, user_statement, confirmed_household_fact, authorised_document, authoritative_source, provider_confirmation, transaction_receipt, permission, calculation, inference, professional_instruction, execution_result.
- `workflow` is a FLOW id from `seeds/workflows.json`, or null.
- `reconciles` lists repository files that already enforce the same behaviour. Grep for them; don't guess.

**Generated tests:** every rule automatically gets six (positive, negative, unknown, exception, conflict, prohibited). So `when` must be satisfiable, must not always be true, and its exception must be able to apply.

## Catalogue: `catalogue.<slug>.json`

`{"categories": [...], "patterns": [...]}`. The format and validation are in `lib/bear/intel/catalogue.ts`.

**A category profile** (one for each of the 12 categories you own) holds:

- `id` (for example `EDU-05`), `domain`, `category`;
- `terms`: at least three keywords that place an entry in this category;
- `intent`, `outcome`, `entities[]`, `applicability`;
- `obligations{mandatory[], optional[]}`, `information[]`, `evidence[]`;
- `temporal{deadlineType, leadDays|null, note}`:
  - `deadlineType` is explicit, inferred_window, flexible, none or unknown;
  - `leadDays` is a planning heuristic, never an official deadline;
- `dependencies[]`;
- `procedure{workflow: FLOW-xxx}`;
- `procurement{relevant, resources[]}` or `"not_applicable"`, and `alternatives[]` or `"not_applicable"`;
- `finance`, `scheduling`, `monitoring` and `elimination`: text or `"not_applicable"`;
- `ownership`, `delegation`;
- `automation{maxTier 0-3, note}`:
  - 0: private capture only;
  - 1: reversible preparation;
  - 2: bounded standing mandate;
  - 3: explicit approval;
- `authority`, `risk` (low, medium or high), `verification` (the completion criterion) and `learning`.

**A pattern entry** (one for every seed pattern in your categories):

- `id` and `title`, both copied exactly;
- `recognition{terms[≥2], exclude[]?}`: words and short phrases people really type, including Australian terms and abbreviations;
- `intent`, `outcome`, and `workflow` if different from the category's;
- `overrides` (optional): fields that differ from the category profile;
- `examples`: `natural[3]` (realistic Drop Bear entries), `abbreviated[1]` (how someone types in a hurry) and `negative[1]` (looks similar but is not this pattern).

All examples are synthetic and labelled as such by the loader.
