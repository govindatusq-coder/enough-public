# Bear Systems catalogue (144)

Generated from `lib/bear/systems` by `scripts/print-bear-systems.mjs`. Do not edit by hand.

A hidden intelligence layer: never shown as a catalogue, never created as lists in bulk. A system becomes visible only when she says yes to it.

**Never assumed, in any system:** who in the household does it (no assumption about roles, gender or who the default parent is); income, spending power or what she can afford; religion, culture, or which celebrations and holidays she keeps; health conditions, diagnoses or medications she hasn’t told Bear about; that there are children, a partner, pets or a car unless she said so.

**Always quiet when:** Proactive Help is off; she has said today is a wiped-out or chaotic day; she dismissed this system’s suggestion (it waits 14 days, and 60 after the second time; “Not now” waits 7); she has dismissed three suggestions in a row (Bear backs off for a week); three suggestions have already been shown today; quiet hours, and outside the times she said help is welcome.

## Food and household provisioning

*Group defaults (used where a system doesn’t set its own).* Domain: `meals` · List contexts: Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

- Minimum information: what she usually buys or cooks (from her own entries, or a quick tick list)
- Optional personalisation: dietary needs she mentions; the shop she uses; which night is busiest; how many she cooks for
- Triggers: day: the day before her usual shop; behaviour: the same item added three times in a month; event: a busy evening (late activity, late work)
- Safe assumptions: an item she has bought before will be bought again; a meal she made more than once is one she is happy to repeat
- Prohibited assumptions: dietary restrictions or allergies she hasn’t stated; portion sizes, budget or which shop she uses; who cooks or shops
- Preparation window: 1–2 days before the shop or the busy night
- Proactive capabilities: pre-fill the shopping list from her staples; offer an easy dinner on a busy night; spot something running low from how often it is added
- Example notifications: “Shopping tomorrow? Your usual staples are ready to add.”; “Swimming finishes late tonight. One of your easy dinners?”
- Suppression: the item is already on this week’s list; she shopped in the last day
- Learns: her staples and how often each comes up; her easy meals; which nights are busy; her usual shop and day

### 001 Anchor Meals

A handful of reliable dinners she can fall back on without deciding. *Removes:* Deciding what’s for dinner from scratch every night.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Meals & lunchboxes
- Example inputs: “spag bol again tonight”; “what’s for dinner”; “tacos tuesday”
- Matching phrases: `!whats for dinner` `!dinner ideas` `!go-to meals` `tacos tuesday` `spag bol` `dinner tonight` `meal ideas`
- Suggestion: “Want to keep a few go-to dinners so you don’t have to decide each night?” · Button: “Choose my go-to dinners” · Becomes: “Your go-to dinners”
- Default template items: Spaghetti bolognese; Tacos; Stir-fry; Roast chicken; Homemade pizza; Soup and toast; Pasta bake
- Clarifying questions: “Which nights would an anchor meal help most?” (choice: Weeknights, Busy nights only, Weekends)
- Connects to: 003 Weekly Meal Rotation, 004 Emergency Meals, 008 Family Food Preferences
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 002 Staples Groceries

The things she buys most weeks, remembered so the shop can be pre-filled. *Removes:* Rebuilding the same shopping list from memory each week.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Groceries & supplies
- Example inputs: “milk eggs bread”; “we’re out of milk”; “bananas and yoghurt”
- Matching phrases: `!out of milk` `!usual groceries` `!weekly shop` `groceries` `supermarket`
- Suggestion: “Would you like me to remember your usual groceries?” · Button: “Build my staples list” · Becomes: “Your usual groceries”
- Default template items: Milk; Bread; Eggs; Butter; Cheese; Yoghurt; Fruit; Vegetables; Rice; Pasta; Coffee; Toilet paper
- Clarifying questions: “Which day do you usually shop?” (choice: Monday, Tuesday, Wednesday, Thursday, Friday, Saturday, Sunday, It varies)
- Connects to: 006 Pantry Essentials, 009 Household Consumables, 011 Supermarket Specials, 010 Bulk Buying
- Reconciled with: domain `replenishment`; list contexts Groceries and shops

### 003 Weekly Meal Rotation

A simple week of dinners that repeats, so planning takes minutes. *Removes:* Planning seven dinners from nothing every week.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Meals & lunchboxes
- Example inputs: “plan meals for the week”; “meal plan”; “what are we eating this week”
- Matching phrases: `!what are we eating` `eating this week` `!meal plan` `!meal planning` `!plan meals` `!plan dinners` `meals for the week` `dinners this week`
- Suggestion: “Want a simple weekly dinner rotation you can reuse?” · Button: “Start my rotation” · Becomes: “Your weekly dinners”
- Default template items: Monday; Tuesday; Wednesday; Thursday; Friday; Saturday; Sunday
- Clarifying questions: “How many dinners a week would you like planned?” (choice: 3, 5, 7)
- Connects to: 001 Anchor Meals, 002 Staples Groceries, 008 Family Food Preferences
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 004 Emergency Meals

Dinners that take almost no effort, for nights that fall apart. *Removes:* Scrambling for dinner when the evening goes sideways.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Meals & lunchboxes
- Example inputs: “easy dinner tonight”; “something quick for dinner”; “takeaway tonight”
- Matching phrases: `!something quick` `quick for dinner` `!easy dinner` `!quick dinner` `!something easy for dinner` `!emergency meal*` `takeaway` `toastie*` `dinner when`
- Suggestion: “Want a short list of easy dinners for nights like this?” · Button: “Save my easy dinners” · Becomes: “Your easy dinners”
- Default template items: Toasties; Eggs on toast; Frozen dumplings; Pasta with pesto; Soup from the freezer; Wraps; Takeaway
- Clarifying questions: “Do you keep anything in the freezer for nights like this?” (yesno)
- Connects to: 001 Anchor Meals, 005 Freezer Inventory, 042 Extracurricular Activities
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 005 Freezer Inventory

What’s in the freezer, so food gets used and dinners are found. *Removes:* Remembering what’s frozen and what needs using.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Meals & lunchboxes, Groceries & supplies
- Example inputs: “use the mince in the freezer”; “defrost chicken”; “freezer is full”
- Matching phrases: `!freezer` `defrost*` `frozen meals` `batch cook*`
- Suggestion: “Want me to keep track of what’s in the freezer?” · Button: “List what’s in my freezer” · Becomes: “In your freezer”
- Default template items: Mince; Chicken; Soup; Bread; Frozen veg; Ice cream; Leftover meals
- Clarifying questions: “Do you batch-cook and freeze meals?” (yesno)
- Connects to: 004 Emergency Meals, 006 Pantry Essentials
- Reconciled with: domain `meals`; list contexts Kitchen and food storage

### 006 Pantry Essentials

The long-life basics she likes to have in the cupboard. *Removes:* Discovering mid-recipe that a basic has run out.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Groceries & supplies
- Example inputs: “out of flour”; “need more rice”; “pantry restock”
- Matching phrases: `more rice` `rice` `!pantry` `out of flour` `olive oil` `tinned tomatoes` `stock cubes` `spices`
- Suggestion: “Want me to remember the pantry basics you like to keep?” · Button: “Build my pantry list” · Becomes: “Your pantry basics”
- Default template items: Flour; Sugar; Rice; Pasta; Olive oil; Tinned tomatoes; Stock; Salt; Spices; Cereal
- Clarifying questions: “Would a reminder to check the pantry before your shop help?” (yesno)
- Connects to: 002 Staples Groceries, 010 Bulk Buying
- Reconciled with: domain `replenishment`; list contexts Kitchen and food storage

### 007 Lunchbox Rotation

Lunchbox ideas that rotate, so mornings don’t need inventing. *Removes:* Inventing a lunchbox every school morning.

- Type: routine · Saying yes: keeps items and answers on the system · only for: school
- Onboarding categories: Meals & lunchboxes, Children & school
- Example inputs: “lunchbox ideas”; “school lunches”; “pack lunches”
- Matching phrases: `!lunchbox*` `!lunch box*` `!school lunch*` `pack lunch*` `recess snack*`
- Suggestion: “Want a lunchbox rotation so mornings are quicker?” · Button: “Set up lunchbox ideas” · Becomes: “Lunchbox ideas”
- Default template items: Sandwich or wrap; Fruit; Vegetable sticks; Yoghurt; Crackers and cheese; Water bottle; Leftovers
- Clarifying questions: “Whose lunchbox is it?” (text)
- Connects to: 002 Staples Groceries, 008 Family Food Preferences, 037 School Essentials
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 008 Family Food Preferences

Who likes and won’t eat what, so meals and shopping fit. *Removes:* Remembering everyone’s likes, dislikes and needs.

- Type: collection · Saying yes: keeps items and answers on the system · kept per person
- Onboarding categories: Meals & lunchboxes
- Example inputs: “Leo won’t eat mushrooms”; “Sam is vegetarian now”; “no nuts at school”
- Matching phrases: `!wont eat` `!doesnt eat` `!allergic to` `vegetarian` `vegan` `gluten free` `dairy free` `fussy eater` `no nuts`
- Suggestion: “Want me to remember what {person} likes and won’t eat?” · Button: “Save {person}’s food notes” · Becomes: “{person}’s food notes”
- Default template items: Favourite dinners; Won’t eat; Allergies or needs; Lunchbox favourites
- Clarifying questions: “Is this an allergy or a preference?” (choice: Allergy, Preference, Not sure)
- Connects to: 001 Anchor Meals, 007 Lunchbox Rotation, 012 Entertaining Menu
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 009 Household Consumables

Cleaning and household things that run out. *Removes:* Noticing too late that a household basic has run out.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Groceries & supplies, Home & cleaning
- Example inputs: “washing powder”; “out of dishwasher tablets”; “bin bags”
- Matching phrases: `!washing powder` `!laundry powder` `!dishwasher tablets` `!toilet paper` `bin bags` `paper towel*` `dishwashing liquid` `cleaning spray` `light globe*` `batteries`
- Suggestion: “Want me to remember the household things you keep running out of?” · Button: “Build my household list” · Becomes: “Your household supplies”
- Default template items: Washing powder; Dishwasher tablets; Toilet paper; Paper towel; Bin bags; Dishwashing liquid; Cleaning spray; Hand soap; Batteries
- Clarifying questions: “Do you buy any of these in bulk?” (yesno)
- Connects to: 002 Staples Groceries, 010 Bulk Buying
- Reconciled with: domain `replenishment`; list contexts Household supplies and shopping

### 010 Bulk Buying

Things bought in bulk, so restocking is timed rather than panicked. *Removes:* Tracking when bulk items will run out.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Groceries & supplies
- Example inputs: “costco run”; “buy toilet paper in bulk”; “big shop”
- Matching phrases: `!bulk` `!costco` `big shop` `stock up` `buy in bulk`
- Suggestion: “Want me to keep a list of what you buy in bulk?” · Button: “List my bulk buys” · Becomes: “What you buy in bulk”
- Default template items: Toilet paper; Laundry liquid; Rice; Nappies; Pet food; Coffee
- Clarifying questions: “Where do you buy in bulk?” (text)
- Connects to: 002 Staples Groceries, 009 Household Consumables, 011 Supermarket Specials
- Reconciled with: domain `shopping`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 011 Supermarket Specials

Items worth buying when they’re on special. *Removes:* Remembering what to watch for at half price.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Groceries & supplies, Bills & renewals
- Example inputs: “coffee is half price”; “wait for specials”; “catalogue”
- Matching phrases: `!half price` `!on special` `!specials` `catalogue` `on sale`
- Suggestion: “Want a short list of things to grab when they’re on special?” · Button: “Start my specials list” · Becomes: “Grab when on special”
- Default template items: Coffee; Laundry liquid; Nappies; Meat for the freezer; Toiletries
- Clarifying questions: “Which supermarket do you use most?” (text)
- Connects to: 002 Staples Groceries, 083 Price Watch, 010 Bulk Buying
- Reconciled with: domain `shopping`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

### 012 Entertaining Menu

Dishes that work for guests, so hosting starts from a menu. *Removes:* Deciding what to cook every time people come over.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Meals & lunchboxes, Birthdays & celebrations
- Example inputs: “people coming for dinner”; “bbq on saturday”; “what to cook for guests”
- Matching phrases: `!dinner party` `!having people over` `!people coming` `bbq` `barbecue` `host* dinner` `guests`
- Suggestion: “Want to keep a menu that works for guests?” · Button: “Start my entertaining menu” · Becomes: “Your entertaining menu”
- Default template items: Starter; Main; Side salad; Dessert; Drinks; Something for dietary needs
- Clarifying questions: “Roughly how many people?” (choice: Up to 6, 7–12, More than 12)
- Connects to: 022 Hosting Checklist, 008 Family Food Preferences
- Reconciled with: domain `meals`; list contexts Meal planning; Groceries and shops; Kitchen and food storage; Household supplies and shopping

## Family and social relationships

*Group defaults (used where a system doesn’t set its own).* Domain: `social` · Coverage Pack: `family` · List contexts: Birthdays and parties; Gifts and thoughtful gestures; Friends and relationships; Holidays and traditions

- Minimum information: the person’s name; the date, when there is one
- Optional personalisation: what each person likes; who she usually buys for; how far ahead she likes to shop
- Triggers: year: a birthday or anniversary she has given Bear; time: three weeks before, again a week before; behaviour: a gift idea mentioned in passing
- Safe assumptions: a gift idea she wrote down is worth keeping for that person; a date she gave repeats every year
- Prohibited assumptions: someone’s age, gender or what they like; which holidays she celebrates; who is responsible for buying gifts
- Preparation window: 2–3 weeks before the date
- Proactive capabilities: remind her of saved gift ideas before a birthday; keep dates without her re-entering them; gather ideas mentioned in passing
- Example notifications: “Emma’s birthday is in three weeks. You saved one gift idea: a bike.”
- Suppression: a gift for this occasion is already bought; the date has passed
- Learns: birthdays and anniversaries; gift ideas per person; who she buys for; how early she likes to start

### 013 Gift Ideas

Gift ideas kept per person, caught the moment they come up. *Removes:* Trying to remember what someone said they wanted.

- Type: collection · Saying yes: files the task into its list · kept per person
- Onboarding categories: Birthdays & celebrations
- Example inputs: “Emma wants a bike for her birthday”; “gift for Mum”; “present idea”
- Matching phrases: `!gift idea*` `!present idea*` `!wants a` `!would love a` `!asked for a` `present for` `gift for` `for her birthday` `for his birthday` `for their birthday` `wish list`
- Suggestion: “Save this to {person}’s gift ideas?” · Button: “Save to {person}’s gift ideas” · Becomes: “{person}’s gift ideas”
- Default template items: —
- Clarifying questions: “When is {person}’s birthday?” (date)
- Connects to: 014 Birthday Calendar, 019 Family Wishlist, 083 Price Watch, 015 Christmas Planning
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Gifts and thoughtful gestures

### 014 Birthday Calendar

Everyone’s birthdays, kept once, with time to prepare. *Removes:* Remembering birthdays and realising too late.

