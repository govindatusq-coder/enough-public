// The delivery outbox: a small copy of what is needed to decide and send one person's reminders while they are away.
// It is rebuilt from the person's own data whenever they use Bear, and read by the scheduled job. It holds only what the
// decision needs (titles, dates, reminder wording, notification settings, push addresses): never documents or notes.
import type {Bill,Profile,Reminder,Task} from '../domain/types.ts';
import {mayPushNow} from '../attention/arbiter.ts';
import {daysBetween,localParts,todayISO} from '../domain/dates.ts';
import type {BearStore} from '../store/store.ts';
import {behaviourSignals,type BehaviourSignals} from './behaviour.ts';
import {decide} from './notification-decision.ts';
import {activeDayMode,ensureProfile} from './profile.ts';
import {reminderUrl,type PushSender} from './delivery.ts';
import {markDelivered} from './reminders.ts';
import {planMessages,type Message} from './messages.ts';
import {isApns} from './apns.ts';

export type OutboxSub={endpoint:string;keys?:{p256dh:string;auth:string}|null};
export interface OutboxItem{reminder:Pick<Reminder,'id'|'taskId'|'billId'|'status'|'scheduledFor'|'kind'|'message'|'attempts'|'deliveredAt'|'deliveredVia'>;task:Pick<Task,'id'|'title'|'status'|'dueAt'|'timing'|'estimatedMinutes'>;bill:Pick<Bill,'id'|'category'>|null;
 // A time she chose herself: sent then, even in quiet hours or on a hard day.
 own?:boolean}
export interface Outbox{v:1;userId:string;builtAt:string;subs:OutboxSub[];profile:Pick<Profile,'lifeRhythm'|'notification'|'dayMode'|'dayModeSetAt'>;signals:BehaviourSignals;items:OutboxItem[];
 // reminder id -> the scheduled time it was sent for (a snoozed reminder has a new time, so it can be sent again)
 sent:Record<string,{for:string;at:string;task?:string}>;
 // iPhone notifications from the server: everything Bear has planned to say (lib/bear/services/messages.ts), and whether Apple
 // has been taking them (after repeated failures the phone goes back to scheduling its own, so nothing is lost).
 planned?:Message[];apns?:{okAt:string|null;fails:number;failAt?:string|null};
 // Older phones were told "the server is sending" and scheduled none of their own; only then, with no record below, does the job
 // send everything Bear planned.
 serverPush?:boolean;
 // What the phone scheduled itself at its last sync (it always does now, at the exact time, even offline). The job sends the
 // iPhone only what the phone doesn't have: anything planned since it last synced.
 phone?:{at:string;ids:string[]}}
const MAX_ITEMS=150;
const sentKey=(r:{id:string;scheduledFor:string})=>r.id;

