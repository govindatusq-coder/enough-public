// Mental Load Relief (docs/load-bear/23-mental-load-relief.md): the spec's eight end-to-end scenarios and the safety cases
// run through the real Drop Bear path, plus the pieces on their own. Rules only: no AI, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SCENARIOS,runScenario,NOW} from '../scripts/relief-benchmark.mjs';
import {understand} from '../lib/bear/understand/read.ts';
import {alreadyDone,pastContext,providerOf,plain} from '../lib/bear/understand/history.ts';
import {assessRelief} from '../lib/bear/relief/levels.ts';

for(const sc of SCENARIOS)test(`${sc.id} ${sc.name}: “${sc.text}”`,async()=>{
 const r=await runScenario(sc);
 for(const c of r.checks)assert.ok(c.ok,`${sc.id}: ${c.name} (reply: ${r.reply})`);
 for(const l of r.levels){assert.ok(l.achieved<=l.feasible&&l.feasible<=l.target,`${sc.id}: achieved ≤ feasible ≤ target`);}
});

test('reading: hand-overs, waits, the weight of remembering and a feeling at the end of a list',()=>{
 const seg=(t,o={})=>understand(t,{children:['Lily'],partner:'Dan',...o}).segments;
 assert.deepEqual(seg('Dan should take over the bins')[0].owner,{who:'Dan',kind:'transfer'});
 assert.equal(seg('Can Dan take on the school run from now on')[0].text,'Hand school run over to Dan');
 assert.equal(seg('I want Lily to take over feeding the dog')[0].owner?.kind??null,null,'a child is never given a whole job this way');
 assert.equal(seg('haven’t heard back from the school about camp')[0].mode,'update');
 assert.equal(seg('still haven’t received the bond')[0].text,'Chase the bond');
 assert.equal(seg('still haven’t got the milk')[0].mode,'task');
 assert.equal(seg('I need to remember everything for camp')[0].mode,'task','a job about remembering is still a job');
 assert.equal(seg('nobody else remembers anything in this house, it’s all in my head')[0].mode,'note');
 const mixed=seg('call the plumber and I’m so tired');
 assert.deepEqual(mixed.map(s=>s.mode),['task','note']);assert.equal(mixed[0].text.toLowerCase(),'call the plumber');
});

const done=(title,days,extra={})=>({task:{id:crypto.randomUUID(),title,notes:null,status:'done',...extra},at:new Date(NOW.getTime()-days*864e5).toISOString()});
test('elimination only holds back a recent, exact, one-off job',()=>{
 assert.ok(alreadyDone('Pay the excursion fee',[done('Pay the excursion fee',2)],NOW));
 assert.ok(alreadyDone('need to pay the excursion fee',[done('Pay the excursion fee',2)],NOW));
 assert.equal(alreadyDone('Pay the excursion fee',[done('Pay the excursion fee',30)],NOW),null,'too long ago');
 assert.equal(alreadyDone('Pay another excursion fee',[done('Pay the excursion fee',2)],NOW),null,'she said it is a new one');
 assert.equal(alreadyDone('Pay the rent',[done('Pay the rent',5)],NOW),null,'recurring');
 assert.equal(alreadyDone('Pay the swimming fee',[done('Pay the swimming fee',5,{repeat:{every:'week'}})],NOW),null,'set to repeat');
 assert.equal(alreadyDone('Milk',[done('Milk',1)],NOW),null,'shopping');
 assert.equal(alreadyDone('Pay the excursion fee',[done('Pay the excursion fee',2),done('Pay the excursion fee',4)],NOW),null,'never a guess between two');
 assert.equal(plain('I still need to pay the fee today'),'pay the fee');
});

test('context: the last time is found for the same kind of thing and the same person',()=>{
 const hist=[done('Take the dog to the vet',40),done("Book Lily's dentist check-up with Dr Patel at Smile Dental",180),done("Book Sophie's check-up with Dr Wong",20)];
 const lily=pastContext('Book Lily in for another check-up',hist,['Lily','Sophie']);
 assert.equal(lily?.provider,'Dr Patel at Smile Dental');
 assert.equal(pastContext('Book Sophie in for a check-up',hist,['Lily','Sophie'])?.provider,'Dr Wong');
 assert.equal(pastContext('Buy milk',hist,['Lily']),null,'not a booking');
 assert.equal(pastContext('Book a haircut',hist,['Lily']),null,'nothing like it before');
 assert.equal(providerOf('Car service at Bob’s Motors'),'Bob’s Motors');
 assert.equal(providerOf('Dentist on Monday'),null);
});

