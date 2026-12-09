// Gaps Bear can close itself: money owed back is a follow-up (never a purchase), news about a job gets its chase ready,
// and "still haven't got the milk" is just milk to get.
import test from 'node:test';
import assert from 'node:assert/strict';
import {kindOf} from '../lib/bear/rre/model.ts';
import {helpFor} from '../lib/bear/board/help.ts';
import {readSegment} from '../lib/bear/understand/read.ts';
import {runScenario,SCENARIOS} from '../scripts/relief-benchmark.mjs';

test('refunds, reimbursements and bonds are follow-ups, not shopping',()=>{
 for(const t of ['Get the refund from Myer for the returned jacket','Get my bond back','Medicare reimbursement','Get my deposit back from the venue'])assert.equal(kindOf(t,t,null),'followup',t);
 assert.notEqual(kindOf('Issue a refund to the customer','',null),'followup','her paying one out is not a chase');
 assert.equal(kindOf('Get milk','',null),'acquire');
});

test('a refund chase is drafted in plain words; nothing is sent',()=>{
 const h=helpFor({id:'x',title:'Get the refund from Myer for the returned jacket'},null,'Sam');
 assert.equal(h.kind,'followup');assert.equal(h.draft.subject,'Refund for returned jacket: Myer');
 assert.match(h.draft.body,/^Hi,\n\nI’m still waiting for the refund for the returned jacket\./);
 assert.match(helpFor({id:'y',title:'Get my bond back'},null,'').draft.body,/waiting for my bond back/);
});

test('"still haven’t got the milk" is milk to get; a real wait is still a chase',()=>{
 const seg=t=>readSegment(t);
 assert.equal(seg('still haven’t got the milk').mode,'task');assert.equal(seg('still haven’t got the milk').text,'Get milk');
 assert.equal(seg('still haven’t got my refund').mode,'update');
 assert.equal(seg('the parcel still hasn’t arrived').mode,'update');
});

test('news about a job on her list gets its chase ready straight away (prepare on drop)',async()=>{
 const r=await runScenario(SCENARIOS.find(s=>s.id==='S3'));
 assert.ok(r.pass);assert.equal(r.levels[0].achieved,3,'prepared');
 const off=await runScenario(SCENARIOS.find(s=>s.id==='S3'),{prepareOnDrop:false});assert.equal(off.levels[0].achieved,2,'off: planned, not prepared');
});
