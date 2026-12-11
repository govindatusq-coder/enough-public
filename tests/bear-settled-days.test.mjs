// Settled days: Bear learns which days of the week she gets things done on (settled) and which she puts things off on (busy),
// from what she finishes and what she says "not now" to or snoozes, then times its help around them. Nothing is guessed before
// there is enough to go on, and a day she simply doesn't open Bear is never called busy.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {recordRelief,noteDeferred} from '../lib/bear/adaptive/relief.ts';
import {giveFeedback} from '../lib/bear/adaptive/feedback.ts';
import {learnWeekday,settledDays,resetLearning,emptyLearning} from '../lib/bear/adaptive/learning.ts';
import {reminderTiming} from '../lib/bear/reminders/timing.ts';
import {setProactive} from '../lib/bear/systems/service.ts';
import {decide} from '../lib/bear/systems/opportunities.ts';

const TZ='Australia/Sydney';
const local=iso=>new Intl.DateTimeFormat('en-AU',{timeZone:TZ,weekday:'long'}).format(new Date(iso));
// Sat 5 Dec 2026 … Fri 11 Dec 2026, 10 am Sydney.
const day=(d,hm='10:00')=>new Date(`2026-12-${String(d).padStart(2,'0')}T${hm}:00+11:00`);
const SAT=5,SUN=6,MON=7,TUE=8,WED=9;
async function fresh(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true});return s;}
const done=(s,d,n)=>Promise.all(Array.from({length:n},()=>null)).then(async()=>{for(let i=0;i<n;i++)await recordRelief(s,{event:'responsibility_completed',taskId:null,source:'test',verified:'user_confirmed',visible:false},day(d));});
const learned=async s=>settledDays((await ensureProfile(s)).adaptive);

test('nothing is called settled or busy until she has finished at least ten things',async()=>{
 const s=await fresh();await done(s,SAT,5);await done(s,SUN,4);
 assert.deepEqual(await learned(s),{settled:[],busy:[]},'nine finished: not enough to go on');
 await done(s,TUE,1);
 assert.deepEqual((await learned(s)).settled,[0,6],'ten: Saturday and Sunday stand out');
});

test('busy days come from what she puts off, in her own time zone, not from days she is quiet in the app',async()=>{
 const s=await fresh();await done(s,SAT,5);await done(s,SUN,4);await done(s,WED,2);
 // "Not now" in Lighten Load and "wrong moment" both count as putting something off, on her local day.
 await noteDeferred(s,day(MON,'08:00'));await giveFeedback(s,{taskId:null,kind:'wrong_moment',strategy:null},day(MON,'21:00'));
 const l=await learned(s);
 assert.deepEqual(l.busy,[1],'Monday: put off twice, finished nothing');
 assert.ok(!l.busy.includes(4)&&!l.busy.includes(5),'Thursday and Friday: no use of Bear at all, so nothing is assumed');
 // 11:30 pm Sunday UTC is Monday morning in Sydney.
 const u=await fresh();await noteDeferred(u,new Date('2026-12-06T22:30:00Z'));
 assert.deepEqual((await ensureProfile(u)).adaptive.weekdays.deferred,[0,1,0,0,0,0,0]);
});

test('a day she finishes more on than she puts off is never busy; a settled day needs few put-offs (a third at most)',()=>{
 let l=emptyLearning();
 for(let i=0;i<6;i++)l=learnWeekday(l,6,'done');for(let i=0;i<3;i++)l=learnWeekday(l,6,'deferred');   // Saturday: 6 done, 3 put off
 for(let i=0;i<4;i++)l=learnWeekday(l,2,'done');for(let i=0;i<2;i++)l=learnWeekday(l,2,'deferred');   // Tuesday: 4 done, 2 put off
 const r=settledDays(l);
 assert.ok(!r.settled.includes(6),'Saturday: half as many put off as done, so not settled');
 assert.deepEqual(r.busy,[],'neither day is put off as often as it is finished');
 assert.deepEqual(settledDays(resetLearning(l,'timing')),{settled:[],busy:[]},'Reset under “When you usually get things done” forgets it');
});

const base={tz:TZ,quiet:{startMinute:21*60+30,endMinute:7*60},minutes:10,effort:'low',leadDays:0,dependencies:[],prerequisites:[],askedSomeone:null,needsInfo:false,businessHours:false,reliance:null,postpones:0,kind:'call'};
test('a reminder that would land on her busy day comes on the calmer day before, and says why',()=>{
 // Due Tuesday 5 pm, about an hour of her time: normally Monday 7:30 pm.
 const plain=reminderTiming({...base,now:day(SAT),dueDate:'2026-12-08',dueTime:null,minutes:45});
 assert.equal(local(plain.at),'Monday');
 const moved=reminderTiming({...base,now:day(SAT),dueDate:'2026-12-08',dueTime:null,minutes:45,busyDays:[1]});
 assert.equal(local(moved.at),'Sunday');assert.match(moved.reasons[0],/Monday is usually a busy day for you, so Bear reminds you on Sunday instead/);
 assert.ok(Date.parse(moved.at)<Date.parse(moved.due));
 // Never later than the deadline allows: with no calmer day in time, it stays on the busy day rather than being dropped.
 const close=reminderTiming({...base,now:day(MON,'06:00'),dueDate:'2026-12-07',dueTime:'20:00',busyDays:[1]});
 assert.equal(local(close.at),'Monday');
});

test('on a busy day Bear doesn’t offer help unasked unless it is already prepared',async()=>{
 const s=await fresh();
 await setProactive(s,{on:true,categories:['meals','celebrations','planning'],household:['partner','primary'],week:'mon_fri',windows:['afternoon','weekend'],via:'onboarding'},day(SUN));
 const p=await ensureProfile(s);const plan=a=>decide({profile:{...p,adaptive:a},tasks:[],now:day(MON,'08:00')},4).map(o=>[o.id,local(o.at),!!o.prepared]);
 // An ordinary week: tonight's dinner ideas (ready) on Monday, the Christmas offer on Wednesday.
 assert.deepEqual(plan(null),[['dinner-2026-12-07','Monday',true],['christmas-2026','Wednesday',false]]);
 // Wednesdays are busy for her: the Christmas offer waits for a calmer day; dinner, already prepared, still comes Monday.
 let a=emptyLearning();for(let i=0;i<10;i++)a=learnWeekday(a,6,'done');for(let i=0;i<3;i++)a=learnWeekday(a,3,'deferred');
 const busy=plan(a);
 assert.deepEqual(busy[0],['dinner-2026-12-07','Monday',true]);
 assert.ok(!busy.some(([,d,ready])=>d==='Wednesday'&&!ready),'nothing unprepared on her busy Wednesday');
 assert.ok(busy.some(([id,d])=>id==='christmas-2026'&&d==='Thursday'),'Christmas comes the next calmer day');
});
