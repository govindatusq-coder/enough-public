// Proactive Help reads her Outlook or Google calendar (only one she connected, with Proactive Help on and this not turned off)
// for events worth preparing for: camp, a trip, a party, moving day. Only events Bear's own rules match to a checklist are
// kept (title and day); the rest of her calendar is never stored. Read at most every six hours, during ordinary use.
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {calendarMatches} from './opportunities.ts';

export type CalendarReader=(now:Date,days:number,tz:string)=>Promise<{id:string;title:string;date:string}[]|'unavailable'>;
export const CALENDAR_EVERY_MS=6*3600e3,CALENDAR_DAYS=35;
// Each connected calendar is read; one that can't be reached right now keeps what was read from it last time.
export type CalendarSource={source:'outlook'|'google';read:CalendarReader};
const sourceOf=(id:string)=>id.startsWith('g-')?'google':'outlook';
export async function refreshCalendarMoments(store:BearStore,read:CalendarReader|CalendarSource[]|null,now=new Date()):Promise<number|null>{
 const sources:CalendarSource[]=!read?[]:Array.isArray(read)?read:[{source:'outlook',read}];
 const p=await ensureProfile(store);
 if(!sources.length||!p.proactive?.on||p.proactive.calendar===false)return null;
 if(p.calendarMoments&&now.getTime()-Date.parse(p.calendarMoments.at)<CALENDAR_EVERY_MS)return null;
 const tz=p.lifeRhythm?.timezone||'Australia/Sydney';const prev=p.calendarMoments?.events||[];
 const got=await Promise.all(sources.map(async s=>({s,r:await s.read(now,CALENDAR_DAYS,tz).catch(()=>'unavailable' as const)})));
 if(got.every(g=>g.r==='unavailable'))return null;   // keep what was read last time; try again next time
 const kept=got.flatMap(({s,r})=>r==='unavailable'?prev.filter(e=>sourceOf(e.id)===s.source):calendarMatches(r,{profile:p,tasks:[],now}));
 // The same event in both calendars counts once.
 const once=kept.filter((e,i,a)=>a.findIndex(x=>x.date===e.date&&x.title.toLowerCase()===e.title.toLowerCase())===i).slice(0,30);
 await store.update('profiles',p.id,{calendarMoments:{at:now.toISOString(),events:once}});
 return once.length;
}
