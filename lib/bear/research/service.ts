// Runs research (lib/bear/research/model.ts) for her entries: new ones straight after a drop, changed ones again, older ones a
// few at a time, all in the background after a response so nothing she does waits on it. Within a daily allowance per
// person; every call is recorded (counts and token use only).
import type {Task} from '../domain/types.ts';
import {stamp,type BearStore} from '../store/store.ts';
import type {AIInference} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {todayISO} from '../domain/dates.ts';
import {isSignUp} from '../rre/signup.ts';
import {knownFor,readResearch,researchBasis,researchQuestion,researchSystem,worthResearching,RESEARCH_PER_DAY,RESEARCH_PER_RUN,type Research} from './model.ts';
import {applyResearch} from '../rre/service.ts';
import {webCallsLeft} from '../ai/spend.ts';

export type WebAgent=(system:string,question:string,near:{city?:string;region?:string}|null)=>Promise<{text:string;returned:{title:string;url:string}[];usage:{inputTokens:number;outputTokens:number};searches:number;model:string}>;
const RUNNING_MS=3*60e3,RETRY_ERROR_MS=6*3600e3;

// Which entries need research now: open, worth it, not a sign-up (those have their own search), and never looked at, or
// changed since, or a failed attempt a while ago. Newest first.
export function needsResearch(t:Task,now:Date):boolean{
 if(!worthResearching(t)||isSignUp(`${t.title} ${t.sorted?.originalInput||''}`))return false;
 const r=t.research as Research|undefined|null;if(!r)return true;
 if(r.basis!==researchBasis(t))return true;
 if(r.state==='running')return now.getTime()-Date.parse(r.at)>RUNNING_MS;
 if(r.state==='error'||r.state==='limit')return now.getTime()-Date.parse(r.at)>RETRY_ERROR_MS;
 return false;
}
async function used(store:BearStore,now:Date){
 const since=now.getTime()-24*3600e3;
 return (await store.list('ai_inferences',{where:[{column:'service',value:'TaskResearch'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;
}
function near(area:string|null):{city?:string;region?:string}|null{
 if(!area)return null;const m=/^(.+?)\s+(NSW|VIC|QLD|SA|WA|TAS|NT|ACT)\b/.exec(area);
 return m?{city:m[1],region:m[2]}:{city:area.replace(/\s+\d{4}$/,'')};
}

// Web calls kept back from background research for what she asks for herself.
export const KEEP_FOR_HER=3;
export async function researchPending(store:BearStore,agent:WebAgent|null,now=new Date(),opts:{approx?:string|null;limit?:number;ids?:string[]}={}):Promise<{done:number}>{
 if(!agent)return {done:0};
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 // When she asks (Give it to Bear), a job that ran out of room or failed earlier is tried again straight away.
 const askedAgain=(t:Task)=>!!opts.ids&&['limit','error'].includes((t.research as Research|null|undefined)?.state||'')&&!isSignUp(`${t.title} ${t.sorted?.originalInput||''}`)&&worthResearching(t);
 const due=open.filter(t=>(!opts.ids||opts.ids.includes(t.id))&&(needsResearch(t,now)||askedAgain(t))).sort((a,b)=>String(b.createdAt).localeCompare(String(a.createdAt)));
 if(!due.length)return {done:0};
 // Within both the daily count and the daily spending limit on web searches (lib/bear/ai/spend.ts).
 // Looking things up by itself in the background, Bear leaves room for the searches she asks for (Give it to Bear).
 const left=Math.min(RESEARCH_PER_DAY-await used(store,now),await webCallsLeft(store,now)-(opts.ids?0:KEEP_FOR_HER));
 const profile=await ensureProfile(store);const today=todayISO(profile.lifeRhythm?.timezone||'Australia/Sydney',now);
 const picked=due.slice(0,Math.max(0,Math.min(opts.limit??RESEARCH_PER_RUN,left)));
 // Out of allowance for today: said on the entry, tried again later.
 for(const t of due.slice(picked.length,picked.length+(left<=0?RESEARCH_PER_RUN:0)))await store.update('tasks',t.id,{research:{v:1,at:now.toISOString(),state:'limit',basis:researchBasis(t)} satisfies Research}).catch(()=>null);
 if(!picked.length)return {done:0};
 const caps=(await store.list('captures',{limit:100})).map(c=>c.text||'');
 const others=[...open.map(t=>`${t.title}${t.notes?` (${t.notes})`:''}`),...caps];
 // Claimed first, so two requests at once don't both look it up.
 for(const t of picked)await store.update('tasks',t.id,{research:{v:1,at:now.toISOString(),state:'running',basis:researchBasis(t)} satisfies Research});
 await Promise.all(picked.map(t=>researchOne(store,agent,t,profile,others.filter(o=>!o.startsWith(t.title)),today,now,opts.approx??null)));
 return {done:picked.length};
}

async function researchOne(store:BearStore,agent:WebAgent,t:Task,profile:Awaited<ReturnType<typeof ensureProfile>>,others:string[],today:string,now:Date,approx:string|null){
 const k=knownFor(t,profile,others,approx);const started=Date.now();const basis=researchBasis(t);
 let out:Research;
 try{
  const r=await Promise.race([agent(researchSystem(today),researchQuestion(k),near(k.area)),new Promise<null>(res=>setTimeout(()=>res(null),48000))]);
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'TaskResearch',provider:'anthropic',model:r?.model||'',promptHash:'task-research-1',rawOutput:r?{searches:r.searches,found:null}:null,latencyMs:Date.now()-started,ok:!!r,error:r?null:'timeout',usage:r?.usage||null})).catch(()=>null);
  const found=r?readResearch(r.text,r.returned,today):null;
  out=!r?{v:1,at:now.toISOString(),state:'error',basis}:found?{v:1,at:now.toISOString(),state:'found',basis,...found,area:k.area,areaFrom:k.areaFrom}:{v:1,at:now.toISOString(),state:'nothing',basis};
 }catch{
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'TaskResearch',provider:'anthropic',model:'',promptHash:'task-research-1',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:'research_failed'})).catch(()=>null);
  out={v:1,at:now.toISOString(),state:'error',basis};
 }
 const fresh=await store.get('tasks',t.id);if(!fresh||fresh.status!=='open')return;
 // She changed it while Bear was looking: this answer is for the old wording, so it's looked at again next time.
 if(researchBasis(fresh)!==basis)return;
 const saved=await store.update('tasks',t.id,{research:out});
 if(out.state==='found')await applyResearch(store,saved,now).catch(()=>null);
}
