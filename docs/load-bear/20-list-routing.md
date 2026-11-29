# List recognition and routing in Drop Bear

Say "milk, eggs, bread" and Bear puts those three items on your grocery list. If there's no grocery list, Bear starts one called Groceries. If you call yours Woolies, it uses Woolies. A collection never falls into a "how/when" list such as When I Have Time.

## Where it lives

| What | File |
|---|---|
| The decision (pure, tested) | `lib/bear/lists/router.ts` |
| Applying it: lists, tasks, Undo, choosing | `lib/bear/lists/service.ts` |
| The chat screen and AI chat | `lib/bear/lists/capture.ts` |
| Vocabulary (generated once) | `lib/bear/lists/catalogue.json`, from `scripts/import-list-catalogue.py` and `research/list-catalogue/` |
| Feedback ("Created Groceries · 3 items", Undo, choice) | `components/bear/routed-note.tsx` |
| API: Undo, pick a list | `app/api/bear/lists/undo`, `app/api/bear/lists/choose` |

Routing runs at the start of every text capture path:
- the Drop Bear box (`unload` in `lib/bear/board/service.ts`)
- the chat screen (`/api/bear/captures`)
- the AI chat (`/api/bear/chat`), where routing happens before the AI is called

When a capture holds no collection or list instruction, the router returns `none` and everything runs exactly as before.

## The catalogue

The catalogue is vocabulary only:
- 1,000 base types from `Load_Bear_List_Types.csv`. The importer checks they're identical to the Catalogue sheet.
- 42 candidate additional types from the gap audit.
- 18 gap extensions, folded into the vocabulary of the type they extend.

A type is nominated only when two or more members point at it. The catalogue is never shown, never created as lists, never added to the runtime prompt, and never used to add members you didn't say. Everyday groceries have their own small local-word list, because the catalogue only gives two examples per type.

## The rules, in order

1. **Explicit instructions win.**
   - "Put X in Nighttime" goes to your list, matched on your spelling.
   - "Start a list called…" creates that list, even when it's empty.
   - "Don't make a list…" files one task, unsplit.
   - "Add X to the usual shop" goes to your grocery list. One item is enough.
   - A list you name that doesn't exist is started only if you said "list". "Move pickup to Thursday" never makes a list called Thursday.
2. **Split by shared purpose.** Each sentence is one of:
   - a collection
   - an occasion: "For Friday's concert, …" or "… for Leo's camp", where the date applies to every item
   - a loose task

   Lines with one item each join into one list. Two independently useful items plus clear evidence of a shared purpose are needed for an implicit list.
3. **Reuse or create.** Bear checks every active list, whether it came from onboarding, was made by hand or was generated.
   - **One clear match:** the items are added, and the list keeps its name.
   - **None:** Bear starts a short list (Groceries, Takeaway order, Leo's camp).
   - **Several:** the items stay in My Brain Dump and you pick a list. Bear never guesses and never makes a duplicate.

   "How/when" views (Night Time, Phone Calls, When I Have Time and the other onboarding lists) are never chosen for a collection by inference.
4. **Loose tasks** go through Bear's usual reading, unchanged. A call shows in Phone Calls, as before.
5. **One task, several views.** A call inside an event list (Ring Mum, for Friday's concert) also shows in Phone Calls (`task.alsoIn`). It's the same task, so ticking it off anywhere ticks it off everywhere, and it's counted once.
6. **Follow-ups, corrections and boundaries.**
   - "Oh, and bananas" joins the list you used in the last 45 minutes.
   - "Actually blue ribbon" corrects that item.
   - "Milk for the cake" stays with your cake list.
   - Each person's takeaway order is kept ("Jo: tofu laksa").
   - These stay one task: a request with a shared verb, a negation ("don't buy more cumin"), a condition ("if my shift changes…"), and qualifiers ("before Thursday, under $10").
   - A pasted school notice keeps its ordinary reading.
   - A retry adds nothing it already added: each list and item is deduplicated while the item is still open.

## Lists said other ways

All 1,060 list types in the architecture workbook are checked by `npm run test:workbook-lists`, which runs in CI and fails below 100%. Each list type is tried three ways:
- **Its items:** "phone case, charging cable"
- **Its name and items:** "Launch checklist: proofread page, confirm support cover"
- **Its name alone:** "Things to donate"

Every one must end up in a list. Never as loose things filed by guesswork into Night Time or another how/when list.

The rules behind that:
- **The grocery shop itself** ("groceries", "the weekly shop", "pick up groceries on the way home") goes in her grocery list, started if need be.
- **Grocery items without commas** ("milk eggs bread") are still a grocery list. Two-word items stay whole ("cat food").
- **A list named before a colon** makes or uses that list. Generic labels ("To do:", "Reminder:", a day or time, a person's name) are not list names.
- **A list's name on its own** starts that list, or is her list if she has one.
- **Two or more things that are word-for-word examples of the same list type** are that list, even when they're jobs on a checklist. Loose jobs that aren't ("call school, pay rent") stay separate tasks.
- **Nothing lands in a list just because it's left over.** A list set's "anything else" list applies only to that set. When nothing fits, Bear uses her general list (When I Have Time), never simply her first list.
- **Night Time's wording rule** counts its verbs only as the thing to do ("book seats", not "gardening book").
- **Her words win for errands:** "pick up", "collect" and "on the way home" mean in person, never online.

## Feedback and Undo

- **What Bear shows:** where the capture went, using the existing confirmation card. For example: "Created Groceries · 3 items", "Added 3 items to Woolies", or "Milk, Bread: which list?" with chips. Each list opens straight to it in Bear Brain (`/bear/brain?open=<list>`).
- **Mixed dumps:** the confirmation also says "And one other thing for My Brain Dump."
- **Undo:** everything you said goes back to My Brain Dump, and the original capture is kept. A list the capture started is removed only if it's empty. Items that were already on a list are never touched.

## Not done

- Lists aren't shared between people in Load Bear today, so there's no shared list for private input to leak into. If shared lists arrive, routing must check the audience before appending.
- Model-based matching isn't used. The rules are deterministic. If a model is added, give it only the candidate types and the matching lists.

## Tests

- `tests/bear-list-routing.test.mjs` covers each routing decision, and runs the real capture flow on the in-memory store, including retries and Undo.
- `scripts/test-bear-lists.mjs` runs the same cases in a real browser through the Drop Bear box and the chat screen. It reloads the page and checks everything is still there.
