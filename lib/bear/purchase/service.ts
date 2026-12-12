// Purchase Intelligence: the silent pipeline (spec §7, §57). Runs after a task is saved, never before Drop Bear answers,
// and never changes anything she sees. The reading is kept on the task itself (task.purchase): one responsibility, no
// copies, nothing to migrate, and it is exported and erased with the task. Re-running is idempotent: the same words,
// status, date and corrections give the same "basis", and nothing is written.
import {createHash} from 'node:crypto';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {flags} from '../flags.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {DETECT_VERSION} from './detect.ts';
import {EVALUATE_VERSION,evaluate} from './evaluate.ts';
import {recordSchema,type Correction,type PurchaseRecord} from './model.ts';
import {resourcesFromTasks} from './resources.ts';
import {isRequirement} from './taxonomy.ts';

type Env=Record<string,string|undefined>;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');

// Her words for this one responsibility: what she typed for it (not the whole dump), and any list items still to get.
export function textOf(t:Task):string{
 const own=t.sorted?.originalInput&&t.sorted.originalInput.length<=600?t.sorted.originalInput:'';
 const head=own&&own.toLowerCase()!==t.title.toLowerCase()?`${t.title}. ${own}`:t.title;
 const items=(t.items||[]).filter(i=>!i.done).map(i=>i.name).slice(0,30);
 return [head,items.length?items.join(', '):''].filter(Boolean).join('. ').slice(0,1500);
}
export const basisOf=(t:Task,corrections:Correction[])=>sha([DETECT_VERSION,EVALUATE_VERSION,textOf(t),t.status,t.dueAt||'',JSON.stringify(corrections)].join('|')).slice(0,40);

// Gradual rollout by person: the same person is always in or out at a given percentage.
export function inCohort(userId:string,env:Env=process.env){
 const pct=Math.max(0,Math.min(100,Number(env.BEAR_PURCHASE_COHORT_PERCENT??100)));if(pct>=100)return true;if(pct<=0)return false;
 return parseInt(sha(`pie:${userId}`).slice(0,8),16)%100<pct;
}

export interface SyncResult{analysed:number;unchanged:number;linked:number;skipped?:string;failed:number}
export async function syncPurchase(store:BearStore,ids:string[]|null,opts:{now?:Date;env?:Env}={}):Promise<SyncResult>{
 const env=opts.env||process.env,now=opts.now||new Date();
 const out:SyncResult={analysed:0,unchanged:0,linked:0,failed:0};
 if(!flags.purchaseDetection(env))return {...out,skipped:'flag_off'};
 if(!inCohort(store.userId,env))return {...out,skipped:'cohort'};
 const tasks=ids?(await Promise.all([...new Set(ids)].slice(0,50).map(id=>store.get('tasks',id)))).filter((t):t is Task=>!!t)
  :await store.list('tasks',{where:[{column:'status',value:'open'}],limit:300});
 // What she has recently finished (inferred, never confirmed) so Bear doesn't count a need she has already met.
 const resources=flags.purchaseResourceInference(env)?resourcesFromTasks(await store.list('tasks',{where:[{column:'status',value:'done'}],limit:200}).catch(()=>[] as Task[]),now,
  t=>(t.purchase?.opportunities||[]).filter(o=>o.acquire&&isRequirement(o.necessity)).map(o=>o.subcategory)):[];
 for(const t of tasks){
  try{
   const corrections=t.purchase?.corrections||[];const basis=basisOf(t,corrections);
   if(t.purchase?.basis===basis){out.unchanged++;continue;}
   const rec={...evaluate(textOf(t),{taskId:t.id,dueAt:t.dueAt,status:t.status,resources,corrections,previous:t.purchase?.opportunities,now,cardsOn:flags.purchaseLightenLoadCards(env)}),basis};
   const ok=recordSchema.safeParse(rec);
   if(!ok.success){out.failed++;await recordBehaviour(store,'purchase',{kind:'invalid',detector:rec.detector},now).catch(()=>null);continue;}
   await store.update('tasks',t.id,{purchase:ok.data});out.analysed++;
   // ref: a one-way tag for the task, so a re-analysis replaces rather than double counts. Not her words, not the task id.
   await recordBehaviour(store,'purchase',{...summary(ok.data,t.status),ref:sha(`pie-ref:${t.id}`).slice(0,12)},now).catch(()=>null);
   out.linked+=await linkAcrossTasks(store,t,ok.data,now).catch(()=>0);
  }catch{out.failed++;/* the task stays exactly as she left it */}
 }
 return out;
}

