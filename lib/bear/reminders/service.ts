// Reminders as her choice, only for things with a deadline. Turning one on asks Bear for the time (from what the task depends on
// and what could go wrong), which she can change; she can snooze it, move the due date (and Bear re-plans the reminder), or turn
// it off. The reminder itself is an ordinary reminder row, so Home, the phone and push all deliver the same one.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {todayISO} from '../domain/dates.ts';
import {acceptPlan} from '../services/reminder-planning.ts';
import {buildPlan,type Plan} from '../rre/plan.ts';
import {noteDeferred} from '../adaptive/relief.ts';
import {settledDays} from '../adaptive/learning.ts';
import {describeTiming,reminderTiming,zoned,type Timing,type TimingInput} from './timing.ts';

const TZ='Australia/Sydney';
type Remind=NonNullable<Task['remind']>;
export interface ReminderView{eligible:boolean;why:string|null;on:boolean;by:'bear'|'you';at:string|null;when:string|null;ahead:string|null;
 risk:Timing['risk']|null;reasons:string[];snoozedUntil:string|null;dueAt:string|null;dueTime:string|null;dueInstant:string|null;suggested:{at:string;when:string;ahead:string;reasons:string[];risk:Timing['risk']}|null}

function planOf(t:Task,today:string):Plan{
 return t.rre||buildPlan({id:t.id,title:t.title,original:t.sorted?.originalInput||t.title,dueAt:t.dueAt,listId:t.listId??null,today,minutesGuess:t.estimatedMinutes||10});
}
// Everything the timing rules need, read from the task, its plan and what it waits on.
export async function timingInput(store:BearStore,t:Task,now:Date):Promise<TimingInput|null>{
 if(!t.dueAt)return null;
 const profile=await ensureProfile(store);const tz=profile.lifeRhythm?.timezone||TZ;const today=todayISO(tz,now);const p=planOf(t,today);
 const path=p.pathways.find(x=>x.id===p.selected)||p.pathways[0];
 const deps=await store.list('task_dependencies',{where:[{column:'task_id',value:t.id}]}).catch(()=>[]);
 const prereq:string[]=[];for(const d of deps){const o=await store.get('tasks',d.dependsOnTaskId);if(o&&o.status==='open')prereq.push(o.title);}
 const steps=path?.steps||[];
 const businessHours=steps.some(s=>s.context==='phone')||['appointment','call'].includes(p.kind);
 return {dueDate:t.dueAt,dueTime:t.dueTime??null,now,tz,quiet:{startMinute:profile.notification.quietStartMinute,endMinute:profile.notification.quietEndMinute},
  minutes:t.estimatedMinutes||10,effort:t.cognitiveEffort||'unknown',leadDays:path?.leadDays||0,
  dependencies:p.dependencies.map(d=>({what:d.what,kind:d.kind,expectedBy:d.expectedBy,open:d.status==='open'})),prerequisites:prereq,
  askedSomeone:t.delegation&&['SENT','PENDING_SEND'].includes(t.delegation.status)?t.delegation.to:null,
  needsInfo:t.readiness==='needs_info',businessHours,reliance:t.reliance??null,postpones:t.postpones||0,kind:p.kind,busyDays:settledDays(profile.adaptive).busy};
}
export async function suggest(store:BearStore,t:Task,now:Date){const i=await timingInput(store,t,now);return i?{timing:reminderTiming(i),tz:i.tz}:null;}

export async function reminderView(store:BearStore,taskId:string,now=new Date()):Promise<ReminderView|null>{
 const t=await store.get('tasks',taskId);if(!t)return null;
 const r=t.remind;const tz=(await ensureProfile(store)).lifeRhythm?.timezone||TZ;
 const dueInstant=t.dueAt?zoned(t.dueAt,t.dueTime?Number(t.dueTime.slice(0,2))*60+Number(t.dueTime.slice(3,5)):17*60,tz).toISOString():null;
 const base={on:!!r?.on,by:r?.by||'bear' as const,at:r?.on?r.at:null,risk:r?.risk||null,reasons:r?.reasons||[],snoozedUntil:r?.snoozedUntil||null,dueAt:t.dueAt,dueTime:t.dueTime??null,dueInstant};
 const fmt=(at:string|null)=>at?describeTiming({at,due:at,leadHours:0,risk:'low',reasons:[],soon:false},tz).when:null;
 if(t.status!=='open')return {...base,eligible:false,why:'It’s done.',when:null,ahead:null,suggested:null};
 if(!t.dueAt)return {...base,eligible:false,why:'Reminders are for things with a due date. Add one and Bear can remind you.',when:null,ahead:null,suggested:null};
 const s=await suggest(store,t,now);const sug=s?.timing?{at:s.timing.at,...describeTiming(s.timing,s.tz),reasons:s.timing.reasons,risk:s.timing.risk}:null;
 if(!s?.timing&&!r?.on)return {...base,eligible:false,why:'Its due date has passed. Move the due date to set a reminder.',when:null,ahead:null,suggested:null};
 const at=base.at;const ahead=at&&s?.timing?describeTiming({...s.timing,at},s.tz).ahead:null;
 return {...base,eligible:true,why:null,when:fmt(at),ahead,suggested:sug};
}

