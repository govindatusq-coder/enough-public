# Blind held-out set results

Hand-written by a separate agent that never saw the rules or the generator (evaluation/beardump/heldout-blind.json). Rules only: no AI, no network.
Run once, before any change was made in response to it. These are benchmark results, not real-world performance or user research.

| Measure | before | after |
|---|---|---|
| Cases passing all checks | 84/160 (52.5%) | 105/160 (65.6%) |
| Held-out group passing | 84/160 | 105/160 |
| False tasks (should be nothing) | 32 | 19 |
| Questions asked at capture | 0 | 0 |
| Critical semantic failures | S12: 6 | S12: 6 |
| Median / p95 time per entry | 1.4 / 151.0 ms | 1.7 / 153.4 ms |

## By group

| Group | Cases | before | after |
|---|---|---|---|
| blind | 160 | 52.5% | 65.6% |

## Failure kinds

- before: false task 32, forbidden 30, not reconciled 11, new task 10, missing 9, not waiting 6, owner lost 5, date certainty lost 4, secret stored 3
- after: forbidden 22, false task 19, not reconciled 9, missing 7, new task 7, not waiting 6, date certainty lost 4, owner lost 3, secret stored 2

## Sample failures (after)

- blind-037 (blind): missing: bday/birthday — “toilet paper, coffee, bananas, something for dinner tmrw and remind dave about his mum's bday”
- blind-039 (blind): missing: assembly; missing: washing machine — “i feel like I'm drowning. work deadline thursday, school assembly wednesday where emma gets an award, and the ”
- blind-047 (blind): missing: canteen — “Mon: library bag. Tue: sport uniform. Wed: show and tell (something starting with B). Thu: canteen order. Fri:”
- blind-050 (blind): missing: turkey — “Can't believe it's december already lol. need to post the Christmas cards overseas by the 12th and order the t”
- blind-051 (blind): forbidden: A nap lol — “kids need haircuts, the cat needs flea treatment and i need a nap lol”
- blind-060 (blind): forbidden: Call the bank. no wait the credit union — “remind me to call the bank. no wait the credit union”
- blind-062 (blind): forbidden: Pay the electricity bill period new line; forbidden: Pay the electricity bill period new line — “pay the electricity bill period new line get Ruby's flute repaired”
- blind-066 (blind): forbidden: Order the cake from Woolies — “Order the cake from Woolies for Saturday, actually make that Coles”
- blind-071 (blind): forbidden: Hey siri — “hey siri remind me to defrost the chicken”
- blind-072 (blind): forbidden: Email Coach Darren comma; forbidden: Make Saturday's game full stop — “Need to email Coach Darren comma tell him Sam can't make Saturday's game full stop”
- blind-092 (blind): false task: Honestly what even is my life lol — “honestly what even is my life lol”
- blind-093 (blind): false task: If I won lotto I'd hire a nanny and a chef and a cleaner; forbidden: If I won lotto I'd hire a nanny and a chef and a cleaner; forbidden: If I won lotto I'd hire a nanny and a chef and a cleaner; forbidden: If I won lotto I'd hire a nanny and a chef and a cleaner — “If I won lotto I'd hire a nanny and a chef and a cleaner”
- blind-096 (blind): false task: Why do school need 47 different apps to send one newsletter — “why do schools need 47 different apps to send one newsletter”
- blind-098 (blind): false task: I could really use a holiday; forbidden: I could really use a holiday — “I could really use a holiday”
- blind-099 (blind): false task: Note to self: you're doing better than you think — “Note to self: you're doing better than you think”
- blind-100 (blind): false task: Mental note: Tom's teacher is lovely — “mental note: Tom's teacher is lovely”
- blind-101 (blind): false task: Breathe lol; forbidden: Breathe lol — “need to remember to breathe lol”
- blind-102 (blind): false task: Would it be crazy to just move to the country; forbidden: Would it be crazy to just move to the country — “would it be crazy to just move to the country”
- blind-103 (blind): false task: Ugh the school mum group chat is SO much — “ugh the school mum group chat is SO much today”
- blind-104 (blind): false task: Sometimes I wonder if anyone would notice if | I just stopped doing the laundry; forbidden: I just stopped doing the laundry — “sometimes I wonder if anyone would notice if I just stopped doing the laundry”
- blind-105 (blind): false task: Probably drink more water but here we are on my third coffee; forbidden: Probably drink more water but here we are on my third coffee; forbidden: Probably drink more water but here we are on my third coffee — “I should probably drink more water but here we are on my third coffee”
- blind-107 (blind): false task: Kids asleep. wine open. nobody talk to me; forbidden: Kids asleep. wine open. nobody talk to me — “kids asleep. wine open. nobody talk to me”
- blind-109 (blind): false task: Pretty sure the toddler is plotting against me — “pretty sure the toddler is plotting against me”
- blind-110 (blind): false task: Mum guilt is real today. Work kept me late and I missed bedtime — “Mum guilt is real today. Work kept me late and I missed bedtime”
- blind-112 (blind): not reconciled: Book dentist for Mia — “dentist booked for mia, 3pm on the 15th”
- blind-113 (blind): not reconciled: Buy cereal — “don't buy cereal, mum's dropping some over”
- blind-114 (blind): false task: We are NOT doing the school fundraiser chocolates this year; forbidden: We are NOT doing the school fundraiser chocolates this year — “don't let me forget we are NOT doing the school fundraiser chocolates this year”
- blind-115 (blind): new task: Scratch the plumber, Dave fixed the tap; not reconciled: Call plumber about tap — “scratch the plumber, Dave fixed the tap”
- blind-117 (blind): new task: Swimming's cancelled for the term, pool's closed for repairs; not reconciled: Book swimming lessons — “swimming's cancelled for the term, pool's closed for repairs”
- blind-119 (blind): new task: Library books returned!! only 3 weeks late; not reconciled: Return library books — “library books returned!! only 3 weeks late”
- blind-120 (blind): false task: Do NOT sign Jack up for footy again this year, he hated it; forbidden: Do NOT sign Jack up for footy again this year, he hated it — “do NOT sign Jack up for footy again this year, he hated it”
- blind-121 (blind): new task: Got Max's shoes at Kmart on the way home; not reconciled: Order school shoes for Max — “got Max's shoes at Kmart on the way home”
- blind-122 (blind): not reconciled: Renew rego — “Rego's done. Also need to book the car service”
- blind-123 (blind): not reconciled: Grocery order — “Skip the grocery order this week, we're away”
- blind-124 (blind): new task: Pick up the dave grabbed the dry cleaning; not reconciled: Pick up dry cleaning — “dave grabbed the dry cleaning”
- blind-125 (blind): false task: Buy a present for Lucas's party, it's a no-gifts party; forbidden: Buy a present for Lucas's party, it's a no-gifts party; forbidden: Buy a present for Lucas's party, it's a no-gifts party — “No need to buy a present for Lucas's party, it's a no-gifts party”
- blind-126 (blind): not waiting — “once the new car seat arrives, install it and get the fitting checked”
- blind-127 (blind): missing: excursion; date certainty lost — “think the excursion money is due fri? not sure”
- blind-130 (blind): owner lost: Jess — “Jess is doing the school run all next week”
- blind-133 (blind): owner lost: Rob — “Rob's handling the car rego this year”
