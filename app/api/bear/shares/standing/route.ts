import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {sharesForRequest} from '@/lib/bear/server/robot-shares';
import {ensureProfile} from '@/lib/bear/services/profile';
import {makeStanding,standingOffers,stopStanding} from '@/lib/bear/board/standing';
export const dynamic='force-dynamic';
// Kinds of job someone has taken on from now on: what could become standing (hand-overs they said yes to), what is, and stop.
const view=async(store:Parameters<typeof ensureProfile>[0])=>{const p=await ensureProfile(store);const {sent}=await (await sharesForRequest(store)).mine();
 return {standing:p.standing||[],offers:standingOffers(sent,p)};};
export const GET=(req:Request)=>withBear(req,async({store})=>json(await view(store)));
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const {shareId}=z.object({shareId:z.string().uuid()}).strict().parse(await readJson(req));
 try{await makeStanding(store,await ensureProfile(store),await (await sharesForRequest(store)).get(shareId),new Date());}
 // Only makeStanding's own refusals (they carry a status) are shown to her; anything else goes to the generic handler.
 catch(e){const err=e as Error&{status?:number};if(!err.status)throw e;return json({error:err.message},err.status);}
 return json(await view(store));
});
export const DELETE=(req:Request)=>withBear(req,async({store})=>{
 const {id}=z.object({id:z.string().uuid()}).strict().parse(await readJson(req));await stopStanding(store,await ensureProfile(store),id);return json(await view(store));
});
