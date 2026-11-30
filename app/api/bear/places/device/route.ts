import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {placeBook,updatePlace} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// What she tapped on a location notification, handed over by the phone the next time the app is open. "Turn off for this place"
// is saved to the place; "Not this visit" is the phone's own business (kept there) and needs nothing here.
const body=z.object({events:z.array(z.object({kind:z.enum(['turn_off','not_this_visit']),placeId:z.string().max(80),visitId:z.string().max(120),at:z.string()}).strict()).max(50)}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const {events}=body.parse(await readJson(req));const book=await placeBook(store);
 for(const e of events)if(e.kind==='turn_off'&&book.places.some(p=>p.id===e.placeId)&&!book.off.includes(e.placeId))await updatePlace(store,e.placeId,{off:true});
 return json({ok:true});
});
