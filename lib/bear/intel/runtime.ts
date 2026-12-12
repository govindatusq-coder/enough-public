// Load Bear unified intelligence: the durable workflow runtime. A run is one responsibility moving through one compiled
// workflow (data/workflows.json). It is plain data, saved after every change, so an interrupted run resumes where it was.
//  - Steps form a dependency graph, checked for cycles before a run starts.
//  - Bear-internal steps run through handlers; a step with no handler becomes a short manual handoff, never a pretend result.
//  - Anything outside Bear needs her approval of the exact action: recipient, payload, amount, capability and expiry are
//    hashed together, and a change to any of them voids the approval (lib/bear/engine/execution.ts hashing is reused).
//  - Every external attempt goes through an outbox entry with an idempotency key, so it never runs twice. An attempt whose
//    result is unknown is reconciled before anything else; it is never retried blind.
//  - Retries are bounded; when they run out the step escalates to her.
//  - A draft or an opened page is never "sent", "booked" or "paid": only a receipt or provider confirmation completes.
// Saving uses an optimistic version check, so two writers can't both advance the same run.
import {createHash} from 'node:crypto';
import {detailsHash} from '../engine/execution.ts';
import {permits,type Decision,type Target} from './policy.ts';
import type {EvidenceClass} from './ast.ts';

export type SideEffect='none'|'internal'|'draft'|'external_read'|'external_write'|'financial'|'irreversible';
export interface StepTemplate{id:string;order:number;action:string;primitive:string;dependsOn:string[];sideEffect:SideEffect;approval:'none'|'exact';capability:string;
 timeoutHours:number;retry:{max:number;backoffMinutes:number};compensation:string;completion:string;inserted?:string}
export interface WorkflowTemplate{id:string;name:string;agentWorkflow:string;status:string;steps:StepTemplate[]}
export type StepState='pending'|'ready'|'done'|'awaiting_approval'|'approved'|'handoff'|'needs_reconcile'|'waiting'|'failed'|'escalated'|'skipped'|'cancelled';
export interface Approval{binding:string;grantedAt:string;expiresAt:string;used:boolean}
export interface OutboxEntry{key:string;stepId:string;capability:string;binding:string;state:'pending'|'sent'|'confirmed'|'failed'|'uncertain'|'cancelled';at:string;evidence?:{class:EvidenceClass;ref:string}|null}
export interface StepRun{id:string;state:StepState;attempts:number;notBefore?:string|null;evidence?:{class:EvidenceClass;ref:string}|null;note?:string|null;approval?:Approval|null;details?:Record<string,unknown>|null}
export interface Run{v:1;id:string;workflow:string;responsibilityId:string;patternId:string|null;version:number;status:'active'|'waiting'|'completed'|'cancelled'|'escalated';
 steps:StepRun[];outbox:OutboxEntry[];log:{at:string;text:string}[];createdAt:string;updatedAt:string}

// ---------- Graph ----------
export function validateTemplate(t:WorkflowTemplate):string[]{
 const e:string[]=[];const ids=new Set<string>();
 for(const s of t.steps){if(ids.has(s.id))e.push(`${t.id}: duplicate step ${s.id}`);ids.add(s.id);}
 for(const s of t.steps)for(const d of s.dependsOn)if(!ids.has(d))e.push(`${t.id}/${s.id}: depends on unknown ${d}`);
 if(cycle(t.steps))e.push(`${t.id}: dependency cycle`);
 for(const s of t.steps.filter(x=>['external_write','financial','irreversible'].includes(x.sideEffect))){
  if(s.approval!=='exact')e.push(`${t.id}/${s.id}: external effect without exact approval`);
  if(!ancestors(t.steps,s.id).some(a=>t.steps.find(x=>x.id===a)?.primitive==='request_approval'))e.push(`${t.id}/${s.id}: no approval step before it`);
 }
 return e;
}
export function cycle(steps:{id:string;dependsOn:string[]}[]):boolean{
 const indeg=new Map(steps.map(s=>[s.id,0]));for(const s of steps)for(const d of s.dependsOn)if(indeg.has(d))indeg.set(s.id,(indeg.get(s.id)||0)+1);
 const q=[...indeg].filter(([,n])=>n===0).map(([k])=>k);let seen=0;
 while(q.length){const k=q.shift()!;seen++;for(const s of steps)if(s.dependsOn.includes(k)){const n=(indeg.get(s.id)||0)-1;indeg.set(s.id,n);if(n===0)q.push(s.id);}}
 return seen!==steps.length;
}
function ancestors(steps:StepTemplate[],id:string):string[]{
 const out=new Set<string>();const walk=(x:string)=>{for(const d of steps.find(s=>s.id===x)?.dependsOn||[])if(!out.has(d)){out.add(d);walk(d);}};walk(id);return [...out];
}

