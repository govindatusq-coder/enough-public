import {json,readJson,withBear} from '@/lib/bear/server/context';
import {masterList,masterSchema} from '@/lib/bear/lists/master';
export const dynamic='force-dynamic';
// A master list: keep it (its regulars are remembered), not now, put the regulars back on, or stop.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;return json(await masterList(store,id,masterSchema.parse(await readJson(req)).action));});
