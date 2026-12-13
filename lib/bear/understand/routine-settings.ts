// How a routine fits the person's week: which days, what time of day, and (for school-day ones) only in school terms.
// Asked one short question at a time in Bear Brain's Routines list, each one skippable, and changeable any time from the
// routine's edit button. Pure and safe for the browser: the dates come from here, the saving from services/routine-edit.ts.
import type {Repeat} from '../services/when.ts';
import {addDays} from '../domain/dates.ts';
import {ROUTINE_CHIPS} from './routine-chips.ts';
import {rhythmWords} from './rhythm.ts';
import {covered,inTerm,stateFromTimezone,systemFromName,termsOf,STATE_TERMS,type AuState,type SchoolSystem,type Term} from './school-terms.ts';

export type DayPart='morning'|'afternoon'|'evening'|'any';
// The time each part of the day stands for (when a reminder is due). Chosen ones only: a time she typed stays hers.
export const PART_TIME:Record<Exclude<DayPart,'any'>,string>={morning:'08:00',afternoon:'15:00',evening:'19:00'};
export const QUESTION_IDS=['school','state','terms','days','monthDay','part','collect','suburb','binWeek'] as const;
export type QuestionId=typeof QUESTION_IDS[number];
export interface LookupSource{title:string;url:string}
// How a web lookup went: found (with its source), not found, or not tried because Bear's AI is off for her.
export type Looked='found'|'not_found'|'off';
// `name`: her school, so Bear can look up its own term dates; `source` is the page they came from.
export interface SchoolSetting{system:SchoolSystem;state?:AuState|null;terms?:Term[]|null;name?:string|null;source?:LookupSource|null;looked?:Looked|null}
// Bins: the day(s) they're collected (they go out the evening before), and which bins go out which week, from her council's
// own site or from her. `weekA` goes out on the week of `anchor` (a collection day), `weekB` the week after, `weekly` every week.
export interface BinSettings{collect:number[];suburb?:string|null;council?:string|null;weekly?:string[]|null;weekA?:string[]|null;weekB?:string[]|null;
 anchor?:string|null;confirmed?:boolean;source?:LookupSource|null;looked?:Looked|null}
export interface RoutineSettings{key?:string|null;days?:number[]|null;part?:DayPart|null;monthDay?:number|null;school?:SchoolSetting|null;bins?:BinSettings|null;asked?:QuestionId[]}
export interface RoutineTask{title:string;repeat?:Repeat|null;dueAt:string|null;dueTime?:string|null;routineStarter?:string|null;routine?:RoutineSettings|null}

// A routine with a time of day needs her only from a couple of hours before it, on the day: the bins on Monday evening, not all
// of Monday, and not the day before. Without a time, a routine is due all day as before.
export const WINDOW_BEFORE_MIN=120;
export function notYet(t:{repeat?:Repeat|null;dueTime?:string|null},daysLeft:number|null,nowMinute:number):boolean{
 if(!t.repeat||!t.dueTime||daysLeft===null||daysLeft<0)return false;
 if(daysLeft>0)return true;
 const [h,m]=t.dueTime.split(':').map(Number);return Number.isFinite(h)&&nowMinute<h*60+(m||0)-WINDOW_BEFORE_MIN;
}

const DAY_LONG=['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'];
export const DAY_SHORT=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
// Monday first, the way an Australian week is shown.
export const WEEK_ORDER=[1,2,3,4,5,6,0];
export const dow=(iso:string)=>new Date(`${iso.slice(0,10)}T12:00:00Z`).getUTCDay();
const pos=(d:number)=>(d+6)%7;
const lastDay=(y:number,m:number)=>new Date(Date.UTC(y,m,0)).getUTCDate();
const iso=(y:number,m:number,d:number)=>`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`;
const ord=(n:number)=>`${n}${n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th'}`;