test('the ladder: a hand-over is never counted before a yes, and nothing above feasible is ever claimed',()=>{
 const base={id:'t',title:'Hand school lunches over to Dan',status:'open',listId:'l1',dueAt:null,understood:{schema:'lbuit-1',labels:[],condition:null,owner:{who:'Dan',kind:'transfer'},unsureDate:false,tentative:false}};
 const asked=assessRelief(base,{handover:'asked'});
 assert.equal(asked.target,4);assert.equal(asked.achieved,2);assert.match(asked.remaining[0],/Wait for Dan to say yes/);
 assert.match(assessRelief(base).remaining[0],/Ask Dan/,'not sent yet: asking him is what’s left');
 assert.equal(assessRelief(base,{handover:'accepted'}).achieved,4);
 assert.equal(assessRelief(base,{handover:'declined'}).feasible,3);
 const booking={id:'b',title:'Book the car in for a service',status:'open',listId:'l1',dueAt:null,rre:{kind:'appointment',outcome:'The appointment is booked',pathways:[{id:'phone',steps:[{id:'call',text:'Ring the mechanic',who:'you',kind:'act'}]}],selected:'phone',stepIndex:0,execution:{state:'completed',prepared:{kind:'call'},log:[],key:null},deadlines:{}}};
 const a=assessRelief(booking,{});
 assert.equal(a.feasible,3,'no booking integration, so preparing is the most Bear can do');assert.equal(a.achieved,3,'never "done for you" without the integration');
 assert.ok(a.limits.some(l=>l.action==='book_appointment'));assert.deepEqual(a.remaining,['Ring the mechanic']);
 assert.deepEqual(assessRelief(null,{eliminated:true}).achieved,6);
});

test('the reply card says “Done” only when Bear made or changed something',async()=>{
 const {person}=await import('../scripts/relief-benchmark.mjs');
 const {dropBear}=await import('../lib/bear/understand/drop.ts');
 const {addOne}=await import('../lib/bear/board/service.ts');
 const s=await person();const drop=t=>dropBear(s,null,{text:t,via:'text'},{},NOW);
 assert.equal((await drop('I’m so tired of being the one who has to remember everything')).agent.heading,null);
 assert.equal((await drop('wait')).agent.heading,null);
 assert.equal((await drop('I don’t want to be here anymore')).agent.heading,null);
 await addOne(s,{title:'Pay the electricity bill'},NOW);
 assert.equal((await drop('paid the electricity bill')).agent.heading,'Done');
});

test('prepare on drop: only something specific is ready straight away (a message to send); no generic call notes; off switch works',async()=>{
 const {person}=await import('../scripts/relief-benchmark.mjs');
 const {dropBear}=await import('../lib/bear/understand/drop.ts');
 const {afterDrop,PREPARE_ON_DROP_MAX}=await import('../lib/bear/rre/service.ts');
 const {openTasks}=await import('../lib/bear/board/service.ts');
 const run=async(text,env={})=>{const s=await person();const r=await dropBear(s,null,{text,via:'text'},{},NOW);const tip=await afterDrop(s,r.afterIds,NOW,env);return {tip,open:await openTasks(s)};};
 const chase=await run('Chase the plumber about the quote');
 assert.equal(chase.open[0].rre.execution.prepared.kind,'draft');assert.equal(chase.open[0].rre.execution.state,'ready_for_review');
 assert.equal(chase.tip.ready,true);assert.match(chase.tip.text,/Nothing has been sent or booked/);
 const off=await run('Chase the plumber about the quote',{BEAR_PREPARE_ON_DROP:'off'});
 assert.equal(off.open[0].rre.execution.prepared,null);assert.equal(off.tip,null);
 // A booking, a form, a bill Bear hasn't seen: no generic call notes or checklist, so nothing is "ready".
 for(const t of ['Book the car in for a service','Fill in the camp form','Pay the water bill','Call Mum','Buy a new kettle','Organise Christmas presents for the kids']){
  const r=await run(t);assert.equal(r.open[0].rre.execution.prepared,null,`${t}: nothing generic prepared`);assert.ok(!r.tip?.ready,t);}
 const many=await run('Chase the plumber\nFollow up with the school about camp\nChase the builder about the deck\nFollow up with the bank about the card\nChase the council about the bins\nFollow up with the dentist about the bill\nChase the electrician');
 assert.ok(many.open.filter(t=>t.rre?.execution?.prepared).length<=PREPARE_ON_DROP_MAX,'a big dump prepares at most five');
});

test('“Get the tap fixed” is a job to book, not something already done',async()=>{
 const seg=understand('Get the tap fixed').segments[0];assert.equal(seg.mode,'task');
 assert.equal(understand('get it fixed').segments[0].mode,'task');
 assert.equal(understand('tap fixed').segments[0].mode,'complete');
 const {kindOf}=await import('../lib/bear/rre/model.ts');
 assert.equal(kindOf('Get the car serviced','',null),'appointment');assert.equal(kindOf('Get my hair cut','',null),'appointment');assert.equal(kindOf('Get milk','',null),'acquire');
});
