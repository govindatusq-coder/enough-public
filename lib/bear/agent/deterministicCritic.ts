// The deterministic critic: pure code, no model. Every staged extraction passes through it before the person sees it, and
// every state change and claim of completion passes through its rules.
//  1. Duplicates: the same thing already open within ±48 hours, or the same idempotency key, is never written twice.
//  2. Collisions: overlapping times, or less than 20 minutes between two things in different places, become conflict flags
//     on the existing triage card (an amber pill), never a silent edit.
//  3. The state machine: Captured → Prepared → Ready → Running → Awaiting evidence → Verified, plus Blocked, Waiting for
//     approval and Waiting for a person. Nothing jumps to Verified.
//  4. Strict completion: sending a message, opening a link or launching a checkout never verifies anything. Only
//     independent evidence of the right kind, about the right thing, does.

export type NodeState='captured'|'prepared'|'ready'|'running'|'awaiting_evidence'|'verified'|'blocked'|'waiting_approval'|'waiting_person'|'failed'|'cancelled'|'skipped';
export type EvidenceKind='internal_record'|'receipt'|'calendar_readback'|'recipient_acceptance'|'observer_confirmation'|'provider_confirmation'|'user_report'|'link_opened'|'message_sent'|'checkout_launched';
// Signals that something happened somewhere, but prove nothing about the commissioned outcome.
export const NEVER_VERIFIES:EvidenceKind[]=['link_opened','message_sent','checkout_launched'];
// internal_record: Bear's own store read back after writing (a saved agenda, a shortlist): enough only for internal steps.
export const INDEPENDENT:EvidenceKind[]=['internal_record','receipt','calendar_readback','recipient_acceptance','observer_confirmation','provider_confirmation'];

const T:Record<NodeState,NodeState[]>={
 // Evidence can arrive from outside at any point (she did it herself, elsewhere): that moves a step to awaiting evidence.
 captured:['prepared','ready','blocked','waiting_approval','cancelled','skipped','failed','awaiting_evidence'],
 prepared:['ready','blocked','waiting_approval','cancelled','skipped','failed','awaiting_evidence'],
 ready:['running','waiting_approval','blocked','cancelled','skipped','awaiting_evidence','failed'],
 running:['awaiting_evidence','waiting_person','failed','cancelled'],
 awaiting_evidence:['waiting_person','failed','cancelled'],
 waiting_person:['awaiting_evidence','failed','ready','cancelled'],
 blocked:['captured','prepared','ready','cancelled','skipped','awaiting_evidence'],
 waiting_approval:['ready','running','cancelled','blocked','awaiting_evidence'],
 failed:['captured','prepared','ready','cancelled'],
 verified:['cancelled'],   // only a superseded requirement retires a verified step; it is never "un-done"
 cancelled:[],skipped:['captured'],
};
// Verified is never a transition: it is reached only through evidence (see mayVerify / goals.addEvidence).
export const canTransition=(from:NodeState,to:NodeState)=>to!=='verified'&&(from===to||T[from].includes(to));
export function mayVerify(req:{kinds:EvidenceKind[];subject:string},ev:{kind:EvidenceKind;subject:string}):boolean{
 if(NEVER_VERIFIES.includes(ev.kind))return false;
 if(!req.kinds.includes(ev.kind))return false;
 return subjectMatches(req.subject,ev.subject);
}
// "at:her dad's" must match "at:her dad's"; "delivered:home" doesn't. Normalised, exact on the meaningful part.
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,"'").replace(/[^a-z0-9:' ]+/g,' ').replace(/\s+/g,' ').trim();
export const subjectMatches=(want:string,got:string)=>!want||norm(want)===norm(got);

// ---------- Duplicates within ±48h ----------
export interface Existing{id:string;title:string;dueAt:string|null;dueTime?:string|null;minutes?:number|null;location?:string|null;key?:string|null}
export interface Staged{ref:string;title:string;dueAt:string|null;dueTime?:string|null;minutes?:number|null;location?:string|null;key?:string|null}
const words=(s:string)=>new Set(norm(s).split(' ').filter(w=>w.length>2&&!['the','and','for','with','from','your','this','that'].includes(w)));
const similar=(a:string,b:string)=>{const x=words(a),y=words(b);if(!x.size||!y.size)return norm(a)===norm(b);let n=0;for(const w of x)if(y.has(w))n++;return n/Math.min(x.size,y.size)>=0.75;};
const dayMs=(d:string)=>Date.parse(d+'T00:00:00Z');
export function duplicateOf(s:Staged,existing:Existing[]):Existing|null{
 if(s.key){const k=existing.find(e=>e.key&&e.key===s.key);if(k)return k;}
 return existing.find(e=>similar(e.title,s.title)&&(!s.dueAt||!e.dueAt||Math.abs(dayMs(s.dueAt)-dayMs(e.dueAt))<=2*864e5))||null;
}

// ---------- Collisions and transit buffers ----------
export const TRANSIT_BUFFER_MIN=20;
export interface ConflictFlag{kind:'duplicate'|'overlap'|'tight_transit';withId:string;withTitle:string;minutes?:number;text:string}
const span=(x:{dueAt:string|null;dueTime?:string|null;minutes?:number|null})=>{if(!x.dueAt||!x.dueTime)return null;const [h,m]=x.dueTime.split(':').map(Number);const s=dayMs(x.dueAt)+(h*60+m)*60000;return {s,e:s+Math.max(5,x.minutes??60)*60000};};
export function conflictsFor(s:Staged,existing:Existing[]):ConflictFlag[]{
 const out:ConflictFlag[]=[];const dup=duplicateOf(s,existing);
 if(dup)out.push({kind:'duplicate',withId:dup.id,withTitle:dup.title,text:`Looks like “${dup.title}”, already on your list`});
 const a=span(s);if(!a)return out;
 for(const e of existing){if(dup&&e.id===dup.id)continue;const b=span(e);if(!b)continue;
  if(a.s<b.e&&b.s<a.e){out.push({kind:'overlap',withId:e.id,withTitle:e.title,text:`Clashes with “${e.title}”`});continue;}
  const gap=Math.round((a.s>=b.e?a.s-b.e:b.s-a.e)/60000);const elsewhere=!!s.location&&!!e.location&&norm(s.location)!==norm(e.location);
  if(elsewhere&&gap<TRANSIT_BUFFER_MIN)out.push({kind:'tight_transit',withId:e.id,withTitle:e.title,minutes:gap,text:`Only ${gap} min after “${e.title}” somewhere else`});}
 return out;
}
// The whole staged batch: flags per item, and the ones that must not be written (true duplicates).
export function critique(batch:Staged[],existing:Existing[]){
 const seen:Existing[]=[...existing];const results:{ref:string;flags:ConflictFlag[];write:boolean}[]=[];
 for(const s of batch){const flags=conflictsFor(s,seen);const dup=flags.find(f=>f.kind==='duplicate');results.push({ref:s.ref,flags,write:!dup});if(!dup)seen.push({id:s.ref,title:s.title,dueAt:s.dueAt,dueTime:s.dueTime,minutes:s.minutes,location:s.location,key:s.key});}
 return results;
}