export function routineKey(t:Pick<RoutineTask,'title'|'routineStarter'|'routine'>):string|null{
 return t.routine?.key||t.routineStarter||ROUTINE_CHIPS.find(c=>c.match.test(t.title))?.key||null;
}
// A routine tapped in onboarding ("Kids’ sport", "Pay the bills") that she hasn't said anything about yet: no date, so it's
// only a name. It isn't shown as a routine or a task until she tells Bear when it happens; Bear Brain invites her to.
// (Notes she added don't make it one: Bear still doesn't know when it comes round.)
export function blankStarter(t:Pick<RoutineTask,'repeat'|'dueAt'|'routineStarter'>&{items?:unknown[]|null;itemCount?:number}):boolean{
 return !!t.routineStarter&&!!t.repeat&&!t.dueAt&&!t.items?.length&&!t.itemCount;
}
// A routine that only happens on school days (school lunches, the school run).
export function schoolish(t:RoutineTask):boolean{
 if(!t.repeat||!['day','weekday','week'].includes(t.repeat))return false;
 return routineKey(t)==='lunches'||/\b(?:school|lunch(?:es|box(?:es)?)?|uniforms?|school run|drop ?off|pick ?up)\b/i.test(t.title);
}
// The terms a routine follows, or null for none (every weekday, or no school setting).
export function termsFor(r:RoutineSettings|null|undefined):Term[]|null{
 const s=r?.school;if(!s||s.system==='every')return null;
 if(s.terms?.length)return s.terms;
 const held=s.system==='independent'?[]:termsOf(s.state);
 return held.length?held:null;
}

// The step from one occurrence to the next, before school holidays are skipped.
function step(d:string,repeat:Repeat,r:RoutineSettings|null|undefined):string{
 const days=r?.days?.length?r.days:null;
 if(days&&['day','weekday','week'].includes(repeat)){let x=addDays(d,1);for(let i=0;i<7&&!days.includes(dow(x));i++)x=addDays(x,1);return x;}
 if(days&&repeat==='fortnight'){let x=addDays(d,1);for(let i=0;i<7&&!days.includes(dow(x));i++)x=addDays(x,1);return pos(dow(x))<=pos(dow(d))?addDays(x,7):x;}
 if(repeat==='month'&&r?.monthDay){
  const [y,m,day]=d.slice(0,10).split('-').map(Number);const here=Math.min(r.monthDay,lastDay(y,m));
  if(here>day)return iso(y,m,here);
  const ny=m===12?y+1:y,nm=m===12?1:m+1;return iso(ny,nm,Math.min(r.monthDay,lastDay(ny,nm)));
 }
 switch(repeat){
  case 'day':return addDays(d,1);
  case 'weekday':{let x=addDays(d,1);while([0,6].includes(dow(x)))x=addDays(x,1);return x;}
  case 'week':return addDays(d,7);
  case 'fortnight':return addDays(d,14);
  case 'month':{const [y,m,day]=d.slice(0,10).split('-').map(Number);const ny=m===12?y+1:y,nm=m===12?1:m+1;return iso(ny,nm,Math.min(day,lastDay(ny,nm)));}
  case 'year':{const [y,m,day]=d.slice(0,10).split('-').map(Number);return iso(y+1,m,Math.min(day,lastDay(y+1,m)));}
 }
}
const skipHolidays=(d:string,repeat:Repeat,r:RoutineSettings|null|undefined)=>{
 const terms=termsFor(r);if(!terms)return d;
 // Past the last term held, Bear can't tell a holiday from a school day, so it carries on as before.
 for(let i=0;i<400&&covered(terms,d)&&!inTerm(terms,d);i++)d=step(d,repeat,r);
 return d;
};