// Analytics without her words: counts, categories and flags only (spec §36).
export function summary(r:PurchaseRecord,status:string){
 const acq=r.opportunities.filter(o=>o.acquire);const live=acq.filter(o=>!['cancelled','declined','deferred','fulfilled','expired'].includes(o.state));
 const req=live.filter(o=>isRequirement(o.necessity));
 const events=[req.length?'purchase_opportunity_detected':null,acq.some(o=>o.state==='cancelled'||o.state==='deferred')?'opportunity_suppressed':null,
  live.some(o=>o.existingResourceReferences.length)?'existing_resource_identified':null,live.some(o=>o.alternatives.some(a=>a!=='buy_new'))?'non_purchase_alternative_identified':null].filter(Boolean);
 return {kind:'analysed',detector:r.detector,status,events,opportunities:r.opportunities.length,requirements:req.length,explicit:req.filter(o=>o.intentSource==='explicit').length,
  inferred:req.filter(o=>o.intentSource!=='explicit').length,suppressed:acq.filter(o=>o.state==='cancelled'||o.state==='deferred').length,nonPurchase:r.opportunities.filter(o=>!o.acquire).length,
  domains:[...new Set(req.map(o=>o.domain).filter(Boolean))].slice(0,6),privacy:[...new Set(req.map(o=>o.privacyClassification))],
  commercialEligible:req.filter(o=>o.commercialAllowed).length,collectiveEligible:req.filter(o=>o.collectiveEligible).length,highConfidence:req.filter(o=>o.confidence>=0.85).length,
  eligible:r.intervention.eligible,surfaced:r.intervention.surface,reason:r.intervention.reason,pattern:r.pattern,
  signals:Object.entries(r.signals).filter(([k,v])=>k!=='cancelled'&&v===true).map(([k])=>k),cancelledEvents:r.signals.cancelled.length};
}

const STOP=new Set(['the','and','for','with','our','my','buy','get','need','organise','party','birthday','cancel','cancelled','already','ordered','booked','bought','sorted','have','got','some','this','that','from','next','week']);
const keyWords=(s:string)=>new Set(s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(w=>w.length>2&&!STOP.has(w)));
// "Birthday cake already ordered" or "cancel Emma's party" said in a new entry closes the matching need on the job she
// already has, recorded as her word on it. Only open tasks from the last 90 days; never deletes or edits the task itself.
export async function linkAcrossTasks(store:BearStore,source:Task,rec:PurchaseRecord,now:Date):Promise<number>{
 const ruled=rec.opportunities.filter(o=>o.acquire&&o.state==='cancelled'&&['already','have','other_person','borrow'].includes(o.resolution||''));
 if(!ruled.length&&!rec.signals.cancelled.length)return 0;
 const since=now.getTime()-90*86400000;const srcWords=keyWords(source.title);
 const open=(await store.list('tasks',{where:[{column:'status',value:'open'}],limit:300})).filter(t=>t.id!==source.id&&t.purchase&&Date.parse(t.createdAt)>=since);
 let n=0;const touched:string[]=[];
 for(const t of open){
  const adds:Correction[]=[];const at=now.toISOString();
  for(const o of t.purchase!.opportunities){
   if(!o.acquire||['cancelled','declined','fulfilled'].includes(o.state))continue;
   const sameNeed=ruled.find(r=>r.subcategory===o.subcategory&&!['groceries','general','gifts'].includes(o.subcategory));
   const sameEvent=!!o.template&&rec.signals.cancelled.includes(o.template)&&(srcWords.size===0||[...srcWords].some(w=>keyWords(t.title).has(w))||open.filter(x=>x.purchase!.opportunities.some(y=>y.template===o.template)).length===1);
   if(sameNeed)adds.push({key:o.key,verdict:sameNeed.resolution==='other_person'||sameNeed.resolution==='borrow'?'someone_else':'have_it',at});
   else if(sameEvent)adds.push({key:o.key,verdict:'not_needed',at});
  }
  if(!adds.length)continue;
  await store.update('tasks',t.id,{purchase:{...t.purchase!,basis:'',corrections:[...t.purchase!.corrections,...adds].slice(-24)}});n++;touched.push(t.id);
 }
 if(touched.length)await syncPurchase(store,touched,{now}).catch(()=>null);
 return n;
}

// Her own correction (from a later screen, or an API) on one thing Bear read. It always wins over Bear's reading.
export async function correctPurchase(store:BearStore,taskId:string,key:string,verdict:Correction['verdict'],now=new Date()){
 const t=await store.get('tasks',taskId);if(!t?.purchase)return null;
 const corrections=[...t.purchase.corrections.filter(c=>c.key!==key),{key,verdict,at:now.toISOString()}].slice(-24);
 await store.update('tasks',taskId,{purchase:{...t.purchase,basis:'',corrections}});
 await syncPurchase(store,[taskId],{now});
 await recordBehaviour(store,'purchase',{kind:'correction',verdict},now).catch(()=>null);
 return (await store.get('tasks',taskId))?.purchase||null;
}
