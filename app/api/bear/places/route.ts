import {json,readJson,withBear} from '@/lib/bear/server/context';
import {addPlace,linkPlace,placeBook,placeInput,remindable,setCooldown} from '@/lib/bear/places/service';
import {z} from 'zod';
export const dynamic='force-dynamic';
// Her places, the lists that can have a place reminder (and how the action is worded for each).
export const GET=(req:Request)=>withBear(req,async({store})=>json({book:await placeBook(store),...await remindable(store)}));
// A place she picked and confirmed, optionally linked straight away to the list or task she started from.
const body=z.object({place:placeInput,link:z.object({listId:z.string().max(80).nullable().optional(),taskId:z.string().max(80).nullable().optional()}).strict().optional()}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const b=body.parse(await readJson(req));const {place}=await addPlace(store,b.place);
 if(b.link&&(b.link.listId||b.link.taskId))await linkPlace(store,{placeId:place.id,listId:b.link.listId??null,taskId:b.link.taskId??null});
 return json({place,book:await placeBook(store)},201);
});
export const PUT=(req:Request)=>withBear(req,async({store})=>{const {cooldownMin}=z.object({cooldownMin:z.number().int().min(30).max(1440)}).strict().parse(await readJson(req));return json({book:await setCooldown(store,cooldownMin)});});
