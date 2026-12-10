# Second blind set: after fixing what it exposed (not blind any more)

Hand-written by a separate agent that never saw the rules, the generator or the first blind set (evaluation/beardump/heldout-blind-2.json). Rules only: no AI, no network.
The honest number is the first run (blind2.md): 98/160, strict 82/160. After it, two kinds of failure were fixed as general rules: door, gate and alarm codes are treated as secrets (one was stored), and hand-overs keep the person when names are typed in lowercase or said other ways ("nonna's on pickup duty", "josh is in charge of…", "matt's job: …", "leaving … to luke", "grandad said he'll…"; all ten failed). This set has now been seen, so the number below overstates real performance. These are benchmark results, not real-world performance or user research.

| Measure | after |
|---|---|
| Cases passing all checks | 108/160 (67.5%) |
| Strict: passing with no title merging two expected things | 92/160 (57.5%) |
| Held-out group passing | 108/160 |
| False tasks (should be nothing) | 17 |
| Questions asked at capture | 0 |
| Critical semantic failures | S12: 4 |
| Median / p95 time per entry | 2.5 / 156.9 ms |

## By group

| Group | Cases | after |
|---|---|---|
| blind | 160 | 67.5% |

## Failure kinds

- after: false task 17, missing 16, forbidden 10, not reconciled 7, new task 6, not waiting 4, date certainty lost 3, owner lost 1

## Passed, but a title merges two things (after)

- blind-001 (blind): “Bread milk” — “need to book kids dentist, pick up dry cleaning, and buy bread milk and bananas”
- blind-002 (blind): “Plan mum's birthday is sunday need a present and a card” — “ok so tomorrow ollie has swimming at 4 then i have to get the car serviced sometime this week and mum's bday i”
- blind-006 (blind): “Renew rego before the 15th, medicare claim for the physio” — “renew rego before the 15th, medicare claim for the physio, and transfer ellie's piano money”
- blind-010 (blind): “Sort a playdate with the hendersons, and dig out the sunscreen and rashies” — “school hols start next week omg. need to book vacation care for at least 3 days, sort a playdate with the hend”
- blind-022 (blind): “Bunnings - hose fitting, potting mix” — “aldi - butter, oats, nappies sz 5, coffee pods. bunnings - hose fitting, potting mix”
- blind-026 (blind): “Organise freddie's 5th - venue cake, invites, lolly bags” — “need to organise freddie's 5th - venue? cake, invites, lolly bags. ask the group chat who's free on the 24th j”
- blind-027 (blind): “Pack the esky, and charge the speaker” — “dont forget sunscreen for the beach tomorrow, pack the esky, and charge the speaker”
- blind-029 (blind): “Book arlo's speech therapy referral needs to go to the gp appointment” — “arlo's speech therapy referral needs to go to the gp, then ring the clinic to get on the waitlist”
- blind-031 (blind): “Chase payment from jo. home: defrost chicken” — “work: send invoice to the hendersons, chase payment from jo. home: defrost chicken, move washing to dryer”
- blind-036 (blind): “Meal prep - need sweet potato, spinach, feta, 2kg rice, chickpeas” — “sunday meal prep - need sweet potato, spinach, feta, 2kg rice, chickpeas. also replace the blender seal”
- blind-039 (blind): “Fly spray. to do: check tent poles” — “to buy for camping: gas canister, marshmallows, torch batteries, fly spray. to do: check tent poles, book a si”
- blind-040 (blind): “New years eve - ask jen if we're doing hers again, buy sparkling, find a babysitter for th” — “new years eve - ask jen if we're doing hers again, buy sparkling, find a babysitter for the little one”
- blind-047 (blind): “Buy milk ad bread” — “pick up the dry cleaning and the parcel from the post office and buy milk ad bread”
- blind-054 (blind): “Need nappy rash creme + nurofen + panadol for the kidz” — “need nappy rash creme + nurofen + panadol for the kidz”
- blind-060 (blind): “Thnk theres swim carnvl fri need zinc + hat for evie” — “thnk theres swim carnvl fri need zinc + hat for evie”
- blind-138 (blind): “Swimming carnival tues 15th - kids wear house colours (milo is green, aria is blue)” — “swimming carnival tues 15th - kids wear house colours (milo is green, aria is blue) and bring zinc, hat, towel”

## Sample failures (after)

