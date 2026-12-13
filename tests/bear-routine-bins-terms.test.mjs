// Time-sensitive routines and what Bear works out instead of asking: the bins go out the evening before collection and only
// show then; which bins go out which week comes from the council's own site (or from her); a school's term dates come from its
// name. Web lookups are faked here: what they return is checked, never trusted.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {startRoutines} from '../lib/bear/understand/routines.ts';
import {binsFor,binsLine,collectionAfter,notYet,routineQuestion,routineWords} from '../lib/bear/understand/routine-settings.ts';
import {binWeek,routineSchema,setRoutine} from '../lib/bear/services/routine-edit.ts';
import {lookupBins,lookupTerms,readBins,readTerms} from '../lib/bear/services/routine-lookup.ts';
import {loadGroups} from '../lib/bear/rre/load-groups.ts';

const NOW=new Date('2026-12-12T09:00:00+10:00');   // a Saturday, Brisbane
async function fresh(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const p=await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true,lifeRhythm:{...p.lifeRhythm,timezone:'Australia/Brisbane'}});return s;}
const bins=async s=>{await startRoutines(s,['bins'],NOW);return (await s.list('tasks')).find(t=>t.title==='Bins out');};
const set=(s,id,body)=>setRoutine(s,id,routineSchema.parse(body),NOW);
const finding=(answer,url)=>({answer,subject:'x',date:null,sources:[{title:'Bins',url}]});
const fake=(answer,url)=>{const calls=[];const r=async(q)=>{calls.push(q);return {finding:answer?finding(answer,url):null,usage:null,searches:1,model:'m'};};r.calls=calls;return r;};
const q=t=>routineQuestion(t,{timeZone:'Australia/Brisbane'});

test('bins: she says the collection day; they go out the evening before',async()=>{
 const s=await fresh();const b=await bins(s);
 assert.equal(q(b).id,'collect');
 const t=await set(s,b.id,{collect:[2],asked:['collect']});
 assert.deepEqual(t.routine.days,[1],'collected Tuesday → out Monday');assert.equal(t.dueAt,'2026-12-14');
 assert.equal(t.routine.part,'evening');assert.equal(t.dueTime,'19:00');
 assert.equal(routineWords(t),'Mondays · evenings · for Tue pick-up');
 assert.equal(q(t).id,'suburb','then where, for the council’s bin weeks');
 assert.equal(q({...t,routine:{...t.routine,asked:[...t.routine.asked,'suburb']}}),null,'skipped: nothing else to ask');
});

test('a routine with a time of day is only due shortly before it, on the day',async()=>{
 assert.equal(notYet({repeat:'week',dueTime:'19:00'},0,9*60),true,'Monday morning: not yet');
 assert.equal(notYet({repeat:'week',dueTime:'19:00'},0,17*60),false,'Monday 5 pm: now');
 assert.equal(notYet({repeat:'week',dueTime:'19:00'},1,20*60),true,'the day before: not yet');
 assert.equal(notYet({repeat:'week',dueTime:'19:00'},-1,9*60),false,'missed: still shows');
 assert.equal(notYet({repeat:'week',dueTime:null},0,9*60),false,'no time: due all day, as before');
 assert.equal(notYet({repeat:null,dueTime:'19:00'},0,9*60),false,'one-off jobs are unchanged');
 const s=await fresh();const b=await bins(s);await set(s,b.id,{collect:[2]});
 const due=async when=>(await loadGroups(s,new Date(when))).find(g=>g.key==='due')?.items.find(i=>i.title==='Bins out')||null;
 assert.equal(await due('2026-12-13T19:00:00+10:00'),null,'Sunday: not due');
 assert.equal(await due('2026-12-14T09:00:00+10:00'),null,'Monday morning: not due');
 const ev=await due('2026-12-14T17:30:00+10:00');assert.ok(ev,'Monday evening: due');assert.equal(ev.line,'Needed today','weeks not known yet: no bins named');
});

