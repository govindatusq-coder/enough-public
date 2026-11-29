import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {chooseList} from '@/lib/bear/lists/service';
export const dynamic='force-dynamic';
// She picked which list the things Bear wasn't sure about belong in.
export const POST=(req:Request)=>withBear(req,async({store})=>{const {captureId,listId}=z.object({captureId:z.string().uuid(),listId:z.string().min(1).max(60)}).strict().parse(await readJson(req));return json(await chooseList(store,captureId,listId));},{write:true});
