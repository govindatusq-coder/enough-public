// Which places the phone should watch. iOS lets one app monitor at most 20 regions, so when she has more places than that, the
// ones with something actionable come first, then the nearest; one slot is kept for a wide "you've moved" region around her, so
// leaving the area wakes the app to choose again. Places that are off or have nothing to do are not watched at all (no point
// using location for them).
import {distanceM} from './model.ts';
import type {PlaceDigest} from './digest.ts';

export const IOS_REGION_LIMIT=20;
export const REFRESH_REGION_ID='bear-refresh';
export interface Region{id:string;lat:number;lng:number;radiusM:number;refresh:boolean}

export function regionsToWatch(d:PlaceDigest,here:{lat:number;lng:number}|null,limit=IOS_REGION_LIMIT):Region[]{
 const deadlineAt=(id:string)=>d.timed.some(r=>r.placeId===id);
 const live=d.places.filter(p=>!p.off&&(p.groups.length>0||deadlineAt(p.id)));
 const rank=(p:typeof live[number])=>[p.groups.some(g=>g.deadline)?0:1,here?distanceM(here,p):0] as const;
 live.sort((a,b)=>{const x=rank(a),y=rank(b);return x[0]-y[0]||x[1]-y[1];});
 if(live.length<=limit)return live.map(p=>({id:p.id,lat:p.lat,lng:p.lng,radiusM:p.radiusM,refresh:false}));
 const chosen=live.slice(0,limit-1);
 // The refresh region reaches to just short of the nearest place left out, so crossing it means the ranking may have changed.
 const far=here?Math.max(1000,Math.min(...live.slice(limit-1).map(p=>distanceM(here,p)))-200):5000;
 const out:Region[]=chosen.map(p=>({id:p.id,lat:p.lat,lng:p.lng,radiusM:p.radiusM,refresh:false}));
 if(here)out.push({id:REFRESH_REGION_ID,lat:here.lat,lng:here.lng,radiusM:Math.min(far,100000),refresh:true});
 return out;
}
