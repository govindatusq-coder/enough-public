// Her rhythm: jobs she says come round again ("bins go out every Tuesday", "pay rent monthly", "water the plants every day").
// Read from her words so the job repeats by itself: tick it off and the next one is there. The repeat words come out of the
// title ("Bins go out", shown under Every week · Tuesdays). A day is only set when she named one: "every Tuesday" is due on
// the next Tuesday, "the 1st of every month" on the next 1st. "Weekly" with no day has no date until she first ticks it off.
// Two days a week ("every Tuesday and Thursday") isn't one repeat, so it is left as she said it. Pure: no store, no AI.
import type {Repeat} from '../services/when.ts';
import {addDays,addMonths} from '../domain/dates.ts';

export interface Rhythm{repeat:Repeat;weekday:number|null;monthDay:number|null;time:string|null;phrase:string}

const DAY_NAMES=['sun','mon','tue','wed','thu','fri','sat'];
const DAY=String.raw`(sun|mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?)(?:day)?`;
const PART=String.raw`(?:\s+(?:morning|night|evening|arvo|afternoon)s?)?`;
const dayNum=(w:string)=>DAY_NAMES.indexOf(w.toLowerCase().slice(0,3));

type Rule={re:RegExp;make:(m:RegExpExecArray)=>Omit<Rhythm,'phrase'|'time'>|null};
const R=(src:string)=>new RegExp(src,'i');
const RULES:Rule[]=[
 // "every other Tuesday", "every second week", "fortnightly"
 {re:R(String.raw`\b(?:every|each)\s+(?:other|second|2nd)\s+(?:${DAY}${PART}|week)\b`),make:m=>({repeat:'fortnight',weekday:m[1]?dayNum(m[1]):null,monthDay:null})},
 {re:R(String.raw`\b(?:every|each)\s+fortnight\b|\bfortnightly\b|\bonce\s+a\s+fortnight\b`),make:()=>({repeat:'fortnight',weekday:null,monthDay:null})},
 // "every weekday", "every school morning"
 {re:R(String.raw`\b(?:every|each)\s+(?:week\s?day|school\s+(?:day|morning|night))s?\b|\bon\s+weekdays\b`),make:()=>({repeat:'weekday',weekday:null,monthDay:null})},
 // "every day", "each morning", "every night", "daily", "nightly", "once a day"
 {re:R(String.raw`\b(?:every|each)\s+(?:single\s+)?(?:day|morning|night|evening|arvo|afternoon)\b|\b(?:daily|nightly)\b|\b(?:once|twice)\s+a\s+day\b`),make:()=>({repeat:'day',weekday:null,monthDay:null})},
 // "on the 1st of every month", "the 15th of each month"
 {re:R(String.raw`\b(?:on\s+)?(?:the\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+of\s+(?:every|each|the)\s+month\b`),make:m=>{const d=+m[1];return d>=1&&d<=31?{repeat:'month',weekday:null,monthDay:d}:null;}},
 {re:R(String.raw`\b(?:every|each)\s+month\b|\bmonthly\b|\bonce\s+a\s+month\b`),make:()=>({repeat:'month',weekday:null,monthDay:null})},
 // "every Tuesday", "each Saturday morning", "on Tuesdays"
 {re:R(String.raw`\b(?:every|each)\s+${DAY}${PART}\b`),make:m=>({repeat:'week',weekday:dayNum(m[1]),monthDay:null})},
 {re:R(String.raw`\bon\s+${DAY}s${PART}\b`),make:m=>({repeat:'week',weekday:dayNum(m[1]),monthDay:null})},
 {re:R(String.raw`\b(?:every|each)\s+week\b|\bweekly\b|\bonce\s+a\s+week\b`),make:()=>({repeat:'week',weekday:null,monthDay:null})},
 {re:R(String.raw`\b(?:every|each)\s+year\b|\b(?:yearly|annually)\b|\bonce\s+a\s+year\b`),make:()=>({repeat:'year',weekday:null,monthDay:null})},
];
// Not a job's rhythm: how she feels about it ("I can't do this every day"), or how often something happens to her.
const NOT=/\b(?:not|never|can['’]?t|cannot|won['’]?t|sick\s+of|tired\s+of|every\s+(?:time|now\s+and\s+then|so\s+often|single\s+time))\b/i;
// "at 9", "at 7:30am": a time straight after the rhythm. A bare hour is read the way people say it: 7 to 11 in the morning,
// 12 to 6 in the afternoon, and after dark for "night" or "evening".
const TIME=/^\s*(?:at\s+)?(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)?\b/i;
function timeAfter(rest:string,phrase:string):{time:string;text:string}|null{
 const m=TIME.exec(rest);if(!m)return null;
 if(!m[3]&&!/^\s*at\s/i.test(rest))return null;
 let h=+m[1];const min=m[2]?+m[2]:0;if(h>23||min>59)return null;
 const ap=m[3]?.toLowerCase();
 if(ap==='pm'&&h<12)h+=12;else if(ap==='am'&&h===12)h=0;
 else if(!ap){if(/night|evening/i.test(phrase)&&h<12)h+=12;else if(h>=1&&h<=6)h+=12;else if(h>12)return null;}
 return {time:`${String(h).padStart(2,'0')}:${String(min).padStart(2,'0')}`,text:m[0]};
}

