import type {LoadGraph,LoadMap} from '../load/types.ts';
import type {ValuesGoalsMap} from '../priority/types.ts';
// Load Bear domain model. PARA is internal (Area → Project → Resource → Archive);
// the UI never shows the acronym. Every AI-derived value is a Traced<T> so the
// origin, confidence and verification state of each field is auditable.

export type TraceSource='model'|'rules'|'user'|'demo'|'derived';
export type Traced<T>={value:T|null;source:TraceSource;confidence:number;userVerified:boolean;lastUpdated:string};
export const traced=<T,>(value:T|null,source:TraceSource,confidence:number,userVerified=false,lastUpdated=new Date().toISOString()):Traced<T>=>({value,source,confidence,userVerified,lastUpdated});

export type Id=string;
export type ISODate=string;      // yyyy-mm-dd
export type ISODateTime=string;  // full ISO timestamp

export interface Owned{id:Id;userId:Id;createdAt:ISODateTime;updatedAt:ISODateTime}

// ---------- Profile (User, Area, Person, PINSProfile, LifeRhythm, NotificationPreference) ----------
export const areaKeys=['work','family','home','money','health','me'] as const;
export type AreaKey=typeof areaKeys[number];
export interface Area extends Owned{key:AreaKey;label:string;archived:boolean}

export const personRoles=['me','partner','child','parent','family','pet','other'] as const;
export type PersonRole=typeof personRoles[number];
export interface Person extends Owned{role:PersonRole;name:string;archived:boolean}

export const needsOptions=['School & childcare','Appointments','Work deadlines','Meals & groceries','Bills & money','Birthdays & presents','Housework','Family calendar','Health','Activities & sport','Forms & admin','Things I just forget'] as const;
export const interestOptions=['Family time','Friends','Movement','Quiet','Creativity','Travel','Learning','Career','Outdoors','Date time','Community','Doing absolutely nothing'] as const;
export const strengthOptions=['Planning ahead','Getting things done','Looking after people','Money','Work','Routines','Cooking','Staying active','Problem solving','Asking for help','Keeping calm in chaos'] as const;
export const toneOptions=['warm','direct','cheeky'] as const;
export type Tone=typeof toneOptions[number];
export const leadTimeOptions=['same_day','day_before','few_days','week'] as const;
export const nudgeToleranceOptions=['minimal','gentle','keen'] as const;
export const planningDetailOptions=['just_the_task','a_few_steps','full_plan'] as const;
export const proactiveOptions=['often','sometimes','rarely'] as const;
export interface Preferences{
 reminderLeadTime:typeof leadTimeOptions[number];
 nudgeTolerance:typeof nudgeToleranceOptions[number];
 planningDetail:typeof planningDetailOptions[number];
 autoSetup?:boolean; // let Bear set things up (task, area, reminder) when it is confident; default true
 proactiveSuggestions:typeof proactiveOptions[number];
 tone:Tone;
}
export interface PINSProfile{preferences:Preferences;interests:string[];needs:string[];strengths:string[]}

export const rhythmKinds=['morning_rush','commute','work','school_run','after_school','dinner','bedtime','admin','my_time','sleep','weekend','custom'] as const;
export type RhythmKind=typeof rhythmKinds[number];
export const weekdays=['mon','tue','wed','thu','fri','sat','sun'] as const;
export type Weekday=typeof weekdays[number];
// A recurring block in the week. startMinute/endMinute are minutes from midnight local time.
export interface RhythmBlock{id:Id;kind:RhythmKind;label:string;days:Weekday[];startMinute:number;endMinute:number;capacity:'none'|'low'|'some'|'good'}
export interface LifeRhythm{timezone:string;blocks:RhythmBlock[]}

export const emptyMomentOptions=['morning_scramble','mid_afternoon','after_work','dinner_bedtime','sunday_night','it_changes','none'] as const;
export type EmptyMoment=typeof emptyMomentOptions[number];

export interface NotificationPreference{pushEnabled:boolean;quietStartMinute:number;quietEndMinute:number;permission:'unknown'|'granted'|'denied'}

export const dayModes=['good','full','wiped','chaos'] as const;
export type DayMode=typeof dayModes[number];

