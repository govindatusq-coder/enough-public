// RRE part 5: what "Give it to Bear" actually produces. Bear prepares (level 1) and coordinates with its own calendar and
// reminders (level 2). It never buys, sends, books or submits anything: there is no integration that could, and it never
// pretends there is. Every prepared item says plainly what she still does herself.
import type {Bill,Task} from '../domain/types.ts';
import {formatAU} from '../domain/dates.ts';
import {helpFor} from '../board/help.ts';
import {currentStep,selectedPath,type Plan,type Prepared} from './plan.ts';
import {handable,withA} from './model.ts';

const enc=encodeURIComponent;
export function prepareFor(p:Plan,task:Task,bill:Bill|null,ctx:{name:string;family:{name:string;relation:string}[];giftIdeas?:Record<string,string[]>|null;said?:string|null},now:Date):Prepared{
 const at=now.toISOString();const path=selectedPath(p);const item=p.item||task.title;const due=p.deadlines.outcome;
 const byDay=due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}`:null;
 if(p.kind==='acquire'&&path.method==='online')return {kind:'shopping',title:`Where to order ${withA(item)}`,at,
  lines:[`What: ${withA(item)}${p.people[0]?` for ${p.people[0]}`:''}`,byDay?`Needed by: ${byDay}`:'No date given',`Delivery: pick an option that arrives${byDay?` before ${byDay}`:' in time'}.`],
  links:[{label:`Search shops for “${item}”`,url:`https://www.google.com/search?tbm=shop&q=${enc(item+' Australia')}`}],
  note:'Bear can’t see live stock, prices or delivery dates, and it doesn’t buy anything. Check the delivery date at checkout, then tell Bear once it’s ordered.'};
 if(p.kind==='acquire'&&path.method==='in_person')return {kind:'note',title:'Shopping note',at,lines:[`□ ${item}${p.people[0]?` (for ${p.people[0]})`:''}${byDay?`, before ${byDay}`:''}`],links:[],note:'Pick it up on a trip you’re already making.'};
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
 if(step&&(step.id==='starter'||step.id==='ask-draft'))return starterPlan(p,task,step.id==='ask-draft',ctx.name,at,ctx.said||'');
 // Everything else uses the drafts, call notes and steps Bear already prepares on its work page.
 const h=helpFor(task,bill,ctx.name);
 if(!h)return {kind:'steps',title:'Steps',at,lines:path.steps.filter(s=>s.who==='you').map(s=>s.text),links:[],note:'Nothing for Bear to prepare here; these are the steps.'};
 if(h.bill)return {kind:'bill',title:'Payment details',at,lines:[h.bill.amount?`Amount: ${h.bill.amount}`:'Amount not read yet',h.bill.dueAt?`Due: ${formatAU(h.bill.dueAt,'short')}`:''].filter(Boolean),links:[{label:'Open the bill',url:h.bill.href}],note:'Pay through your bank or the biller’s site. Bear can’t pay for you.'};
 if(h.formHref)return {kind:'form',title:'The prepared form',at,lines:['Bear has filled in what it knows.'],links:[{label:'Check the form',url:h.formHref}],note:'You check, sign and send it.'};
 if(h.draft)return {kind:'draft',title:h.label,at,lines:[],links:[],draft:h.draft,note:'Send it from your own Mail or Messages. Bear never sends anything.'};
 if(h.points)return {kind:'call',title:'Call notes',at,lines:h.points,links:h.searchFor?[{label:'Find their number',url:`https://www.google.com/search?q=${enc(h.searchFor)}`}]:[],note:'Bear can’t make calls. Most businesses answer weekdays, about 9 to 5.'};
 return {kind:'steps',title:'Small steps',at,lines:h.steps||[],links:[],note:'Tick them off on the work page as you go.'};
}

// What she said about money and errands, kept with the plan ("Budget around A$45", "please avoid extra errands").
const budgetIn=(t:string)=>/(?:\b(?:A|AU|C|CA|US|NZ)\$|\$)\s?\d+(?:\.\d{2})?/i.exec(t)?.[0].replace(/\s+/g,'')||null;
const fewerTrips=(t:string)=>/\b(avoid (?:extra|any) (?:errands|trips)|no extra (?:errands|trips)|without (?:a|another) trip|don[’']?t want to go out)\b/i.test(t);
function starterPlan(p:Plan,task:Task,askOnly:boolean,name:string,at:string,message:string):Prepared{
 const said=`${task.title} ${task.sorted?.originalInput||''} ${message}`;const budget=budgetIn(said);
 const due=p.deadlines.outcome;const when=due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}${task.dueTime?` at ${task.dueTime}`:''}`:null;
 const what=task.title.charAt(0).toLowerCase()+task.title.slice(1);const share=handable(task.title);
 const body=`Hi! Could you take care of ${what}${when?` by ${when}`:''}?${budget?` There’s up to ${budget} for it.`:''} Let me know if you can. Thanks!${name?` ${name}`:''}`;
 if(askOnly)return {kind:'draft',title:'A message asking someone to do it',at,lines:[],links:[],draft:{to:'',subject:'',body},note:'Send it from your own phone. Bear never sends messages. If they can’t, it comes back to you unchanged.'};
 const lines=[`Goal: ${p.outcome}`,
  'Check first: what you already have at home, and whether anyone has already done it',
  share?'Who could take it: someone at home might. A message is ready below if you’d like to hand it on':'This one’s yours. Bear keeps track of it for you',
  budget?`Budget: up to ${budget}`:'',fewerTrips(said)?'Keep trips to a minimum: use what’s at home, or order online':'',when?`Done by: ${when}`:''].filter(Boolean);
 return {kind:share?'draft':'steps',title:share?'Starter plan, and a message to hand it on':'Starter plan',at,lines,links:[],draft:share?{to:'',subject:'',body}:null,
  note:'Bear hasn’t checked what’s at home, anyone’s calendar or any prices. Use the plan yourself, or send the message from your own phone. Bear never sends anything.'};
}
