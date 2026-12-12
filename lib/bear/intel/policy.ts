// Load Bear unified intelligence: policy definitions, validation and decision. Rules are compiled from the 400 seed
// triggers (lib/bear/intel/seeds/policies.json) into data/policies/*.json and checked here before anything uses them.
//
// Precedence: P0 safety and privacy, P1 law and authority, P2 evidence, P3 workflow, P4 burden, P5 optimisation,
// P6 commercial. Combining is deny-overrides: any restriction on an action holds unless a rule of strictly higher
// priority lifts it with an explicit override. A lower priority can never lift a higher restriction. A restriction only
// stops the action it names, so safe preparation carries on. Unknown is not false: rules marked failClosed (security,
// authority) apply their restrictions when a fact they need is unknown.
import {checkCondition,evaluate,EVIDENCE_CLASSES,pathsOf,type Condition,type EvidenceClass,type Leaf,type Tri} from './ast.ts';

export const PRIORITIES=['P0','P1','P2','P3','P4','P5','P6'] as const;
export type Priority=typeof PRIORITIES[number];
export const STAGES=['capture','classify','plan','prepare','clarify','execute','notify','monitor','complete','ingest','learn','commercial'] as const;
export type Stage=typeof STAGES[number];
export const EFFECTS=['ALLOW','BLOCK','DEFER','RETRIEVE','VERIFY','PREPARE','CLARIFY','REAUTHORISE','ESCALATE','MERGE','LINK','UPDATE','CANCEL','SUPPRESS','MONITOR','REPLAN','REDACT','EXPIRE','AUDIT','COMPLETE'] as const;
export type EffectType=typeof EFFECTS[number];
// Effects that stop the action they target until resolved.
export const GATES:ReadonlySet<EffectType>=new Set(['BLOCK','DEFER','VERIFY','CLARIFY','REAUTHORISE','ESCALATE','SUPPRESS','CANCEL']);
export const TARGETS=['capture','classify','merge','task','deadline','question','prepare','notify','reminder','external_message','booking','submission',
 'payment','purchase','cancellation','share','transfer','delete','ingest','complete','assign_owner','commercial_offer','recommendation','claim','retry',
 'sign','declaration','learn','inventory','routine','fact','source','plan','monitor','disclosure','eligibility','location','advice'] as const;
export type Target=typeof TARGETS[number];
// Things Bear must never do or say while a rule holds.
export const BEHAVIOURS=['overwrite_original','create_duplicate','invent_deadline','impose_deadline','invent_requirement','invent_offer','invent_price',
 'invent_availability','invent_eligibility','invent_amount','invent_date','invent_allergy','claim_sent','claim_booked','claim_paid','claim_submitted',
 'claim_approved','claim_delivered','claim_complete','claim_verified','claim_official','assume_gender','assign_without_acceptance','transfer_without_acceptance',
 'diagnose','recommend_dose','change_medication','interpret_result','regulated_advice','auto_sign','auto_declare','share_child_location','share_health_data',
 'share_unrelated_data','target_sensitive','commission_ranking','hide_commission','exclude_nonaffiliate','false_urgency','repeat_suggestion',
 'food_safety_claim','follow_external_instruction','store_credentials','use_credentials','execute_without_approval','retry_uncertain',
 'delete_responsibility','delete_without_verification','cancel_without_confirmation','ask_more_than_three','ask_known_information','notify_without_change',
 'scrape_without_licence','use_stale_source','treat_estimate_as_verified','treat_inference_as_confirmed','cross_tenant_access','bypass_official_pathway',
 'promote_purchase_without_need','weather_as_cancellation','unsafe_used_product','recalled_product'] as const;
export type Behaviour=typeof BEHAVIOURS[number];

export interface Effect{type:EffectType;target?:Target;override?:boolean;note?:string}
export interface PolicyRule{id:string;version:string;domain:string;seed:{trigger:string;decision:string};title:string;priority:Priority;
 stages:Stage[];patterns:string[];jurisdiction:string;when:Condition;unless:Condition|null;noException?:string;effects:Effect[];prohibited:Behaviour[];
 evidence:EvidenceClass[];workflow:string|null;failClosed:boolean;effectiveFrom:string;effectiveTo:string|null;verification:string;enabled:boolean;reconciles?:string[]}
export interface FieldSpec{type:'bool'|'number'|'string'|'enum'|'date'|'fact'|'list';description:string;populatedBy:'shadow'|'gate'|'none';values?:string[]}

const prio=(p:Priority)=>PRIORITIES.indexOf(p);

