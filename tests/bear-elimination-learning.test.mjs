// Learning from the relief events: when Drop Bear held a job back as already done and she then added "another" one within two
// weeks, that job comes round more often than Bear assumed. It isn't held back again (for a year), and she can see and forget
// that in "What you’ve told Bear". Counts only are logged.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {addOne,openTasks} from '../lib/bear/board/service.ts';
import {completeTask,completeSchema} from '../lib/bear/services/completion.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {heldKey,overrideOf,noteHeld,alreadyDone} from '../lib/bear/understand/history.ts';
import {contextOf,forgetContext,expiredPatch} from '../lib/bear/memory/context.ts';

const day=n=>new Date(NOW.getTime()+n*864e5);
async function paid(s,title,at){const t=await addOne(s,{title},new Date(at.getTime()-864e5));await completeTask(s,completeSchema.parse({taskId:t.id,method:null}),at);}
const drop=(s,text,at)=>dropBear(s,null,{text,via:'text'},{},at);

test('“another” answers a recent hold-back only for the same job, within two weeks',()=>{
 assert.equal(heldKey('Pay another excursion fee'),heldKey('Pay the excursion fee'));
 const held=noteHeld([],'Pay the excursion fee',NOW);
 assert.ok(overrideOf('Pay another excursion fee',held,day(1)));
 assert.equal(overrideOf('Pay the excursion fee',held,day(1)),null,'not “another”: not an answer');
 assert.equal(overrideOf('Pay another swimming fee',held,day(1)),null,'a different job');
 assert.equal(overrideOf('Pay another excursion fee',held,day(15)),null,'too long after');
 assert.equal(alreadyDone('Pay the excursion fee',[{task:{id:'x',title:'Pay the excursion fee'},at:NOW.toISOString()}],day(1),[heldKey('Pay the excursion fee')]),null,'learned: not held back');
});

test('held back, then “another”: from then on it’s added, and she can see and forget why',async()=>{
 const s=await person();
 await paid(s,'Pay the excursion fee',day(-2));
 let r=await drop(s,'Need to pay the excursion fee',NOW);
 assert.equal(r.added.length,0,'held back as already done');
 r=await drop(s,'Pay another excursion fee',day(1));
 assert.equal(r.added.length,1,'she said it’s a new one');
 let p=await ensureProfile(s);assert.equal(p.eliminationOff.length,1);
 // She pays that one too; a week later another comes up, worded the plain way. Before, Bear would have held it back.
 await completeTask(s,completeSchema.parse({taskId:r.added[0].id,method:null}),day(2));
 r=await drop(s,'Pay the excursion fee',day(4));
 assert.equal(r.added.length,1,'not held back any more');
 const item=contextOf(p,day(4)).find(i=>i.kind==='repeat');
 assert.equal(item.text,'Pay the excursion fee can come round again soon');assert.ok(item.expiresAt.startsWith('2027-12'));
 const f=await forgetContext(s,p,item.id,day(4));assert.ok(f.ok);assert.equal(f.profile.eliminationOff.length,0);
 assert.equal(expiredPatch({eliminationOff:[{key:'k',title:'x',at:NOW.toISOString()}]},day(366))?.dropped.repeat,1,'a year on, forgotten');
});

test('no “another”: nothing is learned and the hold-back stands',async()=>{
 const s=await person();
 await paid(s,'Pay the excursion fee',day(-2));
 await drop(s,'Pay the excursion fee',NOW);
 const r=await drop(s,'Pay the excursion fee',day(1));
 assert.equal(r.added.length,0);
 assert.ok(!(await ensureProfile(s)).eliminationOff?.length);
 assert.equal((await openTasks(s)).length,0);
});
