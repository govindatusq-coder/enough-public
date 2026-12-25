// Bear Rhythm in the app: reads her finished jobs, keeps what she has confirmed, and offers at most one quiet suggestion.
// Background intelligence only: no new page, nothing she has to keep up, nothing set without a tap.
//
// At Drop Bear (askAfterDrop), one question at most, strongest evidence first:
//   1. routine: the job is part of a routine she keeps, or one Bear has seen (3+ days) → "Part of your usual Saturday errands?"
//   2. history: she has done it at a steady weekly / fortnightly / monthly / yearly gap → "You do this about every month…"
//   3. library: it's the kind of thing that usually repeats (medication, rego) → "Does this come round regularly?"
//   4. master list (the existing offer), only if none of the above
// In Bear Brain (picture): her routines and, now and then, one routine Bear has noticed, to keep or wave away.
// Flags: rhythmEngine (all of this; off = the earlier word rules), rhythmRoutines (routines), rhythmLeverage (off: ideas
// for taking a job off her mind for good).
import type {BearStore} from '../store/store.ts';
import type {Profile,Task} from '../domain/types.ts';
import type {Repeat} from '../services/when.ts';
import {ensureProfile,activeDayMode} from '../services/profile.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {doneHistory} from '../understand/history.ts';
import {saidOnce} from '../understand/drop-asks.ts';
import {habitOf} from './habits.ts';
import {GROCERY_LIST} from '../lists/grocery-prefs.ts';
import {groceryOne} from '../lists/router.ts';
import {todayISO} from '../domain/dates.ts';
import {flags} from '../flags.ts';
import {newId} from '../store/store.ts';
import {z} from 'zod';
import {LIBRARY_VERSION,patternById,type Pattern} from './library.ts';
import {matchTask,normalise} from './match.ts';
import {occurrencesFrom,detectRecurrences,discoverRoutines,nextOpportunity,type Occurrence,type Recurrence,type RoutineCandidate} from './history.ts';
import {emptyRhythm,mayAsk,shown,turnDown,type RhythmState,type RhythmRoutine} from './state.ts';

export const rhythmOf=(p:Profile):RhythmState=>({...emptyRhythm(LIBRARY_VERSION),...(p.rhythm||{})});
async function save(store:BearStore,p:Profile,s:RhythmState){await store.update('profiles',p.id,{rhythm:s});}
const tzOf=(p:Profile)=>p.lifeRhythm?.timezone||'Australia/Sydney';
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

export interface Picture{occ:Occurrence[];recurrences:Recurrence[];candidates:RoutineCandidate[]}
/** What her finished jobs show (the last 400 days). Read only. */
export async function picture(store:BearStore,now:Date,p?:Profile):Promise<Picture>{
 const prof=p||await ensureProfile(store);const s=rhythmOf(prof);
 const done=await doneHistory(store,now,400);
 const occ=occurrencesFrom(done.map(d=>({taskId:d.task.id,title:d.task.title,at:d.at,listId:d.task.listId,repeat:d.task.repeat,isDemo:d.task.isDemo})),tzOf(prof),s.mappings);
 return {occ,recurrences:detectRecurrences(occ),candidates:flags.rhythmRoutines()?discoverRoutines(occ):[]};
}

// ---------- Drop Bear ----------
export type RhythmAsk=
 |{kind:'routine';key:string;taskId:string;title:string;routineId:string|null;candidate:string|null;name:string;also:string[]}
 |{kind:'repeat';key:string;taskId:string;title:string;suggest:Repeat;basis:'history'|'library'|'habit';every:string|null;when?:'morning'|'evening'|null};
