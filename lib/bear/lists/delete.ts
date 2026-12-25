// Delete a list from Bear Brain. What was on it either goes back to My Brain Dump, or is put away as not needed (kept on
// record, so Undo can bring it all back). Nothing is erased outright.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {listsOf,type BearList} from '../board/logic.ts';
import {dropTask} from '../services/completion.ts';

export const deleteListSchema=z.object({items:z.enum(['keep','drop']).default('keep')}).strict();
export const restoreListSchema=z.object({list:z.object({id:z.string().min(1).max(60),title:z.string().min(1).max(40),icon:z.string().min(1).max(8),order:z.number(),
 subs:z.array(z.string().max(40)).max(40).optional(),master:z.boolean().optional(),regulars:z.array(z.string().max(80)).max(80).optional(),masterAsked:z.boolean().optional()}).strict(),
 moved:z.array(z.string().max(60)).max(500),dropped:z.array(z.string().max(60)).max(500),also:z.array(z.string().max(60)).max(500).default([])}).strict();

export async function deleteList(store:BearStore,listId:string,items:'keep'|'drop'){
 const p=await ensureProfile(store);const lists=listsOf(p);const list=lists.find(l=>l.id===listId);if(!list)throw new Error('not_found');
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const moved:string[]=[],dropped:string[]=[],also:string[]=[];
 for(const t of open){
  if(t.listId===listId){
   if(items==='drop'){await dropTask(store,t.id);dropped.push(t.id);}
   else{await store.update('tasks',t.id,{listId:null,subList:null});moved.push(t.id);}
  }else if(t.alsoIn?.includes(listId)){const rest=t.alsoIn.filter(x=>x!==listId);await store.update('tasks',t.id,{alsoIn:rest.length?rest:null});also.push(t.id);}
 }
 const fresh=await ensureProfile(store);
 await store.update('profiles',fresh.id,{lists:listsOf(fresh).filter(l=>l.id!==listId),...(fresh.lastRoute?.listId===listId?{lastRoute:null}:{})});
 return {list,moved,dropped,also};
}

// Undo: the list comes back where it was, with everything that was on it.
export async function restoreDeletedList(store:BearStore,input:z.infer<typeof restoreListSchema>){
 const p=await ensureProfile(store);const lists=listsOf(p);
 if(!lists.some(l=>l.id===input.list.id)){const back:BearList={...input.list};await store.update('profiles',p.id,{lists:[...lists,back].sort((a,b)=>a.order-b.order)});}
 for(const id of input.moved){const t=await store.get('tasks',id);if(t&&t.status==='open'&&!t.listId)await store.update('tasks',id,{listId:input.list.id});}
 for(const id of input.dropped){const t=await store.get('tasks',id);if(t&&t.status==='dropped')await store.update('tasks',id,{status:'open',listId:input.list.id});}
 for(const id of input.also){const t=await store.get('tasks',id);if(t&&t.status==='open'&&!(t.alsoIn||[]).includes(input.list.id))await store.update('tasks',id,{alsoIn:[...(t.alsoIn||[]),input.list.id]});}
 return {ok:true};
}
