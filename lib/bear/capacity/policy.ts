// Measurement Policy Engine. Decides whether ONE short, optional question may be offered right now, and which. It is built to
// ask as little as possible: help always comes first, nothing is ever required, and there are no streaks, rewards or guilt.
import type {InstrumentId} from './instruments.ts';

export interface PolicyConfig{
 cci3ReassessDays:number;      // the one follow-up after the onboarding baseline (about a week later)
 cci3MinGapDays:number;        // after that, no more often than this (outside separately consented research)
 cci1MinGapHours:number;       // at most one CCI-1 a day in ordinary use
 pairsPerWeek:number;          // at most this many paired (before/after) checks a week
 promptsPerDay:number;         // across every instrument
 weeklyItemGapDays:number;     // WPI-1 / ATI-1
 dismissalsBeforeRest:number;  // this many "not now"s in a row…
 restDays:number;              // …and Bear stops asking for this long
 firstWeeklyItemAfterDays:number; // WPI-1 / ATI-1 are never in onboarding and not in the first days
}
export const DEFAULT_POLICY:PolicyConfig={cci3ReassessDays:7,cci3MinGapDays:30,cci1MinGapHours:20,pairsPerWeek:1,promptsPerDay:1,
 weeklyItemGapDays:7,dismissalsBeforeRest:3,restDays:30,firstWeeklyItemAfterDays:7};
export const POLICY_VERSION='measure-policy-1';

export type Surface='onboarding'|'lighten_load'|'after_help'|'settings';
export interface Mark{instrument:InstrumentId;at:string;kind:'answered'|'skipped'|'dismissed'|'shown';pair?:'pre'|'post'|null}
export interface PolicyInput{
 now:Date;surface:Surface;
 enabled:boolean;                 // she can turn the questions off for good
 marks:Mark[];                    // what was shown, answered, skipped or dismissed before (any order)
 startedAt:string|null;           // when she started using Bear (onboarding)
 busy?:boolean;                   // typing into Drop Bear, an urgent job open, a send in progress
 quiet?:{start:number;end:number;minuteNow:number}|null; // her quiet hours, minutes from midnight
 paidWork?:boolean|null;          // only she says so; never inferred
 weeklyItems?:boolean;            // WPI-1 / ATI-1 switched on (feature flag)
 openPre?:boolean;                // a CCI-1 "before" answer is waiting for its "after"
}
export interface Decision{offer:InstrumentId|null;pair:'pre'|'post'|null;reason:string}
const H=36e5,D=864e5;
const since=(now:Date,at:string)=>now.getTime()-new Date(at).getTime();
const inQuiet=(q:PolicyInput['quiet'])=>!!q&&(q.start<=q.end?q.minuteNow>=q.start&&q.minuteNow<q.end:q.minuteNow>=q.start||q.minuteNow<q.end);

export function decide(i:PolicyInput,c:PolicyConfig=DEFAULT_POLICY):Decision{
 const no=(reason:string):Decision=>({offer:null,pair:null,reason});
 if(!i.enabled)return no('turned_off');
 if(i.busy)return no('busy');                      // never in the middle of getting something done
 if(i.surface!=='onboarding'&&inQuiet(i.quiet))return no('quiet_hours');
 const m=[...i.marks].sort((a,b)=>a.at.localeCompare(b.at));
 // Repeated "not now": rest. Counted from the most recent answers and dismissals only (shown-and-ignored isn't a no).
 const said=m.filter(x=>x.kind!=='shown');let run=0;for(let k=said.length-1;k>=0&&said[k].kind==='dismissed';k--)run++;
 if(run>=c.dismissalsBeforeRest&&since(i.now,said[said.length-1].at)<c.restDays*D)return no('resting_after_dismissals');
 const of=(id:InstrumentId)=>m.filter(x=>x.instrument===id);
 const last=(id:InstrumentId,kinds:Mark['kind'][]=['answered','skipped','dismissed','shown'])=>of(id).filter(x=>kinds.includes(x.kind)).at(-1)||null;
 if(i.surface==='onboarding')return of('cci3').length?no('already_offered'):{offer:'cci3',pair:null,reason:'onboarding_baseline'};
 if(i.surface==='settings')return no('settings_only_on_request');
 // The after-help question closes a pair she already started; it is the only thing that may follow a prompt the same day.
 const pairsThisWeek=m.filter(x=>x.pair==='post'&&x.kind==='answered'&&since(i.now,x.at)<7*D).length;
 if(i.surface==='after_help')return i.openPre&&pairsThisWeek<c.pairsPerWeek?{offer:'cci1',pair:'post',reason:'close_pair'}:no(i.openPre?'pair_cap':'no_open_pair');
 // Anything asked, answered, skipped or dismissed in the last 20 hours counts (so an onboarding check isn't followed by another).
 const today=m.filter(x=>since(i.now,x.at)<20*H).length;
 if(today>=c.promptsPerDay)return no('daily_cap');
 // CCI-3: the follow-up about a week after the first one, then at most monthly.
 const c3=of('cci3').filter(x=>x.kind!=='shown');
 if(c3.length){const lastC3=c3.at(-1)!;const gap=c3.length===1?c.cci3ReassessDays:c.cci3MinGapDays;
  if(since(i.now,lastC3.at)>=gap*D&&since(i.now,last('cci3')!.at)>=20*H)return {offer:'cci3',pair:null,reason:c3.length===1?'week_follow_up':'monthly'};}
 // WPI-1 / ATI-1: weekly, optional, never in the first week; WPI-1 only for people who said they do paid work.
 if(i.weeklyItems&&i.startedAt&&since(i.now,i.startedAt)>=c.firstWeeklyItemAfterDays*D){
  for(const id of ['wpi1','ati1'] as const){if(id==='wpi1'&&i.paidWork!==true)continue;const l=last(id);
   if(!l||since(i.now,l.at)>=c.weeklyItemGapDays*D)return {offer:id,pair:null,reason:'weekly_item'};}}
 // CCI-1: at most once a day. If this week's pair isn't used yet, this answer can be the "before" for whatever she does next.
 const l1=last('cci1');
 if(!l1||since(i.now,l1.at)>=c.cci1MinGapHours*H)return {offer:'cci1',pair:pairsThisWeek<c.pairsPerWeek?'pre':null,reason:'daily_check'};
 return no('nothing_due');
}
