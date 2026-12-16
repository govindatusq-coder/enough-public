// The agent through the app's own capture → task → action → handoff → return flow, on the in-memory store. External send,
// booking and payment are local stand-ins; their results are labelled as such (provider_confirmed only from the stand-in
// Graph mailer, user_reported for her own word), never confused with each other.
// These cover Bear taking on responsibilities by itself, which is off unless BEAR_AGENT_AUTO=on (lib/bear/flags.ts).
process.env.BEAR_AGENT_AUTO='on';
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {agentIntake,agentAct,answerQuestion,viewOf} from '../lib/bear/agent/service.ts';
import {MAX_QUESTIONS,questionsToAsk,duplicateGuard,canMove} from '../lib/bear/agent/state.ts';
import {ROUTES} from '../lib/bear/agent/routes.ts';
import {GraphMailer} from '../lib/bear/agent/mail.ts';
import {openTasks} from '../lib/bear/board/service.ts';

const NOW=new Date('2026-11-24T10:00:00+11:00');
const later=(m)=>new Date(NOW.getTime()+m*60000);
async function user(extra={}){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah Jones',onboardingComplete:true,...extra});return s;}
const GAVIN='I cancelled the workload conversation with my discipline lead and need to reschedule this.';
const FACTS='Gavin is my discipline lead. Probably need to meet before I go on leave on 21 Dec';
const task=async(s,id)=>s.get('tasks',id);
// A stand-in Mailer with the Graph adapter's contract: records sends, confirms via "Sent Items".
function fakeMailer({confirm=true}={}){const sent=new Map();let calls=0;
 return {account:'Outlook',get calls(){return calls;},sent,
  async findSent(key){return sent.has(key)?{found:true,ref:sent.get(key)}:{found:false};},
  async send(d,key){if(sent.has(key))return {state:'provider_confirmed',ref:sent.get(key)};calls++;if(!confirm)return {state:'unknown',ref:null};sent.set(key,'msg-'+calls);return {state:'provider_confirmed',ref:'msg-'+calls};}};}

test('the workbook route table: all 23 external-app routes, each with a button, evidence and a fallback',()=>{
 assert.equal(Object.keys(ROUTES).length,23);
 for(const r of Object.values(ROUTES)){assert.ok(r.button&&r.evidence&&r.fallback&&r.transports.length,r.key);}
 assert.equal(ROUTES.C.button,'Review & send');assert.equal(ROUTES.CAL.button,'Review calendar change');assert.equal(ROUTES.Y.button,'Review payment');assert.equal(ROUTES.MAP.button,'Open directions');
});

test('Gavin, zero questions: facts said earlier are reused; one responsibility; an editable draft before 21 December; To left open',async()=>{
 const s=await user();
 const f=await agentIntake(s,FACTS,{via:'text'},NOW);assert.match(f.say,/Gavin is your discipline lead/);assert.equal(f.taskId,null,'facts create no task');
 assert.equal((await openTasks(s)).length,0);
 const r=await agentIntake(s,GAVIN,{via:'text'},later(1));
 assert.equal(r.question,null,'nothing needs asking');assert.equal(r.action.label,'Review & send');
 const t=await task(s,r.taskId);assert.equal(t.title,'Reschedule workload conversation with Gavin');
 assert.equal(t.agent.questions.length,0);
 assert.equal(t.agent.draft.to,'','never guessed from his name');
 assert.match(t.agent.draft.body,/^Hi Gavin,\n\nCould we find another time for our workload conversation before I go on leave on 21 December\? What time would suit you\?/);
 assert.equal(t.agent.facts.boundary.verified,false,'21 Dec is a preference, not a confirmed slot');
 assert.equal(t.agent.slot,null,'no slot invented');
 // Saying it again updates the same responsibility.
 const again=await agentIntake(s,GAVIN,{via:'text'},later(2));assert.equal(again.taskId,r.taskId);assert.equal(again.created,false);
 assert.equal((await openTasks(s)).filter(x=>/Reschedule/.test(x.title)).length,1);
});

test('one blocking question, then it resumes by itself (no "shall I go ahead?")',async()=>{
 const s=await user();
 const r=await agentIntake(s,GAVIN,{via:'text'},NOW);
 assert.equal(r.question.text,'Who’s your discipline lead?');assert.equal(r.action,null);
 let t=await task(s,r.taskId);assert.equal(t.agent.questions.length,1);assert.ok(t.agent.draft,'the message is drafted while waiting');
 const a=await agentIntake(s,'Gavin',{via:'text'},later(1));
 assert.equal(a.taskId,r.taskId);assert.equal(a.question,null);assert.equal(a.action.label,'Review & send');assert.doesNotMatch(a.say,/shall I|go ahead\?/i);
 t=await task(s,r.taskId);assert.equal(t.title,'Reschedule workload conversation with Gavin');assert.match(t.agent.draft.body,/^Hi Gavin,/);
 assert.equal(t.agent.questions.length,1,'the answer counts the question once');
 // Remembered for next time: a later reschedule asks nothing.
 const p=await ensureProfile(s);assert.equal(p.knownPeople.find(k=>k.role==='discipline lead').name,'Gavin');
});

test('three-question cap survives a restart, and an answered question is never asked again',async()=>{
 const st={questions:[],facts:{}};const blockers=[1,2,3,4,5].map(i=>({field:'f'+i,text:'Q'+i,decisive:true}));
 const first=questionsToAsk(st,blockers.slice(0,2));assert.equal(first.ask.length,2);
 st.questions.push(...first.ask.map(b=>({id:b.field,field:b.field,text:b.text,askedAt:'',answer:'x',answeredAt:''})));
 // "Restart": the state is all that survives; reload it from JSON.
 const reloaded=JSON.parse(JSON.stringify(st));
 const second=questionsToAsk(reloaded,blockers);assert.deepEqual(second.ask.map(b=>b.field),['f3'],'f1 and f2 never again; one left in the budget');
 assert.deepEqual(second.unresolved,['f4','f5'],'the rest are shown where she acts');
 assert.equal(MAX_QUESTIONS,3);
 assert.equal(questionsToAsk(reloaded,[{field:'opt',text:'?',decisive:false}]).ask.length,0,'optional details are never asked');
 // Through the store: the Gavin question is asked once, persists, and isn't repeated by a second capture.
 const s=await user();const r=await agentIntake(s,GAVIN,{via:'text'},NOW);
 const again=await agentIntake(s,'I need to reschedule the workload conversation with my discipline lead',{via:'text'},later(5));
 assert.equal(again.taskId,r.taskId);assert.equal((await task(s,r.taskId)).agent.questions.length,1,'not asked twice');
});

test('recipient: a verified address prefills To; two people of that name leave To open with both to choose from',async()=>{
 const s=await user({household:[{id:'h1',name:'Gavin Lee',email:'gavin.lee@uni.example',phone:null}]});
 await agentIntake(s,FACTS,{via:'text'},NOW);const r=await agentIntake(s,GAVIN,{via:'text'},later(1));
 assert.equal((await task(s,r.taskId)).agent.draft.to,'gavin.lee@uni.example');
 const s2=await user({household:[{id:'h1',name:'Gavin Lee',email:'gavin.lee@uni.example',phone:null},{id:'h2',name:'Gavin Smith',email:'gsmith@home.example',phone:null}]});
 await agentIntake(s2,FACTS,{via:'text'},NOW);const r2=await agentIntake(s2,GAVIN,{via:'text'},later(1));
 const d=(await task(s2,r2.taskId)).agent.draft;assert.equal(d.to,'');assert.equal(d.toOptions.length,2);
});

test('the cancelled invitation supplies Gavin and his address when the calendar is connected',async()=>{
 const s=await user();const meetings={async cancelledMeeting(words){assert.ok(words.includes('workload'));return {subject:'Workload conversation',start:'2026-11-20T10:00:00',attendees:[{name:'Gavin Lee',email:'g.lee@uni.example'}]};}};
 const r=await agentIntake(s,GAVIN,{via:'text',deps:{meetings}},NOW);
 assert.equal(r.question,null,'the invitation answered who');const t=await task(s,r.taskId);
 assert.equal(t.title,'Reschedule workload conversation with Gavin Lee');assert.equal(t.agent.draft.to,'g.lee@uni.example');assert.equal(t.agent.facts.invite.source,'calendar');
});

test('edits are kept, closing keeps the draft, a confirmed send means Waiting for Gavin, and it is never sent twice',async()=>{
 const s=await user({household:[{id:'h1',name:'Gavin Lee',email:'gavin.lee@uni.example',phone:null}]});
 await agentIntake(s,FACTS,{via:'text'},NOW);const {taskId}=await agentIntake(s,GAVIN,{via:'text'},later(1));
 const mailer=fakeMailer();const deps={mailer};
 const body='Hi Gavin,\n\nSorry for cancelling. Could we find another time before 21 December?\n\nSarah';
 await agentAct(s,taskId,{action:'save_draft',to:'gavin.lee@uni.example',subject:'Rescheduling our workload conversation',body},deps,later(2));
 // Closing the composer is just leaving: the edited draft is still there, and Bear doesn't rewrite it.
 await agentIntake(s,GAVIN,{via:'text'},later(3));
 let t=await task(s,taskId);assert.equal(t.agent.draft.body,body);assert.equal(t.agent.draft.editedByUser,true);
 const sent=await agentAct(s,taskId,{action:'send'},deps,later(4));
 assert.match(sent.message,/Waiting for Gavin|waiting for Gavin/i);assert.equal(sent.view.status,'Waiting for Gavin · sent, confirmed by Outlook');
 t=await task(s,taskId);assert.equal(t.agent.handoffs[0].state,'provider_confirmed');assert.equal(t.agent.milestone,'waiting_person');assert.equal(t.status,'open','email alone doesn’t complete rescheduling');
 const twice=await agentAct(s,taskId,{action:'send'},deps,later(5));assert.equal(twice.blocked,'already_done');assert.equal(mailer.calls,1,'sent once');
});

test('the external mail app: opening proves nothing; she says it sent (reported, not confirmed); unsure means reconcile first',async()=>{
 const s=await user();await agentIntake(s,FACTS,{via:'text'},NOW);const {taskId}=await agentIntake(s,GAVIN,{via:'text'},later(1));
 const o=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(2));
 assert.match(o.href,/^mailto:\?subject=Rescheduling%20our%20workload%20conversation&body=Hi%20Gavin/,'To open, since the address is unknown');
 assert.equal(o.view.status,'Opened in your mail app');assert.equal(o.view.next.label,'Did it send?');
 const hid=o.view.handoffs[0].id;
 const u=await agentAct(s,taskId,{action:'return',handoffId:hid,outcome:'unsure'},{},later(3));assert.equal(u.view.handoffs[0].state,'unknown');
 const again=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(4));assert.equal(again.blocked,'reconcile_first');assert.equal(again.href,undefined);
 const yes=await agentAct(s,taskId,{action:'return',handoffId:hid,outcome:'sent'},{},later(5));
 assert.equal(yes.view.handoffs[0].state,'user_reported');assert.equal(yes.view.status,'Waiting for Gavin · you said it’s sent');
});

