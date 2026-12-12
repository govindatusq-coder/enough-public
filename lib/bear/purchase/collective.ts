// Purchase Intelligence, Module H: collective purchasing foundations (spec §26–32). Flagged off (purchaseCollectiveDemand,
// purchaseCommunityPortal). An individual need stays private. Only an explicit, category-specific, time-limited yes turns it
// into a demand expression, and an organisation or supplier only ever sees an aggregate that clears the threshold and the
// suppression rules: no names, no task text, no children's details, no finances, no locations finer than the broad area.
import {flags} from '../flags.ts';
import {collectiveEligibleSub,privacyOf} from './taxonomy.ts';

export const COLLECTIVE_VERSION='pie-collective-1';
// Initial conservative thresholds (spec §26, §31), subject to privacy review. A threshold alone is not anonymity.
export const REPORT_THRESHOLD=20,POOL_THRESHOLD=10;

export interface PurchasingCommunity{id:string;type:'pf'|'pc'|'school'|'employer'|'community'|'club'|'cooperative';name:string;area:string;categories:string[];status:'proposed'|'approved'|'paused'}
export interface DemandExpression{id:string;userRef:string;communityId:string;category:string;spec:string;quantityMin:number;quantityMax:number;from:string;to:string;maxPriceCents:number|null;
 consentScope:string;consentExpiresAt:string;status:'interested'|'withdrawn'|'expired'|'committed'}
export interface DemandPool{id:string;communityId:string;category:string;households:number;quantityMin:number;quantityMax:number;from:string;to:string;area:string;threshold:number;status:'collecting'|'ready'|'suppressed'}
export interface SupplierOffer{id:string;supplierId:string;poolId:string;spec:string;unitCents:number;currency:string;minOrder:number;maxCapacity:number|null;expiresAt:string;terms:string;relationship:string;verified:boolean}
export interface GroupCommitment{id:string;userRef:string;offerId:string;quantity:number;priceCents:number;approvalId:string;status:'accepted'|'cancelled'|'fulfilled'|'failed'}

export class CollectiveError extends Error{code:string;constructor(code:string){super(code);this.code=code;}}
// Is this kind of need ever poolable? Standardised, low-risk categories only; never health, finance, children's care or anything sensitive.
export const poolable=(sub:string)=>collectiveEligibleSub(sub)&&privacyOf(sub)==='standard';

// Her explicit yes, per category, for this community, for a limited time. Refused when the feature is off or the category is sensitive.
export function expressInterest(input:{id:string;userRef:string;community:PurchasingCommunity;category:string;spec:string;quantity:[number,number];window:[string,string];maxPriceCents?:number|null;consented:boolean;now:Date;days?:number;env?:Record<string,string|undefined>}):DemandExpression{
 if(!flags.purchaseCollectiveDemand(input.env))throw new CollectiveError('collective_off');
 if(!input.consented)throw new CollectiveError('no_consent');
 if(!poolable(input.category))throw new CollectiveError('category_not_poolable');
 if(input.community.status!=='approved'||!input.community.categories.includes(input.category))throw new CollectiveError('community_category_not_approved');
 const [qmin,qmax]=input.quantity;if(!(Number.isInteger(qmin)&&Number.isInteger(qmax)&&qmin>0&&qmax>=qmin&&qmax<=50))throw new CollectiveError('bad_quantity');
 // The spec is standardised text only, stripped of anything that looks like a name.
 const spec=input.spec.replace(/\b[A-Z][a-z]+(?:'s)?\b/g,'').replace(/\s+/g,' ').trim().slice(0,80);
 return {id:input.id,userRef:input.userRef,communityId:input.community.id,category:input.category,spec,quantityMin:qmin,quantityMax:qmax,from:input.window[0],to:input.window[1],
  maxPriceCents:input.maxPriceCents??null,consentScope:`${input.community.id}:${input.category}`,consentExpiresAt:new Date(input.now.getTime()+(input.days??90)*86400000).toISOString(),status:'interested'};
}
export const withdraw=(e:DemandExpression):DemandExpression=>({...e,status:'withdrawn'});

// Aggregate current, consented interest into pools. A pool below the threshold is suppressed (reported only as "not enough").
export function aggregate(expressions:DemandExpression[],community:PurchasingCommunity,now:Date,threshold=POOL_THRESHOLD):DemandPool[]{
 const live=expressions.filter(e=>e.communityId===community.id&&e.status==='interested'&&Date.parse(e.consentExpiresAt)>now.getTime()&&poolable(e.category));
 const by=new Map<string,DemandExpression[]>();for(const e of live)by.set(e.category,[...(by.get(e.category)||[]),e]);
 return [...by.entries()].map(([category,es])=>{const households=new Set(es.map(e=>e.userRef)).size;const ok=households>=threshold;
  return {id:`${community.id}:${category}`,communityId:community.id,category,households:ok?households:0,quantityMin:ok?es.reduce((s,e)=>s+e.quantityMin,0):0,quantityMax:ok?es.reduce((s,e)=>s+e.quantityMax,0):0,
   from:ok?es.map(e=>e.from).sort()[0]:'',to:ok?es.map(e=>e.to).sort().at(-1)!:'',area:community.area,threshold,status:ok?'ready' as const:'suppressed' as const};});
}

// What an organisation may see (spec §32): aggregate counts per category, rounded, at or above the reporting threshold, with
// differencing protection (a count that moved by fewer than the threshold since the last report is held back).
export function organisationView(pools:DemandPool[],previous:Record<string,number>={},threshold=REPORT_THRESHOLD,env?:Record<string,string|undefined>){
 if(!flags.purchaseCommunityPortal(env))throw new CollectiveError('portal_off');
 return pools.map(p=>{
  if(p.status!=='ready'||p.households<threshold)return {category:p.category,households:null,status:'not_enough_interest'};
  const rounded=Math.floor(p.households/5)*5;const prev=previous[p.category];
  if(prev!=null&&rounded!==prev&&Math.abs(rounded-prev)<threshold)return {category:p.category,households:prev,status:'held_for_privacy'};
  return {category:p.category,households:rounded,status:'reported'};
 });
}
// A supplier request built from a pool: category, rough volume, window and broad area. Never anything about a household.
export const supplierRequest=(p:DemandPool)=>p.status!=='ready'?null:`Approximately ${Math.floor(p.households/5)*5} participating households are interested in ${p.category.replace(/_/g,' ')} between ${p.from} and ${p.to} in ${p.area}.`;
// Her own decision on an offer: interest is not a commitment, and a commitment needs its own approval.
export function commit(input:{id:string;userRef:string;offer:SupplierOffer;quantity:number;approvalId:string|null;pool:DemandPool}):GroupCommitment{
 if(!input.approvalId)throw new CollectiveError('needs_approval');
 if(!input.offer.verified)throw new CollectiveError('offer_not_verified');
 if(input.pool.status!=='ready')throw new CollectiveError('pool_not_ready');
 return {id:input.id,userRef:input.userRef,offerId:input.offer.id,quantity:input.quantity,priceCents:input.offer.unitCents*input.quantity,approvalId:input.approvalId,status:'accepted'};
}
