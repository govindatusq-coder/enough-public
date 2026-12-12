// Purchase Intelligence, Module F: the purchase approval record (spec §25, §26, §27). An approval is bound to the exact
// transaction (supplier, items, total, currency, recurring or not) by a hash. Any material change needs a new approval.
// Nothing here can spend money: execution is refused unless purchaseLiveExecution is on, and the emergency stop is not.
// Standing authorisations are modelled but refused unless purchaseStandingAuthorisation is on. Both are off.
import {createHash} from 'node:crypto';
import {flags} from '../flags.ts';

export const APPROVAL_VERSION='pie-approval-1';
export interface ApprovedItem{name:string;quantity:number;unitCents:number}
export interface TransactionDetails{opportunityId:string;supplierId:string;offerId:string;items:ApprovedItem[];totalCents:number;feesCents:number;currency:string;
 recurringCommitment:boolean;deliveryRef:string|null;termsRef:string|null;disclosureVersion:string|null}
export interface PurchaseApproval{id:string;userId:string;opportunityId:string;supplierId:string;offerId:string;approvedItems:ApprovedItem[];approvedTotalCents:number;currency:string;
 maximumPermittedTotalCents:number;deliveryDetailsReference:string|null;recurringCommitment:boolean;permittedActions:('checkout'|'booking'|'quote_request')[];consentVersion:string;
 approvedAt:string;expiresAt:string;status:'active'|'used'|'expired'|'revoked'|'failed';idempotencyKey:string;binding:string}

export class ApprovalError extends Error{code:string;constructor(code:string,msg:string){super(msg);this.code=code;}}
const intCents=(n:number)=>Number.isInteger(n)&&n>=0;
// The fingerprint of what she actually approved. Everything material is in it.
export function bindingOf(t:TransactionDetails){
 return createHash('sha256').update(JSON.stringify([t.opportunityId,t.supplierId,t.offerId,t.items.map(i=>[i.name,i.quantity,i.unitCents]),t.totalCents,t.feesCents,t.currency,t.recurringCommitment,t.deliveryRef,t.termsRef])).digest('hex');
}
export function validTotals(t:TransactionDetails){
 if(!t.items.length||!t.items.every(i=>intCents(i.unitCents)&&Number.isInteger(i.quantity)&&i.quantity>0))return false;
 if(!intCents(t.totalCents)||!intCents(t.feesCents)||!/^[A-Z]{3}$/.test(t.currency))return false;
 return t.items.reduce((s,i)=>s+i.unitCents*i.quantity,0)+t.feesCents===t.totalCents;
}
// Her approval, from her own tap on a summary showing all of these. Never from text Bear read, never implied.
export function createApproval(input:{id:string;userId:string;details:TransactionDetails;consentVersion:string;now:Date;ttlMinutes?:number;actions?:PurchaseApproval['permittedActions'];headroomCents?:number}):PurchaseApproval{
 const t=input.details;if(!validTotals(t))throw new ApprovalError('bad_totals','The items, fees and total do not add up.');
 if(t.recurringCommitment&&!t.termsRef)throw new ApprovalError('recurring_terms','A recurring commitment needs its terms shown first.');
 const ttl=Math.min(input.ttlMinutes??30,60*24);
 return {id:input.id,userId:input.userId,opportunityId:t.opportunityId,supplierId:t.supplierId,offerId:t.offerId,approvedItems:t.items,approvedTotalCents:t.totalCents,currency:t.currency,
  maximumPermittedTotalCents:t.totalCents+Math.max(0,Math.min(input.headroomCents??0,Math.round(t.totalCents*0.05))),deliveryDetailsReference:t.deliveryRef,recurringCommitment:t.recurringCommitment,
  permittedActions:input.actions||['checkout'],consentVersion:input.consentVersion,approvedAt:input.now.toISOString(),expiresAt:new Date(input.now.getTime()+ttl*60000).toISOString(),
  status:'active',idempotencyKey:createHash('sha256').update(`${input.userId}:${bindingOf(t)}`).digest('hex').slice(0,32),binding:bindingOf(t)};
}
// The check just before anything would be executed: still active, not expired, same user, same transaction (re-validated
// price and availability passed in as the live details), and never twice.
export function checkExecution(a:PurchaseApproval,live:TransactionDetails,ctx:{userId:string;now:Date;usedKeys:Set<string>;env?:Record<string,string|undefined>;action:PurchaseApproval['permittedActions'][number]}):{ok:true}|{ok:false;code:string}{
 if(!flags.purchaseLiveExecution(ctx.env))return {ok:false,code:'live_execution_off'};
 if(a.userId!==ctx.userId)return {ok:false,code:'wrong_user'};
 if(a.status!=='active')return {ok:false,code:`approval_${a.status}`};
 if(Date.parse(a.expiresAt)<=ctx.now.getTime())return {ok:false,code:'approval_expired'};
 if(!a.permittedActions.includes(ctx.action))return {ok:false,code:'action_not_approved'};
 if(ctx.usedKeys.has(a.idempotencyKey))return {ok:false,code:'duplicate'};
 if(!validTotals(live))return {ok:false,code:'bad_totals'};
 if(live.currency!==a.currency)return {ok:false,code:'currency_changed'};
 if(live.totalCents>a.maximumPermittedTotalCents)return {ok:false,code:'price_increased'};
 if(live.recurringCommitment!==a.recurringCommitment)return {ok:false,code:'commitment_changed'};
 if(live.supplierId!==a.supplierId||live.offerId!==a.offerId||live.deliveryRef!==a.deliveryDetailsReference||JSON.stringify(live.items)!==JSON.stringify(a.approvedItems))return {ok:false,code:'details_changed'};
 return {ok:true};
}
export const revoke=(a:PurchaseApproval):PurchaseApproval=>a.status==='active'?{...a,status:'revoked'}:a;
export const markUsed=(a:PurchaseApproval):PurchaseApproval=>({...a,status:'used'});

// A narrowly scoped standing authorisation (spec §26 level 7). Modelled only; refused while the flag is off.
export interface StandingAuthorisation{supplierId:string;category:string;maxTransactionCents:number;maxCumulativeCents:number;perDays:number;maxPerPeriod:number;expiresAt:string;
 substitutions:'none'|'same_brand'|'equivalent';revokedAt:string|null;notify:'each'|'daily'}
export function standingAllows(s:StandingAuthorisation,t:TransactionDetails,history:{at:string;totalCents:number}[],now:Date,env?:Record<string,string|undefined>):{ok:boolean;code:string}{
 if(!flags.purchaseStandingAuthorisation(env))return {ok:false,code:'standing_off'};
 if(s.revokedAt)return {ok:false,code:'revoked'};if(Date.parse(s.expiresAt)<=now.getTime())return {ok:false,code:'expired'};
 if(t.supplierId!==s.supplierId)return {ok:false,code:'other_supplier'};if(t.recurringCommitment)return {ok:false,code:'recurring_needs_approval'};
 if(t.totalCents>s.maxTransactionCents)return {ok:false,code:'over_transaction_limit'};
 const recent=history.filter(h=>now.getTime()-Date.parse(h.at)<s.perDays*86400000);
 if(recent.length>=s.maxPerPeriod)return {ok:false,code:'too_often'};
 if(recent.reduce((x,h)=>x+h.totalCents,0)+t.totalCents>s.maxCumulativeCents)return {ok:false,code:'over_cumulative_limit'};
 return {ok:true,code:'ok'};
}
