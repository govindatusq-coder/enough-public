import {z} from 'zod';
import {json,readJson,withBear} from '@/lib/bear/server/context';
import {ensureProfile} from '@/lib/bear/services/profile';
import {proactiveView,setProactive} from '@/lib/bear/systems/service';
import {CATEGORIES,HOUSEHOLD,WEEKS,WINDOWS} from '@/lib/bear/systems/types';
export const dynamic='force-dynamic';
const keys=<T extends readonly {key:string}[]>(a:T)=>a.map(x=>x.key) as [T[number]['key'],...T[number]['key'][]];
// Proactive Help: on/off and the four quick answers (what she'd like help with, who's at home, her usual week, when help is
// welcome). Every answer is optional; null or an empty list means "not answered".
const schema=z.object({
 on:z.boolean().optional(),
 categories:z.array(z.enum(keys(CATEGORIES))).max(12).nullable().optional(),
 household:z.array(z.enum(keys(HOUSEHOLD))).max(9).nullable().optional(),
 week:z.enum(keys(WEEKS)).nullable().optional(),
 windows:z.array(z.enum(keys(WINDOWS))).max(5).nullable().optional(),
 notify:z.enum(['daily','fewer','none']).nullable().optional(),
 calendar:z.boolean().optional(),
 via:z.enum(['onboarding','settings']).optional(),
}).strict();
export const GET=(req:Request)=>withBear(req,async({store})=>json(proactiveView(await ensureProfile(store))));
export const PUT=(req:Request)=>withBear(req,async({store})=>{
 await setProactive(store,schema.parse(await readJson(req)));
 return json(proactiveView(await ensureProfile(store)));
});
