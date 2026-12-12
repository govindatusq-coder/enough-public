// Purchase Intelligence: ranking options for her (spec §18, §36). Hard limits first (budget, safety, her restrictions);
// what is left is scored on benefit to her alone. Commission and any commercial relationship are not inputs: the option
// type below has no field for them, and auditCommissionIndependence proves the order cannot move when they change.
// Flagged off with research (purchaseResearch); nothing calls this for a person yet.

export const RANKING_VERSION='pie-rank-1';
export interface RankWeights{suitability:number;cost:number;effort:number;reliability:number;preference:number}
// Initial engineering assumptions (spec §18), not tuned values.
export const DEFAULT_WEIGHTS:RankWeights={suitability:0.30,cost:0.25,effort:0.20,reliability:0.15,preference:0.10};
export const PRIORITY_WEIGHTS:Record<'best_fit'|'lowest_cost'|'least_effort'|'fastest'|'preferred_supplier',RankWeights>={
 best_fit:DEFAULT_WEIGHTS,
 lowest_cost:{suitability:0.25,cost:0.45,effort:0.10,reliability:0.12,preference:0.08},
 least_effort:{suitability:0.25,cost:0.15,effort:0.40,reliability:0.12,preference:0.08},
 fastest:{suitability:0.25,cost:0.15,effort:0.20,reliability:0.30,preference:0.10},
 preferred_supplier:{suitability:0.25,cost:0.20,effort:0.15,reliability:0.10,preference:0.30},
};
// Context changes the weights, not the rules: an urgent repair leans on reliability, a routine top-up on cost and ease.
export function weightsFor(context:'urgent_repair'|'replenishment'|'general',priority?:keyof typeof PRIORITY_WEIGHTS):RankWeights{
 if(priority)return PRIORITY_WEIGHTS[priority];
 if(context==='urgent_repair')return {suitability:0.30,cost:0.10,effort:0.15,reliability:0.35,preference:0.10};
 if(context==='replenishment')return {suitability:0.20,cost:0.35,effort:0.30,reliability:0.05,preference:0.10};
 return DEFAULT_WEIGHTS;
}

// What ranking may see. Deliberately no commission, affiliate, sponsorship or partner fields.
export interface RankOption{
 id:string;label:string;nonCommercial:boolean;
 totalCents:number|null;currency:string;verifiedPrice:boolean;     // total known cost including delivery and fees
 suitability:number;effortSaved:number;reliability:number;preference:number;   // 0..1, from verified facts and her own choices
 meetsRequirements:boolean;safe:boolean;excludedByHer:boolean;recurringCommitment:boolean;oneOffSufficient:boolean;
}
export interface Constraints{maxCents?:number|null;currency?:string}
export interface Ranked{option:RankOption;score:number;why:string[]}
export interface RankResult{ranked:Ranked[];excluded:{id:string;reason:string}[];explanation:string|null}

export function rankOptions(options:RankOption[],constraints:Constraints={},weights:RankWeights=DEFAULT_WEIGHTS):RankResult{
 const excluded:{id:string;reason:string}[]=[];const kept:RankOption[]=[];
 for(const o of options){
  if(!o.meetsRequirements){excluded.push({id:o.id,reason:'does_not_meet_requirements'});continue;}
  if(!o.safe){excluded.push({id:o.id,reason:'safety'});continue;}
  if(o.excludedByHer){excluded.push({id:o.id,reason:'her_restriction'});continue;}
  if(constraints.maxCents!=null&&o.totalCents!=null&&o.totalCents>constraints.maxCents){excluded.push({id:o.id,reason:'over_budget'});continue;}
  if(constraints.currency&&o.totalCents!=null&&o.currency!==constraints.currency){excluded.push({id:o.id,reason:'other_currency'});continue;}
  // A subscription is never suggested when a one-off would do (spec §18).
  if(o.recurringCommitment&&o.oneOffSufficient){excluded.push({id:o.id,reason:'subscription_not_needed'});continue;}
  kept.push(o);
 }
 // If nothing meets her limits, say so; the limits are never quietly relaxed.
 if(!kept.length)return {ranked:[],excluded,explanation:'Nothing found meets what you need within your limits.'};
 const prices=kept.map(o=>o.totalCents).filter((x):x is number=>x!=null);const lo=Math.min(...prices),hi=Math.max(...prices);
 const costScore=(o:RankOption)=>o.totalCents==null?0.3:hi===lo?1:1-(o.totalCents-lo)/(hi-lo);
 const ranked=kept.map(o=>{
  // Unverified prices count for less than verified ones.
  const c=costScore(o)*(o.verifiedPrice?1:0.6);
  const score=weights.suitability*o.suitability+weights.cost*c+weights.effort*o.effortSaved+weights.reliability*o.reliability+weights.preference*o.preference;
  const why=[o.suitability>=0.8?'fits what you need':null,c>=0.8?'lowest known total cost':null,o.effortSaved>=0.7?'least for you to do':null,o.reliability>=0.8?'reliable':null,o.nonCommercial?'no commercial relationship':null,!o.verifiedPrice?'price not verified':null].filter((x):x is string=>!!x);
  return {option:o,score:Math.round(score*10000)/10000,why};
 }).sort((a,b)=>b.score-a.score||a.option.id.localeCompare(b.option.id));
 return {ranked,excluded,explanation:null};
}

// The audit (spec §36.1–2): same options, wildly different commissions attached outside the ranking type; the order must not move.
export function auditCommissionIndependence(options:RankOption[],commissions:Record<string,number>[],constraints:Constraints={}):{independent:boolean;orders:string[][]}{
 const orders=commissions.map(c=>{
  // Smuggle the commission onto each option object; ranking must ignore anything it does not declare.
  const withCommission=options.map(o=>Object.assign({},o,{commissionRate:c[o.id]??0,sponsored:(c[o.id]??0)>0.1}));
  return rankOptions(withCommission,constraints).ranked.map(r=>r.option.id);});
 return {independent:orders.every(o=>o.join()===orders[0].join()),orders};
}
