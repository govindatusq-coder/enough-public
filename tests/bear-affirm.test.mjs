// Bear Brain's one validating line: praise for what she got done, and just as much for switching off. Counted from her
// own completions by her own calendar days; never a score, streak, target or "you missed".
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {affirmation,weekOf} from '../lib/bear/brain/affirm.ts';
import {stamp} from '../lib/bear/store/store.ts';

const w=(x)=>({today:0,yesterday:0,week:0,restDays:6,hour:10,holding:0,...x});
const NAG=/streak|score|target|missed|behind|should|overdue|only |lazy|catch up/i;

test('praise for getting things done',()=>{
 assert.match(affirmation(w({today:4,week:6})),/^4 things done today\. That’s a lot off your mind\.$/);
 assert.match(affirmation(w({today:1,week:5})),/^One thing done today, 5 things this week\./);
 assert.match(affirmation(w({today:1,week:1})),/^One thing done today\. That counts\.$/);
});
test('praise for switching off, said as doing it right',()=>{
 assert.match(affirmation(w({week:5,restDays:3})),/switched off .* 5 things done this week\. Resting is doing it right\./);
 assert.match(affirmation(w({yesterday:2,week:2,restDays:5,hour:9})),/^2 things done yesterday\. Today can start slowly\.$/);
 assert.match(affirmation(w({yesterday:2,week:2,restDays:5,hour:15})),/lighter day today/);
 assert.match(affirmation(w({holding:7})),/Bear has held all 7 things for you/);
 assert.equal(affirmation(w({})),'Nothing to carry right now. Enjoy it.');
});
test('never a nag, in any week',()=>{
 for(const today of [0,1,2,3,9])for(const yesterday of [0,1,4])for(const week of [0,1,3,12])for(const restDays of [0,2,6])for(const holding of [0,1,20])for(const hour of [8,20]){
  if(week<today+yesterday)continue;const s=affirmation({today,yesterday,week,restDays,hour,holding});
  assert.ok(s.length<=110,s);assert.doesNotMatch(s,NAG,s);}
});
test('counts her own days, in her time zone',async()=>{
 const s=new MemoryBackend().for('affa0000-0000-4000-8000-000000000001');await ensureProfile(s);
 const now=new Date('2027-01-06T09:00:00+11:00');const tz='Australia/Sydney';
 const done=async(at)=>s.insert('completions',stamp(s.userId,{taskId:crypto.randomUUID(),billId:null,completedAt:new Date(at).toISOString(),daysBeforeDue:null,method:null}));
 await done('2027-01-06T08:00:00+11:00');await done('2027-01-06T00:30:00+11:00');// today (the second is still 5 Jan in UTC)
 await done('2027-01-03T12:00:00+11:00');await done('2026-12-20T12:00:00+11:00');// this week; long ago
 const wk=await weekOf(s,tz,4,now);
 assert.deepEqual({...wk},{today:2,yesterday:0,week:3,restDays:5,hour:9,holding:4});
 assert.match(affirmation(wk),/^2 things done today, 3 things this week\./);
});
