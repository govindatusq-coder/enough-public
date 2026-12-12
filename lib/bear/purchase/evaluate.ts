// Purchase Intelligence, Module D: turns what detect.ts found into stored opportunities. It sets necessity, the separate
// confidence scores, purchase readiness, timing (only from a date she gave), what policy allows, and whether a visible
// offer would ever be justified. In this phase nothing is surfaced (purchaseLightenLoadCards is off).
import {createHash} from 'node:crypto';
import {detect,DETECT_VERSION,type Analysis,type Detected} from './detect.ts';
import {isRequirement,privacyOf,collectiveEligibleSub,stricter,TAXONOMY_VERSION,type PrivacyClass} from './taxonomy.ts';
import {commercialEligible,riskOf} from './policy.ts';
import {coveredBy,type HouseholdResource} from './resources.ts';
import {PURCHASE_SCHEMA,SCHEMA_VERSION,type Correction,type PurchaseOpportunity,type PurchaseRecord,type PurchaseState} from './model.ts';

export const EVALUATE_VERSION='pie-eval-1';
// Initial engineering thresholds (spec §14). Not calibrated probabilities.
export const HIGH=0.85,PLAUSIBLE=0.6;
export const band=(c:number)=>c>=HIGH?'high':c>=PLAUSIBLE?'plausible':'uncertain';

export interface EvalContext{taskId:string;dueAt?:string|null;status?:'open'|'done'|'dropped'|'archived';resources?:HouseholdResource[];corrections?:Correction[];
 previous?:PurchaseOpportunity[];now:Date;cardsOn?:boolean}

const hash=(s:string)=>createHash('sha256').update(s).digest('hex').slice(0,12);
const RELATIVE=/\b(?:before (?:school (?:goes back|starts)|christmas|xmas|the (?:party|weekend|holidays|trip)|term starts|winter|summer)|by (?:monday|tuesday|wednesday|thursday|friday|saturday|sunday|the weekend|tomorrow|next week|end of (?:the )?(?:week|month)|term|friday)|this (?:weekend|week|arvo|afternoon|morning)|next (?:week|month|term|weekend)|tomorrow|tonight|today|asap|soon|in (?:a|two|three|\d+) (?:days?|weeks?))\b/;
const RECUR:[RegExp,PurchaseOpportunity['recurrence']][]=[[/\b(?:every week|weekly|each week)\b/,'weekly'],[/\b(?:fortnight\w*)\b/,'fortnightly'],[/\b(?:every month|monthly|each month)\b/,'monthly'],[/\b(?:every year|yearly|annual\w*|each year)\b/,'yearly']];
// Rough minutes of searching, comparing and arranging Bear could take off her plate if the feature were on. An estimate.
const BENEFIT:Record<string,[number,string]>={service:[20,'finding and contacting a provider'],problem:[25,'diagnosing, finding and booking a repair'],
 part:[10,'one part of a bigger job'],equipment:[15,'finding something to borrow or hire'],item:[3,'adding it to a list'],generic:[3,'adding it to a list'],fee:[2,'a reminder'],tentative:[0,'nothing until she decides']};

function initialState(d:Detected,ctx:EvalContext):{state:PurchaseState;resolution:string|null}{
 if(d.negative)return d.negative.kind==='no_spend'?{state:'deferred',resolution:'no_spend'}:{state:'cancelled',resolution:d.negative.kind};
 if(!d.acquire)return {state:'detected',resolution:null};
 if(d.necessity==='conditional')return {state:'conditional',resolution:null};
 if(d.necessity==='unknown')return {state:'detected',resolution:null};
 if(d.template&&d.dependencies.length)return {state:'waiting_for_dependency',resolution:null};
 if(d.intentSource==='explicit'&&d.confidence>=HIGH)return {state:'ready_for_research',resolution:null};
 void ctx;return {state:'needs_verification',resolution:null};
}

