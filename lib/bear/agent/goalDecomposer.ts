// One messy capture → one goal → a DAG of linked sub-workflows. Each builder states, per step, the workflow (what job),
// the route (where it executes), its dependencies and exactly what evidence would close it.
import {node,schedule,type Goal,type GoalNode} from './goals.ts';
import type {RiskTier} from './workflowRegistry.ts';

const g=(id:string,title:string,endpoint:string,riskTier:RiskTier,nodes:GoalNode[],now:Date,endpoints:string[],conditions:Goal['conditions']={}):Goal=>
 schedule({id,title,endpoint,endpoints,riskTier,nodes,conditions,version:1,log:[{at:now.toISOString(),what:'Goal created'}]},now);
const slug=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'').slice(0,24)||'item';

// A kit (KT): every item must be AT the destination by the time. Buying is one route to that, already being there is
// another, and a helper can carry it (accepting collection only is not accepting delivery).
export function kitGoal(o:{id:string;title:string;items:string[];destination:string;dueAt:string|null;deliveryLeadMinutes?:number|null;transitMinutes?:number},now:Date):Goal{
 const nodes:GoalNode[]=[];const at=`at:${o.destination}`;
 for(const item of o.items){const k=slug(item);
  nodes.push(node({id:`${k}-locate`,title:`Is ${item} already at ${o.destination}?`,workflowKey:'I',routeKey:'I',requires:{kinds:['observer_confirmation','user_report'],subject:at}}));
  nodes.push(node({id:`${k}-options`,title:`Find ${item}: exact item, total cost, stock and how fast`,workflowKey:'O',routeKey:'O',requires:{kinds:['internal_record'],subject:`shortlist:${item}`},leadMinutes:null}));
  nodes.push(node({id:`${k}-buy`,title:`Buy ${item}`,workflowKey:'S',routeKey:'S',deps:[{on:`${k}-options`,type:'hard'}],requires:{kinds:['receipt'],subject:`ordered:${item}`},leadMinutes:o.deliveryLeadMinutes??null}));
  nodes.push(node({id:`${k}-receive`,title:`${item} received`,workflowKey:'W',routeKey:'W',deps:[{on:`${k}-buy`,type:'hard'}],requires:{kinds:['provider_confirmation','observer_confirmation'],subject:`received:${item}`}}));
  nodes.push(node({id:`${k}-helper`,title:`Someone takes ${item} to ${o.destination}`,workflowKey:'D',routeKey:'D',deps:[{on:`${k}-receive`,type:'optional'}],requires:{kinds:['recipient_acceptance'],subject:`transfer:${item}:${o.destination}`}}));
  nodes.push(node({id:`${k}-there`,title:`${item} at ${o.destination}`,workflowKey:'K',routeKey:'K',dueAt:o.dueAt,transitMinutes:o.transitMinutes??30,
   deps:[{on:`${k}-receive`,type:'alternative',group:'have'},{on:`${k}-locate`,type:'alternative',group:'have'},{on:`${k}-helper`,type:'optional'}],requires:{kinds:['observer_confirmation','recipient_acceptance'],subject:at}}));
 }
 return g(o.id,o.title,`Every item confirmed ${at} in time`,'Moderate',nodes,now,nodes.filter(n=>n.id.endsWith('-there')).map(n=>n.id));
}
// Reschedule a meeting (B): correspond by email (C), wait for the reply (W), record the agreed time (CAL). Sending is not
// rescheduling; the goal closes on the calendar entry for the agreed slot.
export function rescheduleGoal(o:{id:string;title:string;who:string;boundary:string|null},now:Date):Goal{
 return g(o.id,o.title,'Replacement time agreed and recorded','Moderate',[
  node({id:'send',title:`Message ${o.who}`,workflowKey:'C',routeKey:'C',requires:{kinds:['provider_confirmation'],subject:`sent:${o.who}`}}),
  node({id:'reply',title:`${o.who} replies with a time`,workflowKey:'W',routeKey:'W',deps:[{on:'send',type:'hard'}],requires:{kinds:['recipient_acceptance','user_report'],subject:'slot'},dueAt:o.boundary,leadMinutes:24*60}),
  node({id:'record',title:'Agreed time in the calendar',workflowKey:'B',routeKey:'CAL',deps:[{on:'reply',type:'hard'}],requires:{kinds:['calendar_readback'],subject:'slot'},dueAt:o.boundary}),
 ],now,['record']);
}
// A pickup moving venue (SW): the change is surfaced at once; the single-occurrence calendar edit depends on a verified
// date; telling the authorised collector is optional; the pickup itself is a separate, observed event.
export function venueChangeGoal(o:{id:string;title:string;venue:string;pickupAt:string|null;collector?:string|null},now:Date):Goal{
 return g(o.id,o.title,'The right pickup in the calendar: date, venue and time; this occurrence only','Lower',[
  node({id:'interpret',title:'Read the change',workflowKey:'T',routeKey:'T',requires:{kinds:['internal_record'],subject:'change'}}),
  node({id:'date',title:'Which day it is for',workflowKey:'I',routeKey:'I',requires:{kinds:['provider_confirmation','user_report'],subject:'date'}}),
  node({id:'calendar',title:`This pickup at the ${o.venue}`,workflowKey:'T',routeKey:'CAL',deps:[{on:'interpret',type:'hard'},{on:'date',type:'hard'}],requires:{kinds:['calendar_readback'],subject:`occurrence:${o.venue}`},dueAt:o.pickupAt,leadMinutes:30}),
  ...(o.collector?[node({id:'notify',title:`Tell ${o.collector}`,workflowKey:'D',routeKey:'D',deps:[{on:'date',type:'hard'}],requires:{kinds:['provider_confirmation'],subject:`sent:${o.collector}`},dueAt:o.pickupAt,leadMinutes:60})]:[]),
  node({id:'pickup',title:'Picked up',workflowKey:'I',routeKey:'I',deps:[{on:'calendar',type:'optional'}],requires:{kinds:['observer_confirmation'],subject:'collected'},dueAt:o.pickupAt}),
 ],now,['calendar',...(o.collector?['notify']:[])]);
}
// Journey 6: things that change only if the shift moves. While it is provisional, everything downstream is held.
export function conditionalGoal(o:{id:string;title:string;condition:string;dependants:{id:string;title:string;workflowKey:GoalNode['workflowKey'];routeKey:GoalNode['routeKey']}[]},now:Date):Goal{
 const trigger=node({id:'trigger',title:'Shift change confirmed by the roster',workflowKey:'W',routeKey:'W',requires:{kinds:['provider_confirmation'],subject:'roster'}});
 const held:GoalNode[]=o.dependants.map(d=>node({...d,state:'blocked',deps:[{on:'trigger',type:'conditional',condition:o.condition}],requires:{kinds:['recipient_acceptance','provider_confirmation'],subject:d.id}}));
 return g(o.id,o.title,'Each dependant re-arranged and confirmed, or the trigger expired without action','Moderate',[trigger,...held],now,o.dependants.map(d=>d.id),{[o.condition]:'pending'});
}
// An opt-out-only notice (EX): interpreting it is the job. Opting out is a separate, explicitly chosen branch.
export function exchangeGoal(o:{id:string;title:string;teacher:string;cutoff:string|null},now:Date):Goal{
 return g(o.id,o.title,'Accurate interpretation; any opt-out only if chosen','Lower',[
  node({id:'interpret',title:'What the notice asks',workflowKey:'R',routeKey:'R',requires:{kinds:['internal_record'],subject:'interpretation'}}),
  node({id:'draft',title:`Opt-out note to ${o.teacher}`,workflowKey:'C',routeKey:'C',deps:[{on:'interpret',type:'hard'},{on:'interpret',type:'conditional',condition:'opt_out_chosen'}],requires:{kinds:['internal_record'],subject:'draft'}}),
  node({id:'send',title:`Send it to ${o.teacher}`,workflowKey:'C',routeKey:'C',deps:[{on:'draft',type:'hard'}],requires:{kinds:['provider_confirmation'],subject:`sent:${o.teacher}`},dueAt:o.cutoff,leadMinutes:60}),
 ],now,['interpret','send'],{opt_out_chosen:'pending'});
}
