// Deadline reminders as her choice: only for things with a due date; Bear picks how far ahead from what the task depends on and
// what could go wrong (and says why); she can snooze, choose her own time, move the due date (Bear re-plans), or turn it off.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {stamp} from '../lib/bear/store/store.ts';
import {reminderTiming,describeTiming} from '../lib/bear/reminders/timing.ts';
import {reminderView,setRemind} from '../lib/bear/reminders/service.ts';
import {calendarLink,readCalendarLink,reminderIcs} from '../lib/bear/reminders/calendar.ts';
import {nativeSync} from '../lib/bear/places/service.ts';

const TZ='Australia/Sydney';
const NOW=new Date('2026-12-05T10:00:00+11:00');   // Saturday 10 am
const QUIET={startMinute:21*60+30,endMinute:7*60};
const base={now:NOW,tz:TZ,quiet:QUIET,minutes:10,effort:'low',leadDays:0,dependencies:[],prerequisites:[],askedSomeone:null,needsInfo:false,businessHours:false,reliance:null,postpones:0,kind:'call'};
const local=iso=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false,weekday:'short'}).format(new Date(iso));

test('timing: Bear reminds further ahead the more a task depends on and the riskier it is, and says why', ()=>{
 const quick=reminderTiming({...base,dueDate:'2026-12-10',dueTime:null});
 assert.match(local(quick.at),/Thu.*12\/10.*08:30|2026-12-10.*08:30/);assert.equal(quick.risk,'low');assert.match(quick.reasons[0],/quick/);
 const signed=reminderTiming({...base,dueDate:'2026-12-10',dueTime:null,kind:'form',minutes:20,dependencies:[{what:'Sam signing it',kind:'person',expectedBy:null,open:true}]});
 assert.ok(Date.parse(signed.at)<Date.parse(quick.at)-2*864e5,'a form someone has to sign gets days, not hours');assert.match(signed.reasons[0],/depends on Sam signing it/);
 const order=reminderTiming({...base,dueDate:'2026-12-12',dueTime:null,kind:'acquire',leadDays:3});
 assert.ok((Date.parse(order.due)-Date.parse(order.at))/36e5>=96,'an order that takes 3 days is reminded 4+ days ahead');assert.match(order.reasons[0],/3 days/);
 const risky=reminderTiming({...base,dueDate:'2026-12-10',dueTime:'12:00',businessHours:true,reliance:'yes',kind:'appointment'});
 assert.equal(risky.risk,'high');assert.match(local(risky.at),/08:30/);assert.doesNotMatch(local(risky.at),/Sat|Sun/,'business-hours tasks land on a weekday morning');
 assert.ok(risky.reasons.some(r=>/relying on you/.test(r)));
 const met=reminderTiming({...base,dueDate:'2026-12-10',dueTime:null,kind:'form',minutes:20,dependencies:[{what:'Sam signing it',kind:'person',expectedBy:null,open:false}]});
 assert.ok(Date.parse(met.at)>Date.parse(signed.at),'once the dependency is met, it needs less notice');
});

test('timing: close deadlines are reminded soon (never in quiet hours); a past deadline gets none', ()=>{
 const today=reminderTiming({...base,dueDate:'2026-12-05',dueTime:'15:00'});assert.ok(today.soon);assert.match(today.reasons[0],/close/);
 assert.ok(Date.parse(today.at)>=NOW.getTime()+15*60e3&&Date.parse(today.at)<Date.parse(today.due));
 const late=new Date('2026-12-05T22:00:00+11:00');
 const tomorrow=reminderTiming({...base,now:late,dueDate:'2026-12-06',dueTime:'12:00',dependencies:[{what:'the parcel',kind:'delivery',expectedBy:null,open:true}]});
 const m=+local(tomorrow.at).match(/(\d{2}):(\d{2})$/)[1];assert.ok(m>=7&&m<21,`not in quiet hours (${local(tomorrow.at)})`);
 assert.equal(reminderTiming({...base,dueDate:'2026-12-04',dueTime:null}),null);
 for(let d=6;d<=20;d++){const t=reminderTiming({...base,dueDate:`2026-12-${String(d).padStart(2,'0')}`,dueTime:null,minutes:90,reliance:'yes'});const h=+local(t.at).match(/(\d{2}):\d{2}$/)[1];assert.ok(h>=7&&h<21);}
 const d=describeTiming(reminderTiming({...base,dueDate:'2026-12-10',dueTime:null,minutes:45}),TZ);assert.match(d.ahead,/the day before|days before/);
});

