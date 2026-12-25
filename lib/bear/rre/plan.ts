// RRE part 2: the plan Bear keeps for each responsibility, its status, and the execution state machine.
// The plan is stored with the task (validated shape, versioned); the task stays the single record of the responsibility.
import {addDays,daysBetween} from '../domain/dates.ts';
import {deadlinesFor,opportunitiesFor,pathwaysFor,rankPathways,understand,type AISignUp,type Deadlines,type Dependency,type Kind,type Method,type Opportunity,type Pathway,type Step} from './model.ts';

export type ExecState='not_started'|'preparing'|'ready_for_review'|'awaiting_approval'|'approved'|'executing'|'waiting_external'|'completed'|'failed'|'cancelled';
export type RStatus='captured'|'planning'|'ready'|'awaiting_approval'|'in_progress'|'waiting'|'completed'|'blocked';
export interface Prepared{kind:'shopping'|'draft'|'call'|'steps'|'shortlist'|'bill'|'form'|'note';title:string;lines:string[];links:{label:string;url:string}[];draft?:{to:string;subject:string;body:string}|null;note:string;at:string;
 /** What it was prepared from (title | due date | way chosen), so Bear can tell when it no longer fits. Absent on older records. */
 basis?:string;
 /** Bear refreshed it by itself, and why ("you changed the date"). */
 updated?:{at:string;reason:string}|null;
 /** It may no longer fit and Bear can't safely redo it (gift ideas): why, for her to check. */
 stale?:{at:string;reason:string}|null;
 /** A sign-up search is running in the background (started at this time); the page checks back until it's done. */
 searching?:string|null;
 /** Bear couldn't search because today's searching allowance is used up: nothing she types now would help. */
 limit?:boolean}
// Whether what Bear prepared is real work she can check on the job's page: a message with something real to say, a page it
// found on the web, payment details, a filled form, a shortlist with ideas in it. Bear's stock "could you take care of …"
// message, ideas to get started, a search still running and an empty shortlist are not: they never make a job "Ready for
// you", and its status never says "Ready for you to check" because of them.
const STOCK_MESSAGES=/^A message (?:to hand it on|asking someone to do it)$/;
export function realWork(p:Prepared|null|undefined):boolean{
 if(!p||p.searching||p.stale)return false;
 switch(p.kind){
  case 'draft':return !STOCK_MESSAGES.test(p.title)&&!!p.draft?.body?.trim()&&!/\[[^\]]+\]/.test(p.draft.body);
  case 'note':case 'call':return p.links.length>0;
  case 'shortlist':return p.lines.some(l=>!/no ideas yet|^Nothing on .* yet|^Aim to have/i.test(l));
  case 'shopping':return p.lines.length>0;
  case 'bill':case 'form':return true;
  default:return false;
 }
}
export const isStockMessage=(p:Prepared|null|undefined)=>!!p&&STOCK_MESSAGES.test(p.title);
export interface Plan{v:1;rules:string;kind:Kind;outcome:string;people:string[];item:string|null;deadlineSource:'stated'|'known_date'|null;
 pathways:Pathway[];selected:string;chosenBy:'bear'|'you';opportunities:Opportunity[];deadlines:Deadlines;dependencies:Dependency[];
 stepIndex:number;execution:{state:ExecState;log:{at:string;text:string}[];prepared:Prepared|null;key:string|null;
  /** When she set aside what Bear made: Bear doesn't make it again by itself (she can still ask). */setAside?:string|null};
 dismissed:string[];builtAt:string;basis?:string}
export const RULES_VERSION='rre-5';

export interface PlanInput{id:string;title:string;original:string;dueAt:string|null;listId:string|null;today:string;children?:string[];minutesGuess:number;prefer?:{method?:Method|null;avoid?:Method|null};chosen?:string|null;
 /** Bear's AI read it as a sign-up the rules didn't (lib/bear/rre/signup-ai.ts). */
 aiSignUp?:AISignUp|null}
export function buildPlan(i:PlanInput,now=new Date()):Plan{
 const u=understand({title:i.title,original:i.original,dueAt:i.dueAt,listId:i.listId,today:i.today,children:i.children,aiSignUp:i.aiSignUp??null});
 const paths=pathwaysFor(u,{title:i.title,original:i.original,today:i.today,minutesGuess:i.minutesGuess});
 const ranked=rankPathways(paths,i.prefer||{});const chosen=i.chosen&&paths.find(p=>p.id===i.chosen&&p.feasibility!=='infeasible');
 const sel=chosen||ranked[0];
 return {v:1,rules:RULES_VERSION,kind:u.kind,outcome:u.outcome,people:u.people,item:u.item,deadlineSource:u.deadlineSource,pathways:paths,selected:sel.id,chosenBy:chosen?'you':'bear',
  opportunities:opportunitiesFor(u,paths,i.today),deadlines:deadlinesFor(u,sel),dependencies:[],stepIndex:0,
  execution:{state:'not_started',log:[],prepared:null,key:null},dismissed:[],builtAt:now.toISOString()};
}
export const selectedPath=(p:Plan)=>p.pathways.find(x=>x.id===p.selected)||p.pathways[0];
export const currentStep=(p:Plan):Step|null=>selectedPath(p).steps[p.stepIndex]||null;

