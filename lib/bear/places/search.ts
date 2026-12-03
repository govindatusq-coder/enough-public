// Finding a shop by name without the iPhone app's Apple Maps picker (older app builds, or a browser): OpenStreetMap's public
// search (Nominatim). It's searched only when she taps Search (never as she types), from the server with an honest app name, as
// its usage policy asks. Only her search words are sent; never who she is or where she is.
import {kindFromCategory,type PlaceKind} from './model.ts';

export interface FoundPlace{name:string;address:string|null;lat:number;lng:number;kind:PlaceKind}
interface Nominatim{name?:string;display_name?:string;lat?:string;lon?:string;category?:string;type?:string;addresstype?:string}

// OpenStreetMap's own tags say what kind of place it is ("shop=supermarket", "amenity=fuel").
export function kindFromOsm(category:string|undefined,type:string|undefined,name:string):PlaceKind{
 const c=category||'',t=type||'';
 if(c==='shop'&&['supermarket','convenience','greengrocer','butcher','bakery','deli'].includes(t))return 'supermarket';
 if(c==='amenity'&&t==='fuel')return 'petrol';
 if((c==='amenity'&&t==='pharmacy')||(c==='shop'&&t==='chemist'))return 'pharmacy';
 if(c==='amenity'&&t==='post_office')return 'post_office';
 if(c==='amenity'&&t==='parcel_locker')return 'collection_point';
 if(c==='shop'&&['hardware','doityourself','trade'].includes(t))return 'hardware';
 if(c==='shop'&&['mall','department_store'].includes(t))return 'shopping_centre';
 return kindFromCategory(null,name);
}
export function parseNominatim(json:unknown):FoundPlace[]{
 if(!Array.isArray(json))return [];
 const out:FoundPlace[]=[];
 for(const r of json as Nominatim[]){
  const lat=Number(r.lat),lng=Number(r.lon);if(!Number.isFinite(lat)||!Number.isFinite(lng))continue;
  const full=(r.display_name||'').trim();const name=(r.name||full.split(',')[0]||'').trim();if(!name)continue;
  // The address without the name repeated, and without the country at the end.
  const address=full.split(',').map(s=>s.trim()).filter((s,i)=>!(i===0&&s===name)).filter(s=>!/^(australia|new zealand)$/i.test(s)).slice(0,4).join(', ')||null;
  out.push({name:name.slice(0,80),address:address?.slice(0,200)||null,lat,lng,kind:kindFromOsm(r.category,r.type,name)});
 }
 return out;
}
export const SEARCH_URL='https://nominatim.openstreetmap.org/search';
export async function searchPlaces(q:string,opts:{near?:{lat:number;lng:number}|null;fetcher?:typeof fetch}={}):Promise<FoundPlace[]>{
 const u=new URL(SEARCH_URL);u.searchParams.set('q',q);u.searchParams.set('format','jsonv2');u.searchParams.set('limit','8');u.searchParams.set('accept-language','en-AU');
 if(opts.near){const d=0.25;u.searchParams.set('viewbox',`${opts.near.lng-d},${opts.near.lat+d},${opts.near.lng+d},${opts.near.lat-d}`);}
 const f=opts.fetcher||fetch;
 const r=await f(u,{headers:{'User-Agent':'LoadBear/1.0 (family organiser; +https://enough-public-zuue.vercel.app)','Accept':'application/json'},signal:AbortSignal.timeout(7000)});
 if(!r.ok)throw new Error(`search ${r.status}`);
 return parseNominatim(await r.json());
}
