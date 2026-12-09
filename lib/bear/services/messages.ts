// Everything Bear will say on her phone over the next four weeks, worked out in one place: deadline reminders (opening straight
// to the last step when Bear has prepared it), "Did you get to it?" after a due date, the weekly note she chose a time for,
// a "today" note on busy days, and "no reply yet" chases. Worked out whenever she uses Bear, then delivered either by the phone
// itself (scheduled ahead) or by Load Bear's server (iPhone notifications), so nothing depends on her opening the app again.
//
// The limits are the same for every kind: never in her quiet hours (moved to when they end), at most two a day (a third only
// for something due within a day), one per task a day, and her "How your days work" choice still decides (only when open:
// none; important only: just what's due within a day; a daily check-in: one a day). A reminder at a time she chose herself
// (her time, Urgent, an early reminder) is hers: it goes at exactly that time, never moved, never dropped by a limit.
import type {BearStore} from '../store/store.ts';
import type {Profile,Task} from '../domain/types.ts';
import type {OppRecord} from '../systems/types.ts';
import {addDays,daysBetween,formatAU,localParts,todayISO,zonedDateTime} from '../domain/dates.ts';
import {ensureProfile} from './profile.ts';
import {afterDueAt} from './checkin.ts';
import {isSensitive} from '../places/errands.ts';
import {nudgeAbout} from '../domain/nudge.ts';
import {decide,settle} from '../systems/opportunities.ts';
import {recordBehaviour} from './behaviour.ts';
import {ATTENTION,arbitrateDay,type AttentionKind} from '../attention/arbiter.ts';
import {waitContract,warnOn} from '../rre/monitor.ts';
import {doneHistory} from '../understand/history.ts';
import {KEEP_DAYS} from '../memory/context.ts';
import type {DoneJob} from '../understand/repeats.ts';

const TZ='Australia/Sydney';
export type MessageKind='remind'|'checkin'|'brief'|'today'|'chase'|'watch'|'help';
export interface Message{id:string;kind:MessageKind;taskId:string|null;at:string;title:string;body:string;url:string;
 // BEAR_REMIND gives the notification its Done ✓ / Snooze / Move the date buttons.
 category:'BEAR_REMIND'|null;essential:boolean;
 // A time she chose herself: sent exactly then, whatever Bear's limits say.
 own?:boolean;
 // Proactive Help: which help it is about (for counting what helps; never shown).
 help?:{oppId:string;systemId:string;cycle:string;knowledge:string;engagement:string|null;arm:string|null}}
export interface BriefPrefs{on:boolean;weekday:number;minute:number;today:boolean;todayMinute:number}
export const BRIEF_DEFAULT:BriefPrefs={on:true,weekday:0,minute:19*60,today:true,todayMinute:7*60+45};
export const DAILY_CAP=ATTENTION.pushPerDay;
export const briefOf=(p:Pick<Profile,'brief'>):BriefPrefs=>({...BRIEF_DEFAULT,...(p.brief||{})});
const WEEKDAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];

// ---------- the limits ----------
const inQuiet=(q:{startMinute:number;endMinute:number},m:number)=>q.startMinute===q.endMinute?false:q.startMinute>q.endMinute?m>=q.startMinute||m<q.endMinute:m>=q.startMinute&&m<q.endMinute;
const KIND:Record<MessageKind,AttentionKind>={remind:'due',today:'brief',brief:'brief',checkin:'checkin',chase:'chase',watch:'escalate',help:'help'};
const attentionKind=(m:Message):AttentionKind=>m.own?'own':KIND[m.kind];
export function fitMessages(cands:Message[],o:{tz:string;quiet:{startMinute:number;endMinute:number};now:Date;cap?:number;comms?:string|null}):Message[]{
 const cap=o.cap??DAILY_CAP;if(o.comms==='only_when_open')return [];
 const moved:Message[]=[];
 for(const m of cands){
  if(m.own){if(Date.parse(m.at)>o.now.getTime()&&o.comms!=='only_when_open')moved.push(m);continue;}
  let at=m.at;const p=localParts(at,o.tz);
  // In quiet hours: when they end (the same morning, or the next one if they started tonight).
  if(inQuiet(o.quiet,p.minuteOfDay)){const day=o.quiet.startMinute>o.quiet.endMinute&&p.minuteOfDay>=o.quiet.startMinute?addDays(p.date,1):p.date;at=zonedDateTime(day,o.quiet.endMinute,o.tz);}
  if(Date.parse(at)<=o.now.getTime())continue;
  if(o.comms==='important_only'&&!m.essential)continue;
  moved.push({...m,at:new Date(at).toISOString()});
 }
 const byDay=new Map<string,Message[]>();for(const m of moved){const d=todayISO(o.tz,new Date(m.at));(byDay.get(d)||byDay.set(d,[]).get(d)!).push(m);}
 // The same rule as everywhere Bear can interrupt her (lib/bear/attention/arbiter.ts): hers always; one per job; two of Bear's a
 // day, a third only for something due within a day; one a day if she chose a daily check-in.
 const out:Message[]=[];
 for(const list of byDay.values()){
  const cands=[...list].sort((a,b)=>a.at.localeCompare(b.at)).map(m=>({id:m.id,kind:attentionKind(m),taskId:m.taskId,essential:m.essential,m}));
  for(const c of arbitrateDay(cands,{cap,onlyOne:o.comms==='daily_checkin'}).show)out.push(c.m);
 }
 return out.sort((a,b)=>a.at.localeCompare(b.at));
}

