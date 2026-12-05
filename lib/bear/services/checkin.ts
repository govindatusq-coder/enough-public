// "Done it?": a chance to tick something off once she has probably done it. Bear never ticks anything off by itself (a due
// date passing or a reminder firing is a hint, not proof); it asks, one tap answers, and "Not yet" leaves it alone for two
// days. Used by Bear Brain's "Done any of these?" card and by the phone's after-the-due-date check-in notification.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from './profile.ts';
import {daysBetween,formatAU,localParts,todayISO,zonedDateTime} from '../domain/dates.ts';
import {actionable,isSensitive} from '../places/errands.ts';

const TZ='Australia/Sydney';
const clock=(m:number)=>{const h=Math.floor(m/60),mm=m%60;return `${h%12||12}${mm?':'+String(mm).padStart(2,'0'):''} ${h<12?'am':'pm'}`;};
export interface Checkin{taskId:string;title:string;reason:string;url:string}
// Why Bear thinks she may have done it, most likely first: due in the last few days, due earlier today, or Bear reminded her.
export function checkinsFor(tasks:Task[],today:string,now:Date,tz:string,later:Record<string,string>={},max=3):Checkin[]{
 const out:{c:Checkin;rank:number}[]=[];
 const {minuteOfDay}=localParts(now,tz);
 for(const t of tasks){
  if(!actionable({...t,listId:t.listId??null,alsoIn:t.alsoIn??null,readiness:t.readiness??null,delegation:t.delegation?{status:t.delegation.status,to:t.delegation.to}:null,sharedOut:t.sharedOut?{mode:t.sharedOut.mode,to:t.sharedOut.to}:null,collection:t.collection??null},today))continue;
  if(later[t.id]&&Date.parse(later[t.id])>now.getTime())continue;
  const title=isSensitive(t.title+' '+(t.notes||''))?'Something on your list':t.title;const url=`/bear/brain/${encodeURIComponent(t.id)}`;
  const n=t.dueAt?daysBetween(today,t.dueAt.slice(0,10)):null;
  const dueMin=t.dueTime&&/^\d{2}:\d{2}/.test(t.dueTime)?Number(t.dueTime.slice(0,2))*60+Number(t.dueTime.slice(3,5)):null;
  if(n!=null&&n<0&&n>=-14){out.push({c:{taskId:t.id,title,url,reason:n===-1?'It was due yesterday.':`It was due ${n>=-6?formatAU(t.dueAt!.slice(0,10),'weekday'):formatAU(t.dueAt!.slice(0,10),'short')}.`},rank:Math.abs(n)});continue;}
  if(n===0&&minuteOfDay>=(dueMin!=null?dueMin+60:17*60)){out.push({c:{taskId:t.id,title,url,reason:dueMin!=null?`It was due at ${clock(dueMin)} today.`:'It was due today.'},rank:0.5});continue;}
  const at=t.remind?.on&&t.remind.at?Date.parse(t.remind.at):NaN;
  if(Number.isFinite(at)&&at<now.getTime()&&now.getTime()-at<7*864e5)out.push({c:{taskId:t.id,title,url,reason:'Bear reminded you about it.'},rank:5});
 }
 return out.sort((a,b)=>a.rank-b.rank).slice(0,max).map(x=>x.c);
}
export async function checkins(store:BearStore,now=new Date()){
 const p=await ensureProfile(store);const tz=p.lifeRhythm?.timezone||TZ;const today=todayISO(tz,now);
 const tasks=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 return {items:checkinsFor(tasks,today,now,tz,p.checkinLater||{})};
}
// "Not yet": not asked about that one again for two days.
export const notYetInput=z.object({taskId:z.string().max(120)}).strict();
export async function notYet(store:BearStore,taskId:string,now=new Date()){
 const p=await ensureProfile(store);const keep=Object.fromEntries(Object.entries(p.checkinLater||{}).filter(([,v])=>Date.parse(v)>now.getTime()));
 await store.update('profiles',p.id,{checkinLater:{...keep,[taskId]:new Date(now.getTime()+2*864e5).toISOString()}});
}
// The phone's check-in after the due date, for a task she asked to be reminded about: that evening (or an hour after a set
// time), never in quiet hours; if that's late at night, the next morning instead.
export function afterDueAt(t:Pick<Task,'dueAt'|'dueTime'>,tz:string,quiet:{startMinute:number;endMinute:number}={startMinute:21*60,endMinute:7*60}):string|null{
 if(!t.dueAt)return null;const day=t.dueAt.slice(0,10);
 const set=t.dueTime&&/^\d{2}:\d{2}/.test(t.dueTime)?Number(t.dueTime.slice(0,2))*60+Number(t.dueTime.slice(3,5))+60:null;
 const m=Math.max(set??0,19*60+30);
 const quietStart=quiet.startMinute>quiet.endMinute?quiet.startMinute:24*60;
 if(m<quietStart)return zonedDateTime(day,m,tz);
 const next=new Date(`${day}T12:00:00Z`);next.setUTCDate(next.getUTCDate()+1);return zonedDateTime(next.toISOString().slice(0,10),Math.max(8*60+30,quiet.startMinute>quiet.endMinute?quiet.endMinute:0),tz);
}
