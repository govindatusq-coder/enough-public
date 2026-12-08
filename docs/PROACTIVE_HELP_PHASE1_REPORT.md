# Proactive Help: Phase 1 implementation report

Load Bear's proactive intelligence layer, built on the 144 Bear Systems. Phase 1 only: the catalogue, the four onboarding taps
plus Settings, matching tasks to systems, one quiet suggestion in Drop Bear, and building a system up a little at a time.
Phases 2 and 3 (acting on time, day, season and event triggers; notifications; learning from behaviour) are **not** built.

## 1. Summary

- **Catalogue.** All 144 systems are in `lib/bear/systems`, numbered 001–144 and named exactly as supplied. Each one has every field
  the spec asks for: its own fields, plus its group's defaults for the rest. A readable copy, generated from the code, is in
  `docs/BEAR_SYSTEMS_CATALOGUE.md`.
- **Onboarding.** Four skippable tap screens come after the existing questions: what she'd like help with, who's at home, her
  usual week, and when help is welcome. Settings has a Proactive Help section, and existing users can opt in there.
- **Drop Bear.** After she drops something, Bear may show one quiet line under the result, for example "Suggested: Staples
  Groceries · Build my staples list · Dismiss". Bear's own rules decide this, with no AI call.
- **Building a system.** The light sheet shows what she already said, common items she can tick, and one question. It saves
  into her ordinary lists without duplicating anything. Collections and staples are never turned into to-dos.
- **Verified:** 10 new unit tests (990 of 992 pass overall, 2 skipped as before), lint, typecheck, the replay release gates, a
  production build, and a 6-step real-browser check. **Not done:** a test on a real phone, and a production release (that
  waits for "merge it").

## 2. The catalogue and how it was reconciled

- **Source.** The 144-system catalogue was not in the repository before. It is the numbered list you supplied in this
  conversation. Systems 122–144 are your proposed consolidation, as you noted, and the code says so (`data-4.ts`).
- **Identifiers.** IDs are the supplied numbers (`'001'`–`'144'`), and each name gets a slug key (`staples-groceries`). Nothing
  in the repo already used these numbers, so there is no clash.
- **Reconciliation with existing identifiers, so nothing is duplicated:**
  - **List catalogue** (`lib/bear/lists/catalogue.json`, 50 contexts). Each system names the contexts that mean the same thing
    (Staples Groceries → "Groceries and shops"). A test checks that every named context exists. The router's grocery vocabulary
    is reused for staples: `groceryHits` is now exported, and no second word list was added.
  - **Attribute domains** (`adaptive/attributes.ts`). Every system maps to an existing domain, and a test checks this.
  - **Coverage Packs** (`school`, `bills`, `car`, `home`, `family`, `health`). Systems are tagged with the pack they belong to
    (Car Maintenance → `car`). Packs are unchanged.
  - **Starter lists and list styles** are untouched. A system only adds a list when she says yes, and it uses the same
    find-by-title rule as list routing.
  - **Existing profile facts** are reused, not copied: names come from `people`, `family` and `knownPeople`, and the household
    falls back to the Load Map (`loadMap.household`, `workPattern`).

## 3. Architecture

`lib/bear/systems/`:

| File | Contents |
|---|---|
| `types.ts` | Types and the four onboarding option lists |
| `groups.ts` | The 11 group defaults, plus what is never assumed and when Bear always stays quiet |
| `data-1.ts` … `data-4.ts` | The 144 systems |
| `catalogue.ts` | Resolves each system with its group's defaults |
| `match.ts` | Pure, deterministic matching |
| `service.ts` | Suggestion decision, building sheet, save, decline and Settings |

It plugs into the existing app in three places only:
- the Drop Bear route (`app/api/bear/board/dump/route.ts`);
- the Drop Bear result on Home;
- onboarding (`components/bear/days-flow.tsx`) and Settings.

Extraction, categorisation, list routing and the agent are unchanged.

## 4. Files

**New**
- `lib/bear/systems/*` (9 files)
- `app/api/bear/proactive/route.ts` (GET/PUT preferences)
- `app/api/bear/systems/route.ts` (GET the building sheet; POST save, dismiss, later, edit)
- `components/bear/system-hint.tsx` (the suggestion and the building sheet, reusing the existing `Sheet`)
- `components/bear/proactive-settings.tsx`
- `app/bear/(app)/me/proactive/page.tsx`
- `tests/bear-systems.test.mjs`
- `scripts/test-bear-proactive-browser.mjs`
- `scripts/print-bear-systems.mjs`
- `docs/BEAR_SYSTEMS_CATALOGUE.md`
- this report

**Changed**
- The dump route: adds `suggestion` to its response.
- The Home page and `board.tsx`: render the suggestion and its type.
- `days-flow.tsx`: the four screens.
- Settings page: the Proactive Help section.
- `domain/types.ts`: optional profile fields, plus a `proactive` behaviour event type.
- `lists/router.ts`: `groceryHits` is now exported.
- `bear.css`: styles for the new pieces.

