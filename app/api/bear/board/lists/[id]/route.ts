import {json,withBear} from '@/lib/bear/server/context';
import {deleteList,deleteListSchema} from '@/lib/bear/lists/delete';
export const dynamic='force-dynamic';
// Delete a list: its things go back to My Brain Dump (items: keep) or are put away as not needed (items: drop).
export const DELETE=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;
 const items=deleteListSchema.parse({items:new URL(req.url).searchParams.get('items')||'keep'}).items;return json(await deleteList(store,id,items));});
