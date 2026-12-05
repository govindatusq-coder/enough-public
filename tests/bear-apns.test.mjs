// iPhone notifications sent from Load Bear's server: the Apple request, what each answer means, and how the delivery job uses
// her planned messages (once each, within her limits, only when the phone was told the server is sending).
import test from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,verify} from 'node:crypto';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {apnsConfig,apnsDevice,apnsEndpoint,apnsPayload,sendApns,providerToken} from '../lib/bear/services/apns.ts';
import {buildOutbox,deliverOutbox} from '../lib/bear/services/outbox.ts';
import {stamp} from '../lib/bear/store/store.ts';

const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'prime256v1'});
const PEM=privateKey.export({type:'pkcs8',format:'pem'});
const ENV={APNS_KEY_ID:'ABC123DEFG',APNS_PRIVATE_KEY:PEM};
const TOKEN='a'.repeat(64);

test('the Apple key comes from the server settings; nothing is sent without it', ()=>{
 assert.equal(apnsConfig({}),null);
 assert.equal(apnsConfig({APNS_KEY_ID:'short',APNS_PRIVATE_KEY:PEM}),null);
 assert.equal(apnsConfig({APNS_KEY_ID:'ABC123DEFG',APNS_PRIVATE_KEY:'not a key'}),null);
 const c=apnsConfig({...ENV,APNS_PRIVATE_KEY:PEM.replace(/\n/g,'\\n')});   // pasted on one line with \n still works
 assert.ok(c);assert.equal(c.topic,'au.loadbear.app');assert.equal(c.team,null);
 assert.equal(apnsConfig({...ENV,APNS_TEAM_ID:'TEAM123456'}).team,'TEAM123456');
});

test('a phone address round-trips, with the team the app was built for', ()=>{
 const e=apnsEndpoint({token:TOKEN.toUpperCase(),env:'production',team:'TEAM123456'});
 assert.equal(e,`apns:production:${TOKEN}:TEAM123456`);
 assert.deepEqual(apnsDevice(e),{token:TOKEN,env:'production',team:'TEAM123456'});
 assert.deepEqual(apnsDevice(`apns:sandbox:${TOKEN}`),{token:TOKEN,env:'sandbox',team:null});
 assert.equal(apnsDevice('https://web.push.apple.com/x'),null);
});

test('the provider token is a valid ES256 signature from the key, reused for 50 minutes', ()=>{
 const cfg=apnsConfig(ENV);const t0=Date.parse('2026-12-05T10:00:00Z');
 const jwt=providerToken(cfg,'TEAM123456',t0);const [h,c,sig]=jwt.split('.');
 assert.deepEqual(JSON.parse(Buffer.from(h,'base64url')),{alg:'ES256',kid:'ABC123DEFG'});
 assert.deepEqual(JSON.parse(Buffer.from(c,'base64url')),{iss:'TEAM123456',iat:t0/1000});
 assert.ok(verify('sha256',Buffer.from(`${h}.${c}`),{key:publicKey,dsaEncoding:'ieee-p1363'},Buffer.from(sig,'base64url')));
 assert.equal(providerToken(cfg,'TEAM123456',t0+40*60e3),jwt);
 assert.notEqual(providerToken(cfg,'TEAM123456',t0+51*60e3),jwt);
});

test('what is sent to Apple, and what each answer means', async()=>{
 const cfg=apnsConfig(ENV);const dev=apnsDevice(`apns:production:${TOKEN}:TEAM123456`);const seen=[];
 const ok=async r=>{seen.push(r);return {status:200,body:''};};
 const m={title:'Pay the swim fees',body:'Bear has it ready: Pay. Due Tue 8 Dec.',url:'/bear/brain/t1?ready=1',tag:'remind-t1-x',taskId:'t1',category:'BEAR_REMIND',thread:'reminders'};
 assert.equal(await sendApns(cfg,dev,m,ok),'sent');
 const r=seen[0];assert.equal(r.host,'api.push.apple.com');assert.equal(r.path,`/3/device/${TOKEN}`);
 assert.equal(r.headers['apns-topic'],'au.loadbear.app');assert.equal(r.headers['apns-push-type'],'alert');assert.match(r.headers.authorization,/^bearer [\w-]+\.[\w-]+\.[\w-]+$/);
 const body=JSON.parse(r.body);assert.equal(body.aps.alert.title,'Pay the swim fees');assert.equal(body.aps.category,'BEAR_REMIND');assert.equal(body.path,'/bear/brain/t1?ready=1');assert.equal(body.taskId,'t1');
 assert.equal(await sendApns(cfg,{...dev,env:'sandbox'},m,ok),'sent');assert.equal(seen[1].host,'api.sandbox.push.apple.com');
 assert.equal(await sendApns(cfg,dev,m,async()=>({status:410,body:'{"reason":"Unregistered"}'})),'gone','app deleted: the address goes');
 assert.equal(await sendApns(cfg,dev,m,async()=>({status:400,body:'{"reason":"BadDeviceToken"}'})),'gone');
 assert.equal(await sendApns(cfg,dev,m,async()=>({status:403,body:'{"reason":"InvalidProviderToken"}'})),'unauthorised');
 assert.equal(await sendApns(cfg,dev,m,async()=>({status:500,body:''})),'failed','tried again next run');
 assert.equal(await sendApns(cfg,dev,m,async()=>{throw new Error('net');}),'failed');
 assert.equal(await sendApns(cfg,{...dev,team:null},m,ok),'failed','no team id anywhere: nothing sent');
 assert.equal(JSON.parse(apnsPayload({...m,category:null})).aps.category,undefined);
});

