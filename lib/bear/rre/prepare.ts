// RRE part 5: what "Give it to Bear" actually produces. Bear prepares (level 1) and coordinates with its own calendar and
// reminders (level 2). It never buys, sends, books or submits anything: there is no integration that could, and it never
// pretends there is. Every prepared item says plainly what she still does herself.
import type {Bill,Task} from '../domain/types.ts';
import {formatAU} from '../domain/dates.ts';
import {helpFor} from '../board/help.ts';
import {currentStep,selectedPath,type Plan,type Prepared} from './plan.ts';
import {handable,withA} from './model.ts';

const enc=encodeURIComponent;
export function prepareFor(p:Plan,task:Task,bill:Bill|null,ctx:{name:string;family:{name:string;relation:string}[];giftIdeas?:Record<string,string[]>|null;said?:string|null;today?:string|null},now:Date):Prepared{
 const at=now.toISOString();const path=selectedPath(p);const item=p.item||task.title;const due=p.deadlines.outcome;
 const byDay=due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}`:null;
 if(p.kind==='acquire'&&path.method==='online')return {kind:'shopping',title:`Where to order ${withA(item)}`,at,
  lines:[`What: ${withA(item)}${p.people[0]?` for ${p.people[0]}`:''}`,byDay?`Needed by: ${byDay}`:'No date given',`Delivery: pick an option that arrives${byDay?` before ${byDay}`:' in time'}.`],
  links:[{label:`Search shops for “${item}”`,url:`https://www.google.com/search?tbm=shop&q=${enc(item+' Australia')}`}],
  note:'Bear can’t see live stock, prices or delivery dates, and it doesn’t buy anything. Check the delivery date at checkout, then tell Bear once it’s ordered.'};
 if(p.kind==='acquire'&&path.method==='in_person'){const budget=budgetIn(`${task.title} ${ctx.said||''}`);
  return {kind:'shopping',title:'Shopping note',at,lines:[`□ ${item}${p.people[0]?` (for ${p.people[0]})`:''}${byDay?`, before ${byDay}`:''}`,'Check first: whether there’s one at home already',budget?`Budget: up to ${budget}`:''].filter(Boolean),links:[],note:'Pick it up on a trip you’re already making. Bear hasn’t checked stock or prices.'};}
 if(p.kind==='acquire'&&path.method==='borrow'){const body=`Hi! Do you happen to have ${withA(item)}${p.people[0]?` ${p.people[0]} could borrow`:' I could borrow'}${byDay?` for ${formatAU(due,'weekday')}`:''}? Thank you!${ctx.name?` ${ctx.name}`:''}`;
  return {kind:'draft',title:'A message asking to borrow it',at,lines:[],links:[],draft:{to:'',subject:'',body},note:'Send it from your own phone. Bear never sends messages.'};}
 if(p.kind==='gifts'){
  const people=ctx.family.length?ctx.family:[];const ideas=ctx.giftIdeas||{};
  const lines=people.length?people.map(f=>`${f.name}: ${(ideas[f.name]||[]).join(', ')||'(add a few ideas)'}`):['Who are you buying for? Add each person with an idea or two.'];
  return {kind:'shortlist',title:'Christmas gift shortlist',at,lines:[...lines,byDay?`Aim to have everything by: ${byDay}`:''].filter(Boolean),links:[],
   note:ctx.giftIdeas?'These are ideas only. Bear hasn’t checked prices or stock and won’t buy anything.':'Bear only knows the family details you’ve given it. Add or change anyone.'};
 }
 // A generic job: a starter plan (check first, what's needed, the budget, the time) and, if someone else could do it, a
 // message to hand it on. Ask someone: just the message.
 const step=currentStep(p);
 if(step&&(step.id==='starter'||step.id==='ask-draft'))return starterPlan(p,task,step.id==='ask-draft',ctx.name,at,ctx.said||'',ctx.today||null);
 // Everything else uses the drafts, call notes and steps Bear already prepares on its work page.
 const h=helpFor(task,bill,ctx.name);
 // A bill or form Bear hasn't seen: a checklist of what to have ready, instead of bare steps.
 const checklist=()=>p.kind==='bill'?billChecklist(p,task,ctx.said||'',at):p.kind==='form'?formChecklist(p,task,at):p.kind==='appointment'&&path.method==='phone'?bookingNotes(p,task,at):null;
 if(!h)return checklist()||{kind:'steps',title:'Steps',at,lines:path.steps.filter(s=>s.who==='you').map(s=>s.text),links:[],note:'Nothing for Bear to prepare here; these are the steps.'};
 if(h.bill)return {kind:'bill',title:'Payment details',at,lines:[h.bill.amount?`Amount: ${h.bill.amount}`:'Amount not read yet',h.bill.dueAt?`Due: ${formatAU(h.bill.dueAt,'short')}`:''].filter(Boolean),links:[{label:'Open the bill',url:h.bill.href}],note:'Pay through your bank or the biller’s site. Bear can’t pay for you.'};
 if(h.formHref)return {kind:'form',title:'The prepared form',at,lines:['Bear has filled in what it knows.'],links:[{label:'Check the form',url:h.formHref}],note:'You check, sign and send it.'};
 if(h.draft)return {kind:'draft',title:h.label,at,lines:[],links:[],draft:h.draft,note:'Send it from your own Mail or Messages. Bear never sends anything.'};
 if(h.points)return {kind:'call',title:'Call notes',at,lines:h.points,links:h.searchFor?[{label:'Find their number',url:`https://www.google.com/search?q=${enc(h.searchFor)}`}]:[],note:h.searchFor?'Bear can’t make calls. Most businesses answer weekdays, about 9 to 5.':'Bear can’t make calls.'};
 return checklist()||{kind:'steps',title:'Small steps',at,lines:h.steps||[],links:[],note:'Tick them off on the work page as you go.'};
}

