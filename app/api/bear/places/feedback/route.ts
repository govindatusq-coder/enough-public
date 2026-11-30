import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {placeFeedback} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// "Useful here" / "Wrong time or place": narrow (that thing, that place), and a "wrong" lapses after 12 hours.
export const PUT=(req:Request)=>withBear(req,async({store})=>{const f=z.object({placeId:z.string().max(80).nullable(),taskId:z.string().max(120).nullable(),verdict:z.enum(['useful','wrong'])}).strict().parse(await readJson(req));await placeFeedback(store,f);return json({ok:true});});
