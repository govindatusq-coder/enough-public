// How she asked Bear to help through the day decides which reminders reach her phone. Nothing is hidden: every reminder still
// shows in the app; only the push is held back. Never switches notifications on.
import {daysBetween,todayISO} from '../domain/dates.ts';
import type {COMMS} from './profile.ts';
import {ATTENTION,arbitrateDays,type AttentionKind} from '../attention/arbiter.ts';
type Item={reminder:{scheduledFor:string};task:{dueAt:string|null;id?:string};own?:boolean};
// The same allowance as every other place Bear can interrupt her (lib/bear/attention/arbiter.ts): two a day, a third only for
// something due within a day, one per job. Her own times always go. Everything else waits in the app.
export const DAILY_PUSH_BUDGET=ATTENTION.pushPerDay;
function budget<T extends Item>(items:T[],tz:string):T[]{
 const cands=items.map((i,n)=>{const day=todayISO(tz,new Date(i.reminder.scheduledFor));const essential=!!i.task.dueAt&&(daysBetween(day,i.task.dueAt)??9)<=1;
  return {id:String(n),kind:(i.own?'own':'due') as AttentionKind,taskId:i.task.id??null,essential,at:i.reminder.scheduledFor,i};});
 // Soonest due first among the rest, as before.
 cands.sort((a,b)=>(a.i.task.dueAt||'9999').localeCompare(b.i.task.dueAt||'9999'));
 const keep=new Set(arbitrateDays(cands,tz).map(c=>c.i));return items.filter(i=>keep.has(i));
}
export function commsFilter<T extends Item>(items:T[],comms:typeof COMMS[number]|null|undefined,tz:string):T[]{
 if(!comms||comms==='as_i_go')return budget(items,tz);
 if(comms==='only_when_open')return [];
 if(comms==='important_only')return items.filter(i=>{if(!i.task.dueAt)return false;const d=daysBetween(todayISO(tz,new Date(i.reminder.scheduledFor)),i.task.dueAt);return d!==null&&d<=1;});
 // A gentle daily check-in: at most one push a day (the earliest); the rest wait in the app.
 const seen=new Set<string>();return [...items].sort((a,b)=>a.reminder.scheduledFor.localeCompare(b.reminder.scheduledFor)).filter(i=>{const day=todayISO(tz,new Date(i.reminder.scheduledFor));if(seen.has(day))return false;seen.add(day);return true;});
}