- Type: anticipation · Saying yes: keeps items and answers on the system · kept per person
- Onboarding categories: Birthdays & celebrations
- Example inputs: “Dad’s birthday is 3 March”; “birthday card for Gran”; “remember Jo’s birthday”
- Matching phrases: `!birthday card` `!birthday present` `!birthdays` `birthday` `turns`
- Suggestion: “Want me to remember {person}’s birthday?” · Button: “Add {person}’s birthday” · Becomes: “Birthdays”
- Default template items: —
- Clarifying questions: “When is {person}’s birthday?” (date); “How far ahead would you like a heads-up?” (choice: A week, Two weeks, Three weeks)
- Connects to: 013 Gift Ideas, 048 Children’s Birthday Parties, 024 Important Anniversaries
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Birthdays and parties

### 015 Christmas Planning

Gifts, food and plans for Christmas, started early and kept in one place. *Removes:* Holding the whole of December in her head.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Birthdays & celebrations
- Example inputs: “christmas presents”; “christmas lunch”; “secret santa”
- Matching phrases: `!christmas` `!xmas` `secret santa` `advent` `christmas lunch` `christmas cards`
- Suggestion: “Want a Christmas plan to keep everything in one place?” · Button: “Start my Christmas plan” · Becomes: “Christmas plan”
- Default template items: Gift list; Christmas lunch menu; Cards; Decorations; Who’s hosting; Wrapping paper; Teacher gifts
- Clarifying questions: “Are you hosting this year?” (yesno)
- Connects to: 013 Gift Ideas, 016 Family Traditions, 127 Teacher Gifts and Appreciation, 022 Hosting Checklist
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Holidays and traditions

### 016 Family Traditions

The things her family does every year, so they don’t slip. *Removes:* Remembering and organising traditions each year.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Birthdays & celebrations
- Example inputs: “easter egg hunt”; “tradition”; “every year we”
- Matching phrases: `tradition*` `!every year we` `easter egg hunt` `pancake day` `advent calendar`
- Suggestion: “Want to keep your family traditions so none slip by?” · Button: “Save our traditions” · Becomes: “Your family traditions”
- Default template items: Birthday breakfast; Easter egg hunt; Christmas Eve; First day of school photo; Annual holiday
- Clarifying questions: “Which tradition is coming up next?” (text)
- Connects to: 015 Christmas Planning, 023 Family Adventures
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Holidays and traditions

### 017 Social Catch-ups

People she means to see, so catching up actually happens. *Removes:* Remembering who she hasn’t seen in ages.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Birthdays & celebrations, Time for myself
- Example inputs: “catch up with Kate”; “coffee with Jess”; “haven’t seen the girls”
- Matching phrases: `!catch up with` `!catch-up with` `coffee with` `dinner with` `drinks with` `havent seen`
- Suggestion: “Want a list of people you’d like to catch up with?” · Button: “Start my catch-up list” · Becomes: “People to catch up with”
- Default template items: —
- Clarifying questions: “How often would you like to catch up?” (choice: Monthly, Every few months, Whenever)
- Connects to: 021 Relationship Check-ins, 109 Networking Follow-ups
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Friends and relationships

### 018 Thank You List

Thank-yous owed, so kindness gets acknowledged. *Removes:* Remembering who to thank and for what.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Birthdays & celebrations
- Example inputs: “thank you card for Sue”; “thank the neighbours”; “send thanks”
- Matching phrases: `!thank you card*` `!thank-you card*` `!thank you note*` `thank the` `send thanks` `say thanks`
- Suggestion: “Want to keep a thank-you list so none get missed?” · Button: “Start my thank-you list” · Becomes: “Thank-yous to send”
- Default template items: —
- Clarifying questions: “Do you usually send a card, message or something small?” (choice: Card, Message, Something small)
- Connects to: 013 Gift Ideas, 127 Teacher Gifts and Appreciation
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Gifts and thoughtful gestures

### 019 Family Wishlist

What each person in the family would like, for any occasion. *Removes:* Answering “what would they like?” from memory.

- Type: collection · Saying yes: files the task into its list · kept per person
- Onboarding categories: Birthdays & celebrations
- Example inputs: “Leo would like lego”; “wishlist”; “Sam needs new headphones”
- Matching phrases: `would like` `needs new` `lego` `headphones` `!wishlist` `!wish list` `would like a` `would love` `has been asking for`
- Suggestion: “Add this to {person}’s wishlist?” · Button: “Save to {person}’s wishlist” · Becomes: “{person}’s wishlist”
- Default template items: —
- Clarifying questions: “Is this for a particular occasion?” (choice: Birthday, Christmas, Anytime)
- Connects to: 013 Gift Ideas, 014 Birthday Calendar, 083 Price Watch
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Birthdays and parties; Gifts and thoughtful gestures; Friends and relationships; Holidays and traditions

### 020 Children’s Friends

Children’s friends and their parents’ details, for playdates and parties. *Removes:* Hunting for a parent’s number or a friend’s name.

- Type: collection · Saying yes: files the task into its list · only for: children
- Onboarding categories: Children & school, Birthdays & celebrations
- Example inputs: “playdate with Ava”; “Ava’s mum’s number”; “sleepover at Jack’s”
- Matching phrases: `!playdate` `!play date` `mums number` `dads number` `sleepover`
- Suggestion: “Want to keep your children’s friends and parent contacts in one place?” · Button: “Start a friends list” · Becomes: “Children’s friends”
- Default template items: Friend’s name; Parent’s name; Phone; Allergies; Address
- Clarifying questions: “Whose friend is this?” (text)
- Connects to: 048 Children’s Birthday Parties, 042 Extracurricular Activities
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Parenting and children's routines

### 021 Relationship Check-ins

Time set aside for the people closest to her. *Removes:* Letting the important relationships run on autopilot.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself, Sharing the load
- Example inputs: “date night”; “call Mum”; “check in with Sam”
- Matching phrases: `!date night` `!call mum` `!call dad` `check in with` `ring mum` `ring dad`
- Suggestion: “Want a gentle rhythm for keeping in touch with the people who matter?” · Button: “Set up my check-ins” · Becomes: “Keeping in touch”
- Default template items: Date night; Call family; Check in with a friend; One-on-one time with each child
- Clarifying questions: “Who would you like to keep in touch with regularly?” (text)
- Connects to: 017 Social Catch-ups, 024 Important Anniversaries
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Friends and relationships

### 022 Hosting Checklist

Everything hosting needs, ticked off rather than remembered. *Removes:* Remembering every job before guests arrive.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Birthdays & celebrations, Home & cleaning
- Example inputs: “hosting on Saturday”; “party at ours”; “family coming to stay”
- Matching phrases: `!hosting` `host a` `!party at ours` `!coming to stay` `guests arriving` `having people`
- Suggestion: “Want a hosting checklist so nothing’s forgotten?” · Button: “Make my hosting checklist” · Becomes: “Hosting checklist”
- Default template items: Menu; Shopping; Clean the bathroom; Spare bed made; Drinks and ice; Chairs and plates; Music
- Clarifying questions: “When is it?” (date)
- Connects to: 012 Entertaining Menu, 048 Children’s Birthday Parties, 067 Cleaning Rotation
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Weddings and major gatherings

### 023 Family Adventures

Outings and adventures the family wants to do one day. *Removes:* Thinking of something to do when a free day comes.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Travel & holidays, Birthdays & celebrations
- Example inputs: “we should go to the zoo”; “try the new park”; “one day go camping”
- Matching phrases: `try the new` `park` `we should go` `one day` `!bucket list` `day trip` `zoo` `museum` `aquarium` `theme park`
- Suggestion: “Want to keep a list of family adventures for free days?” · Button: “Start our adventures list” · Becomes: “Family adventures”
- Default template items: —
- Clarifying questions: “Are these for weekends or holidays?” (choice: Weekends, Holidays, Both)
- Connects to: 056 Family Day Out, 057 Travel Wishlist, 039 School Holiday Planning
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Outings, entertainment and weekends

### 024 Important Anniversaries

Anniversaries and dates that matter, remembered with time to plan. *Removes:* Remembering the dates that carry meaning.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Birthdays & celebrations
- Example inputs: “our anniversary”; “wedding anniversary”; “anniversary dinner”
- Matching phrases: `!anniversary` `!anniversaries`
- Suggestion: “Want me to remember this anniversary each year?” · Button: “Save the anniversary” · Becomes: “Important dates”
- Default template items: —
- Clarifying questions: “What’s the date?” (date)
- Connects to: 014 Birthday Calendar, 021 Relationship Check-ins
- Reconciled with: domain `social`, Coverage Pack `family`; list contexts Friends and relationships

## Weekly and daily planning

*Group defaults (used where a system doesn’t set its own).* Domain: `personal_goals` · List contexts: Personal planning and open loops

- Minimum information: which day or time suits her
- Optional personalisation: the day she likes to plan; how long she has; what always needs checking
- Triggers: day: the day she plans (or the end of the working week); time: the evening before a busy day; behaviour: a run of postponed tasks
- Safe assumptions: a routine she did twice is one she may want again
- Prohibited assumptions: her working hours, energy or capacity; that a weekend is free
- Preparation window: the evening before, or the planning day itself
- Proactive capabilities: offer a short reset when the week turns; pull together what’s coming; suggest dropping what keeps sliding
- Example notifications: “Sunday evening: a five-minute look at next week?”
- Suppression: she already reviewed the week; she’s away
- Learns: her planning day and time; her checklist; what she always forgets

### 025 Weekly Review

A short look back and ahead, once a week. *Removes:* Carrying the whole week’s loose ends in her head.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning
- Example inputs: “get organised for next week”; “plan the week”; “weekly review”
- Matching phrases: `!get organised for next week` `!organised for next week` `!plan the week` `!plan next week` `!weekly review` `!week ahead` `next week`
- Suggestion: “Want a short weekly review to get organised for the week ahead?” · Button: “Set up my weekly review” · Becomes: “Your weekly review”
- Default template items: What’s coming up; What’s overdue; Who I’m waiting on; What can go; One thing for me
- Clarifying questions: “Which day suits a weekly look ahead?” (choice: Friday, Saturday, Sunday, Monday)
- Connects to: 026 Weekly Reset, 027 Sunday Preparation, 031 Monthly Review
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 026 Weekly Reset

Getting the house and week back to a starting point. *Removes:* Deciding what “reset” means every week.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning, Home & cleaning
- Example inputs: “reset the house”; “weekly reset”; “tidy for the week”
- Matching phrases: `!tidy for the week` `!weekly reset` `!reset the house` `!reset for the week` `tidy up for the week`
- Suggestion: “Want a weekly reset checklist?” · Button: “Make my weekly reset” · Becomes: “Your weekly reset”
- Default template items: Laundry done; Kitchen cleared; Bins out; Fridge checked; Bags packed; Calendar checked
- Clarifying questions: “When do you usually reset?” (choice: Friday, Saturday, Sunday)
- Connects to: 025 Weekly Review, 027 Sunday Preparation, 067 Cleaning Rotation
- Reconciled with: domain `cleaning_laundry`; list contexts Personal planning and open loops

### 027 Sunday Preparation

Getting ready on Sunday so Monday starts calm. *Removes:* Starting the week on the back foot.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning
- Example inputs: “sunday prep”; “meal prep sunday”; “get ready for monday”
- Matching phrases: `!sunday prep` `!meal prep` `!ready for monday` `sunday night` `sunday`
- Suggestion: “Want a Sunday prep list so Monday starts calmly?” · Button: “Make my Sunday prep” · Becomes: “Sunday preparation”
- Default template items: Check the week’s calendar; Plan dinners; Uniforms washed; Lunch things in; Bags by the door
- Clarifying questions: “What time on Sunday suits?” (choice: Morning, Afternoon, Evening)
- Connects to: 025 Weekly Review, 026 Weekly Reset, 030 Tomorrow’s Essentials
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 028 Morning Launchpad

A short morning routine so everyone gets out the door. *Removes:* Remembering every morning job under pressure.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning
- Example inputs: “mornings are chaos”; “out the door on time”; “morning routine”
- Matching phrases: `!morning routine` `!out the door` `!school run` `mornings`
- Suggestion: “Want a morning launchpad list to get out the door easier?” · Button: “Make my morning list” · Becomes: “Morning launchpad”
- Default template items: Breakfast; Teeth and hair; Bags and lunches; Keys, phone, wallet; Check the weather
- Clarifying questions: “What time do you need to leave?” (text)
- Connects to: 029 Evening Reset, 030 Tomorrow’s Essentials
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 029 Evening Reset

A few jobs at night so the morning is easier. *Removes:* Waking up to yesterday’s mess.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning, Home & cleaning
- Example inputs: “evening routine”; “before bed”; “tidy tonight”
- Matching phrases: `!evening routine` `!before bed` `!night routine` `tidy tonight`
- Suggestion: “Want an evening reset to make mornings easier?” · Button: “Make my evening reset” · Becomes: “Evening reset”
- Default template items: Dishes done; Bench cleared; Bags packed; Clothes out for tomorrow; Phone charging
- Clarifying questions: “When does your evening usually settle?” (choice: 7 pm, 8 pm, 9 pm, Later)
- Connects to: 028 Morning Launchpad, 030 Tomorrow’s Essentials
- Reconciled with: domain `cleaning_laundry`; list contexts Personal planning and open loops

### 030 Tomorrow’s Essentials

What tomorrow needs, gathered the night before. *Removes:* Remembering at the door what was needed today.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning
- Example inputs: “don’t forget tomorrow”; “need for tomorrow”; “bring tomorrow”
- Matching phrases: `!for tomorrow` `!need tomorrow` `!bring tomorrow` `dont forget tomorrow`
- Suggestion: “Want me to gather what tomorrow needs each evening?” · Button: “Set up tomorrow’s essentials” · Becomes: “Tomorrow’s essentials”
- Default template items: Library bag; Sports uniform; Notes signed; Money for excursion; Work pass
- Clarifying questions: “When would a reminder of tomorrow’s things help?” (choice: After dinner, Before bed)
- Connects to: 028 Morning Launchpad, 029 Evening Reset, 037 School Essentials
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 031 Monthly Review

A monthly look at money, plans and what’s coming. *Removes:* Being surprised by what the month brings.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning, Bills & renewals
- Example inputs: “monthly review”; “end of month”; “plan next month”
- Matching phrases: `!monthly review` `!end of month` `!plan next month` `next month`
- Suggestion: “Want a short monthly review?” · Button: “Set up my monthly review” · Becomes: “Monthly review”
- Default template items: Bills due; Birthdays this month; Renewals; School dates; Something to look forward to
- Clarifying questions: “When in the month suits?” (choice: First weekend, Last weekend, Payday)
- Connects to: 025 Weekly Review, 078 Family Budget Calendar, 075 Annual Renewals
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 032 Term Planning

A view of the school term so its busy weeks are seen early. *Removes:* Holding the term’s dates and deadlines in her head.

- Type: anticipation · Saying yes: keeps items and answers on the system · only for: school
- Onboarding categories: Children & school, Weekly planning
- Example inputs: “term planner”; “school term dates”; “plan the term”
- Matching phrases: `!term dates` `!term planner` `!plan the term` `this term` `next term`
- Suggestion: “Want to plan the term so the busy weeks don’t sneak up?” · Button: “Start my term plan” · Becomes: “Term plan”
- Default template items: Term dates; Excursions; Sports carnivals; Parent-teacher interviews; Assessment due dates; Pupil-free days
- Clarifying questions: “When does the term start?” (date)
- Connects to: 038 School Calendar, 039 School Holiday Planning, 044 School Forms
- Reconciled with: domain `school_admin`; list contexts Personal planning and open loops

