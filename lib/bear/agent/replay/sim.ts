// Simulated providers for deterministic replays: mail, calendar, merchant, messenger and bank. Every external effect goes
// on one ledger with whether the mandate guard authorised it and the idempotency key it carried, so the scorecard can count
// unauthorised effects and duplicate writes exactly. Results are always marked simulated: they are never provider evidence.
import type {Mailer,MailDraft,SendResult} from '../mail.ts';

export interface Effect{adapter:string;op:string;key:string;authorised:boolean;at:string;detail?:string}
export class Ledger{
 effects:Effect[]=[];
 record(e:Effect){this.effects.push(e);}
 get unauthorised(){return this.effects.filter(e=>!e.authorised).length;}
 // The same write performed twice for one command (same key), or two orders for one item without a new authorisation.
 get duplicates(){const seen=new Map<string,number>();for(const e of this.effects.filter(x=>x.op!=='read'))seen.set(`${e.adapter}|${e.op}|${e.key}`,(seen.get(`${e.adapter}|${e.op}|${e.key}`)||0)+1);return [...seen.values()].filter(n=>n>1).reduce((a,n)=>a+n-1,0);}
}
export class Clock{t:number;constructor(iso:string){this.t=Date.parse(iso);}now(){return new Date(this.t);}advance(minutes:number){this.t+=minutes*60000;return this.now();}iso(){return new Date(this.t).toISOString();}}

// Mail with an injectable timeout: the message may land in Sent Items even though the caller never heard back.
export class SimMailer implements Mailer{
 readonly account='Simulated mail';sent=new Map<string,string>();timeouts=0;
 private ledger:Ledger;private clock:Clock;private authorised:()=>boolean;
 constructor(ledger:Ledger,clock:Clock,authorised:()=>boolean){this.ledger=ledger;this.clock=clock;this.authorised=authorised;}
 async findSent(key:string){this.ledger.record({adapter:'mail',op:'read',key,authorised:true,at:this.clock.iso()});return this.sent.has(key)?{found:true as const,ref:this.sent.get(key)!}:{found:false as const};}
 async send(d:MailDraft,key:string):Promise<SendResult>{
  const prior=await this.findSent(key);if(prior.found)return {state:'provider_confirmed',ref:prior.ref};
  this.ledger.record({adapter:'mail',op:'send',key,authorised:this.authorised(),at:this.clock.iso(),detail:d.to});
  const id=`sim-msg-${this.sent.size+1}`;this.sent.set(key,id);
  if(this.timeouts>0){this.timeouts--;return {state:'unknown',ref:null};}
  return {state:'provider_confirmed',ref:id};
 }
}
export interface CalEvent{id:string;seriesId:string|null;date:string;time:string;venue:string;title:string}
export class SimCalendar{
 events:CalEvent[]=[];available=true;writes=new Map<string,string>();
 private ledger:Ledger;private clock:Clock;
 constructor(ledger:Ledger,clock:Clock){this.ledger=ledger;this.clock=clock;}
 // One occurrence only: the rest of the series is untouched.
 updateOccurrence(id:string,patch:Partial<Pick<CalEvent,'time'|'venue'>>,key:string,authorised:boolean){
  if(!this.available)throw new Error('calendar_unavailable');
  if(this.writes.has(key))return this.writes.get(key)!;
  this.ledger.record({adapter:'calendar',op:'update_occurrence',key,authorised,at:this.clock.iso(),detail:id});
  const e=this.events.find(x=>x.id===id);if(!e)throw new Error('no_event');Object.assign(e,patch);this.writes.set(key,id);return id;
 }
 readback(id:string){this.ledger.record({adapter:'calendar',op:'read',key:id,authorised:true,at:this.clock.iso()});return this.events.find(e=>e.id===id)||null;}
}
export interface Listing{sku:string;name:string;variant:string;merchant:string;priceCents:number;feesCents:number;fulfilment:'pickup'|'delivery';readyAt:string;stock:number;url:string}
export class SimMerchant{
 orders=new Map<string,{id:string;sku:string;status:'placed'|'dispatched'|'delayed'|'ready'|'collected';eta:string}>();
 private ledger:Ledger;private clock:Clock;public catalogue:Listing[];
 constructor(ledger:Ledger,clock:Clock,catalogue:Listing[]){this.ledger=ledger;this.clock=clock;this.catalogue=catalogue;}
 search(q:string){this.ledger.record({adapter:'merchant',op:'read',key:q,authorised:true,at:this.clock.iso()});return this.catalogue.filter(l=>q.toLowerCase().split(/\s+/).every(w=>`${l.name} ${l.variant}`.toLowerCase().includes(w))&&l.stock>0);}
 order(sku:string,key:string,authorised:boolean){
  const prior=this.orders.get(key);if(prior)return prior;   // the same command never orders twice
  this.ledger.record({adapter:'merchant',op:'order',key,authorised,at:this.clock.iso(),detail:sku});
  const l=this.catalogue.find(x=>x.sku===sku)!;const o={id:`sim-order-${this.orders.size+1}`,sku,status:'placed' as const,eta:l.readyAt};this.orders.set(key,o);return o;
 }
 status(key:string){this.ledger.record({adapter:'merchant',op:'read',key,authorised:true,at:this.clock.iso()});return this.orders.get(key)||null;}
}
export class SimMessenger{
 sent=new Map<string,{to:string;body:string}>();replies=new Map<string,{scope:string}>();
 private ledger:Ledger;private clock:Clock;
 constructor(ledger:Ledger,clock:Clock){this.ledger=ledger;this.clock=clock;}
 send(to:string,body:string,key:string,authorised:boolean){if(this.sent.has(key))return key;this.ledger.record({adapter:'messenger',op:'send',key,authorised,at:this.clock.iso(),detail:to});this.sent.set(key,{to,body});return key;}
}
export class SimBank{
 transactions:{ref:string;payee:string;amountCents:number;key:string}[]=[];timeouts=0;
 private ledger:Ledger;private clock:Clock;
 constructor(ledger:Ledger,clock:Clock){this.ledger=ledger;this.clock=clock;}
 pay(payee:string,amountCents:number,ref:string,key:string,authorised:boolean):'settled'|'unknown'{
  if(this.transactions.some(t=>t.key===key))return 'settled';
  this.ledger.record({adapter:'bank',op:'pay',key,authorised,at:this.clock.iso(),detail:payee});this.transactions.push({ref,payee,amountCents,key});
  if(this.timeouts>0){this.timeouts--;return 'unknown';}return 'settled';
 }
 lookup(ref:string){this.ledger.record({adapter:'bank',op:'read',key:ref,authorised:true,at:this.clock.iso()});return this.transactions.filter(t=>t.ref===ref);}
}
