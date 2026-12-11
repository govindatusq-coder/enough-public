// What Bear remembers about her life, as one list she can read and prune, and how long each kind is kept.
// The facts still live where they always have (the profile's knownPeople, leaveFrom, formFacts and facts); this is the
// one view over them, the expiry rules, and the one way to forget a single item. Nothing is sent anywhere.
//
// How long things are kept (from the last time she said or confirmed them):
//  - people she named (Gavin, her manager): a year; from her calendar: 90 days
//  - her leave: until 30 days after it starts
//  - contact details she let forms reuse: a year
//  - what Bear learned for a system: kept while she confirmed it; a year if seen in what she added; 180 days if a guess
//  - who she used for a kind of job (her usual dentist): two years from the last time
//  - a job she showed comes round more often (she added "another" after Bear held one back): a year
//  - finished jobs, read back for "last time" details: two years (they're her own jobs; this only limits the look-back)
import type {Profile} from '../domain/types.ts';
import {factName} from '../understand/facts.ts';
import type {BearStore} from '../store/store.ts';
import {formatAU} from '../domain/dates.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {fill,systemById} from '../systems/catalogue.ts';
import type {Fact} from '../systems/types.ts';
import {PROVIDER_KEEP_DAYS,providerExpiry} from '../load/loadmap.ts';

export const KEEP_DAYS={person:365,personCalendar:90,leaveAfter:30,form:365,factObserved:365,factGuess:180,history:730,provider:PROVIDER_KEEP_DAYS,notHeld:365} as const;

export type ContextKind='person'|'leave'|'form'|'fact'|'provider'|'repeat';
export type Sensitivity='everyday'|'personal'|'contact';
export interface ContextItem{id:string;kind:ContextKind;text:string;detail:string|null;source:string;at:string|null;expiresAt:string|null;sensitivity:Sensitivity}

const DAY=864e5;
const plus=(iso:string,days:number)=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t+days*DAY).toISOString():null;};
const FORM_LABEL:Record<string,string>={parentName:'Your name, for forms',phone:'Your phone number, for forms',email:'Your email, for forms',address:'Your address, for forms'};
const FORM_KEYS=['parentName','phone','email','address'] as const;
const enc=encodeURIComponent;
// What each kind of job is called in “Lily’s dentist, for appointments”.
const FOR_KIND:Record<string,string>={APPOINTMENT:'appointments',REPAIR_PROBLEM:'repairs',BILL_PAYMENT:'bills',RENEWAL:'renewals',PURCHASE_REQUIRED:'buying things',REPLENISHMENT:'restocking',FORM_APPLICATION:'forms',SCHOOL_EVENT:'school events',INVITATION_EVENT:'invitations',WAITING_FOR_RESPONSE:'replies',UNKNOWN_LOAD:'jobs'};

/** The label and value a system fact is shown with (shared with the Proactive Help settings). */
export function describeFact(f:Fact):{label:string;value:string;from:string}{
 const q=f.system?systemById(f.system)?.ask.find(x=>x.fact===f.key):null;
 return {label:q?fill(q.text,{person:f.subject,activity:f.subject,day:null}).replace(/\?$/,''):f.subject?factName(f.subject,f.key.replace(/_/g,' ')).replace(/^./,c=>c.toUpperCase()):f.key.replace(/_/g,' '),
  value:/^\d{4}-\d{2}-\d{2}$/.test(f.value)?formatAU(f.value):f.value,
  from:f.level==='confirmed'?'You told Bear':f.level==='observed'?'From what you added':'Bear’s guess'};
}
const factExpiry=(f:Fact)=>f.level==='confirmed'?null:plus(f.at,f.level==='observed'?KEEP_DAYS.factObserved:KEEP_DAYS.factGuess);
type Known=NonNullable<Profile['knownPeople']>[number];
const personExpiry=(k:Known)=>plus(k.at,k.source==='calendar'?KEEP_DAYS.personCalendar:KEEP_DAYS.person);
const leaveExpiry=(l:NonNullable<Profile['leaveFrom']>)=>plus(`${l.date}T00:00:00.000Z`,KEEP_DAYS.leaveAfter);
const formExpiry=(p:Pick<Profile,'formFactsAt'>)=>p.formFactsAt?plus(p.formFactsAt,KEEP_DAYS.form):null;
const gone=(exp:string|null,now:Date)=>!!exp&&exp<=now.toISOString();

