// Route adapters: for each of the 23 routes, turn the verified fields Bear holds into the exact destination state, so the
// one button opens something already filled in, never a blank screen or a block of text. Pure (no network): the provider
// call itself (Outlook send, calendar write) happens in the execution layer, behind the mandate guard.
// Rules that hold for every route:
//  - only documented link forms (mailto:, tel:, sms:, Google Maps search URL, a calendar file, an http(s) page we verified);
//  - nothing sensitive in a URL beyond what the destination needs (no bank details, no health notes, no credentials);
//  - a field Bear could not verify is listed in `missing`, and the button is held or opens the fallback with it marked.
import {createHash} from 'node:crypto';
import {ROUTES,type RouteKey,type Transport} from './routes.ts';

export interface RoutePayload{
 taskId?:string;title?:string;
 // C / Q: message
 to?:string|null;subject?:string;body?:string;
 // TEL: a number and where it came from (an unverified number is never dialled)
 phone?:string|null;phoneSource?:'contacts'|'official'|'said'|null;
 // MAP / T / K: a verified place
 place?:string|null;mode?:'driving'|'transit'|'walking'|null;
 // CAL: one occurrence; a series edit only when she explicitly asked for one
 date?:string|null;time?:string|null;endTime?:string|null;location?:string|null;series?:boolean;seriesRequested?:boolean;key?:string;
 // S / O / F / H / X / W / M / Y / B: a page and where it came from
 url?:string|null;urlSource?:'research'|'official'|'bill'|'provider'|null;searchFor?:string|null;
 // Y / M: payment details shown in Bear (never put in a link)
 payee?:string|null;amount?:string|null;reference?:string|null;
 // Q / R / V / A: the selected items only
 items?:string[];
 // D: a self-contained delegation package
 recipient?:string|null;scope?:string|null;checklist?:string[];fallbackDeadline?:string|null;acceptanceMeans?:string|null;portalUrl?:string|null;
}
export interface Prepared{route:RouteKey;button:string;transport:Transport;href:string|null;inApp:string|null;fields:Record<string,string>;missing:string[];verified:boolean;note:string|null;
 ics?:string|null;delegationPackage?:DelegationPackage|null}
export interface DelegationPackage{scope:string;checklist:string[];portalUrl:string|null;fallbackDeadline:string|null;acceptanceMeans:string;recipient:string|null}

const enc=encodeURIComponent;
const isHttp=(u:string|null|undefined):u is string=>!!u&&/^https:\/\/[^\s/]+\.[^\s]+$/i.test(u);
const pad=(n:number)=>String(n).padStart(2,'0');
const icsEsc=(s:string)=>s.replace(/[\\;,]/g,m=>'\\'+m).replace(/\n/g,'\\n');
// One VEVENT, never a recurrence rule: a single occurrence stays a single occurrence. Floating local time (no TZID) so it
// lands at the stated hour in her own calendar's time zone.
export function icsFor(p:{title:string;date:string;time?:string|null;endTime?:string|null;location?:string|null;key:string}):string{
 const d=p.date.replace(/-/g,'');const uid=createHash('sha256').update(p.key).digest('hex').slice(0,24)+'@loadbear';
 const start=p.time?`DTSTART:${d}T${p.time.replace(':','')}00`:`DTSTART;VALUE=DATE:${d}`;
 const endT=p.time?(p.endTime||(()=>{const [h,m]=p.time!.split(':').map(Number);const e=h*60+m+60;return `${pad(Math.floor(e/60)%24)}:${pad(e%60)}`;})()):null;
 const nextDay=(()=>{const x=new Date(p.date+'T12:00:00Z');x.setUTCDate(x.getUTCDate()+1);return x.toISOString().slice(0,10).replace(/-/g,'');})();
 const end=p.time?`DTEND:${d}T${endT!.replace(':','')}00`:`DTEND;VALUE=DATE:${nextDay}`;
 return ['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Load Bear//EN','BEGIN:VEVENT',`UID:${uid}`,'DTSTAMP:20260101T000000Z',start,end,`SUMMARY:${icsEsc(p.title)}`,...(p.location?[`LOCATION:${icsEsc(p.location)}`]:[]),'END:VEVENT','END:VCALENDAR'].join('\r\n');
}
const base=(route:RouteKey,transport:Transport):Prepared=>({route,button:ROUTES[route].button,transport,href:null,inApp:null,fields:{},missing:[],verified:true,note:null});