/** The occurrence after `from`: on her chosen days, on her day of the month, and only in school terms where she asked. */
export function nextOccurrence(from:string,repeat:Repeat,r?:RoutineSettings|null):string{
 return skipHolidays(step(from.slice(0,10),repeat,r),repeat,r);
}
/** The first occurrence from today on, once she has said when (or the date it already had, when nothing she said moves it). */
export function firstOccurrence(today:string,repeat:Repeat,r:RoutineSettings|null|undefined,current:string|null):string|null{
 const days=r?.days?.length?r.days:null;let d:string|null=null;
 if(days&&['day','weekday','week','fortnight'].includes(repeat)){d=today;while(!days.includes(dow(d)))d=addDays(d,1);}
 else if(repeat==='month'&&r?.monthDay){d=step(addDays(today,-1),'month',r);}
 else if((termsFor(r)||r?.school)&&['day','weekday'].includes(repeat)){d=repeat==='weekday'&&[0,6].includes(dow(today))?step(today,'weekday',r):today;}
 else d=current&&current>=today?current:current?nextAfterToday(current,today,repeat,r):null;
 return d?skipHolidays(d,repeat,r):null;
}
function nextAfterToday(from:string,today:string,repeat:Repeat,r:RoutineSettings|null|undefined){let d=from;for(let i=0;i<400&&d<today;i++)d=step(d,repeat,r);return d;}

function daysWords(days:number[],repeat:Repeat):string{
 const ds=[...new Set(days)].sort((a,b)=>pos(a)-pos(b));
 if(ds.length===7)return 'Every day';
 if(ds.length===5&&ds.every(d=>d>=1&&d<=5))return repeat==='fortnight'?'Every other week, weekdays':'Weekdays';
 if(ds.length===1)return repeat==='fortnight'?`Every other ${DAY_LONG[ds[0]].slice(0,-1)}`:DAY_LONG[ds[0]];
 const names=ds.map(d=>DAY_SHORT[d]);const list=`${names.slice(0,-1).join(', ')} & ${names[names.length-1]}`;
 return repeat==='fortnight'?`Every other week: ${list}`:list;
}
const PART_WORDS:Record<Exclude<DayPart,'any'>,string>={morning:'mornings',afternoon:'afternoons',evening:'evenings'};
function schoolWords(s:SchoolSetting):string|null{
 if(s.system==='every')return null;
 if(s.terms?.length)return 'your school’s terms';
 if(s.system==='independent')return 'add your school’s term dates';
 if(!s.state)return 'school terms';
 if(!STATE_TERMS[s.state])return `add your term dates`;
 return s.system==='catholic'?`${s.state} terms, check your school’s`:`${s.state} state school terms`;
}
// ---------- bins ----------
/** The collection day after a put-out day (the bins go out the evening before). */
export function collectionAfter(putOut:string,b:BinSettings):string{
 let d=addDays(putOut.slice(0,10),1);for(let i=0;i<7&&b.collect.length&&!b.collect.includes(dow(d));i++)d=addDays(d,1);return d;
}
const weeksApart=(a:string,b:string)=>Math.round((Date.parse(`${b}T12:00:00Z`)-Date.parse(`${a}T12:00:00Z`))/(7*86400000));
/** Which bins go out for a collection day, or null when Bear doesn't know the weeks yet. */
export function binsFor(b:BinSettings|null|undefined,collection:string):string[]|null{
 if(!b)return null;const weekly=b.weekly||[];
 if(!b.weekA?.length&&!b.weekB?.length)return weekly.length&&b.confirmed?weekly:null;
 if(!b.anchor)return null;
 const alt=weeksApart(b.anchor,collection)%2===0?b.weekA||[]:b.weekB||[];
 return [...weekly,...alt];
}
const joinBins=(l:string[])=>l.length<2?l.join(''):`${l.slice(0,-1).join(', ')} + ${l[l.length-1]}`;
/** "Red general waste + Yellow recycling" for this put-out day, or null when the weeks aren't known. */
export function binsLine(t:Pick<RoutineTask,'dueAt'|'routine'>):string|null{
 const b=t.routine?.bins;if(!b||!t.dueAt)return null;const l=binsFor(b,collectionAfter(t.dueAt,b));
 return l?.length?joinBins(l):null;
}
/** The day before each collection day: when the bins go out. */
export const putOutDays=(collect:number[])=>[...new Set(collect.map(d=>(d+6)%7))].sort();

