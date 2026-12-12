import {json,withBear} from '@/lib/bear/server/context';
import {after} from 'next/server';
import {giveToBear,startSignUpSearch} from '@/lib/bear/rre/service';
import {researcherFromEnv,webAgentFromEnv} from '@/lib/bear/ai/web-lookup';
import {approxPlace} from '@/lib/bear/rre/signup';
import {researchPending} from '@/lib/bear/research/service';
export const dynamic='force-dynamic';export const maxDuration=240;// a sign-up search that opens a few pages runs after answering and can take up to three minutes; Vercel allows up to 300s here
// Give it to Bear: Bear prepares its part (it never buys, sends, books or submits), then it's her turn. First, if this job
// hasn't been looked into yet, Bear does that now (what it knows, and a web search where that helps). A sign-up gets its
// own search for the club's page. Roughly where she is is used only if Bear has nothing better, and never stored.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store,provider})=>{const {id}=await params;
 const approx=approxPlace(req.headers);const researcher=provider?researcherFromEnv():null;
 // A sign-up search can take a couple of minutes: Bear answers now ("looking") and searches after answering; the page checks back.
 const s=await startSignUpSearch(store,id,new Date(),{researcher,approx,provider});
 if(s.detail){
  if(s.start)after(async()=>{await giveToBear(store,provider,id,new Date(),{researcher,approx,resume:true}).catch(()=>null);});
  return json(s.detail);
 }
 await researchPending(store,provider?webAgentFromEnv():null,new Date(),{ids:[id],limit:1,approx}).catch(()=>null);
 return json(await giveToBear(store,provider,id,new Date(),{researcher,approx}));});
