// RRE part 5: what "Give it to Bear" actually produces. Bear prepares (level 1) and coordinates with its own calendar and
// reminders (level 2). It never buys, sends, books or submits anything: there is no integration that could, and it never
// pretends there is. Every prepared item says plainly what she still does herself.
import type {Bill,Task} from '../domain/types.ts';
import {formatAU} from '../domain/dates.ts';
import {helpFor} from '../board/help.ts';
import {currentStep,selectedPath,type Plan,type Prepared} from './plan.ts';
import {handable,withA} from './model.ts';

// Only what's specific to this job: a draft ready to send, a bill or form Bear has actually read, gift ideas for her family.
// No generic checklists, call scripts, shopping searches or step lists: when Bear has nothing specific, it prepares nothing,
// and what it found on the web (lib/bear/research) is shown instead.
export function prepareFor(p:Plan,task:Task,bill:Bill|null,ctx:{name:string;family:{name:string;relation:string}[];giftIdeas?:Record<string,string[]>|null;listIdeas?:{title:string;ideas:string[]}|null;said?:string|null;today?:string|null},now:Date):Prepared|null{
 const at=now.toISOString();const path=selectedPath(p);const item=p.item||task.title;const due=p.deadlines.outcome;
 if(p.kind==='acquire'&&path.method==='borrow'){const body=`Hi! Do you happen to have ${withA(item)}${p.people[0]?` ${p.people[0]} could borrow`:' I could borrow'}${due?` for ${formatAU(due,'weekday')}`:''}? Thank you!${ctx.name?` ${ctx.name}`:''}`;
  return {kind:'draft',title:'A message asking to borrow it',at,lines:[],links:[],draft:{to:'',subject:'',body},note:'Send it from your own phone. Bear never sends messages.'};}
 if(p.kind==='acquire')return null;
 if(p.kind==='gifts'){
  // A gift for one person ("wife's birthday", "Ava's birthday"): only them. Christmas or no one named: the whole family.
  const said=`${task.title} ${ctx.said||''}`;const xmas=/\b(christmas|xmas)\b/i.test(said);
  const named=ctx.family.filter(f=>new RegExp(`\\b${f.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(said)||f.relation==='partner'&&/\b(wife|husband|partner|hubby|fianc[eé]e?|boyfriend|girlfriend)\b/i.test(said));
  const people=!xmas&&named.length?named:ctx.family;const ideas=ctx.giftIdeas||{};
  // Her own ideas list for this occasion comes first: what she's jotted down, and where to add more.
  const mine=ctx.listIdeas;
  if(mine)return {kind:'shortlist',title:xmas?'Christmas gift shortlist':'Gift shortlist',at,lines:[...(mine.ideas.length?mine.ideas:[`Nothing on “${mine.title}” yet. Add ideas there as they come to you.`]),due?`Aim to have it by: ${formatAU(due,'weekday')} ${formatAU(due,'short')}`:''].filter(Boolean),
   links:[{label:`Open “${mine.title.slice(0,32)}”`,url:'/bear/brain'}],note:`From your “${mine.title}” list. Bear won’t buy anything.`};
  if(!people.length)return null;
  return {kind:'shortlist',title:xmas?'Christmas gift shortlist':'Gift shortlist',at,lines:[...people.map(f=>`${f.name}: ${(ideas[f.name]||[]).join(', ')||'no ideas yet'}`),due?`Aim to have everything by: ${formatAU(due,'weekday')} ${formatAU(due,'short')}`:''].filter(Boolean),links:[],
   note:ctx.giftIdeas?'These are ideas only. Bear hasn’t checked prices or stock and won’t buy anything.':'Bear only knows the family details you’ve given it. Add or change anyone.'};
 }
 const step=currentStep(p);
 if(step&&(step.id==='starter'||step.id==='ask-draft'))return handOn(p,task,step.id==='ask-draft',ctx.name,at,ctx.said||'');
 const h=helpFor(task,bill,ctx.name);
 if(h?.bill)return {kind:'bill',title:'Payment details',at,lines:[h.bill.amount?`Amount: ${h.bill.amount}`:'Amount not read yet',h.bill.dueAt?`Due: ${formatAU(h.bill.dueAt,'short')}`:''].filter(Boolean),links:[{label:'Open the bill',url:h.bill.href}],note:'Pay through your bank or the biller’s site. Bear can’t pay for you.'};
 if(h?.formHref)return {kind:'form',title:'The prepared form',at,lines:['Bear has filled in what it knows.'],links:[{label:'Check the form',url:h.formHref}],note:'You check, sign and send it.'};
 // A draft she can send as it is. A "[what you need to say]" placeholder is not one.
 if(h?.draft&&!/\[[^\]]+\]/.test(h.draft.body))return {kind:'draft',title:h.label,at,lines:[],links:[],draft:h.draft,note:'Send it from your own Mail or Messages. Bear never sends anything.'};
 return null;
}

// What she said about money and errands, kept with the plan ("Budget around A$45", "please avoid extra errands").
const budgetIn=(t:string)=>/(?:\b(?:A|AU|C|CA|US|NZ)\$|\$)\s?\d+(?:\.\d{2})?/i.exec(t)?.[0].replace(/\s+/g,'')||null;

// Handing it on: a message she can send as it is, to whoever could take it. Nothing else.
function handOn(p:Plan,task:Task,askOnly:boolean,name:string,at:string,message:string):Prepared|null{
 // Only when someone else could take it (she said so) or she chose to ask someone: a stock message to nobody in particular
 // isn't help, it's one more thing to read.
 const other=task.understood?.owner&&task.understood.owner.kind!=='child'?task.understood.owner.who:null;
 if(!askOnly&&p.selected!=='ask'&&!(handable(task.title)&&other))return null;
 const said=`${task.title} ${task.sorted?.originalInput||''} ${message}`;const budget=budgetIn(said);
 const due=p.deadlines.outcome;const when=due?`${formatAU(due,'weekday')} ${formatAU(due,'short')}${task.dueTime?` at ${task.dueTime}`:''}`:null;
 const what=task.title.charAt(0).toLowerCase()+task.title.slice(1);
 const body=`Hi! Could you take care of ${what}${when?` by ${when}`:''}?${budget?` There’s up to ${budget} for it.`:''} Let me know if you can. Thanks!${name?` ${name}`:''}`;
 return {kind:'draft',title:askOnly?'A message asking someone to do it':'A message to hand it on',at,lines:[],links:[],draft:{to:'',subject:'',body},note:'Send it from your own phone. Bear never sends messages. If they can’t, it comes back to you unchanged.'};
}