export interface Profile extends Owned{
 name:string;
 // Family details the person chose to give, so Bear can tell whose note it is and what applies (ages, year levels, schools,
 // allergies). Optional; nothing is required.
 family?:{name:string;relation:'child'|'partner'|'other';age:number|null;yearLevel:string|null;school:string|null;allergies:string|null;notes:string|null}[];
 onboardingComplete:boolean;
 onboardingStep:number;
 areas:AreaKey[];
 people:{role:PersonRole;name:string}[];
 pins:PINSProfile;
 lifeRhythm:LifeRhythm;
 emptyMoments:EmptyMoment[];
 notification:NotificationPreference;
 dayMode:DayMode|null;
 dayModeSetAt:ISODateTime|null;
 demoOffered:boolean;
 revision:number;
 // The person and household Bear is carrying for (built up progressively; never required).
 loadMap?:LoadMap;
 // Brain Dump Board: the person's own lists (absent = the six starter lists), and what Bear has seen them do when sorting
 // (word -> list, with how many times). Only choices the person actually made are recorded here.
 lists?:{id:string;title:string;icon:string;order:number;subs?:string[];master?:boolean;regulars?:string[];masterAsked?:boolean}[];
 // Places she chose for location reminders (a supermarket, a parcel counter) and what is linked to each. Where she has BEEN is
 // never stored here: visits stay on her phone. See lib/bear/places/model.ts.
 places?:import('../places/model.ts').PlaceBook|null;
 // "Done it?" check-ins she answered "Not yet" to: task id → when Bear may ask again.
 checkinLater?:Record<string,string>|null;
 // The weekly note (which day, what time) and the "today" note on busy days. See lib/bear/services/messages.ts.
 brief?:Partial<import('../services/messages.ts').BriefPrefs>|null;
 // Reminders on by default for anything with a due date (she can still turn any one off). false: only the ones she turns on.
 remindDefault?:boolean|null;
 // Things Bear looked at to prepare ahead today (task id → that day), so each is tried once a day at most.
 prepTried?:Record<string,string>|null;
 // Things given to Bear from the iPhone share sheet, by the id the phone gave them, so a retry never adds them twice and opening
 // the confirmation lands on what was saved. The last 100 only.
 nativeCaptures?:{id:string;at:string;state:'pending'|'done';dest:string|null;summary:string|null}[];
 listLearning?:{word:string;listId:string;n:number;at:ISODateTime}[];
 // Her own "this is Work, not Home" corrections: the telling words of each corrected task and the area she chose (latest wins).
 areaLearning?:{word:string;area:AreaKey;n:number;at:ISODateTime}[];
 // The list her last capture went to, so "oh, and bananas" finds it.
 lastRoute?:{listId:string;at:ISODateTime}|null;
 // Per list of related jobs: next steps she said she doesn't need, and Bear's AI advice for the list as it last stood.
 listCoach?:Record<string,{dismissed?:string[];advice?:import('../lists/progress.ts').Advice|null}>;
 // Lists of related jobs that finished (everything on them done) and put themselves away. Newest first; Bring back restores one.
 archivedLists?:{id:string;title:string;icon:string;archivedAt:ISODateTime;done:number}[];
 /** Lighten Load: things she dismissed from a group there (the job itself stays in Bear Brain). Shown again only if the job
  * moves to another group. group 'missed' is the Missed while things were busy card. */
 lightenHidden?:{id:string;group:string;at:ISODateTime}[];
 // People and facts she told Bear ("Gavin is my discipline lead", "I go on leave on 21 Dec"), kept privately with where each came
 // from, so a later capture can use them without asking again. Never guessed: an address is only stored when she gave it.
 knownPeople?:{name:string;role:string;email:string|null;source:'said'|'answer'|'calendar';at:ISODateTime}[];
 // People in her life (lib/bear/people/circle.ts) she said Bear got wrong ("not a person"): never listed again.
 peopleHidden?:string[];
 leaveFrom?:{date:ISODate;at:ISODateTime}|null;
 // The people she shares with (Share Bear). Email and phone are optional and only used to open her own Mail or Messages
 // with the link filled in. joined: they have accepted a share, so they have Load Bear.
 household?:{id:string;name:string;email:string|null;phone:string|null;joined?:boolean;lastUsedAt?:string}[];
 // Bear Brain → Contacts: the numbers she keeps (lib/bear/contacts). Private to her; Bear only opens her dialler.
 contacts?:import('../contacts/find.ts').SavedContact[];
 // What Bear has learned about how she likes to do things (from her own choices), and the last few suggestions with why.
 preferences?:import('../rre/prefs.ts').UserPreference[];rreLast?:{taskId:string;minutes:number;at:string}|null;rreTrace?:import('../rre/decide.ts').Trace[];
 // Adaptive Responsibility Engine (all optional; absent means Bear behaves as it always has).
 // temporal: how her time works, scored from her own answers (never a label shown to her). country: for spelling, dates,
 // money and holidays. listStyle: which starting lists she chose. adaptive: what Bear has learned from her choices.
 temporal?:import('../adaptive/profile.ts').TemporalProfile|null;country?:'AU'|'CA'|'US'|'Other'|null;
 listStyle?:import('../adaptive/lists.ts').ListStyle|null;adaptive?:import('../adaptive/learning.ts').AdaptiveLearning|null;
 // Lighten Load conversation: private to this person (never on anything shared with the household).
 momentChat?:{messages:import('../services/moment-chat.ts').MomentMessage[];updatedAt:string}|null;
 // Need a Break: ideas she said "Sounds good" to (counts) and the ones shown lately (so they aren't repeated straight away).
 // `answers`: what recharges her, from Recharge's one follow-up question (topic → her answer); `skipped`: topics she skipped.
 breakPrefs?:{liked:Record<string,number>;recent:{id:string;at:string}[];answers?:Record<string,import('../services/break-followup.ts').Answer>;skipped?:Record<string,string>}|null;
 // Set when the person opened a sign-in link sent to their email: proof they own the address.
 emailVerifiedAt?:ISODateTime|null;
 // What matters to this person: values, goals, responsibilities, non-negotiables (editable).
 valuesMap?:ValuesGoalsMap;
 // Bear Ideas history (cooldowns, dismissals) and today's capacity, if the person said.
 // Ideas the person has already seen on Bear Ideas: the tab badge only counts new ones.
 ideasSeen?:string[];
 // What the person has told Bear about offers sent to many people ("eligible staff"): yes/no per group. Never inferred; sensitive groups are never stored.
 offerGroups?:Partial<Record<'staff'|'student'|'senior'|'parent','yes'|'no'>>;
 // Plain contact details the person chose to reuse on forms. Never a decision, signature or anything medical.
 formFacts?:{parentName?:string;phone?:string;email?:string;address?:string};
 // Kinds of job someone has taken on from now on, after saying yes to one (lib/bear/board/standing.ts). She can stop any.
 standing?:import('../board/standing.ts').Standing[];
 // When she last saved them: they're forgotten a year later (lib/bear/memory/context.ts).
 formFactsAt?:ISODateTime|null;
 // Standing permissions she gave Bear for her own accounts (lib/bear/engine/standing.ts): one action kind, time-limited, revocable. Off unless switched on.
 standingPermissions?:import('../engine/standing.ts').StandingPermission[];
 // The last few drops, so one tap can put a drop back (lib/bear/understand/undo.ts). Two hours, three drops.
 dropUndo?:import('../understand/undo.ts').DropUndo[];
 /** Jobs Drop Bear just held back as already done (two weeks), and ones she showed come round more often (a year). */
 eliminationHeld?:{key:string;at:ISODateTime}[];
 eliminationOff?:{key:string;title:string;at:ISODateTime}[];
 // Load Bear 2.0: Coverage Packs the person turned on, and school events Bear is watching for from their own history.
 coverage?:Partial<Record<import('../coverage/types.ts').PackId,{active:boolean;since:ISODateTime}>>;
 // Research participation: off unless the person explicitly opts in (study export is pseudonymous).
 // The "How Bear works" tour: shown once, then replayable from Settings.
 tourSeenAt?:ISODateTime|null;
 /** First-visit spotlight walk-throughs finished or skipped, by name (per account, not per device). */
 spotsSeen?:Record<string,ISODateTime>|null;
 // Whether Bear may send what she gives it to the AI service (Anthropic, United States) to be read, and use it to look things
 // up on the web. Not asked yet (undefined) or no: nothing goes to the AI service and Bear works on its own rules.
 aiConsent?:{on:boolean;at:ISODateTime}|null;
 // Every answer she has given, newest last, with the server's time and the wording version she saw (a record, not a setting).
 aiConsentHistory?:{on:boolean;at:ISODateTime;notice:string}[];
 research?:{consent:boolean;at:ISODateTime;studyId?:string;enrolledOn?:ISODate;withdrawnAt?:ISODateTime|null}|null;
 // Headspace questions (lib/bear/capacity): she can turn them off for good and hide the numbers. Answers themselves are behaviour
 // events of type 'capacity'. Employer reporting consent is never set by the app until that feature exists and is reviewed.
 measure?:{enabled:boolean;hideScores:boolean;startedAt:ISODateTime|null;changedAt:ISODateTime}|null;
 // Purchase Intelligence consent, one kind at a time (lib/bear/purchase/consent.ts). Absent = nothing past detection.
 purchase?:{consent:import('../purchase/consent.ts').ConsentMap}|null;
 anticipations?:Record<string,{status:'watching'|'not_this_year';year:string;askOn:ISODate}>;
 ideaHistory?:Record<string,{status:'accepted'|'deferred'|'dismissed';at:ISODateTime;until?:ISODate|null}>;
 capacityToday?:{value:'5'|'15'|'30'|'block'|'none';date:ISODate}|null;
 // Proactive Help (Bear Systems, lib/bear/systems): her four answers and on/off; the systems she said yes to; how each system's
 // suggestion has gone (so a dismissed one waits); and facts with where each came from. All optional; absent means off.
 proactive?:import('../systems/types.ts').ProactivePrefs|null;
 systems?:Record<string,import('../systems/types.ts').SystemInstance>;
 systemHints?:Record<string,import('../systems/types.ts').SystemHint>;
 // Bear Rhythm (lib/bear/rhythm): her confirmed routines, wordings she confirmed, and suggestions she turned down. Optional.
 rhythm?:import('../rhythm/state.ts').RhythmState|null;
 /** Type and brand she likes, by grocery thing. */
 groceryPrefs?:Record<string,import('../lists/grocery-prefs.ts').GroceryPref&{at:string}>;
 facts?:import('../systems/types.ts').Fact[];
 // Proactive Help opportunities she has seen or answered (id → state), so nothing is offered twice and ignored ones slow Bear down.
 prepRequests?:import('../systems/types.ts').PrepRequest[];
 // What happened to each moment Bear offered: state and when; n = times it went unanswered in a row; sent = when a notification
 // about it went (kept when she answers); prev = her earlier answer, restored if a re-offer is withdrawn before its time.
 oppHistory?:Record<string,import('../systems/types.ts').OppRecord>;
 // Moments she said aren't relevant (one person's birthday, Christmas, one bill), by moment, until when; the label shows in Settings.
 oppMuted?:Record<string,{until:string;label:string}>;
 // Upcoming Outlook events Bear's rules matched to a checklist, and when the calendar was last read.
 calendarMoments?:{at:string;events:import('../systems/types.ts').CalendarMoment[]}|null;
}