const NOW=new Date('2026-12-07T08:00:00+11:00');   // Monday 8 am
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 await s.insert('push_subscriptions',stamp(s.userId,{endpoint:`apns:production:${TOKEN}:TEAM123456`,keys:{p256dh:'apns',auth:'apns'},userAgent:null}));return s;}
const remindTask=(s,title,dueAt,at)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title,status:'open',dueAt,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,
 remind:{on:true,at,by:'bear',snoozedUntil:null,risk:'low',reasons:['This leaves you a comfortable margin.'],reminderId:null,setAt:NOW.toISOString()}}));

test('the delivery job sends her planned messages to the iPhone once each, only after the phone was told the server is sending', async()=>{
 const s=await person();
 await remindTask(s,'Return the excursion form','2026-12-09','2026-12-07T19:30:00+11:00');
 const box=await buildOutbox(s,null,NOW);
 assert.ok(box.planned.some(n=>n.kind==='remind'),'her reminder is in the plan');
 const sends=[];const send=async(sub,p)=>{sends.push({sub,p});return 'sent';};
 const at=new Date('2026-12-07T19:35:00+11:00');
 let r=await deliverOutbox(box,send,at,{apns:true});assert.equal(r.delivered,0,'the phone is still scheduling its own: the server waits');
 r=await deliverOutbox({...box,serverPush:true},send,at,{apns:false});assert.equal(r.delivered,0,'no Apple key: nothing sent');
 r=await deliverOutbox({...box,serverPush:true},send,at,{apns:true});
 assert.equal(r.delivered,1);assert.equal(sends[0].p.title,'Return the excursion form');assert.equal(sends[0].p.category,'BEAR_REMIND');assert.match(sends[0].p.url,/\?remind=1$/);
 const again=await deliverOutbox(r.box,send,new Date(at.getTime()+15*60e3),{apns:true});assert.equal(again.delivered,0,'never twice');
 // Rebuilt after she uses Bear: what was already sent stays sent.
 const rebuilt=await buildOutbox(s,r.box,new Date(at.getTime()+20*60e3));
 assert.equal((await deliverOutbox({...rebuilt,serverPush:true},send,new Date(at.getTime()+30*60e3),{apns:true})).delivered,0);
});

test('the iPhone never gets one in quiet hours, on a hard day (unless it is due), or late by hours; two a day at most', async()=>{
 const s=await person();
 await remindTask(s,'Return the excursion form','2026-12-20','2026-12-07T19:30:00+11:00');
 const box={...(await buildOutbox(s,null,NOW)),serverPush:true};
 const send=async()=>'sent';
 assert.equal((await deliverOutbox(box,send,new Date('2026-12-07T23:30:00+11:00'),{apns:true})).delivered,0,'quiet hours');
 assert.equal((await deliverOutbox(box,send,new Date('2026-12-08T08:00:00+11:00'),{apns:true})).delivered,0,'over three hours late: dropped, not sent at a random time');
 const hard={...box,profile:{...box.profile,dayMode:'wiped',dayModeSetAt:'2026-12-07T08:00:00+11:00'}};
 assert.equal((await deliverOutbox(hard,send,new Date('2026-12-07T19:35:00+11:00'),{apns:true})).delivered,0,'a wiped day: only what can’t wait');
 const busy={...box,sent:{a:{for:'x',at:'2026-12-07T09:00:00+11:00'},b:{for:'y',at:'2026-12-07T12:00:00+11:00'}}};
 assert.equal((await deliverOutbox(busy,send,new Date('2026-12-07T19:35:00+11:00'),{apns:true})).delivered,0,'two already today');
 // Apple refusing: counted, so the phone goes back to scheduling its own.
 const r=await deliverOutbox(box,async()=>'failed',new Date('2026-12-07T19:35:00+11:00'),{apns:true});
 assert.equal(r.failed,1);assert.equal(r.box.apns.fails,1);
});