### 033 Seasonal Reset

Jobs that come with each season, done once a season. *Removes:* Remembering seasonal jobs at the right time.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning, Weekly planning
- Example inputs: “swap winter clothes”; “spring clean”; “get the heater out”
- Matching phrases: `!spring clean` `!winter clothes` `!summer clothes` `change of season` `heater` `air con`
- Suggestion: “Want a seasonal reset list for jobs that come round each season?” · Button: “Make my seasonal reset” · Becomes: “Seasonal reset”
- Default template items: Swap wardrobes; Check smoke alarms; Service heater or air con; Clean gutters; Check school uniforms fit
- Clarifying questions: “Which season are you heading into?” (choice: Summer, Autumn, Winter, Spring)
- Connects to: 063 Home Maintenance Calendar, 130 Clothing and Seasonal Wardrobe, 067 Cleaning Rotation
- Reconciled with: domain `home_maintenance`; list contexts Personal planning and open loops

### 034 Busy Week Survival

A plan for heavy weeks: what to drop, simplify and ask for. *Removes:* Working out in the moment how to get through.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning
- Example inputs: “crazy week”; “busy week ahead”; “flat out this week”
- Matching phrases: `!busy week` `!crazy week` `!flat out` `!hectic week` `big week`
- Suggestion: “Want a busy-week plan so this one is easier?” · Button: “Make my busy-week plan” · Becomes: “Busy week plan”
- Default template items: Easy dinners planned; What can wait; Who can help; Lifts arranged; One thing for me
- Clarifying questions: “What usually goes first in a busy week?” (text)
- Connects to: 004 Emergency Meals, 035 Low Energy Day, 113 Things Others Can Own
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

### 035 Low Energy Day

What still matters, and what can go, on a low day. *Removes:* Deciding what’s essential when there’s nothing left.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself, Weekly planning
- Example inputs: “exhausted today”; “no energy”; “feeling flat”
- Matching phrases: `!low energy` `!no energy` `!exhausted` `!wiped out` `feeling flat` `tired today`
- Suggestion: “Want a low-energy plan for days like this?” · Button: “Make my low-energy plan” · Becomes: “On a low-energy day”
- Default template items: Feed everyone; Kids where they need to be; One small job; Rest; Ask for help
- Clarifying questions: “What helps on days like this?” (text)
- Connects to: 034 Busy Week Survival, 096 When I’m Overwhelmed, 091 Restorative Activities
- Reconciled with: domain `wellbeing`; list contexts Personal planning and open loops

### 036 Things I Can Stop Doing

Jobs she could drop, simplify or hand on. *Removes:* Carrying jobs no one would miss.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself, Sharing the load
- Example inputs: “stop ironing”; “no longer need to”; “could drop”
- Matching phrases: `stop` `ironing` `!stop doing` `!could drop` `!dont need to` `!no longer need`
- Suggestion: “Want a list of things you could stop doing?” · Button: “Start my stop-doing list” · Becomes: “Things I can stop doing”
- Default template items: —
- Clarifying questions: “Would you drop it, simplify it, or hand it over?” (choice: Drop it, Simplify it, Hand it over)
- Connects to: 113 Things Others Can Own, 120 Responsibilities to Renegotiate, 121 Outsourcing Opportunities
- Reconciled with: domain `personal_goals`; list contexts Personal planning and open loops

## Children and parenting

*Group defaults (used where a system doesn’t set its own).* Domain: `school_admin` · Coverage Pack: `school` · List contexts: School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

- Minimum information: the child’s name, when it matters; the day or date
- Optional personalisation: each child’s school, year and activities; sizes; usual days
- Triggers: year: start of term, end of term, school holidays; day: activity days; event: a school notice or form; behaviour: the same school item needed again
- Safe assumptions: a weekly activity she mentioned twice on the same weekday is weekly
- Prohibited assumptions: that there are children, or their ages, unless she said; which school or term dates; who does pickup or forms
- Preparation window: a week before term changes; the day before an activity
- Proactive capabilities: remember sizes and school essentials; prepare for term and holidays; keep activity days so busy nights are seen ahead
- Example notifications: “Term starts in a week. Want the back-to-school list?”
- Suppression: she has no children (or said so); school holidays, for term-time systems
- Learns: children’s names, schools and activities; activity days; sizes; school dates

### 037 School Essentials

The school things that run out or go missing. *Removes:* Discovering the night before that something’s missing.

- Type: replenishment · Saying yes: keeps items and answers on the system · kept per person · only for: school
- Onboarding categories: Children & school
- Example inputs: “new school shoes”; “glue sticks”; “hat for school”
- Matching phrases: `!hat for school` `!school shoes` `!school hat` `!school bag` `!school supplies` `!stationery` `glue stick*` `pencils` `library bag` `drink bottle` `school jumper`
- Suggestion: “Want me to remember {person}’s school essentials?” · Button: “Build {person}’s school list” · Becomes: “{person}’s school essentials”
- Default template items: School shoes; Hat; Drink bottle; Lunchbox; Library bag; Glue sticks; Pencils; Jumper; Socks
- Clarifying questions: “Who are these for?” (text)
- Connects to: 040 Children’s Clothing Sizes, 049 Back-to-School System, 030 Tomorrow’s Essentials
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources

### 038 School Calendar

School dates in one place, seen ahead. *Removes:* Catching school dates from newsletters and emails.

- Type: anticipation · Saying yes: keeps items and answers on the system · only for: school
- Onboarding categories: Children & school
- Example inputs: “sports carnival”; “excursion friday”; “pupil free day”
- Matching phrases: `!sports carnival` `!swimming carnival` `!pupil free day` `!excursion` `!school photos` `!assembly` `book week` `parent teacher` `presentation day`
- Suggestion: “Want me to keep school dates together so they don’t sneak up?” · Button: “Start the school calendar” · Becomes: “School calendar”
- Default template items: —
- Clarifying questions: “Which child is this for?” (text)
- Connects to: 032 Term Planning, 039 School Holiday Planning, 044 School Forms
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School events and transitions

### 039 School Holiday Planning

Care, activities and plans for the holidays, sorted ahead. *Removes:* Facing the holidays without care or a plan.

- Type: anticipation · Saying yes: keeps items and answers on the system · only for: children
- Onboarding categories: Children & school, Travel & holidays
- Example inputs: “school holidays”; “holiday program”; “vacation care”
- Matching phrases: `!school holidays` `!holiday program` `!vacation care` `!holiday care` `holidays`
- Suggestion: “Want to plan the school holidays ahead?” · Button: “Start my holiday plan” · Becomes: “School holiday plan”
- Default template items: Care for each week; Activities booked; Days off work; Play dates; A day trip; Rainy-day ideas
- Clarifying questions: “When do the holidays start?” (date)
- Connects to: 126 School Holiday Care, 023 Family Adventures, 032 Term Planning
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts Childcare and babysitting

### 040 Children’s Clothing Sizes

Each child’s current sizes, for shopping and gifts. *Removes:* Guessing sizes in the shop.

- Type: collection · Saying yes: files the task into its list · kept per person · only for: children
- Onboarding categories: Children & school
- Example inputs: “what size is Leo”; “size 8 shoes”; “new pyjamas for Ava”
- Matching phrases: `size` `!shoe size` `!clothes size` `pyjamas` `new shoes for`
- Suggestion: “Want me to remember {person}’s sizes?” · Button: “Save {person}’s sizes” · Becomes: “{person}’s sizes”
- Default template items: Tops; Pants; Shoes; Pyjamas; Swimmers; Jacket
- Clarifying questions: “What shoe size is {person} now?” (text)
- Connects to: 041 Growing Out Of, 130 Clothing and Seasonal Wardrobe, 019 Family Wishlist
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts Clothing and personal care

### 041 Growing Out Of

What’s getting small, so replacements are bought before they’re needed. *Removes:* Noticing too late that shoes no longer fit.

- Type: collection · Saying yes: files the task into its list · kept per person · only for: children
- Onboarding categories: Children & school
- Example inputs: “shoes too small”; “grown out of”; “pants too short”
- Matching phrases: `!too small` `!grown out of` `!growing out of` `too short` `doesnt fit`
- Suggestion: “Want a list of things {person} is growing out of?” · Button: “Start {person}’s growing-out list” · Becomes: “{person} is growing out of”
- Default template items: —
- Clarifying questions: “Who is growing out of it?” (text)
- Connects to: 040 Children’s Clothing Sizes, 069 Donate or Sell, 130 Clothing and Seasonal Wardrobe
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

### 042 Extracurricular Activities

Activity days, times, gear and fees, kept together. *Removes:* Remembering who has what on which day, and what they need.

- Type: routine · Saying yes: keeps items and answers on the system · only for: children
- Onboarding categories: Children & school
- Example inputs: “swimming finishes late”; “soccer training tuesday”; “dance fees”
- Matching phrases: `swimming` `!swim lesson*` `!soccer` `!football` `!footy` `!netball` `!basketball` `dance` `!ballet` `!piano` `!karate` `!gymnastics` `!tennis` `!cricket` `!nippers` `!scouts` `training` `lesson*` `rehearsal`
- Suggestion: “Does {activity} usually happen on {day}?” · Button: “Yes, every week” · Becomes: “Activities”
- Default template items: Day and time; Gear; Fees; Pickup; Coach contact
- Clarifying questions: “Does {activity} usually happen on {day}?” (yesno)
- Connects to: 004 Emergency Meals, 128 Children’s Equipment and Activity Supplies, 034 Busy Week Survival
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts Clubs, sport and lessons

### 043 Children’s Health

Check-ups, vaccinations and health notes for each child. *Removes:* Remembering every child’s check-ups and history.

- Type: responsibility · Saying yes: keeps items and answers on the system · kept per person · only for: children
- Onboarding categories: Children & school, Health & appointments
- Example inputs: “immunisations”; “dentist for the kids”; “Leo’s asthma plan”
- Matching phrases: `!dentist for the kids` `!immunisation*` `!vaccination*` `!kids dentist` `!asthma plan` `!paediatrician` `childhood check`
- Suggestion: “Want me to keep track of {person}’s health check-ups?” · Button: “Set up {person}’s health” · Becomes: “{person}’s health”
- Default template items: Dentist; Vaccinations; Eye check; Hearing check; Health action plans
- Clarifying questions: “When was {person}’s last dental check?” (date)
- Connects to: 131 Family Medical Appointments, 087 Preventative Health Calendar, 132 Household Medicines and First Aid
- Reconciled with: domain `child_health`, Coverage Pack `health`; list contexts School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

### 044 School Forms

Permission notes and forms, returned on time. *Removes:* Remembering which form is due back when.

- Type: responsibility · Saying yes: files the task into its list · only for: school
- Onboarding categories: Children & school
- Example inputs: “permission note”; “sign the excursion form”; “camp form due”
- Matching phrases: `!permission note` `!permission slip` `!consent form` `!excursion form` `sign the form` `form due` `return the form`
- Suggestion: “Want me to keep school forms together so none are missed?” · Button: “Track school forms” · Becomes: “School forms”
- Default template items: —
- Clarifying questions: “When is it due back?” (date)
- Connects to: 038 School Calendar, 125 School Camp Preparation
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources

### 045 Parenting Questions

Questions to ask the GP, teacher or other parents, kept until there’s a chance. *Removes:* Forgetting the question at the right moment.

- Type: collection · Saying yes: files the task into its list · only for: children
- Onboarding categories: Children & school
- Example inputs: “ask the teacher about reading”; “is this normal”; “should I worry about his sleep”
- Matching phrases: `!is this normal` `!ask the teacher` `!ask his teacher` `!ask her teacher` `is it normal` `should i worry`
- Suggestion: “Want to keep parenting questions until you can ask them?” · Button: “Start my questions list” · Becomes: “Parenting questions”
- Default template items: —
- Clarifying questions: “Who would you ask?” (choice: Teacher, GP, Another parent)
- Connects to: 089 Questions for My Doctor, 043 Children’s Health
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

### 046 Children’s Milestones

Firsts and milestones, kept as they happen. *Removes:* Losing the small moments in the rush.

- Type: collection · Saying yes: files the task into its list · kept per person · only for: children
- Onboarding categories: Children & school
- Example inputs: “first tooth”; “first day of school”; “first time riding a bike”
- Matching phrases: `!first time` `!first tooth` `!first word*` `!first steps` `!first day of` `milestone`
- Suggestion: “Want to keep {person}’s milestones?” · Button: “Save {person}’s milestones” · Becomes: “{person}’s milestones”
- Default template items: —
- Clarifying questions: “When did it happen?” (date)
- Connects to: 016 Family Traditions
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

### 047 Babysitter Information

What a babysitter needs to know, ready to hand over. *Removes:* Rewriting instructions every time someone minds the kids.

- Type: collection · Saying yes: files the task into its list · only for: children
- Onboarding categories: Children & school, Sharing the load
- Example inputs: “babysitter saturday”; “notes for the sitter”; “grandma minding the kids”
- Matching phrases: `!babysitter` `!babysit*` `!sitter` `!minding the kids` `nanny`
- Suggestion: “Want a babysitter sheet you can reuse?” · Button: “Make my babysitter sheet” · Becomes: “For the babysitter”
- Default template items: Emergency contacts; Bedtimes; Allergies and medicines; Food; House rules; Wi-fi password
- Clarifying questions: “When is the babysitter coming?” (date)
- Connects to: 118 Things Only I Know, 143 Upcoming Life Transitions, 126 School Holiday Care
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts Childcare and babysitting

### 048 Children’s Birthday Parties

Party planning from invitations to lolly bags. *Removes:* Holding the whole party in her head.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template · kept per person · only for: children
- Onboarding categories: Birthdays & celebrations, Children & school
- Example inputs: “Ava’s party”; “party invitations”; “book the party venue”
- Matching phrases: `!birthday party` `!party invitation*` `!party bags` `!lolly bags` `party venue` `party`
- Suggestion: “Want a party checklist for {person}?” · Button: “Make the party checklist” · Becomes: “{person}’s party”
- Default template items: Venue booked; Invitations sent; RSVPs; Cake; Food; Party bags; Decorations; Thank-you notes
- Clarifying questions: “When is the party?” (date)
- Connects to: 014 Birthday Calendar, 022 Hosting Checklist, 020 Children’s Friends
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts Birthdays and parties

### 049 Back-to-School System

Everything for a new school year, ready before day one. *Removes:* Remembering every back-to-school job in January.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template · only for: school
- Onboarding categories: Children & school
- Example inputs: “back to school”; “booklist”; “new uniform”
- Matching phrases: `!back to school` `!booklist` `!book list` `!new uniform` `!school starts` `covering books` `label everything`
- Suggestion: “Want a back-to-school checklist?” · Button: “Make my back-to-school list” · Becomes: “Back to school”
- Default template items: Booklist ordered; Uniform fits; Shoes; Bag; Name labels; Covering books; Hat; Lunchbox and bottle
- Clarifying questions: “When does school go back?” (date)
- Connects to: 037 School Essentials, 040 Children’s Clothing Sizes, 032 Term Planning
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School events and transitions