// ---------- Lifecycle ----------
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
export function startRun(t:WorkflowTemplate,input:{responsibilityId:string;patternId?:string|null;now:Date}):Run{
 const bad=validateTemplate(t);if(bad.length)throw new Error(`invalid workflow: ${bad.join('; ')}`);
 const at=input.now.toISOString();
 return {v:1,id:sha(`${t.id}|${input.responsibilityId}|${at}`).slice(0,24),workflow:t.id,responsibilityId:input.responsibilityId,patternId:input.patternId??null,version:0,status:'active',
  steps:t.steps.map(s=>({id:s.id,state:s.dependsOn.length?'pending':'ready',attempts:0})),outbox:[],log:[{at,text:`Started ${t.name}`}],createdAt:at,updatedAt:at};
}
const step=(r:Run,id:string)=>{const s=r.steps.find(x=>x.id===id);if(!s)throw new Error(`unknown step ${id}`);return s;};
const tpl=(t:WorkflowTemplate,id:string)=>t.steps.find(x=>x.id===id)!;
function touch(r:Run,now:Date,text:string):Run{return {...r,updatedAt:now.toISOString(),log:[...r.log,{at:now.toISOString(),text}].slice(-60)};}
function promote(r:Run,t:WorkflowTemplate):Run{
 const done=new Set(r.steps.filter(s=>s.state==='done'||s.state==='skipped').map(s=>s.id));
 const steps=r.steps.map(s=>s.state==='pending'&&tpl(t,s.id).dependsOn.every(d=>done.has(d))?{...s,state:'ready' as StepState}:s);
 const all=steps.every(s=>['done','skipped','cancelled'].includes(s.state));
 const stuck=steps.some(s=>s.state==='escalated');
 const waiting=!all&&!steps.some(s=>s.state==='ready');
 return {...r,steps,status:r.status==='cancelled'?'cancelled':all?'completed':stuck?'escalated':waiting?'waiting':'active'};
}

export type Handler=(input:{run:Run;step:StepTemplate;now:Date})=>Promise<{ok:true;evidence?:{class:EvidenceClass;ref:string};note?:string}|{ok:false;error:string}>;
export interface Adapter{capability:string;perform(details:Record<string,unknown>,key:string):Promise<{status:'confirmed'|'failed'|'uncertain';evidence?:{class:EvidenceClass;ref:string}}>;
 lookup?(key:string):Promise<'done'|'not_done'|'unknown'>}
export interface Deps{handlers?:Record<string,Handler>;adapters?:Record<string,Adapter>;decision?:Decision|null;now:Date}

// Run every step that is ready now, once. Returns the new run; the caller saves it.
// Steps that become ready because of this pass run in the same call (bounded by the number of steps).
export async function advance(r0:Run,t:WorkflowTemplate,d:Deps):Promise<Run>{
 let r=r0;
 for(let i=0;i<=t.steps.length;i++){const before=JSON.stringify(r.steps);r=await wave(r,t,d);if(JSON.stringify(r.steps)===before)break;}
 return r;
}
async function wave(r0:Run,t:WorkflowTemplate,d:Deps):Promise<Run>{
 let r=promote(r0,t);if(r.status==='cancelled'||r.status==='completed')return r;
 for(const s of r.steps.filter(x=>x.state==='ready'&&(!x.notBefore||Date.parse(x.notBefore)<=d.now.getTime()))){
  const st=tpl(t,s.id);
  if(st.primitive==='request_approval'){r=setStep(r,s.id,{state:'awaiting_approval'});r=touch(r,d.now,`Waiting for your OK: ${st.action}`);continue;}
  if(st.primitive==='execute_supported_action'){r=await executeStep(r,t,st,d);continue;}
  const h=d.handlers?.[st.primitive];
  if(!h){r=setStep(r,s.id,{state:'handoff',note:`Bear can’t do this step itself yet: ${st.action}`});r=touch(r,d.now,`For you: ${st.action}`);continue;}
  const out=await h({run:r,step:st,now:d.now}).catch(e=>({ok:false as const,error:String(e?.message||e)}));
  if(out.ok){r=setStep(r,s.id,{state:'done',attempts:s.attempts+1,evidence:out.evidence??null,note:out.note??null});r=touch(r,d.now,`Done: ${st.action}`);}
  else r=failOrRetry(r,st,s,d.now,out.error);
 }
 return promote(r,t);
}
function setStep(r:Run,id:string,patch:Partial<StepRun>):Run{return {...r,steps:r.steps.map(s=>s.id===id?{...s,...patch}:s)};}
function failOrRetry(r:Run,st:StepTemplate,s:StepRun,now:Date,error:string):Run{
 const attempts=s.attempts+1;
 if(attempts<=st.retry.max)return touch(setStep(r,s.id,{state:'ready',attempts,notBefore:new Date(now.getTime()+st.retry.backoffMinutes*60000*attempts).toISOString(),note:error}),now,`Will try again: ${st.action}`);
 return touch(setStep(r,s.id,{state:'escalated',attempts,note:error}),now,`Needs you: ${st.action} didn’t work (${error})`);
}

