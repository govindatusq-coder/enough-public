// Outlook mail and calendar lookups through Microsoft Graph, used only when she connected Outlook and granted the matching
// permission. Every write carries Bear's own key in a hidden property, so a send can be found again in Sent Items: that is
// the only thing treated as proof it went. All network goes through an injected fetch (tests use a local stand-in).
import type {Fetch} from '../calendar/graph.ts';

// A named single-value extended property (documented Graph pattern) that holds Bear's idempotency key on the message.
export const KEY_PROP='String {6d4a3c1e-1f7b-4e0e-9a51-2b8d0c6f7a10} Name LoadBearKey';
export interface MailDraft{to:string;subject:string;body:string;threadId?:string|null}
export type SendResult={state:'provider_confirmed';ref:string}|{state:'unknown';ref:string|null}|{state:'failed';error:string;retrySafe:boolean};
export interface Mailer{account:string;send(d:MailDraft,key:string):Promise<SendResult>;findSent(key:string):Promise<{found:true;ref:string}|{found:false}|'unknown'>}
export interface MeetingLookup{cancelledMeeting(words:string[],now:Date):Promise<{subject:string;start:string|null;attendees:{name:string;email:string}[]}|null|'unavailable'>}

export class GraphMailer implements Mailer,MeetingLookup{
 readonly account='Outlook';
 private base:string;private getToken:(force:boolean)=>Promise<string>;private f:Fetch;
 constructor(base:string,getToken:(force:boolean)=>Promise<string>,f:Fetch){this.base=base;this.getToken=getToken;this.f=f;}
 private async call(path:string,init:RequestInit={}){
  const go=async(force:boolean)=>this.f(this.base+path,{...init,headers:{...(init.headers||{}),Authorization:'Bearer '+await this.getToken(force),'Content-Type':'application/json'}});
  let res=await go(false);if(res.status===401)res=await go(true);return res;
 }
 async findSent(key:string){
  const filter=encodeURIComponent(`singleValueExtendedProperties/Any(ep: ep/id eq '${KEY_PROP}' and ep/value eq '${key}')`);
  try{const res=await this.call(`/me/mailFolders/sentitems/messages?$filter=${filter}&$select=id&$top=1`);if(!res.ok)return 'unknown' as const;
   const j=await res.json() as {value?:{id:string}[]};return j.value?.[0]?{found:true as const,ref:j.value[0].id}:{found:false as const};}catch{return 'unknown' as const;}
 }
 // Reconcile first: if this exact message is already in Sent Items, it is never sent again.
 async send(d:MailDraft,key:string):Promise<SendResult>{
  const prior=await this.findSent(key);if(prior!=='unknown'&&prior.found)return {state:'provider_confirmed',ref:prior.ref};
  if(!d.to.includes('@'))return {state:'failed',error:'no_recipient',retrySafe:true};
  const message={subject:d.subject.slice(0,250),body:{contentType:'text',content:d.body.slice(0,20000)},toRecipients:[{emailAddress:{address:d.to}}],
   singleValueExtendedProperties:[{id:KEY_PROP,value:key}]};
  let draftId:string;
  try{const path=d.threadId?`/me/messages/${encodeURIComponent(d.threadId)}/createReply`:'/me/messages';
   const res=await this.call(path,{method:'POST',body:JSON.stringify(d.threadId?{message}:message)});
   if(!res.ok)return {state:'failed',error:`graph_${res.status}`,retrySafe:true};draftId=((await res.json()) as {id:string}).id;
   if(d.threadId){const up=await this.call(`/me/messages/${encodeURIComponent(draftId)}`,{method:'PATCH',body:JSON.stringify({body:message.body,toRecipients:message.toRecipients,singleValueExtendedProperties:message.singleValueExtendedProperties})});if(!up.ok)return {state:'failed',error:`graph_${up.status}`,retrySafe:true};}
  }catch{return {state:'failed',error:'network',retrySafe:true};}
  // From here the send may have happened even if we never hear back: that is 'unknown', checked again before any retry.
  try{const s=await this.call(`/me/messages/${encodeURIComponent(draftId)}/send`,{method:'POST'});if(s.status>=400&&s.status<500)return {state:'failed',error:`graph_${s.status}`,retrySafe:true};}
  catch{return {state:'unknown',ref:draftId};}
  const after=await this.findSent(key);return after!=='unknown'&&after.found?{state:'provider_confirmed',ref:after.ref}:{state:'unknown',ref:draftId};
 }
 // What's coming up in her calendar (title and day only), for Proactive Help to prepare for: cancelled and private events are
 // skipped. Days are read on her clock (Graph returns times in the zone asked for).
 async upcomingEvents(now:Date,days:number,tz:string):Promise<{id:string;title:string;date:string}[]|'unavailable'>{
  const from=now.toISOString(),to=new Date(now.getTime()+days*864e5).toISOString();
  try{const res=await this.call(`/me/calendarView?startDateTime=${from}&endDateTime=${to}&$select=id,subject,start,isAllDay,isCancelled,sensitivity&$orderby=start/dateTime&$top=200`,{headers:{Prefer:`outlook.timezone="${tz}"`}});
   if(!res.ok)return 'unavailable';
   const j=await res.json() as {value?:{id?:string;subject?:string;isCancelled?:boolean;sensitivity?:string;start?:{dateTime?:string}}[]};
   return (j.value||[]).filter(e=>e.id&&e.subject&&!e.isCancelled&&e.sensitivity!=='private'&&e.sensitivity!=='confidential'&&/^\d{4}-\d{2}-\d{2}/.test(e.start?.dateTime||''))
    .map(e=>({id:e.id!.slice(-40),title:e.subject!.slice(0,200),date:e.start!.dateTime!.slice(0,10)}));
  }catch{return 'unavailable';}
 }
 // A cancelled meeting whose subject shares words with what she said, within the last 60 days or the next 60.
 async cancelledMeeting(words:string[],now:Date){
  const from=new Date(now.getTime()-60*864e5).toISOString(),to=new Date(now.getTime()+60*864e5).toISOString();
  try{const res=await this.call(`/me/calendarView?startDateTime=${from}&endDateTime=${to}&$select=subject,isCancelled,start,attendees,organizer&$top=200`);
   if(!res.ok)return 'unavailable' as const;
   const j=await res.json() as {value?:{subject?:string;isCancelled?:boolean;start?:{dateTime?:string};attendees?:{emailAddress?:{name?:string;address?:string}}[]}[]};
   const want=words.map(w=>w.toLowerCase()).filter(w=>w.length>3);
   const hit=(j.value||[]).filter(e=>e.isCancelled||/^cancel+ed:/i.test(e.subject||'')).find(e=>want.some(w=>(e.subject||'').toLowerCase().includes(w)));
   if(!hit)return null;
   return {subject:(hit.subject||'').replace(/^cancel+ed:\s*/i,''),start:hit.start?.dateTime||null,attendees:(hit.attendees||[]).map(a=>({name:a.emailAddress?.name||'',email:a.emailAddress?.address||''})).filter(a=>a.email.includes('@'))};
  }catch{return 'unavailable' as const;}
 }
}
