// "Can Bear use AI to read what you give it?": nothing goes to the AI service until she says yes.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile,profilePatchSchema} from '../lib/bear/services/profile.ts';
import {aiAllowed,aiConsented} from '../lib/bear/ai/consent.ts';
import {processInbound} from '../lib/bear/inbound/process.ts';
import {MemoryInboundRegistry} from '../lib/bear/inbound/registry.ts';
import {sign} from '../lib/bear/inbound/signature.ts';

const A='aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const SECRET='whsec_'+Buffer.from('a-very-secret-signing-key-123456').toString('base64');const DOMAIN='in.loadbear.test';
const NOW=new Date('2026-11-03T09:00:00+11:00');const NOWS=Math.floor(NOW.getTime()/1000);

test('not asked yet counts as no; only a yes lets Bear use AI',async()=>{
 assert.equal(aiConsented(null),false);assert.equal(aiConsented({}),false);assert.equal(aiConsented({aiConsent:null}),false);
 assert.equal(aiConsented({aiConsent:{on:false,at:NOW.toISOString()}}),false);
 assert.equal(aiConsented({aiConsent:{on:true,at:NOW.toISOString()}}),true);
 const s=new MemoryBackend().for(A);await ensureProfile(s);
 assert.equal(await aiAllowed(s),false,'a new account starts with AI off');
 await saveProfile(s,profilePatchSchema.parse({aiConsent:{on:true,at:NOW.toISOString()}}));assert.equal(await aiAllowed(s),true);
 await saveProfile(s,profilePatchSchema.parse({aiConsent:{on:false,at:NOW.toISOString()}}));assert.equal(await aiAllowed(s),false,'she can turn it off again');
 assert.throws(()=>profilePatchSchema.parse({aiConsent:{on:'yes'}}),'only a real yes or no is saved');
});

test('a forwarded email is read by the AI service only if she said yes',async()=>{
 for(const yes of [false,true]){
  const backend=new MemoryBackend();const reg=new MemoryInboundRegistry();const s=backend.for(A);await ensureProfile(s);
  await saveProfile(s,{name:'Sarah',onboardingComplete:true,...(yes?{aiConsent:{on:true,at:NOW.toISOString()}}:{})});
  const r=await reg.create(A);let calls=0;
  const ai={async extract(){calls++;throw new Error('offline');}};
  const mail={async getEmail(){return {subject:'Camp',text:'Year 5 camp is on 18 November. Payment of $180 is due 12 November.'};},async listAttachments(){return [];},async download(){throw new Error('none');}};
  const body=JSON.stringify({type:'email.received',created_at:NOW.toISOString(),data:{email_id:'em_1',message_id:'<m1@x>',from:'office@school.example',to:[`bear-${r.token}@${DOMAIN}`],subject:'Camp'}});
  const h={'svix-id':'msg_1','svix-timestamp':String(NOWS),'svix-signature':sign(SECRET,'msg_1',NOWS,body)};
  const out=await processInbound(body,h,{secret:SECRET,domain:DOMAIN,registry:reg,mail,storeFor:u=>backend.for(u),ai,now:NOW});
  assert.ok(out.status<300,'the email is still taken in');
  assert.equal(calls>0,yes,yes?'with a yes the AI service reads it':'without a yes the AI service never sees it');
 }
});