### 050 Things to Teach My Children

Skills and values she wants to pass on, when the moment comes. *Removes:* Remembering what to teach when there’s a chance.

- Type: collection · Saying yes: files the task into its list · only for: children
- Onboarding categories: Children & school
- Example inputs: “teach Leo to ride a bike”; “learn to swim”; “teach them to cook”
- Matching phrases: `teach` `ride a bike` `!teach him to` `!teach her to` `!teach them to` `learn to ride` `learn to swim`
- Suggestion: “Want a list of things you’d like to teach your children?” · Button: “Start my teaching list” · Becomes: “Things to teach”
- Default template items: Ride a bike; Swim; Make a simple meal; Use money; Do their own washing
- Clarifying questions: “Who is this for?” (text)
- Connects to: 129 Children’s Chores and Responsibilities, 046 Children’s Milestones
- Reconciled with: domain `school_admin`, Coverage Pack `school`; list contexts School routines and resources; School events and transitions; Parenting and children's routines; Childcare and babysitting; Clubs, sport and lessons

## Travel and outings

*Group defaults (used where a system doesn’t set its own).* Domain: `travel` · List contexts: Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

- Minimum information: where and when
- Optional personalisation: who’s going; how long; what she always forgets
- Triggers: event: a trip or day out she mentions; time: a few days before leaving; location: arriving home
- Safe assumptions: a packing list used once is a good start next time
- Prohibited assumptions: who is travelling, or that children are going; the weather or what to wear there; budget
- Preparation window: 3–5 days before leaving
- Proactive capabilities: prepare a packing list from her last one; remind her of the before-we-leave jobs; help with the first day back
- Example notifications: “Melbourne on Friday. Your packing list is ready.”
- Suppression: the trip has started; packing already done
- Learns: her packing list; what she forgets; who usually travels; trip patterns

### 051 Master Travel List

A packing list that gets better every trip. *Removes:* Rewriting a packing list and forgetting the same thing again.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “pack for Melbourne”; “packing list”; “pack for the trip”
- Matching phrases: `!pack for` `!packing list` `packing` `pack the` `suitcase` `luggage`
- Suggestion: “Want me to prepare your packing list?” · Button: “Prepare my packing list” · Becomes: “Packing list”
- Default template items: Clothes for each day; Pyjamas; Toiletries; Medicines; Phone charger; Wallet and cards; ID; Sunglasses; Jacket; Snacks for the trip
- Clarifying questions: “When do you leave?” (date)
- Connects to: 054 Before We Leave, 059 Children’s Travel Kit, 058 Travel Preferences, 053 International Travel
- Reconciled with: domain `travel`; list contexts Packing and being away

### 052 Weekend Away

A short list for a weekend away. *Removes:* Packing a weekend from scratch.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “weekend away”; “weekend in the hunter”; “away for the weekend”
- Matching phrases: `!weekend in the` `!weekend away` `!away for the weekend` `!weekend trip` `getaway`
- Suggestion: “Want a weekend-away list you can reuse?” · Button: “Make my weekend list” · Becomes: “Weekend away”
- Default template items: Two days of clothes; Toiletries; Chargers; Snacks; Book; Pet care sorted
- Clarifying questions: “When are you going?” (date)
- Connects to: 051 Master Travel List, 054 Before We Leave, 140 Household Emergency Preparedness
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 053 International Travel

Passports, visas and money sorted well before flying. *Removes:* Remembering the deadlines that come with going overseas.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “passport renewal”; “visa for Japan”; “travel insurance”
- Matching phrases: `!passport renewal` `!passport` `visa` `!travel insurance` `international` `overseas` `currency` `adapter`
- Suggestion: “Want an overseas travel checklist with the deadlines?” · Button: “Start my overseas checklist” · Becomes: “Overseas travel”
- Default template items: Passports valid 6 months; Visas; Travel insurance; Currency or card; Adapters; Copies of documents; Vaccinations
- Clarifying questions: “When do you fly?” (date)
- Connects to: 051 Master Travel List, 084 Important Documents, 054 Before We Leave
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 054 Before We Leave

The house jobs before going away. *Removes:* Lying awake wondering if the iron is off.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays, Home & cleaning
- Example inputs: “before we go away”; “hold the mail”; “water the plants”
- Matching phrases: `!before we leave` `!before we go` `!hold the mail` `!water the plants` `lock up` `empty the fridge`
- Suggestion: “Want a before-we-leave checklist for the house?” · Button: “Make my before-we-leave list” · Becomes: “Before we leave”
- Default template items: Bins out; Fridge cleared; Plants watered; Mail held; Pets sorted; Lights on a timer; Doors and windows locked
- Clarifying questions: “Does anyone need to look after pets or plants?” (yesno)
- Connects to: 051 Master Travel List, 055 Returning Home, 122 Pet Care Calendar
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 055 Returning Home

The first jobs back home after a trip. *Removes:* Arriving home to nothing in the fridge.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “when we get back”; “groceries for when we get home”; “unpack”
- Matching phrases: `!when we get back` `!when we get home` `!unpack` `back from holiday`
- Suggestion: “Want a getting-home list for after the trip?” · Button: “Make my getting-home list” · Becomes: “Returning home”
- Default template items: Milk and bread; Washing on; Collect the mail; Pick up pets; Check the week ahead
- Clarifying questions: “When are you back?” (date)
- Connects to: 054 Before We Leave, 108 Returning from Leave, 002 Staples Groceries
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 056 Family Day Out

What a day out needs, packed in minutes. *Removes:* Packing the bag from memory every outing.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “day at the zoo”; “day out saturday”; “picnic”
- Matching phrases: `!day out` `!picnic` `day at the` `zoo` `theme park`
- Suggestion: “Want a day-out bag list you can reuse?” · Button: “Make my day-out list” · Becomes: “Day out bag”
- Default template items: Water bottles; Snacks; Sunscreen; Hats; Wipes; Spare clothes; Tickets
- Clarifying questions: “Who’s coming?” (text)
- Connects to: 060 Beach or Pool Bag, 023 Family Adventures, 059 Children’s Travel Kit
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 057 Travel Wishlist

Places she’d love to go one day. *Removes:* Forgetting the places that caught her eye.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Travel & holidays
- Example inputs: “one day go to Japan”; “would love to visit Tasmania”; “bucket list”
- Matching phrases: `!would love to visit` `would love to go` `!one day go` `!travel wishlist` `bucket list`
- Suggestion: “Want to keep a travel wishlist?” · Button: “Start my travel wishlist” · Becomes: “Places I’d love to go”
- Default template items: —
- Clarifying questions: “Is there a rough year in mind?” (text)
- Connects to: 085 Things Worth Saving For, 023 Family Adventures
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 058 Travel Preferences

How she likes to travel: seats, rooms, airlines, numbers. *Removes:* Re-entering the same details at every booking.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Travel & holidays
- Example inputs: “aisle seat”; “frequent flyer number”; “prefer early flights”
- Matching phrases: `!frequent flyer` `!aisle seat` `!window seat` `!prefer early flights` `loyalty number`
- Suggestion: “Want me to remember how you like to travel?” · Button: “Save my travel preferences” · Becomes: “How you like to travel”
- Default template items: Seat; Airline; Frequent flyer numbers; Room preferences; Dietary needs
- Clarifying questions: “Aisle or window?” (choice: Aisle, Window, Don’t mind)
- Connects to: 051 Master Travel List, 062 Work Travel
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 059 Children’s Travel Kit

What keeps children fed, busy and calm on a trip. *Removes:* Remembering the kids’ things on top of everything else.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template · only for: children
- Onboarding categories: Travel & holidays, Children & school
- Example inputs: “kids stuff for the flight”; “entertainment for the car”; “travel with the kids”
- Matching phrases: `!for the flight` `!entertainment for the car` `!kids for the flight` `!kids for the car` `!road trip` `travel with the kids` `car trip`
- Suggestion: “Want a kids’ travel kit list?” · Button: “Make the kids’ travel kit” · Becomes: “Kids’ travel kit”
- Default template items: Snacks; Headphones; Tablet charged; Books; Comfort toy; Spare clothes; Wipes; Medicines
- Clarifying questions: “How old are the children travelling?” (text)
- Connects to: 051 Master Travel List, 056 Family Day Out
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 060 Beach or Pool Bag

Everything for the beach or pool, ready to grab. *Removes:* Remembering sunscreen at the car park.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “beach tomorrow”; “swimming at the pool”; “pool party”
- Matching phrases: `!at the pool` `pool` `beach` `!pool bag` `!beach bag` `!pool party` `swimmers` `sunscreen`
- Suggestion: “Want a beach bag list ready to grab?” · Button: “Make my beach bag list” · Becomes: “Beach or pool bag”
- Default template items: Swimmers; Towels; Sunscreen; Hats; Rashies; Water; Snacks; Goggles
- Clarifying questions: “How often do you go?” (choice: Most weekends, Sometimes, Summer only)
- Connects to: 056 Family Day Out, 042 Extracurricular Activities
- Reconciled with: domain `travel`; list contexts Travel planning; Packing and being away; Outings, entertainment and weekends; Outdoors and camping

### 061 Camping Checklist

Camping gear, food and jobs, checked before leaving. *Removes:* Getting there without the tent pegs.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Travel & holidays
- Example inputs: “camping trip”; “go camping”; “book a campsite”
- Matching phrases: `!camping` `!campsite` `!tent` `caravan` `sleeping bag*`
- Suggestion: “Want a camping checklist?” · Button: “Make my camping checklist” · Becomes: “Camping checklist”
- Default template items: Tent and pegs; Sleeping bags; Mats; Torch; Stove and gas; Esky and ice; First aid kit; Water
- Clarifying questions: “When are you going?” (date)
- Connects to: 051 Master Travel List, 054 Before We Leave
- Reconciled with: domain `travel`; list contexts Outdoors and camping

### 062 Work Travel

Work trips: bookings, packing and expenses. *Removes:* Organising work trips from scratch each time.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template · only for: work
- Onboarding categories: Travel & holidays
- Example inputs: “conference in Sydney”; “work trip”; “flights for work”
- Matching phrases: `!work trip` `!conference` `!business trip` `flights for work` `travel for work`
- Suggestion: “Want a work-trip checklist?” · Button: “Make my work-trip list” · Becomes: “Work trip”
- Default template items: Flights; Accommodation; Laptop and charger; Work clothes; Receipts for expenses; Who’s covering at home
- Clarifying questions: “When do you go?” (date)
- Connects to: 082 Reimbursements, 107 Leave Preparation, 115 Partner Handover
- Reconciled with: domain `travel`; list contexts Leave, work travel and absence

## Household maintenance

*Group defaults (used where a system doesn’t set its own).* Domain: `home_maintenance` · Coverage Pack: `home` · List contexts: Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

- Minimum information: what it is, and when it was last done if known
- Optional personalisation: how often she likes it done; who she uses
- Triggers: year: seasonal jobs; time: when a job is due again; behaviour: the same fix mentioned more than once
- Safe assumptions: a job she did on a cycle repeats on it
- Prohibited assumptions: home ownership or renting; that she does it herself; service intervals she hasn’t given
- Preparation window: 2 weeks before something is due
- Proactive capabilities: remember when things were last done; bring jobs up before they’re overdue; keep tradespeople handy
- Example notifications: “The car service is due next month. Book it?”
- Suppression: already booked; recently done
- Learns: when each job was done; intervals; trusted tradespeople; appliances

### 063 Home Maintenance Calendar

Jobs the house needs on a cycle. *Removes:* Remembering when the gutters or filters were last done.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “clean the gutters”; “smoke alarm batteries”; “service the hot water”
- Matching phrases: `!hot water` `!gutters` `!smoke alarm*` `!hot water service` `!air con filter*` `filters` `pest control`
- Suggestion: “Want me to keep track of when house jobs are due?” · Button: “Start my maintenance calendar” · Becomes: “Home maintenance”
- Default template items: Smoke alarms; Gutters; Air con filters; Pest control; Hot water system; Dryer lint
- Clarifying questions: “When was it last done?” (date)
- Connects to: 064 Things That Need Fixing, 065 Trusted Tradespeople, 033 Seasonal Reset
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 064 Things That Need Fixing

Fixes around the house, in one list. *Removes:* Noticing the same broken thing every day.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning
- Example inputs: “fix the tap”; “door handle broken”; “leaking tap”
- Matching phrases: `fix the` `!broken` `!leaking` `!leak` `!needs fixing` `repair` `dripping`
- Suggestion: “Want a list of things that need fixing?” · Button: “Start my fix-it list” · Becomes: “Things to fix”
- Default template items: —
- Clarifying questions: “Do you usually fix things yourself or get someone in?” (choice: Myself, Someone else, Depends)
- Connects to: 065 Trusted Tradespeople, 070 Home Improvement Ideas
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep

### 065 Trusted Tradespeople

Plumbers, electricians and others she trusts, ready to call. *Removes:* Searching for that good plumber’s number again.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “call the plumber”; “find an electrician”; “sparky”
- Matching phrases: `!plumber` `!electrician` `!sparky` `!tradie` `!handyman` `builder` `gardener` `cleaner`
- Suggestion: “Want to keep your trusted tradespeople in one place?” · Button: “Save my tradespeople” · Becomes: “Trusted tradespeople”
- Default template items: Plumber; Electrician; Handyman; Locksmith; Gardener
- Clarifying questions: “Who do you use?” (text)
- Connects to: 064 Things That Need Fixing, 063 Home Maintenance Calendar
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 066 Appliance Register

Appliances with model numbers, purchase dates and manuals. *Removes:* Hunting for a model number when something breaks.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “dishwasher broken”; “fridge model number”; “new washing machine”
- Matching phrases: `dishwasher` `washing machine` `dryer` `fridge` `oven` `appliance*` `model number`
- Suggestion: “Want to keep a register of your appliances?” · Button: “Start my appliance register” · Becomes: “Appliances”
- Default template items: Fridge; Washing machine; Dishwasher; Dryer; Oven; Air con
- Clarifying questions: “When was it bought?” (date)
- Connects to: 136 Appliance Warranties, 074 Household Replacement List, 065 Trusted Tradespeople
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 067 Cleaning Rotation

Cleaning spread across the week so it never piles up. *Removes:* Deciding what to clean and when.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “clean the bathroom”; “vacuum”; “mop the floors”
- Matching phrases: `!clean the bathroom` `!vacuum` `!mop` `!clean the kitchen` `!cleaning` `dust*` `change the sheets`
- Suggestion: “Want a cleaning rotation so it doesn’t pile up?” · Button: “Make my cleaning rotation” · Becomes: “Cleaning rotation”
- Default template items: Bathrooms; Vacuum; Mop; Sheets; Kitchen deep clean; Dusting; Windows
- Clarifying questions: “Which days suit cleaning?” (choice: A bit each day, Weekends, One day a week)
- Connects to: 026 Weekly Reset, 111 Shared Household Responsibilities, 129 Children’s Chores and Responsibilities
- Reconciled with: domain `cleaning_laundry`, Coverage Pack `home`; list contexts Cleaning and laundry

### 068 Decluttering Projects

