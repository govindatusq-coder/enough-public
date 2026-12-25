# Bear Rhythm: the responsibility library

`lib/bear/rhythm/seed.ts` is the supplied 144-row seed, unchanged apart from stripped line endings. `lib/bear/rhythm/library.ts`
adds the fields the brief asks for. `LIBRARY_VERSION` changes whenever a pattern's meaning changes.

| Field | Source |
|---|---|
| id, label, primary trigger, suggested days, context, candidate routine | seed |
| domain (12) and subdomain | seed order (12 per domain) and a curated subdomain map |
| aliases | seed aliases plus curated Australian terms, abbreviations and everyday phrasings (`EXTRA`) |
| keys | required keyword combinations (`KEYS`) |
| excludes | lookalike phrases that are something else (`EXCLUDES`: "gas bill" is not petrol) |
| secondary triggers | `SECONDARY` (groceries run low *and* there's a weekly shop) |
| prepFor | what a preparatory job gets ready for (`PREP_FOR`) |
| compatible | patterns that share the seed's candidate routine and context |
| seasons | Australian seasonal hints, for explanation only |
| risk | health, money, safety or child, from domain plus overrides; sensitive ones get neutral copy and are never pushed |
| priority | event and sequential patterns rank higher when scores tie |
| ask | the repeat Bear may offer: from the seed's days for temporal and preparatory patterns, plus `ASK` overrides. Daily and depletion needs (petrol, milk) get none |
| leverage | infrastructure, delegation and ownership ideas, curated per domain (`DOMAIN_LEVERAGE`) with overrides; shown only with `BEAR_RHYTHM_LEVERAGE=on` |

**Extending it.** Add a phrase to `EXTRA[id]`, run `node --test tests/bear-rhythm-engine.test.mjs` (every phrase must read back as
its own pattern, and no phrase may belong to two patterns), then run `node scripts/rhythm-report.mjs --write`. A new pattern
needs a seed row and a version bump.

**Recurrence types:**
- temporal: on a clock (bins, linen);
- depletion: when it runs out (milk, petrol, medication);
- event: because something happened (permission slip, test results);
- contextual: when you're there anyway (chemist pick-up on the way);
- preparatory: getting ready for something (lunches, uniforms);
- condition: when a condition holds (mow when it's grown, car service by kilometres);
- sequential: after another step (renew script → pick it up).

The need is kept separate from when it gets done: petrol is a need that's met on a trip.
