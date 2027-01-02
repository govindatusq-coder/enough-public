// When she says when, from Drop Bear's date button: a day (Today, Tomorrow, Next Week, Next Weekend or one she picks), an optional
// time, Urgent (an alarm at that time), Repeat, and an Early Reminder. What she sets here is hers: it wins over the date Bear read
// from her words, and a reminder time she chose is never re-timed by Bear.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Project,Task} from '../domain/types.ts';
import {addDays,addMonths,todayISO} from '../domain/dates.ts';
import {stamp} from '../store/store.ts';
import {ensureProfile} from './profile.ts';
import {setRemind} from '../reminders/service.ts';
import {zoned} from '../reminders/timing.ts';
import {comesBack} from '../rhythm/rest.ts';

export const REPEATS=['day','weekday','week','fortnight','month','year'] as const;
export type Repeat=typeof REPEATS[number];
export const whenSchema=z.object({
 date:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
 time:z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().default(null),
 urgent:z.boolean().default(false),
 repeat:z.enum(REPEATS).nullable().default(null),
 // Minutes before it's due (0 = at the time). Null: Bear times the reminder itself.
 early:z.number().int().min(0).max(60*24*28).nullable().default(null),
}).strict();
export type When=z.infer<typeof whenSchema>;

// With no time, "on the day" means 9 am, like a phone's own reminders.
const DAY_START=9*60;
const minuteOf=(hhmm:string|null|undefined)=>hhmm?Number(hhmm.slice(0,2))*60+Number(hhmm.slice(3,5)):DAY_START;

export function nextDate(from:string,repeat:Repeat):string{
 switch(repeat){
  case 'day':return addDays(from,1);
  case 'weekday':{let d=addDays(from,1);while([0,6].includes(new Date(`${d}T12:00:00Z`).getUTCDay()))d=addDays(d,1);return d;}
  case 'week':return addDays(from,7);
  case 'fortnight':return addDays(from,14);
  case 'month':return addMonths(from,1);
  case 'year':return addMonths(from,12);
 }
}

// Applies what she chose to the tasks one Drop Bear entry made.
export async function applyWhen(store:BearStore,taskIds:string[],when:When,now=new Date()){
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney';
 for(const id of taskIds){
  const t=await store.get('tasks',id);if(!t||t.status!=='open')continue;
  await store.update('tasks',id,{repeat:when.date?when.repeat:null,early:when.date?when.early:null,
   ...(when.urgent?{light:{level:'red' as const,at:now.toISOString()}}:{}),
   ...(when.date?{timing:'time_sensitive' as const}:{})});
  if(!when.date){
   // No day: only "urgent" applies. A date Bear read from her words stays.
   continue;
  }
  await setRemind(store,id,{action:'due',dueAt:when.date,dueTime:when.time},now);
  await remindAsAsked(store,id,when,tz,now);
 }
}

// A time she picked, Urgent, or an early reminder: her own reminder time, exactly then (minus the early reminder). Only a bare day
// leaves the timing to Bear (worked out from what the task needs).
async function remindAsAsked(store:BearStore,id:string,when:Pick<When,'date'|'time'|'urgent'|'early'>,tz:string,now:Date){
 if(!when.date)return;
 if(when.urgent||when.early!==null||when.time){
  const at=new Date(zoned(when.date,minuteOf(when.time),tz).getTime()-(when.early??0)*60e3);
  if(at.getTime()>now.getTime()+60e3){await setRemind(store,id,{action:'at',at:at.toISOString()},now);return;}
 }
 const t=await store.get('tasks',id);
 if(!t?.remind?.on)await setRemind(store,id,{action:'on'},now).catch(()=>null);
}

// A repeating task, ticked off: the next one is made straight away, with the same time, urgency and early reminder, and rests
// off her lists until a day or so before it's due (lib/bear/rhythm/rest.ts), so ticking it off leaves her list lighter.
export async function repeatNext(store:BearStore,done:Task,now=new Date()):Promise<Task|null>{
 if(!done.repeat)return null;
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);
 // One with no day ("change the sheets every fortnight"): the next is one round on from when she did it.
 // On the days she chose, and only in school terms where she asked (understand/routine-settings.ts).
 const {nextOccurrence}=await import('../understand/routine-settings.ts');const r=done.routine||null;
 let next=nextOccurrence((done.dueAt||today).slice(0,10),done.repeat,r);
 // Ticked off late: the next one is the first still ahead, never a run of ones already missed.
 for(let i=0;i<400&&next<today;i++)next=nextOccurrence(next,done.repeat,r);
 const old=await store.get('projects',done.projectId);
 const project=await store.insert('projects',stamp<Project>(store.userId,{areaKey:old?.areaKey||'me',title:done.title,status:'active',dueAt:null,resourceDocumentIds:[],billId:null,captureId:null,priority:null,order:done.rank??0}));
 const task=await store.insert('tasks',stamp<Task>(store.userId,{projectId:project.id,kind:done.kind,title:done.title,status:'open',dueAt:next,dueTime:done.dueTime??null,estimatedMinutes:done.estimatedMinutes,cognitiveEffort:done.cognitiveEffort,
  forPerson:done.forPerson,isDemo:done.isDemo,setupBy:'user',timing:'time_sensitive',size:done.size||'one_go',load:done.load??null,listId:done.listId??null,rank:done.rank,notes:done.notes??null,
  repeat:done.repeat,early:done.early??null,restUntil:comesBack(done.repeat,next,done.early,today),
  // Her checklist comes round again, unticked (the rooms to clean, the regulars to buy), and so does "it's one job".
  ...(done.items?.length?{items:done.items.map(i=>({...i,done:false,doneAt:null}))}:{}),...(done.oneJob?{oneJob:true}:{}),...(done.routine?{routine:done.routine}:{}),...(done.routineStarter?{routineStarter:done.routineStarter}:{}),...(done.light?.level==='red'?{light:{level:'red' as const,at:now.toISOString()}}:{}),sorted:done.sorted,confirmedFields:['dueAt']}));
 await remindAsAsked(store,task.id,{date:next,time:done.dueTime??null,urgent:done.light?.level==='red',early:done.early??null},tz,now);
 return task;
}

// What the date button shows once she's chosen: "Tomorrow", "Mon 14 Dec · 9:30 am", "Urgent".
export const repeatLabel:Record<Repeat,string>={day:'Every day',weekday:'Every weekday',week:'Every week',fortnight:'Every fortnight',month:'Every month',year:'Every year'};
