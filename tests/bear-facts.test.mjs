// Load types in Drop Bear: things she wants remembered are kept as facts (not to-dos) and answered when she asks,
// and every job is marked with the kind of load it is. Sentences here are our own, not from the blind sets.
import test from 'node:test';
import assert from 'node:assert/strict';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {factIn,askedFact,answerFrom,keepFact,factName} from '../lib/bear/understand/facts.ts';
import {loadOf} from '../lib/bear/understand/load-type.ts';
import {person,NOW} from '../scripts/relief-benchmark.mjs';

async function drop(text,s){s=s||await person();const r=await dropBear(s,null,{text,via:'text'},{},NOW);return {r,s,open:await openTasks(s)};}
const said=o=>`${o.r.agent?.say||''} ${o.r.note||''}`;

test('a stated fact is picked up with who it belongs to',()=>{
 assert.deepEqual(factIn("Ava's shoe size is 3"),{subject:'Ava',key:'shoe_size',label:'shoe size',value:'3'});
 assert.deepEqual(factIn('email for the Rebels is info@rebels.example'),{subject:'Rebels',key:'email',label:'email',value:'info@rebels.example'});
 assert.equal(factIn('remember that the plumbers number is 0412 345 678')?.value,'0412 345 678');
 assert.equal(factIn('my number is 0400 111 222')?.subject,null);
});

test('times, hedges, jobs and bare numbers are not facts',()=>{
 for(const t of ['dentist is the 14th i think, or the 15th','the dentist is on Tuesday','rego is due Friday',
  'number is 5','I need the email for the school','the email is send it to Tom','shoe size is probably 3'])
  assert.equal(factIn(t),null,t);
 assert.equal(factIn("Ava's birthday is 14th March")?.value,'14th March');
});

test('questions about kept things are recognised',()=>{
 assert.deepEqual(askedFact("What's the Rebels email?"),{subject:'Rebels',key:'email',label:'email'});
 assert.deepEqual(askedFact('Who is Ava’s teacher?'),{subject:'Ava',key:'teacher',label:'teacher'});
 assert.equal(askedFact('whats the plumbers number')?.subject,'plumber');
 assert.equal(askedFact("Ava's shoe size")===null,true,'needs a question mark when it has no question word');
});

test('answers come only from what she kept, never a guess between two',()=>{
 const now=new Date('2026-12-01T00:00:00Z');
 let facts=keepFact([],{subject:'Ava',key:'shoe_size',label:'shoe size',value:'3'},now);
 facts=keepFact(facts,{subject:'Tom',key:'shoe_size',label:'shoe size',value:'5'},now);
 assert.equal(answerFrom(facts,{subject:'Tom',key:'shoe_size',label:'shoe size'})?.value,'5');
 assert.equal(answerFrom(facts,{subject:null,key:'shoe_size',label:'shoe size'}),null);
 facts=keepFact(facts,{subject:'Ava',key:'shoe_size',label:'shoe size',value:'4'},new Date('2026-12-05T00:00:00Z'));
 assert.equal(facts.filter(f=>f.subject==='Ava').length,1);
 assert.equal(answerFrom(facts,{subject:'Ava',key:'size',label:'size'})?.value,'4');
 assert.equal(answerFrom([{...facts[0],system:'school'}],{subject:'Tom',key:'shoe_size',label:'shoe size'}),null,'system facts are not hers');
 assert.equal(factName('Ava','shoe size'),'Ava’s shoe size');
 assert.equal(factName('plumber','number'),'the plumber’s number');
 assert.equal(factName(null,'number'),'your number');
});

test('Drop Bear keeps a fact instead of adding a job, then answers it',async()=>{
 const a=await drop('Rebels netball email is info@rebels.example');
 assert.deepEqual(a.open.map(t=>t.title),[]);
 assert.match(said(a),/Kept: Rebels netball email is info@rebels\.example/);
 const b=await drop("What's the Rebels email?",a.s);
 assert.deepEqual(b.open.map(t=>t.title),[]);
 assert.match(said(b),/info@rebels\.example/);
 const c=await drop("Who is Ava's teacher?",a.s);
 assert.match(said(c),/doesn’t have Ava’s teacher saved yet/);
});

test('a fact at the front of a dump is kept and the jobs after it still go on the list',async()=>{
 const o=await drop("Ava's shoe size is 3, buy milk and book the dentist");
 const titles=o.open.map(t=>t.title);
 assert.ok(titles.includes('Buy milk')&&titles.includes('Book the dentist'),titles.join(' | '));
 assert.ok(!titles.some(t=>/shoe size/i.test(t)),titles.join(' | '));
 const q=await drop("What's Ava's shoe size?",o.s);
 assert.match(said(q),/is 3/);
});

test('each job is marked with its kind of load',()=>{
 const today='2026-12-10';
 assert.equal(loadOf({title:'Call the school',dueAt:null},today),'reactive');
 assert.equal(loadOf({title:'Put the bins out every Tuesday',dueAt:null},today),'recurring');
 assert.equal(loadOf({title:'Book the vet',dueAt:'2026-12-20'},today),'anticipatory');
 assert.equal(loadOf({title:'Pay the water bill',dueAt:'2026-12-12'},today),'reactive');
 assert.equal(loadOf({title:'Pick up Ava',dueAt:null,delegation:{to:'Sam'}},today),'coordinative');
 assert.equal(loadOf({title:'Swimming',dueAt:null,repeat:{every:'week'}},today),'recurring');
});

test('dropped jobs carry their load type',async()=>{
 const o=await drop('call the school');
 assert.ok(o.open.length>=1);
 assert.equal(o.open[0].understood?.load,'reactive');
});
