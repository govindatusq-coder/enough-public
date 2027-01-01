// The one short line at the top of Bear Brain: validating, from what she actually ticked off in the last week. Praise for
// getting things done, and just as much for switching off. Rules only, no AI. Never a score, a streak, a target, a
// comparison or a nudge to do more; a day with nothing done is never called a gap.
import type {BearStore} from '../store/store.ts';
import {addDays,todayISO} from '../domain/dates.ts';

export interface Week{today:number;yesterday:number;week:number;restDays:number;hour:number;holding:number}

const things=(n:number)=>n===1?'one thing':`${n} things`;
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);

export function affirmation(w:Week):string{
 const {today,yesterday,week,restDays,hour,holding}=w;
 // Done today.
 if(today>=3)return `${cap(things(today))} done today. That’s a lot off your mind.`;
 if(today>0)return week>today?`${cap(things(today))} done today, ${things(week)} this week. Nicely done.`:`${cap(things(today))} done today. That counts.`;
 // Nothing ticked off today: rest is part of it, said as such.
 if(week>0&&yesterday===0&&restDays>=2)return `You’ve switched off for a bit after getting ${things(week)} done this week. Resting is doing it right.`;
 if(yesterday>0)return hour<12?`${cap(things(yesterday))} done yesterday. Today can start slowly.`:`${cap(things(yesterday))} done yesterday, and a lighter day today. That’s a good rhythm.`;
 if(week>0)return `${cap(things(week))} done this week, with time to switch off too. Good balance.`;
 // A quiet week, or just starting: Bear has held it all, so nothing was lost while she rested.
 if(holding>0)return `A quiet week. Bear has held all ${things(holding)} for you, so nothing’s been lost while you switched off.`;
 return 'Nothing to carry right now. Enjoy it.';
}

// Her last seven days, counted by her own calendar days. One small read (completions since a week ago).
export async function weekOf(store:BearStore,timeZone:string,holding:number,now=new Date()):Promise<Week>{
 const today=todayISO(timeZone,now);const start=addDays(today,-6);
 const since=new Date(now.getTime()-8*864e5).toISOString();
 const rows=await store.list('completions',{where:[{column:'completed_at',op:'gte',value:since}],limit:2000});
 const per=new Map<string,number>();
 for(const c of rows){const d=todayISO(timeZone,new Date(c.completedAt));if(d>=start&&d<=today)per.set(d,(per.get(d)||0)+1);}
 let restDays=0;for(let i=1;i<=6;i++)if(!per.get(addDays(today,-i)))restDays++;
 const hour=+new Intl.DateTimeFormat('en-AU',{timeZone,hour:'numeric',hourCycle:'h23'}).format(now);
 return {today:per.get(today)||0,yesterday:per.get(addDays(today,-1))||0,week:[...per.values()].reduce((a,b)=>a+b,0),restDays,hour:Number.isFinite(hour)?hour:12,holding};
}
