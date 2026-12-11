// Adaptive Responsibility Engine: relief-based reinforcement. Bear recognises real outcomes (something finished, prepared,
// accepted by someone else, resolved, safely watched, progress kept, rest chosen), never activity (opening the app, days in
// a row, tasks captured). Each event says where it came from and whether it is verified. Feedback is gentle, truthful and not
// repeated; Bear never estimates time saved or load reduced without a basis for it.
import type {BearStore} from '../store/store.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {ensureProfile} from '../services/profile.ts';
import {learnHandover,learnStrategy,learnTiming,learnWeekday} from './learning.ts';
import {dominant,type TemporalProfile} from './profile.ts';

export const RELIEF_EVENTS=['responsibility_captured','information_prepared','decision_simplified','dependency_resolved','ownership_accepted',
 'responsibility_completed','monitoring_established','progress_preserved','recovery_chosen',
 // Mental Load Relief: a duplicate of something already done was not added; what last time was came back by itself.
 'responsibility_eliminated','context_retrieved'] as const;
export type ReliefEvent=typeof RELIEF_EVENTS[number];
export type Verification='user_confirmed'|'recipient_confirmed'|'system_record'|'unverified';
export interface ReliefDetail{event:ReliefEvent;taskId:string|null;source:string;verified:Verification;visible:boolean;count?:number}

export async function recordRelief(store:BearStore,d:ReliefDetail,now=new Date()){
 try{
  await recordBehaviour(store,'relief',{...d},now);
  // Finishing something also teaches Bear when she tends to get things done (timing learning, her local hour).
  if(d.event==='responsibility_completed'){const p=await ensureProfile(store);const tz=p.lifeRhythm.timezone||'Australia/Sydney';
   const hour=Number(new Intl.DateTimeFormat('en-AU',{timeZone:tz,hour:'numeric',hourCycle:'h23'}).format(now));
   // ...and on which days of the week (settled days).
   await store.update('profiles',p.id,{adaptive:learnWeekday(learnTiming(p.adaptive,hour),weekdayIn(tz,now),'done')});}
 // Someone said yes to a hand-over: handing on works for her (see learnHandover).
  if(d.event==='ownership_accepted')await noteHandover(store,true);
  // She chose rest over pushing on: Bear's "nothing right now" is right for her more often.
  if(d.event==='recovery_chosen'){const p=await ensureProfile(store);await store.update('profiles',p.id,{adaptive:learnStrategy(p.adaptive,'protect',true)});}
 }catch{/* recognising relief never blocks the thing itself */}
}
const WD=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
/** Her local day of the week, 0 Sunday … 6 Saturday. */
export const weekdayIn=(tz:string,now:Date)=>WD.indexOf(new Intl.DateTimeFormat('en-AU',{timeZone:tz,weekday:'short'}).format(now).slice(0,3));
/** She put something off today ("not now", "wrong moment", a snoozed reminder): evidence for her busy days. Never blocks. */
export async function noteDeferred(store:BearStore,now=new Date()){
 try{const p=await ensureProfile(store);const tz=p.lifeRhythm?.timezone||'Australia/Sydney';await store.update('profiles',p.id,{adaptive:learnWeekday(p.adaptive,weekdayIn(tz,now),'deferred')});}catch{/* learning never blocks */}
}
/** A hand-over was answered. Yes comes through recordRelief (ownership_accepted); a no is noted straight from where it's seen. */
export async function noteHandover(store:BearStore,accepted:boolean){
 try{const p=await ensureProfile(store);await store.update('profiles',p.id,{adaptive:learnHandover(p.adaptive,accepted)});}catch{/* learning never blocks */}
}
// The words for a genuine state change, suited to how her days work. Only ever said when the event really happened.
export function reliefMessage(event:ReliefEvent,ctx:{profile?:TemporalProfile|null;who?:string|null;early?:boolean}={}):string{
 const d=dominant(ctx.profile);
 switch(event){
  case 'responsibility_completed':
   if(ctx.early&&d==='planner')return 'Sorted, ahead of time.';
   // Says what happened to the responsibility, never how she feels about it.
   return d==='planner'?'That’s sorted.':d==='juggler'?'Done, and off your list.':d==='improviser'?'That’s done.':d==='oncall'?'That’s sorted. Nothing more to do on it.':'One less thing on your mind.';
  case 'ownership_accepted':return `${ctx.who||'They'} accepted this. You don’t need to organise it yourself.`;
  case 'information_prepared':return 'Bear has prepared the information you need.';
  case 'monitoring_established':return 'Bear is keeping an eye on this, so you don’t have to.';
  case 'progress_preserved':return 'Bear kept everything where you left it.';
  case 'dependency_resolved':return 'That’s no longer held up.';
  case 'recovery_chosen':return 'Enjoy it. Everything else can wait.';
  default:return 'Done.';
 }
}
// A plain summary for "What Bear has learned" and research (counts only, never her words).
export async function reliefSummary(store:BearStore,since:Date){
 const ev=(await store.list('behaviour_events',{where:[{column:'type',value:'relief'},{column:'at',op:'gte',value:since.toISOString()}],limit:2000}));
 const out:Record<string,number>={};for(const e of ev){const k=String((e.detail as {event?:string}).event||'');if(k)out[k]=(out[k]||0)+1;}return out;
}
