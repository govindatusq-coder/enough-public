// One useful prompt per visit. Runs ON THE PHONE (bundled into the iPhone app, executed by JavaScriptCore when iOS reports a
// region boundary crossing), so it works offline and keeps visit history on the device. Pure: state in, state out.
//
// A boundary crossing is evidence she was NEAR a place, not that she went in or stopped; the wording asks ("Near Woolies?").
// Nothing here completes anything: tapping a prompt only opens the list or errands.
//
// Jitter: iOS can report exit/enter pairs while she stays in a car park. Leaving and coming back within EXIT_CONFIRM_MIN is the
// same visit, and one visit never prompts twice. Across visits a per-place cooldown applies. A NEW real deadline at the place (a
// parcel that goes back at 5 pm, not seen in the last prompt) is the only exception; an ordinary re-entry or a changed count isn't.
import {promptLine} from './errands.ts';
import type {PlaceDigest} from './digest.ts';

export const EXIT_CONFIRM_MIN=10;        // hysteresis: out and back within this is the same visit
export const STALE_VISIT_HOURS=12;       // an "inside" visit with no exit for this long (a missed exit) is treated as over
const MIN=60000;

export interface Visit{id:string;placeId:string;enteredAt:string;exitedAt:string|null;notThisVisit:boolean;
 prompted:{at:string;noticeId:string;keys:string[];deadlines:string[]}|null}
export interface VisitState{v:1;visits:Record<string,Visit>;
 lastPrompt:Record<string,{at:string;keys:string[];deadlines:string[]}>;
 // "Turn off for this place" tapped on a notification: applied at once on the phone, then handed to the app to save.
 offLocal:string[];
 outbox:{kind:'turn_off'|'not_this_visit';placeId:string;visitId:string;at:string}[];
 // The last few decisions, so "why didn't I get a reminder?" has an answer. Place ids and reasons only; never coordinates.
 log:{at:string;placeId:string;what:string}[]}
export interface Notice{id:string;placeId:string;visitId:string;title:string;body:string;url:string;keys:string[];
 // Passive when it's only convenience; active when a real deadline is in it. Never time-sensitive or critical.
 level:'passive'|'active'}

export const emptyVisitState=():VisitState=>({v:1,visits:{},lastPrompt:{},offLocal:[],outbox:[],log:[]});
const t=(iso:string)=>Date.parse(iso);
const note=(s:VisitState,at:string,placeId:string,what:string)=>{s.log=[...s.log,{at,placeId,what}].slice(-40);};
const clone=(s:VisitState):VisitState=>JSON.parse(JSON.stringify(s));

// Minute of the day in her time zone (JavaScriptCore on iOS has the same Intl time zones as the browser).
export function minuteOfDay(at:Date,tz:string){const p=new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',minute:'numeric',hour12:false}).formatToParts(at);
 const get=(k:string)=>+(p.find(x=>x.type===k)?.value||0);return (get('hour')%24)*60+get('minute');}
export function inQuiet(q:{startMinute:number;endMinute:number},at:Date,tz:string){const m=minuteOfDay(at,tz);
 return q.startMinute===q.endMinute?false:q.startMinute>q.endMinute?m>=q.startMinute||m<q.endMinute:m>=q.startMinute&&m<q.endMinute;}

// Is this arrival part of the visit already under way?
function continuing(v:Visit|undefined,at:string){
 if(!v)return false;
 if(v.exitedAt)return t(at)-t(v.exitedAt)<EXIT_CONFIRM_MIN*MIN;
 return t(at)-t(v.enteredAt)<STALE_VISIT_HOURS*60*MIN;
}

