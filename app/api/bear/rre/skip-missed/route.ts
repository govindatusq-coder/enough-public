import {z} from 'zod';
import {HttpError,json,readJson,withBear} from '@/lib/bear/server/context';
import {skipMissed,unskipMissed} from '@/lib/bear/rre/missed';
export const dynamic='force-dynamic';
// Lighten Load's "Skip missed days": move each routine whose missed days have passed on to its next day (all of them, or the
// ones named), or put them back (undo, within a few hours). Nothing is marked done; bills, fees and forms are never skipped.
const input=z.union([z.object({ids:z.array(z.string().uuid()).max(100).nullable().default(null)}).strict(),z.object({undo:z.array(z.string().uuid()).min(1).max(100)}).strict()]);
export const POST=(req:Request)=>withBear(req,async({store})=>{
 const p=input.safeParse(await readJson(req,8192));if(!p.success)throw new HttpError('Check the details and try again.',400);
 return json('undo' in p.data?await unskipMissed(store,p.data.undo):await skipMissed(store,p.data.ids));
},{write:true});
