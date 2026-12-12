import {json,readJson,withBear} from '@/lib/bear/server/context';
import {CapacityError,capacityHistory,outcomeFeedback,capacityStatus,deleteAnswers,markPrompt,recordAssessment,setPrefs} from '@/lib/bear/capacity/service';
export const dynamic='force-dynamic';
// Headspace questions (Cognitive Capacity Engine). GET ?surface=… says whether one optional question may be asked there (and its
// wording); GET ?view=history is her own record. POST records answers or a "not now"; PUT changes her preferences; DELETE
// removes every answer. Nothing here is ever needed to use Bear.
const SURFACES=new Set(['onboarding','lighten_load','after_help','settings']);
export const GET=(req:Request)=>withBear(req,async({store})=>{
 const q=new URL(req.url).searchParams;
 if(q.get('view')==='history')return json(await capacityHistory(store));
 if(q.get('view')==='feedback')return json({feedback:await outcomeFeedback(store)});
 const surface=q.get('surface')||'';if(!SURFACES.has(surface))return json({error:'Unknown surface.'},400);
 return json(await capacityStatus(store,surface as 'lighten_load',{busy:q.get('busy')==='1'}));
});
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const {action,...rest}=await readJson(req,4096) as {action?:string}&Record<string,unknown>;
 try{
  if(action==='record')return json(await recordAssessment(store,rest as never));
  if(action==='mark')return json(await markPrompt(store,rest as never));
  return json({error:'Unknown action.'},400);
 }catch(e){if(e instanceof CapacityError)return json({error:e.message},400);throw e;}
});
export const PUT=(req:Request)=>withBear(req,async({store})=>json(await setPrefs(store,await readJson(req,512) as never)));
export const DELETE=(req:Request)=>withBear(req,async({store})=>json(await deleteAnswers(store)));
