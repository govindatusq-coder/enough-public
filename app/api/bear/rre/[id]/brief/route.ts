import {json,readJson,withBear} from '@/lib/bear/server/context';
import {answerBrief,briefSchema} from '@/lib/bear/rre/service';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';export const maxDuration=120;// an email or ingredients from Bear's AI, then one specials search
// "Bear, help me with this": the answers to Bear's few questions, and Bear does the job's work from them. The specials search
// is the same metered, consent-gated web lookup as everything else (within the daily cap). Nothing is sent or bought.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store,provider})=>{const {id}=await params;
 const input=briefSchema.parse(await readJson(req,40000));const {researcher}=await agentDeps(store);
 return json(await answerBrief(store,provider,researcher??null,id,input,new Date()));},{write:true});
