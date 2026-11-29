// Keeps a responsibility's goal DAG, workflow/route keys and watches in step with what actually happened (handoffs, facts,
// her reports). Runs on every save, idempotently: each piece of evidence is added once, keyed by where it came from.
import type {Task} from '../domain/types.ts';
import type {AgentState} from './state.ts';
import {DEFAULT_RISK,type WorkflowKey} from './workflowRegistry.ts';
import type {RouteKey} from './routes.ts';
import {addEvidence,goalVerified,type Evidence,type Goal} from './goals.ts';
import {exchangeGoal,kitGoal,rescheduleGoal,venueChangeGoal} from './goalDecomposer.ts';
import {node,schedule} from './goals.ts';
import {ensureReplyWatch} from './backgroundWatcher.ts';
import type {EvidenceKind} from './deterministicCritic.ts';

const INSTANCE:Record<AgentState['workflow'],{workflowKey:WorkflowKey;routeKey:RouteKey}>={opt_out:{workflowKey:'C',routeKey:'C'},reschedule:{workflowKey:'B',routeKey:'C'},notice_change:{workflowKey:'T',routeKey:'CAL'},
 kit_item:{workflowKey:'K',routeKey:'S'},agenda:{workflowKey:'Q',routeKey:'Q'},payment:{workflowKey:'Y',routeKey:'Y'},no_action:{workflowKey:'R',routeKey:'R'}};

function buildGoal(t:Task,s:AgentState,now:Date):Goal|null{
 switch(s.workflow){
  case 'reschedule':return rescheduleGoal({id:t.id,title:t.title,who:s.facts.who?.value||'them',boundary:s.facts.boundary?.value?`${s.facts.boundary.value}T00:00:00.000Z`:null},now);
  case 'notice_change':{const f=JSON.parse(s.facts.finishes?.value||'[]') as {time:string}[];const d=s.facts.date?.value;
   return venueChangeGoal({id:t.id,title:t.title,venue:s.facts.venue?.value||'',pickupAt:d?`${d}T${f[0]?.time||'15:00'}:00.000Z`:null},now);}
  case 'kit_item':return kitGoal({id:t.id,title:t.title,items:[s.facts.item?.value||t.title],destination:s.facts.destination?.value||'',dueAt:t.dueAt?`${t.dueAt}T19:00:00.000Z`:null},now);
  case 'payment':return schedule({id:t.id,title:t.title,endpoint:'Settled, matched to the bill',endpoints:['pay'],riskTier:'Heightened',conditions:{},version:1,log:[],
   nodes:[node({id:'pay',title:`Pay ${s.facts.biller?.value||t.title}`,workflowKey:'Y',routeKey:'Y',requires:{kinds:['receipt','provider_confirmation'],subject:'paid'},dueAt:t.dueAt?`${t.dueAt}T00:00:00.000Z`:null,leadMinutes:2*24*60})]},now);
  case 'agenda':return schedule({id:t.id,title:t.title,endpoint:'Agenda saved privately',endpoints:['save'],riskTier:'Heightened',conditions:{},version:1,log:[],
   nodes:[node({id:'save',title:'Saved privately',workflowKey:'Q',routeKey:'R',requires:{kinds:['internal_record'],subject:'agenda'}}),node({id:'share',title:'Shared (only if chosen)',workflowKey:'Q',routeKey:'Q',deps:[{on:'save',type:'optional'}],requires:{kinds:['user_report','provider_confirmation'],subject:'shared'}})]},now);
  case 'opt_out':{const x=exchangeGoal({id:t.id,title:t.title,teacher:s.facts.who?.value||'the teacher',cutoff:null},now);return {...x,conditions:{opt_out_chosen:'confirmed'}};}
  default:return null;
 }
}
const ev=(kind:EvidenceKind,subject:string,source:string,at:string,ref?:string|null):Evidence=>({kind,subject,source,at,ref:ref??null});
const has=(g:Goal,nodeId:string,source:string)=>g.nodes.find(n=>n.id===nodeId)?.evidence.some(e=>e.source===source)??true;
const give=(g:Goal,nodeId:string,e:Evidence)=>g.nodes.some(n=>n.id===nodeId)&&!has(g,nodeId,e.source)?addEvidence(g,nodeId,e):g;

