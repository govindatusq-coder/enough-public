// Background watchers: durable "check at" times on open responsibilities, run on three triggers (a new capture, the app
// opening, the daily job). Each watch keeps next_check_at, latest_safe_escalation, a retry budget, the time zone and who is
// watching, and says plainly when it has no data access ("Bear can't see your Sent folder"). After a restart the first
// thing every run does is reconcile writes whose outcome is uncertain, before anything else is recomputed.
import {newId,type BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import type {Mailer} from './mail.ts';

export type WatchKind='reconcile_send'|'await_reply'|'escalate'|'delivery';
export interface Watch{id:string;kind:WatchKind;nodeId:string|null;nextCheckAt:string;latestSafeEscalation:string|null;retryBudget:number;attempts:number;
 timezone:string;watcher:string;dataAccess:boolean;status:'active'|'done'|'escalated'|'expired';note:string|null}
export interface Notice{taskId:string;text:string;kind:WatchKind}
const H=3600000;
export const newWatch=(w:Omit<Watch,'id'|'attempts'|'status'|'note'>&Partial<Pick<Watch,'note'>>):Watch=>({id:newId(),attempts:0,status:'active',note:null,...w});
export const dueWatches=(ws:Watch[],now:Date)=>ws.filter(w=>w.status==='active'&&Date.parse(w.nextCheckAt)<=now.getTime());
// Follow-ups back off (a day, then two, then three) and stop when the budget runs out; the escalation always lands before
// the latest safe moment, so a fallback is still possible when she hears about it.
export function backoff(w:Watch,now:Date):Watch{
 const attempts=w.attempts+1;const next=new Date(now.getTime()+Math.min(72,24*attempts)*H);
 const lse=w.latestSafeEscalation?Date.parse(w.latestSafeEscalation):null;
 const capped=lse&&next.getTime()>lse-2*H?new Date(Math.max(now.getTime()+H,lse-2*H)):next;
 return {...w,attempts,nextCheckAt:capped.toISOString(),status:attempts>=w.retryBudget?'expired':'active'};
}

export interface WatchDeps{mailer?:Mailer|null}
// One pass for one person. Reconciliation first (uncertain sends), then replies and escalations. Returns what to surface.
export async function runWatchers(store:BearStore,now:Date,deps:WatchDeps={}):Promise<{notices:Notice[];reconciled:number;checked:number}>{
 const tasks=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).filter(t=>t.agent?.watches?.length||t.agent?.handoffs?.some(h=>h.state==='unknown'));
 const notices:Notice[]=[];let reconciled=0,checked=0;
 // 1. Reconcile uncertain writes before anything else.
 for(const t of tasks){const s=t.agent!;let changed=false;
  for(const h of s.handoffs.filter(x=>x.state==='unknown'&&x.route==='C')){checked++;
   if(deps.mailer){const r=await deps.mailer.findSent(h.key).catch(()=>'unknown' as const);
    if(r!=='unknown'&&r.found){h.state='provider_confirmed';h.externalRef=r.ref;h.updatedAt=now.toISOString();h.history=[...h.history,{state:'provider_confirmed',at:h.updatedAt,note:'Found in Sent Items'}];
     s.milestone='waiting_person';s.waitingFor=s.facts.who?.value||'a reply';reconciled++;changed=true;
     s.watches=[...(s.watches||[]).filter(w=>w.kind!=='reconcile_send'),newWatch({kind:'await_reply',nodeId:'reply',nextCheckAt:new Date(now.getTime()+48*H).toISOString(),latestSafeEscalation:s.facts.boundary?.value?new Date(s.facts.boundary.value+'T00:00:00Z').toISOString():null,retryBudget:3,timezone:'Australia/Sydney',watcher:'bear',dataAccess:false})];}}
   else if(!(s.watches||[]).some(w=>w.kind==='reconcile_send'&&w.note==='no_access')){s.watches=[...(s.watches||[]),newWatch({kind:'reconcile_send',nodeId:'send',nextCheckAt:now.toISOString(),latestSafeEscalation:null,retryBudget:1,timezone:'Australia/Sydney',watcher:'you',dataAccess:false,note:'no_access'})];changed=true;
    notices.push({taskId:t.id,kind:'reconcile_send',text:`Did your message about “${t.title}” go? Bear can’t see your Sent folder, so it won’t send it again until you say.`});}
  }
  if(changed)await store.update('tasks',t.id,{agent:s});
 }
 // 2. Replies and escalations that are due.
 for(const t of await store.list('tasks',{where:[{column:'status',value:'open'}]})){const s=t.agent;if(!s?.watches?.length)continue;let changed=false;
  for(const w of dueWatches(s.watches,now)){checked++;const i=s.watches.findIndex(x=>x.id===w.id);
   if(w.kind==='await_reply'){
    if(s.slot||s.milestone==='agreed'||s.milestone==='recorded'){s.watches[i]={...w,status:'done'};changed=true;continue;}
    const lse=w.latestSafeEscalation?Date.parse(w.latestSafeEscalation):null;const close=lse!==null&&lse-now.getTime()<=48*H;
    notices.push({taskId:t.id,kind:close?'escalate':'await_reply',text:close?`No reply yet from ${s.waitingFor||'them'} about “${t.title}”, and time is getting short. A quick nudge or another way?`:`No reply from ${s.waitingFor||'them'} yet about “${t.title}”. Bear’s keeping an eye on it.`});
    s.watches[i]=close?{...backoff(w,now),status:'escalated'}:backoff(w,now);changed=true;continue;}
   if(w.kind==='reconcile_send'){s.watches[i]={...w,status:s.handoffs.some(h=>h.route==='C'&&h.state==='unknown')?'active':'done',nextCheckAt:new Date(now.getTime()+24*H).toISOString()};changed=true;continue;}
   s.watches[i]=backoff(w,now);changed=true;
  }
  if(changed)await store.update('tasks',t.id,{agent:s});
 }
 return {notices,reconciled,checked};
}
// Every agent-carried task that is waiting gets a watch; called after any action that starts waiting.
export function ensureReplyWatch(t:Task,now:Date):Watch[]{
 const s=t.agent!;const ws=s.watches||[];if(s.milestone!=='waiting_person'||ws.some(w=>w.kind==='await_reply'&&w.status==='active'))return ws;
 const boundary=s.facts.boundary?.value?new Date(s.facts.boundary.value+'T00:00:00Z').toISOString():null;
 return [...ws,newWatch({kind:'await_reply',nodeId:'reply',nextCheckAt:new Date(now.getTime()+48*H).toISOString(),latestSafeEscalation:boundary,retryBudget:3,timezone:'Australia/Sydney',watcher:'bear',dataAccess:false})];
}
