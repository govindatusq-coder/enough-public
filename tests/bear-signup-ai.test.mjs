// Sign-ups the rules don't recognise: Bear's AI is asked once per wording (lib/bear/rre/signup-ai.ts). The rules still come
// first, the AI can only add a sign-up, and with no AI, or when it fails, everything works as before. No network here: the AI
// is the app's own test double.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {afterDrop,giveToBear,detailView,startSignUpSearch} from '../lib/bear/rre/service.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {updateTask} from '../lib/bear/services/task-edit.ts';
import {prepareAhead} from '../lib/bear/services/prepare-ahead.ts';
import {worthAsking,judgeSignUp} from '../lib/bear/rre/signup-ai.ts';
import {isSignUpTask,signUpKey} from '../lib/bear/rre/signup.ts';
import {kindOf} from '../lib/bear/rre/model.ts';
import {FakeProvider} from '../lib/bear/ai/fake.ts';
import {ProviderError} from '../lib/bear/ai/provider.ts';

const page={title:'Mackay Kendo Club – Join',url:'https://example.org/mackay-kendo/join'};
function fakeSearch(){const asked=[];const fn=async q=>{asked.push(q);return {finding:{answer:'Mackay Kendo Club takes juniors; register on their site.',subject:'Mackay Kendo Club',date:null,sources:[page]},usage:{inputTokens:1,outputTokens:1},searches:1,model:'m'};};fn.asked=asked;return fn;}
const ai=(answer)=>new FakeProvider(()=>answer);
const yes=(activity='kendo',forWhom='Ava')=>ai({isSignUp:true,activity,forWhom});
async function withAddress(){const s=await person();const p=await ensureProfile(s);await s.update('profiles',p.id,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});return s;}
async function drop(s,text,provider){const r=await dropBear(s,null,{text,via:'text'},{},NOW);await afterDrop(s,r.afterIds,NOW,{},provider);return (await openTasks(s))[0];}
const task=(title)=>({title,status:'open',sorted:{originalInput:title}});

test('who gets asked: only what the rules miss and could be a sign-up',()=>{
 for(const t of ['Ava wants to try kendo','Ruby keeps asking about horse riding','Something active for Max on Saturdays','Kendo for the twins?','I should finally do pilates','Ava wants kendo','Max reckons he’d like rugby'])
  assert.ok(worthAsking(task(t)),t);
 // The rules already know (no need to ask), or it's plainly something else: a bill, a booking, a call, gifts, paperwork, shopping.
 for(const t of ['Get Ava into netball','Look into violin lessons for Ruby','Pay kendo fees','Book the dentist for Ava','Call Mum','Christmas presents for the kids',
  'Sign the excursion form','Buy milk','Clean the gutters','Fix the fence'])assert.ok(!worthAsking(task(t)),t);
 // Asked once per wording.
 const t=task('Ava wants to try kendo');assert.ok(!worthAsking({...t,signUp:{is:false,activity:null,forWhom:null,for:signUpKey(t),at:NOW.toISOString(),model:'m'}}));
 assert.ok(worthAsking({...t,signUp:{is:false,activity:null,forWhom:null,for:'something else|',at:NOW.toISOString(),model:'m'}}));
 // A "yes" only replaces shopping, a plain to-do, a chore, a someday goal or a form; never a bill or a booking.
 const k={activity:'kendo',forWhom:'Ava'};
 assert.equal(kindOf('Ava wants to try kendo','',null,k),'form');assert.equal(kindOf('Get Ava something for kendo','',null,k),'form');
 assert.equal(kindOf('Pay kendo fees','',null,k),'bill');assert.equal(kindOf('Book the dentist for Ava','',null,k),'appointment');
});

test('the AI says it is a sign-up: planned as one, Bear finds the page, and the search never carries a name',async()=>{
 const s=await withAddress();const p=yes();
 const t=await drop(s,'Ava wants to try kendo',p);
 assert.equal(p.calls.length,1);assert.match(p.calls[0].text,/Ava wants to try kendo/);assert.equal(p.calls[0].effort,'medium');assert.equal(p.calls[0].model,'claude-haiku-5-5','a small, cheap model for a yes/no');
 assert.ok(isSignUpTask(await s.get('tasks',t.id)));
 const v=await detailView(s,t.id,NOW);
 assert.equal(v.kind,'form');assert.equal(v.current.text,'Find the sign-up page');assert.equal(v.current.who,'bear');assert.equal(v.outcome,'Signed up: kendo for Ava');
 const r=fakeSearch();const d=await giveToBear(s,p,t.id,NOW,{researcher:r});
 assert.equal(r.asked.length,1);assert.match(r.asked[0],/join a kendo club near North Mackay QLD 4740/);assert.doesNotMatch(r.asked[0],/Ava/);
 assert.deepEqual(d.prepared.links.map(l=>l.url),[page.url]);
 assert.equal(p.calls.length,1,'asked once: Give it to Bear doesn’t ask again');
 const logged=await s.list('ai_inferences',{where:[{column:'service',value:'SignUpCheck'}]});assert.equal(logged.length,1);assert.equal(logged[0].ok,true);
});