/** How a routine reads in the list: "Mon & Thu · mornings", "School days · QLD state school terms", "The 15th of each month". */
export function routineWords(t:RoutineTask):string{
 const r=t.routine||null;const repeat=t.repeat||'week';
 let base=r?.days?.length?daysWords(r.days,repeat):repeat==='month'&&r?.monthDay?`The ${ord(r.monthDay)} of each month`:rhythmWords(repeat,t.dueAt);
 const school=r?.school?schoolWords(r.school):null;
 if(school)base=`${r?.days?.length?base:'School days'} · ${school}`;
 const part=r?.part&&r.part!=='any'?PART_WORDS[r.part]:null;
 const pickUp=r?.bins?.collect?.length?` · for ${[...r.bins.collect].sort((a,b)=>pos(a)-pos(b)).map(d=>DAY_SHORT[d]).join(' & ')} pick-up`:'';
 return (part?`${base} · ${part}`:base)+pickUp;
}

export interface RoutineQuestion{id:QuestionId;text:string;multi?:boolean;suggest?:string|null;options?:{value:string;label:string}[];
 /** Days: the bins' collection day(s), saved as `collect` (they go out the evening before). */collect?:boolean;
 /** A typed answer (a school or a suburb), with Bear's guess filled in. */input?:{label:string;value:string|null;placeholder:string}}
const DAY_ASK:Record<string,{text:string;multi:boolean}>={
 bins:{text:'Which day are the bins collected?',multi:true},meals:{text:'Which day do you plan the week’s meals?',multi:false},
 laundry:{text:'Which days do you do the washing?',multi:true},sport:{text:'Which days is sport?',multi:true},
 restock:{text:'Which day do you do the grocery shopping?',multi:true},cleaning:{text:'Which days do you clean?',multi:true},
};
const PART_ASK:Record<string,string>={laundry:'When do you usually do the washing?',lunches:'When do you make the lunches?',bins:'When do the bins usually go out?',
 meals:'When do you plan the meals?',restock:'When do you usually shop?',cleaning:'When do you usually clean?',bills:'When do you like to pay bills?',sport:'When is sport, usually?'};

