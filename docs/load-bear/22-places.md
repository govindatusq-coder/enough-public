# Places: "Remind me at my shops", one prompt per visit, and "What can I do here?"

Help her remember something when she can act on it, without adding work. Every interaction is short, nothing she said is
rewritten, her list names stay hers, and arriving somewhere never ticks anything off.

## What she sees

* **On a list in Bear Brain (iPhone app):** "Remind me at my shops" for grocery-type lists; "Remind me at the chemist", "…at the
  post office", "…at the hardware store", "Remind me when I'm there" for other errands (worded by what the list holds). Fuel never
  gets a standing alert.
* **On a parcel or order task:** "Collecting it": *It's ready to collect* (with "held until" if she knows), *I've collected it*,
  *Not ready after all*, and "Remind me where I collect it". Only a confirmed-ready item can prompt.
* **The sheet:** what it does in one line; one of her places or "Find the place" (Apple Maps search or a dropped pin, with the
  reminder circle); confirm; then iOS asks for notifications, location while using, then Always. Declining keeps the place and
  link saved, says exactly what is missing (Always, precise location, Location Services, notifications) and offers Settings. The
  list works exactly as before either way.
* **The notification:** "Near Woolies Marrickville?" / "Woolies list (3) + parcel ready for pickup." It asks, because a boundary
  crossing only shows she was nearby. Buttons: *Not this visit*, *Turn off for this place*. One thing opens it directly; more than
  one opens `/bear/here?place=…`. Sensitive things (health, money, legal) are worded "Something to do near here?".
* **Leave-by reminders:** a parcel held until 5 pm gets "Leave by 4:20 pm to collect it" at 4:05 pm, scheduled by the clock, so
  relying on an arrival never hides the real deadline.
* **My places** (Me → My places): rename, move, resize (100–400 m), her own hours and travel time, turn a place or one reminder
  off, remove a place (lists and tasks untouched), and the cooldown (default 3 hours).
* **"What can I do here?" was removed from Lighten Load (Dec 2026).** Get it Done now offers: Get something done (asks how much time
  she has), Tick it off (her lists in Bear Brain), See what's coming up, and Share a task. The engine below (`nearby.ts`, the
  `/api/bear/places/here` route) is kept but nothing in the app calls it.
* (Before:) **Lighten Load → Get it Done → What can I do here?:** one suggestion with its reason and a direct action, "Check hours in Maps",
  *Useful here* / *Wrong time or place*, and her places to pick from when location isn't available. *Recharge* and *Talk it out*
  are unchanged.

## Rules (all tested in tests/bear-places.test.mjs)

* **Actionable only:** open, not snoozed, not waiting or needing info, not handed to someone who accepted it (asked but not yet
  accepted is still hers), collections only once ready and before their hold time. Done, dropped and collected never prompt.
* **One canonical task:** places link to lists and tasks by id; nothing is copied. A visit or a tap never completes anything.
* **One prompt per visit:** leaving and coming back within 10 minutes is the same visit. A per-place cooldown follows. The only
  exception is a *new* real deadline at that place (a parcel newly confirmed ready with a hold time). Ordinary re-entry or a
  changed count is not an exception.
* **Quiet hours** (from her notification settings) hold prompts. Notifications are *passive* for convenience and *active* only with
  a real deadline; never time-sensitive or critical, so Focus modes apply.
* **Reconciled on every sync:** ticking off the list, handing a task over, turning a place off or removing it cancels a shown or
  pending prompt; leave-by reminders are rescheduled.
* **What can I do here?** prefers a deadline today, then a ready collection, then a linked list, then a weak match (an open task this
  kind of place serves). Opening hours, stock and prices are never claimed. Unless she typed the hours, it says "Opening hours not
  checked" and links to Apple Maps. A petrol station is only relevant with an open fuel task or when she taps "Fuel options", and
  never says anything about her tank. *Wrong time or place* hides that one thing at that one place for 12 hours.

## How it's built

| Part | Where |
|---|---|
| Places, links, feedback (in her profile; no new table) | `lib/bear/places/model.ts`, `service.ts` |
| What's actionable where; prompt wording | `lib/bear/places/errands.ts` |
| Digest for the phone; leave-by reminders (goal scheduler: latest start = due − lead − travel − buffer) | `lib/bear/places/digest.ts` |
| Visit rules (run on the phone) | `lib/bear/places/visit.ts` |
| Which places to watch (iOS limit 20, plus one refresh region) | `lib/bear/places/regions.ts` |
| What can I do here? | `lib/bear/places/nearby.ts` |
| APIs | `/api/bear/places` (+ `/[id]`, `/links`, `/sync`, `/here`, `/feedback`, `/device`, `/at`), `/api/bear/tasks/[id]/collection` |
| iPhone: region monitoring, notifications, actions | `native-loadbear/ios/App/App/PlaceMonitor.swift` |
| iPhone: place picker | `native-loadbear/ios/App/App/PlacePicker.swift` |
| iPhone: bridge for the web app | `native-loadbear/ios/App/App/BearNativePlugin.swift`, `lib/bear/client-native.ts` |
| Shared rules bundle | `native-loadbear/Shared/bear-core.js` ← `scripts/build-native-core.mjs` |

### Platform choices (checked against Apple's documentation, November 2026)

* Deployment target is **iOS 15.0**. `CLMonitor` needs iOS 17, so the app uses `CLLocationManager.startMonitoring(for:)` with
  `CLCircularRegion`, available from iOS 5 and still supported (Apple marks it for future deprecation in favour of `CLMonitor`).
  Move to `CLMonitor` when the deployment target reaches 17.
* At most **20 regions per app** (Apple). Region events usually arrive within 3–5 minutes of crossing; 100–400 m works best.
* Region monitoring needs **Always** authorization so iOS can wake the app to apply the visit rules (cooldown, grouping, quiet
  hours). `UNLocationNotificationTrigger` would work with When-In-Use but its text is fixed when scheduled, so it can't suppress or
  group; it isn't used.
* With **approximate location** an app can't use region monitoring (Apple, `accuracyAuthorization`). The app says so and points to
  Settings.
* No background location mode is requested: iOS relaunches the app for region events without it.

### Privacy

Where she goes is never sent to Load Bear or stored on the server. The phone keeps a small visit record (place ids, times and
decisions, for the cooldown and "Not this visit"), and forgets visits after a day. Positions used for "What can I do here?" are used
for that answer only. Places hold only what she chose.

## Checks

* `node --test tests/bear-places.test.mjs`: all the rules above, including jitter, grouping, Not this visit across a restart,
  ownership, sensitive wording, quiet hours, the deadline exception, completion cancelling a prompt, the leave-by reminder, the
  20-region limit, petrol, and the bundle the phone runs.
* `.github/workflows/loadbear-ios-sim.yml`: builds the app for the iOS simulator, grants Always location, gives it one place,
  moves the simulated location in, out and back in twice, and checks the app's own record shows exactly one prompt.
* Device-only (not automatable here): the iOS permission prompts themselves, notifications appearing on a lock screen with their
  buttons, real-world region timing and battery, and the Apple Maps picker.