test('cancelling in the mail app keeps the draft and Review & send stays available',async()=>{
 const s=await user();await agentIntake(s,FACTS,{via:'text'},NOW);const {taskId}=await agentIntake(s,GAVIN,{via:'text'},later(1));
 const o=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(2));
 const n=await agentAct(s,taskId,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'not_sent'},{},later(3));
 assert.equal(n.view.handoffs[0].state,'draft_saved');assert.ok(n.view.draft.body.startsWith('Hi Gavin'));
 const re=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(4));assert.ok(re.href,'can open again');assert.equal(re.view.handoffs.length,1,'same handoff, same draft');
});

test('an agreed slot updates the same responsibility, offers a prefilled calendar change, and closes only once it’s recorded',async()=>{
 const s=await user();await agentIntake(s,FACTS,{via:'text'},NOW);const {taskId}=await agentIntake(s,GAVIN,{via:'text'},later(1));
 const o=await agentAct(s,taskId,{action:'open',route:'C',transport:'mailto'},{},later(2));await agentAct(s,taskId,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'sent'},{},later(3));
 const slot=await agentIntake(s,'Gavin says Wednesday 16 Dec at 2pm works',{via:'text'},later(60));
 assert.equal(slot.taskId,taskId);assert.equal(slot.action.label,'Review calendar change');
 let t=await task(s,taskId);assert.equal(t.status,'open','agreed is not yet recorded');
 const v=viewOf(t);assert.deepEqual(v.hold,{title:'Workload conversation with Gavin',start:'2026-12-16T14:00',end:null,all_day:false,location:null});
 const cal=await agentAct(s,taskId,{action:'open',route:'CAL',transport:'ics'},{},later(61));
 const done=await agentAct(s,taskId,{action:'return',handoffId:cal.view.handoffs.find(h=>h.route==='CAL').id,outcome:'saved'},{},later(62));
 assert.match(done.message,/Done/);t=await task(s,taskId);assert.equal(t.status,'done');assert.equal(t.agent.milestone,'recorded');
});

