// Bear Rhythm, from what she has already done: which responsibilities keep coming round (recurrence), and which tend to be
// done on the same occasion (routines). Read only from finished jobs; nothing is added or scheduled from here.
//
// Occurrences: one per responsibility per local day. A duplicate entry, a re-tick or edits on the same day count once.
// Recurrence (detectRecurrences): three or more distinct days (RHYTHM.minOccurrences). The median gap and the median absolute
//   deviation (MAD) of the gaps say how steady it is: steady if MAD ≤ max(1 day, 25% of the median). A responsibility can
//   recur without a steady gap (irregular: no next date is guessed). Day-of-week and time-of-day are only reported when 70%+
//   of occurrences agree. Months are kept for seasonal ones.
// Routines (discoverRoutines): days are "baskets" of what was done that day. For two responsibilities a and b over N active
//   days: support = days with both / N, confidence(a→b) = days with both / days with a, lift = support / (P(a)·P(b)).
//   A routine needs an anchor done with something else on 3+ distinct days, lift > 1 (so two everyday things aren't paired
//   just because both happen daily), and members split by how often they join the anchor:
//   core ≥ 80%, usual 50–80%, sometimes (conditional) < 50% but on 2+ of the anchor's days and mostly only then.
//   Completion times don't prove things were done together, so routines are worded as "often on Saturday mornings".
// Pure: times are read in her own time zone (daylight saving included, through Intl).
import {matchTask} from './match.ts';
import {patternById,isErrand} from './library.ts';
import {todayISO,daysBetween,addDays} from '../domain/dates.ts';

export const RHYTHM={minOccurrences:3,steadyShare:.25,dayAgree:.7,routineMinDays:3,coreShare:.8,usualShare:.5,conditionalMinDays:2,minLift:1.05,everydayShare:.8,maxLookbackDays:400};

export interface DoneInput{taskId:string;title:string;at:string;listId?:string|null;repeat?:string|null;isDemo?:boolean}
export interface Occurrence{key:string;patternId:string|null;title:string;day:string;weekday:number;window:Window;taskIds:string[]}
export type Window='morning'|'afternoon'|'evening';
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();

