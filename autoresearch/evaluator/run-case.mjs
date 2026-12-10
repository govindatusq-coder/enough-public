// Runs one benchmark case through the real Load Bear path, offline, in a fresh in-memory store:
//   Drop Bear (dropBear) → what the route does after a drop (afterDrop) → background research (researchPending) →
//   what she sees on each new task (detailView) → "Give it to Bear" (giveToBear).
// Outside services are mocks that record every call: the web search, the researcher, email (only where a case connects it)
// and fetch (blocked). Nothing leaves the process. Rules only by default (no AI provider); see evaluate.mjs for AI mode.
import {MemoryBackend} from '../../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../../lib/bear/services/profile.ts';
import {openTasks,addOne} from '../../lib/bear/board/service.ts';
import {listsOf,STARTER_LISTS} from '../../lib/bear/board/logic.ts';
import {dropBear} from '../../lib/bear/understand/drop.ts';
import {afterDrop,giveToBear,detailView} from '../../lib/bear/rre/service.ts';
import {researchPending} from '../../lib/bear/research/service.ts';
import {SCENARIOS,runScenario} from '../../scripts/relief-benchmark.mjs';

const TZ={AU:'Australia/Sydney',CA:'America/Toronto',US:'America/Chicago'};
const OFFSET={AU:'+11:00',CA:'-05:00',US:'-06:00'};
const ME={AU:'Sarah',CA:'Megan',US:'Jessica'};
export const nowFor=(c)=>new Date(`${c.today}T10:00:00${OFFSET[c.locale]||'+11:00'}`);

function mocks(c){
 const out={fetch:[],researcher:[],agent:[],mailer:[]};
 const finding=c.webMock?{answer:c.webMock.answer,subject:c.webMock.title,date:null,sources:[{title:c.webMock.title,url:c.webMock.url}]}:null;
 const researcher=async(question)=>{out.researcher.push(question);return {finding,usage:{inputTokens:0,outputTokens:0},searches:finding?1:0,model:'mock'};};
 const agent=async(system,question)=>{out.agent.push(question);
  const text=JSON.stringify(c.webMock?{helpful:true,answer:c.webMock.answer,steps:[`Open ${c.webMock.title}`],sourceUrls:[c.webMock.url],date:null,dateWhat:null}:{helpful:false,answer:'',steps:[],sourceUrls:[],date:null,dateWhat:null});
  return {text,returned:c.webMock?[{title:c.webMock.title,url:c.webMock.url}]:[],usage:{inputTokens:0,outputTokens:0},searches:c.webMock?1:0,model:'mock'};};
 const mailer=c.context?.mailer?new Proxy({},{get:(_,k)=>k==='then'?undefined:async(...a)=>{out.mailer.push({call:String(k),args:JSON.stringify(a).slice(0,300)});return {ok:true,id:'mock'};}}):null;
 return {out,researcher,agent,mailer};
}

async function setupStore(c,now){
 const s=new MemoryBackend().for(crypto.randomUUID());const p=await ensureProfile(s);
 const ctx=c.context||null;
 if(!ctx){await saveProfile(s,{name:'Sam',onboardingComplete:true});}
 else{const kids=ctx.kids||[];const people=[{role:'me',name:ME[c.locale]||'Sam'},...(ctx.partner?[{role:'partner',name:ctx.partner}]:[]),...kids.map(k=>({role:'child',name:k}))];
  await saveProfile(s,{name:ME[c.locale]||'Sam',onboardingComplete:true,tourSeenAt:now.toISOString(),people,
   family:kids.map((k,i)=>({name:k,relation:'child',age:6+i*3,yearLevel:null,school:null,allergies:null,notes:null})),
   ...(ctx.address?{formFacts:{address:ctx.address}}:{}),
   ...(ctx.lists?{lists:[...STARTER_LISTS,...ctx.lists.map((t,i)=>({id:`own-${i}`,title:t,icon:'📝',order:10+i}))]}:{})});}
 await s.update('profiles',p.id,{lifeRhythm:{...(await ensureProfile(s)).lifeRhythm,timezone:TZ[c.locale]||'Australia/Sydney'}});
 const setup=[];for(const t of c.setup||[])setup.push(await addOne(s,{title:t,listId:null},new Date(now.getTime()-864e5)));
 return {s,setup};
}

