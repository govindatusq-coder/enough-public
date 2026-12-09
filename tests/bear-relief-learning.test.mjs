// Learning from the relief events: how often the people she hands jobs to say yes (after three answers) shapes how readily
// Bear suggests handing on; choosing rest teaches Bear that "nothing right now" suits her. Resetting what Bear learned clears it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {addOne} from '../lib/bear/board/service.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {MemoryShares,shareTask,respond,openInvite,syncMine} from '../lib/bear/board/shares.ts';
import {learnHandover,delegationFrom,resetLearning,strategyPreference} from '../lib/bear/adaptive/learning.ts';
import {recordRelief} from '../lib/bear/adaptive/relief.ts';

test('after three answers, how often they say yes is blended with what she said at the start',()=>{
 let l=learnHandover(null,true);l=learnHandover(l,true);
 assert.equal(delegationFrom(.2,l),.2,'two answers: not enough to go on');
 l=learnHandover(l,true);assert.equal(delegationFrom(.2,l),.6,'three yeses: hand-overs work for her');
 let n=learnHandover(null,false);n=learnHandover(n,false);n=learnHandover(n,false);assert.equal(delegationFrom(.8,n),.4,'three noes');
 assert.deepEqual(resetLearning(l,'strategy').handover,{yes:0,no:0});
});

test('in-app hand-overs: a yes is a relief event and a no is noted, once each',async()=>{
 const sam=await person();const sb=new MemoryShares(sam.userId);
 for(const [i,answer] of ['accept','decline','accept'].entries()){
  const dan=await person([{role:'me',name:'Dan'}]);const db=new MemoryShares(dan.userId);
  const job=await addOne(sam,{title:`Job ${i}`},NOW);const {share,link}=await shareTask(sam,sb,'Sam',job.id,{mode:'transfer',toName:'Dan',note:null});
  await openInvite(db,link.split('/').pop());await respond(dan,db,share.id,{answer,message:null},title=>addOne(dan,{title},NOW));
  // Two syncs: counted once.
  await syncMine(sam,sb,async()=>null);await syncMine(sam,sb,async()=>null);
 }
 const p=await ensureProfile(sam);assert.deepEqual(p.adaptive.handover,{yes:2,no:1});
 const events=(await sam.list('behaviour_events',{})).filter(e=>e.type==='relief'&&e.detail.event==='ownership_accepted');
 assert.equal(events.length,2);
});

test('choosing rest counts towards Bear’s “nothing right now”',async()=>{
 const s=await person();
 for(let i=0;i<3;i++)await recordRelief(s,{event:'recovery_chosen',taskId:null,source:'need_a_break',verified:'user_confirmed',visible:false},NOW);
 assert.equal(strategyPreference((await ensureProfile(s)).adaptive,'protect'),1);
});