const whenOf=(p:Plan,task:Task)=>{const due=p.deadlines.outcome;return due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}${task.dueTime?` at ${task.dueTime}`:''}`:null;};
// The day to start, when it's earlier than the deadline and not already past.
const startBy=(p:Plan,today:string|null)=>{const a=p.deadlines.action,o=p.deadlines.outcome;return a&&o&&a<o&&(!today||a>=today)?(a===today?'today':`${formatAU(a,'weekday')} ${formatAU(a,'short')}`):null;};
function billChecklist(p:Plan,task:Task,said:string,at:string):Prepared{
 const amount=budgetIn(`${task.title} ${task.sorted?.originalInput||''} ${said}`);const when=whenOf(p,task);
 const lines=[`What: ${task.title}`,'Check first: whether it’s already paid or on direct debit',
  amount?`You mentioned ${amount}: check it against the bill`:'Amount: on the latest bill or in the account',
  'Have ready: the biller code and reference number (or account details) from the bill',
  when?`Due: ${when}`:'',p.deadlines.action&&p.deadlines.outcome&&p.deadlines.action<p.deadlines.outcome?`Pay by: ${formatAU(p.deadlines.action,'weekday')} ${formatAU(p.deadlines.action,'short')}, as transfers can take 1–2 business days`:''].filter(Boolean);
 return {kind:'bill',title:'Payment checklist',at,lines,links:[],note:'Bear hasn’t seen the bill and can’t pay for you. Snap or forward the bill and Bear reads the amount and due date.'};
}
const FORM_NEEDS:[RegExp,string][]=[
 [/\b(sport|swim|music|tutor|lessons?|club|camp)/i,'the child’s name and date of birth, medical or allergy notes, an emergency contact and payment'],
 [/\b(microchip|pets?\b|dogs?\b|cats?\b|council)/i,'the microchip or registration number, and your current address and phone'],
 [/\b(insurance|policy|claim|reimburse|fsa|hsa)/i,'the policy or member number, receipts or invoices, and bank details for any refund'],
 [/\b(rego|licen[cs]e|vehicle|car\b|tolls?\b)/i,'the registration or licence number, the vehicle details and a payment card'],
 [/\b(passport|birth certificate|visa|documents?)\b/i,'current document numbers and expiry dates, ID, and photos if needed'],
 [/\b(school|permission|excursion|newsletter|slip|class)/i,'the child’s name and class, the date of the event, and a parent’s signature'],
];
// Booking by phone: who to ring, what to ask, what to have ready, for the kind of place it is (a car service is not a clinic).
const BOOKERS:{re:RegExp;who:string;search:string;ask:string;ready:string;hours:string}[]=[
 {re:/\b(vet|pet|dog|cat|puppy|kitten)s?\b/i,who:'the vet',search:'vet near me',ask:'the next time that fits, how long it takes, the cost, and anything to bring',ready:'your pet’s name and vaccination record',hours:'Most vets answer weekdays, about 8 to 6.'},
 {re:/\b(car|ute|van|vehicle|tyres?|rego inspection|pink slip|roadworthy|mechanic|logbook)\b/i,who:'the mechanic',search:'car service near me',ask:'the next time that fits, how long they’ll need the car, the cost, and whether there’s a loan car or a lift',ready:'the rego number, the make and model, roughly how many kilometres, and anything that’s been playing up',hours:'Most workshops answer weekdays, about 8 to 5.'},
 {re:/\b(plumber|electrician|sparky|handyman|builder|gardener|cleaner|pest|locksmith|tradie|roofer|painter)\b/i,who:'the tradie',search:'',ask:'when they can come, roughly what it will cost, and whether there’s a call-out fee',ready:'your address, what’s wrong, and photos if you have them',hours:'Most tradies answer early, from about 7.'},
 {re:/\b(hair|haircut|barber|nails?|brows?|lashes|massage|facial)\b/i,who:'the salon',search:'',ask:'the next time that fits, how long it takes and the cost',ready:'what you’d like done',hours:'Most salons answer during opening hours, often Tuesday to Saturday.'},
 {re:/\b(dent\w*|optom\w*|eyes?|gp|doctor|physio|paediatric\w*|pediatric\w*|check-?ups?|vaccinat\w*|immunis\w*|blood test|specialist|clinic|chemist|pharmac\w*|psycholog\w*|counsell\w*)\b/i,who:'',search:'',ask:'the next time that fits, how long it takes, the cost, and anything to bring',ready:'your Medicare or health fund card, and the names and dates of birth of anyone being booked',hours:'Most clinics answer weekdays, about 9 to 5.'},
];
function bookingNotes(p:Plan,task:Task,at:string):Prepared{
 const t=task.title;const when=whenOf(p,task);
 const b=BOOKERS.find(x=>x.re.test(t));
 const health=b&&!b.who?/dent/i.test(t)?'the dentist':/optom|eye/i.test(t)?'the optometrist':/physio/i.test(t)?'the physio':'the GP or clinic':null;
 const who=health||b?.who||'them';
 const lines=[`Ring ${who} to book: ${t}`,'Check first: whether one is already booked, and the times that suit you',
  `Ask: ${b?.ask||'the next time that fits, how long it takes, the cost, and anything to bring'}`,
  `Have ready: ${b?.ready||'your name and phone number, and the times that suit you'}`,
  when?`Book by: ${when}`:''].filter(Boolean);
 // Only a search Bear can phrase honestly: never "them near me".
 const q=b?.search||(who!=='them'?`${who.replace(/^the /,'')} near me`:'');
 return {kind:'call',title:'Booking call notes',at,lines,links:q?[{label:'Find their number',url:`https://www.google.com/search?q=${enc(q)}`}]:[],
  note:`Bear can’t make calls or book for you, so nothing is booked yet. ${b?.hours||'Most places answer weekdays, about 9 to 5.'} Add the time to Bear’s calendar once it’s booked.`};
}
function formChecklist(p:Plan,task:Task,at:string):Prepared{
 const t=`${task.title} ${task.sorted?.originalInput||''}`;const needs=FORM_NEEDS.find(([r])=>r.test(t))?.[1]||'your name, address and contact details, any reference number, and payment if there’s a fee';
 const kids=p.people.length>0||/\b(kids?|child|children|son|daughter|school|swim(ming)?|sports?|tutor(ing)?|class|excursion)\b/i.test(t);const when=whenOf(p,task);
 const lines=[`What: ${task.title}`,'Check first: whether it’s already been done, sent or renewed',`Have ready: ${needs}`,
  `Who signs: ${kids?'you, or another parent or guardian':'you'}`,when?`Due: ${when}`:''].filter(Boolean);
 return {kind:'form',title:'Form checklist',at,lines,links:[],note:'Bear hasn’t seen the form. Snap or forward it and Bear fills in what it knows; you check, sign and send it.'};
}

