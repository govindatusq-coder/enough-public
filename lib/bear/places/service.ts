// Places, their links and "What can I do here?", on top of the store. Places live in her profile (no new table); the phone gets
// a digest of what is actionable where, and keeps visit history to itself.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {todayISO} from '../domain/dates.ts';
import {listsOf} from '../board/logic.ts';
import {routingContext} from '../lists/service.ts';
import {buildDigest,type PlaceDigest} from './digest.ts';
import {whatCanIDoHere,type HereResult} from './nearby.ts';
import {shopsAround,type AroundPlace} from './around.ts';
import {afterDueAt} from '../services/checkin.ts';
import {HOME_RADIUS_M,atHome} from './context.ts';
import {actionable,isSensitive,type ErrandTask} from './errands.ts';
import {PLACE_KINDS,clampRadius,emptyBook,errandKindOf,kindFromCategory,remindLabel,type Place,type PlaceBook} from './model.ts';

const TZ='Australia/Sydney';
export async function placeBook(store:BearStore):Promise<PlaceBook>{const p=await ensureProfile(store);return p.places?{...emptyBook(),...p.places}:emptyBook();}
async function saveBook(store:BearStore,book:PlaceBook){const p=await ensureProfile(store);await store.update('profiles',p.id,{places:book,revision:p.revision+1});return book;}
const newId=()=>crypto.randomUUID();

export const placeInput=z.object({name:z.string().trim().min(1).max(80),lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),
 radiusM:z.number().int().min(50).max(2000).optional(),address:z.string().trim().max(200).nullable().optional(),category:z.string().max(60).nullable().optional(),
 kind:z.enum(PLACE_KINDS).optional(),source:z.enum(['apple_maps','manual']).default('apple_maps'),travelMinutes:z.number().int().min(0).max(240).nullable().optional()}).strict();
export const linkInput=z.object({placeId:z.string().min(1).max(80),listId:z.string().min(1).max(80).nullable().optional(),taskId:z.string().min(1).max(80).nullable().optional()}).strict()
 .refine(v=>!!v.listId!==!!v.taskId,{message:'Link a list or a task'});
export const placePatch=z.object({name:z.string().trim().min(1).max(80).optional(),radiusM:z.number().int().min(50).max(2000).optional(),
 travelMinutes:z.number().int().min(0).max(240).nullable().optional(),hours:z.string().trim().max(120).nullable().optional(),off:z.boolean().optional(),
 lat:z.number().min(-90).max(90).optional(),lng:z.number().min(-180).max(180).optional(),address:z.string().trim().max(200).nullable().optional()}).strict();

// A place she confirmed. The same point picked twice (within 60 m, same name) is the same place, not a second one.
export async function addPlace(store:BearStore,input:z.infer<typeof placeInput>,now=new Date()):Promise<{book:PlaceBook;place:Place}>{
 const book=await placeBook(store);
 const same=book.places.find(p=>p.name.toLowerCase()===input.name.toLowerCase()&&Math.abs(p.lat-input.lat)<0.0006&&Math.abs(p.lng-input.lng)<0.0006);
 if(same)return {book,place:same};
 const at=now.toISOString();
 const place:Place={id:newId(),name:input.name,kind:input.kind||kindFromCategory(input.category||null,input.name),lat:input.lat,lng:input.lng,radiusM:clampRadius(input.radiusM),
  address:input.address??null,source:input.source,travelMinutes:input.travelMinutes??null,hours:null,createdAt:at,updatedAt:at};
 return {book:await saveBook(store,{...book,places:[...book.places,place]}),place};
}
export async function updatePlace(store:BearStore,id:string,patch:z.infer<typeof placePatch>,now=new Date()){
 const book=await placeBook(store);const p=book.places.find(x=>x.id===id);if(!p)return null;
 const next:Place={...p,...(patch.name?{name:patch.name}:{}),...(patch.radiusM?{radiusM:clampRadius(patch.radiusM)}:{}),...(patch.travelMinutes!==undefined?{travelMinutes:patch.travelMinutes}:{}),
  ...(patch.hours!==undefined?{hours:patch.hours?{text:patch.hours,by:'user' as const}:null}:{}),...(patch.lat!==undefined&&patch.lng!==undefined?{lat:patch.lat,lng:patch.lng}:{}),
  ...(patch.address!==undefined?{address:patch.address}:{}),updatedAt:now.toISOString()};
 const off=patch.off===undefined?book.off:patch.off?[...new Set([...book.off,id])]:book.off.filter(x=>x!==id);
 return saveBook(store,{...book,places:book.places.map(x=>x.id===id?next:x),off});
}
// Removing a place removes its links too (they mean nothing without it). Lists and tasks are untouched.
export async function removePlace(store:BearStore,id:string){const book=await placeBook(store);
 return saveBook(store,{...book,places:book.places.filter(p=>p.id!==id),links:book.links.filter(l=>l.placeId!==id),off:book.off.filter(x=>x!==id),feedback:book.feedback.filter(f=>f.placeId!==id)});}
