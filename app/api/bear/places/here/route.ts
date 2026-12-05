import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {hereFor} from '@/lib/bear/places/service';
export const dynamic='force-dynamic';
// "What can I do here?" Her position is used for this answer only and never stored.
const body=z.object({here:z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),accuracyM:z.number().min(0).max(100000).nullable()}).strict().nullable().default(null),
 placeId:z.string().max(80).nullable().default(null),minutes:z.number().int().min(1).max(600).nullable().default(null),askFuel:z.boolean().default(false),skip:z.array(z.string().max(120)).max(30).default([])}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>json(await hereFor(store,body.parse(await readJson(req)))));