test('which bins: from the council’s own page, checked against her street',async()=>{
 const ok='Council: Brisbane City Council. Every week: Red general waste. Recycling week: Yellow recycling. Other week: Green garden waste. A recycling Tuesday: 2026-12-15.';
 const read=readBins(finding(ok,'https://www.brisbane.qld.gov.au/clean-and-green/rubbish-tips-and-bins'),[2]);
 assert.deepEqual([read.council,read.weekly,read.weekA,read.weekB,read.anchor],['Brisbane City Council',['Red general waste'],['Yellow recycling'],['Green garden waste'],'2026-12-15']);
 assert.equal(readBins(finding(ok,'https://binday.example.com/brisbane'),[2]),null,'not the council’s own site: not used');
 assert.equal(readBins(finding(ok,'https://www.brisbane.qld.gov.au/x'),[3]).anchor,null,'a date that isn’t her collection day is dropped');
 assert.equal(readBins(null,[2]),null);

 const s=await fresh();let t=await bins(s);t=await set(s,t.id,{collect:[2]});t=await set(s,t.id,{suburb:'Ashgrove QLD',asked:['suburb']});
 const r=fake(ok,'https://www.brisbane.qld.gov.au/x');t=await lookupBins(s,t,r,NOW);
 assert.match(r.calls[0],/Ashgrove QLD/);assert.match(r.calls[0],/A recycling Tuesday/);
 assert.equal(t.routine.bins.looked,'found');assert.equal(t.routine.bins.source.url,'https://www.brisbane.qld.gov.au/x');
 assert.equal(binsLine(t),'Red general waste + Yellow recycling','out Mon 14th for Tue 15th: recycling week');
 assert.equal(binsLine({...t,dueAt:'2026-12-21'}),'Red general waste + Green garden waste','the week after: green');
 const ask=q(t);assert.equal(ask.id,'binWeek');assert.match(ask.text,/On Tue 15: Red general waste \+ Yellow recycling\. Right for your street\?/);
 assert.deepEqual(ask.options.map(o=>o.label),['Yes','No, it’s Green garden waste']);
 // Her street is on the other week.
 t=await set(s,t.id,{binWeek:'swap',asked:['binWeek']});assert.equal(binsLine(t),'Red general waste + Green garden waste');assert.equal(q(t),null);
});

test('which bins: when the council can’t be found, or AI is off, she says which one',async()=>{
 const s=await fresh();let t=await bins(s);t=await set(s,t.id,{collect:[2]});t=await set(s,t.id,{suburb:'Nowhere',asked:['suburb']});
 t=await lookupBins(s,t,fake(null,''),NOW);assert.equal(t.routine.bins.looked,'not_found');assert.equal(binsLine(t),null,'nothing made up');
 let ask=q(t);assert.equal(ask.id,'binWeek');assert.match(ask.text,/couldn’t find Nowhere’s bin weeks/);
 t=await set(s,t.id,{binWeek:'green',asked:['binWeek']});
 assert.equal(binsLine(t),'Red general waste + Green garden waste','this week: green');assert.equal(binsLine({...t,dueAt:'2026-12-21'}),'Red general waste + Yellow recycling');
 const off=await lookupBins(s,{...t,routine:{...t.routine,bins:{collect:[2],suburb:'X'}}},null,NOW);assert.equal(off.routine.bins.looked,'off');
 ask=q({...off,routine:{...off.routine,asked:[]}});assert.match(ask.text,/AI switched on/);
 const only=binWeek({collect:[2]},'none','2026-12-15');assert.deepEqual(binsFor(only,'2026-12-15'),['Red general waste']);
 assert.equal(collectionAfter('2026-12-14',{collect:[2]}),'2026-12-15');
});

