// Load Bear unified intelligence: one canonical responsibility per outcome, read from the task Bear already keeps.
// Nothing here changes the task: it reads her words, Drop Bear's understanding, the plan, shares and purchase reading,
// and lays them out as the responsibility the spec describes, plus the facts the policies read. Unknown stays unknown.
import type {Task} from '../domain/types.ts';
import type {Fact} from './ast.ts';
import type {Hit,Pattern} from './catalogue.ts';
import type {Signals} from './domains.ts';

export type Readiness='captured'|'needs_information'|'ready'|'in_progress'|'waiting'|'completed'|'cancelled';
export type DeadlineType='explicit'|'inferred_window'|'flexible'|'none'|'unknown';
export interface Responsibility{id:string;original:string;source:'drop_bear'|'voice'|'share'|'board';userId:string;beneficiary:string|null;
 cognitiveOwner:{who:'self'|string;basis:'default'|'accepted_transfer'};performers:string[];pattern:{id:string;title:string;score:number}|null;
 domains:string[];aliases:string[];intent:string|null;outcome:string|null;requirements:string[];dependencies:string[];
 deadline:{type:DeadlineType;date:string|null;source:'stated'|'web'|'words'|'window'|null;timezone:string};preparationWindow:{start:string|null;basis:'heuristic'|null};
 urgency:'red'|'amber'|'green'|null;constraints:string[];evidence:{class:string;about:string}[];readiness:Readiness;
 actionState:string;transactionState:'none'|'prepared'|'awaiting_approval'|'executed'|'confirmed';transferState:'none'|'proposed'|'accepted'|'declined'|'discussion';
 completionCriterion:string|null;kind:'obligation'|'information'|'question'|'aspiration'|'cancellation'|'correction'}

export function readinessOf(t:Task):Readiness{
 if(t.status==='done')return 'completed';if(t.status==='dropped'||t.status==='archived')return 'cancelled';
 if(t.readiness==='waiting'||t.delegation&&['SENT','ACCEPTED'].includes(t.delegation.status))return 'waiting';
 if(t.readiness==='needs_info')return 'needs_information';
 const st=t.rre?.execution?.state;if(st==='preparing'||st==='executing'||st==='approved'||st==='awaiting_approval')return 'in_progress';if(st==='waiting_external')return 'waiting';
 return t.rre?'ready':'captured';
}
export function deadlineOf(t:Task):Responsibility['deadline']{
 const tz='Australia/Brisbane';
 if(t.dueAt){const src=t.sorted?.deadlineSource==='web'?'web':t.dateFromWords?'words':'stated';
  return {type:t.understood?.unsureDate?'unknown':'explicit',date:t.dueAt,source:src,timezone:tz};}
 if(t.sorted?.windowBy)return {type:'inferred_window',date:t.sorted.windowBy,source:'window',timezone:tz};
 return {type:t.understood?.unsureDate?'unknown':'none',date:null,source:null,timezone:tz};
}
const transferOf=(t:Task):Responsibility['transferState']=>{
 const s=t.sharedOut;if(!s||s.mode!=='transfer')return 'none';
 return s.status==='accepted'||s.status==='done'?'accepted':s.status==='declined'?'declined':s.status==='discussing'?'discussion':'proposed';
};
export function kindOf(t:Task,s:Signals):Responsibility['kind']{
 const labels=t.understood?.labels||[];
 if(t.understood?.load==='informational')return 'information';
 if(s.aspiration)return 'aspiration';
 if(s.question&&!/\b(?:book|call|pay|buy|ring|email|ask|fill|sign|renew)\b/i.test(t.title))return 'question';
 if(labels.some(l=>/^C2[0-9]$/.test(l))&&/\b(?:cancel\w*|called off|not going|no longer)\b/i.test(t.title))return 'cancellation';
 return 'obligation';
}
export function canonical(t:Task,input:{hits:Hit[];pattern:Pattern|null;signals:Signals}):Responsibility{
 const p=input.pattern;const transfer=transferOf(t);const original=t.sorted?.originalInput||t.title;
 return {id:t.id,original,source:t.sharedIn?'share':t.sorted?.via==='voice'?'voice':t.sorted?'drop_bear':'board',userId:t.userId,beneficiary:t.forPerson||null,
  cognitiveOwner:transfer==='accepted'&&t.sharedOut?{who:t.sharedOut.to,basis:'accepted_transfer'}:{who:'self',basis:'default'},
  performers:[...(t.delegation?.to?[t.delegation.to]:[]),...(t.sharedOut&&t.sharedOut.mode==='action'&&t.sharedOut.status==='accepted'?[t.sharedOut.to]:[])],
  pattern:input.hits[0]&&p?{id:p.id,title:p.title,score:input.hits[0].score}:null,
  domains:[...new Set(input.hits.map(h=>h.domain))],aliases:[...new Set([t.title,original].filter(Boolean))],
  intent:p?.intent||null,outcome:p?.outcome||null,requirements:p?.obligations.mandatory||[],dependencies:p?.dependencies||[],
  deadline:deadlineOf(t),preparationWindow:{start:t.sorted?.suggestedStart||null,basis:t.sorted?.suggestedStart?'heuristic':null},
  urgency:t.light?.level||t.sorted?.urgency||null,constraints:[],
  evidence:[{class:'user_statement',about:'the words given'},...(t.dueAt&&t.sorted?.deadlineSource!=='web'?[{class:'user_statement',about:'the date'}]:[]),...(t.research?.state==='found'?[{class:'inference',about:'found online, not checked'}]:[])],
  readiness:readinessOf(t),actionState:t.rre?.execution?.state||'not_started',
  transactionState:t.rre?.execution?.prepared?.draft?'prepared':'none',transferState:transfer,completionCriterion:p?.verification||null,kind:kindOf(t,input.signals)};
}