async function schedule(store:BearStore,t:Task,at:string,label:string,rationale:string,now:Date){
 const rs=await acceptPlan(store,{taskId:t.id,when:at,label:label.slice(0,80),rationale:rationale.slice(0,300),key:'bear',followUpIfUnpaid:false},now);
 return rs[0]||null;
}
export async function cancel(store:BearStore,taskId:string){
 for(const r of await store.list('reminders',{where:[{column:'task_id',value:taskId},{column:'status',op:'in',value:['scheduled','snoozed']}]}))await store.update('reminders',r.id,{status:'cancelled'});
}

export const remindInput=z.discriminatedUnion('action',[
 z.object({action:z.literal('on')}).strict(),
 z.object({action:z.literal('off')}).strict(),
 // Her own time instead of Bear's.
 z.object({action:z.literal('at'),at:z.string().datetime({offset:true})}).strict(),
 // Snooze the reminder (not the task): an hour, this evening, tomorrow morning, or a time she picks.
 z.object({action:z.literal('snooze'),until:z.union([z.enum(['hour','evening','tomorrow']),z.string().datetime({offset:true})])}).strict(),
 // Move the due date (and time): Bear re-plans its reminder for the new date; a time she chose herself stays if it still fits.
 z.object({action:z.literal('due'),dueAt:z.string().regex(/^\d{4}-\d{2}-\d{2}$/),dueTime:z.string().regex(/^\d{2}:\d{2}$/).nullable().optional()}).strict(),
]);
export type RemindInput=z.infer<typeof remindInput>;

