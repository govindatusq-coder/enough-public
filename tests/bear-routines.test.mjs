// Onboarding's "What keeps coming round?": each tap starts a routine straight away, and the detail she gives Drop Bear
// later fills it in (the starter is set aside, never kept twice). Unrelated jobs leave the starters alone; Undo brings one back.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {startRoutines,ROUTINE_CHIPS} from '../lib/bear/understand/routines.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {snapshotForUndo,recordDrop,undoDrop} from '../lib/bear/understand/undo.ts';

const NOW=new Date('2026-12-11T09:00:00+11:00');
async function fresh(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const open=async s=>(await s.list('tasks')).filter(t=>t.status==='open'&&!t.items?.length);

test('tapped chips start routines with no day; only known chips; never twice',async()=>{
 const s=await fresh();
 const st=await startRoutines(s,['bins','lunches','bills','not_a_chip'],NOW);
 assert.deepEqual(st.map(r=>[r.title,r.repeat]),[['Bins out','week'],['School lunches','weekday'],['Pay the bills','month']]);
 for(const t of await open(s)){assert.ok(t.repeat);assert.equal(t.dueAt,null,'no day yet');assert.ok(t.routineStarter);}
 assert.equal((await startRoutines(s,['bins','bills'],NOW)).length,0,'already started');
 const s2=await fresh();await dropBear(s2,null,{text:'bins go out every Tuesday',via:'text'},NOW);
 assert.equal((await startRoutines(s2,['bins'],NOW)).length,0,'a routine she already has covers it');
});

test('the detail she gives later fills in the starter: one routine, not two',async()=>{
 for(const [said,title,starter] of [['bins go out every Tuesday','Bins go out','Bins out'],['laundry every Monday','Laundry','Laundry'],['netball every Thursday at 4','Netball','Kids’ sport'],['big shop every Saturday morning','Big shop','Restock the basics']]){
  const s=await fresh();await startRoutines(s,ROUTINE_CHIPS.map(c=>c.key),NOW);const before=(await open(s)).length;
  const r=await dropBear(s,null,{text:said,via:'text'},NOW);
  const now=await open(s);assert.equal(now.length,before,`${said}: still one routine for it`);
  const t=now.find(x=>x.title===title);assert.ok(t,`${said}: ${title} kept`);assert.ok(t.repeat&&t.dueAt,'with its day');assert.ok(!t.routineStarter);
  assert.ok(!now.some(x=>x.title===starter&&x.routineStarter),`${said}: starter set aside`);
  assert.match(r.agent?.say||r.note||'',title===starter?/fills in the one you started with/:new RegExp(`takes the place of “${starter}”`));
 }
});

test('unrelated jobs leave the starters alone',async()=>{
 for(const said of ['lunch with Kate every Friday','clean the gutters every year','water the plants every day']){
  const s=await fresh();await startRoutines(s,ROUTINE_CHIPS.map(c=>c.key),NOW);
  await dropBear(s,null,{text:said,via:'text'},NOW);
  assert.equal((await open(s)).filter(t=>t.routineStarter).length,ROUTINE_CHIPS.length,said);
 }
});

test('Undo of that drop brings the starter back',async()=>{
 const s=await fresh();await startRoutines(s,['bins'],NOW);
 const snap=await snapshotForUndo(s);await dropBear(s,null,{text:'bins go out every Tuesday',via:'text'},NOW);const id=await recordDrop(s,snap,NOW);
 assert.ok(id);await undoDrop(s,id,NOW);
 const now=await open(s);assert.deepEqual(now.map(t=>t.title),['Bins out']);assert.equal(now[0].routineStarter,'bins');
});
