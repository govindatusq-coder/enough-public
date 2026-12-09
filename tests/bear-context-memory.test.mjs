// What Bear remembers about her life (docs/load-bear/23-mental-load-relief.md): one list she can read, each item with where it
// came from and when it's forgotten; expired items are never used and are removed; she can forget any one item. Rules only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {KEEP_DAYS,contextOf,expiredPatch,withoutExpired,forgetExpired,forgetContext} from '../lib/bear/memory/context.ts';

const days=n=>new Date(NOW.getTime()+n*864e5);
async function withProfile(patch){const s=await person();const p=await ensureProfile(s);await s.update('profiles',p.id,patch);return {s,p:await ensureProfile(s)};}
const at=NOW.toISOString();

test('a person she named: listed with where from and when it is forgotten, then gone a year later',async()=>{
 const {s,p}=await withProfile({knownPeople:[{name:'Gavin',role:'manager',email:'gavin@work.example',source:'said',at}]});
 const [it]=contextOf(p,NOW);
 assert.equal(it.text,'Gavin is your manager');assert.equal(it.source,'You told Bear');assert.equal(it.sensitivity,'contact');
 assert.equal(it.expiresAt.slice(0,10),days(KEEP_DAYS.person).toISOString().slice(0,10));
 assert.equal(contextOf(p,days(KEEP_DAYS.person+1)).length,0,'not shown once expired');
 assert.equal(withoutExpired(p,days(KEEP_DAYS.person+1)).knownPeople.length,0,'not usable once expired, even before a sweep');
 const swept=await forgetExpired(s,p,days(KEEP_DAYS.person+1),{});
 assert.equal(swept.knownPeople.length,0);assert.equal((await ensureProfile(s)).knownPeople.length,0,'removed from storage');
 const log=(await s.list('behaviour_events',{limit:50})).find(e=>e.detail.event==='context_expired');
 assert.equal(log.detail.person,1);assert.ok(!JSON.stringify(log.detail).includes('Gavin'),'counts only, never names');
});

test('from her calendar: kept 90 days, not a year',async()=>{
 const {p}=await withProfile({knownPeople:[{name:'Priya',role:'coach',email:null,source:'calendar',at}]});
 assert.equal(contextOf(p,days(89)).length,1);assert.equal(contextOf(p,days(91)).length,0);
});

test('her leave: kept until 30 days after it starts',async()=>{
 const {p}=await withProfile({leaveFrom:{date:'2026-12-21',at}});
 assert.match(contextOf(p,NOW)[0].text,/leave from .*21 December 2026/);
 assert.ok(expiredPatch(p,new Date('2027-01-19T12:00:00Z'))===null);
 assert.equal(expiredPatch(p,new Date('2027-01-21T12:00:00Z')).patch.leaveFrom,null);
});

test('form details: the clock starts for ones saved before expiry existed; a year later all are forgotten',async()=>{
 const {s,p}=await withProfile({formFacts:{parentName:'Sam Lee',phone:'0400 000 000'}});
 assert.equal(contextOf(p,NOW)[0].expiresAt,null,'old records are not guessed at');
 const started=await forgetExpired(s,p,NOW,{});assert.equal(started.formFactsAt,NOW.toISOString());
 assert.equal(contextOf(started,NOW).length,2);assert.equal(contextOf(started,days(KEEP_DAYS.form+1)).length,0);
 const gone=await forgetExpired(s,started,days(KEEP_DAYS.form+1),{});assert.deepEqual(gone.formFacts,{});
});

test('what a system learned: kept while she confirmed it; a year if seen; 180 days if a guess',async()=>{
 const f=(key,level)=>({subject:'Lily',key,value:'2027-03-02',level,source:'said',system:null,at});
 const {p}=await withProfile({facts:[f('birthday','confirmed'),f('party','observed'),f('school_start','inferred')]});
 assert.equal(contextOf(p,days(181)).length,2);assert.equal(contextOf(p,days(366)).length,1);
 assert.equal(contextOf(p,days(5000))[0].expiresAt,null);assert.match(contextOf(p,NOW).find(i=>i.id.startsWith('fact:birthday')).text,/2 March 2027/);
});

test('forget one item: only that one goes; an unknown id changes nothing',async()=>{
 const {s,p}=await withProfile({formFacts:{parentName:'Sam Lee',phone:'0400 000 000'},formFactsAt:at,knownPeople:[{name:'Gavin',role:'manager',email:null,source:'said',at},{name:'Ana',role:'principal',email:null,source:'said',at}]});
 let r=await forgetContext(s,p,'form:phone',NOW);assert.ok(r.ok);assert.deepEqual(r.profile.formFacts,{parentName:'Sam Lee'});assert.equal(r.profile.formFactsAt,at);
 r=await forgetContext(s,r.profile,'person:manager:Gavin',NOW);assert.deepEqual(r.profile.knownPeople.map(k=>k.name),['Ana']);
 r=await forgetContext(s,r.profile,'person:manager:Gavin',NOW);assert.equal(r.ok,false);
 r=await forgetContext(s,r.profile,'form:parentName',NOW);assert.equal(r.profile.formFactsAt,null,'no details left, no clock');
});

test('Drop Bear: what she says about people shows in the list, and a year on it is gone',async()=>{
 const s=await person();await dropBear(s,null,{text:'Gavin is my discipline lead',via:'text'},{},NOW);
 assert.ok(contextOf(await ensureProfile(s),NOW).some(i=>i.text==='Gavin is your discipline lead'));
 await dropBear(s,null,{text:'Milk',via:'text'},{},days(KEEP_DAYS.person+2));
 assert.equal((await ensureProfile(s)).knownPeople.length,0,'swept on the next drop');
});

test('BEAR_CONTEXT_EXPIRY=off keeps everything as it is',async()=>{
 const {s,p}=await withProfile({knownPeople:[{name:'Gavin',role:'manager',email:null,source:'said',at}]});
 const kept=await forgetExpired(s,p,days(1000),{BEAR_CONTEXT_EXPIRY:'off'});assert.equal(kept.knownPeople.length,1);
});
