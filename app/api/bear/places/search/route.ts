import {z} from 'zod';
import {json,withBear} from '@/lib/bear/server/context';
import {searchPlaces} from '@/lib/bear/places/search';
export const dynamic='force-dynamic';
// Find a shop by name (OpenStreetMap), for app builds and browsers without the Apple Maps picker. Only the words she searched
// for are sent; the result is shown to her to choose and confirm, and nothing is saved here.
const q=z.object({q:z.string().trim().min(2).max(120),lat:z.coerce.number().min(-90).max(90).optional(),lng:z.coerce.number().min(-180).max(180).optional()});
export const GET=(req:Request)=>withBear(req,async()=>{
 const p=q.parse(Object.fromEntries(new URL(req.url).searchParams));
 try{return json({places:await searchPlaces(p.q,{near:p.lat!=null&&p.lng!=null?{lat:p.lat,lng:p.lng}:null})});}
 catch{return json({error:'Place search isn’t answering just now. Try again in a minute.'},502);}
});
