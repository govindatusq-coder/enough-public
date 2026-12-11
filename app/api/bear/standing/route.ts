import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {ensureProfile} from '@/lib/bear/services/profile';
import {grantStanding,isActive,revokeStanding,standingEnabled,standingLabel,tidy,STANDING_ACTIONS} from '@/lib/bear/engine/standing';
import type {ActionType} from '@/lib/bear/engine/actions';
export const dynamic='force-dynamic';
// Standing permissions for the person's own accounts (lib/bear/engine/standing.ts). On unless BEAR_STANDING_PERMISSION=off:
// with it off, GET says so and POST/DELETE change nothing. Only the signed-in person can grant or withdraw their own.
const view=(list:ReturnType<typeof tidy>,now:Date)=>list.map(p=>({...p,active:isActive(p,now),label:standingLabel(p)}));
export const GET=(req:Request)=>withBear(req,async({store})=>{
 const now=new Date();const p=await ensureProfile(store);
 return json({enabled:standingEnabled(),actions:STANDING_ACTIONS,permissions:view(tidy(p.standingPermissions,now),now)});
});
export const POST=(req:Request)=>withBear(req,async({store})=>{
 if(!standingEnabled())throw new HttpError('That isn’t switched on.',404);
 const body=await readJson(req,1024) as {actionType?:string;pattern?:string|null;days?:number};
 if(typeof body.actionType!=='string'||(body.pattern!=null&&(typeof body.pattern!=='string'||body.pattern.length>60)))throw new HttpError('Check the details and try again.',400);
 const now=new Date();const p=await ensureProfile(store);
 const g=grantStanding(p.standingPermissions,{actionType:body.actionType as ActionType,pattern:body.pattern??null,days:body.days},now);
 if(!g.ok)throw new HttpError(g.reason==='not_allowed'?'Bear can’t do that one without asking each time.':g.reason==='too_many'?'That’s the most you can have at once. Stop one first.':'Pick between 1 and 90 days.',400);
 await store.update('profiles',p.id,{standingPermissions:g.list});
 return json({permission:g.permission,permissions:view(g.list,now)});
},{write:true});
// Withdrawing always works while the feature exists, even if it has since been switched off.
export const DELETE=(req:Request)=>withBear(req,async({store})=>{
 const id=new URL(req.url).searchParams.get('id');if(!id||id.length>64)throw new HttpError('Check the details and try again.',400);
 const now=new Date();const p=await ensureProfile(store);const r=revokeStanding(p.standingPermissions,id,now);
 if(!r.ok)throw new HttpError('That one has already stopped.',404);
 await store.update('profiles',p.id,{standingPermissions:r.list});
 return json({permissions:view(r.list,now)});
},{write:true});
