import {json,readJson,withBear} from '@/lib/bear/server/context';
import {dumpSchema,unload} from '@/lib/bear/board/service';
import {afterDrop} from '@/lib/bear/rre/service';
import {agentIntake} from '@/lib/bear/agent/service';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';export const maxDuration=60;
// Drop Bear: split what she said into responsibilities, plan each one, and mention the one thing worth knowing now (if any).
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=dumpSchema.parse(await readJson(req));
 // The agent first: an answer to Bear's question, something to remember, or a responsibility it can carry end to end.
 const ag=input.text.length<=1500?await agentIntake(store,input.text,{via:input.via,deps:await agentDeps(store)}):null;
 if(ag)return json({dumpId:null,added:ag.created&&ag.taskId&&!ag.routed?[{id:ag.taskId,title:''}]:[],already:[],usedAI:false,routed:ag.routed||null,tip:null,agent:{say:ag.say,taskId:ag.taskId,action:ag.action,question:ag.question}},201);
 const r=await unload(store,provider,input);
 let tip:{taskId:string;text:string}|null=null;try{tip=await afterDrop(store,r.added.map(a=>a.id));}catch{/* planning can happen later; nothing is lost */}
 return json({...r,tip},201);
});