There are no new tabs, no navigation or branding changes, and no database migration, because the profile is stored as JSON.

## 5. Data model

All fields are optional on the profile. If they are absent, Proactive Help is off and nothing changes.
- **`proactive`:** `{on, categories, household, week, windows, answeredAt, streak, pausedUntil, today}`. Each answer stays
  `null` until she gives it. `streak`, `pausedUntil` and `today` handle pacing.
- **`systems`:** the systems she said yes to, keyed by `id`, or by `id:person` for one person's (`013:emma`). Each has
  `{title, listId, place, items[{text, level, source, at}], answers{…}, from[taskIds], createdAt, updatedAt}`.
- **`systemHints`:** per system `{shown, dismissed, accepted, last, until}`.
- **`facts`:** `{subject, key, value, level, source, system, at}`, for example Emma's birthday or swimming on Tuesdays.

## 6. Onboarding (four taps)

- **Order.** The four screens follow the existing questions and the two "about you" screens. They use the same screen styles
  and each one is skippable.
- **Answers.** Categories, household and help windows are multi-select; the usual week is a single choice.
- **Not asked twice.** If she already answered on the "people" or "work" screens, the "Who's at home" and "usual week" screens
  are skipped and those answers are used. If she skips a screen, its answer is left unanswered.
- **On by default for new users.** Anyone who finishes onboarding gets Proactive Help switched on, and the answers are saved
  through `/api/bear/proactive`.
- **Length.** Up to four screens are added, which makes onboarding 11 to 13 screens: 11 when she has already answered the
  "people" and "work" screens, 13 when she skipped them.

## 7. Settings and existing users

- **Settings section.** A new "Proactive Help" section on Settings shows whether it is on, how many things Bear keeps, a Turn
  on/off button, and a link to its page.
- **The page** (`/bear/me/proactive`) has:
  - the four answers as chips, tap to change;
  - Save, and Turn off;
  - "What Bear keeps for you": each system she said yes to, its items (tap one to take it out), her answers, and "Forget this".
    Forgetting a system keeps its list and tasks, because they are hers.
- **Existing users** stay off until they turn it on, so nothing changes for them uninvited.

## 8. Matching (no AI)

- **Phrases.** Each system has matching phrases. Strong phrases (marked `!`) count double. A phrase ending in `*` matches any
  word ending (`renew*`).
- **Shared vocabulary.** Groceries use the router's vocabulary: two or more everyday grocery words point to Staples Groceries.
  Pet food is kept out of staples.
- **Slots.** Whose it is: a name she gave Bear before, or one used like a person ("Emma wants…", "Ava's party"). Which activity
  (swimming, soccer…). Which day: a day she said, or else the day she is telling Bear, asked as a question. Where she's going
  ("Pack for Melbourne").
- **Her own words.** Matching reads her words as well as Bear's title. That mattered because "Emma wants a bike for her
  birthday" was filed as "Plan the Emma wants…".
- **Household gate.** A system that needs children, school-age children, pets, a partner or caring responsibilities is never
  offered to someone whose answers rule it out.
- **Threshold.** A suggestion needs a score of 2 or more. One weak word alone never triggers one.

**The spec's examples (all tested):**

| She drops | Best match | Suggestion |
|---|---|---|
| milk, eggs, bread, washing powder | Staples Groceries (Household Consumables also seen) | "Would you like me to remember your usual groceries?" |
| Emma wants a bike for her birthday | Gift Ideas, Emma | "Save this to Emma's gift ideas?" The sheet then asks "When is Emma's birthday?" |
| Easy dinner because swimming finishes late | Extracurricular Activities (Emergency Meals also seen) | "Does swimming usually happen on Tuesdays?" (on a Tuesday) |
| Pack for Melbourne | Master Travel List, Melbourne | "Want me to prepare your packing list?" |
| Book car service | Car Maintenance | "Want me to keep track of your car servicing?" |
| Get organised for next week | Weekly Review | "Want a short weekly review to get organised for the week ahead?" |

## 9. The suggestion in Drop Bear

- **Placement.** One small dashed-outline note sits under the result: "Suggested: {system}", the question, then
  "{build} · Dismiss".
- **One thing at a time.** It never appears together with Bear's existing "Give it to Bear" tip.
- **Yes/no questions.** A routine question such as the swimming one is answered in place: "Yes, every week · Not usually ·
  Dismiss".

## 10. Building a system step by step

- **The sheet** shows:
  - the title, such as "Your usual groceries";
  - "Already captured": what she just said, ticked;
  - "Other common ones": the template items she doesn't have yet, unticked;
  - the one most useful question Bear doesn't already know the answer to, marked optional;
  - Save, Add something, and Not now.
