# Independent holdout set (`holdout-independent.jsonl`)

700 brain-dump entries for evaluating the Load Bear responsibility classifier.

## Who wrote it and how

An AI agent (Claude) wrote it in one session. The agent had no view of how the classifier works. Under `lib/bear/intel/` it opened only `lib/bear/intel/seeds/patterns.json` (pattern id, domain, category, title). It did not open the rest of `lib/bear/intel/`, `lib/bear/intel/data/`, `docs/intel/AUTHORING.md` or `scripts/intel/`, and it did not search the repo for their contents. The expected labels come from the pattern titles plus the author's reading of each entry. They were not checked against the classifier's output.

## Format

One JSON object per line:

```json
{"id":"H0001","text":"...","expect":["FIN-12-005"],"kind":"single","note":"..."}
```

- `expect`: 1–3 pattern ids, each of which counts as a correct reading. The most specific id comes first. For `none` it is `[]`.
- `kind`:
  - `single`: one responsibility.
  - `abbrev`: heavy shorthand or typos.
  - `multi`: two distinct responsibilities; `expect` lists the main id for each.
  - `none`: not a household responsibility (feelings, jokes, facts, junk).
  - `ambiguous`: genuinely unclear; `expect` lists the plausible ids.
- `note`: why the item has its label. For `single`, `abbrev` and `multi` items the note is mostly the expected patterns' category and title.
- The lines were shuffled with a fixed seed.

## Counts

By kind:

| kind | count |
|---|---|
| single | 480 |
| abbrev | 80 |
| multi | 60 |
| none | 50 |
| ambiguous | 30 |
| **total** | **700** |

By domain of the first `expect` id (the 50 `none` items have no domain):

| domain | single | abbrev | multi | ambiguous | total |
|---|---|---|---|---|---|
| EDU | 69 | 12 | 15 | 8 | 104 |
| HLT | 69 | 11 | 7 | 3 | 90 |
| FIN | 68 | 11 | 7 | 3 | 89 |
| GOV | 68 | 12 | 10 | 4 | 94 |
| SPT | 68 | 12 | 5 | 1 | 86 |
| RET | 69 | 11 | 5 | 1 | 86 |
| HHD | 69 | 11 | 11 | 10 | 101 |

All 84 categories appear as the first `expect` id of at least one `single` item. Across all items, 617 of the 1,008 pattern ids appear somewhere in `expect`.

## Caveats

- **Synthetic, not real user data.** The entries were invented to look like how Australian (Queensland-first) parents type. They are not real user entries, and how often each kind of entry appears here does not match real usage. All names are made-up first names.
- **Same model family as the catalogue authors.** An AI model from the same family that wrote the pattern catalogue wrote this set. It may share that model's habits of phrasing and labelling, so it is less independent than a set written by people.
- **One annotator, no adjudication.** Each label is one reader's judgement. Where several readings were defensible the author listed up to three ids, but some borderline items will still be wrong or incomplete.
- **Pattern titles were visible to the author.** The text avoids copying titles verbatim (no entry equals a title), but some entries use similar wording.