Spaces to declutter, one at a time. *Removes:* Feeling the whole house needs doing at once.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning
- Example inputs: “sort out the garage”; “declutter the wardrobe”; “clean out the linen cupboard”
- Matching phrases: `!declutter*` `sort out the` `clean out the` `garage` `spare room` `linen cupboard`
- Suggestion: “Want a list of decluttering projects to do one at a time?” · Button: “Start my declutter list” · Becomes: “Decluttering projects”
- Default template items: —
- Clarifying questions: “How long do you usually have for a project?” (choice: 15 minutes, An hour, Half a day)
- Connects to: 069 Donate or Sell
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Decluttering and belongings

### 069 Donate or Sell

Things leaving the house, so they actually leave. *Removes:* Bags of donations living in the car boot.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning
- Example inputs: “sell the pram”; “donate clothes”; “marketplace”
- Matching phrases: `!donate` `!sell the` `!marketplace` `!op shop` `give away` `gumtree`
- Suggestion: “Want a donate-or-sell list?” · Button: “Start my donate-or-sell list” · Becomes: “Donate or sell”
- Default template items: —
- Clarifying questions: “Do you usually donate or sell?” (choice: Donate, Sell, Both)
- Connects to: 068 Decluttering Projects, 041 Growing Out Of
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 070 Home Improvement Ideas

Ideas for the house, kept until there’s time or money. *Removes:* Losing ideas between projects.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning
- Example inputs: “repaint the hallway”; “new curtains”; “renovate the bathroom”
- Matching phrases: `!renovat*` `!repaint` `!new curtains` `!makeover` `one day redo`
- Suggestion: “Want to keep your home improvement ideas together?” · Button: “Start my home ideas” · Becomes: “Home ideas”
- Default template items: —
- Clarifying questions: “Is any of this planned for this year?” (yesno)
- Connects to: 085 Things Worth Saving For, 064 Things That Need Fixing
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 071 Garden Calendar

Garden jobs by season. *Removes:* Remembering when to prune, plant or feed.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “mow the lawn”; “prune the roses”; “plant tomatoes in the garden”
- Matching phrases: `!mow` `!prune` `!garden` `!lawn` `plant the` `weeding` `fertilise`
- Suggestion: “Want a garden calendar for the jobs that come round?” · Button: “Start my garden calendar” · Becomes: “Garden calendar”
- Default template items: Mow; Weed; Prune; Fertilise; Mulch; Plant for the season
- Clarifying questions: “How often is the lawn mowed?” (choice: Weekly, Fortnightly, Monthly, No lawn)
- Connects to: 063 Home Maintenance Calendar, 033 Seasonal Reset
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 072 Car Maintenance

Servicing, tyres and the car’s upkeep, kept on track. *Removes:* Remembering when the car is due for a service.

- Type: responsibility · Saying yes: keeps items and answers on the system
- Onboarding categories: Cars & maintenance
- Example inputs: “book car service”; “new tyres”; “car making a noise”
- Matching phrases: `car` `making a noise` `!car service` `!service the car` `!book the car in` `!tyres` `!oil change` `logbook service` `mechanic` `wheel alignment`
- Suggestion: “Want me to keep track of your car servicing?” · Button: “Track my car servicing” · Becomes: “Car maintenance”
- Default template items: Service; Tyres; Wipers; Battery; Registration; Insurance
- Clarifying questions: “When was the car last serviced?” (date); “How often is it serviced?” (choice: Every 6 months, Every 12 months, By kilometres, Not sure)
- Connects to: 135 Vehicle Registration and Insurance, 065 Trusted Tradespeople
- Reconciled with: domain `transport`, Coverage Pack `car`; list contexts Transport and vehicles

### 073 Emergency Household Information

Where the water main, fuse box and key numbers are. *Removes:* Searching in a crisis.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning, Sharing the load
- Example inputs: “where is the water main”; “fuse box”; “emergency numbers”
- Matching phrases: `!water main` `!fuse box` `!emergency numbers` `!emergency contact*` `gas meter` `spare key`
- Suggestion: “Want to keep your emergency household information in one place?” · Button: “Save my emergency info” · Becomes: “Emergency household information”
- Default template items: Water main; Fuse box; Gas meter; Spare key; Emergency contacts; Insurance policy number
- Clarifying questions: “Should someone else in the house see this too?” (yesno)
- Connects to: 139 Moving House, 144 Household Handover and Continuity, 118 Things Only I Know
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

### 074 Household Replacement List

Things to replace when they wear out or there’s a sale. *Removes:* Remembering what needed replacing when the sale arrives.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning
- Example inputs: “new towels”; “replace the kettle”; “need a new mattress”
- Matching phrases: `replace the` `need a new` `!new towels` `!new mattress` `worn out`
- Suggestion: “Want a list of things to replace when the time is right?” · Button: “Start my replacement list” · Becomes: “To replace”
- Default template items: —
- Clarifying questions: “Is any of it urgent?” (yesno)
- Connects to: 083 Price Watch, 066 Appliance Register
- Reconciled with: domain `home_maintenance`, Coverage Pack `home`; list contexts Home repairs and upkeep; Cleaning and laundry; Decluttering and belongings; Transport and vehicles

## Financial and administrative

*Group defaults (used where a system doesn’t set its own).* Domain: `finances` · Coverage Pack: `bills` · List contexts: Bills and cash flow; Paperwork and official business; Digital admin and technology

- Minimum information: what it is, and its date or amount if she gave one
- Optional personalisation: how far ahead to warn; how she pays
- Triggers: year: renewal and due dates; time: a month and a week before; behaviour: a payment or refund still open
- Safe assumptions: a yearly renewal she gave repeats yearly
- Prohibited assumptions: income, balances or what she can afford; amounts she hasn’t given; tax residency or situation
- Preparation window: 2–4 weeks before the date
- Proactive capabilities: warn before renewals and large costs; keep refunds and claims from slipping; gather what tax time needs
- Example notifications: “Home insurance renews in three weeks. Want to compare first?”
- Suppression: already paid or renewed
- Learns: renewal dates; subscriptions; refunds outstanding; where documents are

### 075 Annual Renewals

Everything that renews yearly, seen a month ahead. *Removes:* Being caught by an automatic renewal.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “renew home insurance”; “membership renewal”; “domain renewal”
- Matching phrases: `renew*` `!renewal*` `membership` `annual fee` `yearly`
- Suggestion: “Want me to keep track of your yearly renewals?” · Button: “Track my renewals” · Becomes: “Annual renewals”
- Default template items: Home insurance; Car insurance; Registration; Memberships; Licences; Software
- Clarifying questions: “When does it renew?” (date)
- Connects to: 080 Insurance Review, 135 Vehicle Registration and Insurance, 076 Subscription Review
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow

### 076 Subscription Review

Subscriptions in one place, checked now and then. *Removes:* Paying for things nobody uses.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “cancel netflix”; “too many subscriptions”; “spotify”
- Matching phrases: `!subscription*` `cancel` `netflix` `spotify` `stan` `disney` `binge` `apple tv` `amazon prime`
- Suggestion: “Want a list of your subscriptions so you can check them now and then?” · Button: “List my subscriptions” · Becomes: “Subscriptions”
- Default template items: Streaming; Music; Apps; Cloud storage; News; Gym
- Clarifying questions: “How often would you like to review them?” (choice: Every 3 months, Every 6 months, Yearly)
- Connects to: 137 Digital Accounts and Subscriptions, 086 Money Leaks, 075 Annual Renewals
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 077 Upcoming Large Expenses

Big costs coming, seen early enough to plan. *Removes:* Large bills arriving as a surprise.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “school fees due”; “braces deposit”; “braces for Leo”
- Matching phrases: `!school fees` `!big expense` `!large expense` `braces` `deposit` `fees due`
- Suggestion: “Want to keep large expenses on your radar?” · Button: “Track large expenses” · Becomes: “Large expenses coming”
- Default template items: School fees; Registration; Insurance; Holidays; Christmas; Car service
- Clarifying questions: “When is it due?” (date)
- Connects to: 078 Family Budget Calendar, 085 Things Worth Saving For, 075 Annual Renewals
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 078 Family Budget Calendar

When money goes out across the year. *Removes:* Not knowing which months are tight.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “budget”; “pay day”; “tight month”
- Matching phrases: `budget` `!payday` `!pay day` `tight month` `cash flow`
- Suggestion: “Want a simple budget calendar for when money goes out?” · Button: “Start my budget calendar” · Becomes: “Budget calendar”
- Default template items: Pay days; Bills by month; Big months; Savings
- Clarifying questions: “How often are you paid?” (choice: Weekly, Fortnightly, Monthly, It varies)
- Connects to: 077 Upcoming Large Expenses, 133 Elderly Parent Support, 031 Monthly Review
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 079 Tax Preparation

Receipts and documents gathered through the year for tax time. *Removes:* A shoebox scramble at tax time.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “tax return”; “keep receipt for tax”; “accountant”
- Matching phrases: `!tax return` `!tax time` `!tax receipt*` `!accountant` `deduction*` `eofy` `tax`
- Suggestion: “Want me to gather tax time things as they come up?” · Button: “Start my tax folder” · Becomes: “Tax time”
- Default template items: Income statements; Work receipts; Donations; Private health statement; Investment statements; Accountant booked
- Clarifying questions: “Do you lodge yourself or use an accountant?” (choice: Myself, Accountant)
- Connects to: 084 Important Documents, 082 Reimbursements
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 080 Insurance Review

Policies, renewal dates and whether they still fit. *Removes:* Rolling over policies without checking.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “compare insurance”; “health insurance”; “car insurance renewal”
- Matching phrases: `insurance` `policy` `premium` `excess`
- Suggestion: “Want me to keep your insurance renewals and check them before they roll over?” · Button: “Track my insurance” · Becomes: “Insurance”
- Default template items: Home and contents; Car; Health; Life; Pet; Travel
- Clarifying questions: “When does it renew?” (date)
- Connects to: 075 Annual Renewals, 135 Vehicle Registration and Insurance
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 081 Returns and Refunds

Returns and refunds followed up until the money is back. *Removes:* Forgetting a return until it’s too late.

- Type: responsibility · Saying yes: files the task into its list
- Onboarding categories: Bills & renewals
- Example inputs: “return the shoes”; “refund for”; “send it back”
- Matching phrases: `return the` `!refund` `!send it back` `!exchange the` `return window`
- Suggestion: “Want me to keep track of returns and refunds?” · Button: “Track my returns” · Becomes: “Returns and refunds”
- Default template items: —
- Clarifying questions: “By when must it be returned?” (date)
- Connects to: 112 Things I’m Waiting On, 082 Reimbursements
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 082 Reimbursements

Money owed back: work expenses, health claims, shared costs. *Removes:* Never quite claiming what she’s owed.

- Type: responsibility · Saying yes: files the task into its list
- Onboarding categories: Bills & renewals
- Example inputs: “claim from medicare”; “work expenses”; “owed money”
- Matching phrases: `!owed money` `!reimburse*` `claim` `!medicare` `expenses` `owed me` `pay me back`
- Suggestion: “Want me to keep track of money you’re owed?” · Button: “Track my reimbursements” · Becomes: “Money owed back”
- Default template items: —
- Clarifying questions: “Who is it from?” (text)
- Connects to: 081 Returns and Refunds, 112 Things I’m Waiting On, 079 Tax Preparation
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 083 Price Watch

Things she’s waiting to buy at the right price. *Removes:* Checking prices over and over.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Bills & renewals, Groceries & supplies
- Example inputs: “wait for a sale”; “black friday”; “price drop”
- Matching phrases: `!on sale` `!black friday` `!price drop` `!wait for a sale` `cheaper` `discount`
- Suggestion: “Want me to keep this on a price-watch list?” · Button: “Add to my price watch” · Becomes: “Price watch”
- Default template items: —
- Clarifying questions: “What price would you buy it at?” (text)
- Connects to: 013 Gift Ideas, 011 Supermarket Specials, 074 Household Replacement List
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 084 Important Documents

Where important documents are, and when they expire. *Removes:* Searching for a birth certificate in a hurry.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals, Sharing the load
- Example inputs: “birth certificate”; “where is the birth certificate”; “find the marriage certificate”
- Matching phrases: `!birth certificate` `!marriage certificate` `!documents` `!certificate` `licence` `deeds`
- Suggestion: “Want to keep track of where your important documents are?” · Button: “Save my documents list” · Becomes: “Important documents”
- Default template items: Birth certificates; Passports; Licences; Medicare cards; Wills; Property papers
- Clarifying questions: “Where are they kept?” (text)
- Connects to: 138 Wills and Legal Administration, 053 International Travel, 144 Household Handover and Continuity
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 085 Things Worth Saving For

Bigger things she’s saving towards. *Removes:* Vague goals that never get funded.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Bills & renewals, Time for myself
- Example inputs: “save for a holiday”; “new car fund”; “saving up for”
- Matching phrases: `!save for` `!saving for` `!saving up` `fund`
- Suggestion: “Want to keep a list of things worth saving for?” · Button: “Start my savings list” · Becomes: “Worth saving for”
- Default template items: —
- Clarifying questions: “Roughly when would you like it?” (text)
- Connects to: 077 Upcoming Large Expenses, 057 Travel Wishlist, 070 Home Improvement Ideas
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

### 086 Money Leaks

Small costs that add up and could be cut. *Removes:* Not knowing where the money goes.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Bills & renewals
- Example inputs: “late fee”; “bank fees”; “unused gym”
- Matching phrases: `!late fee` `!bank fee*` `!money leak*` `!wasting money` `unused`
- Suggestion: “Want to keep a list of small costs worth cutting?” · Button: “Start my money-leaks list” · Becomes: “Money leaks”
- Default template items: Unused subscriptions; Late fees; Bank fees; Duplicate cover
- Clarifying questions: “What would you like to look at first?” (text)
- Connects to: 076 Subscription Review, 133 Elderly Parent Support
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Bills and cash flow; Paperwork and official business; Digital admin and technology

## Health and personal wellbeing

*Group defaults (used where a system doesn’t set its own).* Domain: `wellbeing` · Coverage Pack: `health` · List contexts: Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

- Minimum information: what, and when if known
- Optional personalisation: what helps her; how often
- Triggers: year: check-ups that come round; time: when a script or check is due; behaviour: a run of busy days
- Safe assumptions: something she said helps her will help again
- Prohibited assumptions: any condition, medication or diagnosis she hasn’t stated; that she needs rest or is struggling
- Preparation window: a week before; on a heavy day
- Proactive capabilities: remember check-ups and scripts; keep questions for the doctor; offer something restorative on a heavy day
- Example notifications: “Your script runs out next week. Book the GP?”
- Suppression: she’s marked something done; she said not now
- Learns: check-up intervals; what restores her; questions for appointments

### 087 Preventative Health Calendar

Check-ups and screenings that come round. *Removes:* Remembering when the last check-up was.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Health & appointments
- Example inputs: “skin check”; “pap smear”; “eye test”
- Matching phrases: `!skin check` `!eye test` `!check-up` `!checkup` `!screening` `!mammogram` `pap smear` `blood test`
- Suggestion: “Want me to keep track of your check-ups?” · Button: “Track my check-ups” · Becomes: “Health check-ups”
- Default template items: GP check-up; Skin check; Dental; Eye test; Screenings
- Clarifying questions: “When was it last done?” (date)
- Connects to: 088 Prescription Renewals, 089 Questions for My Doctor, 131 Family Medical Appointments
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 088 Prescription Renewals

