// A reminder as a Calendar alert: an .ics event at the time Bear picked, with an alert at that moment. iPhone Calendar fires it on
// time with nothing else running, so it works even in app builds that can't send notifications. The link is signed (so it can't
// be used to make arbitrary calendar files) and carries only the title and times; opening it needs no sign-in.
import {createHash,createHmac} from 'node:crypto';
import {isSensitive} from '../places/errands.ts';

export interface CalItem{t:string;at:string;due:string|null;u:string;k:string}
const b64u=(s:string)=>Buffer.from(s,'utf8').toString('base64url');
const sign=(secret:string,d:string)=>createHmac('sha256',secret).update('bear-ics:'+d).digest('base64url').slice(0,32);
export function calendarLink(origin:string,secret:string|null,item:CalItem):string|null{
 if(!secret)return null;const d=b64u(JSON.stringify({...item,t:isSensitive(item.t)?'Something on your list':item.t}));
 return `${origin}/api/bear/reminders/ics?d=${d}&s=${sign(secret,d)}`;
}
export function readCalendarLink(secret:string|null,d:string,s:string):CalItem|null{
 if(!secret||!d||!s||sign(secret,d)!==s)return null;
 try{const v=JSON.parse(Buffer.from(d,'base64url').toString('utf8'));return typeof v?.t==='string'&&typeof v?.at==='string'?v:null;}catch{return null;}
}
const esc=(s:string)=>s.replace(/[\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
const utc=(iso:string)=>new Date(iso).toISOString().replace(/[-:]/g,'').replace(/\.\d{3}/,'');
export function reminderIcs(item:CalItem,origin:string):string{
 const end=new Date(Date.parse(item.at)+15*60e3).toISOString();const url=origin+item.u;
 const due=item.due?new Intl.DateTimeFormat('en-AU',{timeZone:'Australia/Sydney',weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(item.due)):null;
 const uid=createHash('sha256').update(item.k).digest('hex').slice(0,24)+'@loadbear';
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Load Bear//Reminders//EN','METHOD:PUBLISH','BEGIN:VEVENT',`UID:${uid}`,`DTSTAMP:${utc(new Date(0).toISOString())}`,
  `DTSTART:${utc(item.at)}`,`DTEND:${utc(end)}`,`SUMMARY:${esc('Load Bear: '+item.t)}`,`DESCRIPTION:${esc(`${due?`Due ${due}. `:''}Open it in Load Bear: ${url}`)}`,`URL:${url}`,
  'BEGIN:VALARM','ACTION:DISPLAY',`DESCRIPTION:${esc(item.t)}`,'TRIGGER:-PT0M','END:VALARM','END:VEVENT','END:VCALENDAR'].join('\r\n')+'\r\n';
}