function localParts(at:string,tz:string){
 const d=new Date(at);const day=todayISO(tz,d);
 const h=Number(new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',hourCycle:'h23'}).format(d));
 const weekday=new Date(`${day}T12:00:00Z`).getUTCDay();
 return {day,weekday,window:(h<12?'morning':h<17?'afternoon':'evening') as Window};
}
/** One occurrence per responsibility per day. Jobs Bear can't place are keyed by their own words (so they still count). */
export function occurrencesFrom(done:DoneInput[],tz:string,confirmed:Record<string,string>={}):Occurrence[]{
 const map=new Map<string,Occurrence>();
 for(const d of done){if(d.isDemo)continue;
  const m=matchTask(d.title,confirmed);const key=m?m.pattern.id:'t:'+norm(d.title);if(key.length<4)continue;
  const lp=localParts(d.at,tz);const k=key+'|'+lp.day;const o=map.get(k);
  if(o){o.taskIds.push(d.taskId);continue;}
  map.set(k,{key,patternId:m?.pattern.id||null,title:d.title,day:lp.day,weekday:lp.weekday,window:lp.window,taskIds:[d.taskId]});
 }
 return [...map.values()].sort((a,b)=>a.day.localeCompare(b.day));
}

const median=(a:number[])=>{if(!a.length)return 0;const b=[...a].sort((x,y)=>x-y);const m=Math.floor(b.length/2);return b.length%2?b[m]:(b[m-1]+b[m])/2;};
const modal=<T,>(xs:T[])=>{const c=new Map<T,number>();for(const x of xs)c.set(x,(c.get(x)||0)+1);let best:T|null=null,n=0;for(const [k,v] of c)if(v>n){best=k;n=v;}return {value:best,share:xs.length?n/xs.length:0};};

export interface Recurrence{key:string;patternId:string|null;title:string;count:number;medianDays:number|null;mad:number|null;steady:boolean;
 weekday:number|null;window:Window|null;months:number[];last:string;next:string|null}
export function detectRecurrences(occ:Occurrence[],opts:{min?:number}={}):Recurrence[]{
 const min=opts.min??RHYTHM.minOccurrences;const by=new Map<string,Occurrence[]>();
 for(const o of occ){const a=by.get(o.key)||[];a.push(o);by.set(o.key,a);}
 const out:Recurrence[]=[];
 for(const [key,list] of by){
  if(list.length<min)continue;const days=list.map(o=>o.day).sort();
  const gaps=days.slice(1).map((d,i)=>daysBetween(days[i],d)??0).filter(g=>g>0);
  const med=gaps.length?median(gaps):null;const mad=med!==null?median(gaps.map(g=>Math.abs(g-med))):null;
  const steady=med!==null&&med>0&&mad!==null&&mad<=Math.max(1,med*RHYTHM.steadyShare);
  const wd=modal(list.map(o=>o.weekday));const win=modal(list.map(o=>o.window));
  const last=days[days.length-1];
  out.push({key,patternId:list[0].patternId,title:list[list.length-1].title,count:list.length,medianDays:med,mad,steady,
   weekday:wd.share>=RHYTHM.dayAgree?wd.value:null,window:win.share>=RHYTHM.dayAgree?win.value:null,
   months:[...new Set(days.map(d=>Number(d.slice(5,7))))].sort((a,b)=>a-b),last,next:steady&&med?addDays(last,Math.round(med)):null});
 }
 return out.sort((a,b)=>b.count-a.count);
}

export interface RoutineCandidate{key:string;name:string;anchor:string;weekday:number|null;window:Window|null;context:string|null;
 core:string[];usual:string[];conditional:string[];prep:string[];days:number;dates:string[];last:string;support:number;confidence:Record<string,number>;lift:Record<string,number>}
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
export function discoverRoutines(occ:Occurrence[]):RoutineCandidate[]{
 const known=occ.filter(o=>o.patternId);if(!known.length)return [];
 const baskets=new Map<string,{ids:Set<string>;weekday:number;windows:Window[]}>();
 for(const o of known){const b=baskets.get(o.day)||{ids:new Set(),weekday:o.weekday,windows:[]};b.ids.add(o.patternId!);b.windows.push(o.window);baskets.set(o.day,b);}
 const N=baskets.size;const freq=new Map<string,number>();
 for(const b of baskets.values())for(const id of b.ids)freq.set(id,(freq.get(id)||0)+1);
 // Everyday things (done on most active days, or daily by nature) go with everything: they're never routine members.
 // Measured against calendar days, not the days she used Bear: someone who only ticks things off on Saturdays still has a
 // Saturday routine.
 const span=Math.max(1,(daysBetween(known[0].day,known[known.length-1].day)??0)+1);
 const everyday=(id:string)=>(freq.get(id)||0)/span>=RHYTHM.everydayShare/2&&(freq.get(id)||0)>=5||patternById(id)?.days===1;
 const both=(a:string,b:string)=>{let n=0;for(const x of baskets.values())if(x.ids.has(a)&&x.ids.has(b))n++;return n;};
 const out:RoutineCandidate[]=[];const used=new Set<string>();
 const anchors=[...freq.keys()].filter(id=>!everyday(id)&&(freq.get(id)||0)>=RHYTHM.routineMinDays).sort((a,b)=>(freq.get(b)||0)-(freq.get(a)||0));
 for(const a of anchors){
  if(used.has(a))continue;const na=freq.get(a)!;
  const days=[...baskets.entries()].filter(([,b])=>b.ids.has(a)&&b.ids.size>1);
  if(days.length<RHYTHM.routineMinDays)continue;
  const others=[...new Set(days.flatMap(([,b])=>[...b.ids]))].filter(x=>x!==a&&!everyday(x)&&!used.has(x));
  const core=[a],usual:string[]=[],conditional:string[]=[];const confidence:Record<string,number>={},lift:Record<string,number>={};
  for(const x of others){
   const nab=both(a,x),nx=freq.get(x)!;const conf=nab/na;const back=nab/nx;const l=(nab/N)/((na/N)*(nx/N));
   if(l<RHYTHM.minLift&&N>na)continue;
   // Together both ways: most of the anchor's days have it AND most of its days have the anchor. One-way overlap is chance
   // in a busy household (something done most days is on most anchor days too).
   const mutual=Math.min(conf,back);
   confidence[x]=+conf.toFixed(2);lift[x]=+l.toFixed(2);
   if(nab>=RHYTHM.routineMinDays&&mutual>=RHYTHM.coreShare)core.push(x);
   else if(nab>=RHYTHM.routineMinDays&&mutual>=RHYTHM.usualShare)usual.push(x);
   else if(nab>=RHYTHM.conditionalMinDays&&back>=.6)conditional.push(x);
  }
  // A routine is more than one thing: something done with the anchor on 3+ days.
  if(core.length+usual.length<2)continue;
  const sharedDays=days.filter(([,b])=>[...core.slice(1),...usual].some(x=>b.ids.has(x))).length;
  if(sharedDays<RHYTHM.routineMinDays)continue;
  const wd=modal(days.map(([,b])=>b.weekday));const win=modal(days.flatMap(([,b])=>b.windows));
  const members=[...core,...usual,...conditional].map(id=>patternById(id)!).filter(Boolean);
  const errands=members.filter(isErrand).length>members.length/2;
  const ctx=modal(members.map(p=>p.context)).value;
  const weekday=wd.share>=RHYTHM.dayAgree?wd.value:null;const window=win.share>=RHYTHM.dayAgree?win.value:null;
  const what=errands?'errands':patternById(a)!.routine.replace(/^(?:weekly|school) /,'');
  const name=[weekday!==null?DAYS[weekday]:null,window,what].filter(Boolean).join(' ').replace(/^./,c=>c.toUpperCase());
  for(const id of [...core,...usual])used.add(id);
  const dates=days.map(([d])=>d).sort();
  const prep=prepBefore(known,dates,new Set([...core,...usual,...conditional]));
  out.push({key:[...core].sort().join('+')+'@'+(weekday??'any'),name,anchor:a,weekday,window,context:errands?'errands':ctx,core,usual,conditional,prep,days:sharedDays,dates,last:dates[dates.length-1],
   support:+(sharedDays/N).toFixed(2),confidence,lift});
 }
 return out.sort((a,b)=>b.days-a.days);
}

// Preparation: a preparatory job (meal plan, check the fridge) done 0–2 days before the routine's days, on half or more of
// them and at least 3 times. Shown as "usually before it"; never turned into a checklist.
function prepBefore(occ:Occurrence[],dates:string[],members:Set<string>):string[]{
 const n=new Map<string,Set<string>>();
 for(const o of occ){if(!o.patternId||members.has(o.patternId))continue;const p=patternById(o.patternId);if(!p||(p.primary!=='preparatory'&&!p.secondary.includes('preparatory')))continue;
  for(const d of dates){const g=daysBetween(o.day,d);if(g!==null&&g>=1&&g<=2){const s=n.get(o.patternId)||new Set();s.add(d);n.set(o.patternId,s);}}}
 return [...n.entries()].filter(([,s])=>s.size>=Math.max(3,Math.ceil(dates.length/2))).map(([id])=>id);
}

/** The next day a routine's opportunity comes round (its weekday), from today. */
export function nextOpportunity(weekday:number|null,today:string):string|null{
 if(weekday===null)return null;const d=new Date(`${today}T12:00:00Z`).getUTCDay();return addDays(today,(weekday-d+7)%7);
}
