// Prepared material stays true to the job (docs/load-bear/23-mental-load-relief.md): Bear's rules-made drafts are redone,
// with the reason, when the job changes or they're old; AI gift ideas are kept and flagged; nothing of hers is touched;
// a job that becomes a different kind says what was set aside. Rules only: no AI, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {afterDrop,detailView,staleReason,contentBasis,PREPARED_STALE_DAYS} from '../lib/bear/rre/service.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {preparedOf,isPrepared} from '../lib/bear/relief/prepared.ts';

// Bear's own work shows when Bear's AI is on (lib/bear/rre/plan.ts bearMayShow).
const aiOn=async s=>{const [p]=await s.list('profiles');await s.update('profiles',p.id,{aiConsent:{on:true,at:'2026-12-01T00:00:00.000Z'}});};
async function ready(text){const s=await person();await aiOn(s);const r=await dropBear(s,null,{text,via:'text'},{},NOW);await afterDrop(s,r.afterIds,NOW);const t=(await openTasks(s))[0];return {s,t};}
const later=new Date(NOW.getTime()+864e5);

test('a new date: what Bear prepared is redone, and says why',async()=>{
 const {s,t}=await ready('Chase the school about swimming');
 assert.equal(t.rre.execution.prepared.basis,contentBasis(t,t.rre));
 await s.update('tasks',t.id,{dueAt:'2026-12-18'});
 const d=await detailView(s,t.id,later);
 assert.equal(d.prepared.updated.reason,'the date changed');
 assert.equal(d.status,(await detailView(s,t.id,later)).status,'progress kept, nothing re-asked');
 const again=await s.get('tasks',t.id);assert.ok(again.rre.execution.log.some(l=>/updated its .*: the date changed/.test(l.text)));
});
test('a booking Bear has nothing specific for: no call notes on drop',async()=>{
 const {t}=await ready('Book the car in for a service');assert.equal(t.rre?.execution?.prepared??null,null);
});

test('a new wording: redone with the new words; her own draft is never touched',async()=>{
 const {s,t}=await ready('Chase the school about swimming');
 await s.update('tasks',t.id,{title:'Chase the school about swimming lessons',progress:{draft:{to:'office@school',subject:'Swimming',body:'My words'},savedAt:NOW.toISOString()}});
 const d=await detailView(s,t.id,later);
 assert.equal(d.prepared.updated.reason,'you changed what it says');
 const after=await s.get('tasks',t.id);assert.equal(after.progress.draft.body,'My words');
});

test(`after ${PREPARED_STALE_DAYS} days rules-made drafts are refreshed once, not on every view`,async()=>{
 const {s,t}=await ready('Chase the plumber about the quote');
 const old=new Date(NOW.getTime()+(PREPARED_STALE_DAYS+1)*864e5);
 const d=await detailView(s,t.id,old);assert.equal(d.prepared.updated.reason,'it was a while ago');
 const at=(await s.get('tasks',t.id)).rre.execution.prepared.at;
 await detailView(s,t.id,new Date(old.getTime()+3600e3));assert.equal((await s.get('tasks',t.id)).rre.execution.prepared.at,at);
});

test('gift ideas are kept and flagged for a check, never silently redone',()=>{
 const p={kind:'shortlist',title:'Christmas gift shortlist',lines:['Mia: a book'],links:[],note:'',at:NOW.toISOString(),basis:'Christmas presents|2026-12-20|shortlist'};
 assert.equal(staleReason(p,{title:'Christmas presents',dueAt:'2026-12-22'},{selected:'shortlist'},NOW),'the date changed');
 assert.equal(staleReason(p,{title:'Christmas presents',dueAt:'2026-12-20'},{selected:'shortlist'},new Date(NOW.getTime()+60*864e5)),null,'age alone doesn’t make ideas wrong');
 assert.equal(staleReason({...p,basis:undefined},{title:'x',dueAt:null},{selected:'y'},NOW),null,'older records are left be');
});

test('a job that becomes a different kind: what Bear had ready is set aside with a word, never replaced by filler',async()=>{
 const {s,t}=await ready('Chase the dentist about the refund');
 assert.equal(t.rre.execution.prepared.kind,'draft');
 await s.update('tasks',t.id,{title:'Pay the dentist bill',sorted:{...(t.sorted||{}),originalInput:'Pay the dentist bill'}});
 const d=await detailView(s,t.id,later);
 assert.equal(d.kind,'bill');assert.equal(d.prepared,null,'no generic payment checklist');
 assert.ok(d.log.some(l=>/set aside its/.test(l.text)));
});

test('one view of everything prepared; a stale item does not count as Prepared',()=>{
 const base={id:'t',title:'x',status:'open',rre:{execution:{prepared:{kind:'call',title:'Call notes',lines:[],links:[],note:'',at:NOW.toISOString(),stale:null}}},progress:{draft:{to:'',subject:'Hi',body:'b'},savedAt:NOW.toISOString()}};
 assert.deepEqual(preparedOf(base).map(x=>x.source),['plan','her_draft']);assert.ok(isPrepared(base));
 const staleOnly={...base,progress:null,rre:{execution:{prepared:{...base.rre.execution.prepared,stale:{at:'',reason:'the date changed'}}}}};
 assert.equal(isPrepared(staleOnly),false);
});

test('“book X in” is a booking',async()=>{
 const {kindOf}=await import('../lib/bear/rre/model.ts');
 for(const t of ['Book the ute in for new tyres','Book Lily in for a haircut','Book in the plumber'])assert.equal(kindOf(t,'',null),'appointment',t);
 assert.equal(kindOf('Buy a book in the shop','',null),'acquire');
});

test('Bear’s AI off: what Bear made by itself is not shown until she gives the job to Bear',async()=>{
 const {giveToBear}=await import('../lib/bear/rre/service.ts');
 const LATE=new Date('2027-01-05T09:00:00+10:00');const s=await person();const r=await dropBear(s,null,{text:'Chase the school about swimming',via:'text'},{},LATE);await afterDrop(s,r.afterIds,LATE);
 const t=(await openTasks(s))[0];assert.ok(t.rre.execution.prepared,'Bear still keeps it ready');
 const d=await detailView(s,t.id,LATE);assert.equal(d.prepared,null);assert.equal(d.bearShown,false);assert.notEqual(d.status,'awaiting_approval');
 const g=await giveToBear(s,null,t.id,LATE);assert.equal(g.bearShown,true);assert.ok(g.prepared,'asked: shown');
 assert.ok((await detailView(s,t.id,LATE)).prepared,'and stays shown');
});
