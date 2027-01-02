import {json,readJson,withBear} from '@/lib/bear/server/context';
import {hidePerson,peopleView} from '@/lib/bear/people/circle';
import {z} from 'zod';
export const dynamic='force-dynamic';
// People in her life, worked out from what she has told Bear, each with the jobs about them. Private to her: nothing here
// contacts or shares anyone.
export const GET=(req:Request)=>withBear(req,async({store})=>json(await peopleView(store)));
const body=z.object({hide:z.string().trim().min(1).max(60)}).strict();
export const POST=(req:Request)=>withBear(req,async({store})=>json(await hidePerson(store,body.parse(await readJson(req)).hide)),{write:true});
