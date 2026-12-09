import 'server-only';
import {loadOutbox,logSharePush,sharePushLog} from './outbox-robot';
import {pushConfig,sendPush} from './push';
import {noticesToPush} from '@/lib/bear/services/outbox';
import type {Notice} from '@/lib/bear/agent/backgroundWatcher';

// What the background watcher found that could go wrong without her goes to her phone, under the one attention rule
// (lib/bear/attention/arbiter.ts): quiet hours, her notification switch, one per job, and the day's allowance. Each push is
// logged (which job and when, never the words) so Bear's own reminders count it. Returns how many went.
export async function pushWatchNotices(userId:string,notices:Notice[],now=new Date()):Promise<number>{
 if(!notices.length||!pushConfig())return 0;
 const box=await loadOutbox(userId).catch(()=>null);if(!box?.subs?.length)return 0;
 const log=(await sharePushLog(new Date(now.getTime()-26*3600e3),userId).catch(()=>new Map<string,{id:string;at:string}[]>())).get(userId)||[];
 let n=0;
 for(const x of noticesToPush(notices,box,now,log)){let ok=false;
  for(const sub of box.subs)if((await sendPush(sub,{title:'Load Bear',body:x.text,url:`/bear/brain/${x.taskId}`,tag:`watch-${x.taskId}`,taskId:x.taskId}).catch(()=>'failed'))==='sent')ok=true;
  if(ok){n++;await logSharePush(userId,`watch-${x.taskId}`,now.toISOString(),`watch-${x.taskId}`).catch(()=>null);}}
 return n;
}
