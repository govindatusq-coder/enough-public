// Her rhythm: jobs that come round again are read from her words, repeat by themselves, and show under Routines grouped by
// how often. Sentences here are our own, not from the blind sets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {rhythmIn,withoutRhythm,firstDue,rhythmWords} from '../lib/bear/understand/rhythm.ts';
import {splitMembers} from '../lib/bear/lists/router.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

async function drop(text,s){s=s||await person();const r=await dropBear(s,null,{text,via:'text'},{},NOW);return {r,s,open:await openTasks(s)};}
const TODAY='2026-12-09';// a Wednesday

test('rhythms are read from how she says them',()=>{
 const cases=[['bins go out every Tuesday','week',2,null],['pay rent monthly','month',null,null],['water the plants every day','day',null,null],
  ['take vitamins each morning','day',null,null],['change the sheets every fortnight','fortnight',null,null],['bins every other Monday','fortnight',1,null],
  ['library books back on Fridays','week',5,null],['pay the gas bill on the 1st of every month','month',null,1],['school lunches every weekday','weekday',null,null],
  ['renew the rego every year','year',null,null]];
 for(const [t,repeat,weekday,monthDay] of cases){const r=rhythmIn(t);assert.ok(r,t);assert.equal(r.repeat,repeat,t);assert.equal(r.weekday,weekday,t);assert.equal(r.monthDay,monthDay,t);}
 assert.equal(rhythmIn('swimming every Saturday at 9')?.time,'09:00');
 assert.equal(rhythmIn('dishes every night at 8')?.time,'20:00');
});

test('feelings, two days a week and one-offs are not a rhythm',()=>{
 for(const t of ['I can’t do this every day','every time I ask nobody listens','tennis every Tuesday and Thursday','call the dentist on Tuesday','book a haircut next week'])
  assert.equal(rhythmIn(t),null,t);
});

test('the repeat words come out of the title, and only a named day sets a date',()=>{
 const r=rhythmIn('Bins go out every Tuesday');
 assert.equal(withoutRhythm('Bins go out every Tuesday',r),'Bins go out');
 assert.equal(withoutRhythm('Bins go out every',r),'Bins go out','what the date reader leaves behind');
 assert.equal(firstDue(r,TODAY),'2026-12-15');
 assert.equal(firstDue(rhythmIn('Ava has swimming every Wednesday'),TODAY),TODAY,'today when today is the day');
 assert.equal(firstDue(rhythmIn('pay rent on the 31st of every month'),'2027-02-10'),'2027-02-28','short months take their last day');
 assert.equal(firstDue(rhythmIn('pay rent monthly'),TODAY),null,'never a guessed day');
 assert.equal(rhythmWords('week','2026-12-15'),'Tuesdays');
 assert.equal(rhythmWords('month','2027-01-01'),'The 1st of each month');
 assert.equal(rhythmWords('fortnight',null),'Every fortnight');
});

test('Drop Bear files a repeating job with its rhythm and a clean title',async()=>{
 const o=await drop('Bins go out every Tuesday');
 assert.equal(o.open.length,1);const t=o.open[0];
 assert.equal(t.title,'Bins go out');assert.equal(t.repeat,'week');assert.equal(t.dueAt.slice(0,10),'2026-12-15');
 assert.equal(t.understood?.load,'recurring');
 assert.match(o.r.note||'',/“Bins go out” repeats: Tuesdays/);
 assert.equal(o.r.added[0].title,'Bins go out');
});

test('a rhythm with no day has no date until she ticks it off, then the next one is a round on',async()=>{
 const o=await drop('change the sheets every fortnight');
 const t=o.open[0];assert.equal(t.title,'Change the sheets');assert.equal(t.repeat,'fortnight');assert.equal(t.dueAt,null);
 const done=await completeTask(o.s,{taskId:t.id,method:null,expectNext:null},NOW);
 assert.ok(done.next,'the next one is there');
 assert.equal(done.next.dueAt,'2026-12-23');
});

test('a repeating job said with a shopping list is its own job, not a list item',async()=>{
 const o=await drop('milk, bread and bins go out every Tuesday');
 const bins=o.open.find(t=>/bins/i.test(t.title));
 assert.equal(bins.title,'Bins go out');assert.equal(bins.repeat,'week');assert.equal(bins.listId??null,null);
 assert.deepEqual(o.r.routed.groups.map(g=>g.added.map(a=>a.title)),[['Milk','Bread']]);
});

test('another job in the same dump does not take the rhythm',async()=>{
 const o=await drop('call mum every Sunday and book the dentist');
 const by=Object.fromEntries(o.open.map(t=>[t.title,t]));
 assert.equal(by['Call mum']?.repeat,'week');
 assert.equal(by['Book the dentist']?.repeat??null,null);
});

test('two days a week stays as one thing',async()=>{
 assert.deepEqual(splitMembers('tennis every Tuesday and Thursday'),['tennis every Tuesday and Thursday']);
 const o=await drop('Tennis every Tuesday and Thursday');
 assert.equal(o.open.length,1);assert.equal(o.open[0].repeat??null,null);
});
