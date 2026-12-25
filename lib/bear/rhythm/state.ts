// What Bear Rhythm keeps (on her profile, so no migration): her routines, the wordings she confirmed, the suggestions she
// turned down and how many she has been shown today. Nothing here has to be looked after by her.
//
// Suggestion limits (RHYTHM_LIMITS, proposed defaults, not validated settings; docs/bear-rhythm/limits.md):
//  - at most one unsolicited Rhythm suggestion per drop, and two a day
//  - "Not now" / "Just once": that suggestion rests 30 days; "Don't ask again": never again
//  - a suggestion she turned down only comes back with materially new evidence (two more occurrences since)
//  - none on a day she said is wiped or chaotic, none if she has turned Rhythm suggestions off
//  - after a long break nothing piles up: routines keep, nothing is "overdue" because of Rhythm, no catch-up summary
import type {Repeat} from '../services/when.ts';
import type {Window} from './history.ts';

export const RHYTHM_LIMITS={perDrop:1,perDay:2,restDays:30,newEvidence:2};
export interface RhythmRoutine{id:string;name:string;purpose:string|null;weekday:number|null;window:Window|null;context:string|null;
 core:string[];usual:string[];conditional:string[];prep:string[];owner:string|null;paused:boolean;source:'discovered'|'chosen';
 createdAt:string;updatedAt:string;lastAt:string|null}
export interface Turned{until:string|null;forever:boolean;evidence:number;at:string}
export interface RhythmState{v:string;routines:RhythmRoutine[];mappings:Record<string,string>;turned:Record<string,Turned>;
 today:{date:string;n:number;keys?:string[]}|null;off:boolean;accepted:Record<string,Repeat|'routine'>}
export const emptyRhythm=(v:string):RhythmState=>({v,routines:[],mappings:{},turned:{},today:null,off:false,accepted:{}});

export interface Gate{today:string;now:Date;evidence:number;dayMode?:string|null;dayModeToday?:boolean}
/** May Bear make this suggestion now? */
export function mayAsk(s:RhythmState,key:string,g:Gate):{ok:boolean;why:string}{
 if(s.off)return {ok:false,why:'off'};
 if(g.dayModeToday&&(g.dayMode==='wiped'||g.dayMode==='chaos'))return {ok:false,why:'rest_day'};
 if(s.today?.date===g.today&&s.today.n>=RHYTHM_LIMITS.perDay)return {ok:false,why:'daily_limit'};
 const t=s.turned[key];
 if(t){if(t.forever)return {ok:false,why:'never'};
  if(t.until&&Date.parse(t.until)>g.now.getTime())return {ok:false,why:'resting'};
  if(g.evidence<t.evidence+RHYTHM_LIMITS.newEvidence)return {ok:false,why:'no_new_evidence'};}
 return {ok:true,why:'ok'};
}
export const shown=(s:RhythmState,today:string):RhythmState=>({...s,today:{date:today,n:(s.today?.date===today?s.today.n:0)+1}});
export const turnDown=(s:RhythmState,key:string,forever:boolean,evidence:number,now:Date):RhythmState=>
 ({...s,turned:{...s.turned,[key]:{until:forever?null:new Date(now.getTime()+RHYTHM_LIMITS.restDays*864e5).toISOString(),forever,evidence,at:now.toISOString()}}});