// What she said about money and errands, kept with the plan ("Budget around A$45", "please avoid extra errands").
const budgetIn=(t:string)=>/(?:\b(?:A|AU|C|CA|US|NZ)\$|\$)\s?\d+(?:\.\d{2})?/i.exec(t)?.[0].replace(/\s+/g,'')||null;
const fewerTrips=(t:string)=>/\b(avoid (?:extra|any) (?:errands|trips)|no extra (?:errands|trips)|without (?:a|another) trip|don[’']?t want to go out)\b/i.test(t);
function starterPlan(p:Plan,task:Task,askOnly:boolean,name:string,at:string,message:string,today:string|null):Prepared{
 const said=`${task.title} ${task.sorted?.originalInput||''} ${message}`;const budget=budgetIn(said);
 const due=p.deadlines.outcome;const when=due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}${task.dueTime?` at ${task.dueTime}`:''}`:null;
 const what=task.title.charAt(0).toLowerCase()+task.title.slice(1);const share=handable(task.title);
 const body=`Hi! Could you take care of ${what}${when?` by ${when}`:''}?${budget?` There’s up to ${budget} for it.`:''} Let me know if you can. Thanks!${name?` ${name}`:''}`;
 if(askOnly)return {kind:'draft',title:'A message asking someone to do it',at,lines:[],links:[],draft:{to:'',subject:'',body},note:'Send it from your own phone. Bear never sends messages. If they can’t, it comes back to you unchanged.'};
 const lines=[`Goal: ${p.outcome}`,
  'Check first: what you already have at home, and whether anyone has already done it',
  share?'Who could take it: someone at home might. A message is ready below if you’d like to hand it on':'This one’s yours. Bear keeps track of it for you',
  budget?`Budget: up to ${budget}`:'',fewerTrips(said)?'Keep trips to a minimum: use what’s at home, or order online':'',
  startBy(p,today)?`Start by: ${startBy(p,today)}, so there’s time to sort anything missing`:'',when?`Done by: ${when}`:''].filter(Boolean);
 return {kind:share?'draft':'steps',title:share?'Starter plan, and a message to hand it on':'Starter plan',at,lines,links:[],draft:share?{to:'',subject:'',body}:null,
  note:'Bear hasn’t checked what’s at home, anyone’s calendar or any prices. Use the plan yourself, or send the message from your own phone. Bear never sends anything.'};
}