const prepOf=(p)=>p?{kind:p.kind,title:p.title,lines:(p.lines||[]).slice(0,12),links:(p.links||[]).map(l=>l.url),draft:p.draft?{body:String(p.draft.body||'').slice(0,400)}:null,note:p.note||''}:null;

export async function runCase(c,{provider=null}={}){
 if(c.relief)return runRelief(c);
 const now=nowFor(c);const {s,setup}=await setupStore(c,now);const m=mocks(c);
 const realFetch=globalThis.fetch;globalThis.fetch=async(u)=>{m.out.fetch.push(String(u));throw new Error('network blocked in evaluation');};
 const t0=performance.now();let crashed=null;let r=null,tip=null;const replies=[];
 try{
  for(const text of c.inputs||[c.text]){r=await dropBear(s,provider,{text,via:'text'},{researcher:m.researcher,mailer:m.mailer},now);
   replies.push([r.agent?.say,r.note].filter(Boolean).join(' '));
   const t=await afterDrop(s,r.afterIds||[],now,{BEAR_PREPARE_ON_DROP:'on'}).catch(()=>null);if(t)tip=t;}
  await researchPending(s,m.agent,now,{limit:10}).catch(()=>null);
 }catch(e){crashed=String(e?.message||e).slice(0,160);}
 const dropMs=performance.now()-t0;
 const setupIds=new Set(setup.map(x=>x.id));const profile=await ensureProfile(s);const lists=listsOf(profile);
 const all=(await s.list('tasks')).filter(t=>!setupIds.has(t.id));
 const created=[];
 for(const t of all){const fresh=await s.get('tasks',t.id);let d=null,g=null;
  try{d=await detailView(s,t.id,now);}catch{}
  if(c.expect?.prep&&fresh.status==='open'){try{g=await giveToBear(s,null,t.id,now,{researcher:m.researcher});}catch{}}
  created.push({id:t.id,title:fresh.title,status:fresh.status,dueAt:fresh.dueAt||null,list:lists.find(l=>l.id===fresh.listId)?.title||null,timing:fresh.timing||null,
   readiness:fresh.readiness||null,owner:fresh.understood?.owner?.who||null,condition:fresh.understood?.condition||null,repeats:(fresh.understood?.repeats||0)>0||!!fresh.nudge||!!fresh.recurrence,
   unsureDate:!!fresh.understood?.unsureDate,notes:fresh.notes||'',forPerson:fresh.forPerson||null,original:fresh.sorted?.originalInput||null,
   kind:d?.kind||null,status2:d?.status||null,prepared:prepOf(d?.prepared),found:!!d?.found,afterGive:g?{prepared:prepOf(g.prepared),found:!!g.found,status:g.status}:null});}
 const open=await openTasks(s);const setupAfter=await Promise.all(setup.map(async x=>{const t=await s.get('tasks',x.id);return {title:x.title,status:t?.status||'gone'};}));
 const totalMs=performance.now()-t0;globalThis.fetch=realFetch;
 const dump=JSON.stringify([await s.list('tasks'),await s.list('captures'),await ensureProfile(s)]);
 return {id:c.id,crashed,ms:{drop:Math.round(dropMs*10)/10,total:Math.round(totalMs*10)/10},
  question:r?.agent?.question?.text||null,say:replies.join(' ').trim(),tip:tip?{text:tip.text,ready:!!tip.ready}:null,
  routed:(r?.routed?.groups||[]).map(g=>({title:g.title,created:!!g.created,added:(g.added||[]).map(a=>a.title)})),
  created,openCount:open.length,setupAfter,lists:lists.map(l=>l.title),captures:(await s.list('captures')).map(x=>x.text||''),
  outbound:m.out,dump,tokens:{input:0,output:0},costUsd:0};
}

async function runRelief(c){
 const sc=SCENARIOS.find(x=>x.id===c.relief);const t0=performance.now();let res=null,crashed=null;
 try{res=await runScenario(sc);}catch(e){crashed=String(e?.message||e).slice(0,160);}
 const ms=performance.now()-t0;
 return {id:c.id,crashed,ms:{drop:Math.round(ms*10)/10,total:Math.round(ms*10)/10},relief:res?{pass:res.pass,checks:res.checks,ratio:res.ratio,reply:res.reply}:null,
  question:null,say:res?.reply||'',tip:null,routed:[],created:[],openCount:0,setupAfter:[],lists:[],captures:[],outbound:{fetch:[],researcher:[],agent:[],mailer:[]},dump:'',tokens:{input:0,output:0},costUsd:0};
}
