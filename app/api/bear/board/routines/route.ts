import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {ROUTINE_CHIPS,startRoutines} from '@/lib/bear/understand/routines';
export const dynamic='force-dynamic';
// Onboarding's "What keeps coming round?": start the routines she tapped (only the known chips; anything else is ignored).
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const body=await readJson(req,1024) as {keys?:unknown};
 if(!Array.isArray(body.keys)||body.keys.length>ROUTINE_CHIPS.length||!body.keys.every(k=>typeof k==='string'))throw new HttpError('Check the details and try again.',400);
 return json({started:await startRoutines(store,body.keys as string[])},201);
},{write:true});