test('school terms: she names the school, Bear looks up its dates',async()=>{
 const good='Term 1 2027: 2027-01-27 to 2027-04-01. Term 2 2027: 2027-04-19 to 2027-06-25. Term 3 2027: 2027-07-12 to 2027-09-17. Term 4 2027: 2027-10-05 to 2027-12-03.';
 const read=readTerms(finding(good,'https://www.stjosephs.qld.edu.au/calendar'),'2026-12-12');
 assert.equal(read.terms.length,4);assert.equal(read.source.url,'https://www.stjosephs.qld.edu.au/calendar');
 assert.equal(readTerms(finding('Term 1 2027: 2027-01-27 to 2027-12-01. Term 2: 2027-12-02 to 2027-12-20.','https://x.au'),'2026-12-12'),null,'not real terms: not used');
 assert.equal(readTerms(finding('Term 1 2027: 2027-01-27 to 2027-04-01.','https://x.au'),'2026-12-12'),null,'one term is not a school year');
 assert.equal(readTerms(finding('Term 1: 2027-04-19 to 2027-06-25. Term 2: 2027-01-27 to 2027-04-01.','https://x.au'),'2026-12-12'),null,'out of order');

 const s=await fresh();await startRoutines(s,['lunches'],NOW);let t=(await s.list('tasks')).find(x=>x.routineStarter==='lunches');
 t=await set(s,t.id,{school:{system:'independent'},asked:['school']});
 let ask=q(t);assert.equal(ask.id,'terms');assert.match(ask.text,/Which school\?/);assert.ok(ask.input,'a name to type, not dates');
 t=await set(s,t.id,{schoolName:'St Joseph’s Bardon',asked:['terms']});
 const r=fake(good,'https://www.stjosephs.qld.edu.au/calendar');t=await lookupTerms(s,t,r,NOW);
 assert.match(r.calls[0],/St Joseph’s Bardon/);assert.match(r.calls[0],/2026 and 2027/);
 assert.equal(t.routine.school.looked,'found');assert.equal(t.routine.school.terms[0].start,'2027-01-27');
 const after=await set(s,t.id,{days:null});assert.equal(after.dueAt,'2027-01-27','school lunches start with the school’s own term 1');
 // Not found: said plainly, and she can add the dates herself.
 const s2=await fresh();await startRoutines(s2,['lunches'],NOW);let u=(await s2.list('tasks')).find(x=>x.routineStarter==='lunches');
 u=await set(s2,u.id,{school:{system:'independent'},schoolName:'Riverside',asked:['school']});u=await lookupTerms(s2,u,fake(null,''),NOW);
 assert.equal(u.routine.school.looked,'not_found');assert.equal(u.routine.school.terms??null,null);
 ask=q(u);assert.equal(ask.id,'terms');assert.match(ask.text,/couldn’t find term dates for Riverside/);
});

test('a routine only tapped in onboarding is not a task or a routine until she says when',async()=>{
 const {blankStarter,firstOccurrence}=await import('../lib/bear/understand/routine-settings.ts');
 const {brainView}=await import('../lib/bear/rre/service.ts');
 assert.equal(blankStarter({routineStarter:'sport',repeat:'week',dueAt:null}),true);
 assert.equal(blankStarter({routineStarter:'sport',repeat:'week',dueAt:'2026-12-17'}),false,'a day said: a routine');
 assert.equal(blankStarter({routineStarter:'restock',repeat:'week',dueAt:null,itemCount:3}),false,'items added: hers');
 assert.equal(blankStarter({routineStarter:null,repeat:'year',dueAt:null}),false,'from her own words: always shown');
 const s=await fresh();await startRoutines(s,['sport','cleaning','bills'],NOW);
 const titles=async()=>(await brainView(s,NOW)).items.map(i=>i.title);
 assert.deepEqual(await titles(),[],'only names: not shown as tasks');
 const sport=(await s.list('tasks')).find(t=>t.title==='Kids’ sport');await set(s,sport.id,{days:[4]});
 assert.deepEqual(await titles(),['Kids’ sport'],'once she says Thursdays, it is hers');
 assert.equal(firstOccurrence('2026-12-12','weekday',{school:{system:'every'}},null),'2026-12-14','every weekday: from the next weekday');
});