// What the person sees: one plain status, kept separate from the execution state of the current step.
export function statusOf(p:Plan,taskStatus:string,today:string):RStatus{
 if(taskStatus==='done')return 'completed';
 const s=currentStep(p);if(!s)return 'completed';
 const openDep=p.dependencies.find(d=>d.status==='open');
 if(openDep)return openDep.expectedBy&&openDep.expectedBy<today?'ready':'waiting';
 if(selectedPath(p).feasibility==='infeasible')return 'blocked';
 // Something to check: real work only (an approval with nothing prepared, like a purchase to confirm, still counts).
 if((p.execution.state==='ready_for_review'||p.execution.state==='awaiting_approval')&&(!p.execution.prepared||realWork(p.execution.prepared)))return 'awaiting_approval';
 if(p.stepIndex===0&&s.who==='bear')return p.execution.state==='not_started'?'captured':'planning';
 if(p.stepIndex>0)return 'in_progress';
 return 'ready';
}
/** What Bear prepared or found by itself shows only when Bear's AI is on, or when she asked Bear to work on this job. */
// Messages Bear drafted before this rule (25 Dec 2026) still show: the App Store reviewer's sample job relies on one.
const RULE_FROM='2026-12-25T09:00:00.000Z';
export const bearMayShow=(t:{bearAsked?:string|null;helpBrief?:{at:string}|null;rre?:{execution?:{prepared?:{kind?:string;at?:string}|null}}|null},aiOn:boolean)=>{
 if(aiOn||!!t.bearAsked||!!t.helpBrief?.at)return true;
 const p=t.rre?.execution?.prepared;return !!p&&p.kind==='draft'&&typeof p.at==='string'&&p.at<RULE_FROM;};
export const statusLabel:Record<RStatus,string>={captured:'Captured',planning:'Planning',ready:'Ready for action',awaiting_approval:'Ready for you to check',in_progress:'In progress',waiting:'Waiting for a response',completed:'Completed',blocked:'Blocked'};

// Moving through the plan. Each move is recorded; nothing is marked complete until the outcome itself is confirmed.
export function advance(p:Plan,now:Date,today:string,note:string):Plan{
 const path=selectedPath(p);const next=p.stepIndex+1;const at=now.toISOString();
 const log=[...p.execution.log,{at,text:note}].slice(-30);
 const s=path.steps[next];
 if(!s)return {...p,stepIndex:next,execution:{...p.execution,state:'completed',log}};
 if(s.kind==='wait'){
  // Waiting on something outside her control (a delivery, a reply): Bear checks back on the expected day.
  const expectedBy=addDays(today,s.waitDays||2);
  const dep:Dependency={id:`${path.id}-${s.id}`,what:s.text,kind:s.id==='deliver'?'delivery':'external',expectedBy,status:'open'};
  return {...p,stepIndex:next,dependencies:[...p.dependencies.filter(d=>d.id!==dep.id),dep],deadlines:{...p.deadlines,followUp:expectedBy},execution:{...p.execution,state:'waiting_external',log}};
 }
 return {...p,stepIndex:next,execution:{...p.execution,state:s.who==='you'?'ready_for_review':'not_started',log}};
}
// The thing she was waiting on happened (it arrived, they replied).
export function resolveWait(p:Plan,now:Date,today:string,note:string):Plan{
 const s=currentStep(p);if(!s||s.kind!=='wait')return p;
 const met={...p,dependencies:p.dependencies.map(d=>d.status==='open'?{...d,status:'met' as const}:d)};
 return advance(met,now,today,note);
}
// The pathway failed (it didn't arrive, the shop was out): switch to the next feasible way and keep the responsibility open.
export function switchPathway(p:Plan,to:string,now:Date,why:string,by:'you'|'bear'):Plan{
 const target=p.pathways.find(x=>x.id===to);if(!target||target.feasibility==='infeasible')return p;
 const failedLog={at:now.toISOString(),text:why};
 return {...p,selected:to,chosenBy:by,stepIndex:0,dependencies:[],deadlines:{...p.deadlines,action:p.deadlines.outcome&&target.leadDays?addDays(p.deadlines.outcome,-target.leadDays):p.deadlines.outcome,followUp:null},
  execution:{state:'not_started',log:[...p.execution.log,failedLog].slice(-30),prepared:null,key:null}};
}
export const daysLeft=(iso:string|null,today:string)=>iso?daysBetween(today,iso):null;
