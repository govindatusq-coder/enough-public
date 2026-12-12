import {json,readJson,withBear} from '@/lib/bear/server/context';
import {routineSchema,setRoutine} from '@/lib/bear/services/routine-edit';
export const dynamic='force-dynamic';
// How a routine fits her week: days, time of day, school terms, or a question she skipped (Bear Brain's Routines list).
export const PATCH=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;return json({task:await setRoutine(store,id,routineSchema.parse(await readJson(req,4096)))});
},{write:true});
