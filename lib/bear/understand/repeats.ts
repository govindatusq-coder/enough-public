// Mental Load Relief, anticipation: jobs she does again and again on a steady rhythm, read from her own done jobs, so Bear can
// offer the next one before she has to remember it ("Book Lily’s check-up" every 6 months). Bills have their own recurrence and
// are left out, as are jobs already set to repeat, shopping lists and wishes.
// Conservative: three or more times with steady gaps, or twice about a year apart. Nothing is added: the next one is only
// offered, through Proactive Help, which she turns on and which keeps its own limits. Pure: no store, no AI.
import type {Task} from '../domain/types.ts';
import {addDays,daysBetween,todayISO} from '../domain/dates.ts';
import {plain} from './history.ts';

export interface DoneJob{task:Pick<Task,'id'|'title'>&Partial<Pick<Task,'repeat'|'items'|'wishlist'|'isDemo'|'listId'>>&{billId?:string|null};at:string}
export interface Repeat{key:string;title:string;every:number;last:string;next:string;count:number;yearly:boolean}

// Words that don't change what the job is: "another", "the next", "Lily’s next check-up" is "Lily’s check-up".
const FILLER=new Set(['a','an','the','another','next','new','again','regular','usual','her','his','my','our','in','for','up']);
const MONTHS=/\b(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\b/g;
/** The job's "what it is", the same however it was worded around the edges. */
export function repeatKey(title:string){
 return plain(title).replace(MONTHS,' ').replace(/\b\d+(?:st|nd|rd|th)?\b/g,' ').split(' ').filter(w=>w&&!FILLER.has(w)).join(' ');
}
const MIN_EVERY=14,MAX_EVERY=400;

/** Steady repeats in her done jobs, at most one per kind of job, soonest next first. */
export function repeatsIn(done:DoneJob[],tz:string):Repeat[]{
 const groups=new Map<string,{title:string;latest:string;days:string[]}>();
 for(const d of done){const t=d.task;
  if(t.isDemo||t.wishlist||t.repeat||t.items?.length||t.billId||t.listId==='aspire')continue;
  const key=repeatKey(t.title);if(key.length<4)continue;
  const g=groups.get(key)||{title:t.title,latest:'',days:[]};const day=todayISO(tz,new Date(d.at));
  if(!g.days.includes(day))g.days.push(day);
  if(day>=g.latest){g.latest=day;g.title=t.title;}   // her most recent wording
  groups.set(key,g);
 }
 const out:Repeat[]=[];
 for(const [key,g] of groups){
  const days=g.days.sort();if(days.length<2)continue;
  const gaps=days.slice(1).map((d,i)=>daysBetween(days[i],d)??0).filter(x=>x>0);
  const sorted=[...gaps].sort((a,b)=>a-b);const every=sorted[Math.floor(sorted.length/2)];
  if(!every||every<MIN_EVERY||every>MAX_EVERY)continue;
  const yearly=gaps.length===1&&every>=340&&every<=390;
  if(gaps.length<2&&!yearly)continue;   // two times is a coincidence unless it's about a year apart
  const slack=Math.max(3,Math.round(every*0.25));
  if(gaps.some(x=>Math.abs(x-every)>slack))continue;   // not steady
  const last=days[days.length-1];
  out.push({key,title:titleFrom(g.title),every:yearly?365:every,last,next:addDays(last,yearly?365:every),count:days.length,yearly});
 }
 return out.sort((a,b)=>a.next.localeCompare(b.next));
}
// The latest wording she used, without "another" or "again", so the offered job reads as a fresh one.
function titleFrom(t:string){return t.replace(/\b(?:another|again)\b\s*/gi,'').replace(/\s{2,}/g,' ').trim();}

/** "every 6 months", "every 3 weeks", "every year": how she has been doing it, in plain words. */
export function everyText(r:Pick<Repeat,'every'|'yearly'>){
 if(r.yearly||r.every>=340)return 'about once a year';
 if(r.every<=17)return 'every fortnight';
 if(r.every<56){const w=Math.round(r.every/7);return `every ${w} weeks`;}
 const m=Math.round(r.every/30.4);return m===1?'about once a month':`every ${m} months`;
}

/** Is the same job already on her list (open), however it was worded? */
export function alreadyOpen(r:Repeat,open:Pick<Task,'title'>[]){
 const want=r.key.split(' ');
 return open.some(t=>{const k=repeatKey(t.title);if(k===r.key)return true;const have=new Set(k.split(' '));return want.every(w=>have.has(w));});
}
/** Days before the next one that Bear starts offering it: about a tenth of the gap, between 3 days and 2 weeks. */
export const leadFor=(r:Pick<Repeat,'every'>)=>Math.min(14,Math.max(3,Math.round(r.every*0.1)));
