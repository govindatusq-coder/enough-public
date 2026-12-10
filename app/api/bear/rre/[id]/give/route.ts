import {json,withBear} from '@/lib/bear/server/context';
import {giveToBear} from '@/lib/bear/rre/service';
import {researcherFromEnv,webAgentFromEnv} from '@/lib/bear/ai/web-lookup';
import {approxPlace} from '@/lib/bear/rre/signup';
import {researchPending} from '@/lib/bear/research/service';
export const dynamic='force-dynamic';export const maxDuration=180;// a web search that opens a few pages can take two minutes; Vercel allows up to 300s here
// Give it to Bear: Bear prepares its part (it never buys, sends, books or submits), then it's her turn. First, if this job
// hasn't been looked into yet, Bear does that now (what it knows, and a web search where that helps). A sign-up gets its
// own search for the club's page. Roughly where she is is used only if Bear has nothing better, and never stored.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store,provider})=>{const {id}=await params;
 const approx=approxPlace(req.headers);
 await researchPending(store,webAgentFromEnv(),new Date(),{ids:[id],limit:1,approx}).catch(()=>null);
 return json(await giveToBear(store,provider,id,new Date(),{researcher:researcherFromEnv(),approx}));});