export function prepareRoute(route:RouteKey,p:RoutePayload):Prepared{
 switch(route){
  case 'C':{const r=base('C','mailto');const to=p.to&&p.to.includes('@')?p.to:'';
   if(!p.subject)r.missing.push('subject');if(!p.body)r.missing.push('message');
   r.fields={to,subject:p.subject||'',body:p.body||''};if(!to)r.note='To is left open: choose who it goes to.';
   r.href=`mailto:${to?enc(to):''}?subject=${enc(p.subject||'')}&body=${enc(p.body||'')}`;r.inApp=p.taskId?`/bear/brain/${p.taskId}?open=compose`:null;return r;}
  case 'TEL':{const r=base('TEL','tel');const ok=!!p.phone&&(p.phoneSource==='contacts'||p.phoneSource==='official');
   if(!ok){r.missing.push('a verified number');r.verified=false;r.note='Bear only dials a number from your contacts or an official source.';return r;}
   r.href=`tel:${p.phone!.replace(/[^\d+]/g,'')}`;r.fields={number:p.phone!};return r;}
  case 'MAP':{const r=base('MAP','maps');if(!p.place){r.missing.push('the place');return r;}
   r.href=`https://www.google.com/maps/dir/?api=1&destination=${enc(p.place)}${p.mode?`&travelmode=${p.mode}`:''}`;r.fields={destination:p.place};r.note='Directions are for planning; they don’t show the trip happened.';return r;}
  case 'CAL':{const r=base('CAL','ics');
   if(p.series&&!p.seriesRequested){r.missing.push('a request to change the whole series');r.verified=false;r.note='Only this occurrence changes unless you ask for the whole series.';return r;}
   if(!p.title)r.missing.push('title');if(!p.date||!/^\d{4}-\d{2}-\d{2}$/.test(p.date))r.missing.push('a verified date');if(r.missing.length)return r;
   r.ics=icsFor({title:p.title!,date:p.date!,time:p.time||null,endTime:p.endTime||null,location:p.location||null,key:p.key||`${p.taskId}|${p.date}|${p.time}`});
   r.href='data:text/calendar;charset=utf-8,'+enc(r.ics);r.fields={title:p.title!,date:p.date!,...(p.time?{time:p.time}:{}),...(p.location?{location:p.location}:{})};return r;}
  case 'D':{const r=base('D','in_app');const pkg:DelegationPackage={scope:p.scope||p.title||'',checklist:p.checklist||[],portalUrl:isHttp(p.portalUrl)?p.portalUrl:null,fallbackDeadline:p.fallbackDeadline||null,
    acceptanceMeans:p.acceptanceMeans||'Saying yes means you take this part on until it’s done.',recipient:p.recipient||null};
   if(!pkg.scope)r.missing.push('what they’re taking on');if(!pkg.recipient)r.note='Choose who to ask in Share Bear.';
   r.delegationPackage=pkg;r.inApp=p.taskId?`/bear/brain/${p.taskId}?share=1`:null;r.fields={scope:pkg.scope,...(pkg.fallbackDeadline?{fallback:pkg.fallbackDeadline}:{})};return r;}
  case 'Q':case 'R':case 'V':case 'A':{const r=base(route,'share');const items=p.items||[];if(!items.length)r.missing.push('what to share');
   r.fields={text:items.map(i=>`• ${i}`).join('\n')};r.note='Only what you picked is shared. The rest stays private.';return r;}
  case 'K':case 'P':case 'I':case 'L':case 'T':{const r=base(route,route==='T'&&p.place?'maps':'in_app');r.inApp=p.taskId?`/bear/brain/${p.taskId}`:null;
   if(route==='T'&&p.place)r.href=`https://www.google.com/maps/dir/?api=1&destination=${enc(p.place)}`;r.fields={...(p.place?{place:p.place}:{})};return r;}
  default:{
   // S, O, F, H, X, W, M, Y, B: a page in the browser. A verified page opens as is; otherwise a search, marked unverified.
   const r=base(route,'web');
   if(isHttp(p.url)&&p.urlSource){r.href=p.url;}
   else if(route==='Y'||route==='M'){r.note='Open your own banking app or the biller’s site: Bear never links to a bank.';}
   else{const q=p.searchFor||p.title||'';if(!q){r.missing.push('what to look for');return r;}r.href=`https://www.google.com/search?q=${enc(q)}${route==='S'?'&tbm=shop':''}`;r.verified=false;r.note='Bear hasn’t checked this page: it’s a search.';}
   if(route==='Y'||route==='M'){r.fields={...(p.payee?{payee:p.payee}:{}),...(p.amount?{amount:p.amount}:{}),...(p.reference?{reference:p.reference}:{})};if(!p.payee)r.missing.push('payee');if(route==='Y'&&!p.amount)r.missing.push('amount');}
   return r;}
 }
}