function snoozeUntil(until:'hour'|'evening'|'tomorrow'|string,now:Date,tz:string){
 if(until==='hour')return new Date(now.getTime()+3600e3).toISOString();
 const today=todayISO(tz,now);
 if(until==='evening'){const e=zoned(today,19*60+30,tz);return (e.getTime()>now.getTime()+15*60e3?e:new Date(now.getTime()+3600e3)).toISOString();}
 if(until==='tomorrow'){const d=new Date(`${today}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+1);return zoned(d.toISOString().slice(0,10),8*60+30,tz).toISOString();}
 return new Date(until).toISOString();
}

export async function setRemind(store:BearStore,taskId:string,input:RemindInput,now=new Date()):Promise<{view:ReminderView|null;error?:string}>{
 let t=await store.get('tasks',taskId);if(!t)return {view:null,error:'That task isn’t there any more.'};
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||TZ;const cur:Remind|null=t.remind??null;
 const save=async(patch:Partial<Remind>)=>{t=await store.update('tasks',taskId,{remind:{on:false,at:null,by:'bear',snoozedUntil:null,risk:null,reasons:[],reminderId:null,setAt:now.toISOString(),...cur,...patch}});};
 if(input.action==='off'){await cancel(store,taskId);await save({on:false,at:null,snoozedUntil:null,reminderId:null});return {view:await reminderView(store,taskId,now)};}
 if(input.action==='due'){
  t=await store.update('tasks',taskId,{dueAt:input.dueAt,dueTime:input.dueTime??t.dueTime??null,confirmedFields:[...new Set([...(t.confirmedFields||[]),'dueAt'])],rre:null});
  if(!cur?.on)return {view:await reminderView(store,taskId,now)};
  // A time she picked herself stays if it's still before the new due date; otherwise Bear plans it again.
  const s=await suggest(store,t,now);
  if(cur.by==='you'&&cur.at&&s?.timing&&Date.parse(cur.at)<Date.parse(s.timing.due)&&Date.parse(cur.at)>now.getTime())return {view:await reminderView(store,taskId,now)};
  if(!s?.timing){await cancel(store,taskId);await save({on:false,at:null,reminderId:null});return {view:await reminderView(store,taskId,now),error:'That date has already passed.'};}
  const r=await schedule(store,t,s.timing.at,'Bear’s reminder',s.timing.reasons.join(' '),now);
  await save({on:true,at:s.timing.at,by:'bear',snoozedUntil:null,risk:s.timing.risk,reasons:s.timing.reasons,reminderId:r?.id??null});return {view:await reminderView(store,taskId,now)};
 }
 if(!t.dueAt)return {view:await reminderView(store,taskId,now),error:'Reminders are for things with a due date.'};
 if(t.status!=='open')return {view:await reminderView(store,taskId,now),error:'It’s already done.'};
 if(input.action==='on'){
  const s=await suggest(store,t,now);if(!s?.timing)return {view:await reminderView(store,taskId,now),error:'Its due date has passed. Move the due date first.'};
  const r=await schedule(store,t,s.timing.at,'Bear’s reminder',s.timing.reasons.join(' '),now);
  await save({on:true,at:s.timing.at,by:'bear',snoozedUntil:null,risk:s.timing.risk,reasons:s.timing.reasons,reminderId:r?.id??null});
  return {view:await reminderView(store,taskId,now)};
 }
 if(input.action==='at'){
  if(Date.parse(input.at)<now.getTime()+60e3)return {view:await reminderView(store,taskId,now),error:'Pick a time in the future.'};
  const r=await schedule(store,t,input.at,'Your time','You chose this time.',now);
  await save({on:true,at:new Date(input.at).toISOString(),by:'you',snoozedUntil:null,reminderId:r?.id??null});return {view:await reminderView(store,taskId,now)};
 }
 // Snooze.
 if(!cur?.on)return {view:await reminderView(store,taskId,now),error:'Turn the reminder on first.'};
 const until=snoozeUntil(input.until,now,tz);
 const r=await schedule(store,t,until,'Snoozed','You snoozed it.',now);
 await save({at:until,snoozedUntil:until,reminderId:r?.id??null});
 await noteDeferred(store,now);   // settled days: a snooze is a day she put something off
 return {view:await reminderView(store,taskId,now)};
}

// The due date (or time) changed somewhere other than the reminder controls (the task editor, a document, an agreed slot): a
// reminder Bear timed is timed again for the new date; a time she picked stays while it still fits; one whose date has passed
// is switched off rather than left pointing at the old date. Nothing else about the task changes.
export async function replanReminder(store:BearStore,taskId:string,now=new Date()){
 const t=await store.get('tasks',taskId);const cur=t?.remind;if(!t||!cur?.on||t.status!=='open')return;
 const s=t.dueAt?await suggest(store,t,now):null;
 if(cur.by==='you'&&cur.at&&s?.timing&&Date.parse(cur.at)<Date.parse(s.timing.due)&&Date.parse(cur.at)>now.getTime())return;
 if(!s?.timing){await cancel(store,taskId);await store.update('tasks',taskId,{remind:{...cur,on:false,at:null,reminderId:null}});return;}
 if(cur.at===s.timing.at)return;
 const r=await schedule(store,t,s.timing.at,'Bear’s reminder',s.timing.reasons.join(' '),now);
 await store.update('tasks',taskId,{remind:{...cur,on:true,at:s.timing.at,by:'bear',snoozedUntil:null,risk:s.timing.risk,reasons:s.timing.reasons,reminderId:r?.id??null}});
}

// Reminders on by default: anything open with a due date still ahead gets Bear's reminder, unless she has already said what she
// wants for it (turned it off, picked a time) or switched the default off. A few at a time, so a big list never slows a screen.
export async function remindByDefault(store:BearStore,now=new Date(),max=12):Promise<number>{
 const profile=await ensureProfile(store);if(profile.remindDefault===false)return 0;
 const today=todayISO(profile.lifeRhythm?.timezone||TZ,now);
 const due=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).filter(t=>t.dueAt&&!t.remind&&!t.isDemo&&t.dueAt.slice(0,10)>=today)
  .sort((a,b)=>(a.dueAt||'').localeCompare(b.dueAt||''));
 let n=0;
 for(const t of due.slice(0,max)){const r=await setRemind(store,t.id,{action:'on'},now).catch(()=>null);
  // Couldn't be timed (too close, or past): mark it decided so it isn't tried again every time.
  if(!r?.view?.on)await store.update('tasks',t.id,{remind:{on:false,at:null,by:'bear',snoozedUntil:null,risk:null,reasons:[],reminderId:null,setAt:now.toISOString()}}).catch(()=>null);else n++;}
 return n;
}
