import {json,readJson,withBear} from '@/lib/bear/server/context';
import {dumpSchema,unload} from '@/lib/bear/board/service';
import {afterDrop} from '@/lib/bear/rre/service';
import {agentIntake} from '@/lib/bear/agent/service';
import {agentDeps} from '@/lib/bear/server/agent';
import {applyWhen} from '@/lib/bear/services/when';
import {suggestFor} from '@/lib/bear/systems/service';
export const dynamic='force-dynamic';export const maxDuration=60;
// Drop Bear: split what she said into responsibilities, plan each one, and mention the one thing worth knowing now (if any).
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=dumpSchema.parse(await readJson(req));
 // The agent first: an answer to Bear's question, something to remember, or a responsibility it can carry end to end.
 const ag=input.text.length<=1500?await agentIntake(store,input.text,{via:input.via,deps:await agentDeps(store)}):null;
 // What she set with the date button applies to what this entry made.
 if(ag&&input.when&&ag.created&&ag.taskId)await applyWhen(store,[ag.taskId],input.when);
 if(ag)return json({dumpId:null,added:ag.created&&ag.taskId&&!ag.routed?[{id:ag.taskId,title:''}]:[],already:[],usedAI:false,routed:ag.routed||null,tip:null,agent:{say:ag.say,taskId:ag.taskId,action:ag.action,question:ag.question}},201);
 const r=await unload(store,provider,input);
 // (Items filed into a list, like groceries, aren't given the date one by one.)
 if(input.when)await applyWhen(store,r.added.map(a=>a.id),input.when);
 let tip:{taskId:string;text:string}|null=null;try{tip=await afterDrop(store,r.added.map(a=>a.id));}catch{/* planning can happen later; nothing is lost */}
 // Proactive Help: at most one quiet suggestion about a system this could start (Bear's own rules; no AI). Never alongside a tip.
 let suggestion=null;
 if(!tip){try{suggestion=await suggestFor(store,[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added),...r.already].filter(x=>x.title));}catch{/* nothing lost without it */}}
 return json({...r,tip,suggestion},201);
});