/** The rhythm in what she said, or null. */
export function rhythmIn(text:string):Rhythm|null{
 const s=text.replace(/\s+/g,' ');
 if(NOT.test(s))return null;
 for(const {re,make} of RULES){
  const m=re.exec(s);if(!m)continue;
  // Two days a week isn't one repeat.
  if(m[1]&&new RegExp(String.raw`^\s*(?:and|&|,)\s*(?:on\s+)?${DAY}`,'i').test(s.slice(m.index+m[0].length)))return null;
  const r=make(m);if(!r)return null;
  const t=timeAfter(s.slice(m.index+m[0].length),m[0]);
  return {...r,time:t?.time??null,phrase:m[0]+(t?t.text:'')};
 }
 return null;
}

const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
/** The title without the repeat words: "Bins go out every Tuesday" → "Bins go out". Never empty. */
export function withoutRhythm(title:string,r:Rhythm):string{
 let t=title.replace(new RegExp(esc(r.phrase.trim()).replace(/\s+/g,'\\s+'),'i'),' ');
 // What the date reader left behind once it took the day out ("Bins go out every").
 t=t.replace(/\s+(?:on|every|each|at)(?:\s+(?:morning|night|evening|arvo|afternoon)s?)?\s*$/i,'').replace(/^\s*(?:every|each)\s+/i,'');
 t=t.replace(/\s+([,.;:!?])/g,'$1').replace(/[\s,;:–-]+$/,'').replace(/\s+/g,' ').trim();
 if(t.split(' ').filter(Boolean).length<1||t.length<2)return title;
 return t.charAt(0).toUpperCase()+t.slice(1);
}

const weekdayOf=(iso:string)=>new Date(`${iso}T12:00:00Z`).getUTCDay();
/** The first one due, only when she named the day: the next such day on or after today. Null when she didn't. */
export function firstDue(r:Rhythm,today:string):string|null{
 if(r.weekday!==null){let d=today;for(let i=0;i<7&&weekdayOf(d)!==r.weekday;i++)d=addDays(d,1);return d;}
 if(r.monthDay!==null){
  for(let k=0;k<3;k++){const first=addMonths(`${today.slice(0,8)}01`,k);const last=+addDays(addMonths(first,1),-1).slice(8,10);
   const d=`${first.slice(0,8)}${String(Math.min(r.monthDay,last)).padStart(2,'0')}`;if(d>=today)return d;}
 }
 return null;
}

/** How it reads in the rhythm view: "Tuesdays", "The 1st of each month", "Every fortnight". */
export function rhythmWords(repeat:Repeat,dueAt:string|null):string{
 const day=dueAt?['Sundays','Mondays','Tuesdays','Wednesdays','Thursdays','Fridays','Saturdays'][weekdayOf(dueAt.slice(0,10))]:null;
 const n=dueAt?+dueAt.slice(8,10):0;const th=n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th';
 switch(repeat){
  case 'day':return 'Every day';
  case 'weekday':return 'Weekdays';
  case 'week':return day||'Every week';
  case 'fortnight':return day?`Every other ${day.slice(0,-1)}`:'Every fortnight';
  case 'month':return dueAt?`The ${n}${th} of each month`:'Every month';
  case 'year':return 'Every year';
 }
}
