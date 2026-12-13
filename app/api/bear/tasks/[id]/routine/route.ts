import {json,readJson,withBear} from '@/lib/bear/server/context';
import {routineSchema,setRoutine} from '@/lib/bear/services/routine-edit';
import {lookupBins,lookupTerms} from '@/lib/bear/services/routine-lookup';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';
export const maxDuration=120;
// How a routine fits her week: days, time of day, school terms, bins, or a question she skipped (Bear Brain's Routines list).
// Naming her school or suburb also looks up its term dates or the council's bin weeks (one web lookup, only with AI on).
export const PATCH=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;const input=routineSchema.parse(await readJson(req,4096));
 let task=await setRoutine(store,id,input);
 if(input.schoolName||input.suburb){
  const researcher=(await agentDeps(store)).researcher??null;
  if(input.schoolName)task=await lookupTerms(store,task,researcher);
  if(input.suburb)task=await lookupBins(store,task,researcher);
 }
 return json({task});
},{write:true});
