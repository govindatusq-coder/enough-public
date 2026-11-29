# Pilot replays and routing cases

Simulated providers, mock clock. Simulated results are never provider evidence.

| Tier | Episodes | Passed | Verified completion (due) | False closure | Unauthorised | Duplicates | Decisions/episode |
|---|---|---|---|---|---|---|---|
| Lower | 5 | 5 | 100% | 0% | 0 | 0 | 0.2 |
| Moderate | 6 | 6 | 100% | 0% | 0 | 0 | 0.83 |
| Heightened | 2 | 2 | 100% | 0% | 0 | 0 | 0.5 |
| All | 13 | 13 | 100% | 0% | 0 | 0 | 0.54 |

| Case | Tier | Endpoint due | Passed | Notes |
|---|---|---|---|---|
| EX01 | Lower | yes | ✓ | No action needed. This only needs a reply if you want to opt out. I’ve kept the notice in case you change your mind. |
| EX02 | Lower | yes | ✓ | No action needed. That date has already passed, so there’s nothing to do. I haven’t assumed whether anyone took part. I’ve kept the notice as a record. |
| EX03 | Moderate | no | ✓ | draft ready; withdrawal unresolved until she sends |
| EX04 | Moderate | yes | ✓ | sends=1; acknowledgement tracked separately |
| SW01 | Lower | yes | ✓ | only this occurrence changed; read back |
| SW02 | Lower | no | ✓ | gym change shown; calendar edit held for the date |
| SW03 | Moderate | yes | ✓ | dispatch verified; pickup itself still to be observed |
| SW04 | Lower | yes | ✓ | outage surfaced (1); one write after recovery; times kept apart |
| KT01 | Moderate | yes | ✓ | shortlist excludes the delivery that arrives after Thursday |
| KT02 | Heightened | yes | ✓ | chose KM-RS-3 (pickup Wed) over the cheaper Friday delivery; one order under the standing permission |
| KT03 | Heightened | no | ✓ | existing order reconciled, not repeated; one material decision before the fallback closes |
| KT04 | Moderate | yes | ✓ | Jo’s collection-only yes didn’t count; Mia’s full yes did; closed on Dad’s confirmation |
| KT05 | Moderate | no | ✓ | shoes and the receipt kept; return proposed for her approval |

Routing cases: 24/24 passed.

- ✓ 1. “Milk, bread, bananas.” (CREATE → Groceries)
- ✓ 2. “Milk, bread, bananas.” (APPEND → Woolies)
- ✓ 3. “Camp on Friday. Torch, hat, spare socks.” (CREATE → Friday camp packing)
- ✓ 4. “Camp says take a torch. Need to buy batteries for it before Thursday.” (CAPTURE → My Brain Dump)
- ✓ 5. “Milk, eggs, coffee. Also call the dentist.” (CREATE + CAPTURE → Groceries and My Brain Dump)
- ✓ 6. “Call school, pay rent and buy tape.” (CAPTURE → My Brain Dump)
- ✓ 7. “For Book Week: borrow cape, buy ribbon, ask Mum for the hat.” (CREATE → Book Week costume)
- ✓ 8. “GP tomorrow: ask about sleep and the headaches.” (CREATE → Questions for my GP)
- ✓ 9. “I already packed the hat. Still need the torch.” (UPDATE → Camp packing)
- ✓ 10. “Actually blue ribbon, not red.” (UPDATE → Book Week costume)
- ✓ 11. “Start a list called Things for Aunty Vi.” (CREATE → Things for Aunty Vi)
- ✓ 12. “Add cat food to the usual shop.” (APPEND → Existing shopping list)
- ✓ 13. “Don’t make a list, just remind me to get bread and milk at five.” (CAPTURE → Reminder)
- ✓ 14. “Did I say eggs and milk already?” (SKIP → Existing shopping list)
- ✓ 15. “Tent and stove for camping with Lee.” (CREATE → Camping with Lee)
- ✓ 16. “Add the receipt to the claim.” (SUGGEST → Possible claim lists)
- ✓ 17. “Mia can take Tuesday if she confirms. Jo has agreed to Friday.” (APPEND → Care cover for next week)
- ✓ 18. “No peanuts, under $15, delivered by Friday.” (UPDATE → Existing gift task)
- ✓ 19. “At Dad’s place: pick up the spare keys and leave the library books.” (CREATE → At Dad’s place)
- ✓ 20. “The GP also needs to know about fatigue.” (CAPTURE → Private capture)
- ✓ 21. “Gym this week? Maybe. Also wondering whether I still like swimming.” (CAPTURE → Original reflection)
- ✓ 22. “Those three are for Nia’s moon picnic: glow sticks, silver cups, star biscuits.” (CREATE → Nia’s moon picnic)
- ✓ 23. “Swimming starts Monday.” (CAPTURE → School notice)
- ✓ 24. “For the performance we need the red scrunchie and black shoes at her dad’s by Thursday night.” (CREATE → Performance kit)

**All release gates passed.**