Scripts renewed before they run out. *Removes:* Running out of a medicine on a weekend.

- Type: replenishment · Saying yes: keeps items and answers on the system · kept per person
- Onboarding categories: Health & appointments
- Example inputs: “repeat script”; “renew prescription”; “pick up medication”
- Matching phrases: `!prescription` `script` `repeat` `!pharmacy` `!chemist` `medication` `refill`
- Suggestion: “Want me to remind you before your script runs out?” · Button: “Track this script” · Becomes: “Prescriptions”
- Default template items: —
- Clarifying questions: “When does it run out?” (date)
- Connects to: 087 Preventative Health Calendar, 132 Household Medicines and First Aid, 131 Family Medical Appointments
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 089 Questions for My Doctor

Questions saved for the next appointment. *Removes:* Forgetting the question in the consult room.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Health & appointments
- Example inputs: “ask the doctor about”; “mention to GP”; “ask GP”
- Matching phrases: `!mention to gp` `!ask the doctor` `!ask the gp` `!ask gp` `!mention to the doctor` `!questions for the doctor`
- Suggestion: “Want to save this for your next doctor’s appointment?” · Button: “Save to my doctor questions” · Becomes: “Questions for the doctor”
- Default template items: —
- Clarifying questions: “When is the appointment?” (date)
- Connects to: 087 Preventative Health Calendar, 131 Family Medical Appointments, 045 Parenting Questions
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 090 Personal Care Calendar

Haircuts, nails and the like, on a rhythm that suits her. *Removes:* Noticing it’s been months.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself, Health & appointments
- Example inputs: “book a haircut”; “hair appointment”; “nails”
- Matching phrases: `!haircut` `!hair appointment` `!hairdresser` `!nails` `!eyebrows` `massage` `facial`
- Suggestion: “Want me to keep your personal care appointments on a rhythm?” · Button: “Set up my personal care” · Becomes: “Personal care”
- Default template items: Haircut; Colour; Nails; Massage
- Clarifying questions: “How often do you like a haircut?” (choice: Every 6 weeks, Every 2–3 months, When I remember)
- Connects to: 098 Things Just for Me, 091 Restorative Activities
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 091 Restorative Activities

What actually restores her, ready when she needs it. *Removes:* Not knowing what would help when depleted.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself
- Example inputs: “need a bath”; “go for a walk”; “yoga”
- Matching phrases: `!yoga` `!go for a walk` `!a bath` `!meditat*` `pilates` `swim laps` `a nap`
- Suggestion: “Want to keep a list of things that restore you?” · Button: “Save what restores me” · Becomes: “What restores you”
- Default template items: A walk; A bath; Read; Yoga; Coffee alone; Music
- Clarifying questions: “What helps you most?” (text)
- Connects to: 092 Five-Minute Breaks, 095 Things That Make Me Happy, 096 When I’m Overwhelmed
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 092 Five-Minute Breaks

Tiny breaks that fit into a full day. *Removes:* Deciding how to rest when there are only minutes.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself
- Example inputs: “quick break”; “five minutes”; “breather”
- Matching phrases: `!five minutes` `!5 minutes` `!quick break` `!breather` `a moment to myself`
- Suggestion: “Want a few five-minute breaks ready for full days?” · Button: “Save my five-minute breaks” · Becomes: “Five-minute breaks”
- Default template items: Stretch; Make a tea; Step outside; Three deep breaths; A song
- Clarifying questions: “When do you most need a minute?” (choice: Morning, Afternoon, Evening)
- Connects to: 091 Restorative Activities, 096 When I’m Overwhelmed
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 093 Personal Wishlist

Things she’d like for herself. *Removes:* Drawing a blank when someone asks what she wants.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself
- Example inputs: “I want new boots”; “for me one day”; “treat myself”
- Matching phrases: `i want` `for myself` `!treat myself` `i would love` `for me`
- Suggestion: “Want to keep a wishlist just for you?” · Button: “Start my wishlist” · Becomes: “My wishlist”
- Default template items: —
- Clarifying questions: “Would you like to share this list with someone?” (yesno)
- Connects to: 098 Things Just for Me, 019 Family Wishlist, 083 Price Watch
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 094 Books to Read

Books recommended or remembered, kept for later. *Removes:* Forgetting the title someone mentioned.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself
- Example inputs: “read the new Liane Moriarty”; “book recommendation”; “borrow from library”
- Matching phrases: `!read the new` `!book recommendation` `!borrow from the library` `!borrow from library` `library book*` `!book to read` `!books to read` `!read the book` `!book club` `novel` `audiobook` `podcast`
- Suggestion: “Want to keep a list of books to read?” · Button: “Start my reading list” · Becomes: “Books to read”
- Default template items: —
- Clarifying questions: “Do you read, listen or both?” (choice: Read, Listen, Both)
- Connects to: 095 Things That Make Me Happy, 098 Things Just for Me
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Reading, listening and watching

### 095 Things That Make Me Happy

Small joys, kept so they’re easy to find. *Removes:* Forgetting what lifts her when it’s needed.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself
- Example inputs: “loved that cafe”; “that made me happy”; “favourite walk”
- Matching phrases: `!made me happy` `!makes me happy` `!loved that` `favourite`
- Suggestion: “Want to keep things that make you happy?” · Button: “Start my happy list” · Becomes: “Things that make me happy”
- Default template items: —
- Clarifying questions: “Would you like a gentle nudge now and then?” (yesno)
- Connects to: 091 Restorative Activities, 098 Things Just for Me
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 096 When I’m Overwhelmed

A short plan for overwhelming moments, written while calm. *Removes:* Trying to think clearly when it’s all too much.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Time for myself
- Example inputs: “so overwhelmed”; “it’s all too much”; “can’t cope”
- Matching phrases: `!all too much` `!overwhelmed` `!too much on` `!cant cope` `!drowning` `stressed`
- Suggestion: “Want a short plan for overwhelming moments?” · Button: “Make my plan” · Becomes: “When I’m overwhelmed”
- Default template items: Pause and breathe; Write it all down; Pick one thing; Ask someone; Drop what can wait
- Clarifying questions: “Who could you call in a moment like this?” (text)
- Connects to: 035 Low Energy Day, 091 Restorative Activities, 113 Things Others Can Own
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 097 Personal Goals

Goals she’s working towards, with the next small step. *Removes:* Goals sitting at the bottom of every list.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself
- Example inputs: “run a 5k”; “learn Spanish”; “goal this year”
- Matching phrases: `learn` `spanish` `french` `italian` `japanese` `goal` `this year` `!my goal` `goals` `learn to` `!run a` `this year i want`
- Suggestion: “Want to keep your personal goals with a next step each?” · Button: “Start my goals” · Becomes: “Personal goals”
- Default template items: —
- Clarifying questions: “What’s one small next step?” (text)
- Connects to: 098 Things Just for Me, 103 Professional Development
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

### 098 Things Just for Me

Things she does only for herself. *Removes:* Her own needs always coming last.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Time for myself
- Example inputs: “time for me”; “something for myself”; “me time”
- Matching phrases: `!me time` `!time for me` `!just for me` `for myself`
- Suggestion: “Want a list of things just for you?” · Button: “Start my just-for-me list” · Becomes: “Just for me”
- Default template items: —
- Clarifying questions: “When could you fit one in?” (choice: Weekday, Weekend, Whenever)
- Connects to: 091 Restorative Activities, 093 Personal Wishlist, 097 Personal Goals
- Reconciled with: domain `wellbeing`, Coverage Pack `health`; list contexts Health appointments and admin; Movement, rest and personal time; Reading, listening and watching; Personal interests and creative projects

## Work and career

*Group defaults (used where a system doesn’t set its own).* Domain: `work_admin` · List contexts: Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

- Minimum information: what, and when
- Optional personalisation: her work days; what she prepares for
- Triggers: day: the evening before a work day; event: a meeting, leave or return; behaviour: a follow-up still open
- Safe assumptions: a meeting she mentioned recurring recurs
- Prohibited assumptions: her job, hours or employer; that she works at all, unless she said
- Preparation window: the day before; a week before leave
- Proactive capabilities: prepare the week and meetings; keep achievements for reviews; smooth leave and return
- Example notifications: “Leave starts Friday. Your handover checklist?”
- Suppression: she isn’t working this week
- Learns: work days; meeting rhythms; achievements; handover steps

### 099 Work Week Preparation

Getting ready for the work week the night before. *Removes:* Monday morning panic.

- Type: routine · Saying yes: keeps items and answers on the system · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “prep for work monday”; “what’s on at work this week”; “work week”
- Matching phrases: `!at work this week` `!work week` `!week at work` `!prep for work` `monday at work`
- Suggestion: “Want a work-week prep list?” · Button: “Make my work prep list” · Becomes: “Work week preparation”
- Default template items: Check calendar; Clothes ready; Bag packed; Lunch sorted; Top three priorities
- Clarifying questions: “Which day does your work week start?” (choice: Monday, Tuesday, Other)
- Connects to: 100 Meeting Preparation, 106 Work Bag Essentials, 105 Work Wardrobe
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 100 Meeting Preparation

What each meeting needs, prepared ahead. *Removes:* Walking into meetings unprepared.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “prep for the meeting”; “agenda for Tuesday”; “board meeting”
- Matching phrases: `!board meeting` `meeting` `!prepare for the meeting` `!prep for the meeting` `!agenda` `!meeting with` `one on one` `1:1`
- Suggestion: “Want a quick meeting prep list?” · Button: “Make my meeting prep” · Becomes: “Meeting preparation”
- Default template items: Agenda; Papers read; Questions; Decisions needed; Follow-ups
- Clarifying questions: “When is the meeting?” (date)
- Connects to: 104 Work Conversations, 099 Work Week Preparation
- Reconciled with: domain `work_admin`; list contexts Meetings and teamwork

### 101 Career Opportunities

Roles, courses and openings worth a look. *Removes:* Losing track of opportunities that came up.

- Type: collection · Saying yes: files the task into its list · only for: work
- Onboarding categories: Time for myself
- Example inputs: “apply for the job”; “job ad”; “promotion”
- Matching phrases: `apply for` `!job ad` `!promotion` `!new role` `!job opening` `resume` `cv`
- Suggestion: “Want to keep career opportunities in one place?” · Button: “Start my opportunities list” · Becomes: “Career opportunities”
- Default template items: —
- Clarifying questions: “Is there a closing date?” (date)
- Connects to: 102 Professional Achievements, 103 Professional Development
- Reconciled with: domain `work_admin`; list contexts Careers and employment changes

### 102 Professional Achievements

Wins at work, kept for reviews and applications. *Removes:* Blanking on achievements at review time.

- Type: collection · Saying yes: files the task into its list · only for: work
- Onboarding categories: Time for myself
- Example inputs: “finished the project”; “got great feedback”; “won the tender”
- Matching phrases: `!great feedback` `!achievement*` `!finished the project` `!won the` `performance review`
- Suggestion: “Want to keep your work achievements for your next review?” · Button: “Save my achievements” · Becomes: “Achievements”
- Default template items: —
- Clarifying questions: “When is your next review?” (date)
- Connects to: 101 Career Opportunities, 103 Professional Development
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 103 Professional Development

Courses and learning she wants or needs. *Removes:* Forgetting CPD until the deadline.

- Type: collection · Saying yes: files the task into its list · only for: work
- Onboarding categories: Time for myself
- Example inputs: “CPD hours”; “course”; “training course”
- Matching phrases: `!cpd` `!pd hours` `course` `!training course` `!webinar` `certification`
- Suggestion: “Want to keep track of your professional development?” · Button: “Track my learning” · Becomes: “Professional development”
- Default template items: —
- Clarifying questions: “Is there a deadline for your hours?” (date)
- Connects to: 102 Professional Achievements, 101 Career Opportunities
- Reconciled with: domain `work_admin`; list contexts Learning and professional development

### 104 Work Conversations

Things to raise with a manager or colleague, kept until the chat. *Removes:* Remembering what to raise at the right moment.

- Type: collection · Saying yes: files the task into its list · kept per person · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “talk to my manager about”; “raise with Gavin”; “mention to the boss”
- Matching phrases: `!mention to the boss` `!talk to my manager` `!raise with` `!mention to my manager` `!ask my manager` `!ask my boss`
- Suggestion: “Want to save this for your next chat with {person}?” · Button: “Save for {person}” · Becomes: “To raise with {person}”
- Default template items: —
- Clarifying questions: “When do you next see them?” (date)
- Connects to: 100 Meeting Preparation, 110 Things to Delegate at Work
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 105 Work Wardrobe

Work outfits that work, so mornings are quick. *Removes:* Standing at the wardrobe deciding.

- Type: collection · Saying yes: keeps items and answers on the system · only for: work
- Onboarding categories: Time for myself
- Example inputs: “nothing to wear to work”; “work clothes”; “dry cleaning”
- Matching phrases: `!work clothes` `!work outfit*` `!dry cleaning` `nothing to wear`
- Suggestion: “Want a short list of work outfits that work?” · Button: “Save my work outfits” · Becomes: “Work wardrobe”
- Default template items: Go-to outfits; Shoes; Dry cleaning; Things to replace
- Clarifying questions: “How many days a week are you in?” (choice: 1–2, 3–4, 5)
- Connects to: 099 Work Week Preparation, 130 Clothing and Seasonal Wardrobe
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 106 Work Bag Essentials

What should always be in the work bag. *Removes:* Arriving without the charger or pass.

- Type: replenishment · Saying yes: keeps items and answers on the system · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “forgot my laptop charger”; “work pass”; “work bag”
- Matching phrases: `!work bag` `!laptop charger` `!work pass` `!lanyard` `security pass`
- Suggestion: “Want me to remember what goes in your work bag?” · Button: “Build my work bag list” · Becomes: “Work bag essentials”
- Default template items: Laptop; Charger; Pass; Headphones; Water bottle; Lunch; Umbrella
- Clarifying questions: “Would a quick reminder the night before help?” (yesno)
- Connects to: 099 Work Week Preparation, 030 Tomorrow’s Essentials
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 107 Leave Preparation

Handover and loose ends tied up before leave. *Removes:* Working the night before holidays.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “before I go on leave”; “handover”; “out of office”
- Matching phrases: `!on leave` `!annual leave` `!handover` `!out of office` `!holiday leave` `parental leave`
- Suggestion: “Want a leave checklist so you can switch off?” · Button: “Make my leave checklist” · Becomes: “Before leave”
- Default template items: Handover notes; Out-of-office set; Who covers what; Deadlines moved; Key contacts
- Clarifying questions: “When does your leave start?” (date)
- Connects to: 108 Returning from Leave, 115 Partner Handover, 062 Work Travel
- Reconciled with: domain `work_admin`; list contexts Leave, work travel and absence

### 108 Returning from Leave

An easier first day back. *Removes:* Drowning in the inbox on day one.

