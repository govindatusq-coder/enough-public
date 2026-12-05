// The real shops around her, for "What can I do here?", so it works before she has saved any places: OpenStreetMap's public map data
// (the Overpass API), asked from the server only when she asks. Her position is rounded to about 100 m before it is sent, it's
// used for this one answer, and it's never stored. Only places that can serve an errand are asked for (supermarkets, chemists,
// post offices, parcel lockers, hardware, shopping centres, petrol); never homes, schools or anything else about where she is.
import {kindFromOsm} from './search.ts';
import {distanceM,type Place,type PlaceKind} from './model.ts';

export interface AroundPlace{id:string;name:string;kind:PlaceKind;lat:number;lng:number;address:string|null;distanceM:number}
interface OsmEl{type?:string;id?:number;lat?:number;lon?:number;center?:{lat?:number;lon?:number};tags?:Record<string,string>}

const SHOPS='supermarket|convenience|greengrocer|butcher|bakery|deli|chemist|hardware|doityourself|trade|mall|department_store';
const AMENITIES='pharmacy|fuel|post_office|parcel_locker';
export const AROUND_M=700;
const round=(x:number)=>Math.round(x*1000)/1000;
export function aroundQuery(here:{lat:number;lng:number},radiusM=AROUND_M){
 const a=`around:${radiusM},${round(here.lat)},${round(here.lng)}`;
 return `[out:json][timeout:8];(nwr(${a})[shop~"^(${SHOPS})$"];nwr(${a})[amenity~"^(${AMENITIES})$"];);out center tags 60;`;
}
export function parseAround(json:unknown,here:{lat:number;lng:number}):AroundPlace[]{
 const els=(json as {elements?:OsmEl[]})?.elements;if(!Array.isArray(els))return [];
 const out:AroundPlace[]=[];
 for(const e of els){const t=e.tags||{};const lat=e.lat??e.center?.lat,lng=e.lon??e.center?.lon;
  if(typeof lat!=='number'||typeof lng!=='number')continue;
  const cat=t.amenity?'amenity':'shop',type=t.amenity||t.shop;
  const kind=kindFromOsm(cat,type,t.name||t.brand||'');if(kind==='other')continue;
  // A parcel locker or petrol station often has no name of its own: say what it is, with the brand if there is one.
  const fallback:Record<string,string>={parcel_locker:'Parcel locker',fuel:'Petrol station',post_office:'Post office',pharmacy:'Chemist'};
  const name=(t.name||(t.brand&&fallback[type||'']?`${t.brand} ${fallback[type!].toLowerCase()}`:t.brand)||fallback[type||'']||'').trim();if(!name)continue;
  const street=[t['addr:housenumber'],t['addr:street']].filter(Boolean).join(' ');const address=[street,t['addr:suburb']||t['addr:city']].filter(Boolean).join(', ')||null;
  out.push({id:`osm:${(e.type||'n')[0]}${e.id}`,name:name.slice(0,80),kind,lat,lng,address,distanceM:Math.round(distanceM(here,{lat,lng}))});
 }
 // The same shop can be mapped twice (as a building and as a point): keep the nearer one.
 const kept:AroundPlace[]=[];
 for(const p of out.sort((a,b)=>a.distanceM-b.distanceM))if(!kept.some(k=>k.kind===p.kind&&k.name.toLowerCase()===p.name.toLowerCase()&&distanceM(k,p)<150))kept.push(p);
 return kept;
}
// As a place "What can I do here?" can reason about. Not saved: it's only kept if she chooses to keep it.
export function asPlace(p:AroundPlace,now:Date):Place{const at=now.toISOString();
 return {id:p.id,name:p.name,kind:p.kind,lat:p.lat,lng:p.lng,radiusM:120,address:p.address,source:'manual',travelMinutes:null,hours:null,createdAt:at,updatedAt:at};}

const ENDPOINTS=['https://overpass-api.de/api/interpreter','https://overpass.kumi.systems/api/interpreter'];
export async function shopsAround(here:{lat:number;lng:number},opts:{fetcher?:typeof fetch}={}):Promise<AroundPlace[]>{
 const f=opts.fetcher||fetch;const body=new URLSearchParams({data:aroundQuery(here)});let last:unknown=null;
 for(const url of ENDPOINTS){
  try{const r=await f(url,{method:'POST',body,headers:{'User-Agent':'LoadBear/1.0 (family organiser; +https://enough-public-zuue.vercel.app)','Accept':'application/json'},signal:AbortSignal.timeout(7000)});
   if(!r.ok)throw new Error(`around ${r.status}`);return parseAround(await r.json(),here);}
  catch(e){last=e;}
 }
 throw last instanceof Error?last:new Error('around failed');
}
