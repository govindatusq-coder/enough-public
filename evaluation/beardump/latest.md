# BearDump-Eval10K results

Synthetic, template-generated benchmark (evaluation/beardump/generate.mjs, seed 20261209). Rules only: no AI, no network.
The same author wrote the rules and the templates; the held-out "unseen" group is the fairer signal. These are benchmark
results, not real-world performance or user research.

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 5787/10000 (57.9%) | 9847/10000 (98.5%) |
| Held-out group passing | 229/300 | 270/300 |
| False tasks (should be nothing) | 1047 | 30 |
| Questions asked at capture | 0 | 0 |
| Critical semantic failures | S01: 187, S02: 170, S12: 188, S13: 97, S05: 570, S06: 66 | 0 |
| Median / p95 time per entry | 0.9 / 162.1 ms | 1.2 / 158.1 ms |

## By group

| Group | Cases | before | after |
|---|---|---|---|
| ordinary | 1800 | 100.0% | 100.0% |
| composite | 1500 | 78.0% | 98.7% |
| typing | 1300 | 13.9% | 94.6% |
| implicit | 1000 | 75.0% | 100.0% |
| ambiguity | 1000 | 100.0% | 100.0% |
| corrections | 800 | 15.5% | 95.9% |
| temporal | 700 | 43.9% | 100.0% |
| emotional | 600 | 5.0% | 100.0% |
| voice | 600 | 32.7% | 100.0% |
| adversarial | 400 | 0.0% | 100.0% |
| unseen | 300 | 76.3% | 90.0% |

## Failure kinds

- before: missing 1175, forbidden 1141, false task 1047, merged 321, not reconciled 305, new task 277, not waiting 188, secret stored 136, date certainty lost 108, constraint lost 97, owner lost 16
- after: missing 70, new task 33, false task 30, merged 20

## Sample failures (after)

- bd-01909 (composite): merged: Book the physio for Priya — “Renew the rego / book the physio for Priya / get school shoes for Priya / pay the phone bill by Wednesday”
- bd-01957 (composite): merged: Book the dentist for Ruby — “Order a birthday present for Ava's party on Tuesday, and return the library books, and book the dentist for Ru”
- bd-02005 (composite): merged: Sign Jack's permission note for parent-teacher interviews — “Book the dentist for Amira / email Jack's teacher about soccer / sign Jack's permission note for parent-teache”
- bd-02031 (composite): merged: Sign Zara's permission note for parent-teacher interviews — “Sign Zara's permission note for parent-teacher interviews. book a car service. pay the electricity bill by Wed”
- bd-02138 (composite): merged: Pick up Kai from swimming — “pick up Kai from swimming at 4pm email Isla's teacher about camp order a birthday present for Jack's party on ”
- bd-02193 (composite): merged: Pick up Noah from daycare — “Pick up Noah from daycare at 3:15pm. book the mechanic for Leo. get a lunchbox for Noah”
- bd-02242 (composite): merged: Book the physio for Isla — “Book the physio for Isla / pick up Chloe from soccer at 3pm / get school shoes for Isla”
- bd-02315 (composite): merged: Book the hairdresser for Amira. renew the rego. bread — “Book the hairdresser for Amira. renew the rego. bread”
- bd-02551 (composite): merged: Sign Ethan's permission note for parent-teacher interviews — “Book the dentist for Mateo / sign Ethan's permission note for parent-teacher interviews / email Jack's teacher”
- bd-02560 (composite): merged: Sign Ava's permission note for parent-teacher interviews — “Sign Ava's permission note for parent-teacher interviews / email Jack's teacher about the excursion / order a ”
- bd-02758 (composite): merged: Sign Ava's permission note for the school play and apples — “sign Ava's permission note for the school play and apples and return the library books”
- bd-02777 (composite): merged: Get a water bottle for Ethan — “book the vet for Jack get a water bottle for Ethan renew the rego pay the water bill by Tuesday”
- bd-02789 (composite): merged: Pick up Noah from a party — “get a raincoat for Noah pick up Noah from a party at 3:15pm book the doctor for Sam renew the rego”
- bd-02831 (composite): merged: Sign Sam's permission note for parent-teacher interviews — “sign Sam's permission note for parent-teacher interviews email Priya's teacher about swimming renew the licenc”
- bd-02946 (composite): merged: Book the mechanic for Amira — “Get a hat for Amira, and book the mechanic for Amira, and renew the licence plate sticker”
- bd-02993 (composite): merged: Pick up Mateo from soccer — “Get new goggles for Mateo / pick up Mateo from soccer at 5:30pm / order a birthday present for Ruby's party on”
- bd-03000 (composite): merged: Book the vet for Jack — “Book the vet for Jack. email Lucas's teacher about the book fair. get a lunchbox for Jack. renew the licence p”
- bd-03099 (composite): merged: Get a water bottle for Kai — “book a car service order a birthday present for Priya's party on Sunday pay the water bill by Sunday get a wat”
- bd-03192 (composite): merged: Get a water bottle for Leo — “Pay the water bill by Monday. get a water bottle for Leo”
- bd-03321 (typing): missing: bread — “bred return the library books”
- bd-06605 (corrections): new task: Book the car service — “Book the car service”
- bd-09718 (unseen): false task: Alex is doing pickup — “Alex is doing pickup Thursday”
- bd-09719 (unseen): false task: Jordan is doing pickup — “Jordan is doing pickup Thursday”
- bd-09739 (unseen): false task: Dan is doing pickup — “Dan is doing pickup Thursday”
- bd-09753 (unseen): false task: Chris is doing pickup — “Chris is doing pickup Thursday”
- bd-09804 (unseen): false task: Tom is doing pickup — “Tom is doing pickup Thursday”
- bd-09834 (unseen): false task: Raj is doing pickup — “Raj is doing pickup Thursday”
- bd-09862 (unseen): false task: Ben is doing pickup — “Ben is doing pickup Thursday”
- bd-09883 (unseen): false task: Luis is doing pickup — “Luis is doing pickup Thursday”
