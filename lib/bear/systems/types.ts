// Bear Systems: the hidden intelligence layer. 144 numbered systems (001–144) that Bear quietly matches what she drops against,
// so it can offer one useful thing at the right moment and build a system up a little at a time. They are never shown as a
// catalogue and never created as lists in bulk: a system only becomes something she can see when she says yes to it.
//
// A system is not an obligation. Its kind says how it behaves:
//  collection     things worth keeping (gift ideas, books to read): kept, never turned into to-dos
//  replenishment  things that run out (staples, pet food): remembered so a shop can be pre-filled, never a to-do on its own
//  routine        a rhythm (weekly reset, Sunday preparation): a short checklist used when the time comes
//  anticipation   a date or season coming (birthdays, renewals, school holidays): prepared ahead of time
//  responsibility a role that needs keeping track of (car servicing, school forms, waiting on others)

export type SystemKind='collection'|'replenishment'|'routine'|'anticipation'|'responsibility';

// Onboarding screen 1: what she'd like help with.
export const CATEGORIES=[
 {key:'meals',label:'Meals & lunchboxes'},{key:'groceries',label:'Groceries & supplies'},{key:'celebrations',label:'Birthdays & celebrations'},
 {key:'school',label:'Children & school'},{key:'home',label:'Home & cleaning'},{key:'health',label:'Health & appointments'},
 {key:'bills',label:'Bills & renewals'},{key:'planning',label:'Weekly planning'},{key:'cars',label:'Cars & maintenance'},
 {key:'travel',label:'Travel & holidays'},{key:'sharing',label:'Sharing the load'},{key:'me',label:'Time for myself'},
] as const;
export type CategoryKey=typeof CATEGORIES[number]['key'];
// Onboarding screen 2: who's at home.
export const HOUSEHOLD=[
 {key:'solo',label:'Just me'},{key:'partner',label:'Partner'},{key:'baby',label:'Baby or toddler'},{key:'preschool',label:'Preschool children'},
 {key:'primary',label:'Primary school children'},{key:'teen',label:'Teenagers'},{key:'adult_kids',label:'Adult children'},
 {key:'carer',label:'Other caring responsibilities'},{key:'pets',label:'Pets'},
] as const;
export type HouseholdKey=typeof HOUSEHOLD[number]['key'];
// Onboarding screen 3: her usual week.
export const WEEKS=[
 {key:'mon_fri',label:'Monday–Friday'},{key:'part_time',label:'Part-time'},{key:'shifts',label:'Shift work'},
 {key:'flexible',label:'Flexible or irregular'},{key:'varies',label:'Every week is different'},
] as const;
export type WeekKey=typeof WEEKS[number]['key'];
// Onboarding screen 4: when help is welcome.
export const WINDOWS=[
 {key:'morning',label:'Morning'},{key:'lunch',label:'Lunchtime'},{key:'afternoon',label:'Afternoon'},{key:'evening',label:'Evening'},{key:'weekend',label:'Weekend'},
] as const;
export type WindowKey=typeof WINDOWS[number]['key'];

// Who a system is for. A system that needs children is never offered to someone who told Bear there are none.
export type Need='children'|'school'|'young'|'pets'|'partner'|'carer'|'work';

export type GroupKey='food'|'family'|'planning'|'children'|'travel'|'home'|'money'|'health'|'work'|'shared'|'life';

// When a system becomes relevant. Each is a plain description Bear's rules use (Phase 2 acts on them; Phase 1 records them).
export interface Triggers{time?:string;day?:string;year?:string;location?:string;event?:string;behaviour?:string}

// What saying yes does: keep items on the system; file the task that prompted it into the system's list; or make the chosen
// items a short checklist (to-dos) for this occasion, while remembering them for next time.
export type SystemUse='keep'|'file'|'checklist';

// The one question that adds the most, asked in the building sheet (and only there).
export interface Question{id:string;text:string;kind:'date'|'yesno'|'text'|'choice';options?:string[];fact?:string}

// What an author writes for one system. Anything left out comes from the group's defaults (see groups.ts).
export interface SystemSeed{
 id:string;name:string;kind:SystemKind;cats:CategoryKey[];needs?:Need[];
 purpose:string;            // what it is for
 removes:string;            // the thinking it takes off her
 examples:string[];         // things she might drop that point to it
 words:string[];            // matching phrases, lower case; "!" first = strong (counts double); "*" last = any ending
 items:string[];            // default template items (offered, never assumed)
 ask:Question[];            // clarifying questions, most valuable first
 offer:string;              // the suggestion line ("Would you like me to remember your usual groceries?")
 build:string;              // the button ("Build my staples list")
 title:string;              // what it's called once built ("Your usual groceries"); {person} for one person's
 save?:string;              // the sheet's save button ("Save my staples")
 person?:boolean;           // kept per person (Emma's gift ideas)
 use?:SystemUse;
 connects:string[];         // related system ids
 contexts?:string[];        // list catalogue contexts (lists/catalogue.json `ctx`) that mean the same kind of thing
 domain?:string;            // adaptive/attributes.ts domain
 pack?:'school'|'bills'|'car'|'home'|'family'|'health';  // Coverage Pack it belongs to, if any
 minimum?:string[];personalise?:string[];triggers?:Triggers;safe?:string[];prohibited?:string[];prep?:string;
 can?:string[];notify?:string[];suppress?:string[];learns?:string[];
}
export interface GroupDefaults{
 key:GroupKey;name:string;domain:string;pack?:SystemSeed['pack'];contexts:string[];
 minimum:string[];personalise:string[];triggers:Triggers;safe:string[];prohibited:string[];prep:string;can:string[];
 notify:string[];suppress:string[];learns:string[];
}
// A system with every field filled in (its own, else its group's).
export interface BearSystem extends Required<Omit<SystemSeed,'pack'|'needs'|'save'>>{
 group:GroupKey;key:string;needs:Need[];pack:SystemSeed['pack']|null;save:string;
}