test('a weekday that doesn’t match the date is one question, never a silent guess',async()=>{
 const s=await user();await agentIntake(s,FACTS,{via:'text'},NOW);const {taskId}=await agentIntake(s,GAVIN,{via:'text'},later(1));
 const r=await agentIntake(s,'Gavin says Tuesday 16 Dec at 2pm works',{via:'text'},later(60));
 assert.match(r.question.text,/^16 Dec is a Wednesday\./);assert.equal((await task(s,taskId)).agent.slot,null);
 const a=await agentIntake(s,'yes',{via:'text'},later(61));assert.equal(a.action.label,'Review calendar change');assert.equal((await task(s,taskId)).agent.slot.date,'2026-12-16');
});

test('Outlook send that times out is reconciled against Sent Items before any retry (GraphMailer with a local stand-in)',async()=>{
 const sentItems=[];let sends=0;const prop=(m)=>m.singleValueExtendedProperties?.[0]?.value;
 const f=async(url,init={})=>{const u=new URL(url);const m=init.method||'GET';
  if(u.pathname.endsWith('/sentitems/messages')){const key=/ep\/value eq '([^']+)'/.exec(decodeURIComponent(u.search))[1];const hit=sentItems.find(x=>x.key===key);return new Response(JSON.stringify({value:hit?[{id:hit.id}]:[]}),{status:200});}
  if(u.pathname==='/v1.0/me/messages'&&m==='POST'){const j=JSON.parse(init.body);return new Response(JSON.stringify({id:'draft-'+prop(j)}),{status:201});}
  if(/\/send$/.test(u.pathname)){sends++;const key=u.pathname.split('/').at(-2).replace('draft-','');sentItems.push({id:'sent-'+key,key});if(sends===1)throw new Error('timeout');return new Response(null,{status:202});}
  return new Response('{}',{status:404});};
 const g=new GraphMailer('https://graph.test/v1.0',async()=>'tok',f);
 const first=await g.send({to:'gavin@uni.example',subject:'S',body:'B'},'k1');assert.equal(first.state,'unknown','a timeout is not a failure: it may have gone');
 const retry=await g.send({to:'gavin@uni.example',subject:'S',body:'B'},'k1');assert.equal(retry.state,'provider_confirmed');assert.equal(sends,1,'found in Sent Items: not sent again');
 const none=await g.send({to:'',subject:'S',body:'B'},'k2');assert.equal(none.state,'failed');
});

