import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {linkInput,linkPlace,setLink,unlink} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
export const POST=(req:Request)=>withBear(req,async({store})=>{const book=await linkPlace(store,linkInput.parse(await readJson(req)));return book?json({book},201):json({error:'That place isn’t saved any more.'},404);});
// Turn one reminder off or back on (the place and the list stay).
export const PUT=(req:Request)=>withBear(req,async({store})=>{const {id,enabled}=z.object({id:z.string().min(1).max(80),enabled:z.boolean()}).strict().parse(await readJson(req));const book=await setLink(store,id,enabled);return book?json({book}):json({error:'That reminder isn’t there any more.'},404);});
export const DELETE=(req:Request)=>withBear(req,async({store})=>{const {id}=z.object({id:z.string().min(1).max(80)}).strict().parse(await readJson(req));return json({book:await unlink(store,id)});});