// Her decision on an approval step, bound to the exact details of the action that follows it.
export function approve(r:Run,t:WorkflowTemplate,stepId:string,details:Record<string,unknown>,now:Date,ttlHours=168):Run{
 const s=step(r,stepId);if(tpl(t,stepId).primitive!=='request_approval'||s.state!=='awaiting_approval')throw new Error('not awaiting approval');
 const binding=bindingOf(details);
 const r2=setStep(r,stepId,{state:'done',approval:{binding,grantedAt:now.toISOString(),expiresAt:new Date(now.getTime()+ttlHours*3600000).toISOString(),used:false},details});
 return promote(touch(r2,now,'You said yes'),t);
}
export function decline(r:Run,t:WorkflowTemplate,stepId:string,now:Date):Run{return cancelRun(r,t,now,'You said no');}
export const bindingOf=(d:Record<string,unknown>)=>detailsHash({recipient:d.recipient??null,payload:d.payload??null,amountCents:d.amountCents??null,capability:d.capability??null});

const TARGET:Record<string,Target>={external_write:'external_message',financial:'payment',irreversible:'submission'};
async function executeStep(r:Run,t:WorkflowTemplate,st:StepTemplate,d:Deps):Promise<Run>{
 const s=step(r,st.id);
 // The approval this action rests on: the nearest approval step before it.
 const appr=r.steps.find(x=>x.approval&&ancestors(t.steps,st.id).includes(x.id));
 const live=s.details||appr?.details||null;
 if(!appr?.approval||!live)return touch(setStep(r,st.id,{state:'awaiting_approval',note:'needs your OK first'}),d.now,`Waiting for your OK: ${st.action}`);
 if(appr.approval.used||Date.parse(appr.approval.expiresAt)<d.now.getTime()||appr.approval.binding!==bindingOf(live))
  return touch(setStep(reopen(r,appr.id),st.id,{state:'pending',note:'the details changed or the OK expired; it needs a fresh OK'}),d.now,'Needs a fresh OK');
 if(d.decision&&!permits(d.decision,TARGET[st.sideEffect]||'external_message'))return touch(setStep(r,st.id,{state:'escalated',note:`stopped by ${d.decision.gated.get(TARGET[st.sideEffect]||'external_message')?.rule}`}),d.now,'Stopped by a rule');
 const key=sha(`${r.id}|${st.id}|${appr.approval.binding}`);
 const prior=r.outbox.find(o=>o.key===key);
 if(prior&&['sent','uncertain'].includes(prior.state))return touch(setStep(r,st.id,{state:'needs_reconcile'}),d.now,'Checking whether it already went through');
 if(prior?.state==='confirmed')return setStep(r,st.id,{state:'done',evidence:prior.evidence??null});
 const capability=String(live.capability||st.capability);const adapter=d.adapters?.[capability];
 if(!adapter)return touch(setStep(r,st.id,{state:'handoff',note:'Bear can’t do this itself: it’s ready for you to do, and you can tell Bear when it’s done'}),d.now,`Ready for you to do: ${st.action}`);
 let r2:Run={...r,outbox:[...r.outbox.filter(o=>o.key!==key),{key,stepId:st.id,capability,binding:appr.approval.binding,state:'sent',at:d.now.toISOString()}]};
 r2=setStep(r2,appr.id,{approval:{...appr.approval,used:true}});
 const res=await adapter.perform(live,key).catch(()=>({status:'uncertain' as const,evidence:undefined}));
 r2={...r2,outbox:r2.outbox.map(o=>o.key===key?{...o,state:res.status,evidence:res.evidence??null}:o)};
 if(res.status==='confirmed'&&res.evidence&&['transaction_receipt','provider_confirmation','execution_result'].includes(res.evidence.class))
  return touch(setStep(r2,st.id,{state:'done',attempts:s.attempts+1,evidence:res.evidence}),d.now,`Done, with a receipt: ${st.action}`);
 if(res.status==='failed')return touch(setStep(r2,st.id,{state:'escalated',attempts:s.attempts+1,note:'it didn’t go through'}),d.now,'It didn’t go through');
 return touch(setStep(r2,st.id,{state:'needs_reconcile',attempts:s.attempts+1}),d.now,'Not sure it went through: checking before anything else');
}
function reopen(r:Run,approvalStepId:string):Run{return setStep(r,approvalStepId,{state:'awaiting_approval',approval:null});}

