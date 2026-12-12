// "What keeps coming round?": onboarding's tap chips. Each tap starts a routine straight away (it shows under Routines in
// Bear Brain, Every day / week / month), with no day yet. When she later tells Drop Bear the detail ("bins go out every
// Tuesday"), that routine takes the starter's place: the starter is set aside (archived, so Undo can bring it back), never
// kept twice. Nothing here is asked again later, and nothing is switched on (no reminders: a starter has no date).
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import type {Repeat} from '../services/when.ts';
import {addOne} from '../board/service.ts';

import {ROUTINE_CHIPS} from './routine-chips.ts';
export {ROUTINE_CHIPS};

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

// Start the routines she tapped. One she already has (an open job of that name, or a routine that already covers it) is
// left as it is. Returns what was started.
export async function startRoutines(store:BearStore,keys:string[],now=new Date()):Promise<{id:string;title:string;repeat:Repeat}[]>{
 const chips=ROUTINE_CHIPS.filter(c=>keys.includes(c.key));if(!chips.length)return [];
 const open=(await store.list('tasks')).filter(t=>t.status==='open');const out:{id:string;title:string;repeat:Repeat}[]=[];
 for(const c of chips){
  if(open.some(t=>norm(t.title)===norm(c.title)||(t.repeat&&c.match.test(t.title))))continue;
  const t=await addOne(store,{title:c.title,listId:null},now);
  await store.update('tasks',t.id,{repeat:c.repeat,routineStarter:c.key});
  out.push({id:t.id,title:c.title,repeat:c.repeat});
 }
 return out;
}

// A routine she has just given the detail for: the starter it fills in (same kind of job), set aside. Returns it, if any.
// A starter she has already set up in Bear Brain (days, time, school terms) is hers now and is never set aside.
export async function fillStarter(store:BearStore,routine:Pick<Task,'id'|'title'>):Promise<Task|null>{
 const starters=(await store.list('tasks')).filter(t=>t.status==='open'&&t.routineStarter&&!t.routine&&t.id!==routine.id);
 const hit=starters.find(t=>ROUTINE_CHIPS.find(c=>c.key===t.routineStarter)?.match.test(routine.title));
 if(!hit)return null;
 await store.update('tasks',hit.id,{status:'archived'});
 return hit;
}
