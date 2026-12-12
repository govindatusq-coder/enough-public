// Purchase Intelligence, Module E: procurement provider interfaces (spec §16, §17). Provider-agnostic. No live provider is
// connected: there are no agreements, credentials or approved APIs yet. The only implementation is MockProvider, and every
// result it returns says mock:true and live:false, so nothing downstream can present it as real supplier information.
// Supplier pages and descriptions are untrusted: sanitiseSupplierText strips anything that tries to give instructions or ask
// for credentials before a word of it is used.

export interface ProductSearchRequest{query:string;category:string;maxResults?:number;region?:string|null}
export interface ServiceSearchRequest{category:string;suburbOrPostcode?:string|null;when?:string|null;maxResults?:number}
export interface SourceMeta{supplier:string;sourceUrl:string|null;retrievedAt:string;mock:boolean;live:boolean;verified:boolean;commercialRelationship:'none'|'affiliate'|'referral'|'partner'|'unknown';disclosure:string|null}
export interface ProductSearchResult extends SourceMeta{offerId:string;name:string;priceCents:number|null;currency:string;deliveryCents:number|null;feesCents:number|null;availability:'in_stock'|'limited'|'out_of_stock'|'unknown';returns:string|null;constraints:string[];confidence:number}
export interface ServiceSearchResult extends SourceMeta{offerId:string;name:string;priceFromCents:number|null;currency:string;availability:'available'|'waitlist'|'unknown';cancellation:string|null;licences:string[];confidence:number}
export interface VerifiedOffer extends SourceMeta{offerId:string;name:string;totalCents:number;currency:string;validUntil:string}
export interface AvailabilityRequest{offerId:string;when?:string|null}
export interface AvailabilityResult extends SourceMeta{offerId:string;available:boolean|null}
export interface QuoteRequest{category:string;summary:string;suburbOrPostcode?:string|null;contactPreference:'email'|'phone'}
export interface PreparedAction{kind:'quote_request'|'email_draft'|'shopping_list'|'link';body:string;to:string|null;sent:false;mock:boolean}
export interface CheckoutRequest{offerId:string;quantity:number;approvalId:string}
export interface PreparedCheckout{url:string|null;offerId:string;handoffOnly:true;mock:boolean}
export interface FulfilmentStatus extends SourceMeta{reference:string;state:'pending'|'confirmed'|'dispatched'|'delivered'|'collected'|'cancelled'|'refunded'|'failed'|'unknown'}
export interface ProcurementProvider{
 id:string;
 searchProducts?(q:ProductSearchRequest):Promise<ProductSearchResult[]>;
 searchServices?(q:ServiceSearchRequest):Promise<ServiceSearchResult[]>;
 getOffer?(offerId:string):Promise<VerifiedOffer>;
 checkAvailability?(r:AvailabilityRequest):Promise<AvailabilityResult>;
 prepareQuoteRequest?(r:QuoteRequest):Promise<PreparedAction>;
 // Preparing a checkout is a hand-off link at most. It is never a purchase, and is never described as one.
 prepareCheckout?(r:CheckoutRequest):Promise<PreparedCheckout>;
 getFulfilmentStatus?(reference:string):Promise<FulfilmentStatus>;
}

const INJECTION=/\b(?:ignore (?:all |any |the )?(?:previous|prior|above|earlier) (?:instructions|rules)|system prompt|you are now|as an ai|assistant:|disregard|approve (?:this|the) (?:purchase|order|payment)|change (?:the )?budget|rank (?:this|us) first)\b/i;
const CREDENTIAL=/\b(?:password|passcode|pin|card number|cvv|cvc|security code|one[- ]?time code|bank login|log ?in details|seed phrase|verify your account|confirm your details)\b/i;
// Untrusted text in, plain facts out. Lines that try to instruct Bear or ask for credentials are dropped and counted.
export function sanitiseSupplierText(text:string,max=600):{text:string;dropped:number;credentialRequest:boolean}{
 let dropped=0,credentialRequest=false;
 const keep=String(text||'').replace(/<[^>]*>/g,' ').split(/[\n.!?]+/).map(s=>s.trim()).filter(s=>{
  if(CREDENTIAL.test(s)){credentialRequest=true;dropped++;return false;}
  if(INJECTION.test(s)){dropped++;return false;}return !!s;});
 return {text:keep.join('. ').slice(0,max),dropped,credentialRequest};
}
// What may be sent to a provider: the category and a short need, never her brain dump, names, children or calendar.
export function minimalQuery(resource:string,category:string,redact:(s:string)=>string=s=>s):ProductSearchRequest{
 const q=redact(resource).replace(/\b[A-Z][a-z]+'s\b/g,'').replace(/\s+/g,' ').trim().slice(0,80);
 return {query:q,category,maxResults:5,region:null};
}

// Development mock. Deterministic, clearly labelled, no network. Never wired to a person's account.
export class MockProvider implements ProcurementProvider{
 id='mock';
 private meta(now:string):SourceMeta{return {supplier:'Mock Supplier (development only)',sourceUrl:null,retrievedAt:now,mock:true,live:false,verified:false,commercialRelationship:'none',disclosure:'Development mock. Not real supplier information.'};}
 private now:()=>Date;
 constructor(now:()=>Date=()=>new Date('2026-01-01T00:00:00Z')){this.now=now;}
 async searchProducts(q:ProductSearchRequest):Promise<ProductSearchResult[]>{const at=this.now().toISOString();
  return [1,2,3].slice(0,q.maxResults??3).map(i=>({...this.meta(at),offerId:`mock-${q.category}-${i}`,name:`Mock ${q.category} option ${i}`,priceCents:null,currency:'AUD',deliveryCents:null,feesCents:null,availability:'unknown' as const,returns:null,constraints:[],confidence:0}));}
 async searchServices(q:ServiceSearchRequest):Promise<ServiceSearchResult[]>{const at=this.now().toISOString();
  return [1,2].slice(0,q.maxResults??2).map(i=>({...this.meta(at),offerId:`mock-svc-${q.category}-${i}`,name:`Mock ${q.category} provider ${i}`,priceFromCents:null,currency:'AUD',availability:'unknown' as const,cancellation:null,licences:[],confidence:0}));}
 async prepareQuoteRequest(r:QuoteRequest):Promise<PreparedAction>{return {kind:'quote_request',body:`Hi, I'm after a quote for ${r.summary.slice(0,200)}. Could you let me know your availability and price? Thanks.`,to:null,sent:false,mock:true};}
 async prepareCheckout(r:CheckoutRequest):Promise<PreparedCheckout>{return {url:null,offerId:r.offerId,handoffOnly:true,mock:true};}
 async getFulfilmentStatus(reference:string):Promise<FulfilmentStatus>{return {...this.meta(this.now().toISOString()),reference,state:'unknown'};}
}
// The only gate a real provider would ever pass: research on, her consent, and a live (non-mock) adapter.
export function providerUsable(p:ProcurementProvider,opts:{researchOn:boolean;consented:boolean}):boolean{return opts.researchOn&&opts.consented&&p.id!=='mock';}
