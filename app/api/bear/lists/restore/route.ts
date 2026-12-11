import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {restoreList} from '@/lib/bear/lists/archive';
export const dynamic='force-dynamic';
// Bring back a list that finished and put itself away (Finished lists, in Bear Brain).
export const POST=(req:Request)=>withBear(req,async({store})=>{const {listId}=z.object({listId:z.string().min(1).max(60)}).strict().parse(await readJson(req));
 const list=await restoreList(store,listId);return list?json({list}):json({error:'That list isn’t in Finished lists any more.'},404);},{write:true});
