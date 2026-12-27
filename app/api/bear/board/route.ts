import {json,withBear} from '@/lib/bear/server/context';
import {boardView} from '@/lib/bear/board/service';
import {noticeFor,syncMine} from '@/lib/bear/board/shares';
import {sharesForRequest} from '@/lib/bear/server/robot-shares';
import {completeTask} from '@/lib/bear/services/completion';
import {pushToSender} from '@/lib/bear/server/share-push';
import {activeDayMode,ensureProfile} from '@/lib/bear/services/profile';
import {todayISO} from '@/lib/bear/domain/dates';
import {dayLabel,waitNotices} from '@/lib/bear/rre/monitor';
import {homeAttention,type AttentionKind} from '@/lib/bear/attention/arbiter';
import {forgetExpired} from '@/lib/bear/memory/context';
import {dueReminders} from '@/lib/bear/services/reminders';
import {delegationRows} from '@/lib/bear/server/sharebear-rows';
import {noticesFor,syncOwner} from '@/lib/bear/sharebear/service';
import {runWatchers} from '@/lib/bear/agent/backgroundWatcher';
import {agentDeps} from '@/lib/bear/server/agent';
export const dynamic='force-dynamic';
// The Brain Dump Board: everything she has unloaded, her lists, and anything worth knowing about what she shared.
export const GET=(req:Request)=>withBear(req,async({store,user,aiAvailable})=>{
 let profile=await ensureProfile(store);try{profile=await forgetExpired(store,profile,new Date());}catch{/* forgetting can wait until next time */}
 if(!profile.name&&user.name)profile=await store.update('profiles',profile.id,{name:user.name});
 if(!profile.onboardingComplete)return json({onboarding:true});
 type Notice={id:string;text:string;taskId?:string;delegationId?:string;kind:AttentionKind;essential:boolean};
 let notices:Notice[]=[];let sharing=true;
 const withinSeconds=<T,>(p:Promise<T>,ms:number)=>Promise.race([p,new Promise<never>((_,no)=>setTimeout(()=>no(new Error('slow')),ms))]);
 // Share news, Share Bear replies (what the people she asked said) and Bear's watchers (following up work she gave Bear) run
 // side by side, each for at most a few seconds: never holding the board up.
 const [shared,asked,watched]=await Promise.all([
  (async()=>{try{const {sent}=await withinSeconds((async()=>syncMine(store,await sharesForRequest(store),id=>completeTask(store,{taskId:id,method:'shared',evidence:'helper'} as never),s=>pushToSender(s)))(),4000);return sent.filter(s=>!s.senderSeen).map(s=>({id:s.id,text:noticeFor(s)||'',kind:'reply' as const,essential:false})).filter(n=>n.text);}catch{sharing=false;return [];}})(),
  (async()=>{try{const rows=await delegationRows();if(!rows)return [];const list=await withinSeconds(syncOwner(store,rows,id=>completeTask(store,{taskId:id,method:'shared',evidence:'helper'} as never)),4000);return noticesFor(list).map(n=>({id:n.id,text:`🐻 ${n.title} ${n.body}`,taskId:n.taskId,delegationId:n.delegationId,kind:(n.type==='DEADLINE_AT_RISK'?'escalate':'reply') as AttentionKind,essential:n.type==='DEADLINE_AT_RISK'}));}catch{/* her board still loads */return [];}})(),
  (async()=>{try{const w=await withinSeconds((async()=>runWatchers(store,new Date(),{mailer:(await agentDeps(store)).mailer}))(),4000);return w.notices.map(n=>({id:`watch-${n.taskId}-${n.kind}`,text:`🐻 ${n.text}`,taskId:n.taskId,kind:(n.kind==='reconcile_send'?'reconcile':n.kind==='escalate'?'escalate':'waiting') as AttentionKind,essential:n.kind!=='await_reply'}));}catch{/* checked again next time */return [];}})(),
 ]);
 notices=[...watched,...asked,...shared] as Notice[];
 // Jobs waiting on a delivery or reply (lib/bear/rre/monitor.ts): a note once it's late, a warning before the last safe day.
 try{const today=todayISO(profile.lifeRhythm.timezone||'Australia/Sydney',new Date());notices=[...notices,...waitNotices(await store.list('tasks',{where:[{column:'status',value:'open'}]}),today,dayLabel)];}catch{/* checked again next time */}
 // Reminders that are due now (the ones she asked for, or a date coming up): shown at the top and as a phone notification.
 let due:{reminderId:string;taskId:string;billId:string|null;message:string;essential:boolean}[]=[];
 // The board itself is read alongside the reminders: neither needs the other.
 const boardP=boardView(store);boardP.catch(()=>null);
 try{const now=new Date().toISOString();due=(await dueReminders(store)).filter(d=>d.reminder.scheduledFor<=now&&d.reminder.status==='scheduled').map(d=>({reminderId:d.reminder.id,taskId:d.reminder.taskId,billId:d.billId,message:d.decision.message||d.taskTitle,essential:d.decision.essential}));}catch{/* reminders never stop the board loading */}
 // One rule for what goes at the top (lib/bear/attention/arbiter.ts): one thing per job, most important first, three at once,
 // and on a hard day only what matters today. The rest waits behind "more", never dropped.
 const today=todayISO(profile.lifeRhythm.timezone||'Australia/Sydney',new Date());const mode=activeDayMode(profile,today);
 const top=homeAttention(due,notices,{hardDay:mode==='chaos'||mode==='wiped'});
 return json({board:await boardP,notices:top.notices,sharing,aiAvailable,due:top.due,later:top.later});
});
