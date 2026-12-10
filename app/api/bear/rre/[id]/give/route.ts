import {json,withBear} from '@/lib/bear/server/context';
import {giveToBear} from '@/lib/bear/rre/service';
import {researcherFromEnv} from '@/lib/bear/ai/web-lookup';
import {approxPlace} from '@/lib/bear/rre/signup';
export const dynamic='force-dynamic';export const maxDuration=60;
// Give it to Bear: Bear prepares its part (it never buys, sends, books or submits), then it's her turn. For a sign-up, that
// means one web search for the club's own page (within the daily lookup allowance), using roughly where she is if Bear has
// nothing better (never stored).
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store,provider})=>{const {id}=await params;
 return json(await giveToBear(store,provider,id,new Date(),{researcher:researcherFromEnv(),approx:approxPlace(req.headers)}));});
