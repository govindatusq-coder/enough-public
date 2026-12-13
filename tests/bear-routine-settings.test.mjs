// Routines that fit her week: the days she picks, a time of day, and school-day routines that skip the holidays, asked one
// short question at a time in Bear Brain. Term dates are the education departments' own (lib/bear/understand/school-terms.ts).
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {startRoutines,fillStarter} from '../lib/bear/understand/routines.ts';
import {STATE_TERMS,covered,inTerm,stateFromTimezone,systemFromName} from '../lib/bear/understand/school-terms.ts';
import {firstOccurrence,nextOccurrence,routineQuestion,routineWords} from '../lib/bear/understand/routine-settings.ts';
import {setRoutine,routineSchema} from '../lib/bear/services/routine-edit.ts';
import {repeatNext} from '../lib/bear/services/when.ts';
import {boardView} from '../lib/bear/board/service.ts';

const NOW=new Date('2026-12-12T09:00:00+10:00');
const dow=d=>new Date(`${d}T12:00:00Z`).getUTCDay();
async function fresh(tz='Australia/Brisbane'){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const p=await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true,lifeRhythm:{...p.lifeRhythm,timezone:tz}});return s;}
const byTitle=async(s,title)=>(await s.list('tasks')).find(t=>t.title===title&&t.status==='open');

