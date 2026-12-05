// Bear Brain search: keyword and due date, across current or completed tasks.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {saveLists} from '../lib/bear/board/service.ts';
import {stamp} from '../lib/bear/store/store.ts';
import {searchTasks,searchQuery} from '../lib/bear/services/search.ts';

const NOW=new Date('2026-12-05T10:00:00+11:00');   // Saturday 5 December
async function world(){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 await saveLists(s,{lists:[{id:'woolies',title:'Woolies',icon:'🛒'},{id:'night',title:'Night Time',icon:'🌙'}]});
 const add=async(title,extra={})=>{const t={id:crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title,status:'open',dueAt:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...extra};await s.insert('tasks',t);return t;};
 const pass=await add('Renew Ava’s passport',{dueAt:'2026-12-18'});
 const form=await add('Return the excursion form',{dueAt:'2026-12-05',notes:'Ava’s class, Year 3'});
 const late=await add('Pay the water bill',{dueAt:'2026-12-01'});
 const milk=await add('Milk',{listId:'woolies'});
 const done=await add('Book the dentist',{dueAt:'2026-11-28',status:'done'});
 await s.insert('completions',stamp(s.userId,{taskId:done.id,billId:null,completedAt:'2026-11-27T09:00:00.000Z',daysBeforeDue:1,method:null}));
 const doneOld=await add('Renew the car rego',{dueAt:'2026-10-10',status:'done',updatedAt:'2026-10-09T08:00:00.000Z'});
 return {s,pass,form,late,milk,done,doneOld};
}
const run=(s,q)=>searchTasks(s,searchQuery.parse(q),NOW);

test('keyword: finds current tasks by title, notes or the list they are in; every word must match', async()=>{
 const w=await world();
 assert.deepEqual((await run(w.s,{q:'passport'})).results.map(r=>r.title),['Renew Ava’s passport']);
 const ava=(await run(w.s,{q:'ava'})).results;assert.deepEqual(ava.map(r=>r.title).sort(),['Renew Ava’s passport','Return the excursion form']);
 assert.equal(ava.find(r=>r.title==='Return the excursion form').matched,'notes','says where it matched when not the title');
 assert.equal((await run(w.s,{q:'woolies'})).results[0].title,'Milk');
 assert.equal((await run(w.s,{q:'ava dentist'})).results.length,0,'all words must match');
 assert.equal((await run(w.s,{q:'renew'})).results.length,1,'current only by default: the done rego isn’t shown');
});

test('completed and all: done tasks are found, newest first, with when they were done', async()=>{
 const w=await world();
 const c=(await run(w.s,{q:'',status:'completed'})).results;assert.deepEqual(c.map(r=>r.title),['Book the dentist','Renew the car rego']);
 assert.equal(c[0].completedAt,'2026-11-27T09:00:00.000Z');assert.equal(c[0].status,'completed');
 const all=(await run(w.s,{q:'renew',status:'all'})).results;assert.deepEqual(all.map(r=>[r.title,r.status]),[['Renew Ava’s passport','current'],['Renew the car rego','completed']]);
});

test('due date: overdue, today, this week, next 30 days, none, and a chosen range', async()=>{
 const w=await world();const t=async q=>(await run(w.s,q)).results.map(r=>r.title).sort();
 assert.deepEqual(await t({due:'overdue'}),['Pay the water bill']);
 assert.deepEqual(await t({due:'today'}),['Return the excursion form']);
 assert.deepEqual(await t({due:'week'}),['Return the excursion form'],'this week ends Sunday');
 assert.deepEqual(await t({due:'next30'}),['Renew Ava’s passport','Return the excursion form']);
 assert.deepEqual(await t({due:'none'}),['Milk']);
 assert.deepEqual(await t({due:'range',from:'2026-12-10',to:'2026-12-20'}),['Renew Ava’s passport']);
 assert.deepEqual(await t({due:'range',from:'2026-10-01',to:'2026-11-30',status:'completed'}),['Book the dentist','Renew the car rego']);
 assert.deepEqual(await t({q:'ava',due:'today'}),['Return the excursion form'],'keyword and date together');
});
