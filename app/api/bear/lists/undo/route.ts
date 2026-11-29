import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {undoRouting} from '@/lib/bear/lists/service';
export const dynamic='force-dynamic';
// Undo where Drop Bear filed a capture: the things go back to My Brain Dump, a list it started goes if it's empty.
export const POST=(req:Request)=>withBear(req,async({store})=>{const {captureId}=z.object({captureId:z.string().uuid()}).strict().parse(await readJson(req));return json(await undoRouting(store,captureId));},{write:true});
