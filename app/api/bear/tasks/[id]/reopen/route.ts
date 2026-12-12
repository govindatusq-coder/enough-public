import {json,withBear} from '@/lib/bear/server/context';
import {reopenTask} from '@/lib/bear/services/task-edit';
import {purchaseAfter} from '@/lib/bear/server/purchase';
export const dynamic='force-dynamic';
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;const task=await reopenTask(store,id);purchaseAfter(store,[id]);return json({task});});