// ---------- what Bear has ready ----------
// The last step she takes on something Bear prepared, in her words: what the reminder offers and what it opens.
export function readyStep(t:Pick<Task,'rre'|'agent'|'id'>):{label:string;url:string}|null{
 const id=encodeURIComponent(t.id);
 if(t.agent?.draft&&['drafted','needs_review','ready','captured','clarified'].includes(String(t.agent.milestone))&&!t.agent.waitingFor)return {label:'Review & send',url:`/bear/brain/${id}?open=compose`};
 const ex=t.rre?.execution;if(!ex?.prepared||!['ready_for_review','awaiting_approval'].includes(ex.state))return null;
 const k=ex.prepared.kind;
 const label=k==='draft'?'Review & send':k==='bill'?'Pay':k==='call'?'Book':k==='form'?'Check & submit':k==='shopping'||k==='shortlist'?'Choose & order':'Confirm';
 return {label,url:`/bear/brain/${id}?ready=1`};
}
// "Bear set it up": Bear prepared it, drafted it or filled the form before she finished it.
export const setUpByBear=(t:Pick<Task,'rre'|'agent'|'prepared'|'preparedForm'>)=>!!(t.rre?.execution?.prepared||t.agent?.draft||t.prepared||t.preparedForm);

// ---------- working it all out ----------
const sens=(t:Task)=>isSensitive(t.title+' '+(t.notes||''));
const nameOf=(t:Task)=>sens(t)?'Something on your list':t.title;
const short=(s:string,n=40)=>s.length>n?s.slice(0,n-1).trimEnd()+'…':s;
const fmtDay=(day:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(new Date(`${day}T12:00:00Z`)).replace(',','');
const first=(s:string|null)=>(s||'').trim().split(/\s+/)[0]||'them';

// What she finished lately (and whether Bear set it up), for the weekly note's "You got 9 things done this week".
export interface Done{at:string;bear:boolean}
export function buildMessages(input:{tasks:Task[];profile:Profile;now:Date;done?:Done[];horizonDays?:number;history?:DoneJob[];env?:Record<string,string|undefined>}):Message[]{
 const {tasks,profile,now}=input;const tz=profile.lifeRhythm?.timezone||TZ;const today=todayISO(tz,now);
 const quiet={startMinute:profile.notification.quietStartMinute,endMinute:profile.notification.quietEndMinute};
 const horizon=input.horizonDays??28;const end=addDays(today,horizon);
 const open=tasks.filter(t=>t.status==='open'&&!t.isDemo);const out:Message[]=[];
 const essentialAt=(t:Task,at:string)=>!!t.dueAt&&t.timing!=='flexible'&&(daysBetween(todayISO(tz,new Date(at)),t.dueAt.slice(0,10))??9)<=1;

 // Deadline reminders she has on. When Bear has done its part, the reminder brings the finished work.
 for(const t of open){if(!t.remind?.on||!t.remind.at||!t.dueAt||Date.parse(t.remind.at)<=now.getTime())continue;
  const ready=readyStep(t);const due=fmtDay(t.dueAt.slice(0,10));
  out.push({id:`remind-${t.id}-${Date.parse(t.remind.at).toString(36)}`,kind:'remind',taskId:t.id,at:t.remind.at,category:'BEAR_REMIND',essential:essentialAt(t,t.remind.at),own:t.remind.by==='you',
   title:sens(t)?'Something on your list is due soon':t.title,
   body:ready?`Bear has it ready: ${ready.label}. Due ${due}.`:`Due ${due}.${t.remind.reasons?.[0]&&!sens(t)?' '+t.remind.reasons[0]:''}`,
   url:ready?.url||`/bear/brain/${encodeURIComponent(t.id)}?remind=1`});}

 // Afterwards: "Did you get to it?", one tap ticks it off.
 for(const t of open){if(!t.remind?.on||!t.dueAt)continue;const at=afterDueAt(t,tz,quiet);if(!at||Date.parse(at)<=now.getTime())continue;
  out.push({id:`remind-${t.id}-after-${Date.parse(at).toString(36)}`,kind:'checkin',taskId:t.id,at,category:'BEAR_REMIND',essential:false,
   title:'Did you get to it?',body:sens(t)?'Something on your list was due today. Tick it off, or move the date.':`${t.title}. Tick it off, or move the date.`,url:`/bear/brain/${encodeURIComponent(t.id)}?checkin=1`});}

 const brief=briefOf(profile);
 const dueOn=(day:string)=>open.filter(t=>t.dueAt?.slice(0,10)===day);
 // The weekly note: the week ahead, what Bear has ready, and (for the week just finished) what she got done.
 if(brief.on){
  const wd=new Date(`${today}T12:00:00Z`).getUTCDay();let day=addDays(today,(brief.weekday-wd+7)%7);
  for(;day<=end;day=addDays(day,7)){
   const at=zonedDateTime(day,brief.minute,tz);if(Date.parse(at)<=now.getTime())continue;
   const from=addDays(day,1),to=addDays(day,7);
   const week=open.filter(t=>t.dueAt&&t.dueAt.slice(0,10)>=from&&t.dueAt.slice(0,10)<=to).sort((a,b)=>(a.dueAt||'').localeCompare(b.dueAt||''));
   const parts:string[]=[];
   if(week.length){const named=week.slice(0,2).map(t=>`${short(nameOf(t),32)} (${formatAU(t.dueAt!.slice(0,10),'weekday').slice(0,3)})`);
    parts.push(`${week.length===1?'1 thing':`${week.length} things`} this week: ${named.join(', ')}${week.length>2?` and ${week.length-2} more`:''}.`);
    const r=readyStep(week[0]);if(r)parts.push(week[0].rre?.execution?.prepared?.kind==='steps'?'I’ve made a start on the first one.':'I’ve done most of the first one.');}
   else parts.push('Nothing due this week.');
   // What she got done in the seven days before the note. Nothing gets ticked off without her opening Bear (which works this
   // out again), so the count is right when the note arrives.
   const since=Date.parse(at)-7*864e5;const done=(input.done||[]).filter(x=>Date.parse(x.at)>since);const bear=done.filter(x=>x.bear).length;
   if(done.length)parts.push(`You got ${done.length} ${done.length===1?'thing':'things'} done this week${bear?`, and Bear set up ${bear} of them`:''}.`);
   if(!week.length&&!done.length)continue;   // nothing to say: no buzz
   out.push({id:`brief-${day}`,kind:'brief',taskId:null,at,category:null,essential:false,title:'Your week',body:parts.join(' '),url:'/bear/brain?week=1'});
  }
 }
 // A "today" note on busy days (three or more things due), first thing.
 if(brief.today)for(let d=today;d<=addDays(today,13);d=addDays(d,1)){
  const due=dueOn(d);if(due.length<3)continue;const at=zonedDateTime(d,brief.todayMinute,tz);if(Date.parse(at)<=now.getTime())continue;
  const ready=due.find(t=>readyStep(t));
  out.push({id:`today-${d}`,kind:'today',taskId:null,at,category:null,essential:false,title:'Busy day today',
   body:`${due.length} things due today: ${due.slice(0,2).map(t=>short(nameOf(t),30)).join(', ')}${due.length>2?` and ${due.length-2} more`:''}.${ready?` ${short(nameOf(ready),30)} is ready for you to check.`:''}`,url:'/bear/brain'});
 }
 // Chasing for her: two, five and nine days after she started waiting on someone, at 10 am.
 for(const t of open){
  const who=t.agent?.milestone==='waiting_person'&&t.agent.waitingFor&&t.agent.waitingFor!=='a reply'?t.agent.waitingFor:null;
  const waitingList=!t.agent&&!t.delegation&&(t.listId==='waiting'||t.listId==='followup');
  if(!who&&!waitingList)continue;
  const since=who?(t.agent!.handoffs.filter(h=>['provider_confirmed','user_reported'].includes(h.state)).map(h=>h.updatedAt).sort().pop()||t.updatedAt):t.createdAt;
  const start=todayISO(tz,new Date(since));
  for(const n of [2,5,9]){const at=zonedDateTime(addDays(start,n),10*60,tz);if(Date.parse(at)<=now.getTime())continue;
   out.push({id:`chase-${t.id}-${n}`,kind:'chase',taskId:t.id,at,category:null,essential:false,
    title:who?`No reply from ${first(who)} yet`:'Still waiting?',
    body:sens(t)?'Still waiting to hear back about something on your list? Bear can draft a quick nudge.':who?`${first(who)} hasn’t replied ${short(nudgeAbout(t.title),48)}. Want Bear to draft a quick nudge?`:`Still waiting to hear back ${short(nudgeAbout(t.title),48)}? Bear can draft a quick nudge.`,
    url:`/bear/brain/${encodeURIComponent(t.id)}?chase=1`});break;}
 }
 // Waiting on something with a date to protect (lib/bear/rre/monitor.ts): the day before the last safe day to switch, Bear
 // warns, worked out ahead so the phone has it without her opening the app. For a reply Bear's agent is waiting on, the same
 // warning two days before her boundary. Each is withdrawn by itself once the wait is over (the plan is rebuilt each time).
 for(const t of open){
  const c=waitContract(t,today);const day=c?warnOn(c):null;
  if(c&&day&&day>=today&&day<=end){const at=zonedDateTime(day,10*60,tz);
   if(Date.parse(at)>now.getTime())out.push({id:`watch-${t.id}-${day}`,kind:'watch',taskId:t.id,at,category:null,essential:!!c.outcomeBy,
    title:sens(t)?'Something you’re waiting on':c.kind==='delivery'?'Has it arrived?':'Still no reply?',
    body:sens(t)?'Something on your list may need another way. Open Bear to see.':c.fallback?`If “${short(nameOf(t),40)}” hasn’t ${c.kind==='delivery'?'come':'been answered'} by ${fmtDay(c.fallback.actBy)}, you can still ${c.fallback.label.charAt(0).toLowerCase()+c.fallback.label.slice(1)} in time for ${fmtDay(c.outcomeBy!)}.`
     :`“${short(nameOf(t),40)}” is still waiting${c.outcomeBy?` and ${fmtDay(c.outcomeBy)} is close`:''}. A quick chase?`,
    url:`/bear/brain/${encodeURIComponent(t.id)}`});continue;}
  const s=t.agent;const boundary=s?.milestone==='waiting_person'?s.facts?.boundary?.value?.slice(0,10):null;
  if(s&&boundary&&!s.slot){const d=addDays(boundary,-2);const at=zonedDateTime(d,10*60,tz);
   if(d<=end&&Date.parse(at)>now.getTime())out.push({id:`watch-${t.id}-${d}`,kind:'watch',taskId:t.id,at,category:null,essential:true,
    title:`No reply from ${first(s.waitingFor)} yet`,body:sens(t)?'Time is getting short on something you’re waiting to hear about.':`Time is getting short ${short(nudgeAbout(t.title),48)}. A quick nudge or another way?`,
    url:`/bear/brain/${encodeURIComponent(t.id)}?chase=1`});}
 }
 // Proactive Help (when she turned it on): at most one a day, not two days running, in a window she chose, of something Bear has
 // ready or a question worth asking. It opens that help in Bear Helps. On a Sunday it brings her week, the weekly note gives way.
 if(profile.proactive?.on)for(const o of decide({profile,tasks,now,done:input.history,env:input.env},Math.min(7,horizon+1))){
  out.push({id:`help-${o.id}~${o.date}`,kind:'help',taskId:null,at:o.at!,category:null,essential:false,title:o.title,body:o.body,url:`/bear/helps?help=${encodeURIComponent(o.id)}`,
   help:{oppId:o.id,systemId:o.systemId,cycle:o.cycle,knowledge:o.knowledge,engagement:o.engagement||null,arm:o.arm||null}});
  if(o.systemId==='025'){const i=out.findIndex(m=>m.id===`brief-${o.date}`);if(i>=0)out.splice(i,1);}
 }
 return fitMessages(out.filter(m=>todayISO(tz,new Date(m.at))<=end),{tz,quiet,now,comms:profile.temporal?.comms??null});
}

// Finished in the last fortnight: one count per task still marked done (never examples), as My Wins counts them.
export async function recentDone(store:BearStore,now:Date):Promise<Done[]>{
 const since=new Date(now.getTime()-14*864e5).toISOString();
 const cs=(await store.list('completions',{orderBy:{column:'completed_at',ascending:false},limit:500})).filter(c=>c.completedAt>=since);
 const done=new Map((await store.list('tasks',{where:[{column:'status',value:'done'}],limit:5000})).map(t=>[t.id,t]));
 const seen=new Set<string>();const out:Done[]=[];
 for(const c of cs){const t=done.get(c.taskId);if(!t||t.isDemo||seen.has(c.taskId))continue;seen.add(c.taskId);out.push({at:c.completedAt,bear:setUpByBear(t)});}
 return out;
}
export async function planMessages(store:BearStore,now=new Date()):Promise<Message[]>{
 let profile=await ensureProfile(store);
 const tasks=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 if(profile.proactive?.on){const settled=settle(profile,now);if(settled)profile=await store.update('profiles',profile.id,{oppHistory:settled});}
 const history=profile.proactive?.on?await doneHistory(store,now,KEEP_DAYS.history).catch(()=>[]):[];
 const ms=buildMessages({tasks,profile,now,done:await recentDone(store,now).catch(()=>[]),history,env:process.env});
 // Proactive Help remembers what it has lined up, so tomorrow's plan knows today's went (and stays quiet). A plan that changed
 // before its time is withdrawn, never counted, and any answer it replaced comes back. Written onto a fresh copy of her profile,
 // touching only Bear's own planned entries, so an answer she gave meanwhile is never overwritten.
 if(profile.proactive?.on||profile.oppHistory){
  const read=profile.oppHistory||{};const planned=new Map(ms.filter(m=>m.kind==='help'&&m.help).map(m=>[m.help!.oppId,m]));
  const fresh=await ensureProfile(store);const h={...(fresh.oppHistory||{})};let changed=false;
  const same=(a?:OppRecord,b?:OppRecord)=>JSON.stringify(a)===JSON.stringify(b);
  for(const [id,x] of Object.entries(h)){if(x.state!=='offered'||Date.parse(x.at)<=now.getTime()||planned.has(id))continue;
   if(x.prev)h[id]=x.prev;else delete h[id];changed=true;}
  for(const [id,m] of planned){const was=h[id];if(!same(was,read[id]))continue;   // she answered while this was being worked out
   if(was?.state==='offered'&&was.at===m.at)continue;
   const prev=was?.state==='offered'?was.prev:was?{state:was.state,at:was.at,...(was.n?{n:was.n}:{}),...(was.sent?{sent:was.sent}:{})}:undefined;
   h[id]={state:'offered',at:m.at,sent:m.at,...(was?.state==='ignored'||was?.n?{n:was.n||1}:{}),...(prev?{prev}:{})};changed=true;
   await recordBehaviour(store,'proactive',{event:'help_planned',...m.help},now).catch(()=>null);}
  if(changed)await store.update('profiles',fresh.id,{oppHistory:h});
 }
 return ms;
}
// The week, as the weekly note opens it: what's due in the next seven days (with what Bear has ready), and what she got done.
export async function weekView(store:BearStore,now=new Date()){
 const profile=await ensureProfile(store);const tz=profile.lifeRhythm?.timezone||TZ;const today=todayISO(tz,now);const end=addDays(today,7);
 const open=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).filter(t=>!t.isDemo&&t.dueAt&&t.dueAt.slice(0,10)>=today&&t.dueAt.slice(0,10)<=end).sort((a,b)=>(a.dueAt||'').localeCompare(b.dueAt||''));
 const done=(await recentDone(store,now)).filter(d=>Date.parse(d.at)>now.getTime()-7*864e5);
 return {items:open.slice(0,12).map(t=>{const r=readyStep(t);return {taskId:t.id,title:nameOf(t),due:t.dueAt!.slice(0,10),ready:r?.label||null,url:r?.url||`/bear/brain/${encodeURIComponent(t.id)}`};}),
  more:Math.max(0,open.length-12),done:done.length,bear:done.filter(d=>d.bear).length};
}
export {WEEKDAYS};
