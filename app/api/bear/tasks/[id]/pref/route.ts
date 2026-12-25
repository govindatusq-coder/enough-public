import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {rememberPref} from '@/lib/bear/lists/grocery-prefs';
export const dynamic='force-dynamic';
const prefSchema=z.object({type:z.string().max(40).nullable().optional(),brand:z.string().max(40).nullable().optional(),any:z.boolean().optional()});
// The type and brand she likes for a grocery thing, kept on it and remembered for next time.
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{const {id}=await params;
 const t=await store.get('tasks',id);if(!t)return json({error:'not_found'},404);
 const b=prefSchema.parse(await readJson(req));return json({pref:await rememberPref(store,t,{type:b.type??null,brand:b.brand??null,any:b.any})});});