test('handoff rules: return alone proves nothing; reported can only become confirmed; a known send blocks another',()=>{
 assert.equal(canMove('opened','provider_confirmed'),true);assert.equal(canMove('provider_confirmed','opened'),false);assert.equal(canMove('user_reported','provider_confirmed'),true);
 assert.equal(duplicateGuard({handoffs:[{route:'Y',state:'unknown'}]},'Y').reason,'reconcile_first');
});

test('swim pickup from an undated notice: the gym change shows straight away; the calendar edit waits for the date',async()=>{
 const s=await user();
 const r=await agentIntake(s,'Swimming training this afternoon has moved to the gym. Bronze finishes 4:15pm, Silver finishes 4:30pm.',{via:'text'},NOW);
 assert.match(r.say,/^Swimming pickup has moved to the gym\. Bronze finishes 16:15, Silver finishes 16:30\./,'surfaced immediately, both times kept apart');
 assert.equal(r.action,null,'no calendar edit offered on an unverified date');assert.match(r.question.text,/^Is that for today, Tuesday 24 Nov\?/);
 let t=await task(s,r.taskId);let v=viewOf(t);assert.equal(v.hold,null);assert.match(v.status,/on hold until the date is checked/);
 const a=await agentIntake(s,'yes',{via:'text'},later(2));assert.equal(a.action.label,'Review calendar change');assert.match(a.say,/just Tuesday’s pickup, not the whole series/);
 t=await task(s,r.taskId);v=viewOf(t);assert.deepEqual(v.hold,{title:'Swimming pickup at the gym',start:'2026-11-24T16:15',end:null,all_day:false,location:'gym'});
 const cal=await agentAct(s,r.taskId,{action:'open',route:'CAL',transport:'ics'},{},later(3));
 const saved=await agentAct(s,r.taskId,{action:'return',handoffId:cal.view.handoffs[0].id,outcome:'saved'},{},later(4));
 assert.equal(saved.view.status,'In your calendar');assert.equal(saved.view.next.label,'Open directions','a map is planning, not proof of pickup');
});