async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
async function task(s,title,extra={}){const t={id:crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title,status:'open',dueAt:null,estimatedMinutes:15,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...extra};await s.insert('tasks',t);return t;}
const live=async(s,id)=>(await s.list('reminders')).filter(r=>r.taskId===id&&['scheduled','snoozed'].includes(r.status));

test('a reminder is only offered with a due date, and only when she turns it on', async()=>{
 const s=await person();const nodate=await task(s,'Sort out the photos');
 const v=await reminderView(s,nodate.id,NOW);assert.equal(v.eligible,false);assert.match(v.why,/due date/);
 const r=await setRemind(s,nodate.id,{action:'on'},NOW);assert.match(r.error,/due date/);assert.equal((await live(s,nodate.id)).length,0);
 const form=await task(s,'Return the excursion form',{dueAt:'2026-12-10'});
 const off=await reminderView(s,form.id,NOW);assert.equal(off.eligible,true);assert.equal(off.on,false);assert.ok(off.suggested.when,'Bear says when it would remind her');
 const on=await setRemind(s,form.id,{action:'on'},NOW);assert.equal(on.view.on,true);assert.equal(on.view.at,off.suggested.at);
 const rows=await live(s,form.id);assert.equal(rows.length,1,'one reminder, no extra "evening before" copy');assert.equal(rows[0].scheduledFor,off.suggested.at);
 const t=await s.get('tasks',form.id);assert.equal(t.remind.by,'bear');assert.ok(t.remind.reasons.length);
 await setRemind(s,form.id,{action:'off'},NOW);assert.equal((await live(s,form.id)).length,0);assert.equal((await reminderView(s,form.id,NOW)).on,false);
 const done=await task(s,'Pay the gas bill',{dueAt:'2026-12-10',status:'done'});assert.equal((await reminderView(s,done.id,NOW)).eligible,false);
});

test('dependencies and risk change Bear’s choice: waiting on another task, or someone asked who hasn’t said yes', async()=>{
 const s=await person();const plain=await task(s,'Email the school',{dueAt:'2026-12-12'});
 const blocked=await task(s,'Submit the camp form',{dueAt:'2026-12-12'});const first=await task(s,'Get the medical form signed',{dueAt:'2026-12-11'});
 await s.insert('task_dependencies',stamp(s.userId,{taskId:blocked.id,dependsOnTaskId:first.id}));
 const asked=await task(s,'Book the plumber',{dueAt:'2026-12-12',delegation:{id:'d',to:'Sam',status:'SENT',at:NOW.toISOString()}});
 const at=async t=>Date.parse((await reminderView(s,t.id,NOW)).suggested.at);
 assert.ok(await at(blocked)<await at(plain),'a task waiting on another is reminded earlier');
 assert.ok(await at(asked)<await at(plain),'asked someone who hasn’t said yes: earlier, with time to do it herself');
 assert.ok((await reminderView(s,blocked.id,NOW)).suggested.reasons.some(r=>/Get the medical form signed/.test(r)));
 assert.ok((await reminderView(s,asked.id,NOW)).suggested.reasons.some(r=>/asked Sam/.test(r)));
});