/** Everything Bear remembers about her life that she can see and forget, newest first. Expired items are left out. */
export function contextOf(p:Profile,now:Date):ContextItem[]{
 const out:ContextItem[]=[];
 for(const k of p.knownPeople||[]){const exp=personExpiry(k);if(gone(exp,now))continue;
  out.push({id:`person:${enc(k.role)}:${enc(k.name)}`,kind:'person',text:`${k.name} is your ${k.role}`,detail:k.email?`Email: ${k.email}`:null,
   source:k.source==='calendar'?'From your calendar':k.source==='answer'?'You answered Bear':'You told Bear',at:k.at,expiresAt:exp,sensitivity:k.email?'contact':'personal'});}
 if(p.leaveFrom?.date){const exp=leaveExpiry(p.leaveFrom);if(!gone(exp,now))
  out.push({id:'leave',kind:'leave',text:`You’re going on leave from ${formatAU(p.leaveFrom.date)}`,detail:null,source:'You told Bear',at:p.leaveFrom.at,expiresAt:exp,sensitivity:'personal'});}
 const form=p.formFacts||{};const fexp=formExpiry(p);
 if(!gone(fexp,now))for(const key of FORM_KEYS){const v=form[key];if(!v)continue;
  out.push({id:`form:${key}`,kind:'form',text:`${FORM_LABEL[key]}: ${v}`,detail:null,source:'You asked Bear to remember it on a form',at:p.formFactsAt||null,expiresAt:fexp,sensitivity:key==='parentName'?'personal':'contact'});}
 for(const f of p.facts||[]){const exp=factExpiry(f);if(gone(exp,now))continue;const d=describeFact(f);
  out.push({id:`fact:${enc(f.key)}:${enc(f.subject||'')}`,kind:'fact',text:`${d.label}: ${d.value}`,detail:f.system?systemById(f.system)?.name||null:null,source:d.from,at:f.at,expiresAt:exp,sensitivity:'everyday'});}
 for(const v of p.loadMap?.providers||[]){const exp=providerExpiry(v);if(gone(exp,now))continue;
  out.push({id:`provider:${enc(v.pattern)}:${enc(v.name)}`,kind:'provider',text:`${v.name}, for ${FOR_KIND[v.pattern]||'jobs'}`,
   detail:v.uses>=2?`You’ve used them ${v.uses} times, so Bear suggests them`:'You’ve used them once',source:'From jobs you finished',at:v.at||null,expiresAt:exp,sensitivity:'everyday'});}
 for(const n of p.eliminationOff||[]){const exp=plus(n.at,KEEP_DAYS.notHeld);if(gone(exp,now))continue;
  out.push({id:`repeat:${enc(n.key)}`,kind:'repeat',text:`${n.title.replace(/^./,c=>c.toUpperCase())} can come round again soon`,detail:'You added another after Bear said it was done, so Bear won’t hold it back again',
   source:'From what you added',at:n.at,expiresAt:exp,sensitivity:'everyday'});}
 return out.sort((a,b)=>(b.at||'').localeCompare(a.at||''));
}

