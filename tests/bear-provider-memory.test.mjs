// Who she used for a kind of job (the load map's usual providers): listed in "What you’ve told Bear", forgotten two years after
// the last time she used them, and forgettable one at a time. A forgotten provider is no longer suggested.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {learnFromAction,usualProvider} from '../lib/bear/load/loadmap.ts';
import {contextOf,expiredPatch,forgetExpired,forgetContext,KEEP_DAYS} from '../lib/bear/memory/context.ts';

const ago=days=>new Date(NOW.getTime()-days*864e5).toISOString();

test('each use is dated, and a provider not used for two years is no longer suggested',()=>{
 let m={domains:{}};
 for(const at of [ago(800),ago(780)])m=learnFromAction(m,{pattern:'APPOINTMENT',evidence:'booked',provider:'Smile Dental',at});
 assert.equal(m.providers[0].uses,2);assert.equal(m.providers[0].at,ago(780));
 assert.equal(usualProvider(m,'APPOINTMENT',NOW),null,'last used over two years ago');
 m=learnFromAction(m,{pattern:'APPOINTMENT',evidence:'booked',provider:'Smile Dental',at:ago(10)});
 assert.equal(usualProvider(m,'APPOINTMENT',NOW),'Smile Dental','used again: suggested again');
 assert.equal(KEEP_DAYS.provider,730);
});

test('listed with where it came from and when Bear forgets it',()=>{
 const p={loadMap:{domains:{},providers:[{pattern:'APPOINTMENT',name:'Smile Dental',uses:3,at:ago(30)},{pattern:'REPAIR_PROBLEM',name:'Joe’s Plumbing',uses:1,at:ago(5)}]}};
 const items=contextOf(p,NOW).filter(i=>i.kind==='provider');
 assert.deepEqual(items.map(i=>i.text),['Joe’s Plumbing, for repairs','Smile Dental, for appointments']);
 assert.match(items[1].detail,/used them 3 times, so Bear suggests them/);
 assert.equal(items[1].expiresAt,new Date(Date.parse(ago(30))+730*864e5).toISOString());
});

test('older rows start their clock at the next sweep; expired ones are dropped, counted but never named',async()=>{
 const s=await person();const p=await ensureProfile(s);
 await s.update('profiles',p.id,{loadMap:{domains:{},providers:[{pattern:'APPOINTMENT',name:'Smile Dental',uses:2},{pattern:'RENEWAL',name:'Old Insurer',uses:2,at:ago(731)}]}});
 const e=expiredPatch(await ensureProfile(s),NOW);assert.equal(e.dropped.provider,1);
 const next=await forgetExpired(s,await ensureProfile(s),NOW,{});
 assert.deepEqual(next.loadMap.providers.map(v=>[v.name,v.at]),[['Smile Dental',NOW.toISOString()]]);
 assert.equal(expiredPatch(next,NOW),null,'nothing more to do');
 const logs=JSON.stringify(await s.list('behaviour_events',{}));assert.ok(!logs.includes('Old Insurer'),'counts only');
});

test('forget one: gone from the list and no longer suggested',async()=>{
 const s=await person();const p=await ensureProfile(s);
 await s.update('profiles',p.id,{loadMap:{domains:{},providers:[{pattern:'APPOINTMENT',name:'Smile Dental',uses:4,at:ago(3)}]}});
 const r=await forgetContext(s,await ensureProfile(s),'provider:APPOINTMENT:Smile%20Dental',NOW);
 assert.ok(r.ok);assert.equal(r.profile.loadMap.providers.length,0);assert.equal(usualProvider(r.profile.loadMap,'APPOINTMENT',NOW),null);
 assert.ok(!(await forgetContext(s,r.profile,'provider:APPOINTMENT:Smile%20Dental',NOW)).ok);
});
