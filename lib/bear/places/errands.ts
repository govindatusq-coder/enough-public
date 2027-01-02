// Which of her responsibilities can actually be acted on at a place, right now. One canonical task throughout: this only reads
// tasks and lists, it never copies them, and nothing here ever completes anything (a visit is evidence she was nearby, no more).
//
// A prompt needs an open, relevant and actionable item: groceries still on an active list, a parcel confirmed ready for
// collection. Done, dropped, snoozed, waiting, handed-over and not-yet-ready things are left out, so a finished list or a
// collected parcel can never cause a prompt.
import type {PlaceBook,Place} from './model.ts';

// The parts of a task this needs (the stored Task has many more).
export interface ErrandTask{id:string;title:string;status:string;listId?:string|null;alsoIn?:string[]|null;snoozedUntil?:string|null;restUntil?:string|null;
 readiness?:'needs_info'|'waiting'|null;notes?:string|null;dueAt?:string|null;dueTime?:string|null;
 delegation?:{status:string;to:string}|null;sharedOut?:{mode:'info'|'action'|'transfer';to:string}|null;
 collection?:Collection|null;sensitive?:boolean}
export interface ErrandList{id:string;title:string}
// A parcel or order waiting to be picked up. Only `ready` (she said so, or a notice said so) makes it actionable; `holdUntil`
// is the real cut-off when it goes back.
export interface Collection{status:'not_ready'|'ready'|'collected';placeId:string|null;holdUntil:string|null;confirmedAt:string|null;by:'user'|'notice'}

export interface ErrandGroup{key:string;kind:'list'|'task';listId:string|null;taskId:string|null;title:string;count:number;url:string;
 sensitive:boolean;
 // A real cut-off today or soon (collection hold), so the visit layer can treat a NEW one as worth an exception to the cooldown.
 deadline:{at:string;label:string}|null}

// Health, money and legal things are worded generically on the lock screen.
const SENSITIVE=/\b(prescription|script|pharmacy|chemist|medication|medicine|doctor|gp\b|clinic|pathology|blood test|test results?|pregnan\w*|contracept\w*|ivf|fertility|mental health|psych\w*|counsell?\w*|therap\w*|std|sti\b|hiv|condoms?|lawyer|legal|court|centrelink|debt|loan|overdue|divorce|custody)\b/i;
export const isSensitive=(text:string)=>SENSITIVE.test(text);

// Is it hers to do now? Handed to someone who accepted it (or transferred outright) means the previous owner isn't reminded.
export function actionable(t:ErrandTask,today:string){
 if(t.status!=='open')return false;
 if(t.snoozedUntil&&t.snoozedUntil>today)return false;
 if(t.restUntil&&t.restUntil>today)return false;   // a routine's next round, resting until its day
 if(t.readiness==='waiting'||t.readiness==='needs_info')return false;
 if(t.delegation&&['ACCEPTED','COMPLETED'].includes(t.delegation.status))return false;
 if(t.sharedOut?.mode==='transfer')return false;   // given away outright. Only asked (not yet accepted): still hers
 if(t.collection&&t.collection.status!=='ready')return false;   // not ready yet, or already collected
 return true;
}
const inList=(t:ErrandTask,listId:string)=>t.listId===listId||(t.alsoIn||[]).includes(listId);

// Everything actionable at one place, grouped: one group per linked list (with its count) and one per linked or
// waiting-there task. `now` decides whether a collection hold has already passed (then it's not actionable here any more).
export function errandsAt(place:Place,book:PlaceBook,tasks:ErrandTask[],lists:ErrandList[],today:string,now:Date):ErrandGroup[]{
 const out:ErrandGroup[]=[];const seen=new Set<string>();
 for(const link of book.links.filter(l=>l.placeId===place.id&&l.enabled)){
  if(link.listId){const list=lists.find(l=>l.id===link.listId);if(!list)continue;
   const items=tasks.filter(t=>inList(t,list.id)&&actionable(t,today));if(!items.length)continue;
   items.forEach(t=>seen.add(t.id));
   const sensitive=isSensitive(list.title)||items.some(t=>t.sensitive||isSensitive(t.title));
   out.push({key:`list:${list.id}`,kind:'list',listId:list.id,taskId:null,title:list.title,count:items.length,url:`/bear/brain?open=${encodeURIComponent(list.id)}`,sensitive,deadline:null});}
  else if(link.taskId){const t=tasks.find(x=>x.id===link.taskId);if(!t||seen.has(t.id)||!actionable(t,today))continue;
   if(t.collection?.holdUntil&&Date.parse(t.collection.holdUntil)<=now.getTime())continue;
   seen.add(t.id);out.push(taskGroup(t));}
 }
 // A parcel confirmed ready at this place counts even without a separate link: saying where it waits is the link.
 for(const t of tasks)if(!seen.has(t.id)&&t.collection?.placeId===place.id&&actionable(t,today)&&!(t.collection.holdUntil&&Date.parse(t.collection.holdUntil)<=now.getTime())){seen.add(t.id);out.push(taskGroup(t));}
 // Everything here was linked by her (or she said the parcel waits here), so it counts whatever kind of place it is.
 return out;
}
function taskGroup(t:ErrandTask):ErrandGroup{
 const hold=t.collection?.status==='ready'&&t.collection.holdUntil?{at:t.collection.holdUntil,label:'held until '+t.collection.holdUntil}:null;
 const title=t.collection?.status==='ready'?collectTitle(t.title):t.title;
 return {key:`task:${t.id}`,kind:'task',listId:null,taskId:t.id,title,count:1,url:`/bear/brain/${encodeURIComponent(t.id)}`,sensitive:!!t.sensitive||isSensitive(t.title),deadline:hold};
}
const collectTitle=(s:string)=>/parcel|package/i.test(s)?'parcel ready for pickup':/order/i.test(s)?'order ready for pickup':s.charAt(0).toLowerCase()+s.slice(1);

// The words for one prompt: "Woolies list + parcel ready for pickup". Anything sensitive makes the whole line generic.
// A region event only says she was near the place (perhaps driving past), so the title asks rather than asserts.
export function promptLine(placeName:string,groups:ErrandGroup[]):{title:string;body:string}{
 if(groups.some(g=>g.sensitive))return {title:'Something to do near here?',body:'Open Load Bear to see what you could do while you’re nearby.'};
 const parts=groups.slice(0,3).map(g=>g.kind==='list'?`${g.title} list${g.count>1?` (${g.count})`:''}`:g.title);
 const more=groups.length>3?` + ${groups.length-3} more`:'';
 return {title:`Near ${placeName}?`,body:parts.join(' + ')+more+'.'};
}
