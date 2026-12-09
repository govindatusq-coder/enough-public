// In-app hand-overs (Share Bear links) read into the relief ladder: a job she shared counts as handed over only once the
// other person says yes, and a no puts it back with her. Their answer is kept on her job when her side syncs. When they
// accept a job with a date, they get reminders for it as if they had added it themselves.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {addOne} from '../lib/bear/board/service.ts';
import {MemoryShares,shareTask,respond,openInvite,syncMine} from '../lib/bear/board/shares.ts';
import {assessRelief} from '../lib/bear/relief/levels.ts';

async function handOver(mode='transfer'){
 const sam=await person();const dan=await person([{role:'me',name:'Dan'}]);
 const job=await addOne(sam,{title:'Organise the school photo order'},NOW);
 await sam.update('tasks',job.id,{dueAt:'2027-03-01'});
 const sb=new MemoryShares(sam.userId),db=new MemoryShares(dan.userId);
 const {share,link}=await shareTask(sam,sb,'Sam',job.id,{mode,toName:'Dan',note:null});
 await openInvite(db,link.split('/').pop());
 return {sam,dan,sb,db,share,job};
}
const sync=(store,b)=>syncMine(store,b,async()=>null);

test('asked but not answered: not handed over yet, and what is left says so',async()=>{
 const {sam,job}=await handOver();
 const r=assessRelief(await sam.get('tasks',job.id));
 assert.equal(r.target,4);assert.ok(r.achieved<4);assert.ok(!r.mechanisms.includes('responsibility_transfer'));
 assert.equal(r.remaining[0],'Wait for Dan to say yes');
});

test('once Dan says yes, her side records it and the ladder counts it as handed over',async()=>{
 const {sam,dan,sb,db,share,job}=await handOver();
 await respond(dan,db,share.id,{answer:'accept',message:null},title=>addOne(dan,{title},NOW));
 await sync(sam,sb);
 const t=await sam.get('tasks',job.id);assert.equal(t.sharedOut.status,'accepted');
 const r=assessRelief(t);assert.equal(r.achieved,4);assert.ok(r.mechanisms.includes('responsibility_transfer'));
 assert.ok(!r.remaining.some(x=>/say yes/.test(x)));
});

test('an older row with no answer stored still counts once her side is waiting on him',()=>{
 const t={id:'t',title:'Organise the school photo order',status:'open',readiness:'waiting',sharedOut:{shareId:'s',mode:'action',to:'Dan'}};
 assert.equal(assessRelief(t).achieved,4);
});

test('a no puts it back with her and caps it below handed over',async()=>{
 const {sam,dan,sb,db,share,job}=await handOver('action');
 await respond(dan,db,share.id,{answer:'decline',message:null},title=>addOne(dan,{title},NOW));
 await sync(sam,sb);
 const t=await sam.get('tasks',job.id);assert.equal(t.sharedOut.status,'declined');
 const r=assessRelief(t);assert.equal(r.feasible,3);assert.ok(r.achieved<=3);assert.equal(r.remaining[0],'It’s back with you');
});

test('sharing information hands nothing over',async()=>{
 const {sam,job}=await handOver('info');
 assert.ok(!assessRelief(await sam.get('tasks',job.id)).mechanisms.includes('responsibility_transfer'));
});

test('Dan gets reminders for a dated job he accepts',async()=>{
 const {dan,db,share}=await handOver();
 const s=await respond(dan,db,share.id,{answer:'accept',message:null},title=>addOne(dan,{title},NOW));
 const mine=await dan.get('tasks',s.recipientTaskId);assert.equal(mine.dueAt,'2027-03-01');
 const live=await dan.list('reminders',{where:[{column:'task_id',value:mine.id},{column:'status',op:'in',value:['scheduled','snoozed']}]});
 assert.ok(live.length>=1,'a reminder plan was set up');
});