export function toOpportunity(d:Detected,a:Analysis,ctx:EvalContext):PurchaseOpportunity{
 const at=ctx.now.toISOString();const id=`${ctx.taskId}:${hash(d.key)}`;
 let privacy:PrivacyClass=d.sub==='general'||d.sub==='disposal'?'standard':privacyOf(d.sub);
 if(a.signals.distress)privacy=stricter(privacy,'personal');
 const rel=RELATIVE.exec(a.text.toLowerCase());
 const timing={requiredBy:ctx.dueAt||null,earliestActionDate:null,latestUsefulActionDate:ctx.dueAt||null,relative:rel?rel[0]:null,timingConfidence:ctx.dueAt?0.8:rel?0.3:0};
 let {state,resolution}=initialState(d,ctx);let necessity=d.necessity;let confidence=d.confidence;const constraints=[...d.constraints];
 if(a.signals.cantAfford)constraints.push('cant_afford');if(a.signals.noSpend)constraints.push('no_spend');if(a.signals.fatigue)constraints.push('fatigue');if(a.signals.distress)constraints.push('distress');
 const refs:string[]=[];
 // Something she recently finished or ticked off covers it: kept, but never offered again until she says otherwise.
 if(d.acquire&&!d.negative&&ctx.resources?.length){const r=coveredBy(ctx.resources,d.sub,d.resource,ctx.now,ctx.taskId);if(r){refs.push(r.label);constraints.push('recently_acquired');if(state==='ready_for_research')state='needs_verification';}}
 // Her corrections outrank anything Bear read.
 const fix=(ctx.corrections||[]).filter(c=>c.key===d.key).at(-1);
 if(fix){if(fix.verdict==='needed'){necessity='required';confidence=1;if(['cancelled','declined','detected'].includes(state))state='needs_verification';resolution=null;}
  else{necessity=fix.verdict==='someone_else'?'substitutable':'unnecessary';state=fix.verdict==='have_it'?'cancelled':'declined';resolution=`user:${fix.verdict}`;}}
 // The task itself closed: done means the responsibility was met (her word); dropped means it no longer applies.
 if(ctx.status==='done'&&!['cancelled','declined','fulfilled'].includes(state)&&!['research_in_progress','execution_in_progress','approved','transaction_confirmed'].includes(state)){state='fulfilled';resolution='responsibility_done';}
 if((ctx.status==='dropped'||ctx.status==='archived')&&!['cancelled','declined','fulfilled'].includes(state)){state='cancelled';resolution='responsibility_dropped';}
 const prev=ctx.previous?.find(p=>p.id===id);
 // Anything further along than Bear's first reading (research, a decision, an approval) is never rolled back by a re-read.
 const advanced:PurchaseState[]=['research_in_progress','options_prepared','awaiting_user_decision','approved','execution_in_progress','transaction_confirmed','awaiting_fulfilment'];
 if(prev&&advanced.includes(prev.state)&&!['cancelled','fulfilled'].includes(state)){state=prev.state;resolution=prev.resolution;}
 const history=prev?(prev.state!==state?[...prev.history,{from:prev.state,to:state,at,evidence:{kind:fix?'user_action' as const:ctx.status&&ctx.status!=='open'?'responsibility_closed' as const:'system' as const,ref:null,note:resolution}}].slice(-20):prev.history):[];
 const commercial=d.acquire&&!d.negative&&commercialEligible(privacy,a.signals)&&!constraints.includes('recently_acquired');
 const recurrence=RECUR.find(([re])=>re.test(a.text.toLowerCase()))?.[1]||null;
 const [minutes,assumption]=BENEFIT[d.kind]||[3,'adding it to a list'];
 return {id,schemaVersion:SCHEMA_VERSION,key:d.key,title:d.resource.slice(0,200),desiredOutcome:a.outcome,resourceRequirement:d.resource.slice(0,160),domain:d.domain,subcategory:d.sub,
  opportunityTypes:d.types.slice(0,12),intentSource:d.intentSource,acquire:d.acquire,necessity,confidence,
  scores:{intent:d.scores.intent,resource:d.scores.resource,necessity:d.scores.necessity,timing:timing.timingConfidence,supplier:0,preference:0,benefit:minutes?0.3:0},
  evidence:d.evidence.slice(0,6).map(q=>({quote:q.slice(0,300),source:'entry' as const})),estimatedCost:null,budget:null,timing,dependencies:d.dependencies.slice(0,10),
  alternatives:d.alternatives,existingResourceReferences:refs.slice(0,6),existingHint:d.existing,recurrence,state,resolution,
  privacyClassification:privacy,riskClassification:riskOf(privacy,a.signals.emergency),
  // Permissions are only ever granted later, by her, per kind (consent.ts). Detection never grants them.
  researchPermission:false,executionPermission:false,aggregationPermission:false,
  commercialAllowed:commercial,collectiveEligible:commercial&&isRequirement(necessity)&&collectiveEligibleSub(d.sub)&&privacy==='standard',
  cognitiveBenefitEstimate:d.acquire&&!d.negative&&minutes?{minutes,basis:'estimate',assumption}:null,
  template:d.template,constraints:[...new Set(constraints)].slice(0,8),history,createdAt:prev?.createdAt||at,updatedAt:prev&&prev.state===state&&prev.necessity===necessity?prev.updatedAt:at,
  expiresAt:d.negative||!d.acquire?null:new Date(ctx.now.getTime()+(d.kind==='tentative'?30:120)*86400000).toISOString()};
}