- **What saving does depends on the system:**
  - **Keep** (staples, routines, anticipations): items and answers are kept on the system. They are never turned into to-dos.
  - **File** (gift ideas, books to read, waiting on…): the task is moved into the system's own list ("Emma's gift ideas").
    Bear finds the list by title or starts it, the same way list routing does.
  - **Checklist** (packing, hosting, parties, moving…): the chosen items become a list of tasks for this occasion ("Packing
    list: Melbourne"), and the template is kept for next time.
- **No duplicates.** Saving twice adds nothing: items are de-duplicated, there is one list per title, and an item already on
  the list is not added again. The 40-list limit is respected.

## 11. Knowledge levels and assumptions

- **Four levels, recorded on every kept item and fact:**
  - `confirmed`: she said it or answered it;
  - `observed`: taken from her own entries;
  - `inferred`: Bear's guess, which is only ever asked about;
  - `default`: a template suggestion she hasn't chosen.
- **Provenance.** Each item and fact also records its `source` (answer, said, task or template) and when.
- **Never assumed, in any system:** who does what, income, religion or celebrations, health conditions, and whether there are
  children, a partner, pets or a car. On top of that, each group lists its own prohibited and safe assumptions.

## 12. Suppression and pacing (deterministic)

No suggestion is shown when:
- Proactive Help is off;
- she has said today is a wiped-out or chaotic day;
- three suggestions have already been shown today;
- the system was dismissed, for 14 days the first time and 60 days after the second;
- she chose "Not now" in the sheet, for 7 days;
- she has dismissed three in a row, for a week's rest;
- she already has a "keep" system (collections can still take more items);
- the routine question has already been answered;
- the task is already in that system's list;
- the agent handled the input;
- there is an existing tip to show instead.

## 13. Use of AI

None. Matching, the decision, the sheet and saving are all Bear's own rules, so Proactive Help adds no AI calls and no cost.

## 14. Analytics

Events are recorded through the existing behaviour log (`behaviour_events`, type `proactive`, with `detail.event`):
- `system_suggested`
- `system_dismissed`
- `system_later`
- `system_build_opened`
- `system_built`
- `system_enriched`
- `question_answered`
- `system_forgotten`
- `proactive_on` / `proactive_off` (with `via`)
- `onboarding_answered` (counts, and which screens were skipped)

There is no dashboard for these yet.

## 15. Tests and verification

- **Unit tests** (`tests/bear-systems.test.mjs`, 10 tests):
  - The catalogue is complete: 144 systems, IDs in order, names exactly as supplied, every field present, valid categories,
    connections, list contexts and domains, and each system's first example matches it. Every example of every system also
    matches its system (0 misses in a separate check).
  - The spec's examples match as expected.
  - The suggestion wording matches the spec.
  - Proactive Help is off for existing users until turned on.
  - A household without children gets no school systems, and one without pets gets no pet supplies.
  - Suppression: dismissal, the daily cap, hard days and backing off.
  - Building is idempotent: staples are kept once with their levels, a gift idea is filed in one list, a packing checklist is
    made once, and a routine answer is kept and not asked again.
- **Full suite:** 990 pass, 0 fail, 2 skipped (as before). Lint and typecheck are clean. The replay release gates pass. The
  production build succeeds, and the phone bundle is unchanged.
- **Real browser** (`scripts/test-bear-proactive-browser.mjs`), all 6 steps pass:
  1. the onboarding taps are saved;
  2. the groceries suggestion appears, the sheet opens, Butter is ticked, Saturday is answered and the staples are saved;
  3. the gift idea goes to Emma's gift ideas with her birthday;
  4. the swimming question is answered in place;
  5. Settings shows "on · keeping 3 things", the Proactive Help page lists them, and an item can be removed;
  6. someone who already answered the work and people screens sees only two of the four taps, and her earlier answers are used.

## 16. Limitations, and Phases 2–3

- **Not acted on yet (Phase 2).** Each system's triggers, preparation windows, example notifications and capabilities are
  defined and recorded, but nothing schedules or sends from them yet. The help-windows and usual-week answers are stored;
  Phase 1 uses only "usual week" (as a sign she works) and the categories (as a small boost).
- **Phase 1 doesn't repeat itself.** Once she has a "keep" system, Bear doesn't offer to add new items to it.
- **Matching is phrase-based,** so unusual wording can be missed. It is tuned to suggest too rarely rather than too often.
  Ten examples that would have needed noisy phrases were reworded instead (for example "invite Jack" became "sleepover at
  Jack's", and "in case" became "in case something happens to me").
- **Onboarding is longer.** It gains two to four screens; the household and week screens are skipped when already answered.
- **Not tested on a real iPhone.** The checks ran in a mobile-sized Chromium.
- **Not released.** Production waits for you to say "merge it".