// ---------- Capture ----------
export const captureMethods=['text','manual','photo','screenshot','upload','voice','email'] as const;
export type CaptureMethod=typeof captureMethods[number];
export const captureStatuses=['received','extracting','needs_verification','verified','rejected','failed'] as const;
export type CaptureStatus=typeof captureStatuses[number];
export interface Capture extends Owned{method:CaptureMethod;status:CaptureStatus;text:string|null;documentId:Id|null;extractionId:Id|null;error:string|null;isDemo:boolean;
 // Where it came from when it was shared from another app: the app or link, when it was shared, and when the original was
 // made if the phone knew (a photo's date). Neither time is ever used as the date of an event in it.
 source?:{via:'share_sheet';app:string|null;url:string|null;sharedAt:string;originalAt:string|null;kind:'text'|'url'|'image'|'pdf'}|null;
 // Where Drop Bear put it: lists it started, tasks it filed into lists, and things waiting for her to pick a list. Undo reads this.
 routing?:{created:string[];taskIds:string[];pending:string[];undone?:boolean}|null;
 // Drop Bear's understanding (lib/bear/understand): her words before Bear tidied them (minus anything sensitive), and the
 // labels it read them with. Never shown to her; used for evaluation, learning and audits.
 original?:string|null;understood?:{schema:'lbuit-1';labels:string[];segments:{mode:string;labels:string[]}[];changes:string[]}|null}