// Built in the person's own session. `previous` carries over what the job already sent, and those sends are written back
// to the person's own reminder rows here (the job itself cannot touch them).
export async function buildOutbox(store:BearStore,previous:Outbox|null,now=new Date()):Promise<Outbox|null>{
 const subs=(await store.list('push_subscriptions')).filter(s=>/^https:\/\//.test(s.endpoint)||isApns(s.endpoint)).map(s=>isApns(s.endpoint)?{endpoint:s.endpoint}:{endpoint:s.endpoint,keys:s.keys});
 if(!subs.length)return null;
 const sent:Outbox['sent']={};
 for(const [id,s] of Object.entries(previous?.sent||{})){
  if(now.getTime()-new Date(s.at).getTime()>7*86400000)continue;   // old sends are forgotten
  if(isNote(id)){sent[id]=s;continue;}                                 // a planned message already sent stays sent
  const r=await store.get('reminders',id);if(!r)continue;
  if(r.scheduledFor===s.for){if(!r.deliveredVia.includes('push')&&(r.status==='scheduled'||r.status==='snoozed'))await markDelivered(store,id,'push',new Date(s.at)).catch(()=>null);sent[id]=s;}
 }
 const profile=await ensureProfile(store);const signals=await behaviourSignals(store);
 const reminders=await store.list('reminders',{where:[{column:'status',op:'in',value:['scheduled','snoozed']}],orderBy:{column:'scheduled_for'},limit:MAX_ITEMS});
 const items:OutboxItem[]=[];
 for(const r of reminders){
  const t=await store.get('tasks',r.taskId);if(!t||t.status!=='open')continue;
  if(!t.remind?.on)continue;   // only reminders she switched on reach her phone
  const b=r.billId?await store.get('bills',r.billId):null;
  items.push({reminder:{id:r.id,taskId:r.taskId,billId:r.billId,status:r.status,scheduledFor:r.scheduledFor,kind:r.kind,message:r.message,attempts:r.attempts,deliveredAt:r.deliveredAt,deliveredVia:r.deliveredVia},
   task:{id:t.id,title:t.title,status:t.status,dueAt:t.dueAt,timing:t.timing,estimatedMinutes:t.estimatedMinutes},bill:b?{id:b.id,category:b.category}:null,own:t.remind.by==='you'&&r.scheduledFor===t.remind.at});
 }
 // Her choice of how Bear helps through the day (How your days work) decides what reaches her phone.
 const {commsFilter}=await import('../adaptive/comms.ts');const pushed=commsFilter(items,profile.temporal?.comms,profile.lifeRhythm.timezone||'Australia/Sydney');
 const planned=subs.some(x=>isApns(x.endpoint))?(await planMessages(store,now)).slice(0,120):undefined;
 return {v:1,userId:store.userId,builtAt:now.toISOString(),subs,...(planned?{planned}:{}),apns:previous?.apns||{okAt:null,fails:0},serverPush:previous?.serverPush??false,...(previous?.phone?{phone:previous.phone}:{}),profile:{lifeRhythm:profile.lifeRhythm,notification:profile.notification,dayMode:profile.dayMode,dayModeSetAt:profile.dayModeSetAt},signals,items:pushed,sent};
}

// A reminder sent later than this after its time would arrive at a moment that makes no sense, so it isn't sent by push (it is
// still on Home and in the app).
const LATE_LIMIT=12*3600e3;
const isNote=(id:string)=>/^(remind|brief|today|chase|watch|help)-/.test(id);
/** Phone notifications she has had today: sent by the server, scheduled by her iPhone itself (already due), and others sent
 *  outside the outbox (share replies). Her own chosen times count too, as they do in deliverOutbox. */
export function pushesOn(box:Pick<Outbox,'sent'|'planned'|'phone'|'profile'>,now:Date,extra:{id:string;at:string}[]=[]):number{
 const tz=(box.profile as Profile|undefined)?.lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);const on=(at:string)=>todayISO(tz,new Date(at))===today&&Date.parse(at)<=now.getTime();
 const seen=new Set<string>();let n=0;
 for(const [id,s] of Object.entries(box.sent||{}))if(on(s.at)){seen.add(id);n++;}
 const phoneHas=new Set(box.phone?.ids||[]);
 for(const m of box.planned||[])if(!seen.has(m.id)&&phoneHas.has(m.id)&&on(m.at)){seen.add(m.id);n++;}
 for(const x of extra)if(!seen.has(x.id)&&on(x.at)){seen.add(x.id);n++;}
 return n;
}
/** Of what the background watcher just found, what may go to her phone now: only what could go wrong without her (a message
 *  that may not have gone, a reply running out of time), one per job, not in quiet hours, within the day's allowance (the
 *  urgent one included). "Bear's keeping an eye on it" stays in the app: reassurance isn't worth an interruption. */