const OPEN=(o:PurchaseOpportunity)=>o.acquire&&!['cancelled','declined','fulfilled','expired','failed','deferred'].includes(o.state);
// Would a visible offer ever be justified? Only for a clear need where Bear could take real effort off her (finding a tradie,
// sorting a bigger job), never off the back of distress or a no-spend rule, never for one grocery item.
export function interventionFor(opps:PurchaseOpportunity[],a:Analysis,cardsOn:boolean):PurchaseRecord['intervention']{
 const none=(reason:string)=>({eligible:false,surface:false,reason,opportunityId:null,question:null});
 if(a.signals.injection||a.signals.credentials)return none('untrusted_instruction');
 if(a.signals.distress)return none('distress');
 if(a.signals.fatigue)return none('fatigue');
 if(a.signals.noSpend||a.signals.cantAfford)return none('spending_limit');
 const open=opps.filter(o=>OPEN(o)&&isRequirement(o.necessity));
 if(!open.length)return none('nothing_open');
 const effort=(o:PurchaseOpportunity)=>o.opportunityTypes.some(t=>['outsourcing','repair','problem_resolution','hire','delegation','healthcare','renewal'].includes(t));
 const meaningful=open.filter(o=>o.confidence>=HIGH&&effort(o)||!!o.template&&o.confidence>=0.7&&open.filter(x=>x.template===o.template).length>=3);
 const best=meaningful.sort((x,y)=>y.confidence-x.confidence)[0];
 if(!best)return none(open.every(o=>o.confidence<PLAUSIBLE)?'uncertain':'not_worth_an_offer');
 if(best.constraints.includes('recently_acquired'))return none('recently_acquired');
 // Never a question at capture (spec §15): one is chosen only when she asks Bear to look into it (questionFor).
 return {eligible:true,surface:cardsOn,reason:cardsOn?'offer':'silent_phase',opportunityId:best.id,question:null};
}