export interface SourceDocument extends Owned{captureId:Id;objectKey:string;mime:string;bytes:number;originalName:string;isDemo:boolean}

// ---------- Extraction ----------
export const billCategories=['electricity','gas','water','internet','mobile','council_rates','car_registration','insurance','school_fees','childcare','sports_fees','subscription','rent','strata','medical','other'] as const;
export type BillCategory=typeof billCategories[number];
export const recurrences=['weekly','fortnightly','monthly','quarterly','half_yearly','yearly','unknown'] as const;
export type Recurrence=typeof recurrences[number];
export const paymentMethods=['bpay','direct_debit','card_online','post_billpay','centrepay','bank_transfer','in_app','other'] as const;
export type PaymentMethod=typeof paymentMethods[number];
export type DocumentType='bill'|'receipt'|'reminder_notice'|'statement'|'not_a_bill';

export interface Candidate<T>{label:string;value:T;evidence:string}
export interface BillFields{
 documentType:DocumentType;
 biller:Traced<string>;
 billerKey:string|null;
 category:Traced<BillCategory>;
 amountDueCents:Traced<number>;
 dueDate:Traced<ISODate>;
 issueDate:Traced<ISODate>;
 accountReference:Traced<string>;
 isRecurring:Traced<boolean>;
 expectedRecurrence:Traced<Recurrence>;
 paymentMethods:Traced<PaymentMethod[]>;
 paymentUrl:Traced<string>;
 bpayBillerCode:Traced<string>;
 bpayReference:Traced<string>;
 directDebitActive:Traced<boolean>;
 lateFeeCents:Traced<number>;
 earlyDiscountCents:Traced<number>;
 discountDeadline:Traced<ISODate>;
 servicePeriodStart:Traced<ISODate>;
 servicePeriodEnd:Traced<ISODate>;
 personHint:Traced<string>;
 alreadyPaid:Traced<boolean>;
 candidateDates:Candidate<ISODate>[];
 candidateAmounts:Candidate<number>[];
 notes:string|null;
}
export type BillFieldKey=Exclude<keyof BillFields,'documentType'|'billerKey'|'candidateDates'|'candidateAmounts'|'notes'>;
export type GeneralFieldKey='title'|'area'|'when'|'timeOfDay'|'person'|'location'|'isRecurring'|'timing'|'size';
export interface VerificationQuestion{field:BillFieldKey|GeneralFieldKey;question:string;options:{label:string;value:string|number|boolean|null}[]}
// What Bear understood from any capture, before the user confirms it.
export const captureKinds=['bill','appointment','school','form','errand','shopping','message','note','event','other'] as const;
export type CaptureKind=typeof captureKinds[number];
export interface ListItem{name:string;quantity:string|null;estimatedCents:number|null}
export interface GeneralFields{kind:CaptureKind;summary:string;title:Traced<string>;area:Traced<AreaKey>;when:Traced<ISODate>;timeOfDay:Traced<string>;person:Traced<string>;location:Traced<string>;isRecurring:Traced<boolean>;steps:string[];estimatedMinutes:number|null;items:ListItem[];estimatedCostCents:number|null;timing:Traced<'time_sensitive'|'flexible'>;size:Traced<'one_go'|'bigger'>;projects?:{name:string;tasks:string[]}[]}
export interface ExtractedEntity extends Owned{captureId:Id;kind:'bill'|'task';status:'draft'|'verified'|'rejected';fields:BillFields;general:GeneralFields;questions:VerificationQuestion[];sourceText:string|null;inferenceId:Id|null;duplicateOfBillId:Id|null;
 // School Admin pack reading (when the capture is a school notice).
 school?:import('../coverage/packs/school.ts').SchoolReading|null}
