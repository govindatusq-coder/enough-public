import {json,readJson,withBear} from '@/lib/bear/server/context';
import {dumpSchema} from '@/lib/bear/board/service';
import {afterDrop} from '@/lib/bear/rre/service';
import {agentDeps} from '@/lib/bear/server/agent';
import {suggestFor} from '@/lib/bear/systems/service';
import {dropBear} from '@/lib/bear/understand/drop';
export const dynamic='force-dynamic';export const maxDuration=60;
// Drop Bear: understand what she said first (lib/bear/understand), then split it into responsibilities, plan each one, and
// mention the one thing worth knowing now (if any). Feelings, maybes, tests and passwords are never filed.
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=dumpSchema.parse(await readJson(req));
 const {afterIds,...r}=await dropBear(store,provider,input,await agentDeps(store));
 if(r.agent)return json({...r,tip:null},201);
 let tip:{taskId:string;text:string;ready?:boolean}|null=null;try{tip=await afterDrop(store,afterIds);}catch{/* planning can happen later; nothing is lost */}
 // Proactive Help: at most one quiet suggestion about a system this could start (Bear's own rules; no AI). Never alongside a tip.
 let suggestion=null;
 if(!tip){try{suggestion=await suggestFor(store,[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added),...r.already].filter(x=>x.title));}catch{/* nothing lost without it */}}
 return json({...r,tip,suggestion},201);
});
