import {createClient} from '@supabase/supabase-js';
import {json} from '@/lib/bear/server/context';
import {ownerSummary,type OwnerEvent,type OwnerInference,type OwnerPerson} from '@/lib/bear/systems/insights';
import {bestWindow,engagementOf} from '@/lib/bear/systems/opportunities';
import {SYSTEMS} from '@/lib/bear/systems/catalogue';
import type {Profile} from '@/lib/bear/domain/types';
export const dynamic='force-dynamic';
export const maxDuration=60;
// The owner's view of Proactive Help across everyone (see ownerSummary). Protected by BEAR_CRON_SECRET like /api/bear/health.
// Counts and rates only: nothing about any person or family leaves this route. ?days=30 (7 to 180).
export async function GET(req:Request){
 const secret=process.env.BEAR_CRON_SECRET;if(!secret||req.headers.get('authorization')!==`Bearer ${secret}`)return json({error:'Not allowed.'},401);
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)return json({error:'SUPABASE_SERVICE_ROLE_KEY is not set, so there is nothing to count.'},503);
 const db=createClient(url,key,{auth:{persistSession:false}});
 const days=Math.min(180,Math.max(7,Number(new URL(req.url).searchParams.get('days'))||30));const now=new Date();const from=new Date(now.getTime()-days*864e5).toISOString();
 // Read in pages (the database hands back at most 1,000 rows at a time), up to a sensible cap.
 async function all<T>(make:(a:number,b:number)=>PromiseLike<{data:T[]|null;error:{message:string}|null}>,cap=50000){
  const out:T[]=[];for(let a=0;a<cap;a+=1000){const {data,error}=await make(a,a+999);if(error)throw new Error(error.message);out.push(...(data||[]));if(!data||data.length<1000)break;}return out;}
 try{
  const profiles=await all<{user_id:string;body:Profile}>((a,b)=>db.from('bear_profiles').select('user_id,body').range(a,b));
  const events=await all<{user_id:string;body:{detail:Record<string,unknown>}}>((a,b)=>db.from('bear_behaviour_events').select('user_id,body').eq('type','proactive').gte('at',from).range(a,b));
  const gifts=await all<{body:{ok:boolean;rawOutput?:{found?:boolean}|null;usage?:{inputTokens:number;outputTokens:number}|null}}>((a,b)=>db.from('bear_ai_inferences').select('body').eq('service','GiftResearch').gte('created_at',from).range(a,b),5000);
  const people:OwnerPerson[]=profiles.map(({user_id,body:p})=>({userId:user_id,on:!!p.proactive?.on,notify:p.proactive?.notify||'daily',
   engagement:p.proactive?.on?engagementOf(p,now):null,learnedTime:!!(p.proactive?.on&&bestWindow(p,now)),
   outlook:p.proactive?.calendar===false?'off':p.calendarMoments?'on':null}));
  return json(ownerSummary({people,events:events.map((e):OwnerEvent=>({userId:e.user_id,detail:e.body.detail||{}})),
   gifts:gifts.map(({body:g}):OwnerInference=>({ok:!!g.ok,found:!!g.rawOutput?.found,inputTokens:g.usage?.inputTokens||0,outputTokens:g.usage?.outputTokens||0})),
   names:Object.fromEntries(SYSTEMS.map(s=>[s.id,s.name])),from,to:now.toISOString()}));
 }catch(e){return json({error:`Couldn’t read the numbers: ${(e as Error).message.slice(0,160)}`},503);}
}