/** The one thing worth asking about this routine next, or null when Bear knows enough (or she skipped the rest). */
export function routineQuestion(t:RoutineTask,ctx:{timeZone?:string|null;schools?:string[];today?:string}={}):RoutineQuestion|null{
 if(!t.repeat)return null;
 const r=t.routine||{};const asked=new Set(r.asked||[]);const key=routineKey(t);
 if(schoolish(t)&&!r.school&&!asked.has('school')){
  const guess=(ctx.schools||[]).map(systemFromName).find(Boolean)||null;
  return {id:'school',text:key==='lunches'?'Only on school days, not in the holidays?':`Only on school days for “${t.title}”?`,suggest:guess,options:[
   {value:'state',label:'State school terms'},{value:'catholic',label:'Catholic school'},{value:'independent',label:'Independent school'},{value:'every',label:'Every weekday'}]};
 }
 if(r.school&&['state','catholic'].includes(r.school.system)&&!r.school.state&&!asked.has('state'))
  return {id:'state',text:'Which state is the school in?',suggest:stateFromTimezone(ctx.timeZone),options:['QLD','NSW','VIC','WA','TAS','SA','ACT','NT'].map(s=>({value:s,label:s}))};
 // Her school's own term dates: she names the school and Bear looks them up (or, if it can't, she adds them herself).
 if(r.school&&r.school.system!=='every'&&!termsFor(r)&&!asked.has('terms'))
  return {id:'terms',text:r.school.looked==='off'?'Bear can only look up term dates with AI switched on. Add your school’s dates and Bear will skip the holidays.'
   :r.school.looked&&r.school.name?`Bear couldn’t find term dates for ${r.school.name} online. Add them yourself and Bear will skip the holidays.`
   :'Which school? Bear will look up its term dates and skip the holidays.',
   input:{label:'School',value:r.school.name||(ctx.schools||[])[0]||null,placeholder:'For example, Ashgrove State School'}};
 // Bins: the collection day, not the put-out day. They go out the evening before.
 const binsKey=key==='bins'&&(t.repeat==='week'||t.repeat==='fortnight');
 // Asked even when she gave the put-out day before (the older question), so Bear can check the right week's bins.
 if(binsKey&&!r.bins?.collect?.length&&!asked.has('collect')&&!(asked.has('days')&&!r.days?.length))
  return {id:'collect',text:DAY_ASK.bins.text,multi:true,collect:true,suggest:r.days?.length?r.days.map(d=>(d+1)%7).join(','):t.dueAt?String((dow(t.dueAt)+1)%7):null};
 if((t.repeat==='week'||t.repeat==='fortnight')&&!r.days?.length&&!t.dueAt&&!asked.has('days')){
  const a=key?DAY_ASK[key]:null;return {id:'days',text:a?.text||`Which day${t.repeat==='fortnight'?'':'s'} for “${t.title}”?`,multi:a?.multi??true};
 }
 const b=r.bins;
 if(binsKey&&b?.collect?.length&&!b.suburb&&!asked.has('suburb'))
  return {id:'suburb',text:'Which suburb? Bear will check your council’s bin weeks: recycling or green waste.',input:{label:'Suburb',value:null,placeholder:'For example, Marrickville NSW'}};
 if(binsKey&&b?.collect?.length&&b.suburb&&!b.confirmed&&!asked.has('binWeek')){
  const next=t.dueAt?collectionAfter(t.dueAt,b):null;const when=next?`${DAY_SHORT[dow(next)]} ${Number(next.slice(8,10))}`:'next collection';
  if(next&&b.anchor&&b.weekA?.length&&b.weekB?.length){
   const onA=weeksApart(b.anchor,next)%2===0;const [now,other]=onA?[b.weekA,b.weekB]:[b.weekB,b.weekA];
   return {id:'binWeek',text:`${b.council?b.council+': ':''}${joinBins(b.weekA)} and ${joinBins(b.weekB)} take turns. On ${when}: ${joinBins([...(b.weekly||[]),...now])}. Right for your street?`,
    options:[{value:'yes',label:'Yes'},{value:'swap',label:`No, it’s ${joinBins(other)}`}]};
  }
  return {id:'binWeek',text:`${b.looked==='off'?'Bear can only check the council’s bin weeks with AI switched on.':b.looked==='found'?`${b.council||'The council'} alternates the bins, but Bear couldn’t tell which week your street is on.`:b.looked==='not_found'?`Bear couldn’t find ${b.suburb}’s bin weeks on the council’s own site.`:''} Which bin goes out on ${when}, with the red one?`.trim(),
   options:[{value:'recycling',label:'Yellow recycling'},{value:'green',label:'Green garden waste'},{value:'none',label:'Just the red one, every week'}]};
 }
 if(t.repeat==='month'&&!r.monthDay&&!t.dueAt&&!asked.has('monthDay'))return {id:'monthDay',text:key==='bills'?'Which day of the month do the bills go out?':`Which day of the month for “${t.title}”?`};
 if(!r.part&&!t.dueTime&&!asked.has('part')&&!r.bins?.collect?.length)return {id:'part',text:(key&&PART_ASK[key])||`What time of day suits “${t.title}”?`,options:[
  {value:'morning',label:'Morning'},{value:'afternoon',label:'Afternoon'},{value:'evening',label:'Evening'},{value:'any',label:'Any time'}]};
 return null;
}
