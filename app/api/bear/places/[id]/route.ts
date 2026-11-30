import {json,readJson,withBear} from '@/lib/bear/server/context';
import {placePatch,removePlace,updatePlace} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
type Ctx={params:Promise<{id:string}>};
// Rename, move, resize, set her own hours or travel time, or turn the place off/on.
export const PUT=(req:Request,{params}:Ctx)=>withBear(req,async({store})=>{const {id}=await params;const book=await updatePlace(store,id,placePatch.parse(await readJson(req)));return book?json({book}):json({error:'That place isn’t saved any more.'},404);});
// Remove the place and its reminders. The lists and tasks stay exactly as they are.
export const DELETE=(req:Request,{params}:Ctx)=>withBear(req,async({store})=>{const {id}=await params;return json({book:await removePlace(store,id)});});
