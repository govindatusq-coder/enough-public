// Looking up what Bear would otherwise have to ask for: a school's own term dates from its name, and which bins go out which
// week from her suburb (the council's own site). One web lookup each, through the metered researcher (her AI consent, the
// daily cap). Nothing is guessed: a school's dates are kept only when they read as real terms, and bin weeks only when a
// council's own page (.gov.au) stands behind them. When the lookup can't find them, she's asked instead (routine-settings.ts).
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {addDays,isValidISODate,todayISO} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import type {Finding,Researcher,Source} from './lookup.ts';
import {dow,type BinSettings,type LookupSource,type RoutineSettings} from '../understand/routine-settings.ts';
import type {Term} from '../understand/school-terms.ts';

const DAY_LONG=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const days=(a:string,b:string)=>Math.round((Date.parse(`${b}T12:00:00Z`)-Date.parse(`${a}T12:00:00Z`))/86400000);
const src=(s:Source):LookupSource=>({title:s.title.slice(0,120),url:s.url});

export const termsQuestion=(name:string,state:string|null,today:string)=>{
 const y=Number(today.slice(0,4));const years=today.slice(5)>='10-01'?`${y} and ${y+1}`:`${y}`;
 return `What are the ${years} school term dates for ${name}${state?`, ${state}`:''}, Australia: the first and last day of each term for students? `+
  `Use the school's own website or calendar if it has one, otherwise the education system it follows. In the answer, list every term on its own as `+
  `"Term N YYYY: YYYY-MM-DD to YYYY-MM-DD". If you can't find this school's dates, set found to false.`;
};
/** A school's terms from a lookup answer: only when they read as real terms (2 to 8 of them, each 4 to 15 weeks, in order,
 *  around now). Pure. */
export function readTerms(f:Finding|null,today:string):{terms:Term[];source:LookupSource}|null{
 if(!f||!f.sources.length)return null;
 const terms:Term[]=[];
 for(const m of f.answer.matchAll(/(\d{4}-\d{2}-\d{2})\s*(?:to|until|–|—|-)\s*(\d{4}-\d{2}-\d{2})/g)){
  const [start,end]=[m[1],m[2]];if(!isValidISODate(start)||!isValidISODate(end))return null;
  const len=days(start,end);if(len<25||len>105)return null;
  if(terms.length&&start<=terms[terms.length-1].end)return null;
  terms.push({start,end});
 }
 if(terms.length<2||terms.length>8)return null;
 if(terms[terms.length-1].end<addDays(today,-60)||terms[0].start>addDays(today,400))return null;
 return {terms,source:src(f.sources[0])};
}

export const binsQuestion=(suburb:string,collect:number[])=>{
 const day=DAY_LONG[collect[0]??2];
 return `For household kerbside bin collection in ${suburb}, Australia: which council is it, which bins go out every week, and which go out on alternate weeks? `+
  `Use the council's own website (a .gov.au page). In the answer write exactly: "Council: <name>. Every week: <bins>. Recycling week: <bins>. Other week: <bins>. `+
  `A recycling ${day}: YYYY-MM-DD." Name bins by lid colour and kind (for example Red general waste, Yellow recycling, Green garden waste). `+
  `The date is one ${day} (recent or coming up) when the recycling bin is collected, only if the council's page shows it; otherwise write "A recycling ${day}: unknown". `+
  `If the council doesn't say, set found to false.`;
};
const council=(u:string)=>{try{return /(^|\.)gov\.au$/i.test(new URL(u).hostname);}catch{return false;}};
const binList=(s:string|undefined)=>!s||/^\s*(?:none|nothing|no bins?|n\/a)\b/i.test(s)?[]:s.split(/,|\band\b|\+|&/).map(x=>x.trim().replace(/^the\s+/i,'').replace(/\s*bins?$/i,''))
 .filter(x=>x.length>1&&x.length<=40).slice(0,3).map(x=>x[0].toUpperCase()+x.slice(1));
/** Which bins go out which week, from a lookup answer: only with a council's own page behind it. The date is kept only when it
 *  falls on her collection day. Pure. */
export function readBins(f:Finding|null,collect:number[]):Partial<BinSettings>|null{
 const page=f?.sources.find(s=>council(s.url));if(!f||!page)return null;
 const field=(k:string)=>new RegExp(`${k}:\\s*([^.\\n;]+)`,'i').exec(f.answer)?.[1]?.trim();
 const weekly=binList(field('Every week')),weekA=binList(field('Recycling week')),weekB=binList(field('Other week'));
 if(!weekA.length&&!weekB.length)return weekly.length?{council:field('Council')?.slice(0,60)||null,weekly,weekA:null,weekB:null,anchor:null,source:src(page)}:null;
 const date=/A recycling \w+:\s*(\d{4}-\d{2}-\d{2})/i.exec(f.answer)?.[1]||null;
 const anchor=date&&isValidISODate(date)&&(!collect.length||collect.includes(dow(date)))?date:null;
 return {council:field('Council')?.slice(0,60)||null,weekly,weekA,weekB,anchor,source:src(page)};
}

async function save(store:BearStore,task:Task,r:RoutineSettings){await store.update('tasks',task.id,{routine:r});return {...task,routine:r};}

/** Looks up her school's term dates and keeps them on the routine, or notes that it couldn't (she's then asked to add them). */
export async function lookupTerms(store:BearStore,task:Task,researcher:Researcher|null,now=new Date()):Promise<Task>{
 const s=task.routine?.school;if(!s?.name)return task;
 if(!researcher)return save(store,task,{...task.routine,school:{...s,looked:'off'}});
 const today=todayISO((await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney',now);
 const r=await researcher(termsQuestion(s.name,s.state||null,today),today).catch(()=>null);
 const got=readTerms(r?.finding||null,today);
 return save(store,task,{...task.routine,school:got?{...s,terms:got.terms,source:got.source,looked:'found'}:{...s,looked:'not_found'}});
}

/** Looks up which bins go out which week in her suburb, and keeps it for her to check; or notes that it couldn't. */
export async function lookupBins(store:BearStore,task:Task,researcher:Researcher|null,now=new Date()):Promise<Task>{
 const b=task.routine?.bins;if(!b?.suburb)return task;
 if(!researcher)return save(store,task,{...task.routine,bins:{...b,looked:'off'}});
 const today=todayISO((await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney',now);
 const r=await researcher(binsQuestion(b.suburb,b.collect),today).catch(()=>null);
 const got=readBins(r?.finding||null,b.collect);
 return save(store,task,{...task.routine,bins:got?{...b,...got,looked:'found',confirmed:false}:{...b,looked:'not_found'}});
}
