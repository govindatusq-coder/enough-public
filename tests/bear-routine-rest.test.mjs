// Routines leave her list empty: a routine ticked off makes its next round straight away (reminders and the calendar still
// know), but it rests off her lists until a day or so before it's due, then comes back by itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {boardView,unload,openTasks} from '../lib/bear/board/service.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {applyWhen,whenSchema} from '../lib/bear/services/when.ts';
import {reopenTask} from '../lib/bear/services/task-edit.ts';
import {homeView} from '../lib/bear/services/home.ts';
import {comesBack,isResting,REST_LEAD} from '../lib/bear/rhythm/rest.ts';

const NOW=new Date('2027-01-04T10:00:00+11:00');   // Monday 4 January, Sydney
const backend=new MemoryBackend();let n=0;
async function person(){const id=`c0c0c0c0-0000-4000-8000-${String(++n).padStart(12,'0')}`;const s=backend.for(id);await ensureProfile(s);await saveProfile(s,{name:'Sarah',areas:['home'],onboardingComplete:true});return s;}
async function routine(s,text,repeat,date){const r=await unload(s,null,{text,via:'text'},NOW);const id=r.added[0].id;await applyWhen(s,[id],whenSchema.parse({date,repeat}),NOW);return id;}
const onBoard=b=>[...b.inbox,...Object.values(b.byList).flat()].map(t=>t.title);

test('when the next round comes back: the day for daily, the day before weekly, two for fortnightly, three for monthly, two weeks for yearly',()=>{
 assert.deepEqual(REST_LEAD,{day:0,weekday:0,week:1,fortnight:2,month:3,year:14});
 assert.equal(comesBack('day','2027-01-05',null,'2027-01-04'),'2027-01-05');
 assert.equal(comesBack('week','2027-01-11',null,'2027-01-04'),'2027-01-10');
 assert.equal(comesBack('fortnight','2027-01-18',null,'2027-01-04'),'2027-01-16');
 assert.equal(comesBack('month','2027-02-04',null,'2027-01-04'),'2027-02-01');
 assert.equal(comesBack('year','2028-01-04',null,'2027-01-04'),'2027-12-21');
 // An early reminder she asked for (3 days, in minutes) brings it back at least that early.
 assert.equal(comesBack('week','2027-01-11',3*1440,'2027-01-04'),'2027-01-08');
 // Due today, or so soon it's within the lead: simply there.
 assert.equal(comesBack('day','2027-01-04',null,'2027-01-04'),null);
 assert.equal(comesBack('week','2027-01-05',null,'2027-01-04'),null);
 assert.equal(isResting({restUntil:'2027-01-10'},'2027-01-09'),true);
 assert.equal(isResting({restUntil:'2027-01-10'},'2027-01-10'),false,'back on its day');
});

test('ticking off a weekly routine leaves her list empty, and tells her when it comes back',async()=>{
 const s=await person();const id=await routine(s,'Change the sheets','week','2027-01-04');
 assert.ok(onBoard(await boardView(s,NOW)).includes('Change the sheets'));
 const r=await completeTask(s,{taskId:id,method:null,expectNext:null},NOW);
 assert.ok(r.next,'the next round is made');assert.equal(r.next.dueAt,'2027-01-11');assert.equal(r.next.backOn,'2027-01-10');
 const b=await boardView(s,NOW);
 assert.ok(!onBoard(b).includes('Change the sheets'),`off her lists: ${onBoard(b).join(' | ')}`);
 assert.deepEqual(b.resting.map(t=>[t.title,t.backOn]),[['Change the sheets','2027-01-10']],'shown in Routines with when it is back');
 assert.ok(!(await openTasks(s)).some(t=>t.title==='Change the sheets'));
 assert.ok((await openTasks(s,{resting:true})).some(t=>t.title==='Change the sheets'),'still there for checks that need every job');
 const home=await homeView(s,NOW);assert.ok(!JSON.stringify(home).includes('Change the sheets'),'not on Home either');
 // On its day it's back by itself: nothing to do.
 const SAT=new Date('2027-01-09T10:00:00+11:00'),SUN=new Date('2027-01-10T08:00:00+11:00');
 assert.ok(!onBoard(await boardView(s,SAT)).includes('Change the sheets'),'still resting the day before');
 assert.ok(onBoard(await boardView(s,SUN)).includes('Change the sheets'),'back the day before it is due');
});

test('a daily routine comes back the next morning; its reminder is still planned',async()=>{
 const s=await person();const id=await routine(s,'Take my vitamins','day','2027-01-04');
 const r=await completeTask(s,{taskId:id,method:null,expectNext:null},NOW);
 assert.equal(r.next.dueAt,'2027-01-05');assert.equal(r.next.backOn,'2027-01-05');
 assert.ok(!onBoard(await boardView(s,NOW)).includes('Take my vitamins'),'clear for the rest of today');
 assert.ok(onBoard(await boardView(s,new Date('2027-01-05T07:00:00+11:00'))).includes('Take my vitamins'),'there tomorrow morning');
});

test('undo brings the routine back and takes away the next round Bear had just made (no doubles)',async()=>{
 const s=await person();const id=await routine(s,'Put the bins out','week','2027-01-04');
 await completeTask(s,{taskId:id,method:null,expectNext:null},NOW);
 await reopenTask(s,id);
 const open=(await openTasks(s,{resting:true})).filter(t=>t.title==='Put the bins out');
 assert.deepEqual(open.map(t=>t.id),[id],'just the one, the original, back on her list');
});

test('a job that does not repeat is unchanged: no resting, nothing made',async()=>{
 const s=await person();const r=await unload(s,null,{text:'Call the plumber',via:'text'},NOW);
 const c=await completeTask(s,{taskId:r.added[0].id,method:null,expectNext:null},NOW);
 assert.equal(c.next,null);assert.deepEqual((await boardView(s,NOW)).resting,[]);
});
