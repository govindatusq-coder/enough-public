// Master lists and repeats, answered from Drop Bear's two quick questions (lib/bear/understand/drop-asks.ts).
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {listsOf} from '../board/logic.ts';
import {createOne} from '../board/service.ts';
import {sortOne} from '../services/sorter.ts';
import {todayISO} from '../domain/dates.ts';
import {applyWhen,REPEATS,type Repeat} from '../services/when.ts';
import {ConfirmError} from '../services/task-inference.ts';

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
export const repeatSchema=z.object({repeat:z.enum(REPEATS).nullable()}).strict();
export const masterSchema=z.object({action:z.enum(['keep','skip','refill','stop'])}).strict();

/** "Every month": it repeats from its date, or from today when it has none (she needs it now; the next one comes after). */
export async function setRepeat(store:BearStore,taskId:string,repeat:Repeat|null,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t)throw new Error('not_found');
 if(t.status!=='open')throw new ConfirmError('Only open things can repeat.',400,'not_open');
 if(!repeat){await store.update('tasks',taskId,{repeat:null});return store.get('tasks',taskId);}
 const p=await ensureProfile(store);const date=t.dueAt||todayISO(p.lifeRhythm?.timezone||'Australia/Sydney',now);
 await applyWhen(store,[taskId],{date,time:t.dueTime??null,urgent:false,repeat,early:null},now);
 return store.get('tasks',taskId);
}

/** Keep a list as a master list (its regulars are what's on it now), say not now, put the regulars back, or stop. */
export async function masterList(store:BearStore,listId:string,action:z.infer<typeof masterSchema>['action'],now=new Date()){
 const p=await ensureProfile(store);const lists=listsOf(p);const l=lists.find(x=>x.id===listId);if(!l)throw new Error('not_found');
 const open=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).filter(t=>t.listId===listId);
 const save=(patch:Partial<typeof l>)=>store.update('profiles',p.id,{lists:lists.map(x=>x.id===listId?{...x,...patch}:x)});
 if(action==='skip'){await save({masterAsked:true});return {list:{...l,masterAsked:true},added:0};}
 if(action==='stop'){await save({master:false,masterAsked:true});return {list:{...l,master:false},added:0};}
 if(action==='keep'){
  const regs=[...(l.regulars||[])];for(const t of open)if(!regs.some(r=>norm(r)===norm(t.title)))regs.push(t.title);
  await save({master:true,regulars:regs.slice(0,80),masterAsked:true});return {list:{...l,master:true,regulars:regs},added:0};
 }
 // Refill: the regulars that aren't on the list right now come back, ready to tick.
 if(!l.master||!l.regulars?.length)throw new ConfirmError('This list has no regulars yet.',400,'no_regulars');
 const today=todayISO(p.lifeRhythm?.timezone||'Australia/Sydney',now);let rank=open.length;let added=0;
 for(const r of l.regulars){if(open.some(t=>norm(t.title)===norm(r)))continue;await createOne(store,sortOne(r,today),null,today,rank++,listId,now);added++;}
 return {list:l,added};
}
