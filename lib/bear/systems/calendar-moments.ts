// Proactive Help reads her Outlook calendar (only when she connected it, Proactive Help is on and she hasn't turned this off)
// for events worth preparing for: camp, a trip, a party, moving day. Only events Bear's own rules match to a checklist are
// kept (title and day); the rest of her calendar is never stored. Read at most every six hours, during ordinary use.
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {calendarMatches} from './opportunities.ts';

export type CalendarReader=(now:Date,days:number,tz:string)=>Promise<{id:string;title:string;date:string}[]|'unavailable'>;
export const CALENDAR_EVERY_MS=6*3600e3,CALENDAR_DAYS=35;
export async function refreshCalendarMoments(store:BearStore,read:CalendarReader|null,now=new Date()):Promise<number|null>{
 const p=await ensureProfile(store);
 if(!read||!p.proactive?.on||p.proactive.calendar===false)return null;
 if(p.calendarMoments&&now.getTime()-Date.parse(p.calendarMoments.at)<CALENDAR_EVERY_MS)return null;
 const events=await read(now,CALENDAR_DAYS,p.lifeRhythm?.timezone||'Australia/Sydney');
 if(events==='unavailable')return null;   // keep what was read last time; try again next time
 const kept=calendarMatches(events,{profile:p,tasks:[],now});
 await store.update('profiles',p.id,{calendarMoments:{at:now.toISOString(),events:kept}});
 return kept.length;
}
