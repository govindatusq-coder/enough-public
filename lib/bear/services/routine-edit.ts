// Saving how a routine fits her week, from Bear Brain's Routines list (a question she answered or skipped, or the routine's
// edit panel). The date and time follow what she chose: the next occurrence moves to one of her days (and into term, for a
// school-day routine), and a time of day sets the time it's due. The reminder follows through updateTask, as for any edit.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {todayISO} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import {updateTask} from './task-edit.ts';
import {ConfirmError} from './task-inference.ts';
import {AU_STATES} from '../understand/school-terms.ts';
import {PART_TIME,QUESTION_IDS,firstOccurrence,routineKey,type RoutineSettings} from '../understand/routine-settings.ts';

const date=z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
export const routineSchema=z.object({
 days:z.array(z.number().int().min(0).max(6)).max(7).nullable().optional(),
 part:z.enum(['morning','afternoon','evening','any']).nullable().optional(),
 monthDay:z.number().int().min(1).max(31).nullable().optional(),
 school:z.object({
  system:z.enum(['state','catholic','independent','every']),
  state:z.enum(AU_STATES as [string,...string[]]).nullable().optional(),
  terms:z.array(z.object({start:date,end:date}).strict()).max(8).nullable().optional(),
 }).strict().nullable().optional(),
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
  r.school=input.school?{system:input.school.system as NonNullable<RoutineSettings['school']>['system'],state:(input.school.state??null) as NonNullable<RoutineSettings['school']>['state'],terms:terms?.length?terms:null}:null;
 }
 if(input.asked?.length)r.asked=[...new Set([...(before.asked||[]),...input.asked])];
 await store.update('tasks',task.id,{routine:r});
 // The date and time she chose. A time she typed herself (not one of the day-part times) is kept when she says "any time".
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney';
 const patch:{dueAt?:string|null;dueTime?:string|null}={};
 if(input.days!==undefined||input.monthDay!==undefined||input.school!==undefined){
  const due=firstOccurrence(todayISO(tz,now),task.repeat,r,task.dueAt);if(due!==task.dueAt)patch.dueAt=due;
 }
 if(input.part!==undefined){
  const time=input.part&&input.part!=='any'?PART_TIME[input.part]:Object.values(PART_TIME).includes(task.dueTime||'')?null:task.dueTime??null;
  if(time!==(task.dueTime??null))patch.dueTime=time;
 }
 if(Object.keys(patch).length)return updateTask(store,task.id,patch);
 return (await store.get('tasks',task.id))||task;
}