export interface AIInference extends Owned{captureId:Id|null;service:string;provider:string;model:string;promptHash:string;rawOutput:unknown;latencyMs:number;ok:boolean;error:string|null;usage?:{inputTokens:number;outputTokens:number}|null}
export interface UserCorrection extends Owned{extractionId:Id;field:string;from:unknown;to:unknown}

// ---------- PARA ----------
// Importance is the person's own traffic light: very = Really matters, nice = Matters, not = Low stakes.
export type Importance='very'|'nice'|'not';
export const workRoles=['maintain','prevent','progress','restore'] as const;
export type WorkRole=typeof workRoles[number];
export const projectPriorities=['now','soon','later','none'] as const;
export type ProjectPriority=typeof projectPriorities[number];
export interface Project extends Owned{areaKey:AreaKey;title:string;status:'active'|'done'|'archived';dueAt:ISODate|null;resourceDocumentIds:Id[];billId:Id|null;
 // Projects found in a brain dump: where they came from, and how the person lined them up.
 captureId?:Id|null;priority?:ProjectPriority|null;order?:number;
 // How much it matters (explicit only; Bear's inference is never stored here) and what it mainly does.
 importance?:Importance|null;role?:WorkRole|null;paused?:boolean;
 // Strategic attention: a rough intent to make room, "not this week", and how often it was squeezed out.
 intent?:{window:'today'|'tomorrow'|'this_week'|'not_sure';setAt:ISODateTime;on?:ISODate}|null;deferredUntil?:ISODate|null;strategicDeferrals?:number}
