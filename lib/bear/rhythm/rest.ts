// A routine ticked off leaves her list empty. Its next round is made straight away (so its reminder, the calendar and Bear's prep
// still know about it) but rests out of sight until a day or so before it's due, then comes back by itself on that day.
// When it comes back: on the day for every day and weekdays; the day before for weekly; two days for fortnightly; three for
// monthly; two weeks for yearly (time to plan a birthday or a rego). An early reminder she asked for, if longer, wins, so a
// heads-up never arrives for a job that isn't on her list yet.
import {addDays} from '../domain/dates.ts';
import type {Repeat} from '../services/when.ts';

export const REST_LEAD:Record<Repeat,number>={day:0,weekday:0,week:1,fortnight:2,month:3,year:14};
/** The day the next round comes back on her lists, or null when it should simply be there now (due today, or within the lead). */
export function comesBack(repeat:Repeat,dueAt:string,earlyMinutes:number|null|undefined,today:string):string|null{
 const lead=Math.max(REST_LEAD[repeat]??0,Math.ceil((earlyMinutes||0)/1440));
 const back=addDays(dueAt.slice(0,10),-lead);
 return back>today?back:null;
}
/** Resting: made, but not on her lists until its day. */
export const isResting=(t:{restUntil?:string|null},today:string)=>!!t.restUntil&&t.restUntil>today;
