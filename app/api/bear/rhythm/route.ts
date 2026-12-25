import {json,readJson,withBear} from '@/lib/bear/server/context';
import {answer,answerSchema,brainView} from '@/lib/bear/rhythm/service';
export const dynamic='force-dynamic';
// Bear Rhythm: her routines (and one Bear has noticed) for Bear Brain, and her answers to its quiet questions.
// ?peek=1: a look without counting it as a suggestion shown (Bear Brain's Routines heading).
export const GET=(req:Request)=>withBear(req,async({store})=>json(await brainView(store,new Date(),new URL(req.url).searchParams.get('peek')!=='1')));
export const POST=(req:Request)=>withBear(req,async({store})=>json(await answer(store,answerSchema.parse(await readJson(req)))));
