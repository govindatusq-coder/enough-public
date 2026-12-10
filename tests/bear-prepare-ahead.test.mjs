// Bear gets things ready before she's reminded: only something specific (a message ready to send), never filler. Web lookups
// happen for every entry in research (tests/bear-research.test.mjs), not here.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {prepareAhead,dueForPrep} from '../lib/bear/services/prepare-ahead.ts';
import {stamp} from '../lib/bear/store/store.ts';

const NOW=new Date('2026-12-05T10:00:00+11:00');
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const add=(s,o)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o}));

test('what gets prepared: due in the next three days, or reminded about soon; never examples, flexible things, or what someone else has', ()=>{
 const t=(o)=>({id:crypto.randomUUID(),status:'open',isDemo:false,title:'x',dueAt:null,...o});
 const list=[t({id:'soon',dueAt:'2026-12-07'}),t({id:'later',dueAt:'2026-12-20'}),t({id:'past',dueAt:'2026-12-01'}),t({id:'demo',dueAt:'2026-12-07',isDemo:true}),
  t({id:'flex',dueAt:'2026-12-07',timing:'flexible'}),t({id:'agent',dueAt:'2026-12-07',agent:{}}),t({id:'given',dueAt:'2026-12-07',delegation:{status:'SENT'}}),
  t({id:'rem',dueAt:'2026-12-20',remind:{on:true,at:'2026-12-06T19:30:00+11:00'}}),t({id:'done',dueAt:'2026-12-07',rre:{execution:{state:'ready_for_review',prepared:{}}}})];
 assert.deepEqual(dueForPrep(list,'2026-12-05',NOW).map(x=>x.id),['soon','rem']);
 assert.deepEqual(dueForPrep(list,'2026-12-05',NOW,{soon:'2026-12-05'}).map(x=>x.id),['rem'],'once a day');
});

test('Bear does its part ahead of time, and the result is ready for her to check', async()=>{
 const s=await person();const a=await add(s,{title:'Chase the swim school about the refund',dueAt:'2026-12-07'});
 const r=await prepareAhead(s,{provider:null,researcher:null},NOW);
 assert.deepEqual(r.prepared,[a.id]);
 const t=await s.get('tasks',a.id);assert.equal(t.rre.execution.prepared?.kind,'draft');assert.equal(t.rre.execution.state,'ready_for_review');
 assert.deepEqual((await prepareAhead(s,{provider:null,researcher:null},NOW)).prepared,[],'never twice');
});

test('nothing specific to prepare: no generic checklist, and prepare-ahead never searches the web itself', async()=>{
 let asked=0;const count=async()=>{asked++;return {finding:null,usage:null,searches:1,model:'m'};};
 const s=await person();const a=await add(s,{title:'Pay Bayside Council rates',dueAt:'2026-12-07'});
 const r=await prepareAhead(s,{provider:null,researcher:count},NOW);
 assert.deepEqual(r.prepared,[]);assert.equal(r.lookedUp,0);assert.equal(asked,0);
 assert.equal((await s.get('tasks',a.id)).rre?.execution?.prepared??null,null);
});

test('private things never go to the web', async()=>{
 const {worthResearching}=await import('../lib/bear/research/model.ts');
 for(const title of ['Pay the psychologist invoice','Book counselling','Pregnancy scan'])assert.equal(worthResearching({title,status:'open',kind:'custom'}),false,title);
 assert.equal(worthResearching({title:'Pay Bayside Council rates',status:'open',kind:'custom'}),true);
});

test('private titles stay private', async()=>{
 const {isSensitive}=await import('../lib/bear/places/errands.ts');
 for(const t of ['Pay the psychologist invoice','Book counselling','Physio and therapy session','Pregnancy scan'])assert.ok(isSensitive(t),t);
 assert.ok(!isSensitive('Pay the council rates'));
});