test('the AI says no: it stays what the rules made it, and is not asked again',async()=>{
 const s=await withAddress();const p=ai({isSignUp:false,activity:null,forWhom:null});
 const t=await drop(s,'Ava wants a new kendo bag',p);
 const v=await detailView(s,t.id,NOW);assert.notEqual(v.current.text,'Find the sign-up page');
 const r=fakeSearch();await giveToBear(s,p,t.id,NOW,{researcher:r}).catch(()=>null);
 assert.equal(r.asked.length,0);assert.equal(p.calls.length,1);
});

test('no AI, an AI that fails or is switched off: the rules stand, and a failure is asked about again later',async()=>{
 const s=await withAddress();
 let t=await drop(s,'Ava wants to try kendo',null);
 assert.equal((await s.get('tasks',t.id)).signUp??null,null);assert.notEqual((await detailView(s,t.id,NOW)).kind,'form');
 const broken=new FakeProvider(()=>new ProviderError('busy','rate_limited'));
 assert.equal(await judgeSignUp(s,broken,await s.get('tasks',t.id),NOW),null);
 assert.equal((await s.get('tasks',t.id)).signUp??null,null,'nothing stored, so it can be asked again');
 const failed=await s.list('ai_inferences',{where:[{column:'service',value:'SignUpCheck'}]});assert.equal(failed.at(-1).ok,false);
 // Asked again later (here at Give it to Bear) and it works this time.
 const p=yes();await giveToBear(s,p,t.id,NOW,{researcher:fakeSearch()});
 assert.equal(p.calls.length,1);assert.equal((await detailView(s,t.id,NOW)).kind,'form');
 // Switched off.
 const s2=await withAddress();const p2=yes();process.env.BEAR_SIGNUP_AI='off';
 try{t=await drop(s2,'Ava wants to try kendo',p2);}finally{delete process.env.BEAR_SIGNUP_AI;}
 assert.equal(p2.calls.length,0);
});

test('the rules come first: nothing is sent for what they already know or for plainly something else',async()=>{
 const p=yes();
 for(const text of ['Get Ava into netball','Pay kendo fees','Book the dentist for Ava','Buy milk']){const s=await withAddress();await drop(s,text,p);}
 assert.equal(p.calls.length,0);
});

test('rewording it asks again; an activity that carries a name is never searched for',async()=>{
 const s=await withAddress();
 const t=await drop(s,'Ava wants a kendo bag',ai({isSignUp:false,activity:null,forWhom:null}));
 await updateTask(s,t.id,{title:'Ava wants to try kendo'});
 // The AI is asked about the new wording; its activity names Ava, so it is dropped and the search asks generally.
 const p=yes('kendo with Ava','Ava');const r=fakeSearch();
 await giveToBear(s,p,t.id,NOW,{researcher:r});
 assert.equal(p.calls.length,1);const saved=(await s.get('tasks',t.id)).signUp;assert.equal(saved.is,true);assert.equal(saved.activity,null);
 assert.equal(r.asked.length,1);assert.match(r.asked[0],/a local club or activity that suits near North Mackay/);assert.doesNotMatch(r.asked[0],/Ava/);
});

test('the Give button asks before deciding whether to search, and the background asks about jobs that came in another way',async()=>{
 const s=await withAddress();const t=await drop(s,'Ava wants to try kendo',null);
 const p=yes();const st=await startSignUpSearch(s,t.id,NOW,{researcher:fakeSearch(),provider:p});
 assert.equal(st.start,true);assert.equal(p.calls.length,1);
 const s2=await withAddress();const t2=await drop(s2,'Max keeps asking about kendo',null);
 const p2=yes('kendo','Max');const r=fakeSearch();
 await prepareAhead(s2,{provider:p2,researcher:r},NOW);
 assert.equal(p2.calls.length,1);assert.equal(r.asked.length,1);assert.match(r.asked[0],/kendo/);
 assert.equal((await s2.get('tasks',t2.id)).rre.execution.prepared.links[0].url,page.url);
});

test('what is kept from the AI’s answer: an activity, never a name in it',async()=>{
 const s=await person();await dropBear(s,null,{text:'Max keen on Auskick',via:'text'},{},NOW);const [t]=await openTasks(s);
 let j=await judgeSignUp(s,yes('Auskick','Max'),t,NOW);assert.equal(j.signUp.activity,'auskick','her own word for the activity stays');
 for(const [activity,forWhom] of [['Max','Max'],['footy with max','Max'],['footy for Max and Ruby','Max and Ruby'],['call 0412 345 678 about footy','Max']]){
  await s.update('tasks',t.id,{signUp:null});j=await judgeSignUp(s,yes(activity,forWhom),await s.get('tasks',t.id),NOW);assert.equal(j.signUp.activity,null,activity);}
});