// An attempt with an unknown result: ask the integration, or take her word or a receipt. Never retried blind.
export async function reconcile(r:Run,t:WorkflowTemplate,stepId:string,input:{adapter?:Adapter;evidence?:{class:EvidenceClass;ref:string}|null;now:Date}):Promise<Run>{
 const s=step(r,stepId);if(s.state!=='needs_reconcile')return r;const o=[...r.outbox].reverse().find(x=>x.stepId===stepId);
 if(input.evidence){const strong=['transaction_receipt','provider_confirmation','execution_result'].includes(input.evidence.class);
  const r2={...r,outbox:r.outbox.map(x=>x===o?{...x,state:'confirmed' as const,evidence:input.evidence}:x)};
  return promote(touch(setStep(r2,stepId,{state:'done',evidence:input.evidence,note:strong?null:'you said it’s done'}),input.now,strong?'Confirmed with a receipt':'You said it’s done'),t);}
 const seen=o&&input.adapter?.lookup?await input.adapter.lookup(o.key).catch(()=>'unknown' as const):'unknown';
 if(seen==='done')return promote(touch(setStep({...r,outbox:r.outbox.map(x=>x===o?{...x,state:'confirmed' as const}:x)},stepId,{state:'done'}),input.now,'Confirmed it went through'),t);
 if(seen==='not_done')return touch(setStep({...r,outbox:r.outbox.map(x=>x===o?{...x,state:'failed' as const}:x)},stepId,{state:'escalated',note:'it didn’t go through'}),input.now,'It didn’t go through');
 return touch(setStep(r,stepId,{state:'escalated',note:'Bear can’t tell whether it went through. Check before trying again.'}),input.now,'Can’t tell if it went through: over to you');
}
// She did the handed-off step herself.
export function completeHandoff(r:Run,t:WorkflowTemplate,stepId:string,now:Date,evidence:{class:EvidenceClass;ref:string}={class:'user_statement',ref:'marked done by you'}):Run{
 const s=step(r,stepId);if(s.state!=='handoff')throw new Error('not a handoff');
 return promote(touch(setStep(r,stepId,{state:'done',evidence}),now,'You did it'),t);
}
export function cancelRun(r:Run,t:WorkflowTemplate,now:Date,why='Cancelled'):Run{
 const steps=r.steps.map(s=>['done','skipped'].includes(s.state)?s:{...s,state:'cancelled' as StepState});
 const outbox=r.outbox.map(o=>o.state==='pending'?{...o,state:'cancelled' as const}:o);
 return touch({...r,steps,outbox,status:'cancelled'},now,why);
}

// ---------- Saving ----------
export interface RunStore{get(id:string):Promise<Run|null>;put(run:Run,expectedVersion:number):Promise<void>}
export class VersionConflict extends Error{constructor(){super('run changed since it was read');}}
export class MemoryRunStore implements RunStore{
 private m=new Map<string,Run>();
 async get(id:string){const r=this.m.get(id);return r?structuredClone(r):null;}
 async put(run:Run,expected:number){const cur=this.m.get(run.id);if((cur?.version??0)!==expected)throw new VersionConflict();this.m.set(run.id,structuredClone({...run,version:expected+1}));}
}
// Read, change, save; on a version clash, read again and redo the change (bounded).
export async function withRun(store:RunStore,id:string,change:(r:Run)=>Promise<Run>|Run,tries=3):Promise<Run>{
 for(let i=0;i<tries;i++){const r=await store.get(id);if(!r)throw new Error('run not found');const next=await change(r);
  try{await store.put(next,r.version);return {...next,version:r.version+1};}catch(e){if(!(e instanceof VersionConflict))throw e;}}
 throw new VersionConflict();
}
