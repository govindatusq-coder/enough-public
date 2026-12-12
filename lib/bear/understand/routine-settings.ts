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
export const QUESTION_IDS=['school','state','terms','days','monthDay','part'] as const;
export type QuestionId=typeof QUESTION_IDS[number];
export interface SchoolSetting{system:SchoolSystem;state?:AuState|null;terms?:Term[]|null}
export interface RoutineSettings{key?:string|null;days?:number[]|null;part?:DayPart|null;monthDay?:number|null;school?:SchoolSetting|null;asked?:QuestionId[]}
export interface RoutineTask{title:string;repeat?:Repeat|null;dueAt:string|null;dueTime?:string|null;routineStarter?:string|null;routine?:RoutineSettings|null}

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
 else if(termsFor(r)&&['day','weekday'].includes(repeat)){d=repeat==='weekday'&&[0,6].includes(dow(today))?step(today,'weekday',r):today;}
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
/** How a routine reads in the list: "Mon & Thu · mornings", "School days · QLD state school terms", "The 15th of each month". */
export function routineWords(t:RoutineTask):string{
 const r=t.routine||null;const repeat=t.repeat||'week';
 let base=r?.days?.length?daysWords(r.days,repeat):repeat==='month'&&r?.monthDay?`The ${ord(r.monthDay)} of each month`:rhythmWords(repeat,t.dueAt);
 const school=r?.school?schoolWords(r.school):null;
 if(school)base=`${r?.days?.length?base:'School days'} · ${school}`;
 const part=r?.part&&r.part!=='any'?PART_WORDS[r.part]:null;
 return part?`${base} · ${part}`:base;
}

export interface RoutineQuestion{id:QuestionId;text:string;multi?:boolean;suggest?:string|null;options?:{value:string;label:string}[]}
const DAY_ASK:Record<string,{text:string;multi:boolean}>={
 bins:{text:'Which day do the bins go out?',multi:true},meals:{text:'Which day do you plan the week’s meals?',multi:false},
 laundry:{text:'Which days do you do the washing?',multi:true},sport:{text:'Which days is sport?',multi:true},
 restock:{text:'Which day do you do the grocery shopping?',multi:true},cleaning:{text:'Which days do you clean?',multi:true},
};
const PART_ASK:Record<string,string>={laundry:'When do you usually do the washing?',lunches:'When do you make the lunches?',bins:'When do the bins usually go out?',
 meals:'When do you plan the meals?',restock:'When do you usually shop?',cleaning:'When do you usually clean?',bills:'When do you like to pay bills?',sport:'When is sport, usually?'};

/** The one thing worth asking about this routine next, or null when Bear knows enough (or she skipped the rest). */
export function routineQuestion(t:RoutineTask,ctx:{timeZone?:string|null;schools?:string[]}={}):RoutineQuestion|null{
 if(!t.repeat)return null;
 const r=t.routine||{};const asked=new Set(r.asked||[]);const key=routineKey(t);
 if(schoolish(t)&&!r.school&&!asked.has('school')){
  const guess=(ctx.schools||[]).map(systemFromName).find(Boolean)||null;
  return {id:'school',text:key==='lunches'?'Only on school days, not in the holidays?':`Only on school days for “${t.title}”?`,suggest:guess,options:[
   {value:'state',label:'State school terms'},{value:'catholic',label:'Catholic school'},{value:'independent',label:'Independent school'},{value:'every',label:'Every weekday'}]};
 }
 if(r.school&&['state','catholic'].includes(r.school.system)&&!r.school.state&&!asked.has('state'))
  return {id:'state',text:'Which state is the school in?',suggest:stateFromTimezone(ctx.timeZone),options:['QLD','NSW','VIC','WA','TAS','SA','ACT','NT'].map(s=>({value:s,label:s}))};
 if(r.school&&r.school.system!=='every'&&!termsFor(r)&&!asked.has('terms'))
  return {id:'terms',text:r.school.system==='independent'?'Independent schools set their own terms. Add your school’s dates and Bear will skip the holidays.':`Bear doesn’t have official ${r.school.state?r.school.state+' ':''}term dates yet. Add your school’s and Bear will skip the holidays.`};
 if((t.repeat==='week'||t.repeat==='fortnight')&&!r.days?.length&&!t.dueAt&&!asked.has('days')){
  const a=key?DAY_ASK[key]:null;return {id:'days',text:a?.text||`Which day${t.repeat==='fortnight'?'':'s'} for “${t.title}”?`,multi:a?.multi??true};
 }
 if(t.repeat==='month'&&!r.monthDay&&!t.dueAt&&!asked.has('monthDay'))return {id:'monthDay',text:key==='bills'?'Which day of the month do the bills go out?':`Which day of the month for “${t.title}”?`};
 if(!r.part&&!t.dueTime&&!asked.has('part'))return {id:'part',text:(key&&PART_ASK[key])||`What time of day suits “${t.title}”?`,options:[
  {value:'morning',label:'Morning'},{value:'afternoon',label:'Afternoon'},{value:'evening',label:'Evening'},{value:'any',label:'Any time'}]};
 return null;
}
