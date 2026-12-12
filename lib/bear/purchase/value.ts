// Purchase Intelligence, Module J: cognitive and economic value (spec §29, §30, §37, §38). Every figure carries its basis:
// observed (Bear saw it happen), user_reported, estimated, or verified (outside evidence). Time value is optional, uses a
// rate she chose, and is never presented as income. Cognitive load scores are never converted to dollars here.
export type Basis='observed'|'user_reported'|'estimated'|'verified';
export interface ValueEvent{kind:'decision_prepared'|'search_avoided'|'options_compared'|'admin_prepared'|'responsibility_fulfilled'|'coordination_avoided'|'duplicate_avoided'|'purchase_avoided'|'saving'|'assistance_cost';
 basis:Basis;minutes?:number;cents?:number;currency?:string;at:string}
export interface ValueSummary{counts:Record<string,number>;minutes:{observed:number;user_reported:number;estimated:number};verifiedSavingsCents:number;avoidedCents:number;assistanceCostCents:number;currency:string;
 timeValueCents:number|null;netEstimatedBenefitCents:number|null;lines:string[];note:string}

export function summarise(events:ValueEvent[],currency='AUD',hourlyValueCents:number|null=null):ValueSummary{
 const counts:Record<string,number>={};const minutes={observed:0,user_reported:0,estimated:0};let verified=0,avoided=0,cost=0;
 for(const e of events){counts[e.kind]=(counts[e.kind]||0)+1;
  if(e.minutes&&e.basis!=='verified')minutes[e.basis]+=Math.max(0,Math.round(e.minutes));
  if(e.cents!=null&&(e.currency||currency)===currency){
   // A saving counts only when verified against a like-for-like comparison; avoided spending only when she confirmed it.
   if(e.kind==='saving'&&e.basis==='verified')verified+=e.cents;
   if(e.kind==='purchase_avoided'&&(e.basis==='user_reported'||e.basis==='verified'))avoided+=e.cents;
   if(e.kind==='assistance_cost')cost+=e.cents;}}
 const hours=(minutes.observed+minutes.user_reported+minutes.estimated)/60;
 const timeValue=hourlyValueCents!=null&&hourlyValueCents>=0?Math.round(hours*hourlyValueCents):null;
 const net=timeValue==null?null:verified+timeValue-cost;
 const lines=[counts.decision_prepared?`Prepared ${counts.decision_prepared} decision${counts.decision_prepared>1?'s':''}`:null,
  counts.coordination_avoided?`Combined ${counts.coordination_avoided} shopping trip${counts.coordination_avoided>1?'s':''}`:null,
  counts.duplicate_avoided?`Avoided ${counts.duplicate_avoided} duplicate purchase${counts.duplicate_avoided>1?'s':''}`:null,
  minutes.estimated?`About ${minutes.estimated} minutes saved (estimate)`:null,
  minutes.user_reported?`${minutes.user_reported} minutes saved, by your count`:null].filter((x):x is string=>!!x);
 return {counts,minutes,verifiedSavingsCents:verified,avoidedCents:avoided,assistanceCostCents:cost,currency,timeValueCents:timeValue,netEstimatedBenefitCents:net,lines,
  note:'Estimates are labelled. Time value uses the rate you chose and is not income. No savings are worked out against inflated reference prices.'};
}
// Verified saving: like-for-like only (same product or equivalent, quantity, delivery and fees included).
export function verifiedSaving(baseline:{totalCents:number;equivalent:boolean;sameQuantity:boolean;includesFees:boolean;inflatedReference:boolean},actualCents:number):number|null{
 if(!baseline.equivalent||!baseline.sameQuantity||!baseline.includesFees||baseline.inflatedReference)return null;
 if(!Number.isInteger(baseline.totalCents)||!Number.isInteger(actualCents))return null;
 return Math.max(0,baseline.totalCents-actualCents);
}
