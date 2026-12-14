// Bear gets things ready before she's reminded: for anything due in the next three days (or whose reminder is coming up in the
// next two), Bear does its part of the job in the background (drafts the message, finds the club's sign-up page, fills in
// what it knows about her family), so the reminder opens straight to the last step: Review & send, Pay, Book or Confirm.
// Bear never sends, pays or books anything itself; that tap is always hers.
//
// Only something specific is prepared (a message ready to send, a bill or form Bear has read, a sign-up page it found); with
// nothing specific it's simply her step. Looking things up on the web happens for every entry in lib/bear/research.
import type {BearStore} from '../store/store.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import type {Task} from '../domain/types.ts';
import type {Researcher} from './lookup.ts';
import {addDays,todayISO} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import {coachLists,giveToBear} from '../rre/service.ts';
import {isSignUpTask} from '../rre/signup.ts';
import {judgeSignUps} from '../rre/signup-ai.ts';

const TZ='Australia/Sydney';
export const PREP_PER_RUN=3;

export function dueForPrep(tasks:Task[],today:string,now:Date,tried:Record<string,string>={}):Task[]{
 const soon=addDays(today,3),remindBy=now.getTime()+2*864e5;
 return tasks.filter(t=>t.status==='open'&&tried[t.id]!==today&&!t.isDemo&&!t.agent&&!t.delegation
  &&!t.rre?.execution?.prepared&&!t.rre?.execution?.setAside&&(t.rre?.execution?.state??'not_started')==='not_started'
  // A sign-up is worth getting ready whenever it was added: finding the club's page is the hard part, and seasons fill up.
  &&((t.timing!=='flexible'&&((t.dueAt&&t.dueAt.slice(0,10)>=today&&t.dueAt.slice(0,10)<=soon)||(t.remind?.on&&t.remind.at&&Date.parse(t.remind.at)<=remindBy)))||isSignUpTask(t)))
  .sort((a,b)=>(a.dueAt||'9999').localeCompare(b.dueAt||'9999'));
}

export async function prepareAhead(store:BearStore,deps:{provider:StructuredModelProvider|null;researcher:Researcher|null;approx?:string|null},now=new Date()):Promise<{prepared:string[];lookedUp:number}>{
 const profile=await ensureProfile(store);const today=todayISO(profile.lifeRhythm?.timezone||TZ,now);
 const tried=Object.fromEntries(Object.entries(profile.prepTried||{}).filter(([,d])=>d===today));
 // Jobs that came in some other way (chat, a list, an email) and haven't been asked about: a few each run, so a sign-up the
 // rules missed is found and got ready too.
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 if(deps.provider){const children=(profile.family||[]).filter(f=>f.relation==='child').map(f=>f.name);
  await judgeSignUps(store,deps.provider,open.filter(t=>!t.isDemo),now,{children,names:[...(profile.family||[]).map(f=>f.name),...(profile.people||[]).map(p=>p.name)].filter(Boolean),max:PREP_PER_RUN*2}).catch(()=>0);
  // Her lists of related jobs that changed since Bear last looked them over: which job next, and what usually comes next.
  await coachLists(store,deps.provider,now,PREP_PER_RUN).catch(()=>0);}
 const tasks=dueForPrep(await store.list('tasks',{where:[{column:'status',value:'open'}]}),today,now,tried);
 const out:string[]=[];let lookedUp=0;
 // Each one is looked at once a day at most, whatever comes of it.
 if(tasks.length)await store.update('profiles',profile.id,{prepTried:{...tried,...Object.fromEntries(tasks.slice(0,PREP_PER_RUN).map(t=>[t.id,today]))}});
 for(const t of tasks.slice(0,PREP_PER_RUN)){
  const before=await store.get('tasks',t.id);
  await giveToBear(store,deps.provider,t.id,now,{researcher:deps.researcher,approx:deps.approx??null}).catch(()=>null);
  const after=await store.get('tasks',t.id);const plan=after?.rre;
  if(!plan?.execution.prepared||before?.rre?.execution.prepared)continue;   // not Bear's turn on this one: she does the first step
  out.push(t.id);
  // Looking things up happens for every entry in research (lib/bear/research), not here.
 }
 return {prepared:out,lookedUp};
}
