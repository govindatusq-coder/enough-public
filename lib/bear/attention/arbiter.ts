// One rule for what is worth her attention, used by every place Bear can interrupt her: the phone (iPhone and browser
// notifications, including pushes when someone answers her share) and the top of Drop Bear. Before this, each had its own limit (two a day on the iPhone, three plus any
// number of urgent ones in the browser, and no limit at all on Home), so one busy day could stack up from every side.
//
// The rule, everywhere:
//  - a time she chose herself is hers: it always goes and never uses up Bear's allowance;
//  - one thing per job: the most important of what's about the same job is shown, the rest waits behind it;
//  - most important first: something that could go wrong without her (a message that may not have gone, time running
//    short on a reply), then what's due within a day, then the notes she set a time for, other reminders, what people
//    said back, and last Bear's own check-ins and ideas;
//  - a small allowance: on the phone, two a day, plus a third only for something due within a day; at the top of Drop
//    Bear, three at once. On a hard day (she said chaos or wiped out) only what matters today is put in front of her.
// Nothing is thrown away: what waits stays in the app (behind "more" at the top of Drop Bear, and on each job's page).
// Pure: no store, no network.
import {todayISO} from '../domain/dates.ts';

export const ATTENTION={pushPerDay:2,urgentExtra:1,home:3} as const;

// Lower is more important.
export type AttentionKind='own'|'reconcile'|'escalate'|'due'|'reply'|'waiting'|'checkin'|'chase'|'brief'|'help';
// The weekly and today notes come at times she picked, so they go ahead of Bear's other reminders on the same day.
const ORDER:Record<AttentionKind,number>={own:0,reconcile:1,escalate:2,brief:3,due:4,reply:5,waiting:6,checkin:7,chase:8,help:9};
// Worth showing even on a hard day: it could go wrong without her, or it's someone answering her.
const MATTERS_TODAY=new Set<AttentionKind>(['own','reconcile','escalate','reply']);

export interface Candidate{id:string;kind:AttentionKind;taskId:string|null;essential:boolean}
export type HeldReason='same_job'|'over_allowance'|'hard_day';
export interface Arbitration<T extends Candidate>{show:T[];later:{item:T;why:HeldReason}[]}

export const rankOf=(c:Candidate)=>(c.kind==='own'?-2:c.essential?-1:0)*100+ORDER[c.kind];
const sorted=<T extends Candidate>(cs:T[])=>[...cs].sort((a,b)=>rankOf(a)-rankOf(b));

/** The top of Drop Bear: the few things worth her attention now, one per job, most important first. */
export function arbitrateHome<T extends Candidate>(cands:T[],o:{hardDay?:boolean;max?:number}={}):Arbitration<T>{
 const max=o.max??ATTENTION.home;const show:T[]=[];const later:{item:T;why:HeldReason}[]=[];const jobs=new Set<string>();
 for(const c of sorted(cands)){
  if(c.taskId&&jobs.has(c.taskId)){later.push({item:c,why:'same_job'});continue;}
  if(o.hardDay&&!c.essential&&!MATTERS_TODAY.has(c.kind)){later.push({item:c,why:'hard_day'});continue;}
  if(show.length>=max&&c.kind!=='own'){later.push({item:c,why:'over_allowance'});continue;}
  show.push(c);if(c.taskId)jobs.add(c.taskId);
 }
 return {show,later};
}

/** One day's phone notifications: hers always; then two of Bear's, or three when something is due within a day; one per job. */
export function arbitrateDay<T extends Candidate>(cands:T[],o:{cap?:number;onlyOne?:boolean}={}):Arbitration<T>{
 const cap=o.cap??ATTENTION.pushPerDay;const list=sorted(cands);const show:T[]=[];const later:{item:T;why:HeldReason}[]=[];const jobs=new Set<string>();
 for(const c of list.filter(x=>x.kind==='own')){show.push(c);if(c.taskId)jobs.add(c.taskId);}
 const urgent=!o.onlyOne&&list.some(c=>c.kind!=='own'&&c.essential);let n=0,optional=0;
 for(const c of list){if(c.kind==='own')continue;
  if(c.taskId&&jobs.has(c.taskId)){later.push({item:c,why:'same_job'});continue;}
  const full=o.onlyOne?n>=1:c.essential?n>=cap+ATTENTION.urgentExtra:optional>=cap||n>=cap+(urgent?ATTENTION.urgentExtra:0);
  if(full){later.push({item:c,why:'over_allowance'});continue;}
  show.push(c);n++;if(!c.essential)optional++;if(c.taskId)jobs.add(c.taskId);
 }
 return {show,later};
}

/** Group by her local day, then apply the day's rule to each. */
export function arbitrateDays<T extends Candidate&{at:string}>(cands:T[],tz:string,o:{cap?:number;onlyOne?:boolean}={}):T[]{
 const byDay=new Map<string,T[]>();for(const c of cands){const d=todayISO(tz,new Date(c.at));(byDay.get(d)||byDay.set(d,[]).get(d)!).push(c);}
 const keep=new Set<T>();for(const list of byDay.values())for(const c of arbitrateDay(list,o).show)keep.add(c);
 return cands.filter(c=>keep.has(c));
}

/** Something arriving now, outside Bear's plan (someone answering her share): may it go to her phone, given how many phone
 *  notifications she has already had today? Hers always; something urgent up to the urgent allowance; anything else up to two. */
export function mayPushNow(c:Pick<Candidate,'kind'|'essential'>,sentToday:number,o:{cap?:number}={}):boolean{
 const cap=o.cap??ATTENTION.pushPerDay;
 return c.kind==='own'||sentToday<(c.essential?cap+ATTENTION.urgentExtra:cap);
}

/** The top of Drop Bear from its two sources: reminders that are due and notices (watchers, Share Bear, shared jobs). */
export function homeAttention<D extends {taskId:string;essential:boolean},N extends {taskId?:string;kind:AttentionKind;essential:boolean}>(due:D[],notices:N[],o:{hardDay?:boolean}={}){
 const cands=[...due.map((d,i)=>({id:`d${i}`,kind:'due' as AttentionKind,taskId:d.taskId,essential:d.essential,d})),...notices.map((n,i)=>({id:`n${i}`,kind:n.kind,taskId:n.taskId||null,essential:n.essential,n}))];
 const {show,later}=arbitrateHome(cands,o);
 const split=(xs:typeof cands)=>({due:xs.flatMap(x=>'d' in x?[x.d]:[]),notices:xs.flatMap(x=>'n' in x?[x.n]:[])});
 return {...split(show),later:split(later.map(l=>l.item))};
}
