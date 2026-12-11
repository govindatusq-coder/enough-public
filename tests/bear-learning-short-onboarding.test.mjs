// Onboarding no longer asks how her days work (control, how things get done, what gets in the way, what she wants help
// with, whether others can help). These check what Bear learns instead from what she does, for someone who answered only
// the short onboarding, through the same calls the app makes, and that what it can't learn stays neutral rather than guessed.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {recommend,momentFeedback} from '../lib/bear/rre/service.ts';
import {saveAnswers} from '../lib/bear/adaptive/service.ts';
import {giveFeedback} from '../lib/bear/adaptive/feedback.ts';
import {noteHandover,recordRelief} from '../lib/bear/adaptive/relief.ts';
import {completeTask,completeSchema} from '../lib/bear/services/completion.ts';
import {strategyPreference,usualHours} from '../lib/bear/adaptive/learning.ts';
import {DIMENSIONS} from '../lib/bear/adaptive/profile.ts';

const AT=new Date('2026-11-24T12:30:00+11:00');
const HAND_ON=/Someone else could take this one/;
// What the short onboarding saves: how Bear should get in touch and where she lives. Nothing about how her days work.
async function shortOnboarding(){
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await saveProfile(s,{name:'Sam',onboardingComplete:true,people:[{role:'me',name:'Sam'},{role:'partner',name:'Dan'}]});
 await saveAnswers(s,{answers:{comms:'important_only',country:'AU'}},AT);return s;}
const ask=(s,minutes=2)=>recommend(s,{minutes,exclude:[]},AT,{});
const text=r=>r.recommendation?.title||r.alternative?.text||r.message||'';

test('what she can’t be asked any more starts neutral, never guessed',async()=>{
 const p=(await ensureProfile(await shortOnboarding())).temporal;
 assert.ok(p,'she still has a profile, so Lighten Load uses the adaptive engine');
 for(const d of DIMENSIONS)assert.equal(p.confidence[d],0,`${d}: no confidence without an answer`);
 assert.equal(p.dims.delegationAccess,.5);assert.equal(p.dims.autonomy,.5);assert.equal(p.dims.predictability,.5);
});

test('“Can others help?” is learned from how her hand-overs go',async()=>{
 const fresh=await shortOnboarding();await addOne(fresh,{title:'Mow the lawn'},AT);
 assert.match(text(await ask(fresh)),HAND_ON,'before any answers: Bear offers handing it on');
 const no=await shortOnboarding();await addOne(no,{title:'Mow the lawn'},AT);
 for(let i=0;i<2;i++)await noteHandover(no,false);
 assert.match(text(await ask(no)),HAND_ON,'two noes: not enough to go on yet');
 await noteHandover(no,false);
 assert.doesNotMatch(text(await ask(no)),HAND_ON,'three noes: Bear stops suggesting handing it on');
 const yes=await shortOnboarding();await addOne(yes,{title:'Mow the lawn'},AT);
 for(let i=0;i<3;i++)await recordRelief(yes,{event:'ownership_accepted',taskId:null,source:'share',verified:'recipient_confirmed',visible:true},AT);
 assert.deepEqual((await ensureProfile(yes)).adaptive.handover,{yes:3,no:0});
 assert.match(text(await ask(yes)),HAND_ON,'three yeses: Bear keeps offering it');
});

test('“What would you like help with?” is learned from which help she takes',async()=>{
 const s=await shortOnboarding();const t=await addOne(s,{title:'Book the dentist'},AT);
 for(let i=0;i<3;i++)await momentFeedback(s,{taskId:t.id,surface:'finish',response:'do_it',strategy:'offload'},AT);
 for(let i=0;i<3;i++)await momentFeedback(s,{taskId:t.id,surface:'finish',response:'not_now',strategy:'allocate'},AT);
 const l=(await ensureProfile(s)).adaptive;
 assert.equal(strategyPreference(l,'offload'),1,'she takes Bear doing it');assert.equal(strategyPreference(l,'allocate'),-1,'not setting time aside');
 await giveFeedback(s,{taskId:null,kind:'rather_bear',strategy:null},AT);
 assert.equal((await ensureProfile(s)).adaptive.strategy.offload.yes,4,'“I’d rather Bear did it” counts too');
});

test('“Don’t suggest this kind of thing” is kept, and Lighten Load respects it',async()=>{
 const s=await shortOnboarding();const t=await addOne(s,{title:'Mow the lawn'},AT);
 const first=await recommend(s,{minutes:60,exclude:[]},AT,{});assert.equal(first.recommendation?.taskId,t.id,'suggested at first');
 await giveFeedback(s,{taskId:t.id,kind:'dont_suggest',strategy:null},AT);
 const after=await recommend(s,{minutes:60,exclude:[]},AT,{});assert.notEqual(after.recommendation?.taskId,t.id,'not suggested again');
});

test('“How do things get done?” and “how much control?”: when she finishes things is learned',async()=>{
 const s=await shortOnboarding();
 for(let i=0;i<8;i++){const t=await addOne(s,{title:`Job ${i}`},AT);
  await completeTask(s,completeSchema.parse({taskId:t.id,method:null}),new Date(`2026-11-${String(10+i).padStart(2,'0')}T20:15:00+11:00`));}
 assert.deepEqual(usualHours((await ensureProfile(s)).adaptive),[20],'evenings, from eight jobs finished around 8pm');
});

test('“What gets in your way?” (worn out): choosing rest is learned',async()=>{
 const s=await shortOnboarding();
 for(let i=0;i<3;i++)await recordRelief(s,{event:'recovery_chosen',taskId:null,source:'need_a_break',verified:'user_confirmed',visible:false},AT);
 assert.equal(strategyPreference((await ensureProfile(s)).adaptive,'protect'),1,'Bear’s “nothing right now” suits her');
});