export async function linkPlace(store:BearStore,input:z.infer<typeof linkInput>,now=new Date()){
 const book=await placeBook(store);if(!book.places.some(p=>p.id===input.placeId))return null;
 const existing=book.links.find(l=>l.placeId===input.placeId&&(input.listId?l.listId===input.listId:l.taskId===input.taskId));
 if(existing)return saveBook(store,{...book,links:book.links.map(l=>l.id===existing.id?{...l,enabled:true}:l),off:book.off.filter(x=>x!==input.placeId)});
 return saveBook(store,{...book,links:[...book.links,{id:newId(),placeId:input.placeId,listId:input.listId??null,taskId:input.taskId??null,enabled:true,createdAt:now.toISOString()}],off:book.off.filter(x=>x!==input.placeId)});
}
export async function setLink(store:BearStore,id:string,enabled:boolean){const book=await placeBook(store);if(!book.links.some(l=>l.id===id))return null;return saveBook(store,{...book,links:book.links.map(l=>l.id===id?{...l,enabled}:l)});}
export async function unlink(store:BearStore,id:string){const book=await placeBook(store);return saveBook(store,{...book,links:book.links.filter(l=>l.id!==id)});}
export async function setCooldown(store:BearStore,minutes:number){const book=await placeBook(store);return saveBook(store,{...book,cooldownMin:Math.round(Math.min(24*60,Math.max(30,minutes)))});}

// "Useful here" / "Wrong time or place". Wrong is narrow (that task, that place) and lapses after 12 hours.
export async function placeFeedback(store:BearStore,f:{placeId:string|null;taskId:string|null;verdict:'useful'|'wrong'},now=new Date()){
 const book=await placeBook(store);const until=f.verdict==='wrong'?new Date(now.getTime()+12*3600e3).toISOString():null;
 const keep=book.feedback.filter(x=>!(x.placeId===f.placeId&&x.taskId===f.taskId)&&(!x.until||Date.parse(x.until)>now.getTime())).slice(-80);
 return saveBook(store,{...book,feedback:[...keep,{...f,at:now.toISOString(),until}]});
}

const errandOf=(t:Task):ErrandTask&{estimatedMinutes?:number}=>({id:t.id,title:t.title,status:t.status,listId:t.listId??null,alsoIn:t.alsoIn??null,snoozedUntil:t.snoozedUntil??null,
 readiness:t.readiness??null,dueAt:t.dueAt,dueTime:t.dueTime??null,delegation:t.delegation?{status:t.delegation.status,to:t.delegation.to}:null,
 sharedOut:t.sharedOut?{mode:t.sharedOut.mode,to:t.sharedOut.to}:null,collection:t.collection??null,sensitive:isSensitive(t.title+' '+(t.notes||'')),estimatedMinutes:t.estimatedMinutes});
async function context(store:BearStore){
 const profile=await ensureProfile(store);const tasks=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).map(errandOf);
 return {profile,tasks,lists:listsOf(profile).map(l=>({id:l.id,title:l.title})),tz:profile.lifeRhythm?.timezone||TZ};
}
// Everything the phone needs, in one go: the place digest, and her lists as Drop Bear sees them for the share-sheet preview.
// A deadline reminder she switched on, for the phone to schedule itself (so it arrives on time with nothing else running).
export interface PhoneReminder{id:string;taskId:string;at:string;title:string;body:string;url:string}
export async function nativeSync(store:BearStore,now=new Date()):Promise<{digest:PlaceDigest;routing:Awaited<ReturnType<typeof routingContext>>;today:string;tz:string;reminders:PhoneReminder[]}>{
 const {profile,tasks,lists,tz}=await context(store);const book=profile.places?{...emptyBook(),...profile.places}:emptyBook();
 const digest=buildDigest(book,tasks,lists,{tz,quiet:profile.notification},now);
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const fmt=(iso:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:tz,weekday:'short',day:'numeric',month:'short'}).format(new Date(iso));
 const reminders:PhoneReminder[]=open.filter(t=>t.remind?.on&&t.remind.at&&Date.parse(t.remind.at)>now.getTime()&&t.dueAt).map(t=>{
  const sensitive=isSensitive(t.title+' '+(t.notes||''));const due=fmt(`${t.dueAt}T12:00:00Z`);
  return {id:`remind-${t.id}-${Date.parse(t.remind!.at!).toString(36)}`,taskId:t.id,at:t.remind!.at!,url:`/bear/brain/${encodeURIComponent(t.id)}?remind=1`,
   title:sensitive?'Something on your list is due soon':t.title,body:`Due ${due}.${t.remind!.reasons[0]&&!sensitive?' '+t.remind!.reasons[0]:''}`};});
 // After the due date, for a reminder she switched on: "Did you get to it?" with Done ✓ on the notification.
 const quiet={startMinute:profile.notification.quietStartMinute,endMinute:profile.notification.quietEndMinute};
 for(const t of open){if(!t.remind?.on||!t.dueAt)continue;const at=afterDueAt(t,tz,quiet);if(!at||Date.parse(at)<=now.getTime())continue;
  const sensitive=isSensitive(t.title+' '+(t.notes||''));
  reminders.push({id:`remind-${t.id}-after-${Date.parse(at).toString(36)}`,taskId:t.id,at,url:`/bear/brain/${encodeURIComponent(t.id)}?checkin=1`,
   title:'Did you get to it?',body:sensitive?'Something on your list was due today. Tick it off, or move the date.':`${t.title}. Tick it off, or move the date.`});}
 return {digest,routing:await routingContext(store),today:todayISO(tz,now),tz,reminders};
}
// How the shops around her are found. Tests swap in fixtures (no network).
let aroundLookup:(here:{lat:number;lng:number})=>Promise<AroundPlace[]>=shopsAround;
export function setAroundLookup(fn:typeof aroundLookup){aroundLookup=fn;}
export async function hereFor(store:BearStore,input:{here:{lat:number;lng:number;accuracyM:number|null}|null;placeId:string|null;minutes:number|null;askFuel:boolean;skip?:string[]},now=new Date(),
 opts:{around?:(here:{lat:number;lng:number})=>Promise<AroundPlace[]>}={}):Promise<HereResult>{
 const {profile,tasks,lists,tz}=await context(store);const book=profile.places?{...emptyBook(),...profile.places}:emptyBook();
 // Where she is (not a place she picked): also the real shops around her, from the map. If that lookup fails she still gets
 // an answer from her saved places, and is told the shops couldn't be checked.
 // At home, the shops around aren't looked up at all.
 const around=input.here&&!input.placeId&&!atHome(book.home,input.here)?await (opts.around||aroundLookup)(input.here).catch(()=>null):undefined;
 return whatCanIDoHere({...input,tz,around},book,tasks,lists,now);
}
// The errands at one place, for the notification's "compact group" page.
export async function errandsHere(store:BearStore,placeId:string,now=new Date()){
 const s=await nativeSync(store,now);const p=s.digest.places.find(x=>x.id===placeId);return p?{place:{id:p.id,name:p.name,off:p.off},groups:p.groups}:null;
}

