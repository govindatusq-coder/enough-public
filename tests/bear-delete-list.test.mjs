// Deleting a list: what's on it goes back to My Brain Dump, or is put away as not needed. Undo brings it all back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {listsOf} from '../lib/bear/board/logic.ts';
import {deleteList,restoreDeletedList} from '../lib/bear/lists/delete.ts';

const NOW=new Date('2026-12-25T09:00:00+10:00');
async function withGroceries(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam'});
 const r=await dropBear(s,null,{text:'Groceries: milk, bread, bananas',via:'text'},{},NOW);return {s,id:r.routed.groups[0].listId};}

test('delete a list, keep its things: they go to My Brain Dump; Undo puts the list and its things back',async()=>{
 const {s,id}=await withGroceries();
 const r=await deleteList(s,id,'keep');assert.equal(r.moved.length,3);
 assert.ok(!listsOf(await ensureProfile(s)).some(l=>l.id===id),'list gone');
 const open=await openTasks(s);assert.equal(open.length,3,'nothing lost');assert.ok(open.every(t=>!t.listId));
 await restoreDeletedList(s,{...r,also:r.also});
 assert.ok(listsOf(await ensureProfile(s)).some(l=>l.id===id));assert.ok((await openTasks(s)).every(t=>t.listId===id));
});
test('delete a list and its things: they are put away (not erased), and Undo brings them back',async()=>{
 const {s,id}=await withGroceries();
 const r=await deleteList(s,id,'drop');assert.equal(r.dropped.length,3);
 assert.equal((await openTasks(s)).length,0);assert.equal((await s.list('tasks')).filter(t=>t.status==='dropped').length,3);
 await restoreDeletedList(s,r);assert.equal((await openTasks(s)).filter(t=>t.listId===id).length,3);
});
test('other lists and their things are never touched',async()=>{
 const {s,id}=await withGroceries();await dropBear(s,null,{text:'Call Mum',via:'text'},{},NOW);
 const before=listsOf(await ensureProfile(s)).length;await deleteList(s,id,'drop');
 assert.equal(listsOf(await ensureProfile(s)).length,before-1);assert.ok((await openTasks(s)).some(t=>/call mum/i.test(t.title)));
 await assert.rejects(()=>deleteList(s,'nope','keep'));
});
test('a list she adds gets a fitting icon, and "Name: …" in Drop Bear fills it, even a one-word name',async()=>{
 const {addList}=await import('../lib/bear/board/service.ts');
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam'});
 const uni=(await addList(s,{title:'Uni'})).list;assert.equal(uni.icon,'🎒');assert.equal((await addList(s,{title:'Wellbeing'})).list.icon,'🧘');assert.equal((await addList(s,{title:'Zebra'})).list.icon,'📝');
 const r=await dropBear(s,null,{text:'Uni: finish essay, email tutor',via:'text'},{},NOW);assert.equal(r.routed?.groups?.[0]?.listId,uni.id);
 const r2=await dropBear(s,null,{text:'Jo: tofu laksa',via:'text'},{},NOW);assert.ok(!r2.routed?.groups?.some(g=>g.title==='Jo'),'a name is still not a list');
});