export const taskKinds=['pay_bill','check_balance','confirm_discount','confirm_discrepancy','transfer_money','save_receipt','appointment','school','form','errand','shopping','message','note','event','custom'] as const;
export type TaskKind=typeof taskKinds[number];
export interface ShoppingItem{id:string;name:string;quantity:string|null;estimatedCents:number|null;done:boolean;doneAt:ISODateTime|null}
export interface Task extends Owned{
 // Set when this step was closed because the job it belongs to was finished, not on its own: kept so a step never looks
 // separately confirmed when it wasn't.
 closedWith?:{taskId:Id;at:ISODateTime}|null;
 projectId:Id;kind:TaskKind;title:string;status:'open'|'done'|'dropped'|'archived';dueAt:ISODate|null;dueTime?:string|null;location?:string|null;
 // Whether Bear's AI read this as signing someone up for a sport, lesson, club or care (lib/bear/rre/signup-ai.ts), and for
 // which wording ("for"): asked once, and again only if the wording changes. Absent when the rules alone decided.
 signUp?:{is:boolean;activity:string|null;forWhom:string|null;for:string;at:string;model:string}|null;
 // What Bear found on the web for this job (lib/bear/research): only kept when real pages stand behind it.
 research?:import('../research/model.ts').Research|null;notes?:string|null;estimatedMinutes:number;cognitiveEffort:'low'|'medium'|'high';forPerson:string|null;isDemo:boolean;items?:ShoppingItem[];/** She said a broad thing is one job: Bear stops asking what's involved. */oneJob?:boolean|null;estimatedCents?:number|null;setupBy?:'bear'|'user';part?:{of:Id;index:number;total:number}|null;timing?:'time_sensitive'|'flexible';size?:'one_go'|'bigger';nudge?:{every:'week'|'fortnight'|'month'}|null;nudgeChoice?:'none'|'nudge'|'day'|null;buyWhen?:'now'|null;wishlist?:{since:ISODate;checkBackAt:ISODate|null}|null;load?:LoadGraph|null;order?:number;
 // Priority Engine state: "Not today" snoozes, how often it was put off, and the person's own say on importance.
 snoozedUntil?:ISODate|null;postpones?:number;importance?:Importance|null;
 // A routine's next round, made when the last one was ticked off, rests off her lists until this day (lib/bear/rhythm/rest.ts).
 restUntil?:ISODate|null;
 // The person accepted "I can take more of this": Bear brings it back in smaller steps.
 bearSupport?:'more'|null;
 // A school form the person gave Bear for this responsibility: where the original and the prepared copy are kept, and what Bear did
 // (field names and what each was for; never the values typed into the form).
 // Plain-language notes about what a newer notice changed (or disagreed about), shown on the task until the person says OK.
 changeNotes?:{at:string;text:string}[];
 preparedForm?:{originalKey:string;pdfKey:string;preparedAt:string;total:number;filled:string[];needsDecision:string[];needsDetail:{field:string;role:string}[];left:string[]};
 // The person's answer to "Is someone relying on you for this?" (null = Bear decide).
 reliance?:'yes'|'little'|'no'|null;
 // Who chose time-sensitive / no rush: the person's own choice is never overridden.
 timingBy?:'user'|'bear'|null;
 /** A due date Bear read from her own words after the task was filed (once only: if she clears it, it stays cleared). */
 dateFromWords?:ISODate|null;
 // Responsibility Engine: fields the person set themselves (never silently overwritten), and a change a
 // newer document proposes for one of them, waiting for the person's yes.
 confirmedFields?:string[];pendingUpdate?:{field:'dueAt';from:string|null;to:string|null;at:ISODateTime}|null;
 // How Bear sorted this when it was told (chat or voice): the person's words, what was stated and what Bear only proposed.
 // The traffic light itself is worked out fresh from the date each time it is shown, so it moves as the deadline nears.
 sorted?:{originalInput:string;via:'text'|'voice';secondaryDomains:AreaKey[];urgency:'red'|'amber'|'green'|null;deadlineSource:'stated'|'web'|null;window:string|null;windowBy:ISODate|null;suggestedStart:ISODate|null;nextAction:string|null;reason:string}|null;
 // The person's own call on the traffic light. It stands until the deadline itself arrives.
 light?:{level:'red'|'amber'|'green';at:ISODateTime}|null;
 // What Bear prepared when it read a document for this: drafts and steps for the person to use. Nothing in it has been sent.
 // Brain Dump Board (interrupted-lives redesign). All optional, so older tasks read as "in the Brain Dump, unsorted".
 // listId: the person's own list (null = Brain Dump inbox). rank: their order within that list. suggestion: Bear's quiet idea of a list.
 listId?:string|null;rank?:number;suggestion?:{listId:string;by:'bear'|'learned';ignored?:boolean}|null;dumpId?:Id|null;
 // alsoIn: other lists where the same task also shows (a call inside an event list also shows in Phone Calls). One task, one tick.
 alsoIn?:string[]|null;
 // The agent's durable state for this responsibility: facts it relied on, questions asked (at most three), the prepared draft,
 // handoffs to other apps and the evidence each produced. Absent on older tasks, which behave exactly as before.
 agent?:import('../agent/state.ts').AgentState|null;
 // Readiness the person (or a share) set: waiting on someone, or needs something first. Everything else is worked out.
 readiness?:'needs_info'|'waiting'|null;minutesBy?:'you'|null;
 // How Drop Bear understood what she said (lib/bear/understand): what it waits for, who could own it (never assumed accepted),
 // a date she wasn't sure of, a "probably", how often she has said it. Labels are the taxonomy's ids, never shown.
 understood?:{schema:'lbuit-1';labels:string[];condition:string|null;owner:{who:string;kind:'proposed'|'transfer'|'child'|'standing';scope?:'once'}|null;unsureDate:boolean;tentative:boolean;repeats?:number;
  /** Which kind of mental load it is (lib/bear/understand/load-type.ts), as read when she dropped it. */
  load?:import('../understand/load-type.ts').LoadType}|null;
 // A parcel or order waiting to be picked up: actionable (and worth a location prompt) only once it's confirmed ready.
 collection?:import('../places/errands.ts').Collection|null;
 // Reminders are her choice, and only for something with a deadline. When on, Bear picks the time from what it depends on and
 // what could go wrong (lib/bear/reminders/timing.ts) unless she chose one ('you'); she can snooze it or move the due date.
 remind?:{on:boolean;at:string|null;by:'bear'|'you';snoozedUntil:string|null;risk:'low'|'medium'|'high'|null;reasons:string[];reminderId:string|null;setAt:string}|null;
 // Set from Drop Bear's date button: comes round again when ticked off, and how many minutes ahead she wants reminding.
 repeat?:import('../services/when.ts').Repeat|null;early?:number|null;
 // Work in progress, saved as it is typed so an interruption loses nothing.
 progress?:{draft?:{to:string;subject:string;body:string}|null;notes?:string|null;steps?:{text:string;done:boolean}[]|null;nextAction?:string|null;savedAt:ISODateTime}|null;
 // Share Bear: this task was handed to someone (out) or came from someone (in).
 // Purchase Intelligence (lib/bear/purchase): what this responsibility might need, read silently after it was saved. Internal;
 // never shown. Her corrections inside it outrank Bear's reading.
 purchase?:import('../purchase/model.ts').PurchaseRecord|null;
 // Unified intelligence (lib/bear/intel), shadow mode: the pattern, policy decision, workflow and triggers Bear read for this
 // responsibility after it was saved. Internal; never shown and never acted on.
 intel?:import('../intel/shadow.ts').IntelReading|null;
 // Responsibility Resolution Engine: Bear's plan for this responsibility (outcome, ways to do it, deadlines, progress), and
 // the way she chose herself, which Bear never overrides.
 rre?:import('../rre/plan.ts').Plan|null;rreChoice?:string|null;
 // One-tap send: the plan as it was just before she sent Bear's draft, so "I didn't send it" can put it back (a few hours only).
 rreUndo?:{plan:import('../rre/plan.ts').Plan;at:string}|null;
 // Skip missed days: where a routine was before its missed days were skipped, so Undo can put it back (a few hours only).
 skipUndo?:{dueAt:string;dueTime:string|null;remind:Task['remind'];count:number;at:string}|null;
 // A routine started from onboarding's "What keeps coming round?" (lib/bear/understand/routines.ts): no day yet. Set aside
 // once she tells Drop Bear the detail, so it is never kept twice.
 routineStarter?:string|null;
 // Bear Rhythm: the confirmed routine this job is part of ("Saturday errands"), if she added it to one.
 routineId?:string|null;
 /** What she likes for a grocery thing: type and brand (lib/bear/lists/grocery-prefs.ts). */
 pref?:import('../lists/grocery-prefs.ts').GroceryPref|null;
 /** How a routine fits her week (days, time of day, school terms), from Bear Brain's Routines list. Absent on older rows. */
 routine?:import('../understand/routine-settings.ts').RoutineSettings|null;
 /** The answers given to "Bear, help me with this" (lib/bear/rre/brief.ts), so Bear never asks twice. Absent on older rows. */
 helpBrief?:{kind:import('../rre/brief.ts').BriefKind;answers:import('../rre/brief.ts').BriefAnswers;at:string}|null;
 /** When she last asked Bear to work on this job (Give it to Bear, Ask Bear for small steps). Absent on older rows. */
 bearAsked?:string|null;
 /** Which sub-list of its list it sits under (Gift ideas → "Peter"). Absent when the list has none. */
 subList?:string|null;
 sharedOut?:{shareId:Id;mode:'info'|'action'|'transfer';to:string;
  /** Their answer as last seen on her side (set when her board or Shared screen syncs). Missing on older rows. */
  status?:'invited'|'accepted'|'discussing'|'declined'|'done'}|null;
 // Share Bear by text: who has been asked to help, and where that stands (the details live in the delegation record).
 delegation?:{id:Id;to:string;status:import('../sharebear/core.ts').DStatus;at:string}|null;sharedIn?:{shareId:Id;mode:'info'|'action'|'transfer';from:string}|null;
 prepared?:{actionType:string;member:string|null;work:string;blocker:string|null;confidence:number;payload:{email:{to:string|null;subject:string;body:string}|null;sms:{to:string|null;body:string}|null;calendar_hold:{title:string;start:string;end:string|null;all_day:boolean;location:string|null}|null;shopping_list:string[]|null;steps:string[]|null}}|null}
