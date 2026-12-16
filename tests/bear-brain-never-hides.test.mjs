// Her jobs never disappear from Bear Brain because Bear's planning of them failed: a failed plan save, or an odd older record,
// still shows the job (with the plan it had, or one worked out on the spot).
import test from 'node:test';
import assert from 'node:assert/strict';
import {addOne} from '../lib/bear/board/service.ts';
import {brainView} from '../lib/bear/rre/service.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

const ids=b=>new Set(b.categories.flatMap(c=>c.items.map(i=>i.id)));

test('a job whose plan cannot be saved still shows in Bear Brain',async()=>{
 const s=await person();const a=await addOne(s,{title:'Renew passport',listId:null},NOW);const b=await addOne(s,{title:'Book the dentist',listId:null},NOW);
 const update=s.update.bind(s);s.update=async(table,id,patch)=>{if(table==='tasks'&&patch&&'rre' in patch)throw new Error('database unavailable');return update(table,id,patch);};
 const view=await brainView(s,NOW);
 assert.ok(ids(view).has(a.id)&&ids(view).has(b.id),'both jobs are shown');
 assert.equal(view.total,2);
});

test('an odd older record (a broken plan) still shows, in her own list',async()=>{
 const s=await person();const t=await addOne(s,{title:'Pay the water bill',listId:null},NOW);
 const first=await brainView(s,NOW);const list=first.categories.find(c=>c.items.some(i=>i.id===t.id)).id;
 await s.update('tasks',t.id,{listId:list,alsoIn:'not a list',rre:{kind:'bill',rules:'old',stepIndex:0,execution:null,dismissed:null,pathways:null}});
 const view=await brainView(s,NOW);
 assert.ok(view.categories.find(c=>c.id===list).items.some(i=>i.id===t.id));
});

test('steps of a finished job, and purchases from a split list, still show; steps of an open job stay under it',async()=>{
 const {addStep}=await import('../lib/bear/services/task-edit.ts');
 const {openTasks}=await import('../lib/bear/board/service.ts');
 const s=await person();
 const big=await addOne(s,{title:'Get ready for the school camp',listId:null},NOW);const step=(await addStep(s,big.id,'Label the sleeping bag'));
 assert.ok(!(await openTasks(s)).some(t=>t.id===step.id),'under its job while that is open');
 await s.update('tasks',big.id,{status:'done'});
 assert.ok((await openTasks(s)).some(t=>t.id===step.id),'shown on its own once the job is done');
 assert.ok(ids(await brainView(s,NOW)).has(step.id));
 // A list split into purchases archives the original: each purchase shows.
 const orig=await addOne(s,{title:'Christmas shopping',listId:null},NOW);
 const part=await addOne(s,{title:'Christmas shopping: wrapping paper',listId:null},NOW);
 await s.update('tasks',part.id,{part:{of:orig.id,index:1,total:2}});await s.update('tasks',orig.id,{status:'archived'});
 assert.ok((await openTasks(s)).some(t=>t.id===part.id));
});

test('jobs whose lists are gone: her lists come back, and every job shows in one',async()=>{
 const {ensureProfile}=await import('../lib/bear/services/profile.ts');
 const s=await person();const a=await addOne(s,{title:'Renew passport',listId:null},NOW);const b=await addOne(s,{title:'Book the dentist',listId:null},NOW);
 const p=await ensureProfile(s);await s.update('profiles',p.id,{lists:[]});
 const view=await brainView(s,NOW);
 assert.ok(ids(view).has(a.id)&&ids(view).has(b.id));
 assert.ok((await ensureProfile(s)).lists.length>=4,'her lists are back');
 assert.ok(view.categories.filter(c=>c.id!=='other').length>=4,'Bear Brain shows her lists again');
});

test('a list her jobs still belong to comes back, with its old name when Bear knows it',async()=>{
 const {ensureProfile}=await import('../lib/bear/services/profile.ts');
 const s=await person();const a=await addOne(s,{title:'Pick up the dry cleaning',listId:null},NOW);const b=await addOne(s,{title:'Ring the plumber',listId:null},NOW);
 const p=await ensureProfile(s);
 await s.update('profiles',p.id,{lists:[{id:'night',title:'Tonight',icon:'🌙',order:0}],archivedLists:[{id:'errands',title:'Errands',icon:'🚗',archivedAt:NOW.toISOString()}]});
 await s.update('tasks',a.id,{listId:'errands'});await s.update('tasks',b.id,{listId:'mystery'});
 const view=await brainView(s,NOW);
 const lists=(await ensureProfile(s)).lists;
 assert.equal(lists.find(l=>l.id==='errands')?.title,'Errands');
 assert.equal(lists.find(l=>l.id==='mystery')?.title,'Restored list');
 assert.ok(view.categories.find(c=>c.id==='errands').items.some(i=>i.id===a.id));
 assert.ok(!(await ensureProfile(s)).archivedLists.some(l=>l.id==='errands'));
 // Nothing to restore: her lists are left exactly as they are.
 const before=JSON.stringify((await ensureProfile(s)).lists);await brainView(s,NOW);
 assert.equal(JSON.stringify((await ensureProfile(s)).lists),before);
});
