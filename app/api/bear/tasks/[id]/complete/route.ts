import {json,readJson,withBear} from '@/lib/bear/server/context';
import {completeSchema,completeTask} from '@/lib/bear/services/completion';
import {ensureProfile} from '@/lib/bear/services/profile';
import {archiveFinished} from '@/lib/bear/lists/progress-service';
import {reliefMessage} from '@/lib/bear/adaptive/relief';
import {todayISO} from '@/lib/bear/domain/dates';
import {sharesForRequest} from '@/lib/bear/server/robot-shares';
import {pushToSender} from '@/lib/bear/server/share-push';
import {purchaseAfter} from '@/lib/bear/server/purchase';
export const dynamic='force-dynamic';
export const POST=(req:Request,{params}:{params:Promise<{id:string}>})=>withBear(req,async({store})=>{
 const {id}=await params;const input=completeSchema.parse({...await readJson(req),taskId:id});const res=await completeTask(store,input);
 // Something someone handed her is finished: they see it straight away, without having to chase.
 const task=await store.get('tasks',id);
 if(task?.sharedIn){try{const b=(await sharesForRequest(store));const s=await b.get(task.sharedIn.shareId);if(s&&s.status==='accepted'){const saved=await b.save({...s,status:'done',senderSeen:false});await pushToSender(saved).catch(()=>null);}}catch{/* shown next time either opens the app */}}
 // A few true words for what just happened, suited to how her days work ("Sorted, ahead of time" only when it was).
 const profile=await ensureProfile(store);const today=todayISO(profile.lifeRhythm.timezone||'Australia/Sydney');
 const relief={message:reliefMessage('responsibility_completed',{profile:profile.temporal||null,early:!!task?.dueAt&&task.dueAt>today})};
 // The last job on a list of related jobs: the list is finished and puts itself away (Undo brings both back).
 const archived=await archiveFinished(store,new Date()).catch(()=>[]);
 purchaseAfter(store,[id]);
 return json({...res,relief,archived},201);
});
