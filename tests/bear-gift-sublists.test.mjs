// One Gift ideas list with a sub-list per person: "Gift ideas for Peter: board games" puts Board games under Peter.
import test from 'node:test';
import assert from 'node:assert/strict';
import {ideasList,planCapture} from '../lib/bear/lists/router.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {listsOf} from '../lib/bear/board/logic.ts';
import {openTasks} from '../lib/bear/board/service.ts';

const T='2026-12-25';
test('the person is a sub-list and what follows the colon are the ideas',()=>{
 assert.deepEqual(ideasList('Gift ideas for Peter : Board games',T),{title:'Gift ideas',day:null,sub:'Peter',items:['Board games']});
 assert.deepEqual(ideasList('gift ideas for mum',T),{title:'Gift ideas',day:null,sub:'Mum'});
 assert.equal(ideasList('Peter gift ideas',T).sub,'Peter');
 assert.equal(ideasList('Christmas gift ideas',T).title,'Christmas gift ideas','an occasion keeps its own list');
 assert.equal(ideasList('Track ideas for wife birthday in May 5 in 2027',T).title,'Gift ideas for wife’s birthday');
 assert.deepEqual(ideasList('Christmas gift ideas: candles',T).items,['candles']);
});
test('a badly named old list is never reused for a person’s ideas',()=>{
 const d=planCapture('gift ideas for Peter: lego',[{id:'a',title:'Gift ideas for Peter : Board games',icon:'🎁'}],null,T);
 assert.equal(d.groups[0].action,'create');assert.equal(d.groups[0].title,'Gift ideas');
});
test('dropped in Bear: one list, sub-lists in order, ideas under the right person, repeats not doubled',async()=>{
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);const now=new Date('2026-12-25T09:00:00+10:00');
 const r=await dropBear(s,null,{text:'Gift ideas for Peter : Board games',via:'text'},{},now);
 assert.equal(r.routed?.groups?.[0]?.title,'Gift ideas: Peter',JSON.stringify(r.routed));
 await dropBear(s,null,{text:'gift ideas for Mum: candles',via:'text'},{},now);await dropBear(s,null,{text:'gift ideas for peter: board games, puzzles',via:'text'},{},now);
 const lists=listsOf(await ensureProfile(s)).filter(l=>/gift/i.test(l.title));assert.equal(lists.length,1);assert.equal(lists[0].title,'Gift ideas');assert.deepEqual(lists[0].subs,['Peter','Mum']);
 const open=(await openTasks(s)).filter(t=>t.listId===lists[0].id).map(t=>`${t.subList}:${t.title}`).sort();
 assert.deepEqual(open,['Mum:Candles','Peter:Board games','Peter:Puzzles']);
});
