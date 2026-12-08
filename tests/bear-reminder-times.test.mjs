// Reminders at the right time. A time she picks is exactly when she's reminded (with or without Urgent), never moved by quiet
// hours or dropped by Bear's two-a-day limit; a push never goes early or hours late; the iPhone always keeps its own exact-time
// reminders (the server sends only what the phone doesn't have); and when her device changes time zone, a time she picked stays
// the same time on the clock.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {applyWhen,whenSchema} from '../lib/bear/services/when.ts';
import {fitMessages,planMessages} from '../lib/bear/services/messages.ts';
import {buildOutbox,deliverOutbox} from '../lib/bear/services/outbox.ts';
import {setTimeZone} from '../lib/bear/services/timezone.ts';
import {stamp} from '../lib/bear/store/store.ts';

const NOW=new Date('2026-12-07T09:00:00+11:00');   // Monday morning, Sydney
const TOKEN='a'.repeat(64);
async function person(subs=[]){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 for(const endpoint of subs)await s.insert('push_subscriptions',stamp(s.userId,{endpoint,keys:{p256dh:'p',auth:'a'},userAgent:null}));return s;}
async function drop(s,text,when){const r=await unload(s,null,{text,via:'text'},NOW);await applyWhen(s,r.added.map(a=>a.id),whenSchema.parse(when),NOW);return s.get('tasks',r.added[0].id);}
const sydney=iso=>new Date(iso).toISOString();

test('a time she picks without Urgent is exactly when Bear reminds her', async()=>{
 const s=await person();const t=await drop(s,'Call the dentist',{date:'2026-12-09',time:'15:00'});
 assert.equal(t.remind.by,'you');assert.equal(t.remind.at,sydney('2026-12-09T15:00:00+11:00'));
 const e=await drop(s,'Book the vet',{date:'2026-12-09',time:'15:00',early:30});
 assert.equal(e.remind.at,sydney('2026-12-09T14:30:00+11:00'),'with an early reminder: that long before');
 const d=await drop(s,'Return the camp form',{date:'2026-12-09'});assert.equal(d.remind.by,'bear','a bare day: Bear times it');
});

test('her own time is never moved out of quiet hours or dropped by the two-a-day limit', ()=>{
 const m=(id,at,own,essential=false)=>({id,kind:'remind',taskId:id,at,title:id,body:'',url:'/',category:'BEAR_REMIND',essential,own});
 const quiet={startMinute:21*60+30,endMinute:7*60};
 const out=fitMessages([m('late',sydney('2026-12-08T22:30:00+11:00'),true),m('b1','2026-12-08T09:00:00+11:00',false),m('b2','2026-12-08T12:00:00+11:00',false),
  m('b3','2026-12-08T13:00:00+11:00',false),m('mine','2026-12-08T17:00:00+11:00',true)],{tz:'Australia/Sydney',quiet,now:NOW});
 assert.equal(out.find(x=>x.id==='late').at,sydney('2026-12-08T22:30:00+11:00'),'10:30 pm, as she set it');
 assert.ok(out.some(x=>x.id==='mine'),'hers is never the one dropped');
 assert.equal(out.filter(x=>!x.own).length,2,'Bear still keeps to two of its own');
 const bear=fitMessages([m('b',sydney('2026-12-08T22:30:00+11:00'),false)],{tz:'Australia/Sydney',quiet,now:NOW});
 assert.equal(bear[0].at,sydney('2026-12-09T07:00:00+11:00'),'Bear’s own still waits for the morning');
});

test('a browser push goes at its time: not early, not hours late, and hers even in quiet hours', async()=>{
 const s=await person(['https://push.example/1']);
 const mine=await drop(s,'Take the bins out',{date:'2026-12-07',time:'22:15'});
 const box=await buildOutbox(s,null,NOW);const sends=[];const send=async(_s,p)=>{sends.push(p);return 'sent';};
 assert.equal((await deliverOutbox(box,send,new Date('2026-12-07T21:00:00+11:00'))).delivered,0,'not early');
 const r=await deliverOutbox(box,send,new Date('2026-12-07T22:20:00+11:00'));assert.equal(r.delivered,1,'10:20 pm: hers goes, quiet hours or not');
 assert.equal(sends[0].tag,mine.remind.reminderId);
 const late=await buildOutbox(s,null,NOW);
 assert.equal((await deliverOutbox(late,send,new Date('2026-12-08T11:00:00+11:00'))).delivered,0,'next morning: too late to make sense');
});

test('the iPhone keeps its own exact-time reminders; the server sends it only what it doesn’t have', async()=>{
 const s=await person([`apns:production:${TOKEN}:TEAM123456`]);
 await drop(s,'Return the library books',{date:'2026-12-07',time:'17:00'});
 const box=await buildOutbox(s,null,NOW);const planned=box.planned.filter(m=>m.kind==='remind');assert.equal(planned.length,1);
 const send=async()=>'sent';const at=new Date('2026-12-07T17:05:00+11:00');
 assert.equal((await deliverOutbox(box,send,at,{apns:true})).delivered,0,'no record of the phone: it is scheduling its own, so nothing is sent');
 assert.equal((await deliverOutbox({...box,phone:{at:NOW.toISOString(),ids:planned.map(m=>m.id)}},send,at,{apns:true})).delivered,0,'the phone has it: no second copy');
 assert.equal((await deliverOutbox({...box,phone:{at:NOW.toISOString(),ids:[]}},send,at,{apns:true})).delivered,1,'planned after its last sync: the server sends it');
});

test('her device changes time zone: 6 pm she picked is still 6 pm on the new clock; Bear’s own is timed again', async()=>{
 const s=await person();const mine=await drop(s,'Ring Mum',{date:'2026-12-10',time:'18:00'});const bears=await drop(s,'Renew the car rego',{date:'2026-12-12'});
 assert.equal(mine.remind.at,sydney('2026-12-10T18:00:00+11:00'));
 const r=await setTimeZone(s,'Australia/Perth',NOW);assert.equal(r.changed,true);
 const moved=(await s.get('tasks',mine.id)).remind;
 assert.equal(moved.at,sydney('2026-12-10T18:00:00+08:00'),'6 pm Perth time');assert.equal(moved.by,'you','still hers');
 const after=await s.get('tasks',bears.id);assert.equal(after.remind.on,true);assert.equal(after.remind.by,'bear');
 assert.ok((await planMessages(s,NOW)).some(m=>m.taskId===mine.id&&m.at===moved.at),'and the phone is told the new time');
 const reminders=(await s.list('reminders',{where:[{column:'task_id',value:mine.id},{column:'status',op:'in',value:['scheduled','snoozed']}]}));
 assert.deepEqual(reminders.map(x=>x.scheduledFor),[moved.at],'only the new one is waiting');
 await setTimeZone(s,'Australia/Sydney',NOW);
 assert.equal((await s.get('tasks',mine.id)).remind.at,sydney('2026-12-10T18:00:00+11:00'),'and back again: 6 pm Sydney');
});
