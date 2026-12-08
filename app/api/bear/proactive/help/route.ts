import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {answerHelp,readyHelp} from '@/lib/bear/systems/help';
export const dynamic='force-dynamic';
// Proactive Help in Bear Helps: GET what's ready (?help=<id> is the one a notification opened); POST her answer to one.
const schema=z.object({id:z.string().min(1).max(120),action:z.enum(['show','sort','done','later','irrelevant','remember','more','less','prepare']),items:z.array(z.string().max(80)).max(30).optional()}).strict();
export const GET=(req:Request)=>withBear(req,async({store})=>json(await readyHelp(store,new URL(req.url).searchParams.get('help'))));
export const POST=(req:Request)=>withBear(req,async({store})=>json(await answerHelp(store,schema.parse(await readJson(req)))));
