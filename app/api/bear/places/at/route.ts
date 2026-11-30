import {json,withBear} from '@/lib/bear/server/context';
import {errandsHere} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// The compact group a location notification opens: what can be done at that place right now.
export const GET=(req:Request)=>withBear(req,async({store})=>{const id=new URL(req.url).searchParams.get('place')||'';const r=await errandsHere(store,id);return r?json(r):json({error:'That place isn’t saved any more.'},404);});
