// Staged triage batches: what Bear read from a photo, PDF or forwarded email, checked by the deterministic critic (duplicates
// within ±48h, clashes and tight transit), shown as one batch with amber pills, and approved in one tap. Approval goes
// through the bear_commit_staged_batch database function when it exists (one transaction); otherwise the same steps run
// here, idempotently, so approving twice never changes anything twice.
import {createHash} from 'node:crypto';
import {newId,StoreError,type BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {conflictsFor,type ConflictFlag,type Existing} from './deterministicCritic.ts';
import type {StagedRow} from './rows.ts';

export interface StageItem{ref:string;taskId:string|null;title:string;dueAt:string|null;dueTime?:string|null;minutes?:number|null;location?:string|null;already?:boolean}
const key=(batch:string,i:StageItem)=>createHash('sha256').update(`${batch}|${i.taskId||i.title}`).digest('hex').slice(0,40);
const existingFrom=(tasks:Task[],skip:Set<string>):Existing[]=>tasks.filter(t=>!skip.has(t.id)).map(t=>({id:t.id,title:t.title,dueAt:t.dueAt,dueTime:t.dueTime??null,minutes:t.estimatedMinutes??null,location:t.location??null}));

// Flags for each item against everything else she has open (never against the batch's own new tasks).
export async function stageBatch(store:BearStore,items:StageItem[],now=new Date()):Promise<{batchId:string;flags:Record<string,ConflictFlag[]>;stored:boolean}>{
 const batchId=newId();const mine=new Set(items.map(i=>i.taskId).filter((x):x is string=>!!x));
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const existing=existingFrom(open,mine);const flags:Record<string,ConflictFlag[]>={};
 for(const i of items){const f=conflictsFor({ref:i.ref,title:i.title,dueAt:i.dueAt,dueTime:i.dueTime,minutes:i.minutes,location:i.location},existing)
  // Something Bear already merged into an existing task is reported as such by triage itself; no duplicate pill for it.
  .filter(x=>!(i.already&&x.kind==='duplicate'));flags[i.ref]=f;}
 let stored=true;const at=now.toISOString();
 try{for(const i of items){const row:StagedRow={id:newId(),userId:store.userId,createdAt:at,updatedAt:at,batchId,taskId:i.taskId,status:'staged',idempotencyKey:key(batchId,i),title:i.title,flags:flags[i.ref],write:!flags[i.ref].some(f=>f.kind==='duplicate')};await store.insert('staged_actions',row);}}
 catch(e){if(e instanceof StoreError&&e.code==='unavailable')stored=false;else throw e;}
 return {batchId,flags,stored};
}
// Approve: commit everything she kept, drop what she removed (and its task), atomically where the database allows.
export async function commitBatch(store:BearStore,batchId:string,o:{commitKey:string;drop:string[]}):Promise<{already:boolean;committed:number;dropped:number;via:'database'|'app'|'none'}>{
 const rows=await store.list('staged_actions',{where:[{column:'batch_id',value:batchId}]}).catch(e=>{if(e instanceof StoreError&&e.code==='unavailable')return null;throw e;});
 if(!rows)return {already:false,committed:0,dropped:0,via:'none'};   // no staging table yet: the tasks were already saved as shown
 const dropIds=rows.filter(r=>r.taskId&&o.drop.includes(r.taskId)).map(r=>r.id);
 if(store.rpc){try{const r=await store.rpc('bear_commit_staged_batch',{p_batch:batchId,p_key:o.commitKey,p_drop:dropIds}) as {already:boolean;committed?:number;dropped?:number};
   return {already:r.already,committed:r.committed||0,dropped:r.dropped||0,via:'database'};}catch(e){if(!(e instanceof StoreError))throw e;}}
 if(rows.some(r=>r.status!=='staged'&&r.commitKey===o.commitKey))return {already:true,committed:0,dropped:0,via:'app'};
 let committed=0,dropped=0;
 for(const r of rows.filter(x=>x.status==='staged')){
  if(dropIds.includes(r.id)){await store.update('staged_actions',r.id,{status:'dropped',commitKey:o.commitKey});if(r.taskId)await store.update('tasks',r.taskId,{status:'dropped'}).catch(()=>null);dropped++;}
  else{await store.update('staged_actions',r.id,{status:'committed',commitKey:o.commitKey});committed++;}
 }
 return {already:false,committed,dropped,via:'app'};
}
