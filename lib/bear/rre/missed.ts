// Skip missed days. After a week that went sideways (a sick child, a trip, a bad patch), the routines she couldn't keep pile up
// as "past its date", and clearing them becomes one more job. One tap moves each routine whose moment has passed (packing a
// lunch for a school day that's gone, bins night that came and went) on to its next day, so the next one is still there and
// nothing is counted as done. An obligation that is still owed (a bill, a fee, a form, an appointment) is never skipped: it
// stays open where she can see it. Undo puts everything back for a few hours.
import type {Task} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {todayISO} from '../domain/dates.ts';
import {ensureProfile} from '../services/profile.ts';
import {nextDate,type Repeat} from '../services/when.ts';
import {cancel,setRemind} from '../reminders/service.ts';
import {recordBehaviour} from '../services/behaviour.ts';

export const SKIP_UNDO_MS=6*3600e3;
// Still owed after the day has passed: money, paperwork, a booking. Read from Bear's plan and her words.
const OWED=/\b(pay|paid|payment|fees?|bills?|invoices?|rent|rego|renew(?:al)?|tax|fines?|subscriptions?|insurance|mortgage|loan|levy|forms?|permission slip|appointment|booking)\b/i;
export const isObligation=(t:Pick<Task,'title'|'rre'>)=>['bill','form','appointment'].includes(t.rre?.kind||'')||OWED.test(t.title);

export interface Missed{id:string;title:string;count:number;from:string;next:string;repeat:Repeat}
/** The days this routine has missed before today, and its next day (today or later), or null when there is nothing to skip. Pure. */
export function missedOf(t:Pick<Task,'id'|'title'|'status'|'repeat'|'dueAt'|'rre'|'isDemo'>,today:string):Missed|null{
 if(t.status!=='open'||!t.repeat||!t.dueAt||t.isDemo)return null;const from=t.dueAt.slice(0,10);
 if(from>=today||isObligation(t))return null;
 let d=from,count=0;for(let i=0;i<400&&d<today;i++){count++;d=nextDate(d,t.repeat);}
 return {id:t.id,title:t.title,count,from,next:d,repeat:t.repeat};
}
export function missedAll(tasks:Task[],today:string):Missed[]{
 return tasks.map(t=>missedOf(t,today)).filter((m):m is Missed=>!!m).sort((a,b)=>b.count-a.count||a.title.localeCompare(b.title));
}

/** Moves each missed routine (all of them, or the ones named) on to its next day. Nothing is marked done. */
export async function skipMissed(store:BearStore,ids:string[]|null,now=new Date()){
 const tz=(await ensureProfile(store)).lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const todo=missedAll(open.filter(t=>!ids||ids.includes(t.id)),today);const out:Missed[]=[];
 for(const m of todo){const t=open.find(x=>x.id===m.id)!;
  await store.update('tasks',t.id,{skipUndo:{dueAt:t.dueAt!,dueTime:t.dueTime??null,remind:t.remind??null,count:m.count,at:now.toISOString()}});
  // Moving the date re-plans a reminder she has on, for the new day.
  await setRemind(store,t.id,{action:'due',dueAt:m.next,dueTime:t.dueTime??null},now);out.push(m);}
 if(out.length)await recordBehaviour(store,'load_action',{action:'skip_missed',routines:out.length,days:out.reduce((a,m)=>a+m.count,0)},now).catch(()=>null);
 return {skipped:out};
}

/** Undo: each routine back where it was, with its reminder as it was, within a few hours. */
export async function unskipMissed(store:BearStore,ids:string[],now=new Date()){
 let restored=0;
 for(const id of ids){const t=await store.get('tasks',id);const u=t?.skipUndo;
  if(!t||!u||t.status!=='open'||now.getTime()-Date.parse(u.at)>SKIP_UNDO_MS)continue;
  await cancel(store,id);
  await store.update('tasks',id,{dueAt:u.dueAt,dueTime:u.dueTime,remind:u.remind??null,skipUndo:null,rre:null});restored++;}
 return {restored};
}
