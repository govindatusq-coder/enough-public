// Mirrors a responsibility's agent state into the indexed tables (goals, evidence, watches) when they exist. Best effort by
// design: the task's own agent state is the source of truth, so a missing table (migration not applied yet) or a failed
// write never breaks the person's action. Evidence rows are append-only and keyed by where the evidence came from.
import {createHash} from 'node:crypto';
import {StoreError,type BearStore,type TableName} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {goalVerified,nextEscalation} from './goals.ts';
import {evidenceBadge} from './sync.ts';
import type {GoalRow,EvidenceRow,WatchRow} from './rows.ts';

const missing=new Set<TableName>();
const uuidOf=(s:string)=>{const h=createHash('sha256').update(s).digest('hex');return `${h.slice(0,8)}-${h.slice(8,12)}-5${h.slice(13,16)}-a${h.slice(17,20)}-${h.slice(20,32)}`;};
async function attempt<T>(table:TableName,fn:()=>Promise<T>):Promise<T|null>{
 if(missing.has(table))return null;
 try{return await fn();}catch(e){if(e instanceof StoreError&&e.code==='unavailable')missing.add(table);return null;}
}
export async function mirrorAgent(store:BearStore,t:Task):Promise<void>{
 const s=t.agent;if(!s)return;const at=new Date().toISOString();
 if(s.goal){const g=s.goal;const badge=evidenceBadge(s);
  const row:GoalRow={id:t.id,userId:store.userId,createdAt:t.createdAt,updatedAt:at,taskId:t.id,workflowKey:s.workflowKey||null,routeKey:s.routeKey||null,
   status:t.status!=='open'?'closed':goalVerified(g)?'verified':badge==='reported'?'reported':badge==='awaiting'?'awaiting':'open',riskTier:s.riskTier||null,
   audience:s.facts.audience?.value==='private'||s.workflow==='agenda'?'private':'external',nextEscalation:nextEscalation(g),goal:g};
  await attempt('goals',async()=>{const cur=await store.get('goals',t.id);if(cur)await store.update('goals',t.id,row);else await store.insert('goals',row);});
  await attempt('evidence_records',async()=>{
   const have=new Set((await store.list('evidence_records',{where:[{column:'goal_id',value:t.id}]})).map(r=>r.id));
   for(const n of g.nodes)for(const e of n.evidence){const id=uuidOf(`${t.id}|${n.id}|${e.source}|${e.kind}`);if(have.has(id))continue;
    const r:EvidenceRow={id,userId:store.userId,createdAt:at,updatedAt:at,goalId:t.id,nodeId:n.id,kind:e.kind,subject:e.subject,simulated:!!e.simulated,at:e.at,source:e.source,ref:e.ref??null};
    await store.insert('evidence_records',r);}
  });
 }
 for(const w of s.watches||[])await attempt('watches',async()=>{
  const r:WatchRow={id:w.id,userId:store.userId,createdAt:at,updatedAt:at,taskId:t.id,kind:w.kind,status:w.status,nextCheckAt:w.nextCheckAt,latestSafeEscalation:w.latestSafeEscalation,watch:w};
  const cur=await store.get('watches',w.id);if(cur)await store.update('watches',w.id,r);else await store.insert('watches',r);
 });
}
export const mirrorTablesMissing=()=>[...missing];