- Type: routine · Saying yes: makes a checklist for this occasion and keeps the template · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “back at work monday”; “first day back”; “return from leave”
- Matching phrases: `!back at work` `!first day back` `!return from leave` `!back from leave`
- Suggestion: “Want a first-day-back plan?” · Button: “Make my first-day-back plan” · Becomes: “First day back”
- Default template items: Catch up with team; Inbox triage; Calendar check; Top three priorities
- Clarifying questions: “When are you back?” (date)
- Connects to: 107 Leave Preparation, 055 Returning Home
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 109 Networking Follow-ups

People to follow up after events and introductions. *Removes:* Good contacts going cold.

- Type: responsibility · Saying yes: files the task into its list · only for: work
- Onboarding categories: Weekly planning
- Example inputs: “follow up with”; “connect on linkedin”; “send my details”
- Matching phrases: `!follow up with` `!linkedin` `!connect with` `!send my details` `coffee with`
- Suggestion: “Want to keep networking follow-ups together?” · Button: “Track my follow-ups” · Becomes: “Follow-ups”
- Default template items: —
- Clarifying questions: “By when would you like to follow up?” (date)
- Connects to: 017 Social Catch-ups, 112 Things I’m Waiting On
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

### 110 Things to Delegate at Work

Work that someone else could take. *Removes:* Doing everything herself by default.

- Type: collection · Saying yes: files the task into its list · only for: work
- Onboarding categories: Sharing the load
- Example inputs: “someone else could do”; “delegate”; “hand this to”
- Matching phrases: `!delegate` `!hand this to` `!someone else could` `!get the team to`
- Suggestion: “Want a list of work you could delegate?” · Button: “Start my delegate list” · Becomes: “To delegate at work”
- Default template items: —
- Clarifying questions: “Who could take it?” (text)
- Connects to: 113 Things Others Can Own, 104 Work Conversations
- Reconciled with: domain `work_admin`; list contexts Everyday paid work; Meetings and teamwork; Careers and employment changes; Leave, work travel and absence; Learning and professional development

## Shared responsibilities and cognitive labour

*Group defaults (used where a system doesn’t set its own).* Domain: `family_coordination` · List contexts: Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

- Minimum information: what, and who (if anyone) could share it
- Optional personalisation: who can help with what; how she likes to ask
- Triggers: behaviour: the same reminder sent to someone again; event: something handed over; time: a follow-up due
- Safe assumptions: something she handed over once can be handed over again
- Prohibited assumptions: who should do what in her household; that anyone is available to help
- Preparation window: before the handover or follow-up
- Proactive capabilities: keep track of what she’s waiting on; notice what she keeps reminding people about; suggest what could be shared
- Example notifications: “Still waiting on the plumber’s quote from Tuesday. Nudge them?”
- Suppression: done, or she said she’ll keep it
- Learns: who helps with what; what she keeps carrying alone; what she’s waiting on

### 111 Shared Household Responsibilities

Who does what at home, written down so it’s shared, not assumed. *Removes:* Carrying the invisible list of who does what.

- Type: responsibility · Saying yes: keeps items and answers on the system
- Onboarding categories: Sharing the load, Home & cleaning
- Example inputs: “who does the bins”; “split the chores”; “roster”
- Matching phrases: `!split the chores` `!chore roster` `!who does` `!whose turn` `roster` `take turns`
- Suggestion: “Want to write down who does what at home?” · Button: “Set up who does what” · Becomes: “Who does what”
- Default template items: Bins; Dishes; Laundry; Groceries; School pickup; Bills; Appointments
- Clarifying questions: “Who else shares the house jobs?” (text)
- Connects to: 113 Things Others Can Own, 116 Default Parent Responsibilities, 120 Responsibilities to Renegotiate
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 112 Things I’m Waiting On

Replies, deliveries and favours she’s waiting for. *Removes:* Remembering to chase what hasn’t come back.

- Type: responsibility · Saying yes: files the task into its list
- Onboarding categories: Sharing the load
- Example inputs: “waiting on the quote”; “waiting to hear back”; “chase up the plumber”
- Matching phrases: `!waiting on` `!waiting for` `!waiting to hear` `!chase up` `!follow up` `hear back` `still havent`
- Suggestion: “Want me to keep track of what you’re waiting on?” · Button: “Track what I’m waiting on” · Becomes: “Waiting on”
- Default template items: —
- Clarifying questions: “When would you like to chase it if nothing comes?” (date)
- Connects to: 081 Returns and Refunds, 109 Networking Follow-ups, 119 Things I Keep Having to Remind People About
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 113 Things Others Can Own

Jobs that could be someone else’s entirely. *Removes:* Holding jobs that could belong to someone else.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Sharing the load
- Example inputs: “Sam could do this”; “the kids could”; “someone else can”
- Matching phrases: `!the kids could` `!could do this` `!someone else can` `!could own` `!can take over` `hand over`
- Suggestion: “Want a list of jobs that others could own?” · Button: “Start my hand-over list” · Becomes: “Others could own”
- Default template items: —
- Clarifying questions: “Who could own it?” (text)
- Connects to: 111 Shared Household Responsibilities, 120 Responsibilities to Renegotiate, 036 Things I Can Stop Doing
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 114 Family Decisions

Decisions the family needs to make, with what’s known so far. *Removes:* Big decisions hanging unresolved.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Sharing the load
- Example inputs: “decide on the school”; “which car to buy”; “talk about holidays”
- Matching phrases: `!which car` `!to buy or` `!need to decide` `!decide on` `!decide whether` `!which school` `talk about`
- Suggestion: “Want to keep family decisions in one place?” · Button: “Start our decisions list” · Becomes: “Decisions to make”
- Default template items: —
- Clarifying questions: “Is there a date it needs deciding by?” (date)
- Connects to: 115 Partner Handover, 142 Errand Bundling
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 115 Partner Handover

What a partner needs to know when taking over. *Removes:* Briefing someone verbally and hoping it sticks.

- Type: routine · Saying yes: keeps items and answers on the system · only for: partner
- Onboarding categories: Sharing the load
- Example inputs: “handover to Sam”; “Sam’s in charge this week”; “while I’m away”
- Matching phrases: `!while im away` `!in charge this week` `!handover to` `!fill in for me`
- Suggestion: “Want a handover sheet for your partner?” · Button: “Make my handover sheet” · Becomes: “Partner handover”
- Default template items: Pickups and drop-offs; Meals; Activities; Bills due; Medicines; Who to call
- Clarifying questions: “When does the handover start?” (date)
- Connects to: 118 Things Only I Know, 047 Babysitter Information, 107 Leave Preparation
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 116 Default Parent Responsibilities

The jobs that default to her, made visible. *Removes:* The weight of being the one who remembers.

- Type: collection · Saying yes: files the task into its list · only for: children
- Onboarding categories: Sharing the load
- Example inputs: “always me who”; “I’m the one who”; “nobody else remembers”
- Matching phrases: `!always me` `!im the one who` `!nobody else` `!default parent` `i always have to`
- Suggestion: “Want to see the jobs that always default to you?” · Button: “Start my default list” · Becomes: “Always defaults to me”
- Default template items: —
- Clarifying questions: “Would you like to talk any of these over with someone?” (yesno)
- Connects to: 120 Responsibilities to Renegotiate, 111 Shared Household Responsibilities, 118 Things Only I Know
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 117 Caregiving Coordination

Care for someone else, coordinated in one place. *Removes:* Coordinating care across people and appointments alone.

- Type: responsibility · Saying yes: keeps items and answers on the system · kept per person · only for: carer
- Onboarding categories: Sharing the load, Health & appointments
- Example inputs: “Mum’s appointments”; “carer roster”; “respite”
- Matching phrases: `!mums appointments` `!dads appointments` `!carer` `!respite` `!aged care` `!ndis` `home care` `care roster`
- Suggestion: “Want to coordinate {person}’s care in one place?” · Button: “Set up {person}’s care” · Becomes: “Care for {person}”
- Default template items: Appointments; Medicines; Who visits when; Contacts; Paperwork
- Clarifying questions: “Who are you caring for?” (text)
- Connects to: 133 Elderly Parent Support, 131 Family Medical Appointments, 118 Things Only I Know
- Reconciled with: domain `adult_caregiving`; list contexts Adult care and accessibility

### 118 Things Only I Know

Knowledge only she holds, written down so others can step in. *Removes:* Being the single point of failure.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Sharing the load
- Example inputs: “only I know the password”; “nobody else knows”; “where things are”
- Matching phrases: `!where things are` `!only i know` `!nobody else knows` `!only one who knows` `passwords`
- Suggestion: “Want to write down the things only you know?” · Button: “Start my only-I-know list” · Becomes: “Things only I know”
- Default template items: Passwords and logins; Where things are kept; Kids’ routines; Who to call; Bills and accounts
- Clarifying questions: “Who should be able to see this?” (text)
- Connects to: 144 Household Handover and Continuity, 115 Partner Handover, 073 Emergency Household Information
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 119 Things I Keep Having to Remind People About

Reminders she gives over and over, so they can be handed over or automated. *Removes:* Being the household’s reminder system.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Sharing the load
- Example inputs: “remind Sam again”; “keep telling them”; “nag about”
- Matching phrases: `!remind sam` `!keep telling` `!again remind` `!nag` `!for the hundredth time` `remind them`
- Suggestion: “Want to keep track of what you keep reminding people about?” · Button: “Start my reminders list” · Becomes: “Things I keep reminding people about”
- Default template items: —
- Clarifying questions: “Who do you remind most?” (text)
- Connects to: 120 Responsibilities to Renegotiate, 111 Shared Household Responsibilities, 112 Things I’m Waiting On
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 120 Responsibilities to Renegotiate

Jobs worth discussing who does. *Removes:* Resentment over jobs nobody has talked about.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Sharing the load
- Example inputs: “talk to Sam about”; “share this better”; “renegotiate”
- Matching phrases: `!renegotiate` `!talk to sam about` `!share this better` `fairer`
- Suggestion: “Want a list of jobs worth renegotiating?” · Button: “Start my renegotiate list” · Becomes: “To renegotiate”
- Default template items: —
- Clarifying questions: “When could you talk it through?” (text)
- Connects to: 116 Default Parent Responsibilities, 113 Things Others Can Own, 111 Shared Household Responsibilities
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

### 121 Outsourcing Opportunities

Jobs that could be paid for, to buy back time. *Removes:* Never pausing to ask if a job could be bought.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Sharing the load, Home & cleaning
- Example inputs: “get a cleaner”; “pay someone to”; “meal kit”
- Matching phrases: `!get a cleaner` `!pay someone` `!outsource` `!hire someone` `meal kit` `dog walker`
- Suggestion: “Want to keep a list of jobs you could pay someone to do?” · Button: “Start my outsourcing list” · Becomes: “Could outsource”
- Default template items: —
- Clarifying questions: “Would you like Bear to note what each would cost in time saved?” (yesno)
- Connects to: 036 Things I Can Stop Doing, 065 Trusted Tradespeople
- Reconciled with: domain `family_coordination`; list contexts Shared care and family logistics; Planning a visit or getting support; Adult care and accessibility

## Specialised life-management

*Group defaults (used where a system doesn’t set its own).* Domain: `family_coordination` · List contexts: Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

- Minimum information: what, and when if known
- Optional personalisation: the details she chooses to give
- Triggers: year: dates that come round; event: a change or occasion; behaviour: something repeating
- Safe assumptions: a date she gave repeats on its cycle
- Prohibited assumptions: anything about her circumstances she hasn’t said
- Preparation window: 2–4 weeks before
- Proactive capabilities: remember dates and details; prepare ahead of changes; bundle related jobs
- Example notifications: “Rego is due in three weeks. Want it on your list?”
- Suppression: done or not relevant to her
- Learns: dates; preferences; what repeats

### 122 Pet Care Calendar

Flea, worming and grooming on a schedule. *Removes:* Remembering each pet’s treatments.

- Type: anticipation · Saying yes: keeps items and answers on the system · kept per person · only for: pets
- Onboarding categories: Home & cleaning
- Example inputs: “flea treatment”; “worm the dog”; “groomer”
- Matching phrases: `!flea treatment` `!worming` `!worm the` `!groomer` `!grooming` `heartworm`
- Suggestion: “Want me to keep {person}’s treatments on schedule?” · Button: “Set up {person}’s pet care” · Becomes: “{person}’s care”
- Default template items: Flea; Worming; Heartworm; Grooming; Nails
- Clarifying questions: “When was the last flea treatment?” (date)
- Connects to: 123 Pet Food and Supplies, 124 Veterinary Appointments
- Reconciled with: domain `pets`; list contexts Pet care

### 123 Pet Food and Supplies

Pet food and supplies, restocked before they run out. *Removes:* Late-night runs for dog food.

- Type: replenishment · Saying yes: keeps items and answers on the system · only for: pets
- Onboarding categories: Groceries & supplies
- Example inputs: “dog food”; “cat litter”; “out of kibble”
- Matching phrases: `!dog food` `!cat food` `!cat litter` `!kibble` `!pet food` `bird seed`
- Suggestion: “Want me to remember your pet supplies?” · Button: “Build my pet supplies list” · Becomes: “Pet supplies”
- Default template items: Food; Treats; Litter; Poo bags; Flea treatment
- Clarifying questions: “How long does a bag of food last?” (choice: A week, A fortnight, A month, Longer)
- Connects to: 122 Pet Care Calendar, 002 Staples Groceries, 010 Bulk Buying
- Reconciled with: domain `pets`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 124 Veterinary Appointments

Vet visits and vaccinations, booked on time. *Removes:* Missing the annual vaccination.

- Type: responsibility · Saying yes: keeps items and answers on the system · kept per person · only for: pets
- Onboarding categories: Health & appointments
- Example inputs: “book the vet”; “vaccination for the dog”; “vet appointment”
- Matching phrases: `vaccination` `dog` `cat` `!vet` `!vets` `!vet appointment` `!c5` `!desex*`
- Suggestion: “Want me to keep track of {person}’s vet visits?” · Button: “Track {person}’s vet visits” · Becomes: “{person}’s vet”
- Default template items: Annual check-up; Vaccinations; Dental
- Clarifying questions: “When is the next vaccination due?” (date)
- Connects to: 122 Pet Care Calendar, 123 Pet Food and Supplies
- Reconciled with: domain `pets`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 125 School Camp Preparation

Forms, gear and medicines ready for camp. *Removes:* Assembling a camp bag the night before.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template · kept per person · only for: school
- Onboarding categories: Children & school
- Example inputs: “school camp”; “camp list”; “camp next week”
- Matching phrases: `!school camp` `!camp list` `!year 5 camp` `!year 6 camp` `camp`
- Suggestion: “Want a camp checklist for {person}?” · Button: “Make the camp checklist” · Becomes: “{person}’s camp”
- Default template items: Sleeping bag; Torch; Warm clothes; Raincoat; Medicines and form; Labelled everything; Water bottle
- Clarifying questions: “When is camp?” (date)
- Connects to: 044 School Forms, 061 Camping Checklist, 037 School Essentials
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 126 School Holiday Care

Who has the kids on each holiday day. *Removes:* Patching care together at the last minute.

