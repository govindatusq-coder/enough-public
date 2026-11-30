import {json,readJson,withBear} from '@/lib/bear/server/context';
import {commitShare,shareCommitSchema} from '@/lib/bear/native/share';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';export const maxDuration=60;
// Something given to Bear from the iPhone share sheet, by the id the phone gave it: saved once, however many times it's retried.
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=shareCommitSchema.parse(await readJson(req));
 const r=await commitShare(store,provider,input,await agentDeps(store));
 return json(r,r.state==='in_progress'?202:r.state==='saved'?201:200);
});
