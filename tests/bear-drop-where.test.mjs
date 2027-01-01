// Drop Bear's 📍 place: what she types or picks goes on what she drops, and never over a place the task already has.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {dumpSchema} from '../lib/bear/board/service.ts';
import {detailView} from '../lib/bear/rre/service.ts';

const NOW=new Date('2027-01-02T09:00:00+11:00');
const backend=new MemoryBackend();let n=0;
async function sarah(){const s=backend.for(`d1d1d1d1-0000-4000-8000-${String(++n).padStart(12,'0')}`);await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const open=async s=>(await s.list('tasks')).filter(t=>t.status==='open');

test('the place goes on every task she drops with it, and shows on the task',async()=>{
 const s=await sarah();
 const input=dumpSchema.parse({text:'Return the library books\nPick up the printed photos',via:'text',where:'  Marrickville Library, 313 Marrickville Rd  '});
 const r=await dropBear(s,null,input,{},NOW);
 assert.ok(r.added.length>=2,JSON.stringify(r.added));
 for(const t of await open(s))assert.equal(t.location,'Marrickville Library, 313 Marrickville Rd',t.title);
 const d=await detailView(s,r.added[0].id,NOW);assert.equal(d.location,'Marrickville Library, 313 Marrickville Rd');
});
test('no place: nothing added; and a place is never longer than 160 characters',async()=>{
 const s=await sarah();
 await dropBear(s,null,dumpSchema.parse({text:'Book the dentist',via:'text'}),{},NOW);
 for(const t of await open(s))assert.ok(!t.location);
 assert.throws(()=>dumpSchema.parse({text:'x',where:'a'.repeat(161)}));
 assert.throws(()=>dumpSchema.parse({text:'x',where:'   '}));
});