export interface TaskDependency extends Owned{taskId:Id;dependsOnTaskId:Id}

// ---------- Bill ----------
export type BillStatus='watching'|'due_soon'|'paid'|'dropped'|'archived';
export interface Bill extends Owned{taskId:Id;projectId:Id;extractionId:Id|null;documentId:Id|null;status:BillStatus;billerKey:string|null;biller:string;category:BillCategory;amountCents:number;dueAt:ISODate|null;fields:BillFields;paidAt:ISODateTime|null;isDemo:boolean;recurringExpectationId:Id|null;previousBillId:Id|null}
export interface RecurringExpectation extends Owned{billerKey:string;biller:string;category:BillCategory;recurrence:Recurrence;status:'expecting'|'arrived'|'missing'|'cancelled';lastDueAt:ISODate;expectedFrom:ISODate;expectedTo:ISODate;typicalAmountCents:number|null;observedDueDates:ISODate[];lastBillId:Id}

// ---------- Reminder ----------
export type ReminderKind='planned'|'follow_up'|'deadline'|'nudge';
export type ReminderStatus='scheduled'|'delivered'|'actioned'|'snoozed'|'dismissed'|'cancelled';
export interface ReminderPlan{scheduledFor:ISODateTime;label:string;rationale:string;windowId:Id|null;score:number}
export interface Reminder extends Owned{taskId:Id;billId:Id|null;kind:ReminderKind;status:ReminderStatus;scheduledFor:ISODateTime;plan:ReminderPlan;followUpIfUnpaid:boolean;attempts:number;deliveredAt:ISODateTime|null;deliveredVia:('in_app'|'local'|'push')[];message:string}
export type ReminderAction='delivered'|'opened'|'snoozed'|'dismissed'|'helped'|'completed'|'not_important'|'rescheduled';
export interface ReminderInteraction extends Owned{reminderId:Id;action:ReminderAction;detail:string|null}

