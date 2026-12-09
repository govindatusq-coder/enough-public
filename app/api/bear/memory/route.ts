import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {ensureProfile} from '@/lib/bear/services/profile';
import {KEEP_DAYS,contextOf,forgetContext,forgetExpired} from '@/lib/bear/memory/context';
export const dynamic='force-dynamic';
// What Bear remembers about her life (people, her leave, form details, what systems learned): see it, forget any one item.
// Anything past its keep-by date is removed before she sees the list.
const view=(p:Awaited<ReturnType<typeof ensureProfile>>,now:Date)=>({items:contextOf(p,now),historyDays:KEEP_DAYS.history});
export const GET=(req:Request)=>withBear(req,async({store})=>{const now=new Date();const p=await forgetExpired(store,await ensureProfile(store),now);return json(view(p,now));});
export const DELETE=(req:Request)=>withBear(req,async({store})=>{
 const {id}=z.object({id:z.string().min(1).max(300)}).strict().parse(await readJson(req));const now=new Date();
 const r=await forgetContext(store,await ensureProfile(store),id,now);
 return json({...view(r.profile,now),forgotten:r.ok});
});
