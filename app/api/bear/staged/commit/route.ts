import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {commitBatch} from '@/lib/bear/agent/staged';
export const dynamic='force-dynamic';
// One Approve on a triage batch: committed atomically (bear_commit_staged_batch) where the database has it; items she
// removed are dropped with their tasks. The key makes a repeated tap a no-op.
const schema=z.object({batchIds:z.array(z.string().uuid()).min(1).max(8),drop:z.array(z.string().uuid()).max(80).default([])}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const {batchIds,drop}=schema.parse(await readJson(req));const out=[];
 for(const b of batchIds)out.push(await commitBatch(store,b,{commitKey:`approve:${b}`,drop}));
 return json({results:out});
},{write:true});
