// Share replies under the one attention rule (lib/bear/attention/arbiter.ts). When someone answers her share, the push to her
// phone goes only while she has had fewer than two phone notifications today; otherwise it waits in the app. A reply that
// was pushed counts towards the two, so Bear's own notifications that day hold back for it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {stamp} from '../lib/bear/store/store.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {buildOutbox,deliverOutbox,pushesOn,withSharePushes} from '../lib/bear/services/outbox.ts';
import {mayPushNow,ATTENTION} from '../lib/bear/attention/arbiter.ts';

const NOW=new Date('2026-12-07T08:00:00+11:00');
const AT=new Date('2026-12-07T19:35:00+11:00');
const TOKEN='a'.repeat(64);
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 await s.insert('push_subscriptions',stamp(s.userId,{endpoint:`apns:production:${TOKEN}:TEAM123456`,keys:{p256dh:'apns',auth:'apns'},userAgent:null}));return s;}
const remindTask=(s,title,dueAt,at)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title,status:'open',dueAt,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,
 remind:{on:true,at,by:'bear',snoozedUntil:null,risk:'low',reasons:['This leaves you a comfortable margin.'],reminderId:null,setAt:NOW.toISOString()}}));

test('a reply may go to her phone only while she has had fewer than two today; hers and urgent ones keep their own room',()=>{
 assert.equal(ATTENTION.pushPerDay,2);
 assert.ok(mayPushNow({kind:'reply',essential:false},0));assert.ok(mayPushNow({kind:'reply',essential:false},1));
 assert.ok(!mayPushNow({kind:'reply',essential:false},2),'two already: it waits in the app');
 assert.ok(mayPushNow({kind:'reply',essential:true},2));assert.ok(!mayPushNow({kind:'reply',essential:true},3));
 assert.ok(mayPushNow({kind:'own',essential:false},9));
});

test('what counts as today’s phone notifications: sent by the server, scheduled by the phone itself, and replies pushed',()=>{
 const tz='Australia/Sydney';
 const box={profile:{lifeRhythm:{timezone:tz}},sent:{r1:{for:'x',at:'2026-12-07T09:00:00+11:00'},old:{for:'y',at:'2026-12-06T21:00:00+11:00'}},
  planned:[{id:'m1',at:'2026-12-07T12:00:00+11:00'},{id:'m2',at:'2026-12-07T21:00:00+11:00'},{id:'r1',at:'2026-12-07T09:00:00+11:00'}],phone:{ids:['m1','m2','r1']}};
 assert.equal(pushesOn(box,AT),2,'r1 sent, m1 shown by the phone at noon; m2 not yet; yesterday’s not counted; r1 not twice');
 assert.equal(pushesOn(box,AT,[{id:'share-1',at:'2026-12-07T15:00:00+11:00'}]),3);
 assert.equal(pushesOn(box,AT,[{id:'share-1',at:'2026-12-06T15:00:00+11:00'}]),2,'a reply yesterday doesn’t count today');
});

test('once two replies were pushed today, Bear’s own reminder that evening waits; without them it goes',async()=>{
 const s=await person();
 await remindTask(s,'Return the excursion form','2026-12-20','2026-12-07T19:30:00+11:00');
 const box={...(await buildOutbox(s,null,NOW)),serverPush:true};
 const send=async()=>'sent';
 const replies=[{id:'share-a',at:'2026-12-07T10:00:00+11:00'},{id:'share-b',at:'2026-12-07T14:00:00+11:00'}];
 assert.equal((await deliverOutbox(withSharePushes(box,replies),send,AT,{apns:true})).delivered,0,'two replies already today');
 assert.equal((await deliverOutbox(withSharePushes(box,replies.slice(0,1)),send,AT,{apns:true})).delivered,1,'one reply: room for one more');
 assert.equal(withSharePushes(box,[]),box,'nothing to add: unchanged');
});

test('the background watcher: only what could go wrong reaches her phone, one per job, within the day’s allowance',async()=>{
 const {noticesToPush}=await import('../lib/bear/services/outbox.ts');
 const profile={lifeRhythm:{timezone:'Australia/Sydney'},notification:{pushEnabled:true,quietStartMinute:21*60,quietEndMinute:7*60}};
 const box={profile,sent:{},planned:[],phone:{ids:[]}};
 const ns=[{taskId:'a',kind:'await_reply',text:'Bear’s keeping an eye on it'},{taskId:'b',kind:'escalate',text:'time is short'},{taskId:'b',kind:'reconcile_send',text:'did it go?'},{taskId:'c',kind:'reconcile_send',text:'did it go?'}];
 const at=new Date('2026-12-07T15:00:00+11:00');
 assert.deepEqual(noticesToPush(ns,box,at).map(x=>x.taskId+':'+x.kind),['b:escalate','c:reconcile_send'],'reassurance stays in the app; one per job');
 const busy={...box,sent:{x:{for:'',at:'2026-12-07T09:00:00+11:00'},y:{for:'',at:'2026-12-07T10:00:00+11:00'}}};
 assert.equal(noticesToPush(ns,busy,at).length,1,'two already today: room for one urgent one only');
 assert.equal(noticesToPush(ns,box,new Date('2026-12-07T22:30:00+11:00')).length,0,'quiet hours');
 assert.equal(noticesToPush(ns,{...box,profile:{...profile,notification:{...profile.notification,pushEnabled:false}}},at).length,0,'notifications off');
 assert.deepEqual(noticesToPush(ns,box,at,[{id:'watch-b',at:'2026-12-07T09:00:00+11:00'}]).map(x=>x.taskId),['c'],'b was pushed this morning: not again today');
});
