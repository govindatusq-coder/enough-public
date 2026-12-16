// Everything on Lighten Load can be dismissed: it leaves Lighten Load, stays in Bear Brain, and Undo brings it back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {openTasks} from '../lib/bear/board/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {loadView,hideFromLoad} from '../lib/bear/rre/load-groups.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

const inGroup=(v,key)=>v.groups.find(g=>g.key===key)?.items.map(i=>i.id)||[];

test('a job in Due now can be dismissed, stays in Bear Brain, and Undo brings it back',async()=>{
 const s=await person();
 for(const text of ['pay the water bill today','return the library books today'])await dropBear(s,null,{text,via:'text'},{},NOW);
 const all=await openTasks(s);const a=all.find(t=>/water bill/i.test(t.title));const b=all.find(t=>/library/i.test(t.title));
 const v=await loadView(s,NOW);const key=v.groups.find(g=>g.items.some(i=>i.id===a.id))?.key;
 assert.ok(key,'it shows on Lighten Load');
 await hideFromLoad(s,[a.id],key,false,NOW);
 const after=await loadView(s,NOW);
 assert.ok(!inGroup(after,key).includes(a.id),'gone from Lighten Load');
 assert.ok((await openTasks(s)).some(t=>t.id===a.id),'still in Bear Brain');
 assert.ok(after.groups.some(g=>g.items.some(i=>i.id===b.id)),'the other job is untouched');
 await hideFromLoad(s,[a.id],key,true,NOW);
 assert.ok(inGroup(await loadView(s,NOW),key).includes(a.id),'Undo brings it back');
});
