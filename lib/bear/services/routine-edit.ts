// Saving how a routine fits her week, from Bear Brain's Routines list (a question she answered or skipped, or the routine's
// edit panel). The date and time follow what she chose: the next occurrence moves to one of her days (and into term, for a
// school-day routine), and a time of day sets the time it's due. The reminder follows through updateTask, as for any edit.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {addDays,todayISO} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import {updateTask} from './task-edit.ts';
import {ConfirmError} from './task-inference.ts';
import {AU_STATES} from '../understand/school-terms.ts';
import {PART_TIME,QUESTION_IDS,collectionAfter,firstOccurrence,putOutDays,routineKey,type BinSettings,type RoutineSettings} from '../understand/routine-settings.ts';

const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const routineSchema=z.object({
 days:z.array(z.number().int().min(0).max(6)).max(7).nullable().optional(),
 part:z.enum(['morning','afternoon','evening','any']).nullable().optional(),
 monthDay:z.number().int().min(1).max(31).nullable().optional(),
 school:z.object({
  system:z.enum(['state','catholic','independent','every']),
  state:z.enum(AU_STATES as [string,...string[]]).nullable().optional(),
  terms:z.array(z.object({start:date,end:date}).strict()).max(8).nullable().optional(),
  name:z.string().trim().max(100).nullable().optional(),
 }).strict().nullable().optional(),
 // Her school's name, for Bear to look up its own term dates (services/routine-lookup.ts).
 schoolName:z.string().trim().min(2).max(100).optional(),
 // Bins: the collection day(s). They go out the evening before.
 collect:z.array(z.number().int().min(0).max(6)).min(1).max(7).nullable().optional(),
 // Her suburb, for Bear to look up the council's bin weeks; and her answer about which bins go out this week.
 suburb:z.string().trim().min(2).max(80).optional(),
 binWeek:z.enum(['yes','swap','recycling','green','none']).optional(),
 asked:z.array(z.enum(QUESTION_IDS)).max(QUESTION_IDS.length).optional(),
}).strict();
export type RoutineInput=z.infer<typeof routineSchema>;

export async function setRoutine(store:BearStore,taskId:string,input:RoutineInput,now=new Date()):Promise<Task>{
 const task=await store.get('tasks',taskId);
 if(!task||task.status!=='open')throw new ConfirmError('Bear couldn’t find that routine.',404,'not_found');
 if(!task.repeat)throw new ConfirmError('That one doesn’t repeat.',400,'not_routine');
 const before=task.routine||{};const r:RoutineSettings={...before,key:before.key??routineKey(task)};
 if(input.days!==undefined)r.days=input.days?.length?[...new Set(input.days)].sort():null;
 if(input.part!==undefined)r.part=input.part;
 if(input.monthDay!==undefined)r.monthDay=input.monthDay;
 if(input.school!==undefined){
  const terms=input.school?.terms?.filter(t=>t.start<=t.end).sort((a,b)=>a.start.localeCompare(b.start))||null;
  const was=before.school;const same=JSON.stringify(terms?.length?terms:null)===JSON.stringify(was?.terms||null);
  r.school=input.school?{system:input.school.system as NonNullable<RoutineSettings['school']>['system'],state:(input.school.state??null) as NonNullable<RoutineSettings['school']>['state'],terms:terms?.length?terms:null,
   // Her school's name stays unless she changed it; where the dates came from stays only while they're the same dates.
   name:input.school.name!==undefined?input.school.name||null:was?.name??null,...(same&&was?.source?{source:was.source,looked:was.looked??null}:{})}:null;
 }
 if(input.schoolName)r.school={...(r.school||{system:'independent'}),name:input.schoolName,looked:null,source:null};
 if(input.collect!==undefined){
  const collect=input.collect?.length?[...new Set(input.collect)].sort():null;
  r.bins=collect?{...(before.bins||{}),collect}:null;
  if(collect){r.days=putOutDays(collect);if(input.part===undefined&&!r.part)r.part='evening';}
 }
 if(input.suburb){const b:BinSettings={collect:r.bins?.collect||[],suburb:input.suburb,confirmed:false};r.bins=b;}
 if(input.asked?.length)r.asked=[...new Set([...(before.asked||[]),...input.asked])];
 await store.update('tasks',task.id,{routine:r});
 // The date and time she chose. A time she typed herself (not one of the day-part times) is kept when she says "any time".
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney';
 const patch:{dueAt?:string|null;dueTime?:string|null}={};
 const today=todayISO(tz,now);
 if(input.days!==undefined||input.monthDay!==undefined||input.school!==undefined||input.collect!==undefined){
  const due=firstOccurrence(today,task.repeat,r,task.dueAt);if(due!==task.dueAt)patch.dueAt=due;
 }
 const part=input.part!==undefined?input.part:input.collect?.length&&r.part==='evening'&&!before.part?'evening':undefined;
 if(part!==undefined){
  const time=part&&part!=='any'?PART_TIME[part]:Object.values(PART_TIME).includes(task.dueTime||'')?null:task.dueTime??null;
  if(time!==(task.dueTime??null))patch.dueTime=time;
 }
 if(input.binWeek&&r.bins){r.bins=binWeek(r.bins,input.binWeek,collectionAfter(patch.dueAt??task.dueAt??addDays(today,-1),r.bins));await store.update('tasks',task.id,{routine:r});}
 if(Object.keys(patch).length)return updateTask(store,task.id,patch);
 return (await store.get('tasks',task.id))||task;
}

// Her answer about which bins go out at the next collection: it sets which week is which (the council's lists where Bear found
// them, the usual yellow and green otherwise). Pure.
export function binWeek(b:BinSettings,answer:'yes'|'swap'|'recycling'|'green'|'none',next:string):BinSettings{
 if(answer==='yes')return {...b,confirmed:true};
 if(answer==='swap')return {...b,anchor:b.anchor?addDays(b.anchor,7):null,confirmed:true};
 const weekly=b.weekly?.length?b.weekly:['Red general waste'];
 if(answer==='none')return {...b,weekly,weekA:null,weekB:null,anchor:null,confirmed:true};
 const weekA=b.weekA?.length?b.weekA:['Yellow recycling'],weekB=b.weekB?.length?b.weekB:['Green garden waste'];
 const aIsRecycling=/recycl|yellow/i.test(weekA.join(' '))||!/recycl|yellow/i.test(weekB.join(' '));
 const onA=(answer==='recycling')===aIsRecycling;
 return {...b,weekly,weekA,weekB,anchor:onA?next:addDays(next,-7),confirmed:true};
}