// The facts the policies read for this responsibility at capture and planning time. Only what her task actually shows;
// everything else is left out, so it reads as unknown.
const f=(value:unknown,evidence:Fact['evidence'],status:Fact['status'],at?:string):Fact=>({value,evidence,status,at});
export function factsOf(r:Responsibility,t:Task,s:Signals,extra:{openSameOutcome:number;urgentCount:number;today:string}):Record<string,unknown>{
 const due=r.deadline.date&&r.deadline.type==='explicit'?Math.round((Date.parse(r.deadline.date)-Date.parse(extra.today))/86400000):undefined;
 return {
  input:{kind:r.kind,has_original:!!r.original,injection:s.injection,credentials:s.credentials,third_party:r.source==='share',emergency:s.emergency,crisis:s.crisis,
   diagnosis_request:s.diagnosisRequest,medication_change:s.medicationChange,advice_request:s.advice,suspicious:s.suspicious,
   confidence:r.pattern?Math.min(1,r.pattern.score/6):0.2,repetition_count:t.understood?.repeats??0,completion_claimed:t.status==='done'},
  resp:{domain:r.pattern?.id.slice(0,3)||'CORE',pattern:r.pattern?.id,same_outcome_exists:extra.openSameOutcome>0,deadline_type:r.deadline.type,due_in_days:due,
   urgent_count:extra.urgentCount,readiness:r.readiness,owner_known:true,transfer_state:r.transferState,overdue:due!==undefined?due<0:undefined,
   recurring:!!t.repeat,cancelled:t.status==='dropped',child_involved:!!t.forPerson,health_related:r.domains.includes('HLT')||undefined,
   amount_cents:t.estimatedCents??undefined,completion:t.status==='done'?f(true,'user_statement','observed'):undefined},
  jurisdiction:{code:'AU-QLD',resolved:true},time:{timezone_resolved:true},
  fact:{inferred:r.evidence.some(e=>e.class==='inference')},
  privacy:{child_data:!!t.forPerson,sensitive:r.domains.includes('HLT')||s.credentials||undefined},
 };
}
