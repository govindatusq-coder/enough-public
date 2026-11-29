// The agent's durable state for ONE responsibility. It lives on the existing task (task.agent), so the task stays the one
// canonical item across chat, lists, the task page and every handoff: no second record to drift. Everything here is
// optional to older tasks; a task without it behaves exactly as before.
import type {Evidence,RouteKey,Transport} from './routes.ts';
import type {RiskTier,WorkflowKey} from './workflowRegistry.ts';
import type {Goal} from './goals.ts';
import type {Watch} from './backgroundWatcher.ts';
import type {Decision} from './mandateGuard.ts';

export type Intent='remember'|'interpret'|'research'|'prepare'|'arrange'|'obtain'|'transfer'|'verify';
export type Workflow='opt_out'|'reschedule'|'notice_change'|'no_action'|'kit_item'|'agenda'|'payment';
// What she can stop thinking about, step by step. A verified intermediate step is never the verified goal.
export type Milestone='captured'|'prepared'|'ready'|'awaiting_evidence'|'waiting_person'|'agreed'|'recorded'|'verified'|'no_action'|'blocked'|'ordered'|'received'|'at_destination';
export type FactSource='said'|'answer'|'profile'|'contacts'|'calendar'|'notice'|'research';
export interface Fact{value:string;source:FactSource;at:string;verified:boolean}
export interface Question{id:string;field:string;text:string;askedAt:string;answer:string|null;answeredAt:string|null}
export interface Recipient{name:string;email:string;source:'contacts'|'calendar'|'household'|'said'}
export interface Draft{version:number;to:string;toOptions:Recipient[];subject:string;body:string;editedByUser:boolean;threadId:string|null;savedAt:string}
export type HandoffState='prepared'|Exclude<Evidence,'none'>;
export interface Handoff{id:string;route:RouteKey;transport:Transport;account:string|null;draftVersion:number|null;effect:string;expected:string;state:HandoffState;
 key:string;externalRef:string|null;createdAt:string;updatedAt:string;history:{state:HandoffState;at:string;note?:string}[]}
export interface Slot{date:string;time:string|null;text:string;source:FactSource}
export interface AgentState{v:1;workflow:Workflow;intent:Intent;outcome:string;endpoint:string;milestone:Milestone;
 facts:Record<string,Fact>;questions:Question[];unresolved:string[];draft:Draft|null;handoffs:Handoff[];
 waitingFor:string|null;nextOwner:string;slot:Slot|null;log:{at:string;what:string}[];
 // Instance overrides only; the shared contract is hydrated from the registry by key. Absent on records from before this.
 workflowKey?:WorkflowKey;routeKey?:RouteKey;riskTier?:RiskTier;confidence?:number|null;sourceQuote?:string|null;
 goal?:Goal|null;watches?:Watch[];guardLog?:{at:string;action:string;tier:Decision['tier'];decision:Decision['decision'];approved:boolean;reasons:string[]}[]}

// ---------- Clarification: at most THREE facts asked per responsibility, ever ----------
export const MAX_QUESTIONS=3;
export interface Blocker{field:string;text:string;decisive:boolean}
// Which of these to ask now. Answered or already-asked fields are never asked again; optional details are never asked;
// once the budget is spent the rest become "unresolved", shown where she acts instead of in chat.
export function questionsToAsk(s:Pick<AgentState,'questions'|'facts'>,blockers:Blocker[]):{ask:Blocker[];unresolved:string[]}{
 const known=(f:string)=>!!s.facts[f]||s.questions.some(q=>q.field===f);
 const open=blockers.filter(b=>b.decisive&&!known(b.field));
 const left=Math.max(0,MAX_QUESTIONS-s.questions.length);
 return {ask:open.slice(0,left),unresolved:open.slice(left).map(b=>b.field)};
}
export const pendingQuestions=(s:Pick<AgentState,'questions'>)=>s.questions.filter(q=>q.answer===null);
export const questionsLeft=(s:Pick<AgentState,'questions'>)=>Math.max(0,MAX_QUESTIONS-s.questions.length);

// ---------- Handoff transitions ----------
// Opening a composer, coming back to Bear or dismissing a share sheet proves nothing: those are 'opened' or 'unknown'.
const NEXT:Record<HandoffState,HandoffState[]>={
 prepared:['opened','user_cancelled','failed','provider_confirmed','unknown'],   // a send attempted straight from Bear can come back unconfirmed
 opened:['draft_saved','user_cancelled','provider_confirmed','user_reported','unknown','failed'],
 draft_saved:['opened','user_cancelled','provider_confirmed','user_reported','unknown'],
 unknown:['provider_confirmed','user_reported','user_cancelled','failed'],
 failed:['opened','prepared'],user_cancelled:[],provider_confirmed:[],user_reported:['provider_confirmed'],
};
export const canMove=(from:HandoffState,to:HandoffState)=>from===to||NEXT[from].includes(to);
export const DONE_STATES:HandoffState[]=['provider_confirmed','user_reported'];
// Before anything that could be a second send, payment or booking: an earlier attempt that may have gone through has to be
// reconciled first, and one that did go through is never repeated without her saying so.
export function duplicateGuard(s:Pick<AgentState,'handoffs'>,route:RouteKey):{ok:true}|{ok:false;reason:'already_done'|'reconcile_first';handoff:Handoff}{
 const mine=s.handoffs.filter(h=>h.route===route);
 const done=mine.find(h=>DONE_STATES.includes(h.state));if(done)return {ok:false,reason:'already_done',handoff:done};
 const unsure=mine.find(h=>h.state==='unknown');if(unsure)return {ok:false,reason:'reconcile_first',handoff:unsure};
 return {ok:true};
}
export const evidenceLabel:Record<HandoffState,string>={prepared:'Ready',opened:'Opened',draft_saved:'Draft kept',user_cancelled:'Not sent',provider_confirmed:'Confirmed by the provider',
 user_reported:'You told Bear',unknown:'Not confirmed yet',failed:'Didn’t go through'};
