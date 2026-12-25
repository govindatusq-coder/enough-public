// "Move to a list → New list": one list is added at the end; a list with the same name is reused, others are untouched.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {addList} from '../lib/bear/board/service.ts';
import {listsOf} from '../lib/bear/board/logic.ts';

test('a new list is added at the end, and the same name is reused, not doubled',async()=>{
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const before=listsOf(await ensureProfile(s));
 const a=await addList(s,{title:'Uni'});
 assert.equal(a.lists.length,before.length+1);assert.equal(a.lists.at(-1).title,'Uni');assert.ok(a.list.id);
 assert.deepEqual(a.lists.slice(0,-1).map(l=>l.id),before.map(l=>l.id),'her other lists are untouched');
 const b=await addList(s,{title:'uni'});assert.equal(b.list.id,a.list.id);assert.equal(b.lists.length,a.lists.length);
 assert.equal(listsOf(await ensureProfile(s)).at(-1).title,'Uni');
});