export function sync(t:Task,s:AgentState,now:Date):AgentState{
 const inst=INSTANCE[s.workflow];
 const out:AgentState={...s,workflowKey:s.workflowKey||inst.workflowKey,routeKey:s.routeKey||inst.routeKey,riskTier:s.riskTier||DEFAULT_RISK[s.workflowKey||inst.workflowKey],sourceQuote:s.sourceQuote??t.sorted?.originalInput??null};
 // (Re)build while nothing has been evidenced yet (the person or date may only just be known); after that, only add to it.
 let g=out.goal&&out.goal.nodes.some(n=>n.evidence.length)?out.goal:buildGoal(t,out,now);
 if(g){const at=now.toISOString();
  if(out.workflow==='reschedule'){
   for(const h of out.handoffs.filter(x=>x.route==='C')){if(h.state==='provider_confirmed')g=give(g,'send',ev('provider_confirmation','sent',`handoff:${h.id}:confirmed`,h.updatedAt,h.externalRef));
    else if(h.state==='user_reported')g=give(g,'send',ev('user_report','sent',`handoff:${h.id}:reported`,h.updatedAt));}
   if(out.slot)g=give(g,'reply',ev(out.slot.source==='said'||out.slot.source==='answer'?'user_report':'recipient_acceptance','slot',`slot:${out.slot.date}:${out.slot.time}`,at));
   for(const h of out.handoffs.filter(x=>x.route==='CAL'&&(x.state==='user_reported'||x.state==='provider_confirmed')))g=give(g,'record',ev(h.state==='provider_confirmed'?'calendar_readback':'user_report','slot',`handoff:${h.id}`,h.updatedAt,h.externalRef));
  }
  if(out.workflow==='opt_out'){g=give(g,'interpret',ev('internal_record','interpretation','store',at));if(out.draft)g=give(g,'draft',ev('internal_record','draft','store',at));
   for(const h of out.handoffs.filter(x=>x.route==='C')){if(h.state==='provider_confirmed')g=give(g,'send',ev('provider_confirmation',`sent:${out.facts.who?.value||'the teacher'}`,`handoff:${h.id}:confirmed`,h.updatedAt,h.externalRef));
    else if(h.state==='user_reported')g=give(g,'send',ev('user_report',`sent:${out.facts.who?.value||'the teacher'}`,`handoff:${h.id}:reported`,h.updatedAt));}}
  if(out.workflow==='notice_change'){g=give(g,'interpret',ev('internal_record','change','notice',at));
   if(out.facts.date)g=give(g,'date',ev(out.facts.date.source==='notice'?'provider_confirmation':'user_report','date',`date:${out.facts.date.value}`,out.facts.date.at));
   for(const h of out.handoffs.filter(x=>x.route==='CAL'&&(x.state==='user_reported'||x.state==='provider_confirmed')))g=give(g,'calendar',ev(h.state==='provider_confirmed'?'calendar_readback':'user_report',`occurrence:${out.facts.venue?.value}`,`handoff:${h.id}`,h.updatedAt));}
  if(out.workflow==='kit_item'){const k=g.nodes[0].id.replace(/-locate$/,'');const dest=`at:${out.facts.destination?.value||''}`;
   if(out.milestone==='at_destination'&&!out.handoffs.some(h=>h.route==='S'))g=give(g,`${k}-locate`,ev('user_report',dest,'said:already-there',at));
   if(out.facts.research)g=give(g,`${k}-options`,ev('internal_record',`shortlist:${out.facts.item?.value}`,'research',out.facts.research.at));
   const sh=out.handoffs.filter(h=>h.route==='S').at(-1);
   if(sh&&['ordered','received','at_destination'].includes(out.milestone))g=give(g,`${k}-buy`,ev('user_report',`ordered:${out.facts.item?.value}`,`handoff:${sh.id}:ordered`,sh.updatedAt));
   if(['received','at_destination'].includes(out.milestone)&&sh)g=give(g,`${k}-receive`,ev('user_report',`received:${out.facts.item?.value}`,'said:received',at));
   if(out.milestone==='at_destination')g=give(g,`${k}-there`,ev('user_report',dest,'said:arrived',at));}
  if(out.workflow==='payment')for(const h of out.handoffs.filter(x=>x.route==='Y'&&x.state==='user_reported'))g=give(g,'pay',ev('user_report','paid',`handoff:${h.id}`,h.updatedAt,h.externalRef));
  if(out.workflow==='agenda'){g=give(g,'save',ev('internal_record','agenda','store',at));for(const h of out.handoffs.filter(x=>x.route==='Q'&&x.state==='user_reported'))g=give(g,'share',ev('user_report','shared',`handoff:${h.id}`,h.updatedAt));}
  out.goal=g;
 }
 out.watches=ensureReplyWatch({...t,agent:out},now);
 return out;
}
// What the badge says: Verified only on independent evidence for every commissioned endpoint; her word is shown as hers.
export function evidenceBadge(s:AgentState):'verified'|'reported'|'awaiting'|null{
 const g=s.goal;if(!g)return null;if(goalVerified(g))return 'verified';
 const ends=g.nodes.filter(n=>g.endpoints.includes(n.id));
 if(ends.length&&ends.every(n=>n.state==='awaiting_evidence'||n.state==='verified')&&ends.some(n=>n.evidence.some(e=>e.kind==='user_report')))return 'reported';
 return ends.some(n=>n.state==='awaiting_evidence')?'awaiting':null;
}
