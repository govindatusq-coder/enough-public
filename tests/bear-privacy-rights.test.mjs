// Her privacy rights in Load Bear: a copy of everything held about her (and only her), without secrets that would let
// someone act as her; her AI answer timed by the server with a kept history; and "reset everything learned" really
// clearing every kind of learning while keeping preferences she stated herself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {exportMyData} from '../lib/bear/services/export.ts';
import {resetAdaptive} from '../lib/bear/adaptive/service.ts';
import {AI_NOTICE_VERSION} from '../lib/bear/ai/consent.ts';
import {stamp} from '../lib/bear/store/store.ts';

const backend=new MemoryBackend();let n=0;
const person=async()=>{const s=backend.for(`c0c0c0c0-0000-4000-8000-${String(++n).padStart(12,'0')}`);await ensureProfile(s);return s;};

test('the export holds her records only, and leaves out sign-in tokens and push keys',async()=>{
 const a=await person();const b=await person();
 await addOne(a,{title:'Book the vet',listId:null});await addOne(b,{title:'Someone else’s job',listId:null});
 await a.insert('connected_accounts',stamp(a.userId,{provider:'google',scopes:['calendar.readonly'],encrypted:'SECRET-TOKEN',expiresAt:'2027-01-01T00:00:00.000Z',connectedAt:'2026-12-01T00:00:00.000Z'}));
 await a.insert('push_subscriptions',stamp(a.userId,{endpoint:'https://web.push.apple.com/abc123',keys:{p256dh:'PUSHKEY',auth:'AUTHKEY'},userAgent:null}));
 const out=await exportMyData(a,{});const text=JSON.stringify(out);
 assert.equal(out.format,'load-bear-export');assert.ok(out.tables.tasks.some(t=>t.title==='Book the vet'));assert.ok(out.tables.profiles.length===1);
 assert.ok(!text.includes('Someone else’s job'),'nobody else’s records');
 for(const secret of ['SECRET-TOKEN','PUSHKEY','AUTHKEY','abc123'])assert.ok(!text.includes(secret),secret);
 assert.equal(out.tables.connected_accounts[0].provider,'google');assert.equal(out.tables.push_subscriptions[0].device,'web.push.apple.com');
});
test('her AI answer is timed by the server and every change is kept',async()=>{
 const s=await person();
 await saveProfile(s,{aiConsent:{on:true,at:'2001-01-01T00:00:00.000Z'}});
 let p=await ensureProfile(s);assert.notEqual(p.aiConsent.at,'2001-01-01T00:00:00.000Z','a device clock is not trusted');
 assert.equal(p.aiConsentHistory.length,1);assert.equal(p.aiConsentHistory[0].notice,AI_NOTICE_VERSION);
 await saveProfile(s,{aiConsent:{on:true,at:new Date().toISOString()}});p=await ensureProfile(s);assert.equal(p.aiConsentHistory.length,1,'the same answer again adds nothing');
 await saveProfile(s,{aiConsent:{on:false,at:new Date().toISOString()}});p=await ensureProfile(s);
 assert.deepEqual(p.aiConsentHistory.map(h=>h.on),[true,false]);assert.equal(p.aiConsent.on,false);
});
test('reset everything learned clears word guesses and inferred preferences, keeps what she said herself',async()=>{
 const s=await person();const p=await ensureProfile(s);const at=new Date().toISOString();
 await s.update('profiles',p.id,{areaLearning:[{word:'invoice',area:'work',n:3,at}],listLearning:[],
  preferences:[{id:'1',dimension:'calls_when',value:'after 3pm',confidence:1,source:'explicit',evidenceCount:1,createdAt:at,updatedAt:at},{id:'2',dimension:'purchase_method',value:'online',confidence:.6,source:'inferred',evidenceCount:2,createdAt:at,updatedAt:at}]});
 await resetAdaptive(s,{what:'all'});const after=await ensureProfile(s);
 assert.deepEqual(after.areaLearning,[]);assert.deepEqual(after.preferences.map(x=>x.id),['1']);
});