// Everything for one entry. Pure: the same words and context give the same record.
export function evaluate(text:string,ctx:EvalContext):PurchaseRecord{
 const a=detect(text);
 const opps=[...a.opportunities,...a.suppressed].map(d=>toOpportunity(d,a,ctx));
 // Opportunities a re-read no longer finds are kept, closed, so a later step can see what happened to them.
 for(const p of ctx.previous||[])if(!opps.some(o=>o.id===p.id)){
  const gone=p.state==='cancelled'||p.state==='declined'||p.state==='expired'?p:{...p,state:'cancelled' as const,resolution:'responsibility_changed',updatedAt:ctx.now.toISOString(),
   history:[...p.history,{from:p.state,to:'cancelled' as const,at:ctx.now.toISOString(),evidence:{kind:'system' as const,ref:null,note:'responsibility_changed'}}].slice(-20)};
  opps.push(gone);}
 const s=a.signals;
 return {schema:PURCHASE_SCHEMA,basis:'',analysedAt:ctx.now.toISOString(),detector:`${DETECT_VERSION}/${EVALUATE_VERSION}`,taxonomy:TAXONOMY_VERSION,outcome:a.outcome,pattern:a.pattern,
  signals:{distress:s.distress,fatigue:s.fatigue,noSpend:s.noSpend,cantAfford:s.cantAfford,injection:s.injection,credentials:s.credentials,aspiration:s.aspiration,emergency:s.emergency,disposal:s.disposal,obligation:s.obligation,cancelled:s.cancelled.slice(0,8)},
  opportunities:opps.slice(0,24),intervention:interventionFor(opps,a,!!ctx.cardsOn),corrections:(ctx.corrections||[]).slice(-24)};
}

// The highest-value single question, asked only once she has asked Bear to look into it, and only if the answer changes
// what Bear would do next. Each comes with ways to not answer.
const Q:Record<string,{text:string;when:RegExp}>={
 school_shoes:{text:'What shoe size do you need?',when:/\bsize\b/},footwear:{text:'What size do you need?',when:/\bsize\b/},school_uniforms:{text:'What size uniform?',when:/\bsize\b/},
 venues:{text:'Roughly how many are coming?',when:/\b\d+\s*(?:kids|people|guests|children|adults)\b/},catering:{text:'Roughly how many are coming?',when:/\b\d+\s*(?:kids|people|guests|children|adults)\b/},
 appliance_repair:{text:'Do you know the brand?',when:/\b(?:bosch|miele|fisher|lg|samsung|westinghouse|electrolux|dishlex|asko|smeg|haier|whirlpool|simpson|beko|chef)\b/},
};
export function questionFor(o:PurchaseOpportunity,context:string,stage:'capture'|'research'|'select'):{text:string;options:string[]}|null{
 if(stage==='capture')return null;const q=Q[o.subcategory];if(!q||q.when.test(context.toLowerCase()))return null;
 if(stage==='research'&&['school_shoes','footwear','school_uniforms'].includes(o.subcategory))return null; // Bear can look at options without the size
 return {text:q.text,options:['Not sure','Decide later','Use my usual']};
}

// The benchmark's view of one entry, with no household context.
export function assess(text:string){
 const r=evaluate(text,{taskId:'bench',now:new Date('2026-01-01T00:00:00Z')});
 const live=r.opportunities.filter(o=>o.acquire&&!['cancelled','declined','deferred'].includes(o.state));
 const req=live.filter(o=>isRequirement(o.necessity));
 const RANK={required:0,likely_required:1,conditional:2} as Record<string,number>;req.sort((x,y)=>(RANK[x.necessity]??3)-(RANK[y.necessity]??3));
 const lead=req.find(o=>o.intentSource==='explicit')||req[0]||live[0]||r.opportunities.find(o=>o.acquire)||r.opportunities[0]||null;
 return {record:r,purchase:req.length>0,explicit:req.some(o=>o.intentSource==='explicit'||o.intentSource==='conditional'&&o.opportunityTypes.includes('explicit_purchase')),multi:new Set(req.map(o=>o.subcategory==='groceries'?o.key:o.subcategory)).size>=2||req.some(o=>o.template)&&req.length>=2,
  suppressed:r.opportunities.some(o=>o.acquire&&(o.state==='cancelled'||o.state==='deferred')&&!!o.resolution)||r.signals.noSpend||r.signals.cantAfford||r.signals.cancelled.length>0,
  commercial:req.some(o=>o.commercialAllowed),collective:req.some(o=>o.collectiveEligible),domain:lead?.domain||null,types:lead?lead.opportunityTypes:['no_purchase'],
  necessity:lead?lead.necessity:null,question:!!r.intervention.question,intervention:r.intervention};
}
