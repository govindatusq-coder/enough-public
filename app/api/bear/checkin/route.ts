import {json,readJson,withBear} from '@/lib/bear/server/context';
import {checkins,notYet,notYetInput} from '@/lib/bear/services/checkin';
export const dynamic='force-dynamic';
// "Done any of these?": GET the few things she has probably done; PUT {taskId} for "Not yet" (asked again in two days).
export const GET=(req:Request)=>withBear(req,async({store})=>json(await checkins(store)));
export const PUT=(req:Request)=>withBear(req,async({store})=>{const {taskId}=notYetInput.parse(await readJson(req,512));await notYet(store,taskId);return json({ok:true});},{write:true});
