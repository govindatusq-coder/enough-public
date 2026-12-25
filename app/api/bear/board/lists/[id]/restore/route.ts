import {json,readJson,withBear} from '@/lib/bear/server/context';
import {restoreDeletedList,restoreListSchema} from '@/lib/bear/lists/delete';
export const dynamic='force-dynamic';
// Undo a deleted list.
export const POST=(req:Request)=>withBear(req,async({store})=>json(await restoreDeletedList(store,restoreListSchema.parse(await readJson(req,200000)))));
