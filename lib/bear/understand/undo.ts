// One-tap Undo for a drop. Before Drop Bear acts, the route takes a snapshot of her jobs and lists; afterwards it records
// what that one drop changed: jobs it made (list items are jobs too), jobs it changed (ticked off, re-dated, noted), and
// lists it started. Undo puts all of that back. What she has changed herself since is left alone and said so: Undo never
// overwrites her own edit. The capture (her words) stays in history, as it does when a job is deleted. Kept for the last
// three drops, for two hours.
import type {BearStore} from '../store/store.ts';
import {newId} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {deleteTask} from '../services/task-edit.ts';
import {listsOf,STARTER_LISTS} from '../board/logic.ts';

export interface DropUndo{id:string;at:string;created:{id:string;updatedAt:string}[];changed:{id:string;updatedAt:string;before:Task}[];lists:string[];undoneAt?:string|null}
export interface DropSnapshot{tasks:Map<string,Task>;lists:Set<string>}
export const UNDO_FOR_MS=2*60*60*1000;
const KEEP=3;

export async function snapshotForUndo(store:BearStore):Promise<DropSnapshot>{
 const tasks=await store.list('tasks');const p=await ensureProfile(store);
 return {tasks:new Map(tasks.map(t=>[t.id,structuredClone(t)])),lists:new Set(listsOf(p).map(l=>l.id))};
}

// What changed between the snapshot and now. Returns the undo id, or null when the drop changed nothing.
export async function recordDrop(store:BearStore,before:DropSnapshot,now=new Date()):Promise<string|null>{
 const after=await store.list('tasks');const p=await ensureProfile(store);
 const created:DropUndo['created']=[];const changed:DropUndo['changed']=[];
 for(const t of after){const was=before.tasks.get(t.id);
  if(!was)created.push({id:t.id,updatedAt:t.updatedAt});
  else if(was.updatedAt!==t.updatedAt||JSON.stringify(was)!==JSON.stringify(t))changed.push({id:t.id,updatedAt:t.updatedAt,before:was});}
 const lists=listsOf(p).map(l=>l.id).filter(id=>!before.lists.has(id));
 if(!created.length&&!changed.length&&!lists.length)return null;
 const rec:DropUndo={id:newId(),at:now.toISOString(),created,changed,lists,undoneAt:null};
 const keep=(p.dropUndo||[]).filter(d=>now.getTime()-Date.parse(d.at)<UNDO_FOR_MS&&!d.undoneAt).slice(-(KEEP-1));
 await store.update('profiles',p.id,{dropUndo:[...keep,rec]});
 return rec.id;
}

export class UndoError extends Error{readonly status:number;readonly code:string;constructor(message:string,status=400,code='invalid'){super(message);this.status=status;this.code=code;}}

export async function undoDrop(store:BearStore,id:string,now=new Date()){
 const p=await ensureProfile(store);const rec=(p.dropUndo||[]).find(d=>d.id===id);
 if(!rec)throw new UndoError('That drop can’t be undone any more.',404,'not_found');
 if(rec.undoneAt)throw new UndoError('That drop has already been undone.',409,'already_undone');
 if(now.getTime()-Date.parse(rec.at)>UNDO_FOR_MS)throw new UndoError('That drop is too old to undo. You can still edit or delete each thing.',410,'expired');
 let removed=0,restored=0;const kept:string[]=[];
 for(const c of rec.created){const t=await store.get('tasks',c.id);if(!t)continue;
  if(t.updatedAt!==c.updatedAt){kept.push(t.title);continue;}
  await deleteTask(store,t.id).catch(()=>null);removed++;}
 for(const c of rec.changed){const t=await store.get('tasks',c.id);if(!t)continue;
  if(t.updatedAt!==c.updatedAt){kept.push(t.title);continue;}
  // A job this drop ticked off goes back to open: the completion (and its win) that drop recorded goes too.
  if(c.before.status!==t.status)for(const done of await store.list('completions',{where:[{column:'task_id',value:t.id}]})){
   if(Date.parse(done.completedAt)>=Date.parse(rec.at)-1000){for(const w of await store.list('wins',{where:[{column:'completion_id',value:done.id}]}))await store.remove('wins',w.id);await store.remove('completions',done.id);}}
  const patch:Record<string,unknown>={...c.before};for(const k of Object.keys(t))if(!(k in c.before))patch[k]=undefined;
  await store.update('tasks',t.id,patch as Partial<Task>);restored++;}
 // Lists that drop started go if nothing is left in them.
 const open=await store.list('tasks');
 // Her lists as she sees them (Bear's starting lists when she has never changed them): only a list that drop started, now
 // empty, goes. Bear's own starting lists never do.
 const mine=listsOf(p);const keepAlways=(id:string)=>STARTER_LISTS.some(l=>l.id===id);
 const lists=mine.filter(l=>keepAlways(l.id)||!rec.lists.includes(l.id)||open.some(t=>t.listId===l.id||(Array.isArray(t.alsoIn)&&t.alsoIn.includes(l.id))));
 // Her lists are only written when one actually goes: Bear's unsaved starting lists stay unsaved.
 await store.update('profiles',p.id,{...(lists.length<mine.length?{lists}:{}),dropUndo:(p.dropUndo||[]).map(d=>d.id===id?{...d,undoneAt:now.toISOString()}:d)});
 return {removed,restored,kept,listsRemoved:mine.length-lists.length};
}