test('term dates: official, in order, school days only, no overlaps',()=>{
 for(const st of Object.values(STATE_TERMS)){
  assert.match(st.source,/^https:\/\/[a-z.]+\.(?:gov|edu)\.au\//);assert.equal(st.terms.length,8,`${st.state}: four terms in 2026 and 2027`);
  st.terms.forEach((t,i)=>{assert.ok(t.start<=t.end);assert.ok(![0,6].includes(dow(t.start))&&![0,6].includes(dow(t.end)),`${st.state} term ${i+1} starts and ends on a weekday`);
   if(i)assert.ok(st.terms[i-1].end<t.start,`${st.state}: terms don't overlap`);});
 }
 assert.ok(!STATE_TERMS.SA&&!STATE_TERMS.ACT&&!STATE_TERMS.NT,'no official dates read for these: none made up');
 assert.ok(inTerm(STATE_TERMS.QLD.terms,'2026-12-11'));assert.ok(!inTerm(STATE_TERMS.QLD.terms,'2026-12-14'));
 assert.ok(covered(STATE_TERMS.QLD.terms,'2027-12-31'));assert.ok(!covered(STATE_TERMS.QLD.terms,'2028-02-01'));
});

test('guesses: state from the time zone, school type from its name',()=>{
 assert.equal(stateFromTimezone('Australia/Brisbane'),'QLD');assert.equal(stateFromTimezone('Australia/Perth'),'WA');assert.equal(stateFromTimezone('Europe/London'),null);
 assert.equal(systemFromName('St Joseph’s Primary'),'catholic');assert.equal(systemFromName('Our Lady of the Rosary'),'catholic');
 assert.equal(systemFromName('Ashgrove State School'),'state');assert.equal(systemFromName('Brisbane Grammar'),'independent');assert.equal(systemFromName('Riverside'),null);
});

test('next dates: her days, her day of the month, school terms only',()=>{
 assert.equal(nextOccurrence('2026-12-14','week',{days:[1,4]}),'2026-12-17','Mon → Thu');
 assert.equal(nextOccurrence('2026-12-17','week',{days:[1,4]}),'2026-12-21','Thu → next Mon');
 assert.equal(nextOccurrence('2026-12-15','fortnight',{days:[2]}),'2026-12-29');
 assert.equal(nextOccurrence('2027-01-31','month',{monthDay:31}),'2027-02-28');assert.equal(nextOccurrence('2027-02-28','month',{monthDay:31}),'2027-03-31','the 31st comes back after a short month');
 const qld={school:{system:'state',state:'QLD'}};
 assert.equal(nextOccurrence('2026-12-11','weekday',qld),'2027-01-27','end of term 4 → first day of 2027');
 assert.equal(nextOccurrence('2026-04-02','weekday',qld),'2026-04-20','Easter holidays skipped');
 assert.equal(nextOccurrence('2026-12-11','weekday',{school:{system:'every'}}),'2026-12-14','every weekday: holidays too');
 assert.equal(nextOccurrence('2028-02-01','weekday',qld),'2028-02-02','past the dates held, it carries on every weekday');
 assert.equal(nextOccurrence('2026-12-11','weekday',{school:{system:'catholic',state:'SA'}}),'2026-12-14','no official SA dates: every weekday');
 assert.equal(nextOccurrence('2026-12-11','weekday',{school:{system:'independent',terms:[{start:'2027-02-01',end:'2027-04-01'}]}}),'2027-02-01','her school’s own dates');
 assert.equal(firstOccurrence('2026-12-12','weekday',qld,null),'2027-01-27');
 assert.equal(firstOccurrence('2026-12-12','week',{days:[2]},null),'2026-12-15');
 assert.equal(firstOccurrence('2026-12-12','week',{part:'morning'},null),null,'a time of day alone gives no date');
});

test('how routines read',()=>{
 const w=(repeat,routine,dueAt=null)=>routineWords({title:'x',repeat,dueAt,routine});
 assert.equal(w('week',{days:[1,4],part:'morning'}),'Mon & Thu · mornings');
 assert.equal(w('week',{days:[2]}),'Tuesdays');assert.equal(w('week',{days:[1,2,3,4,5]}),'Weekdays');
 assert.equal(w('weekday',{school:{system:'state',state:'QLD'}}),'School days · QLD state school terms');
 assert.equal(w('weekday',{school:{system:'catholic',state:'VIC'},part:'evening'}),'School days · VIC terms, check your school’s · evenings');
 assert.equal(w('weekday',{school:{system:'every'}}),'Weekdays');
 assert.equal(w('month',{monthDay:15}),'The 15th of each month');
 assert.equal(w('week',null,'2026-12-15'),'Tuesdays','older routines read as before');
});

test('one question at a time, in a sensible order, each skippable',()=>{
 const q=(t,ctx)=>routineQuestion({dueAt:null,dueTime:null,...t},ctx)?.id||null;
 assert.equal(q({title:'School lunches',repeat:'weekday',routineStarter:'lunches'}),'school');
 assert.equal(routineQuestion({title:'School lunches',repeat:'weekday',dueAt:null,routineStarter:'lunches'},{schools:['St Mary’s']}).suggest,'catholic');
 assert.equal(q({title:'School lunches',repeat:'weekday',routine:{school:{system:'state',state:null}}}),'state');
 assert.equal(q({title:'School lunches',repeat:'weekday',routine:{school:{system:'independent'}}}),'terms');
 assert.equal(q({title:'School lunches',repeat:'weekday',routine:{school:{system:'state',state:'QLD'}}}),'part');
 assert.equal(q({title:'Bins out',repeat:'week',routineStarter:'bins'}),'collect');
 assert.equal(routineQuestion({title:'Bins out',repeat:'week',dueAt:null,routineStarter:'bins'}).text,'Which day are the bins collected?');
 assert.equal(q({title:'Bins out',repeat:'week',routine:{asked:['days']}}),'part','skipped: on to the next');
 assert.equal(q({title:'Bins go out',repeat:'week',dueAt:'2026-12-15'}),'collect','the collection day, guessed from the day she said');
 assert.equal(routineQuestion({title:'Bins go out',repeat:'week',dueAt:'2026-12-15',dueTime:null}).suggest,'3','out Tuesday → collected Wednesday');
 assert.equal(q({title:'Gym',repeat:'week',dueAt:'2026-12-15'}),'part','a day she already said is not asked again');
 assert.equal(q({title:'Pay the bills',repeat:'month',routineStarter:'bills'}),'monthDay');
 assert.equal(q({title:'Laundry',repeat:'week',routine:{days:[1],part:'morning'}}),null,'nothing left to ask');
 assert.equal(q({title:'Netball',repeat:'week',dueAt:'2026-12-17',dueTime:'16:00'}),null,'she gave the day and the time');
 assert.equal(q({title:'Not a routine',repeat:null}),null);
});

test('saving: days and time move the date and time; school lunches start next term; the routine carries on',async()=>{
 const s=await fresh();await startRoutines(s,['bins','lunches','restock'],NOW);
 const bins=await byTitle(s,'Bins out');
 let t=await setRoutine(s,bins.id,routineSchema.parse({days:[2]}),NOW);assert.equal(t.dueAt,'2026-12-15');
 t=await setRoutine(s,bins.id,routineSchema.parse({part:'evening',asked:['part']}),NOW);assert.equal(t.dueTime,'19:00');assert.deepEqual(t.routine.days,[2]);assert.deepEqual(t.routine.asked,['part']);
 const next=await repeatNext(s,{...t,status:'done'},NOW);assert.equal(next.dueAt,'2026-12-22');assert.equal(next.dueTime,'19:00');assert.deepEqual(next.routine.days,[2],'the next one keeps her settings');
 const lunch=await byTitle(s,'School lunches');
 t=await setRoutine(s,lunch.id,routineSchema.parse({school:{system:'state',state:'QLD'},asked:['school']}),NOW);assert.equal(t.dueAt,'2027-01-27','no lunches in the summer holidays');
 t=await setRoutine(s,lunch.id,routineSchema.parse({part:'any'}),NOW);assert.equal(t.dueTime,null);
 assert.equal((await fillStarter(s,{id:'x',title:'Bins go out'})),null,'a routine she set up is never set aside');
 await assert.rejects(()=>setRoutine(s,'nope',{},NOW));
 assert.throws(()=>routineSchema.parse({days:[9]}));assert.throws(()=>routineSchema.parse({school:{system:'state',state:'XX'}}));assert.throws(()=>routineSchema.parse({hack:1}));
});

test('Restock the basics is now Grocery shopping, old starters renamed (only Bear’s own name)',async()=>{
 const s=await fresh();await startRoutines(s,['restock'],NOW);assert.ok(await byTitle(s,'Grocery shopping'));
 const s2=await fresh();await startRoutines(s2,['restock','bins'],NOW);const g=await byTitle(s2,'Grocery shopping');await s2.update('tasks',g.id,{title:'Restock the basics'});
 const b=await byTitle(s2,'Bins out');await s2.update('tasks',b.id,{routineStarter:'restock'});
 const v=await boardView(s2,NOW);const titles=[...v.inbox,...Object.values(v.byList).flat()].map(t=>t.title);
 assert.ok(titles.includes('Grocery shopping')&&!titles.includes('Restock the basics'));assert.ok(titles.includes('Bins out'),'a title she chose stays');
 assert.equal((await s2.get('tasks',g.id)).title,'Grocery shopping');
});
