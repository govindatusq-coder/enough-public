import {json,readJson,withBear} from '@/lib/bear/server/context';
import {reportPrepared,reportPreparedSchema} from '@/lib/bear/rre/service';
export const dynamic='force-dynamic';
// "Something's wrong" or "Dismiss" on what Bear prepared for this job.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;return json(await reportPrepared(store,id,reportPreparedSchema.parse(await readJson(req,2048))));},{write:true});