test('swim pickup: "not sure" keeps the change and never edits the calendar',async()=>{
 const s=await user();const r=await agentIntake(s,'Swimming has moved to the gym this afternoon.',{via:'text'},NOW);
 const a=await agentIntake(s,'not sure',{via:'text'},later(1));assert.match(a.say,/won’t touch your calendar/);
 assert.equal(viewOf(await task(s,r.taskId)).hold,null);
});

test('concert kit: one list with the destination; already-there items are confirmed; research names only the item; ordered ≠ received ≠ at Dad’s',async()=>{
 const s=await user();
 const r=await agentIntake(s,'For the performance we need the red scrunchie and black shoes at her dad’s by Thursday night.',{via:'text'},NOW);
 assert.equal(r.routed.groups[0].title,'Performance kit');assert.deepEqual(r.routed.groups[0].added.map(a=>a.title),['Red scrunchie','Black shoes']);
 const [scr,shoes]=r.routed.groups[0].added;
 const sh=await agentAct(s,shoes.id,{action:'locate',where:'there'},{},later(1));assert.equal(sh.view.status,'At her dad’s');
 let asked=null;const researcher=async(q)=>{asked=q;return {finding:{question:q,answer:'Kmart red scrunchie 3-pack, $4, in stock for click & collect today (checked 24 Nov).',subject:'',date:null,dateLabel:null,sources:[{title:'Kmart scrunchies',url:'https://www.kmart.com.au/product/scrunchie'}]},usage:null,searches:1,model:'stand-in'};};
 const need=await agentAct(s,scr.id,{action:'locate',where:'need'},{researcher},later(2));
 assert.match(asked,/red scrunchie/i);assert.doesNotMatch(asked,/dad|sarah/i,'no personal details in the public search');
 assert.equal(need.view.next.label,'Review basket');assert.equal(need.view.basket.links[0].url,'https://www.kmart.com.au/product/scrunchie');assert.equal(need.view.basket.checked,true);
 const o=await agentAct(s,scr.id,{action:'open',route:'S',transport:'web'},{},later(3));assert.equal(o.view.status,'Basket opened · not ordered yet','a basket opened is still pending');
 const ord=await agentAct(s,scr.id,{action:'return',handoffId:o.view.handoffs.at(-1).id,outcome:'ordered'},{},later(4));assert.equal(ord.view.status,'Ordered · not received yet');
 const got=await agentAct(s,scr.id,{action:'return',handoffId:o.view.handoffs.at(-1).id,outcome:'received'},{},later(5));assert.equal(got.view.status,'Got it · still needs to get to her dad’s','received isn’t at the right house');
 const there=await agentAct(s,scr.id,{action:'return',handoffId:o.view.handoffs.at(-1).id,outcome:'arrived'},{},later(6));assert.equal(there.view.status,'At her dad’s');
});

test('concert kit with web lookup off: a search page instead, labelled as not checked',async()=>{
 const s=await user();const r=await agentIntake(s,'For the concert we need blue ribbon at her dad’s by Friday.',{via:'text'},NOW);
 const v=await agentAct(s,r.routed.groups[0].added[0].id,{action:'locate',where:'need'},{},later(1));
 assert.equal(v.view.basket.checked,false);assert.match(v.view.basket.links[0].url,/google\.com\/search\?tbm=shop&q=Blue%20ribbon/);
});

