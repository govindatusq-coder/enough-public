// Load Bear unified intelligence in shadow mode. After a task is saved (never before Drop Bear answers) Bear reads it
// through the shared engine: the closest responsibility patterns, the canonical responsibility, the policy decision at
// each stage, the workflow it would follow, the anticipatory triggers and a safety screen of anything Bear has prepared.
// The reading is kept on the task (task.intel) and nothing she sees changes: no wording, no notification, no action.
// It is idempotent: the same words, status, date, plan state and engine version give the same basis, and nothing is written.
// The purchase reading (task.purchase) stays the one procurement record: the responsibility only points at it.
import {createHash} from 'node:crypto';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {flags} from '../flags.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {retrieve} from './catalogue.ts';
import {signals,screen,urgentGuidance} from './domains.ts';
import {decide,type Stage} from './policy.ts';
import {canonical,factsOf} from './responsibility.ts';
import {triggersFor} from './triggers.ts';
import {knowledge,INTEL_VERSION,type Knowledge} from './load.ts';

type Env=Record<string,string|undefined>;
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const SHADOW_STAGES:Stage[]=['capture','classify','plan','prepare','execute','notify'];

export interface IntelReading{v:1;version:string;basis:string;at:string;
 pattern:{id:string;title:string;score:number}|null;alternatives:{id:string;score:number}[];
 kind:string;readiness:string;deadline:string;owner:'self'|'transferred';
 policy:{fired:string[];gated:Partial<Record<Stage,string[]>>;prohibited:string[];unknown:number;failClosed:number};
 workflow:{id:string;agentWorkflow:string}|null;
 triggers:{trigger:string;suggestedStart:string|null;officialDeadline:string|null;suppressed:string|null}[];
 screen:string[];urgent:boolean;purchase:{linked:boolean;needs:number}|null}

export function textOf(t:Task):string{
 const own=t.sorted?.originalInput&&t.sorted.originalInput.length<=600?t.sorted.originalInput:'';
 return (own&&own.toLowerCase()!==t.title.toLowerCase()?`${t.title}. ${own}`:t.title).slice(0,1500);
}
const preparedText=(t:Task)=>{const p=t.rre?.execution?.prepared;if(!p)return '';return [p.title,...p.lines,p.note,p.draft?.subject||'',p.draft?.body||''].join('\n').slice(0,6000);};
export const basisOf=(t:Task)=>sha([INTEL_VERSION,textOf(t),t.status,t.dueAt||'',t.readiness||'',t.rre?.execution?.state||'',sha(preparedText(t)),t.sharedOut?.status||'',t.delegation?.status||'',t.purchase?.basis||''].join('|')).slice(0,40);

export function readIntel(t:Task,k:Knowledge=knowledge(),opts:{now?:Date;openSameOutcome?:number;urgentCount?:number}={}):IntelReading{
 const now=opts.now||new Date();const today=now.toISOString().slice(0,10);
 const text=textOf(t);const s=signals(text);
 const hits=retrieve(k.index,text,3);const pattern=hits[0]?k.byId.get(hits[0].id)||null:null;
 const r=canonical(t,{hits,pattern,signals:s});
 const ctx=factsOf(r,t,s,{openSameOutcome:opts.openSameOutcome??0,urgentCount:opts.urgentCount??0,today});
 const fired=new Set<string>(),prohibited=new Set<string>(),unknown=new Set<string>();const gated:IntelReading['policy']['gated']={};let failClosed=0;
 for(const stage of SHADOW_STAGES){
  const d=decide(k.rules,ctx,{stage,patternId:pattern?.id??null,jurisdiction:'AU-QLD',now});
  for(const f of d.fired){fired.add(f.rule.id);if(f.why==='fail_closed')failClosed++;}
  for(const b of d.prohibited)prohibited.add(b);for(const u of d.unknown)unknown.add(u);
  if(d.gated.size)gated[stage]=[...d.gated.keys()].sort();
 }
 const wf=pattern?k.workflows.get(pattern.procedure.workflow)||null:null;
 const done={sent:t.rre?.execution?.state==='completed'||t.rre?.execution?.state==='waiting_external',booked:t.status==='done',paid:t.status==='done',submitted:t.status==='done'};
 const prep=preparedText(t);
 return {v:1,version:INTEL_VERSION,basis:basisOf(t),at:now.toISOString(),
  pattern:r.pattern,alternatives:hits.slice(1).map(h=>({id:h.id,score:Math.round(h.score*100)/100})),
  kind:r.kind,readiness:r.readiness,deadline:r.deadline.type,owner:r.cognitiveOwner.who==='self'?'self':'transferred',
  policy:{fired:[...fired].sort(),gated,prohibited:[...prohibited].sort(),unknown:unknown.size,failClosed},
  workflow:wf?{id:wf.id,agentWorkflow:wf.agentWorkflow}:null,
  triggers:triggersFor({id:t.id,text,dueAt:t.dueAt?t.dueAt.slice(0,10):null,deadlineStated:r.deadline.type==='explicit'&&r.deadline.source!=='window',today})
   .map(x=>({trigger:x.trigger,suggestedStart:x.suggestedStart,officialDeadline:x.officialDeadline,suppressed:x.suppressed})),
  screen:prep?screen(prep,{done}).hits:[],urgent:!!urgentGuidance(s),
  purchase:t.purchase?{linked:true,needs:(t.purchase.opportunities||[]).filter(o=>o.acquire).length}:null};
}

// Analytics without her words: ids, counts and flags only.
export function summary(x:IntelReading,status:string){
 return {kind:'reading',status,pattern:x.pattern?.id??null,domain:x.pattern?.id.slice(0,3)??null,fired:x.policy.fired.length,
  gatedStages:Object.keys(x.policy.gated).length,prohibited:x.policy.prohibited.length,unknown:x.policy.unknown,workflow:x.workflow?.id??null,
  triggers:x.triggers.length,screenHits:x.screen.length,urgent:x.urgent};
}

export interface SyncResult{read:number;unchanged:number;failed:number;skipped?:string}
export async function syncIntel(store:BearStore,ids:string[]|null,opts:{now?:Date;env?:Env;k?:Knowledge}={}):Promise<SyncResult>{
 const env=opts.env||process.env,now=opts.now||new Date();const out:SyncResult={read:0,unchanged:0,failed:0};
 if(!flags.intelShadow(env))return {...out,skipped:'flag_off'};
 const k=opts.k||knowledge();
 const tasks=ids?(await Promise.all([...new Set(ids)].slice(0,50).map(id=>store.get('tasks',id)))).filter((t):t is Task=>!!t)
  :await store.list('tasks',{where:[{column:'status',value:'open'}],limit:300});
 const open=tasks.filter(t=>t.status==='open');
 const urgentCount=open.filter(t=>t.light?.level==='red'||t.sorted?.urgency==='red').length;
 for(const t of tasks){
  try{
   const basis=basisOf(t);if(t.intel?.basis===basis){out.unchanged++;continue;}
   const words=textOf(t).toLowerCase();
   const same=open.filter(o=>o.id!==t.id&&textOf(o).toLowerCase()===words).length;
   const reading=readIntel(t,k,{now,openSameOutcome:same,urgentCount});
   await store.update('tasks',t.id,{intel:reading});out.read++;
   await recordBehaviour(store,'intel',{...summary(reading,t.status),ref:sha(`intel-ref:${t.id}`).slice(0,12)},now).catch(()=>null);
  }catch{out.failed++;/* the task stays exactly as she left it */}
 }
 return out;
}
