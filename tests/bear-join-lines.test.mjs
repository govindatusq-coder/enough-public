// One sentence broken over lines is read as one; lines that are separate things stay separate.
import test from 'node:test';
import assert from 'node:assert/strict';
import {joinBrokenLines} from '../lib/bear/understand/join-lines.ts';
import {ideasList} from '../lib/bear/lists/router.ts';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';

test('a sentence broken over lines is joined; separate things are not',()=>{
 assert.equal(joinBrokenLines('List of ideas of things\nFor Christmas that\nI can then send to me wife'),'List of ideas of things for Christmas that I can then send to me wife');
 assert.equal(joinBrokenLines('Book the dentist for\nAva on Friday'),'Book the dentist for Ava on Friday');
 for(const t of ['Milk, eggs, bread\nCall the dentist','Milk\nBread\nEggs','Call the dentist\nBook the vet','- milk\n- bread','Pay rates\nRing Mum'])assert.equal(joinBrokenLines(t),t,t);
});
test('"a list of ideas for Christmas that I can send to my wife" is one list, nothing else',async()=>{
 assert.equal(ideasList('List of ideas of things for Christmas that I can then send to me wife','2026-12-12').title,'Christmas ideas to send to my wife');
 assert.equal(ideasList('Make a list of ideas for dinner','2026-12-12').title,'Ideas for dinner');
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true});
 const r=await dropBear(s,null,{text:'List of ideas of things\nFor Christmas that\nI can then send to me wife',via:'text'},{},new Date('2026-12-12T10:00:00+11:00'));
 assert.deepEqual(r.added,[]);assert.deepEqual(r.routed.groups.map(g=>[g.title,g.created]),[['Christmas ideas to send to my wife',true]]);
 assert.deepEqual(await openTasks(s),[]);
});
test('lines typed without capitals are still separate things',()=>{
 const t='Every Thursday water the plants\nget the gutters cleaned at some point\nchase Tom about the budget figures';assert.equal(joinBrokenLines(t),t);
});