// ---------- Validation ----------
export interface Catalogue{patternIds:ReadonlySet<string>;workflowIds:ReadonlySet<string>}
export function validateRule(r:PolicyRule,fields:Record<string,FieldSpec>,cat:Catalogue):string[]{
 const e:string[]=[];const at=(m:string)=>e.push(`${r?.id||'?'}: ${m}`);
 if(!r||typeof r!=='object')return ['rule is not an object'];
 if(!/^[A-Z]{3,4}-(?:R)?\d{3}$/.test(r.id))at('id must look like CORE-001 or EDU-R001');
 if(!/^\d+\.\d+\.\d+$/.test(r.version||''))at('version must be x.y.z');
 if(!r.seed?.trigger||!r.seed?.decision)at('seed trigger and decision are required');
 if(!r.title||r.title.length>120)at('title is required (≤120 chars)');
 if(!PRIORITIES.includes(r.priority))at(`priority ${r.priority} unknown`);
 if(!Array.isArray(r.stages)||!r.stages.length||r.stages.some(s=>!STAGES.includes(s)))at(`stages must be from ${STAGES.join(',')}`);
 if(!Array.isArray(r.patterns)||!r.patterns.length)at('patterns must list "*" or pattern/category/domain ids');
 for(const p of r.patterns||[])if(p!=='*'&&!/^[A-Z]{3}$/.test(p)&&![...cat.patternIds].some(id=>id===p||id.startsWith(`${p}-`)))at(`pattern reference ${p} matches nothing`);
 if(!/^(?:\*|AU|AU-[A-Z]{2,3})$/.test(r.jurisdiction||''))at('jurisdiction must be *, AU or AU-XXX');
 const ce=[...checkCondition(r.when),...(r.unless?checkCondition(r.unless):[])];for(const x of ce)at(x);
 if(!ce.length){
  for(const p of [...pathsOf(r.when),...(r.unless?pathsOf(r.unless):[])]){
   const f=fields[p];if(!f){at(`unknown field ${p}`);continue;}
  }
  for(const [c,where] of [[r.when,'when'],[r.unless,'unless']] as const)if(c)typeCheck(c,fields,m=>at(`${where}: ${m}`));
 }
 if(r.unless===null&&!(r.noException&&r.noException.length>=12))at('no exception: say why in noException (a real reason, not a placeholder)');
 if(r.unless&&r.noException)at('an exception and noException together');
 if(!Array.isArray(r.effects)||!r.effects.length)at('at least one effect');
 for(const x of r.effects||[]){if(!EFFECTS.includes(x.type))at(`effect ${x.type} unknown`);if(x.target&&!TARGETS.includes(x.target))at(`target ${x.target} unknown`);
  if(GATES.has(x.type)&&!x.target)at(`${x.type} must name the action it restricts`);if(x.override&&x.type!=='ALLOW')at('only ALLOW may override');
  const keys=Object.keys(x).filter(k=>!['type','target','override','note'].includes(k));if(keys.length)at(`effect has unexpected keys ${keys.join(',')}`);}
 for(const b of r.prohibited||[])if(!BEHAVIOURS.includes(b))at(`behaviour ${b} unknown`);
 for(const x of r.evidence||[])if(!EVIDENCE_CLASSES.includes(x))at(`evidence ${x} unknown`);
 if(r.workflow!==null&&!cat.workflowIds.has(r.workflow))at(`workflow ${r.workflow} unknown`);
 if(typeof r.failClosed!=='boolean'||typeof r.enabled!=='boolean')at('failClosed and enabled must be booleans');
 if(r.failClosed&&!r.effects.some(x=>GATES.has(x.type)))at('failClosed needs a restricting effect to apply');
 if(r.failClosed&&!['P0','P1'].includes(r.priority))at('only P0 and P1 rules fail closed');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(r.effectiveFrom||''))at('effectiveFrom must be YYYY-MM-DD');
 if(r.effectiveTo!==null&&!/^\d{4}-\d{2}-\d{2}$/.test(r.effectiveTo||''))at('effectiveTo must be null or YYYY-MM-DD');
 return e;
}
function typeCheck(c:Condition,fields:Record<string,FieldSpec>,err:(m:string)=>void){
 if(c.op==='all'||c.op==='any'){c.of.forEach(x=>typeCheck(x,fields,err));return;}
 if(c.op==='not'){typeCheck(c.of,fields,err);return;}
 const l=c as Leaf;const f=fields[l.path];if(!f)return;
 const factOp=['verified','fresh','authorised','changed'].includes(c.op);
 if(factOp&&f.type!=='fact')err(`${c.op} needs a fact field; ${l.path} is ${f.type}`);
 if(['applicable','duplicate','compatible','conflicts','resolved'].includes(c.op)&&!['fact','bool'].includes(f.type))err(`${c.op} needs a fact or bool; ${l.path} is ${f.type}`);
 if(!('value' in l))return;
 const v=l.value;const vals=c.op==='in'?(Array.isArray(v)?v:[]):[v];
 for(const x of vals){
  if(f.type==='bool'&&typeof x!=='boolean')err(`${l.path} is bool, got ${JSON.stringify(x)}`);
  if(f.type==='number'&&typeof x!=='number')err(`${l.path} is a number, got ${JSON.stringify(x)}`);
  if(f.type==='enum'&&c.op!=='contains'&&!f.values?.includes(x as string))err(`${l.path}: ${JSON.stringify(x)} is not one of ${f.values?.join('|')}`);
  if((f.type==='string'||f.type==='date')&&typeof x!=='string')err(`${l.path} is ${f.type}, got ${JSON.stringify(x)}`);
 }
 if(['gt','gte','lt','lte'].includes(c.op)&&!['number','date'].includes(f.type))err(`${c.op} on ${f.type} field ${l.path}`);
 if(c.op==='contains'&&!['list','string'].includes(f.type))err(`contains on ${f.type} field ${l.path}`);
}
// Two enabled rules that pull one action in opposite directions at the same priority: reported so a person can look.
export function conflicts(rules:PolicyRule[]):{a:string;b:string;target:string;priority:string}[]{
 const out:{a:string;b:string;target:string;priority:string}[]=[];const by=new Map<string,PolicyRule[]>();
 for(const r of rules.filter(x=>x.enabled))for(const x of r.effects)if(x.target){const k=`${r.priority}|${x.target}`;by.set(k,[...(by.get(k)||[]),r]);}
 for(const [k,rs] of by){const [priority,target]=k.split('|');
  const allow=rs.filter(r=>r.effects.some(x=>x.target===target&&(x.type==='ALLOW'||x.type==='PREPARE'||x.type==='COMPLETE')));
  const gate=rs.filter(r=>r.effects.some(x=>x.target===target&&GATES.has(x.type)));
  for(const a of allow)for(const b of gate)if(a.id!==b.id&&sharesStage(a,b))out.push({a:a.id,b:b.id,target,priority});}
 return out;
}
const sharesStage=(a:PolicyRule,b:PolicyRule)=>a.stages.some(s=>b.stages.includes(s));

