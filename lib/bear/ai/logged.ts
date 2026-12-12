// Metering for model calls a service doesn't log itself (splitting text, reading a page of events, price estimates, breaking
// a job into steps). A call that names `meter` gets one ai_inferences row: the service name, model, tokens used, how long
// it took and whether it worked. Never the prompt, the content or the answer. Calls without `meter` pass straight through,
// so services that already log are never counted twice. A failed log write never fails her request.
import {createHash} from 'node:crypto';
import type {ExtractInput,StructuredModelProvider} from './provider.ts';
import type {AIInference} from '../domain/types.ts';
import {stamp,type BearStore} from '../store/store.ts';

// A version for the prompt that changes when its wording changes, not when the date or time written into it does.
export const promptVersion=(system:string)=>'p-'+createHash('sha256').update(system.replace(/\d/g,'#')).digest('hex').slice(0,12);

export function metered(provider:StructuredModelProvider,store:BearStore):StructuredModelProvider{
 const log=(input:ExtractInput,row:Partial<AIInference>)=>store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:input.meter!,provider:provider.name,
  model:input.model||provider.model,promptHash:promptVersion(input.system),rawOutput:null,latencyMs:0,ok:true,error:null,usage:null,...row})).catch(()=>null);
 return {name:provider.name,model:provider.model,supportsVision:provider.supportsVision,
  async extract(input){
   if(!input.meter)return provider.extract(input);
   const started=Date.now();
   try{const r=await provider.extract(input);await log(input,{model:r.model,latencyMs:r.latencyMs,usage:r.usage??null});return r;}
   catch(e){await log(input,{latencyMs:Date.now()-started,ok:false,error:String((e as {kind?:string})?.kind||(e as Error)?.name||'error').slice(0,60)});throw e;}
  }};
}
