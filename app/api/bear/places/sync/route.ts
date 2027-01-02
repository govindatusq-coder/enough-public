import {json,withBear} from '@/lib/bear/server/context';
import {nativeSync} from '@/lib/bear/places/service';
import {loadOutbox,saveOutbox} from '@/lib/bear/server/outbox-robot';
import {remindByDefault} from '@/lib/bear/reminders/service';
import {widgetDigest} from '@/lib/bear/services/widget';
export const dynamic='force-dynamic';
// For the iPhone app: what is actionable at each of her places (so arrivals can be judged offline, on the phone), her reminders
// and Bear's other planned messages, and her lists as Drop Bear sees them (for the share-sheet preview). Nothing about where she
// has been is sent here.
//
// The phone always schedules her reminders itself: they go off at exactly the right minute, even offline or with the app closed.
// What it was given is recorded with her delivery outbox, so Load Bear's server sends the phone only what it doesn't have
// (anything planned after this sync), never a second copy, and never instead of the phone's own exact-time one.
export const GET=(req:Request)=>withBear(req,async({store})=>{
 await remindByDefault(store).catch(()=>0);   // so the phone has today's reminders even on a first sync
 const now=new Date();const out=await nativeSync(store,now,{serverPush:false});
 const box=await loadOutbox(store.userId).catch(()=>null);
 if(box)await saveOutbox({...box,serverPush:false,phone:{at:now.toISOString(),ids:out.reminders.map(r=>r.id)}}).catch(()=>false);
 // The home-screen widget's summary rides along (the app saves it for the widget; older builds ignore it).
 const widget=await widgetDigest(store,now).catch(()=>null);
 return json({...out,widget});
});
