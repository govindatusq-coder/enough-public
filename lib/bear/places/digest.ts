// What the phone needs to decide, on its own and offline, whether arriving near a place is worth one notification: her places,
// what is actionable at each right now, her quiet hours, and any time-critical "leave by" reminders. Rebuilt whenever lists,
// ownership, readiness or places change, and handed to the iPhone app, which reconciles its alerts against it.
import {localParts,todayISO} from '../domain/dates.ts';
import {node,schedule,type Goal} from '../agent/goals.ts';
import {errandsAt,isSensitive,type ErrandGroup,type ErrandList,type ErrandTask} from './errands.ts';
import type {PlaceBook,PlaceKind} from './model.ts';

export interface DigestPlace{id:string;name:string;kind:PlaceKind;lat:number;lng:number;radiusM:number;off:boolean;groups:ErrandGroup[]}
// A time-based reminder that must not wait for an arrival (a parcel going back at 5 pm): the phone schedules it by the clock.
export interface TimedReminder{id:string;at:string;title:string;body:string;url:string;taskId:string;placeId:string|null;leaveBy:string;holdUntil:string}
export interface PlaceDigest{v:1;at:string;tz:string;quiet:{startMinute:number;endMinute:number};cooldownMin:number;places:DigestPlace[];timed:TimedReminder[];hash:string}

// Collecting takes a few minutes, and a queue or parking can add more. Travel is her own estimate for the place, else 20 min.
export const COLLECT_MIN=10,QUEUE_BUFFER_MIN=10,DEFAULT_TRAVEL_MIN=20,HEADS_UP_MIN=15;

// The latest she can leave and still make a cut-off, using the same backwards scheduling as every other responsibility
// (latest safe start = due − lead − transit − handover). Unknown travel is the default estimate, and is said to be one.
export function leaveBy(holdUntil:string,travelMinutes:number|null,now:Date):{leaveBy:string;estimated:boolean}|null{
 const g:Goal={id:'collect',title:'Collect',endpoint:'collect',endpoints:['collect'],riskTier:'Lower',conditions:{},version:1,log:[],
  nodes:[node({id:'collect',title:'Collect',workflowKey:'K',routeKey:'MAP',requires:{kinds:[],subject:'collected'},dueAt:holdUntil,leadMinutes:COLLECT_MIN,transitMinutes:travelMinutes??DEFAULT_TRAVEL_MIN,handoverMinutes:QUEUE_BUFFER_MIN})]};
 const at=schedule(g,now).nodes[0].latestSafeEscalation;return at?{leaveBy:at,estimated:travelMinutes==null}:null;
}
const hhmm=(iso:string,tz:string)=>{const p=localParts(iso,tz);const h=p.hour%12||12;return `${h}:${String(p.minute).padStart(2,'0')} ${p.hour<12?'am':'pm'}`;};

export function buildDigest(book:PlaceBook,tasks:ErrandTask[],lists:ErrandList[],opts:{tz:string;quiet:{quietStartMinute:number;quietEndMinute:number}},now:Date):PlaceDigest{
 const today=todayISO(opts.tz,now);const off=new Set(book.off);
 const places:DigestPlace[]=book.places.map(p=>({id:p.id,name:p.name,kind:p.kind,lat:p.lat,lng:p.lng,radiusM:p.radiusM,off:off.has(p.id),groups:off.has(p.id)?[]:errandsAt(p,book,tasks,lists,today,now)}));
 // Leave-by reminders for anything confirmed ready with a real hold time, wherever it waits (a place she saved, or not).
 const timed:TimedReminder[]=[];
 for(const t of tasks){const c=t.collection;if(t.status!=='open'||c?.status!=='ready'||!c.holdUntil)continue;
  if(Date.parse(c.holdUntil)<=now.getTime())continue;
  const place=c.placeId?book.places.find(p=>p.id===c.placeId)||null:null;if(place&&off.has(place.id))continue;
  const lb=leaveBy(c.holdUntil,place?.travelMinutes??null,now);if(!lb)continue;
  const fire=new Date(Math.max(now.getTime()+60000,Date.parse(lb.leaveBy)-HEADS_UP_MIN*60000)).toISOString();
  if(Date.parse(lb.leaveBy)<now.getTime())continue;   // already past the last sensible departure: Lighten Load says so instead
  const sensitive=!!t.sensitive||isSensitive(t.title);const where=place?` at ${place.name}`:'';
  timed.push({id:`leave-${t.id}-${c.holdUntil}`,at:fire,leaveBy:lb.leaveBy,holdUntil:c.holdUntil,taskId:t.id,placeId:place?.id||null,url:`/bear/brain/${encodeURIComponent(t.id)}`,
   title:sensitive?'Something to collect today':`Leave by ${hhmm(lb.leaveBy,opts.tz)} to collect it`,
   body:sensitive?'Open Load Bear to see the details.':`${t.title}${where} is held until ${hhmm(c.holdUntil,opts.tz)}.${lb.estimated?' (Travel time is an estimate.)':''}`});}
 const body={places,timed,quiet:{startMinute:opts.quiet.quietStartMinute,endMinute:opts.quiet.quietEndMinute},cooldownMin:book.cooldownMin,tz:opts.tz};
 return {v:1,at:now.toISOString(),...body,hash:hashOf(JSON.stringify(body))};
}
// A short stable fingerprint so the phone can tell whether anything changed (not a security hash).
export function hashOf(s:string){let h=2166136261;for(let i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return (h>>>0).toString(36);}