// ---------- What Bear keeps (on her profile; private to her) ----------
// How sure Bear is of something. Only "confirmed" and "observed" are ever acted on; "inferred" is only ever asked about;
// "default" is a template suggestion she hasn't chosen.
export type Level='confirmed'|'observed'|'inferred'|'default';
export type Source='answer'|'said'|'task'|'template';
// Proactive Help: on/off and the four onboarding answers (each null until answered; skipping leaves it null).
export interface ProactivePrefs{
 on:boolean;categories?:CategoryKey[]|null;household?:HouseholdKey[]|null;week?:WeekKey|null;windows?:WindowKey[]|null;
 answeredAt?:string|null;
 streak?:number;pausedUntil?:string|null;today?:{date:string;n:number}|null;   // suggestion pacing
 // How often Proactive Help may send a notification: about once a day at most (default), a couple a week, or never (Bear Helps
 // still shows what's ready).
 notify?:'daily'|'fewer'|'none'|null;
 // Look at her Outlook calendar (when connected) for events worth preparing for. On unless she turns it off.
 calendar?:boolean|null;
}
// Where she is with Proactive Help (spec section 18), worked out from her answers, never a campaign schedule.
export type Engagement='new'|'first'|'returning'|'established'|'low'|'dormant';
export interface KeptItem{text:string;level:Level;source:Source;at:string}
// A system she said yes to. Keyed by system id, or "id:person" for one person's (013:emma).
export interface SystemInstance{
 id:string;person:string|null;title:string;listId:string|null;place?:string|null;
 items:KeptItem[];answers:Record<string,{value:string;level:Level;source:Source;at:string}>;
 from:string[];createdAt:string;updatedAt:string;
}
export interface SystemHint{shown:number;dismissed:number;accepted:number;last:string|null;until:string|null;weight?:number}
// Something Bear knows about her life (Emma's birthday, swimming on Tuesdays), with where it came from.
export interface Fact{subject:string|null;key:string;value:string;level:Level;source:Source;system:string|null;at:string}

// ---------- Phase 2: opportunities (candidate moments to help; never an automatic schedule) ----------
// What Bear can do with a candidate: prepare it silently, offer to help, deliver something prepared, ask one essential
// question, wait for a better moment, or say nothing.
export type Outcome='prepare'|'offer'|'deliver'|'clarify'|'defer'|'suppress';
export type Cycle='daily'|'weekly'|'monthly'|'seasonal'|'event';
// The four knowledge levels in the spec's terms: general (true of most households), contextual (the season plus what she
// picked), personal (her own past choices), confirmed (she told Bear). Wording never claims more than its level allows.
export type Knowledge='general'|'contextual'|'personal'|'confirmed';
export interface Prepared{kind:'ideas'|'checklist'|'plan'|'gifts'|'dates';heading:string;items:string[];note?:string|null;
 // Where researched ideas came from: only pages the web search really returned.
 links?:{label:string;url:string}[]|null}
export interface Opportunity{
 id:string;systemId:string;cycle:Cycle;knowledge:Knowledge;date:string;   // the day it is for (her local date)
 slots:WindowKey[];                  // windows it suits, best first
 title:string;body:string;           // notification wording (prepared > offer > reminder)
 prepared:Prepared|null;             // what is actually ready (never claimed when it isn't)
 outcome:Outcome;value:number;       // how much thinking it removes, 0–1
 actions:OppAction[];
 task?:{title:string;due:string}|null;   // the to-do it can become, only if she says yes
 // A few words from her first (who's still on the Christmas list): each becomes `item` with {x} filled in, once she says yes.
 capture?:{label:string;placeholder:string;item:string}|null;
 person?:string|null;                // whose it is (Emma’s camp), when the system is per person
 requested?:boolean;                 // she asked for this (gift ideas by tomorrow): not an unsolicited notification
}
// Something she asked Bear to get ready ("find a few ideas for each"), and the day it will be ready.
export interface PrepRequest{id:string;kind:'gifts';systemId:string;names:string[];at:string;ready:string;
 // Ideas found on the web, by who each person is to her (teacher, Mum, a child): names are never sent. tried = the day it was
 // last attempted (once a day at most); absent research means the common starting points are shown instead.
 research?:{at:string;byWho:Record<string,{idea:string;why:string;source:{title:string;url:string}|null}[]>}|null;tried?:string|null}
// An Outlook event worth preparing for (camp, a trip, a party), read when she connected Outlook. Only events Bear's own rules
// match to a checklist are kept, with the title and day, nothing else.
export interface CalendarMoment{id:string;title:string;date:string}
export type OppAction='show'|'sort'|'done'|'later'|'irrelevant'|'remember'|'more'|'less'|'prepare';
export type OppState='offered'|'opened'|'accepted'|'done'|'later'|'irrelevant'|'ignored';
export interface OppRecord{state:OppState;at:string;n?:number;sent?:string;prev?:{state:OppState;at:string;n?:number;sent?:string}}
