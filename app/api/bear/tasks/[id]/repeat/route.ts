import {json,readJson,withBear} from '@/lib/bear/server/context';
import {repeatSchema,setRepeat} from '@/lib/bear/lists/master';
export const dynamic='force-dynamic';
// Drop Bear's "Does this come round regularly?": every week, month… (or not).
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;return json({task:await setRepeat(store,id,repeatSchema.parse(await readJson(req)).repeat)});});
