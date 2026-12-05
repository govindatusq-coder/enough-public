// Bear gets things ready before she's reminded, looks details up where that helps, and says plainly what it couldn't confirm.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {prepareAhead,dueForPrep} from '../lib/bear/services/prepare-ahead.ts';
import {stamp} from '../lib/bear/store/store.ts';

const NOW=new Date('2026-12-05T10:00:00+11:00');
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const add=(s,o)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o}));
const found=(answer)=>async()=>({finding:{answer,subject:'x',date:null,sources:[{title:'Swim school fees',url:'https://example.org/fees'}]},usage:null,searches:1,model:'m'});
const nothing=async()=>({finding:null,usage:null,searches:1,model:'m'});

test('what gets prepared: due in the next three days, or reminded about soon; never examples, flexible things, or what someone else has', ()=>{
 const t=(o)=>({id:crypto.randomUUID(),status:'open',isDemo:false,title:'x',dueAt:null,...o});
 const list=[t({id:'soon',dueAt:'2026-12-07'}),t({id:'later',dueAt:'2026-12-20'}),t({id:'past',dueAt:'2026-12-01'}),t({id:'demo',dueAt:'2026-12-07',isDemo:true}),
  t({id:'flex',dueAt:'2026-12-07',timing:'flexible'}),t({id:'agent',dueAt:'2026-12-07',agent:{}}),t({id:'given',dueAt:'2026-12-07',delegation:{status:'SENT'}}),
  t({id:'rem',dueAt:'2026-12-20',remind:{on:true,at:'2026-12-06T19:30:00+11:00'}}),t({id:'done',dueAt:'2026-12-07',rre:{execution:{state:'ready_for_review',prepared:{}}}})];
 assert.deepEqual(dueForPrep(list,'2026-12-05',NOW).map(x=>x.id),['soon','rem']);
 assert.deepEqual(dueForPrep(list,'2026-12-05',NOW,{soon:'2026-12-05'}).map(x=>x.id),['rem'],'once a day');
});

test('Bear does its part ahead of time, and the result is ready for her to check', async()=>{
 const s=await person();const a=await add(s,{title:'Pay the swim school fees',dueAt:'2026-12-07'});
 const r=await prepareAhead(s,{provider:null,researcher:null},NOW);
 assert.deepEqual(r.prepared,[a.id]);
 const t=await s.get('tasks',a.id);assert.ok(t.rre.execution.prepared,'prepared');assert.equal(t.rre.execution.state,'ready_for_review');
 assert.deepEqual((await prepareAhead(s,{provider:null,researcher:null},NOW)).prepared,[],'never twice');
});

test('looked up online: shown with where it came from, and honest that it isn’t confirmed', async()=>{
 const s=await person();const a=await add(s,{title:'Pay Bayside Council rates',dueAt:'2026-12-07'});
 const r=await prepareAhead(s,{provider:null,researcher:found('The second instalment is due 10 December.')},NOW);assert.equal(r.lookedUp,1);
 const p=(await s.get('tasks',a.id)).rre.execution.prepared;
 assert.ok(p.lines.includes('Found online: The second instalment is due 10 December.'));
 assert.ok(p.links.some(l=>l.url==='https://example.org/fees'&&l.label==='Check: Swim school fees'));
 assert.match(p.note,/^Bear found this online but couldn’t confirm it’s the right one for you, so check the link before you rely on it\./);
});

test('nothing found: says what it couldn’t confirm, and that she should check', async()=>{
 const s=await person();const a=await add(s,{title:'Pay Bayside Council rates',dueAt:'2026-12-07'});
 await prepareAhead(s,{provider:null,researcher:nothing},NOW);
 assert.match((await s.get('tasks',a.id)).rre.execution.prepared.note,/^I couldn’t confirm the amount and due date online, so check before you pay\./);
});

test('only looked up when it names something the web can know; never private things; two a day at most', async()=>{
 let asked=0;const count=async()=>{asked++;return {finding:null,usage:null,searches:1,model:'m'};};
 for(const title of ['Pay the swim school fees','Pay the psychologist invoice','Submit the vacation care enrolment form']){
  const s=await person();await add(s,{title,dueAt:'2026-12-07'});await prepareAhead(s,{provider:null,researcher:count},NOW);}
 assert.equal(asked,0,'which swim school? and private things never go to the web');
 const s2=await person();for(const [i,d] of ['2026-12-06','2026-12-07','2026-12-08'].entries())await add(s2,{title:['Pay Bayside Council rates','Pay the Sydney Water bill','Renew the Medicare card form'][i],dueAt:d});
 await prepareAhead(s2,{provider:null,researcher:count},NOW);
 assert.equal(asked,2,'two lookups a day at most');
});

test('private titles stay private', async()=>{
 const {isSensitive}=await import('../lib/bear/places/errands.ts');
 for(const t of ['Pay the psychologist invoice','Book counselling','Physio and therapy session','Pregnancy scan'])assert.ok(isSensitive(t),t);
 assert.ok(!isSensitive('Pay the council rates'));
});