test('private GP agenda: saved privately in her words; a follow-up joins it; sharing sends only what she picked',async()=>{
 const s=await user();
 const r=await agentIntake(s,'GP tomorrow: ask about sleep and the headaches.',{via:'text'},NOW);
 assert.equal(r.routed.groups[0].title,'Questions for my GP');assert.deepEqual(r.routed.groups[0].added.map(a=>a.title),['Sleep','Headaches']);assert.match(r.say,/privately/);
 const f=await agentIntake(s,'The GP also needs to know about fatigue.',{via:'text'},later(1));
 assert.equal(f.routed.groups[0].created,false,'same private list');assert.equal(f.routed.groups[0].listId,r.routed.groups[0].listId);
 const [sleep,head]=r.routed.groups[0].added;const fat=f.routed.groups[0].added[0];
 assert.equal(viewOf(await task(s,sleep.id)).status,'Saved privately');
 const sh=await agentAct(s,sleep.id,{action:'share',taskIds:[sleep.id,fat.id]},{},later(2));
 assert.equal(sh.message,'• Sleep\n• Fatigue');assert.doesNotMatch(sh.message,/Headaches/,'only the selected questions');
 const d=await agentAct(s,sleep.id,{action:'return',handoffId:sh.view.handoffs[0].id,outcome:'not_sent'},{},later(3));
 assert.equal(d.view.handoffs[0].state,'user_cancelled');assert.ok(await task(s,head.id),'dismissing keeps the agenda');
 assert.ok(!(await task(s,sleep.id)).sharedOut,'never shared with the household');
});

test('payment timeout: the result is reconciled before any second payment; her report is kept apart from bank evidence',async()=>{
 const s=await user();const {ensureAgent}=await import('../lib/bear/agent/service.ts');
 const {unload}=await import('../lib/bear/board/service.ts');
 const r=await unload(s,null,{text:'Pay the electricity bill by Friday',via:'text'},NOW);let t=await task(s,r.added[0].id);
 const {detailView}=await import('../lib/bear/rre/service.ts');await detailView(s,t.id,NOW);t=await task(s,t.id);
 t=await ensureAgent(s,t,NOW);assert.equal(viewOf(t).next.label,'Review payment');
 const o=await agentAct(s,t.id,{action:'open',route:'Y',transport:'web'},{},later(1));
 const u=await agentAct(s,t.id,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'unsure'},{},later(2));assert.match(u.view.status,/check your bank before paying again/);
 const again=await agentAct(s,t.id,{action:'open',route:'Y',transport:'web'},{},later(3));assert.equal(again.blocked,'reconcile_first');assert.equal(again.view.handoffs.length,1,'no second payment started');
 const paid=await agentAct(s,t.id,{action:'return',handoffId:o.view.handoffs[0].id,outcome:'paid',reference:'BPAY 88231'},{},later(4));
 assert.equal(paid.view.status,'You said it’s paid (reference BPAY 88231) · Bear hasn’t seen your bank');assert.equal(paid.view.handoffs[0].state,'user_reported');
 assert.equal((await task(s,t.id)).status,'open','a closed banking app never marks it paid by itself');
});

test('opt-out-only notice: "No action needed", nothing created',async()=>{
 const s=await user();const before=(await s.list('tasks')).length;
 const r=await agentIntake(s,'Swimming carnival: students take part automatically. Opt-out only: reply by 17 Nov if you do not want your child to participate.',{via:'text'},NOW);
 assert.match(r.say,/^No action needed\./);assert.equal((await s.list('tasks')).length,before);assert.equal((await s.list('captures')).length,1,'the notice is kept');
});

test('everything else is untouched: lists, ordinary tasks and older tasks without agent state',async()=>{
 const s=await user();
 for(const t of ['Milk, eggs, bread','Call the dentist','Return the library books','Book Leo’s haircut'])assert.equal(await agentIntake(s,t,{via:'text'},NOW),null,t);
 const {unload}=await import('../lib/bear/board/service.ts');const r=await unload(s,null,{text:'Call the dentist',via:'text'},NOW);
 assert.equal(viewOf(await task(s,r.added[0].id)),null,'an older-style task has no agent card');
});

test('with Bear\'s own agent work off (the default), a reschedule is saved as a job and nothing is drafted until she asks',async()=>{
 const was=process.env.BEAR_AGENT_AUTO;delete process.env.BEAR_AGENT_AUTO;
 try{
  const {agentIntake}=await import('../lib/bear/agent/service.ts');
  const {person,NOW}=await import('../scripts/relief-benchmark.mjs');
  const s=await person();
  assert.equal(await agentIntake(s,'I need to reschedule my meeting with Gavin',{via:'text'},NOW),null,'Drop Bear saves it as a job');
  const r=await agentIntake(s,'Gavin is my manager',{via:'text'},NOW);
  assert.match(r?.say||'',/Gavin is your manager/,'facts are still kept');
 }finally{if(was===undefined)delete process.env.BEAR_AGENT_AUTO;else process.env.BEAR_AGENT_AUTO=was;}
});
