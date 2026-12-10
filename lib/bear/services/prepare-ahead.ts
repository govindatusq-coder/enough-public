// Bear gets things ready before she's reminded: for anything due in the next three days (or whose reminder is coming up in the
// next two), Bear does its part of the job in the background (drafts the message, finds the form or payment page, fills in
// what it knows about her family), so the reminder opens straight to the last step: Review & send, Pay, Book or Confirm.
// Bear never sends, pays or books anything itself; that tap is always hers.
//
// Where it helps, Bear also looks the details up on the web (within a small daily allowance), and says plainly what it could
// and couldn't confirm: "I couldn't confirm the closing date online, so check before you pay." Private things are never looked up.
import type {BearStore} from '../store/store.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import type {Task} from '../domain/types.ts';
import type {Researcher} from './lookup.ts';
import {addDays,todayISO} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import {giveToBear} from '../rre/service.ts';
import {isSignUp} from '../rre/signup.ts';
import {isSensitive} from '../places/errands.ts';
import {lookUp} from './sort-service.ts';
import {stamp} from '../store/store.ts';
import type {AIInference} from '../domain/types.ts';

const TZ='Australia/Sydney';
export const PREP_PER_RUN=3,LOOKUPS_PER_DAY=2;
// Worth looking up: a form, a bill, a booking or a call to a business, where a date, price or the right page matters.
const LOOKUP_KINDS=new Set(['form','bill','appointment','call']);

// Only worth asking the web when the to-do names something it can know about (a council, a club, Medicare, a school by name):
// "Pay the swim fees" doesn't say which swim school, so a search would only find someone else's.
const COMMON=new Set(['I','Mum','Dad','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','January','February','March','April','May','June','July','August','September','October','November','December','Term','Christmas','Easter']);
export function namesSomething(title:string,people:string[]=[]):boolean{
 const words=title.replace(/[^\p{L}\p{N}' ]/gu,' ').split(/\s+/).filter(Boolean).slice(1);
 return words.some(w=>/^\p{Lu}[\p{L}']{2,}$/u.test(w)&&!COMMON.has(w)&&!people.some(p=>p.toLowerCase()===w.toLowerCase()));
}
export function dueForPrep(tasks:Task[],today:string,now:Date,tried:Record<string,string>={}):Task[]{
 const soon=addDays(today,3),remindBy=now.getTime()+2*864e5;
 return tasks.filter(t=>t.status==='open'&&tried[t.id]!==today&&!t.isDemo&&!t.agent&&!t.delegation
  &&!t.rre?.execution?.prepared&&(t.rre?.execution?.state??'not_started')==='not_started'
  // A sign-up is worth getting ready whenever it was added: finding the club's page is the hard part, and seasons fill up.
  &&((t.timing!=='flexible'&&((t.dueAt&&t.dueAt.slice(0,10)>=today&&t.dueAt.slice(0,10)<=soon)||(t.remind?.on&&t.remind.at&&Date.parse(t.remind.at)<=remindBy)))||isSignUp(`${t.title} ${t.sorted?.originalInput||''}`)))
  .sort((a,b)=>(a.dueAt||'9999').localeCompare(b.dueAt||'9999'));
}

export async function prepareAhead(store:BearStore,deps:{provider:StructuredModelProvider|null;researcher:Researcher|null},now=new Date()):Promise<{prepared:string[];lookedUp:number}>{
 const profile=await ensureProfile(store);const today=todayISO(profile.lifeRhythm?.timezone||TZ,now);
 const tried=Object.fromEntries(Object.entries(profile.prepTried||{}).filter(([,d])=>d===today));
 const tasks=dueForPrep(await store.list('tasks',{where:[{column:'status',value:'open'}]}),today,now,tried);
 const out:string[]=[];let lookedUp=0;
 // Each one is looked at once a day at most, whatever comes of it.
 if(tasks.length)await store.update('profiles',profile.id,{prepTried:{...tried,...Object.fromEntries(tasks.slice(0,PREP_PER_RUN).map(t=>[t.id,today]))}});
 for(const t of tasks.slice(0,PREP_PER_RUN)){
  const before=await store.get('tasks',t.id);
  await giveToBear(store,deps.provider,t.id,now,{researcher:deps.researcher}).catch(()=>null);
  const after=await store.get('tasks',t.id);const plan=after?.rre;
  if(!plan?.execution.prepared||before?.rre?.execution.prepared)continue;   // not Bear's turn on this one: she does the first step
  out.push(t.id);
  // Look the details up, where that's what's missing.
  const p=plan.execution.prepared;
  if(deps.researcher&&LOOKUP_KINDS.has(plan.kind)&&!isSignUp(`${t.title} ${t.sorted?.originalInput||''}`)&&!p.links.some(l=>/^https?:/.test(l.url))&&!isSensitive(t.title+' '+(t.notes||''))
   &&namesSomething(t.title,(profile.family||[]).map(f=>f.name))&&await lookupsLeft(store,now)){
   lookedUp++;
   await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'PrepLookup',provider:'anthropic',model:'',promptHash:'prep-lookup-1',rawOutput:null,latencyMs:0,ok:true,error:null})).catch(()=>null);
   const q=`For this to-do in Australia, find the official page and the one detail most worth checking (closing date, cost, or how to do it): "${t.title}"`;
   const r=await Promise.race([lookUp(store,deps.researcher,q,today,now),new Promise<{found:null;why:'nothing'}>(res=>setTimeout(()=>res({found:null,why:'nothing'}),25000))]).catch(()=>({found:null,why:'nothing' as const}));
   const what=plan.kind==='bill'?'the amount and due date':plan.kind==='form'?'the closing date':'the details';
   const next=r.found?{...p,lines:[...p.lines,`Found online: ${r.found.answer}`],links:[...p.links,...r.found.sources.slice(0,2).map(s=>({label:`Check: ${s.title.slice(0,40)}`,url:s.url}))],
     note:`Bear found this online but couldn’t confirm it’s the right one for you, so check the link before you rely on it.${p.note?' '+p.note:''}`}
    :{...p,note:`I couldn’t confirm ${what} online, so check before you ${plan.kind==='bill'?'pay':plan.kind==='form'?'send it':'go ahead'}.${p.note?' '+p.note:''}`};
   await store.update('tasks',t.id,{rre:{...plan,execution:{...plan.execution,prepared:next,log:[...plan.execution.log,{at:now.toISOString(),text:r.found?'Looked it up online (not confirmed)':'Couldn’t confirm the details online'}]}}});
  }
 }
 return {prepared:out,lookedUp};
}
async function lookupsLeft(store:BearStore,now:Date){
 const since=now.getTime()-24*3600e3;
 return (await store.list('ai_inferences',{where:[{column:'service',value:'PrepLookup'}]})).filter(i=>Date.parse(i.createdAt)>=since).length<LOOKUPS_PER_DAY;
}
