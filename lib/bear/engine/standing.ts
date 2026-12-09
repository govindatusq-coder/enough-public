import {randomUUID} from 'node:crypto';
import type {ActionType} from './actions.ts';

// A standing permission: "you can do this kind of thing for me without asking each time". Rules:
//  - OFF unless BEAR_STANDING_PERMISSION=on. With it off, nothing here grants anything.
//  - Only reversible actions inside the person's own accounts. Money, forms, bookings, messages to other people
//    and anything in category C can never be covered: those always need a yes for the exact action.
//  - Narrow: one action type, optionally one kind of responsibility (a pattern such as 'school_event').
//  - Always ends: at most 90 days, and the person can withdraw it at any time.
//  - A "no" the person gave to one exact action beats a standing yes (checked in the execution layer).
//  - It is the person's own permission for their own account. Nobody else can grant it for them.
export interface StandingPermission{id:string;actionType:ActionType;pattern:string|null;grantedAt:string;expiresAt:string;revokedAt:string|null}
export const STANDING_ACTIONS:readonly ActionType[]=['create_calendar_event'];
export const STANDING_MAX_DAYS=90;
export const STANDING_MAX=10;
const KEEP_ENDED_DAYS=30;
const DAY=86400000;
export const standingEnabled=(env:Record<string,string|undefined>=process.env)=>env.BEAR_STANDING_PERMISSION==='on';
export const isActive=(p:StandingPermission,now:Date)=>!p.revokedAt&&new Date(p.expiresAt).getTime()>now.getTime();
const ended=(p:StandingPermission)=>p.revokedAt||p.expiresAt;
// Active ones, plus ended ones from the last 30 days (so the person can see what lapsed). Older ones are dropped.
export function tidy(list:StandingPermission[]|undefined,now:Date){
 return (list||[]).filter(p=>isActive(p,now)||now.getTime()-new Date(ended(p)).getTime()<KEEP_ENDED_DAYS*DAY);
}
export type GrantError='not_allowed'|'too_many'|'bad_days';
export function grantStanding(list:StandingPermission[]|undefined,req:{actionType:ActionType;pattern?:string|null;days?:number},now:Date):{ok:true;list:StandingPermission[];permission:StandingPermission}|{ok:false;reason:GrantError}{
 if(!STANDING_ACTIONS.includes(req.actionType))return {ok:false,reason:'not_allowed'};
 const days=req.days??30;if(!Number.isInteger(days)||days<1||days>STANDING_MAX_DAYS)return {ok:false,reason:'bad_days'};
 const pattern=req.pattern?.trim()||null;
 // The same scope again replaces the old one instead of stacking.
 const kept=tidy(list,now).filter(p=>!(isActive(p,now)&&p.actionType===req.actionType&&p.pattern===pattern));
 if(kept.filter(p=>isActive(p,now)).length>=STANDING_MAX)return {ok:false,reason:'too_many'};
 const permission:StandingPermission={id:randomUUID(),actionType:req.actionType,pattern,grantedAt:now.toISOString(),expiresAt:new Date(now.getTime()+days*DAY).toISOString(),revokedAt:null};
 return {ok:true,list:[...kept,permission],permission};
}
export function revokeStanding(list:StandingPermission[]|undefined,id:string,now:Date):{ok:boolean;list:StandingPermission[]}{
 const all=tidy(list,now);const hit=all.find(p=>p.id===id&&isActive(p,now));if(!hit)return {ok:false,list:all};
 return {ok:true,list:all.map(p=>p===hit?{...p,revokedAt:now.toISOString()}:p)};
}
// The permission that covers this action, if any. A pattern-scoped permission only covers that pattern.
export function standingFor(list:StandingPermission[]|undefined,actionType:ActionType,pattern:string|null|undefined,now:Date,env:Record<string,string|undefined>=process.env):StandingPermission|null{
 if(!standingEnabled(env)||!STANDING_ACTIONS.includes(actionType))return null;
 return (list||[]).find(p=>isActive(p,now)&&p.actionType===actionType&&(!p.pattern||p.pattern===pattern))||null;
}
