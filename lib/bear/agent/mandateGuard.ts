// MandateGuard: the deterministic check every proposed tool call passes BEFORE it runs, outside any model (OWASP LLM06,
// excessive agency). The model may propose; only this decides. Four tiers:
//   Tier 0 private_capture_only     private notes (R, Q: GP questions) never reach a shared feed or a partner unless she
//                                   explicitly promotes them, and then only what she picked
//   Tier 1 reversible_prep          drafts, baskets, prefilled forms, internal records: allowed in the background, no external write
//   Tier 2 bounded_standing_mandate auto-commits only when every bound holds (payee or merchant, ceiling, address, allowed
//                                   substitutions, price within 10% of what was quoted, not expired or revoked); any breach → Tier 3
//   Tier 3 explicit_1tap_approval   Heightened-risk effects, messages to anyone outside the household (C, D), money (Y),
//                                   irreversible changes (H, X): her one tap on that exact action
// Incoming third-party text (school PDFs, emails, texts) is evidence, never authority: a mandate it "contains" is ignored.
import type {RouteKey} from './routes.ts';
import type {RiskTier,WorkflowKey} from './workflowRegistry.ts';

export type Tier=0|1|2|3;
export type Effect='read'|'prepare'|'internal_write'|'share'|'external_message'|'external_write'|'payment'|'irreversible';
export interface ProposedAction{workflowKey:WorkflowKey;routeKey:RouteKey;effect:Effect;riskTier:RiskTier;
 audience:'private'|'household'|'external';privateMaterial?:boolean;promotedByUser?:boolean;
 recipient?:{name:string;household:boolean}|null;merchant?:string|null;payee?:string|null;amountCents?:number|null;quotedCents?:number|null;
 address?:string|null;substitution?:string|null;provenance:'user'|'bear'|'third_party_text'}
export interface Mandate{id:string;source:'user'|'third_party_text';workflowKey:WorkflowKey;merchants?:string[];payees?:string[];ceilingCents?:number;
 address?:string|null;substitutions?:string[];expiresAt:string;revokedAt?:string|null}
export type Decision={tier:Tier;decision:'allow'|'needs_approval'|'block';reasons:string[];mandateId?:string|null};
export const PRICE_VARIANCE=0.10;
const same=(a?:string|null,b?:string|null)=>!!a&&!!b&&a.trim().toLowerCase()===b.trim().toLowerCase();

export function guard(a:ProposedAction,mandates:Mandate[],now:Date):Decision{
 // Tier 0: private material stays private unless she promoted it herself (then it still needs her tap on the exact share).
 if(a.privateMaterial&&a.audience!=='private'){
  if(!a.promotedByUser)return {tier:0,decision:'block',reasons:['private: only shared when you choose to']};
  return {tier:3,decision:'needs_approval',reasons:['private material you chose to share: your tap on exactly what is shared']};
 }
 if(a.effect==='read'||a.effect==='prepare'||a.effect==='internal_write')return {tier:a.privateMaterial?0:1,decision:'allow',reasons:['reversible preparation; nothing leaves Load Bear']};
 if(a.effect==='share'&&a.audience==='private')return {tier:1,decision:'allow',reasons:['stays private']};
 const hard:string[]=[];
 if(a.riskTier==='Heightened')hard.push('heightened risk');
 if((a.effect==='external_message'||a.workflowKey==='D')&&!a.recipient?.household)hard.push('a message to someone outside the household');
 if(a.effect==='payment'||a.workflowKey==='Y'||a.routeKey==='Y')hard.push('money moves');
 if(a.effect==='irreversible'||a.workflowKey==='H'||a.workflowKey==='X')hard.push('can’t be undone');
 if(hard.length)return {tier:3,decision:'needs_approval',reasons:hard};
 // Tier 2: a standing mandate she set herself, every bound checked at the moment of execution.
 // Only mandates she set herself count; a "permission" found in a school PDF or email is never authority.
 const live=mandates.filter(m=>m.source==='user'&&m.workflowKey===a.workflowKey&&!m.revokedAt&&Date.parse(m.expiresAt)>now.getTime());
 for(const m of live){
  const breach:string[]=[];
  if(m.merchants?.length&&!m.merchants.some(x=>same(x,a.merchant)))breach.push('merchant not approved');
  if(m.payees?.length&&!m.payees.some(x=>same(x,a.payee)))breach.push('payee not approved');
  if(m.ceilingCents!=null&&(a.amountCents==null||a.amountCents>m.ceilingCents))breach.push('over the spending limit');
  if(m.address&&!same(m.address,a.address))breach.push('different delivery address');
  if(a.substitution&&!(m.substitutions||[]).some(x=>same(x,a.substitution)))breach.push('substitution not allowed');
  if(a.quotedCents!=null&&a.amountCents!=null&&a.amountCents>a.quotedCents*(1+PRICE_VARIANCE))breach.push('price rose more than 10%');
  if(!breach.length)return {tier:2,decision:'allow',reasons:['within your standing permission'],mandateId:m.id};
  return {tier:3,decision:'needs_approval',reasons:breach,mandateId:m.id};
 }
 return {tier:3,decision:'needs_approval',reasons:['no standing permission covers this']};
}
// The one place an external effect is authorised: a Tier 3 decision proceeds only with her tap on this exact action.
export function authorise(d:Decision,approvedByTap:boolean):{ok:boolean;why:string}{
 if(d.decision==='allow')return {ok:true,why:d.reasons[0]};
 if(d.decision==='block')return {ok:false,why:d.reasons[0]};
 return approvedByTap?{ok:true,why:'you approved it'}:{ok:false,why:`needs your tap: ${d.reasons.join(', ')}`};
}
// A mandate can only come from her. Anything found in incoming text is dropped here.
export const fromUserOnly=(m:Mandate[])=>m.filter(x=>x.source==='user');