test('snooze, her own time, and moving the due date (Bear re-plans; her own time stays if it still fits)', async()=>{
 const s=await person();const t=await task(s,'Return the library books',{dueAt:'2026-12-10'});await setRemind(s,t.id,{action:'on'},NOW);
 const h=await setRemind(s,t.id,{action:'snooze',until:'hour'},NOW);assert.equal(h.view.snoozedUntil,new Date(NOW.getTime()+3600e3).toISOString());
 assert.equal((await live(s,t.id)).length,1);assert.equal((await live(s,t.id))[0].scheduledFor,h.view.snoozedUntil);
 const tm=await setRemind(s,t.id,{action:'snooze',until:'tomorrow'},NOW);assert.match(local(tm.view.at),/2026-12-06.*08:30|12\/06.*08:30|Sun.*08:30/);
 const mine=new Date('2026-12-08T18:00:00+11:00').toISOString();const y=await setRemind(s,t.id,{action:'at',at:mine},NOW);assert.equal(y.view.by,'you');assert.equal(y.view.at,mine);
 const later=await setRemind(s,t.id,{action:'due',dueAt:'2026-12-17'},NOW);assert.equal(later.view.at,mine,'her own time still fits before the new date');assert.equal(later.view.dueAt,'2026-12-17');
 const sooner=await setRemind(s,t.id,{action:'due',dueAt:'2026-12-07'},NOW);assert.equal(sooner.view.by,'bear','her time no longer fits: Bear re-plans');
 assert.ok(Date.parse(sooner.view.at)<Date.parse('2026-12-07T17:00:00+11:00'));
 const back=await setRemind(s,t.id,{action:'on'},NOW);const before=back.view.at;
 const moved=await setRemind(s,t.id,{action:'due',dueAt:'2026-12-20'},NOW);assert.ok(Date.parse(moved.view.at)>Date.parse(before),'Bear’s reminder moves with the due date');
 assert.equal((await live(s,t.id)).length,1,'never two live reminders for one task');
 const past=await setRemind(s,t.id,{action:'at',at:new Date(NOW.getTime()-60e3).toISOString()},NOW);assert.match(past.error,/future/);
});

test('Calendar alert: a signed link that opens without sign-in, an event with an alert at Bear’s time; tampering fails; private things stay private', ()=>{
 const secret='x'.repeat(40);const item={t:'Return the excursion form',at:'2026-12-07T08:30:00.000Z',due:'2026-12-10T06:00:00.000Z',u:'/bear/brain/abc?remind=1',k:'abc:1'};
 const url=calendarLink('https://bear.example',secret,item);const q=new URL(url).searchParams;
 const back=readCalendarLink(secret,q.get('d'),q.get('s'));assert.equal(back.t,item.t);
 assert.equal(readCalendarLink(secret,q.get('d'),q.get('s').replace(/.$/,c=>c==='A'?'B':'A')),null);assert.equal(readCalendarLink(null,q.get('d'),q.get('s')),null);
 const ics=reminderIcs(back,'https://bear.example');
 assert.match(ics,/DTSTART:20261207T083000Z/);assert.match(ics,/BEGIN:VALARM\r\nACTION:DISPLAY/);assert.match(ics,/TRIGGER:-PT0M/);assert.match(ics,/URL:https:\/\/bear\.example\/bear\/brain\/abc\?remind=1/);
 const priv=readCalendarLink(secret,...(u=>[u.searchParams.get('d'),u.searchParams.get('s')])(new URL(calendarLink('https://bear.example',secret,{...item,t:'Pick up the prescription'}))));
 assert.equal(priv.t,'Something on your list');
});

test('the phone gets only reminders she turned on, with the task link; private titles are generic', async()=>{
 const s=await person();const a=await task(s,'Return the excursion form',{dueAt:'2026-12-10'});const b=await task(s,'Pay the rego',{dueAt:'2026-12-11'});
 const c=await task(s,'Pick up the prescription',{dueAt:'2026-12-09'});
 await setRemind(s,a.id,{action:'on'},NOW);await setRemind(s,c.id,{action:'on'},NOW);
 const all=(await nativeSync(s,NOW)).reminders;const r=all.filter(x=>!x.id.includes('-after-'));assert.equal(r.length,2);
 assert.equal(all.filter(x=>x.id.includes('-after-')).length,2,'each also gets a "Did you get to it?" check-in after the due date');assert.ok(!r.some(x=>x.taskId===b.id),'not switched on: not sent to the phone');
 const ra=r.find(x=>x.taskId===a.id);assert.equal(ra.title,'Return the excursion form');assert.equal(ra.url,`/bear/brain/${a.id}?remind=1`);assert.match(ra.body,/^Due /);
 assert.equal(r.find(x=>x.taskId===c.id).title,'Something on your list is due soon');
 await s.update('tasks',a.id,{status:'done'});assert.equal((await nativeSync(s,NOW)).reminders.filter(x=>x.taskId===a.id).length,0,'done: its reminder and check-in are withdrawn from the phone');
});
