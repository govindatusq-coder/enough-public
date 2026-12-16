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