export interface EnterResult{state:VisitState;notice:Notice|null;reason:string;visitId:string}
export function onEnter(state:VisitState,digest:PlaceDigest,placeId:string,at:string,ctx:{busy?:boolean}={}):EnterResult{
 const s=clone(state);const prev=s.visits[placeId];const same=continuing(prev,at);
 const visit:Visit=same?{...prev!,exitedAt:null}:{id:`${placeId}@${t(at).toString(36)}`,placeId,enteredAt:at,exitedAt:null,notThisVisit:false,prompted:null};
 s.visits[placeId]=visit;
 const done=(reason:string,notice:Notice|null=null):EnterResult=>{note(s,at,placeId,reason);return {state:s,notice,reason,visitId:visit.id};};
 const p=digest.places.find(x=>x.id===placeId);
 if(!p)return done('not one of her places any more');
 if(p.off||s.offLocal.includes(placeId))return done('turned off for this place');
 if(visit.notThisVisit)return done('not this visit');
 const groups=p.groups;if(!groups.length)return done('nothing to do here right now');
 const deadlines=groups.filter(g=>g.deadline).map(g=>`${g.key}|${g.deadline!.at}`);
 if(visit.prompted){const fresh=deadlines.filter(d=>!visit.prompted!.deadlines.includes(d));if(!fresh.length)return done(same?'already prompted this visit':'already prompted');}
 if(inQuiet(digest.quiet,new Date(at),digest.tz))return done('quiet hours');
 if(ctx.busy)return done('not a good moment');
 const last=s.lastPrompt[placeId];
 const newDeadline=deadlines.some(d=>!(last?.deadlines||[]).includes(d)&&!(visit.prompted?.deadlines||[]).includes(d));
 if(last&&t(at)-t(last.at)<digest.cooldownMin*MIN&&!newDeadline)return done('cooldown');
 const line=promptLine(p.name,groups);const keys=groups.map(g=>g.key);
 const notice:Notice={id:`visit-${visit.id}`,placeId,visitId:visit.id,title:line.title,body:line.body,keys,
  url:groups.length===1?groups[0].url:`/bear/here?place=${encodeURIComponent(placeId)}`,level:deadlines.length?'active':'passive'};
 visit.prompted={at,noticeId:notice.id,keys,deadlines};s.lastPrompt[placeId]={at,keys,deadlines};
 return done(newDeadline&&last?'prompted: new deadline':'prompted',notice);
}

export function onExit(state:VisitState,placeId:string,at:string):VisitState{
 const s=clone(state);const v=s.visits[placeId];if(v&&!v.exitedAt)s.visits[placeId]={...v,exitedAt:at};note(s,at,placeId,'left');return s;
}

// Notification buttons. "Not this visit" lasts until this visit ends (and survives the app or phone restarting: it is state).
export function onAction(state:VisitState,a:{action:'not_this_visit'|'turn_off'|'open';placeId:string;visitId:string;at:string}):VisitState{
 const s=clone(state);const v=s.visits[a.placeId];
 if(a.action==='not_this_visit'&&v&&v.id===a.visitId){s.visits[a.placeId]={...v,notThisVisit:true};s.outbox.push({kind:'not_this_visit',placeId:a.placeId,visitId:a.visitId,at:a.at});}
 if(a.action==='turn_off'&&!s.offLocal.includes(a.placeId)){s.offLocal.push(a.placeId);s.outbox.push({kind:'turn_off',placeId:a.placeId,visitId:a.visitId,at:a.at});}
 note(s,a.at,a.placeId,a.action);return s;
}

// After the digest changes (an item ticked off, a list emptied, a task handed over, a place turned off or removed): which shown or
// pending visit notifications no longer stand, and which leave-by reminders to (re)schedule. Old visits are forgotten.
export function reconcile(state:VisitState,digest:PlaceDigest,now:Date):{state:VisitState;cancel:string[];timed:PlaceDigest['timed']}{
 const s=clone(state);const cancel:string[]=[];
 for(const [placeId,v] of Object.entries(s.visits)){
  const p=digest.places.find(x=>x.id===placeId);
  if(v.prompted){const still=p&&!p.off&&!s.offLocal.includes(placeId)?p.groups.filter(g=>v.prompted!.keys.includes(g.key)):[];
   if(!still.length)cancel.push(v.prompted.noticeId);}
  const over=v.exitedAt?now.getTime()-t(v.exitedAt)>EXIT_CONFIRM_MIN*MIN:now.getTime()-t(v.enteredAt)>STALE_VISIT_HOURS*60*MIN;
  if(!p||(over&&now.getTime()-t(v.enteredAt)>24*60*MIN))delete s.visits[placeId];
 }
 // The server now knows about a place turned off: no need to keep the local copy once the digest says so.
 s.offLocal=s.offLocal.filter(id=>!digest.places.find(p=>p.id===id)?.off&&digest.places.some(p=>p.id===id));
 for(const id of Object.keys(s.lastPrompt))if(!digest.places.some(p=>p.id===id))delete s.lastPrompt[id];
 return {state:s,cancel,timed:digest.timed.filter(r=>Date.parse(r.at)>now.getTime())};
}
