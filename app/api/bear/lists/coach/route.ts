import {json,readJson,withBear} from '@/lib/bear/server/context';
import {coachSchema,coachView} from '@/lib/bear/rre/service';
export const dynamic='force-dynamic';
// A list of related jobs, looked over: what's done, what's left, the one thing to do next and why, and what usually comes
// next. With dismiss, a suggested step she doesn't need is not suggested for this list again.
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{const input=coachSchema.parse(await readJson(req));const p=await coachView(store,provider,input,new Date());return p?json(p):json({error:'No such list'},404);},{write:true});
