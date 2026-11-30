import {json,readJson,withBear} from '@/lib/bear/server/context';
import {z} from 'zod';
import {commitShare,finishShare,shareCommitSchema,shareStatus} from '@/lib/bear/native/share';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';export const maxDuration=60;
// Something given to Bear from the iPhone share sheet, by the id the phone gave it: saved once, however many times it's retried.
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=shareCommitSchema.parse(await readJson(req));
 const r=await commitShare(store,provider,input,await agentDeps(store));
 return json(r,r.state==='in_progress'?202:r.state==='saved'?201:200);
});
// Where a shared capture ended up (the confirmation notification opens this), or that it's still being saved.
export const GET=(req:Request)=>withBear(req,async({store})=>{const id=new URL(req.url).searchParams.get('id')||'';const s=await shareStatus(store,id);return json({state:s?.state==='done'?'done':s?'pending':'unknown',dest:s?.dest??null,summary:s?.summary??null});});
// The document path finished for a shared photo or PDF.
const done=z.object({captureId:z.string().regex(/^[0-9A-Fa-f-]{36}$/),dest:z.string().max(300).regex(/^\/bear\//).nullable(),summary:z.string().max(200).nullable()}).strict();
export const PUT=(req:Request)=>withBear(req,async({store})=>{const b=done.parse(await readJson(req));return json({capture:await finishShare(store,b.captureId,b.dest,b.summary)});});