export function noticesToPush<N extends {taskId:string;kind:string}>(notices:N[],box:Pick<Outbox,'sent'|'planned'|'phone'|'profile'>,now:Date,extra:{id:string;at:string}[]=[]):N[]{
 const p=box.profile as Profile|undefined;if(!p?.notification?.pushEnabled||inQuiet(p,now))return [];
 let n=pushesOn(box,now,extra);const out:N[]=[];const jobs=new Set<string>();
 const recent=(id:string)=>[...Object.entries(box.sent||{}).map(([k,s])=>({id:k,at:s.at})),...extra].some(x=>x.id===id&&now.getTime()-Date.parse(x.at)<20*3600e3);
 for(const x of notices){if(x.kind!=='reconcile_send'&&x.kind!=='escalate')continue;if(jobs.has(x.taskId)||recent(`watch-${x.taskId}`))continue;
  if(!mayPushNow({kind:x.kind==='escalate'?'escalate':'reconcile',essential:true},n))break;
  out.push(x);jobs.add(x.taskId);n++;}
 return out;
}
/** The outbox with share replies already pushed today counted as sent, so the day's limit includes them. */
export function withSharePushes<B extends Pick<Outbox,'sent'>>(box:B,extra:{id:string;at:string}[]):B{
 return extra.length?{...box,sent:{...Object.fromEntries(extra.map(x=>[x.id,{for:x.at,at:x.at}])),...box.sent}}:box;
}
const inQuiet=(p:Profile,now:Date)=>{const m=localParts(now,p.lifeRhythm.timezone||'Australia/Sydney').minuteOfDay;const q=p.notification;return q.quietStartMinute===q.quietEndMinute?false:q.quietStartMinute>q.quietEndMinute?m>=q.quietStartMinute||m<q.quietEndMinute:m>=q.quietStartMinute&&m<q.quietEndMinute;};
// Run by the scheduled job for one person. Same decision as the app itself (quiet hours, hard days, deadlines), one
// reminder per task, never the same reminder twice, a failed send is retried next run, dead push addresses are dropped.
export async function deliverOutbox(box:Outbox,send:PushSender,now=new Date(),opts:{apns?:boolean}={}):Promise<{box:Outbox;delivered:number;failed:number;changed:boolean}>{
 const profile=box.profile as Profile;const today=todayISO(profile.lifeRhythm.timezone||'Australia/Sydney',now);const dayMode=activeDayMode(profile,today);
 let delivered=0,failed=0,changed=false;const seenTasks=new Set<string>();const gone=new Set<string>();const sent={...box.sent};
 const items=box.items.map(i=>({...i,reminder:{...i.reminder}}));
 // Browsers get reminders as before; the iPhone gets Bear's planned messages (below), which include those same reminders.
 const web=box.subs.filter(s=>!isApns(s.endpoint));
 for(const item of web.length?items:[]){
  if(seenTasks.has(item.task.id))continue;
  const prior=sent[sentKey(item.reminder)];if(prior&&prior.for===item.reminder.scheduledFor)continue;
  // One push per task per day at most: a task with several reminders lined up never buzzes again and again.
  if(!item.own&&Object.values(sent).some(s=>s.task===item.task.id&&now.getTime()-new Date(s.at).getTime()<20*3600000)){seenTasks.add(item.task.id);continue;}
  // Never before its time, and not hours afterwards at a time that makes no sense (the job doesn't always run on the dot).
  const late=now.getTime()-Date.parse(item.reminder.scheduledFor);
  const dueSoon=item.task.timing!=='flexible'&&!!item.task.dueAt&&(daysBetween(today,item.task.dueAt.slice(0,10))??9)<=1;
  if(late<0||late>(item.own||dueSoon?LATE_LIMIT:3*3600e3))continue;
  const d=decide({reminder:item.reminder as Reminder,task:item.task as Task,bill:item.bill as Bill|null,profile,dayMode,signals:box.signals,now,own:item.own});
  if(!d.deliver)continue;
  seenTasks.add(item.task.id);let ok=false;
  for(const s of web){if(gone.has(s.endpoint))continue;
   let r:'sent'|'gone'|'failed';try{r=await send(s,{title:'Load Bear',body:d.message,url:reminderUrl({billId:item.bill?.id||null,reminder:item.reminder as Reminder}),tag:item.reminder.id});}catch{r='failed';}
   if(r==='sent')ok=true;else if(r==='gone')gone.add(s.endpoint);}
  if(ok){delivered++;changed=true;sent[item.reminder.id]={for:item.reminder.scheduledFor,at:now.toISOString(),task:item.task.id};item.reminder.deliveredAt=item.reminder.deliveredAt||now.toISOString();item.reminder.deliveredVia=[...new Set([...item.reminder.deliveredVia,'push' as const])];}
  else failed++;
 }
 // The iPhone: what Bear planned, once each, when it's due. Planned within her limits already; checked again here against
 // today's quiet hours, a hard day, and two a day (a third only for something due within a day).
 // The phone schedules its own (exact, works offline): the server sends only what was planned after its last sync. A phone that
 // was told the server is sending (an older build) gets everything.
 const phoneHas=new Set(box.phone?.ids||[]);
 const phones=opts.apns&&(box.phone||box.serverPush)?box.subs.filter(s=>isApns(s.endpoint)):[];let apns=box.apns||{okAt:null,fails:0};
 if(phones.length){
  const tz=profile.lifeRhythm.timezone||'Australia/Sydney';
  const today2=todayISO(tz,now);let todayCount=Object.values(sent).filter(s=>todayISO(tz,new Date(s.at))===today2).length;
  for(const m of (box.planned||[]).filter(n=>Date.parse(n.at)<=now.getTime()).sort((a,b)=>a.at.localeCompare(b.at))){
   if(sent[m.id]||phoneHas.has(m.id))continue;
   if(now.getTime()-Date.parse(m.at)>(m.essential||m.own?LATE_LIMIT:3*3600e3))continue;          // too late to be useful now
   if(!m.own){
    if(inQuiet(profile,now))continue;
    if(!m.essential&&(dayMode==='chaos'||dayMode==='wiped'))continue;
    if(todayCount>=(m.essential?3:2))continue;
    if(m.taskId&&Object.values(sent).some(s=>s.task===m.taskId&&now.getTime()-new Date(s.at).getTime()<20*3600e3))continue;
   }
   let ok=false,anyFail=false;
   for(const s of phones){if(gone.has(s.endpoint))continue;
    let r:'sent'|'gone'|'failed';try{r=await send(s,{title:m.title,body:m.body,url:m.url,tag:m.id,taskId:m.taskId,category:m.category,thread:m.kind==='brief'||m.kind==='today'||m.kind==='help'?'bear':'reminders'});}catch{r='failed';}
    if(r==='sent')ok=true;else if(r==='gone')gone.add(s.endpoint);else anyFail=true;}
   changed=true;
   if(ok){delivered++;todayCount++;sent[m.id]={for:m.at,at:now.toISOString(),...(m.taskId?{task:m.taskId}:{})};apns={okAt:now.toISOString(),fails:0};}
   else if(anyFail){failed++;apns={...apns,fails:apns.fails+1,failAt:now.toISOString()};}
  }
 }
 if(gone.size)changed=true;
 return {box:{...box,items,sent,apns,subs:box.subs.filter(s=>!gone.has(s.endpoint))},delivered,failed,changed};
}
