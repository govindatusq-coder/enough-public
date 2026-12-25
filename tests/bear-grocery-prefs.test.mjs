import test from 'node:test';import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {groceryOne,planCapture} from '../lib/bear/lists/router.ts';
import {readPref,applyGroceryPrefs,rememberPref} from '../lib/bear/lists/grocery-prefs.ts';
async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam'});return s;}
const NOW=new Date('2026-12-25T10:00:00+11:00');

test('one grocery thing on its own goes on the grocery list; other buys do not',()=>{
 for(const [t,want] of [['Buy fresh lasagne sheets','Fresh lasagne sheets'],['Get wife to buy fresh lasagne sheets','Fresh lasagne sheets'],['Ask my husband to pick up milk','Milk'],['Need more bananas','Bananas'],['Get Jo to grab some sourdough','Sourdough']])assert.equal(groceryOne(t),want,t);
 for(const t of ['Buy printer paper','Buy new bed sheets','Buy a birthday present','Buy flights to Bali','Get kids to school','Buy milk for the cake stall','Get them to buy milk','Pay the water bill','Buy a dog'])assert.equal(groceryOne(t),null,t);
 assert.equal(planCapture('Buy fresh lasagne sheets',[],null,'2026-12-25').groups[0].title,'Groceries');
});
test('type and brand are read from her words',()=>{
 assert.deepEqual(readPref('Fresh lasagne sheets'),{item:'lasagne sheets',type:'Fresh',brand:null});
 assert.deepEqual(readPref('San Remo lasagne sheets'),{item:'lasagne sheets',type:null,brand:'San Remo'});
 assert.deepEqual(readPref('a2 full cream milk'),{item:'milk',type:'Full cream',brand:'a2'});
 assert.deepEqual(readPref('Bread, Helga’s brand'.replace(',','')),{item:'bread',type:null,brand:'Helga’s'});
});
test('“Get wife to buy fresh lasagne sheets”: on Groceries, Bear asks to hand it to her, and asks type and brand once',async()=>{
 const s=await user();
 const r=await dropBear(s,null,{text:'Get wife to buy fresh lasagne sheets',via:'text'},{},NOW);
 const g=r.routed.groups[0];assert.equal(g.title,'Groceries');assert.equal(g.added[0].title,'Fresh lasagne sheets');
 assert.match(r.note,/Want to ask your wife to get it\?/);assert.equal(r.action.label,'Ask your wife');
 const t=await s.get('tasks',g.added[0].id);assert.equal(t.understood.owner.who,'your wife');
 const ask=await applyGroceryPrefs(s,g.added.map(a=>({...a,list:g.title})));
 assert.deepEqual({title:ask.title,type:ask.type,brand:ask.brand},{title:'Fresh lasagne sheets',type:'Fresh',brand:null});
 await rememberPref(s,t,{type:'Fresh',brand:'San Remo'});
 // Next time: already there, nothing asked.
 await s.update('tasks',t.id,{status:'done'});
 const r2=await dropBear(s,null,{text:'Buy lasagne sheets',via:'text'},{},NOW);const g2=r2.routed.groups[0];
 assert.equal(await applyGroceryPrefs(s,g2.added.map(a=>({...a,list:g2.title}))),null);
 assert.deepEqual((await s.get('tasks',g2.added[0].id)).pref,{type:'Fresh',brand:'San Remo',any:false});
});
test('her partner by name when Bear knows it',async()=>{
 const s=await user();const p=(await s.list('profiles'))[0];await s.update('profiles',p.id,{people:[{name:'Alex',role:'partner'}]});
 const r=await dropBear(s,null,{text:'Get my wife to buy fresh lasagne sheets',via:'text'},{},NOW);
 assert.equal(r.action.label,'Ask Alex');
});
import {askAfterDrop} from '../lib/bear/rhythm/service.ts';
test('a thing on her shopping list isn’t asked “does it come round every fortnight?”',async()=>{
 const s=await user();const r=await dropBear(s,null,{text:'Buy fresh lasagne sheets',via:'text'},{},NOW);
 assert.equal(await askAfterDrop(s,r.routed.groups[0].added,NOW),null);
});
import {brainView} from '../lib/bear/rhythm/service.ts';
test('an old “Get wife to buy fresh lasagne sheets” in Home is not offered as a routine',async()=>{
 const s=await user();const r=await dropBear(s,null,{text:'Get wife to buy fresh lasagne sheets',via:'text'},{},NOW);
 const id=r.routed.groups[0].added[0].id;await s.update('tasks',id,{listId:null,title:'Get wife to buy fresh lasagne sheets'});
 await dropBear(s,null,{text:'Restock stimulant medication',via:'text'},{},NOW);
 assert.deepEqual((await brainView(s,NOW,false)).maybe.map(m=>m.title),['Restock stimulant medication']);
});
