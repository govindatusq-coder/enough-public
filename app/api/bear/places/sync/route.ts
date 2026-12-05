import {json,withBear} from '@/lib/bear/server/context';
import {nativeSync} from '@/lib/bear/places/service';
import {apnsReady} from '@/lib/bear/server/push';
import {deliveryRunning,loadOutbox,saveOutbox} from '@/lib/bear/server/outbox-robot';
import {isApns} from '@/lib/bear/services/apns';
import {remindByDefault} from '@/lib/bear/reminders/service';
export const dynamic='force-dynamic';
// For the iPhone app: what is actionable at each of her places (so arrivals can be judged offline, on the phone), her reminders
// and Bear's other planned messages, and her lists as Drop Bear sees them (for the share-sheet preview). Nothing about where she
// has been is sent here.
//
// serverPush: Load Bear's server sends her notifications, so the phone schedules none of its own. Only when the server has its
// Apple key, her phone is registered, the delivery job is running, and Apple hasn't been refusing them (a day after failures it
// tries again). The answer is recorded with her delivery outbox, so the job sends exactly when the phone doesn't.
export const GET=(req:Request)=>withBear(req,async({store})=>{
 await remindByDefault(store).catch(()=>0);   // so the phone has today's reminders even on a first sync
 let serverPush=false;
 if(apnsReady()&&(await store.list('push_subscriptions')).some(s=>isApns(s.endpoint))){
  const box=await loadOutbox(store.userId).catch(()=>null);
  if(box){
   const a=box.apns||{okAt:null,fails:0};const refused=a.fails>=3&&!!a.failAt&&Date.now()-Date.parse(a.failAt)<24*3600e3;
   serverPush=!refused&&await deliveryRunning().catch(()=>false);
   if(box.serverPush!==serverPush)await saveOutbox({...box,serverPush,apns:refused?a:{...a,fails:0}}).catch(()=>false);
  }
 }
 return json(await nativeSync(store,new Date(),{serverPush}));
});