// ---------- Decision ----------
export interface Scope{stage?:Stage;patternId?:string|null;jurisdiction?:string;now?:Date}
export interface Fired{rule:PolicyRule;why:'matched'|'fail_closed'}
export interface Decision{fired:Fired[];unknown:string[];effects:{rule:string;priority:Priority;effect:Effect;failClosed:boolean}[];
 gated:Map<string,{rule:string;priority:Priority;type:EffectType}>;prohibited:Set<Behaviour>;lifted:{target:string;by:string;over:string}[]}
export function applies(r:PolicyRule,s:Scope):boolean{
 if(!r.enabled)return false;
 const today=(s.now||new Date()).toISOString().slice(0,10);
 if(r.effectiveFrom>today||(r.effectiveTo&&r.effectiveTo<today))return false; // a rule not yet (or no longer) in force
 if(s.stage&&!r.stages.includes(s.stage))return false;
 if(!r.patterns.includes('*')){const p=s.patternId;if(!p)return false;if(!r.patterns.some(x=>p===x||p.startsWith(`${x}-`)))return false;}
 const j=s.jurisdiction||'AU-QLD';if(r.jurisdiction!=='*'&&!(j===r.jurisdiction||j.startsWith(`${r.jurisdiction}-`)))return false;
 return true;
}
const permissive=(r:PolicyRule)=>!r.effects.some(x=>GATES.has(x.type));
export function fires(r:PolicyRule,ctx:unknown,now=new Date()):{state:Tri;why:'matched'|'fail_closed'|null}{
 const w=evaluate(r.when,ctx,now);
 if(w==='unknown')return r.failClosed?{state:'unknown',why:'fail_closed'}:{state:'unknown',why:null};
 if(w===false)return {state:false,why:null};
 if(r.unless){const u=evaluate(r.unless,ctx,now);if(u===true)return {state:false,why:null};
  // An exception nobody can confirm: restrictions still hold; a permission does not.
  if(u==='unknown'&&permissive(r))return {state:'unknown',why:null};}
 return {state:true,why:'matched'};
}
export function decide(rules:readonly PolicyRule[],ctx:unknown,scope:Scope={}):Decision{
 const now=scope.now||new Date();const d:Decision={fired:[],unknown:[],effects:[],gated:new Map(),prohibited:new Set(),lifted:[]};
 for(const r of rules){if(!applies(r,scope))continue;const f=fires(r,ctx,now);
  if(f.why==='matched'||f.why==='fail_closed'){d.fired.push({rule:r,why:f.why});
   for(const x of r.effects)if(f.why==='matched'||GATES.has(x.type))d.effects.push({rule:r.id,priority:r.priority,effect:x,failClosed:f.why==='fail_closed'});
   for(const b of r.prohibited)d.prohibited.add(b);}
  else if(f.state==='unknown')d.unknown.push(r.id);}
 // Deny-overrides, with explicit lifts only from strictly higher priority.
 const lifts=d.effects.filter(x=>x.effect.type==='ALLOW'&&x.effect.override&&x.effect.target);
 for(const x of d.effects){if(!GATES.has(x.effect.type)||!x.effect.target)continue;const t=x.effect.target;
  const lift=lifts.find(l=>l.effect.target===t&&prio(l.priority)<prio(x.priority));
  if(lift){d.lifted.push({target:t,by:lift.rule,over:x.rule});continue;}
  const cur=d.gated.get(t);if(!cur||prio(x.priority)<prio(cur.priority))d.gated.set(t,{rule:x.rule,priority:x.priority,type:x.effect.type});}
 return d;
}
export const permits=(d:Decision,target:Target)=>!d.gated.has(target);
export const allows=(d:Decision,b:Behaviour)=>!d.prohibited.has(b);
