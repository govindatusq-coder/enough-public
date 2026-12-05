import {json,readJson,withBear} from '@/lib/bear/server/context';
import {serverSecret} from '@/lib/bear/push-keys';
import {calendarLink} from '@/lib/bear/reminders/calendar';
import {reminderView,remindInput,setRemind,type ReminderView} from '@/lib/bear/reminders/service';
export const dynamic='force-dynamic';
type Ctx={params:Promise<{id:string}>};
// The task's reminder: whether it can have one (only with a due date), when Bear would remind her and why, and a Calendar link.
const withCal=async(req:Request,store:{get:(t:'tasks',id:string)=>Promise<{title:string}|null>},id:string,v:ReminderView|null)=>{
 if(!v)return null;const t=await store.get('tasks',id);const origin=new URL(req.url).origin;
 const at=v.on?v.at:null;
 return {...v,calendarUrl:at&&t?calendarLink(origin,serverSecret(),{t:t.title,at,due:v.dueInstant,u:`/bear/brain/${id}?remind=1`,k:`${id}:${at}`}):null};
};
export const GET=(req:Request,{params}:Ctx)=>withBear(req,async({store})=>{const {id}=await params;const v=await withCal(req,store,id,await reminderView(store,id));return v?json({reminder:v}):json({error:'That task isn’t there any more.'},404);});
export const POST=(req:Request,{params}:Ctx)=>withBear(req,async({store})=>{const {id}=await params;const r=await setRemind(store,id,remindInput.parse(await readJson(req)));
 const v=await withCal(req,store,id,r.view);return v?json({reminder:v,error:r.error??null},r.error?422:200):json({error:r.error||'That task isn’t there any more.'},404);});
