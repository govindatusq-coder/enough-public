// Lighten Load's four groups: each job in one group only, a wait first, then what Bear has ready, then what's due, then what
// someone else could take. Built from what Bear already knows; nothing is sent.
import test from 'node:test';
import assert from 'node:assert/strict';
import {groupOf,groupLoad} from '../lib/bear/rre/load-groups.ts';
import {loadGroups} from '../lib/bear/rre/load-groups.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

const item=(o={})=>({id:o.id||'t1',title:o.title||'A job',category:'x',categoryBy:'bear',domain:'Me',when:o.when??null,dot:'green',status:o.status||'ready',statusLabel:o.statusLabel||'Ready',reason:o.reason??null,minutes:null,rank:0,createdAt:o.at||'2026-12-01T00:00:00Z'});
const task=(o={})=>({id:o.id||'t1',title:'A job',status:'open',...o});
const email={email:{to:null,subject:'Hi',body:'Hello'},sms:null,calendar_hold:null,shopping_list:null,steps:null};

test('a wait wins: nothing for her to do until they come back',()=>{
 assert.equal(groupOf(item({status:'waiting',reason:'Needed today'}),task())?.key,'waiting');
 assert.deepEqual(groupOf(item(),task({understood:{condition:'the school replies'},readiness:'waiting'})),{key:'waiting',line:'Waiting for: the school replies',who:null});
 assert.equal(groupOf(item(),task({delegation:{id:'d',to:'Sam',status:'SENT',at:''}}))?.line,'Asked Sam');
 assert.equal(groupOf(item(),task({delegation:{id:'d',to:'Sam',status:'DRAFT',at:''}})),null,'a draft that was never sent is not a wait');
 assert.equal(groupOf(item(),task({sharedOut:{shareId:'s',mode:'action',to:'Jo',status:'declined'}})),null,'a no is not a wait');
});

test('ready: Bear has done its part; due: past, today or tomorrow; hand it off: someone else could',()=>{
 assert.equal(groupOf(item({status:'awaiting_approval'}),task())?.key,'ready');
 // Only real work she can see on the job's page: AI steps or an email read off a notice that Bear never put on the page don't count.
 assert.equal(groupOf(item({reason:'Needed today'}),task({prepared:{actionType:'email',member:null,work:'',blocker:null,confidence:1,payload:email}}))?.key,'due');
 assert.equal(groupOf(item(),task({prepared:{actionType:'other',member:null,work:'',blocker:null,confidence:1,payload:{...email,email:null,steps:['Check the pantry','Write a list']}}})),null);
 const real={rre:{execution:{prepared:{kind:'draft',title:'Bear drafted this email from the notice',lines:[],links:[],draft:{to:'office@school.edu.au',subject:'Excursion form',body:'Hi, attached is the signed form for Ava.'}}}}};
 assert.equal(groupOf(item({reason:'Needed today'}),task(real))?.key,'ready');
 assert.equal(groupOf(item(),task({rre:{execution:{prepared:{kind:'note',title:'Where to sign up',lines:[],links:[]}}}})),null,'a search that found nothing is not ready');
 assert.equal(groupOf(item(),task({rre:{execution:{prepared:{kind:'note',title:'Where to sign up',lines:[],links:[{label:'Club',url:'https://club.example'}]}}}}))?.key,'ready');
 assert.equal(groupOf(item(),task({rre:{execution:{prepared:{kind:'steps',title:'Small steps to start',lines:['a'],links:[]}}}})),null,'ideas to start are not work done');
 assert.equal(groupOf(item({reason:'Needed tomorrow'}),task())?.key,'due');
 assert.equal(groupOf(item({reason:'Coming up'}),task()),null,'coming up later is not due now');
 assert.deepEqual(groupOf(item(),task({understood:{owner:{who:'Sam',kind:'proposed'}}})),{key:'handoff',line:'Sam could take this',who:'Sam'});
 assert.equal(groupOf(item(),task({understood:{owner:{who:'Ava',kind:'child'}}})),null,'a child’s own job is not handed off');
 assert.equal(groupOf(item(),task({understood:{load:'coordinative'}}))?.line,'Someone else could do this');
 assert.equal(groupOf(item({status:'completed',reason:'Needed today'}),task()),null);
 const handOn={rre:{execution:{prepared:{title:'A message to hand it on'}}}};
 assert.equal(groupOf(item({status:'awaiting_approval'}),task(handOn)),null,'a generic hand-on message is not work for her to check');
 assert.equal(groupOf(item({status:'awaiting_approval',reason:'Needed today'}),task(handOn))?.key,'due');
 assert.equal(groupOf(item({status:'awaiting_approval'}),task({...handOn,understood:{owner:{who:'Sam',kind:'proposed'}}}))?.line,'Sam could take this. Bear has the message ready');
});