// "Go to bed on time in the new year": a resolution is not said as a one-off.
const once=(t:Task)=>saidOnce(`${t.title} ${t.sorted?.originalInput||''}`.replace(/\bnew year(?:’|')?s?\b/gi,''));
const repeatFromDays=(d:number|null):Repeat|null=>d===null?null:d>=6&&d<=8?'week':d>=13&&d<=16?'fortnight':d>=26&&d<=35?'month':d>=340&&d<=390?'year':null;
const EVERY:Record<Repeat,string>={day:'every day',weekday:'every weekday',week:'every week',fortnight:'every fortnight',month:'every month',year:'every year'};

/** The one Rhythm question for what she just dropped, or null. Records that it was shown (for the daily limit). */
export async function askAfterDrop(store:BearStore,added:{id?:string|null;title:string}[],now=new Date()):Promise<RhythmAsk|null>{
 if(!flags.rhythmEngine())return null;
 const p=await ensureProfile(store);let s=rhythmOf(p);if(s.off)return null;
 const today=todayISO(tzOf(p),now);const mode=activeDayMode(p,today);
 const gateBase={today,now,dayMode:mode,dayModeToday:!!mode};
 const tasks:{t:Task;pat:Pattern|null}[]=[];
 for(const a of added){if(!a.id)continue;const t=await store.get('tasks',a.id);
  if(!t||t.status!=='open'||t.routineStarter||t.routineId)continue;
  const m=matchTask(t.sorted?.originalInput&&t.sorted.originalInput.length<80?t.sorted.originalInput:t.title,s.mappings)||matchTask(t.title,s.mappings);
  if(m)tasks.push({t,pat:m.pattern});else if(habitOf(t.title))tasks.push({t,pat:null});}
 if(!tasks.length)return null;
 const pic=await picture(store,now,p);
 let ask:RhythmAsk|null=null;let evidence=0;
 // 1. A routine: hers first, then one Bear has seen.
 for(const {t,pat} of tasks){if(ask)break;if(!pat)continue;
  for(const r of s.routines){if(r.paused)continue;const members=[...r.core,...r.usual,...r.conditional];
   if(!members.includes(pat.id))continue;const key=`routine:${r.id}:${pat.id}`;
   const ev=pic.occ.filter(o=>o.patternId===pat.id).length;
   if(!mayAsk(s,key,{...gateBase,evidence:ev}).ok)continue;
   ask={kind:'routine',key,taskId:t.id,title:t.title,routineId:r.id,candidate:null,name:r.name,also:members.filter(x=>x!==pat.id).slice(0,3).map(x=>patternById(x)?.label||x)};evidence=ev;break;}
  if(ask)break;
  for(const c of pic.candidates){const members=[...c.core,...c.usual,...c.conditional];if(!members.includes(pat.id))continue;
   if(s.routines.some(r=>r.core.join()===c.core.join()))continue;
   const key=`routine:${c.key}`;if(!mayAsk(s,key,{...gateBase,evidence:c.days}).ok)continue;
   ask={kind:'routine',key,taskId:t.id,title:t.title,routineId:null,candidate:c.key,name:c.name,also:members.filter(x=>x!==pat.id).slice(0,3).map(x=>patternById(x)?.label||x)};evidence=c.days;break;}
 }
 // 2–3. A repeat, from what she has done, then from the library. Not for things she already has repeating.
 // A job in one of her routines is done on that occasion: it isn't also asked about as a repeat.
 const inRoutine=new Set(s.routines.flatMap(r=>[...r.core,...r.usual,...r.conditional]));
 // A thing on her shopping list is a list item, not a job that comes round (a master list keeps her regulars). It can still
 // be part of a routine (groceries in Saturday errands), above.
 const shopping=new Set((p.lists||[]).filter(l=>GROCERY_LIST.test(l.title)).map(l=>l.id));
 for(const {t,pat} of tasks){if(ask)break;if(t.repeat||(pat&&inRoutine.has(pat.id))||(t.listId&&shopping.has(t.listId)))continue;
  if(await isBill(store,t.id))continue;
  const rec=pat?pic.recurrences.find(r=>r.patternId===pat.id):undefined;const fromHistory=rec?.steady?repeatFromDays(rec.medianDays):null;
  const habit=habitOf(t.title);
  const key=pat&&!habit?`repeat:${pat.id}`:`repeat:habit:${habit?.id}`;
  if(fromHistory){if(!mayAsk(s,key,{...gateBase,evidence:rec!.count}).ok)continue;
   ask={kind:'repeat',key,taskId:t.id,title:t.title,suggest:fromHistory,basis:'history',every:`You’ve done this about ${EVERY[fromHistory]} (${rec!.count} times).`};evidence=rec!.count;break;}
  // A daily habit (bedtime, water, vitamins): "Every night" / "Every day".
  if(habit&&!normalise(t.title).explicitRepeat&&!once(t)){if(!mayAsk(s,key,{...gateBase,evidence:rec?.count||0}).ok)continue;
   ask={kind:'repeat',key,taskId:t.id,title:t.title,suggest:habit.suggest,basis:'habit',every:null,when:habit.when};evidence=rec?.count||0;break;}
  if(pat?.ask&&!normalise(t.title).explicitRepeat&&!once(t)){if(!mayAsk(s,key,{...gateBase,evidence:rec?.count||0}).ok)continue;
   ask={kind:'repeat',key,taskId:t.id,title:t.title,suggest:pat.ask,basis:'library',every:null};evidence=rec?.count||0;break;}
 }
 if(!ask)return null;
 s=shown(s,today);await save(store,p,s);
 await recordBehaviour(store,'rhythm',{event:'shown',kind:ask.kind,key:ask.key,basis:ask.kind==='repeat'?ask.basis:'routine',evidence},now);
 return ask;
}
async function isBill(store:BearStore,taskId:string){return (await store.list('bills',{where:[{column:'task_id',value:taskId}]})).length>0;}

// ---------- her answers ----------
export type Answer=
 |{action:'add_to_routine';key:string;taskId:string;routineId?:string|null;candidate?:string|null}
 |{action:'keep_routine';candidate:string;name?:string|null}
 |{action:'not_now'|'never';key:string}
 |{action:'repeat_set';key:string}
 |{action:'pause'|'resume'|'remove';routineId:string}
 |{action:'rename';routineId:string;name:string}
 |{action:'off'|'on'};

export async function answer(store:BearStore,a:Answer,now=new Date()){
 const p=await ensureProfile(store);let s=rhythmOf(p);const at=now.toISOString();
 const fromCandidate=async(key:string,name?:string|null):Promise<RhythmRoutine|null>=>{
  const c=(await picture(store,now,p)).candidates.find(x=>x.key===key);if(!c)return null;
  const r:RhythmRoutine={id:newId(),name:(name||c.name).slice(0,60),purpose:null,weekday:c.weekday,window:c.window,context:c.context,core:c.core,usual:c.usual,
   conditional:c.conditional,prep:c.prep,owner:null,paused:false,source:'discovered',createdAt:at,updatedAt:at,lastAt:c.last};
  s={...s,routines:[...s.routines,r]};return r;};
 let result:Record<string,unknown>={};
 switch(a.action){
  case 'add_to_routine':{
   const t=await store.get('tasks',a.taskId);if(!t)throw new Error('Task not found');
   let r=a.routineId?s.routines.find(x=>x.id===a.routineId)||null:null;
   if(!r&&a.candidate)r=await fromCandidate(a.candidate);
   if(!r)throw new Error('That routine has gone');
   const m=matchTask(t.title,s.mappings);
   if(m&&![...r.core,...r.usual,...r.conditional].includes(m.pattern.id))r={...r,usual:[...r.usual,m.pattern.id]};
   if(m)s={...s,mappings:{...s.mappings,[normalise(t.title).core]:m.pattern.id}};
   s={...s,routines:s.routines.map(x=>x.id===r!.id?{...r!,updatedAt:at}:x),accepted:{...s.accepted,[a.key]:'routine'}};
   await store.update('tasks',t.id,{routineId:r.id});result={routineId:r.id,name:r.name};break;}
  case 'keep_routine':{const r=await fromCandidate(a.candidate,a.name);if(!r)throw new Error('Bear can’t see that routine any more');
   s={...s,accepted:{...s.accepted,[`routine:${a.candidate}`]:'routine'}};result={routineId:r.id,name:r.name};break;}
  case 'not_now':case 'never':{const ev=await evidenceFor(store,now,p,a.key);s=turnDown(s,a.key,a.action==='never',ev,now);break;}
  case 'repeat_set':s={...s,accepted:{...s.accepted,[a.key]:'routine'}};break;
  case 'pause':case 'resume':s={...s,routines:s.routines.map(r=>r.id===a.routineId?{...r,paused:a.action==='pause',updatedAt:at}:r)};break;
  case 'rename':s={...s,routines:s.routines.map(r=>r.id===a.routineId?{...r,name:a.name.trim().slice(0,60)||r.name,updatedAt:at}:r)};break;
  case 'remove':{const gone=s.routines.find(r=>r.id===a.routineId);s={...s,routines:s.routines.filter(r=>r.id!==a.routineId)};
   // Bear won't offer the same routine again unless she starts doing it differently.
   if(gone)s=turnDown(s,`routine:${[...gone.core].sort().join('+')}@${gone.weekday??'any'}`,false,0,now);
   for(const t of await store.list('tasks',{where:[{column:'status',value:'open'}],limit:5000}))if(t.routineId===a.routineId)await store.update('tasks',t.id,{routineId:null});break;}
  case 'off':s={...s,off:true};break;
  case 'on':s={...s,off:false};break;
 }
 await save(store,p,s);
 await recordBehaviour(store,'rhythm',{event:a.action,key:'key' in a?a.key:'routineId' in a?a.routineId:'candidate' in a?a.candidate:null},now);
 return {ok:true,...result};
}
async function evidenceFor(store:BearStore,now:Date,p:Profile,key:string){
 const pic=await picture(store,now,p);
 if(key.startsWith('repeat:'))return pic.recurrences.find(r=>r.patternId===key.slice(7))?.count||0;
 const c=pic.candidates.find(x=>`routine:${x.key}`===key);if(c)return c.days;
 const pid=key.split(':')[2];return pid?pic.occ.filter(o=>o.patternId===pid).length:0;
}

// ---------- Bear Brain ----------
export interface RoutineView{id:string;name:string;when:string|null;next:string|null;paused:boolean;source:string;
 core:string[];usual:string[];conditional:string[];prep:string[];open:{id:string;title:string}[];lastAt:string|null;resting:boolean}
export interface Discovery{key:string;name:string;when:string|null;core:string[];usual:string[];conditional:string[];days:number}
const labels=(ids:string[])=>ids.map(id=>patternById(id)?.label||id);
// "Saturday mornings", "Tuesdays", "mornings".
const whenText=(weekday:number|null,window:string|null)=>weekday===null&&!window?null:weekday!==null&&window?`${DAYS[weekday]} ${window}s`:weekday!==null?`${DAYS[weekday]}s`:`${window}s`;

/** Her routines (with what's open in each) and, at most once a day, one routine Bear has noticed. */
export interface Maybe{taskId:string;title:string;suggest:Repeat;when:'morning'|'evening'|null;key:string;habit:boolean}
/** Jobs already on her lists that look like they come round (a habit such as bedtime, or medication, rego). Shown when she
 *  opens Routines, one tap each; "Not a routine" is remembered for that job. Nothing changes without a tap. */
async function maybeRoutines(store:BearStore,s:RhythmState,open:Task[],p:Profile):Promise<Maybe[]>{
 const shopping=new Set((p.lists||[]).filter(l=>GROCERY_LIST.test(l.title)).map(l=>l.id));
 if(s.off)return [];const out:Maybe[]=[];
 for(const t of open){if(out.length>=12)break;
  if(t.repeat||t.routineStarter||t.routineId||t.isDemo||t.wishlist||s.turned[`maybe:${t.id}`]||(t.listId&&shopping.has(t.listId)))continue;
  if(normalise(t.title).explicitRepeat||once(t))continue;
  // Buying one grocery thing ("get wife to buy fresh lasagne sheets") is a shopping-list item, not a routine.
  if(groceryOne(t.title))continue;
  const h=habitOf(t.title);let suggest:Repeat|null=h?.suggest||null;
  if(!h){const m=matchTask(t.title,s.mappings);if(!m?.pattern.ask||s.turned[`repeat:${m.pattern.id}`]?.forever)continue;suggest=m.pattern.ask;}
  if(!suggest||await isBill(store,t.id))continue;
  out.push({taskId:t.id,title:t.title,suggest,when:h?.when||null,key:`maybe:${t.id}`,habit:!!h});}
 return out.sort((a,b)=>Number(b.habit)-Number(a.habit)).slice(0,4);
}

export async function brainView(store:BearStore,now=new Date(),mark=true):Promise<{on:boolean;off:boolean;routines:RoutineView[];discovery:Discovery|null;maybe:Maybe[];leverage:boolean}>{
 if(!flags.rhythmEngine()||!flags.rhythmRoutines())return {on:false,off:false,routines:[],discovery:null,maybe:[],leverage:false};
 const p=await ensureProfile(store);let s=rhythmOf(p);const tz=tzOf(p);const today=todayISO(tz,now);
 const pic=await picture(store,now,p);
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}],limit:5000});
 const routines:RoutineView[]=s.routines.map(r=>{
  const members=[...r.core,...r.usual,...r.conditional];
  const last=pic.occ.filter(o=>o.patternId&&r.core.includes(o.patternId)).map(o=>o.day).sort().pop()||r.lastAt;
  // Resting: not done for 8 weeks. Nothing is said about it; the routine just waits, so a break never piles up.
  const resting=!!last&&(Date.parse(today)-Date.parse(last))/864e5>56;
  return {id:r.id,name:r.name,when:whenText(r.weekday,r.window),next:r.paused||resting?null:nextOpportunity(r.weekday,today),paused:r.paused,source:r.source,
   core:labels(r.core),usual:labels(r.usual),conditional:labels(r.conditional),prep:labels(r.prep||[]),lastAt:last||null,resting,
   open:open.filter(t=>t.routineId===r.id||(!t.routineId&&!t.repeat&&members.includes(matchTask(t.title,s.mappings)?.pattern.id||''))).slice(0,8).map(t=>({id:t.id,title:t.title}))};});
 let discovery:Discovery|null=null;
 const mode=activeDayMode(p,today);
 for(const c of pic.candidates){
  if(s.routines.some(r=>r.core.join()===c.core.join()||r.core.some(x=>c.core.includes(x))))continue;
  const key=`routine:${c.key}`;const seenToday=s.today?.date===today&&(s.today.keys||[]).includes(key);
  if(!seenToday&&!mayAsk(s,key,{today,now,evidence:c.days,dayMode:mode,dayModeToday:!!mode}).ok)continue;
  if(seenToday&&(s.off||s.turned[key]))continue;
  discovery={key:c.key,name:c.name,when:whenText(c.weekday,c.window),core:labels(c.core),usual:labels(c.usual),conditional:labels(c.conditional),days:c.days};
  if(!seenToday&&mark){s={...shown(s,today)};s={...s,today:{...s.today!,keys:[...(s.today!.keys||[]),key]}};await save(store,p,s);}
  break;}
 return {on:true,off:s.off,routines,discovery,maybe:await maybeRoutines(store,s,open,p),leverage:flags.rhythmLeverage()};
}

/** Ideas for taking a job off her mind for good (flag rhythmLeverage, off by default). Ideas only: nothing is bought or booked. */
export function leverageFor(patternId:string){const p=patternById(patternId);if(!p||!flags.rhythmLeverage())return null;return {label:p.label,...p.leverage};}

const id=z.string().min(1).max(200);
export const answerSchema=z.discriminatedUnion('action',[
 z.object({action:z.literal('add_to_routine'),key:id,taskId:id,routineId:id.nullable().optional(),candidate:id.nullable().optional()}).strict(),
 z.object({action:z.literal('keep_routine'),candidate:id,name:z.string().max(60).nullable().optional()}).strict(),
 z.object({action:z.enum(['not_now','never']),key:id}).strict(),
 z.object({action:z.literal('repeat_set'),key:id}).strict(),
 z.object({action:z.enum(['pause','resume','remove']),routineId:id}).strict(),
 z.object({action:z.literal('rename'),routineId:id,name:z.string().min(1).max(60)}).strict(),
 z.object({action:z.enum(['off','on'])}).strict(),
]);