- blind-004 (blind): missing: worm; missing: cake stall/bake — “i feel like im drowning. work deadline friday, harvey's got the school concert costume thing due monday and i ”
- blind-019 (blind): missing: jumper — “kmart run - storage tubs, kids cups, new bath mat, a cheap tree topper. also return the jumper that didnt fit”
- blind-020 (blind): missing: study/assessment; missing: bread; missing: milk; missing: fruit; missing: spare room/room — “honestly the week is a mess. tom's away for work til thursday so it's just me. lily has her science assessment”
- blind-032 (blind): missing: hat — “ugh forgot to order the uniform from the school shop, also need a library bag and a hat with the logo on it”
- blind-034 (blind): missing: swimmers/togs/bathers — “car - tyres look bald, windscreen chip, rego due jan. kids - nits again (ffs), toby needs new swimmers”
- blind-037 (blind): missing: card — “teacher gifts! ms kowalski, mr tran, and the aides. maybe a group voucher? also end of year cards for each kid”
- blind-062 (blind): false task: The baby slept 40 mins total last night. i am a ghost — “the baby slept 40 mins total last night. i am a ghost”
- blind-064 (blind): false task: Lol harry just asked if dinosaurs had birthdays — “lol harry just asked if dinosaurs had birthdays”
- blind-065 (blind): false task: Feel like a terrible mum today, yelled at the kids over shoes — “feel like a terrible mum today, yelled at the kids over shoes”
- blind-066 (blind): false task: Vent. milk made another comment about the kids screen time at lunch and dave said nothing. — “just need to vent. mil made another comment about the kids screen time at lunch and dave said nothing. again.”
- blind-067 (blind): false task: Nothing. i just wanted to type something that wasnt a reminder — “nothing. i just wanted to type something that wasnt a reminder”
- blind-068 (blind): false task: Proud moment: ava read a whole book by herself tonight 🥹 — “proud moment: ava read a whole book by herself tonight 🥹”
- blind-069 (blind): false task: If one more person asks me what's for dinner im moving to tasmania alone — “if one more person asks me what's for dinner im moving to tasmania alone”
- blind-071 (blind): false task: Ugh the school wants us to volunteer AGAIN for the canteen, like do they think we dont wor; forbidden: Ugh the school wants us to volunteer AGAIN for the canteen, like do they think we dont wor; forbidden: Ugh the school wants us to volunteer AGAIN for the canteen, like do they think we dont wor — “ugh the school wants us to volunteer AGAIN for the canteen, like do they think we dont work. not doing it this”
- blind-072 (blind): false task: Rain all weekend, kids climbing the walls, i have watched bluey 9 times | Send help — “rain all weekend, kids climbing the walls, i have watched bluey 9 times. send help”
- blind-073 (blind): false task: Hot take: kindy pickup was designed by someone who has never had a job — “hot take: kindy pickup at 2:45 was designed by someone who has never had a job”
- blind-075 (blind): false task: The dog ate a sock and threw it up on the new rug. cleaned it. living the dream — “the dog ate a sock and threw it up on the new rug. cleaned it. living the dream”
- blind-076 (blind): false task: 6 loads of washing today and somehow everyone still has nothing to wear. a mystery for the — “6 loads of washing today and somehow everyone still has nothing to wear. a mystery for the ages”
- blind-077 (blind): false task: Remember when i used to have hobbies | Me neither — “remember when i used to have hobbies. me neither”
- blind-078 (blind): false task: Pretty sure i'm getting a cold. great timing with the concert — “pretty sure i'm getting a cold. great timing with the concert friday”
- blind-080 (blind): false task: My mum means well but if she sends one more parenting article | I will scream — “my mum means well but if she sends one more parenting article i will scream”
- blind-083 (blind): new task: Book the dentist moved to appointment — “dentist moved to thursday”
- blind-085 (blind): not reconciled: Sign excursion form for Mia — “signed mia's form and it's in her bag”
- blind-086 (blind): new task: Library books done finally; not reconciled: Return library books — “library books done finally!!”
- blind-087 (blind): not reconciled: Order school uniform for Jack — “uniform ordered, arrives next week”
- blind-088 (blind): not reconciled: Pay electricity bill — “paid the power bill”
- blind-089 (blind): not reconciled: Book haircut for Ollie — “ollie's haircut is booked for sat 10am”
- blind-090 (blind): new task: Parent teacher interview is actually wednesday the 17th not this wed — “parent teacher interview is actually wednesday the 17th at 3:40 not this wed”
- blind-091 (blind): new task: Harpers present - grabbed it at target on the way home; not reconciled: Pick up Harper's birthday present — “harpers present - grabbed it at target on the way home”
- blind-094 (blind): new task: Book the car service is changed to the 19th, they had no loan cars — “car service is changed to the 19th, they had no loan cars”
- blind-095 (blind): new task: Bins are out; not reconciled: Bins out Tuesday night — “bins are out”
- blind-103 (blind): owner lost: Sam — “sam can grab bread and milk on the way home”
- blind-108 (blind): not waiting — “after the school sends out the class list, organise a playdate for remy”
- blind-116 (blind): forbidden: Buy nappies size 4 no wait size 5 — “buy nappies size 4 no wait size 5”
- blind-118 (blind): forbidden: Get chicken for dinner fish, the kids are sick of chicken — “get chicken for dinner, actually no, get fish, the kids are sick of chicken”
- blind-119 (blind): forbidden: Call sarah, sorry i mean sophie, about carpool — “call sarah, sorry i mean sophie, about carpool”
- blind-120 (blind): forbidden: Buy 2 loaves of bread scratch that just 1 — “buy 2 loaves of bread scratch that just 1”
- blind-121 (blind): forbidden: Ring the school about the bus, oh wait no it's the council that runs the bus — “ring the school about the bus, oh wait no it's the council that runs the bus. ring the council”
- blind-123 (blind): forbidden: Order zoe's school shoes in size 13 — “order zoe's school shoes in size 13, hang on she's a 1 now”
- blind-124 (blind): forbidden: Milk, bread, eggs - not eggs we have heaps - and butter — “milk, bread, eggs - not eggs we have heaps - and butter”