test('groups come in order, each job once, empty groups left out, due soonest first',()=>{
 const items=[item({id:'a',reason:'Needed tomorrow',when:'2026-12-10'}),item({id:'b',reason:'Past its date',when:'2026-12-01'}),item({id:'c',status:'waiting'}),item({id:'a',reason:'Needed tomorrow'})];
 const g=groupLoad(items,new Map());
 assert.deepEqual(g.map(x=>x.key),['due','waiting']);
 assert.deepEqual(g[0].items.map(i=>i.id),['b','a']);
 assert.equal(g[0].count,2);
});

test('from real drops: due, hand it off and still waiting',async()=>{
 const s=await person();
 for(const text of ['pay the water bill today','Sam could take the bins out','once the school replies about camp, book the bus'])await dropBear(s,null,{text,via:'text'},{},NOW);
 const g=Object.fromEntries((await loadGroups(s,NOW)).map(x=>[x.key,x]));
 assert.ok(g.due?.items.some(i=>/water bill/i.test(i.title)),JSON.stringify(g.due));
 assert.ok(g.handoff?.items.some(i=>/bins/i.test(i.title)&&i.who==='Sam'),JSON.stringify(g.handoff));
 assert.ok(g.waiting?.items.some(i=>/bus/i.test(i.title)),JSON.stringify(g.waiting));
});

test('Ready for you: Bear’s draft can be dismissed, and Bear doesn’t make it again by itself',async()=>{
 const {MemoryBackend}=await import('../lib/bear/store/memory.ts');const {ensureProfile:ep}=await import('../lib/bear/services/profile.ts');
 const {reportPrepared,detailView}=await import('../lib/bear/rre/service.ts');const {dueForPrep}=await import('../lib/bear/services/prepare-ahead.ts');
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const p0=await ep(s);await s.update('profiles',p0.id,{aiConsent:{on:true,at:'2026-12-01T00:00:00.000Z'}});
 const now=new Date('2026-12-14T09:00:00+10:00');const at=now.toISOString();
 await dropBear(s,null,{text:'Follow up with Kirsten re: contract by Tuesday',via:'text'},{},now);
 const t0=(await s.list('tasks')).find(t=>/Kirsten/.test(t.title));await detailView(s,t0.id,now);
 const t1=await s.get('tasks',t0.id);
 const draft={to:'kirsten@example.com',subject:'Contract',body:'Hi Kirsten, following up on the contract.'};
 await s.update('tasks',t1.id,{rre:{...t1.rre,execution:{...t1.rre.execution,state:'ready_for_review',prepared:{kind:'draft',title:'A follow-up email',lines:[],links:[],note:'',at,draft}}}});
 let g=await loadGroups(s,now);const ready=g.find(x=>x.key==='ready');
 assert.equal(ready?.items[0]?.dismiss,true,JSON.stringify(g));assert.ok(ready.items[0].draft);
 await reportPrepared(s,t1.id,{action:'dismiss'},now);
 const after=await s.get('tasks',t1.id);
 assert.equal(after.rre.execution.prepared,null);assert.equal(after.rre.execution.state,'not_started');assert.ok(after.rre.execution.setAside);
 g=await loadGroups(s,now);assert.equal(g.find(x=>x.key==='ready'),undefined,'gone from Ready for you');
 assert.deepEqual(dueForPrep([after],'2026-12-14',now),[],'not made again by itself');
 assert.equal(after.status,'open','the job itself stays');
});

test('What Bear made by itself is only offered when Bear’s AI is on or she asked Bear about the job',async()=>{
 const {bearMayShow}=await import('../lib/bear/rre/plan.ts');
 const work={kind:'draft',title:'A follow-up email',lines:[],links:[],note:'',at:'2027-01-05T00:00:00.000Z',draft:{to:'k@example.com',subject:'Contract',body:'Hi Kirsten, following up on the contract.'}};
 const t=task({rre:{execution:{state:'ready_for_review',prepared:work}}});
 assert.equal(groupOf(item(),t,false),null,'AI off, not asked: not in Ready for you');
 assert.equal(groupOf(item(),t,true)?.key,'ready','AI on: offered');
 assert.equal(groupOf(item(),{...t,bearAsked:'2026-12-14T00:00:00.000Z'},false)?.key,'ready','she gave it to Bear: offered');
 assert.equal(bearMayShow({helpBrief:{at:'2026-12-14T00:00:00.000Z'}},false),true,'she answered “Bear, help me with this”');
 assert.equal(bearMayShow({},false),false);
});

test('a message Bear drafted before the rule still shows (the App Store reviewer’s sample); new ones and found notes wait',async()=>{
 const {bearMayShow}=await import('../lib/bear/rre/plan.ts');
 const at=a=>({rre:{execution:{prepared:{kind:'draft',at:a}}}});
 assert.equal(bearMayShow(at('2026-12-20T00:00:00.000Z'),false),true);
 assert.equal(bearMayShow(at('2026-12-26T00:00:00.000Z'),false),false);
 assert.equal(bearMayShow({rre:{execution:{prepared:{kind:'note',at:'2026-12-20T00:00:00.000Z'}}}},false),false);
});