// ---------- Suggestion ----------
export const suggestionKinds=['expect_recurring','watch_annual','bill_increased','discount_available','add_related_areas','missing_expected','plan_not_helping','demo_bill'] as const;
export type SuggestionKind=typeof suggestionKinds[number];
export interface Suggestion extends Owned{kind:SuggestionKind;status:'open'|'accepted'|'rejected'|'expired';dedupeKey:string;title:string;body:string;actionLabel:string;payload:Record<string,unknown>}

// ---------- Completion, Win, Ledger ----------
export interface Completion extends Owned{taskId:Id;billId:Id|null;completedAt:ISODateTime;daysBeforeDue:number|null;method:string|null;
 // Snapshot from the Priority Engine at the moment it was done (for "pressure prevented").
 timing?:{latestSafe:ISODate|null;latestComfortable:ISODate|null;deadline:ISODate|null;bearSteps:number}|null;
 // How Bear knows it was done (Load Bear 2.0): confirmed by a document, by the person, or only inferred.
 evidence?:import('../coverage/types.ts').CompletionEvidence|null}
export type WinCategory='handled'|'money'|'time'|'me';
export interface Win extends Owned{completionId:Id;category:WinCategory;title:string;detail:string;amountCents:number|null;minutes:number|null;billId:Id|null;isDemo:boolean}
export type LedgerKind='wealth'|'health'|'happiness';
export type WealthReason='late_fee_avoided'|'early_discount_used'|'subscription_cancelled'|'better_price'|'discount_used'|'duplicate_charge';
export interface ValueLedgerEntry extends Owned{kind:LedgerKind;reason:WealthReason|'care_task'|'protected_time';label:string;amountCents:number|null;minutes:number|null;occurredAt:ISODateTime;sourceTaskId:Id|null;sourceBillId:Id|null;defensible:boolean;isDemo:boolean;source?:'user'}

// ---------- Behaviour ----------
export const behaviourTypes=['suggestion_accepted','suggestion_rejected','task_completed','reminder_delivered','reminder_opened','reminder_snoozed','reminder_dismissed','capture_created','capture_rejected','field_corrected','task_dropped','day_mode_set','rhythm_changed','assist_used','plan_accepted','plan_changed','pattern_unknown','load_action','priority_later','priority_importance','idea_response','coverage_merged','responsibility_op','research_signal','relief','proactive','memory','capacity','purchase','intel','rhythm'] as const;
export type BehaviourType=typeof behaviourTypes[number];
export interface BehaviourEvent extends Owned{type:BehaviourType;at:ISODateTime;hourLocal:number;weekday:Weekday;detail:Record<string,unknown>}

export interface PushSubscriptionRow extends Owned{endpoint:string;keys:{p256dh:string;auth:string};userAgent:string|null}

// ---------- Capacity (derived) ----------
export interface CapacityWindow{id:Id;start:ISODateTime;end:ISODateTime;label:string;time:number;cognitive:number;physical:number;emotionalLoad:number;routineFit:number;history:number;score:number;protected:boolean}
