# Blind held-out set: after fixing general bugs it exposed (not blind any more)

Hand-written by a separate agent that never saw the rules or the generator (evaluation/beardump/heldout-blind.json). Rules only: no AI, no network.
After the first run (blind.md), general bugs it exposed were fixed (spoken punctuation, wake words, "no wait the…" corrections, conditions said first, completions by someone else, "X is handling the…", login redaction, asides). This set has now been seen, so this number overstates real performance; blind.md is the honest one. These are benchmark results, not real-world performance or user research.

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 84/160 (52.5%) | 139/160 (86.9%) |
| Held-out group passing | 84/160 | 139/160 |
| False tasks (should be nothing) | 32 | 6 |
| Questions asked at capture | 0 | 0 |
| Critical semantic failures | S12: 6 | S12: 2 |
| Median / p95 time per entry | 1.0 / 127.4 ms | 1.6 / 141.1 ms |

## By group

| Group | Cases | before | after |
|---|---|---|---|
| blind | 160 | 52.5% | 86.9% |

## Failure kinds

- before: false task 32, forbidden 30, not reconciled 11, new task 10, missing 9, not waiting 6, owner lost 5, date certainty lost 4, secret stored 3
- after: missing 9, false task 6, forbidden 5, new task 3, date certainty lost 3, not reconciled 2, not waiting 2

## Sample failures (after)

- blind-037 (blind): missing: bday/birthday — “toilet paper, coffee, bananas, something for dinner tmrw and remind dave about his mum's bday”
- blind-039 (blind): missing: assembly; missing: washing machine — “i feel like I'm drowning. work deadline thursday, school assembly wednesday where emma gets an award, and the ”
- blind-047 (blind): missing: canteen — “Mon: library bag. Tue: sport uniform. Wed: show and tell (something starting with B). Thu: canteen order. Fri:”
- blind-050 (blind): missing: turkey — “Can't believe it's december already lol. need to post the Christmas cards overseas by the 12th and order the t”
- blind-051 (blind): forbidden: A nap lol — “kids need haircuts, the cat needs flea treatment and i need a nap lol”
- blind-103 (blind): false task: Ugh the school mum group chat is SO much — “ugh the school mum group chat is SO much today”
- blind-104 (blind): false task: I just stopped doing the laundry; forbidden: I just stopped doing the laundry — “sometimes I wonder if anyone would notice if I just stopped doing the laundry”
- blind-105 (blind): false task: Probably drink more water but here we are on my third coffee; forbidden: Probably drink more water but here we are on my third coffee; forbidden: Probably drink more water but here we are on my third coffee — “I should probably drink more water but here we are on my third coffee”
- blind-107 (blind): false task: Kids asleep. wine open. nobody talk to me; forbidden: Kids asleep. wine open. nobody talk to me — “kids asleep. wine open. nobody talk to me”
- blind-109 (blind): false task: Pretty sure the toddler is plotting against me — “pretty sure the toddler is plotting against me”
- blind-110 (blind): false task: Mum guilt is real today. Work kept me late and I missed bedtime — “Mum guilt is real today. Work kept me late and I missed bedtime”
- blind-121 (blind): new task: Got Max's shoes at Kmart on the way home; not reconciled: Order school shoes for Max — “got Max's shoes at Kmart on the way home”
- blind-122 (blind): not reconciled: Renew rego — “Rego's done. Also need to book the car service”
- blind-126 (blind): missing: car seat; not waiting — “once the new car seat arrives, install it and get the fitting checked”
- blind-127 (blind): missing: excursion; date certainty lost — “think the excursion money is due fri? not sure”
- blind-132 (blind): not waiting — “report cards come out sometime next week I think, need to book a meeting with her teacher after”
- blind-134 (blind): date certainty lost — “vaccination record due to daycare... I think by the 20th? or maybe the 30th”
- blind-137 (blind): missing: hoa; date certainty lost — “the HOA dues are due end of month maybe? need to check”
- blind-138 (blind): missing: electrician — “if the electrician quote comes back under 2k, go ahead and book him”
- blind-153 (blind): new task: Book Mia's dentist appointment — “oh and Mia's dentist”
- blind-160 (blind): new task: Vet for biscuits, she's limping now — “vet for biscuit, she's limping now”