/** The profile change that drops whatever has expired (and starts the clock on form details saved before expiry existed). */
export function expiredPatch(p:Profile,now:Date):{patch:Partial<Profile>;dropped:Record<ContextKind,number>}|null{
 const dropped:Record<ContextKind,number>={person:0,leave:0,form:0,fact:0,provider:0,repeat:0};const patch:Partial<Profile>={};
 const people=p.knownPeople||[];const keep=people.filter(k=>!gone(personExpiry(k),now));
 if(keep.length!==people.length){patch.knownPeople=keep;dropped.person=people.length-keep.length;}
 if(p.leaveFrom?.date&&gone(leaveExpiry(p.leaveFrom),now)){patch.leaveFrom=null;dropped.leave=1;}
 const hasForm=FORM_KEYS.some(k=>p.formFacts?.[k]);
 if(hasForm&&!p.formFactsAt)patch.formFactsAt=now.toISOString();
 else if(hasForm&&gone(formExpiry(p),now)){patch.formFacts={};patch.formFactsAt=null;dropped.form=FORM_KEYS.filter(k=>p.formFacts?.[k]).length;}
 const facts=p.facts||[];const kept=facts.filter(f=>!gone(factExpiry(f),now));
 if(kept.length!==facts.length){patch.facts=kept;dropped.fact=facts.length-kept.length;}
 const offs=p.eliminationOff||[];const offLeft=offs.filter(n=>!gone(plus(n.at,KEEP_DAYS.notHeld),now));
 if(offLeft.length!==offs.length){patch.eliminationOff=offLeft;dropped.repeat=offs.length-offLeft.length;}
 // Who she used: older rows get today as their date (so they're kept two years from now); unused for two years, forgotten.
 const provs=p.loadMap?.providers||[];
 if(provs.length){const stamped=provs.map(v=>v.at?v:{...v,at:now.toISOString()});const left=stamped.filter(v=>!gone(providerExpiry(v),now));
  if(left.length!==provs.length||stamped.some((v,k)=>v!==provs[k])){patch.loadMap={...p.loadMap!,providers:left};dropped.provider=provs.length-left.length;}}
 return Object.keys(patch).length?{patch,dropped}:null;
}

/** The profile as Bear may use it right now: expired context removed (whether or not it has been swept yet). */
export function withoutExpired(p:Profile,now:Date):Profile{const e=expiredPatch(p,now);return e?{...p,...e.patch}:p;}

/** Remove expired context from her stored profile. Counts (never values) go to her behaviour log. Off with BEAR_CONTEXT_EXPIRY=off. */
export async function forgetExpired(store:BearStore,p:Profile,now:Date,env:Record<string,string|undefined>=process.env):Promise<Profile>{
 if(env.BEAR_CONTEXT_EXPIRY==='off')return p;
 const e=expiredPatch(p,now);if(!e)return p;
 const next=await store.update('profiles',p.id,e.patch);
 const n=Object.values(e.dropped).reduce((a,b)=>a+b,0);
 if(n)await recordBehaviour(store,'memory',{event:'context_expired',...e.dropped},now).catch(()=>null);
 return next;
}

/** Forget one item she chose. Returns false when there was nothing with that id. */
export async function forgetContext(store:BearStore,p:Profile,id:string,now:Date):Promise<{ok:boolean;profile:Profile}>{
 const [kind,a='',b='']=id.split(':');const da=decodeURIComponent(a),db=decodeURIComponent(b);let patch:Partial<Profile>|null=null;
 if(kind==='person'){const list=p.knownPeople||[];const keep=list.filter(k=>!(k.role===da&&k.name===db));if(keep.length<list.length)patch={knownPeople:keep};}
 else if(kind==='leave'&&p.leaveFrom)patch={leaveFrom:null};
 else if(kind==='form'&&(FORM_KEYS as readonly string[]).includes(da)&&p.formFacts?.[da as typeof FORM_KEYS[number]]){
  const rest={...p.formFacts};delete rest[da as typeof FORM_KEYS[number]];patch={formFacts:rest,...(FORM_KEYS.some(k=>rest[k])?{}:{formFactsAt:null})};}
 else if(kind==='provider'&&p.loadMap?.providers){const list=p.loadMap.providers;const keep=list.filter(v=>!(v.pattern===da&&v.name===db));if(keep.length<list.length)patch={loadMap:{...p.loadMap,providers:keep}};}
 else if(kind==='repeat'&&p.eliminationOff){const keep=p.eliminationOff.filter(n=>n.key!==da);if(keep.length<p.eliminationOff.length)patch={eliminationOff:keep};}
 else if(kind==='fact'){const list=p.facts||[];const keep=list.filter(f=>!(f.key===da&&(f.subject||'')===db));if(keep.length<list.length)patch={facts:keep};}
 if(!patch)return {ok:false,profile:p};
 const next=await store.update('profiles',p.id,patch);
 await recordBehaviour(store,'memory',{event:'context_forgotten',kind},now).catch(()=>null);
 return {ok:true,profile:next};
}
