// Purchase Intelligence: owner analytics (spec §36, §57). Counts only, from the 'purchase' behaviour events, which carry
// no words. Answers the phase 1 question: how often do real Drop Bear entries involve a genuine purchasing need?
// Each task counts once (its latest reading). Test accounts are left out (BEAR_ANALYTICS_EXCLUDE).
interface Row{userId:string;at:string;detail:Record<string,unknown>}

function wilson(k:number,n:number){if(!n)return null;const z=1.96,p=k/n,d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return [Math.max(0,(c-m)/d),Math.min(1,(c+m)/d)];}
const share=(k:number,n:number)=>({k,n,rate:n?k/n:null,ci95:wilson(k,n)});
const bump=(o:Record<string,number>,k:string)=>{o[k]=(o[k]||0)+1;};

export function purchaseAnalytics(rows:Row[],skip:Set<string>=new Set()){
 const mine=rows.filter(r=>!skip.has(r.userId));
 const latest=new Map<string,Row>();const corrections:Record<string,number>={};let invalid=0;
 for(const r of [...mine].sort((a,b)=>a.at.localeCompare(b.at))){
  const kind=r.detail.kind;
  if(kind==='correction'){bump(corrections,String(r.detail.verdict||'other'));continue;}
  if(kind==='invalid'){invalid++;continue;}
  if(kind!=='analysed')continue;
  // Older events (before the ref was added) count per event: honest but possibly a little high.
  latest.set(`${r.userId}:${r.detail.ref||r.at}`,r);
 }
 const entries=[...latest.values()].map(r=>r.detail as Record<string,unknown>&{requirements?:number;explicit?:number;inferred?:number;suppressed?:number;nonPurchase?:number;
  domains?:string[];privacy?:string[];commercialEligible?:number;collectiveEligible?:number;highConfidence?:number;eligible?:boolean;surfaced?:boolean;reason?:string;signals?:string[];status?:string;pattern?:string});
 const n=entries.length;const num=(x:unknown)=>typeof x==='number'?x:0;
 const byDomain:Record<string,number>={},byPrivacy:Record<string,number>={},reasons:Record<string,number>={},signals:Record<string,number>={},patterns:Record<string,number>={};
 for(const e of entries){for(const d of e.domains||[])bump(byDomain,d);for(const p of e.privacy||[])bump(byPrivacy,p);if(e.reason)bump(reasons,e.reason);
  for(const s of e.signals||[])bump(signals,s);if(e.pattern)bump(patterns,e.pattern);}
 const withNeed=entries.filter(e=>num(e.requirements)>0);
 return {
  note:'Tier 1 rules on entries saved since release. Each task counts once. Bear\'s reading, not her confirmation: a measured rate of detection, not of purchasing.',
  people:new Set(mine.filter(r=>r.detail.kind==='analysed').map(r=>r.userId)).size,entries:n,
  withPurchasingNeed:share(withNeed.length,n),
  explicitOnly:share(withNeed.filter(e=>num(e.explicit)>0&&num(e.inferred)===0).length,withNeed.length),
  inferredOnly:share(withNeed.filter(e=>num(e.inferred)>0&&num(e.explicit)===0).length,withNeed.length),
  multiple:share(withNeed.filter(e=>num(e.requirements)>=2).length,withNeed.length),
  ruledOut:share(entries.filter(e=>num(e.suppressed)>0).length,n),
  existingBillsOrSales:share(entries.filter(e=>num(e.nonPurchase)>0).length,n),
  highConfidence:share(withNeed.filter(e=>num(e.highConfidence)>0).length,withNeed.length),
  commerciallyEligible:share(withNeed.filter(e=>num(e.commercialEligible)>0).length,withNeed.length),
  collectivelyEligible:share(withNeed.filter(e=>num(e.collectiveEligible)>0).length,withNeed.length),
  wouldOffer:share(entries.filter(e=>e.eligible).length,n),surfaced:entries.filter(e=>e.surfaced).length,
  byDomain,byPrivacy,interventionReasons:reasons,signals,patterns,corrections,invalid,
 };
}