- Type: anticipation · Saying yes: keeps items and answers on the system · only for: children
- Onboarding categories: Children & school, Sharing the load
- Example inputs: “who has the kids”; “holiday care”; “grandparents can mind”
- Matching phrases: `!grandparents` `!who has the kids` `!holiday care` `!vacation care` `!mind the kids` `oshc`
- Suggestion: “Want to plan who has the kids each holiday day?” · Button: “Plan holiday care” · Becomes: “Holiday care”
- Default template items: Week 1; Week 2; Days off work; Grandparents; Program bookings
- Clarifying questions: “When do the holidays start?” (date)
- Connects to: 039 School Holiday Planning, 047 Babysitter Information
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 127 Teacher Gifts and Appreciation

Teacher gifts and thank-yous, sorted before the last week. *Removes:* A last-day scramble for teacher gifts.

- Type: anticipation · Saying yes: keeps items and answers on the system · only for: school
- Onboarding categories: Children & school, Birthdays & celebrations
- Example inputs: “teacher gift”; “end of year gift”; “teacher appreciation”
- Matching phrases: `!teacher gift*` `!teacher present*` `!gift for the teacher` `!teacher appreciation` `end of year gift`
- Suggestion: “Want a teacher-gift list so the last week is easy?” · Button: “Start teacher gifts” · Becomes: “Teacher gifts”
- Default template items: Class teacher; Support staff; Coach; Card
- Clarifying questions: “Class collection or your own?” (choice: Class collection, Our own, Both)
- Connects to: 018 Thank You List, 015 Christmas Planning, 013 Gift Ideas
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 128 Children’s Equipment and Activity Supplies

Gear for each activity, replaced before it fails. *Removes:* Discovering the boots don’t fit on game day.

- Type: replenishment · Saying yes: keeps items and answers on the system · kept per person · only for: children
- Onboarding categories: Children & school
- Example inputs: “new footy boots”; “shin pads”; “goggles”
- Matching phrases: `!footy boots` `!football boots` `!shin pads` `!goggles` `!uniform for` `mouthguard` `ballet shoes`
- Suggestion: “Want me to remember {person}’s activity gear?” · Button: “Build {person}’s gear list” · Becomes: “{person}’s gear”
- Default template items: Boots; Shin pads; Goggles; Uniform; Mouthguard; Bag
- Clarifying questions: “Which activity is this for?” (text)
- Connects to: 042 Extracurricular Activities, 040 Children’s Clothing Sizes
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 129 Children’s Chores and Responsibilities

Age-suited jobs for children, shared fairly. *Removes:* Doing what children could do themselves.

- Type: routine · Saying yes: keeps items and answers on the system · kept per person · only for: children
- Onboarding categories: Children & school, Sharing the load
- Example inputs: “chore chart”; “pocket money”; “kids to help”
- Matching phrases: `!chore chart` `!pocket money` `!kids chores` `!jobs for the kids` `kids to help`
- Suggestion: “Want a chore list for {person}?” · Button: “Make {person}’s chores” · Becomes: “{person}’s jobs”
- Default template items: Make bed; Set the table; Feed the pet; Unpack lunchbox; Put washing away
- Clarifying questions: “How old is {person}?” (text)
- Connects to: 050 Things to Teach My Children, 111 Shared Household Responsibilities
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 130 Clothing and Seasonal Wardrobe

Wardrobe swaps and gaps, each season. *Removes:* Discovering in the first cold snap that nothing fits.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “winter jacket”; “swap the wardrobe”; “need new jeans”
- Matching phrases: `!winter jacket` `!swap the wardrobe` `!seasonal wardrobe` `!new jeans` `raincoat` `winter clothes`
- Suggestion: “Want a seasonal wardrobe check?” · Button: “Start my wardrobe check” · Becomes: “Seasonal wardrobe”
- Default template items: Jackets; Shoes; School uniform; Swimmers; Pyjamas
- Clarifying questions: “Whose wardrobe?” (text)
- Connects to: 040 Children’s Clothing Sizes, 033 Seasonal Reset
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 131 Family Medical Appointments

Everyone’s appointments and follow-ups in one place. *Removes:* Juggling appointments for the whole family.

- Type: responsibility · Saying yes: keeps items and answers on the system · kept per person
- Onboarding categories: Health & appointments
- Example inputs: “book the GP”; “dentist appointment”; “specialist referral”
- Matching phrases: `!book the gp` `!doctors appointment` `!dentist` `!specialist` `!referral` `gp` `physio` `orthodontist`
- Suggestion: “Want me to keep {person}’s appointments and follow-ups together?” · Button: “Track appointments” · Becomes: “Medical appointments”
- Default template items: GP; Dentist; Specialist; Optometrist; Follow-ups
- Clarifying questions: “When is it?” (date)
- Connects to: 087 Preventative Health Calendar, 089 Questions for My Doctor, 043 Children’s Health
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 132 Household Medicines and First Aid

The medicine cabinet stocked and in date. *Removes:* An empty Panadol box at 2 am.

- Type: replenishment · Saying yes: keeps items and answers on the system
- Onboarding categories: Health & appointments, Groceries & supplies
- Example inputs: “panadol”; “bandaids”; “first aid kit”
- Matching phrases: `!panadol` `!nurofen` `!bandaids` `!band-aids` `!first aid` `antihistamine` `thermometer` `cold and flu`
- Suggestion: “Want me to remember what your medicine cabinet needs?” · Button: “Build my first-aid list” · Becomes: “Medicines and first aid”
- Default template items: Paracetamol; Ibuprofen; Plasters; Antiseptic; Antihistamine; Thermometer; Children’s pain relief
- Clarifying questions: “Do you need children’s doses too?” (yesno)
- Connects to: 088 Prescription Renewals, 139 Moving House
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 133 Elderly Parent Support

Support for an older parent: visits, admin and appointments. *Removes:* Carrying a parent’s needs on top of her own.

- Type: responsibility · Saying yes: keeps items and answers on the system · kept per person · only for: carer
- Onboarding categories: Sharing the load, Health & appointments
- Example inputs: “Mum’s appointment”; “help Dad with”; “visit Gran”
- Matching phrases: `!help mum with` `!help dad with` `!mums appointment` `!dads appointment` `!aged care` `visit gran` `visit nan`
- Suggestion: “Want to keep {person}’s support in one place?” · Button: “Set up {person}’s support” · Becomes: “Support for {person}”
- Default template items: Appointments; Medicines; Bills; Visits; Contacts
- Clarifying questions: “Who are you supporting?” (text)
- Connects to: 117 Caregiving Coordination, 131 Family Medical Appointments
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 134 Household Bills and Payments

Bills and when they’re due. *Removes:* Late fees and surprise bills.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “pay the electricity bill”; “water bill”; “council rates”
- Matching phrases: `pay the` `bill` `!bills` `!council rates` `!electricity` `!water bill` `gas bill` `internet bill` `phone bill`
- Suggestion: “Want me to keep track of your bills and when they’re due?” · Button: “Track my bills” · Becomes: “Bills”
- Default template items: Electricity; Gas; Water; Internet; Phone; Council rates
- Clarifying questions: “When is it due?” (date)
- Connects to: 078 Family Budget Calendar, 075 Annual Renewals, 086 Money Leaks
- Reconciled with: domain `finances`, Coverage Pack `bills`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 135 Vehicle Registration and Insurance

Rego and insurance, renewed before they lapse. *Removes:* Driving unregistered by accident.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Cars & maintenance, Bills & renewals
- Example inputs: “car rego”; “renew registration”; “green slip”
- Matching phrases: `!rego` `registration` `!green slip` `!ctp` `!car insurance` `pink slip`
- Suggestion: “Want me to remind you before rego and insurance are due?” · Button: “Track rego and insurance” · Becomes: “Rego and insurance”
- Default template items: Registration; CTP; Comprehensive insurance; Roadside assistance
- Clarifying questions: “When is the rego due?” (date)
- Connects to: 072 Car Maintenance, 080 Insurance Review, 075 Annual Renewals
- Reconciled with: domain `transport`, Coverage Pack `car`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 136 Appliance Warranties

Warranties and receipts, found when something breaks. *Removes:* Searching for proof of purchase.

- Type: collection · Saying yes: files the task into its list
- Onboarding categories: Home & cleaning, Bills & renewals
- Example inputs: “warranty”; “receipt for the tv”; “still under warranty”
- Matching phrases: `!receipt for the` `!warranty` `!warranties` `!proof of purchase` `!extended warranty`
- Suggestion: “Want to keep warranties where you can find them?” · Button: “Save my warranties” · Becomes: “Warranties”
- Default template items: —
- Clarifying questions: “When does the warranty end?” (date)
- Connects to: 066 Appliance Register, 081 Returns and Refunds
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 137 Digital Accounts and Subscriptions

Accounts and logins she pays for or relies on. *Removes:* Lost access and forgotten renewals.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals
- Example inputs: “reset password”; “icloud storage”; “account login”
- Matching phrases: `!password` `!login` `!icloud` `!google storage` `account` `two factor`
- Suggestion: “Want a list of your important digital accounts?” · Button: “List my accounts” · Becomes: “Digital accounts”
- Default template items: Email; Cloud storage; Banking; Streaming; Government accounts
- Clarifying questions: “Should someone you trust be able to get to these in an emergency?” (yesno)
- Connects to: 076 Subscription Review, 118 Things Only I Know, 138 Wills and Legal Administration
- Reconciled with: domain `family_coordination`; list contexts Digital admin and technology

### 138 Wills and Legal Administration

Wills, powers of attorney and guardianship, kept current. *Removes:* Putting off the documents that protect the family.

- Type: responsibility · Saying yes: keeps items and answers on the system
- Onboarding categories: Bills & renewals, Sharing the load
- Example inputs: “update my will”; “power of attorney”; “guardianship”
- Matching phrases: `!my will` `!update my will` `!a will` `!power of attorney` `!guardianship` `!estate` `lawyer` `solicitor`
- Suggestion: “Want to keep your legal documents on track?” · Button: “Track legal documents” · Becomes: “Legal documents”
- Default template items: Will; Power of attorney; Guardian for children; Superannuation beneficiaries
- Clarifying questions: “When was your will last updated?” (date)
- Connects to: 084 Important Documents, 144 Household Handover and Continuity
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 139 Moving House

Every move job in order, from boxes to change of address. *Removes:* Holding a move in her head.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Home & cleaning
- Example inputs: “moving house”; “change of address”; “removalists”
- Matching phrases: `!moving house` `!change of address` `!removalist*` `!new house` `!moving out` `lease ends` `bond`
- Suggestion: “Want a moving checklist?” · Button: “Make my moving checklist” · Becomes: “Moving house”
- Default template items: Removalists; Boxes; Change of address; Utilities connected; School or childcare; Bond and cleaning
- Clarifying questions: “When is moving day?” (date)
- Connects to: 142 Errand Bundling, 134 Household Bills and Payments
- Reconciled with: domain `family_coordination`; list contexts Renting and moving

### 140 Household Emergency Preparedness

A kit and plan for storms, fires and outages. *Removes:* Scrambling when the power goes out.

- Type: routine · Saying yes: keeps items and answers on the system
- Onboarding categories: Home & cleaning
- Example inputs: “emergency kit”; “bushfire plan”; “power outage”
- Matching phrases: `!emergency kit` `!bushfire plan` `!fire plan` `!power outage` `!storm` `evacuat*` `torch batteries`
- Suggestion: “Want an emergency kit and plan?” · Button: “Make my emergency plan” · Becomes: “Emergency plan”
- Default template items: Torch and batteries; Water; First aid; Radio; Documents; Pet plan; Meeting point
- Clarifying questions: “Is there a particular risk where you live?” (choice: Bushfire, Flood, Storms, Not really)
- Connects to: 073 Emergency Household Information, 132 Household Medicines and First Aid
- Reconciled with: domain `family_coordination`; list contexts Emergencies and disruptions

### 141 Long Weekend Preparation

Plans and shopping before a long weekend. *Removes:* Shops closed and nothing in.

- Type: anticipation · Saying yes: makes a checklist for this occasion and keeps the template
- Onboarding categories: Weekly planning, Travel & holidays
- Example inputs: “long weekend”; “public holiday monday”; “easter weekend”
- Matching phrases: `!long weekend` `!public holiday` `!easter weekend` `!kings birthday`
- Suggestion: “Want a long-weekend list so nothing is missed?” · Button: “Make my long-weekend list” · Becomes: “Long weekend”
- Default template items: Shopping before closures; Plans; Bins day changes; Medications; Pet care
- Clarifying questions: “Are you going away?” (yesno)
- Connects to: 052 Weekend Away, 054 Before We Leave, 002 Staples Groceries
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases

### 142 Errand Bundling

Errands grouped by place so one trip does several. *Removes:* Separate trips for things in the same place.

- Type: routine · Saying yes: files the task into its list
- Onboarding categories: Weekly planning
- Example inputs: “post office”; “pick up dry cleaning”; “errands”
- Matching phrases: `!dry cleaning` `!errands` `!post office` `pick up the` `drop off` `parcel` `bunnings` `chemist`
- Suggestion: “Want me to group your errands so one trip does more?” · Button: “Start my errands list” · Becomes: “Errands”
- Default template items: Post office; Chemist; Dry cleaning; Returns; Hardware store
- Clarifying questions: “When do you usually run errands?” (choice: Weekday, Saturday, On the way home)
- Connects to: 002 Staples Groceries, 081 Returns and Refunds
- Reconciled with: domain `family_coordination`; list contexts Errands and orders

### 143 Upcoming Life Transitions

A big change coming, prepared for in steps. *Removes:* Being swamped by a change that was coming.

- Type: anticipation · Saying yes: keeps items and answers on the system
- Onboarding categories: Weekly planning, Sharing the load
- Example inputs: “baby due”; “starting a new job”; “starting school”; “retiring”
- Matching phrases: `!baby due` `!new job` `!starting school` `!starting high school` `!retir*` `!going back to work` `maternity leave`
- Suggestion: “Want a plan for this change, in small steps?” · Button: “Start my transition plan” · Becomes: “Getting ready for a change”
- Default template items: What changes; What to prepare; Who to tell; Paperwork; Support
- Clarifying questions: “When does it happen?” (date)
- Connects to: 049 Back-to-School System, 107 Leave Preparation, 139 Moving House
- Reconciled with: domain `family_coordination`; list contexts Life transitions and bereavement

### 144 Household Handover and Continuity

What someone would need to run the house if she couldn’t. *Removes:* The house depending on her alone.

- Type: collection · Saying yes: keeps items and answers on the system
- Onboarding categories: Sharing the load, Home & cleaning
- Example inputs: “if something happens to me”; “in case something happens to me”; “household manual”
- Matching phrases: `!something happens to me` `!if something happens` `!household manual` `!in case i` `!if im sick` `continuity`
- Suggestion: “Want a simple household handover in case someone needs to step in?” · Button: “Start my household handover” · Becomes: “Household handover”
- Default template items: Daily routines; Bills and accounts; School and activities; Contacts; Where things are
- Clarifying questions: “Who would step in?” (text)
- Connects to: 118 Things Only I Know, 073 Emergency Household Information, 138 Wills and Legal Administration
- Reconciled with: domain `family_coordination`; list contexts Pet care; Clothing and personal care; Renting and moving; Emergencies and disruptions; Errands and orders; Life transitions and bereavement; Housing decisions and bigger purchases
