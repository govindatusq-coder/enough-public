// What Bear remembers about her life, as one list she can read and prune, and how long each kind is kept.
// The facts still live where they always have (the profile's knownPeople, leaveFrom, formFacts and facts); this is the
// one view over them, the expiry rules, and the one way to forget a single item. Nothing is sent anywhere.
//
// How long things are kept (from the last time she said or confirmed them):
//  - people she named (Gavin, her manager): a year; from her calendar: 90 days
//  - her leave: until 30 days after it starts
//  - contact details she let forms reuse: a year
//  - what Bear learned for a system: kept while she confirmed it; a year if seen in what she added; 180 days if a guess
//  - finished jobs, read back for "last time" details: two years (they're her own jobs; this only limits the look-back)
import type {Profile} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {formatAU} from '../domain/dates.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {fill,systemById} from '../systems/catalogue.ts';
import type {Fact} from '../systems/types.ts';

export const KEEP_DAYS={person:365,personCalendar:90,leaveAfter:30,form:365,factObserved:365,factGuess:180,history:730} as const;

export type ContextKind='person'|'leave'|'form'|'fact';
export type Sensitivity='everyday'|'personal'|'contact';
export interface ContextItem{id:string;kind:ContextKind;text:string;detail:string|null;source:string;at:string|null;expiresAt:string|null;sensitivity:Sensitivity}

const DAY=864e5;
const plus=(iso:string,days:number)=>{const t=Date.parse(iso);return Number.isFinite(t)?new Date(t+days*DAY).toISOString():null;};
const FORM_LABEL:Record<string,string>={parentName:'Your name, for forms',phone:'Your phone number, for forms',email:'Your email, for forms',address:'Your address, for forms'};
const FORM_KEYS=['parentName','phone','email','address'] as const;
const enc=encodeURIComponent;

/** The label and value a system fact is shown with (shared with the Proactive Help settings). */
export function describeFact(f:Fact):{label:string;value:string;from:string}{
 const q=f.system?systemById(f.system)?.ask.find(x=>x.fact===f.key):null;
 return {label:q?fill(q.text,{person:f.subject,activity:f.subject,day:null}).replace(/\?$/,''):f.key.replace(/_/g,' '),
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
 return out.sort((a,b)=>(b.at||'').localeCompare(a.at||''));
}

/** The profile change that drops whatever has expired (and starts the clock on form details saved before expiry existed). */
export function expiredPatch(p:Profile,now:Date):{patch:Partial<Profile>;dropped:Record<ContextKind,number>}|null{
 const dropped:Record<ContextKind,number>={person:0,leave:0,form:0,fact:0};const patch:Partial<Profile>={};
 const people=p.knownPeople||[];const keep=people.filter(k=>!gone(personExpiry(k),now));
 if(keep.length!==people.length){patch.knownPeople=keep;dropped.person=people.length-keep.length;}
 if(p.leaveFrom?.date&&gone(leaveExpiry(p.leaveFrom),now)){patch.leaveFrom=null;dropped.leave=1;}
 const hasForm=FORM_KEYS.some(k=>p.formFacts?.[k]);
 if(hasForm&&!p.formFactsAt)patch.formFactsAt=now.toISOString();
 else if(hasForm&&gone(formExpiry(p),now)){patch.formFacts={};patch.formFactsAt=null;dropped.form=FORM_KEYS.filter(k=>p.formFacts?.[k]).length;}
 const facts=p.facts||[];const kept=facts.filter(f=>!gone(factExpiry(f),now));
 if(kept.length!==facts.length){patch.facts=kept;dropped.fact=facts.length-kept.length;}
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
 else if(kind==='fact'){const list=p.facts||[];const keep=list.filter(f=>!(f.key===da&&(f.subject||'')===db));if(keep.length<list.length)patch={facts:keep};}
 if(!patch)return {ok:false,profile:p};
 const next=await store.update('profiles',p.id,patch);
 await recordBehaviour(store,'memory',{event:'context_forgotten',kind},now).catch(()=>null);
 return {ok:true,profile:next};
}
