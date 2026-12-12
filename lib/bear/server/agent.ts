import 'server-only';
import {calendarDeps} from '@/lib/bear/server/calendar';
import {isConnected,scopesOf} from '@/lib/bear/calendar/accounts';
import {tokenGetter} from '@/lib/bear/calendar/service';
import {GraphMailer} from '@/lib/bear/agent/mail';
import {researcherFromEnv} from '@/lib/bear/ai/web-lookup';
import {aiAllowed} from '@/lib/bear/ai/consent';
import {DAILY_LOOKUPS,type Researcher} from '@/lib/bear/services/lookup';
import {webCallsLeft} from '@/lib/bear/ai/spend';
import {stamp,type BearStore} from '@/lib/bear/store/store';
import type {AIInference} from '@/lib/bear/domain/types';
import type {AgentDeps} from '@/lib/bear/agent/service';
import {providerName} from '@/lib/bear/ai/models';
// What the agent may use for THIS person: Outlook only if she connected it (mail only with the mail permission), and the web
// lookup only when the owner switched it on, within the same daily cap as every other lookup.
export async function agentDeps(store:BearStore):Promise<AgentDeps>{
 const d=calendarDeps();let mailer:GraphMailer|null=null,meetings:GraphMailer|null=null;
 if(d.cfg.ready&&await isConnected(store)){const g=new GraphMailer(d.cfg.graphBase,tokenGetter(store,d),d.f);meetings=g;if((await scopesOf(store))?.includes('Mail.Send'))mailer=g;}
 const base=await aiAllowed(store)?researcherFromEnv():null;// the web lookup only if she said Bear may use AI
 const researcher:Researcher|null=base?async(q,today)=>{
  const since=Date.now()-24*3600000;const used=(await store.list('ai_inferences',{where:[{column:'service',value:'WebLookup'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;
  if(used>=DAILY_LOOKUPS||await webCallsLeft(store)<1)return {finding:null,usage:null,searches:0,model:''};
  const started=Date.now();const r=await base(q,today);
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'WebLookup',provider:providerName(),model:r.model,promptHash:'agent-research-1',rawOutput:{found:!!r.finding,searches:r.searches},latencyMs:Date.now()-started,ok:true,error:null,usage:r.usage})).catch(()=>null);
  return r;
 }:null;
 return {mailer,meetings,researcher};
}
export const mailConnectable=()=>calendarDeps().cfg.ready;
