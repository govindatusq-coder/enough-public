import 'server-only';
import {inQuietHours} from '@/lib/bear/board/logic';
import {noticeFor,type Share} from '@/lib/bear/board/shares';
import {loadOutbox,logSharePush,sharePushLog} from './outbox-robot';
import {pushesOn} from '@/lib/bear/services/outbox';
import {mayPushNow} from '@/lib/bear/attention/arbiter';
import {pushConfig,sendPush} from './push';

// Tell the person who shared something that the other person answered (or finished it), straight away, by push.
// Their push subscriptions are read from their delivery outbox (the same one reminders use), so no master key is needed.
// Nothing is sent during their quiet hours, if they turned notifications off, or if push isn't set up: they see it in the
// app instead (home notice and the Shared screen). It follows the one attention rule: once she has had today's phone
// notifications (two), an answer waits in the app ('held'), and an answer that is pushed counts towards the two.
// Returns what happened so callers never claim more than was done.
export type SharePushResult='sent'|'quiet'|'held'|'off'|'no_device'|'failed'|'nothing';
export async function pushToSender(share:Share,now=new Date()):Promise<SharePushResult>{
 const text=noticeFor(share);if(!text)return 'nothing';
 if(!pushConfig())return 'off';
 const box=await loadOutbox(share.senderId).catch(()=>null);
 if(!box||!box.subs?.length)return 'no_device';
 if(!box.profile?.notification?.pushEnabled)return 'off';
 if(inQuietHours(box.profile.notification,now,box.profile.lifeRhythm?.timezone||'Australia/Sydney'))return 'quiet';
 const log=(await sharePushLog(new Date(now.getTime()-26*3600e3),share.senderId).catch(()=>new Map<string,{id:string;at:string}[]>())).get(share.senderId)||[];
 if(!mayPushNow({kind:'reply',essential:false},pushesOn(box,now,log)))return 'held';
 let sent=0;
 for(const sub of box.subs){if((await sendPush(sub,{title:'Load Bear',body:text,url:'/bear/shared',tag:`share-${share.id}`}).catch(()=>'failed'))==='sent')sent++;}
 if(sent)await logSharePush(share.senderId,share.id,now.toISOString()).catch(()=>null);
 return sent?'sent':'failed';
}