// Which lists and tasks can have a place reminder, and how the action is worded for each. A list qualifies when what is in it
// (or its name) is something you'd do at a shop; fuel never does (that stays in "What can I do here?").
// Lists about a time or a way of working (Night Time, Phone Calls, Waiting on Others…) never get a location action, whatever is
// in them: "buy a present online" in Night Time isn't an errand at a shop. "When I'm Out", "When Places Are Open" and her own
// lists can, when what's in them is something you'd do at a shop.
const NOT_A_PLACE=new Set(['night','calls','followup','aspire','waiting','quiet','longer','quick','before','after','business','bear_prep','someone','just_me','capacity','wellbeing','goals','money','work']);
export async function remindable(store:BearStore){
 const {profile,tasks,lists}=await context(store);const today=todayISO(profile.lifeRhythm?.timezone||TZ);
 const lists2=lists.filter(l=>!NOT_A_PLACE.has(l.id)).map(l=>{const items=tasks.filter(t=>t.listId===l.id&&actionable(t,today));const kind=errandKindOf(l.title)||mostCommon(items.map(t=>errandKindOf(t.title)));
  return {id:l.id,title:l.title,label:remindLabel(kind),kind};}).filter(x=>x.label);
 return {lists:lists2};
}
function mostCommon<T>(xs:(T|null)[]):T|null{const m=new Map<T,number>();for(const x of xs)if(x)m.set(x,(m.get(x)||0)+1);let best:T|null=null,n=0;for(const [k,v] of m)if(v>n){best=k;n=v;}return n>=1?best:null;}

// "It's ready to collect" (or not, or collected). Collected never completes the task by itself: she still ticks it off.
export const collectionInput=z.object({status:z.enum(['not_ready','ready','collected']),placeId:z.string().max(80).nullable().optional(),holdUntil:z.string().datetime({offset:true}).nullable().optional()}).strict();
export async function setCollection(store:BearStore,taskId:string,input:z.infer<typeof collectionInput>,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t)return null;
 return store.update('tasks',taskId,{collection:{status:input.status,placeId:input.placeId??t.collection?.placeId??null,holdUntil:input.holdUntil??null,confirmedAt:input.status==='ready'?now.toISOString():t.collection?.confirmedAt??null,by:'user'}});
}

// Home: saved where she is when she says "I'm at home" (or forgotten). Only her own say-so sets it; Bear never guesses it.
export const homeInput=z.object({lat:z.number().min(-90).max(90),lng:z.number().min(-180).max(180),accuracyM:z.number().min(0).max(100000).nullable().default(null)}).strict();
export async function setHome(store:BearStore,input:z.infer<typeof homeInput>,now=new Date()){
 const book=await placeBook(store);
 return saveBook(store,{...book,home:{lat:input.lat,lng:input.lng,radiusM:Math.round(Math.max(HOME_RADIUS_M,Math.min(input.accuracyM??0,300))),setAt:now.toISOString()}});
}
export async function forgetHome(store:BearStore){const book=await placeBook(store);return saveBook(store,{...book,home:null});}
