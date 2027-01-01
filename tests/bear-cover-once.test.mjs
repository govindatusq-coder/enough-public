// "Lily has swimming every Wednesday. I usually do both trips. Ask Bron to cover this Wednesday." said on one line: one weekly
// job for Lily, Bron proposed for this Wednesday only, the hand-over one tap away. Asking is not agreement; Bron's yes comes
// from Bron; once this one is done, next week is the usual arrangement again. Nothing is sent by Drop Bear itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {understand} from '../lib/bear/understand/read.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {memoryDelegations} from '../lib/bear/sharebear/rows.ts';
import {mockSms,mockOutbox} from '../lib/bear/sharebear/sms.ts';
import {createRequest,recipientAction,syncOwner} from '../lib/bear/sharebear/service.ts';

const NOW=new Date('2026-12-31T09:00:00+11:00');
const SAID='Lily has swimming every Wednesday. I usually do both trips. Ask Bron to cover this Wednesday.';
const backend=new MemoryBackend();let n=0;
async function sarah(){const s=backend.for(`c0c0c0c0-0000-4000-8000-${String(++n).padStart(12,'0')}`);await ensureProfile(s);
 await saveProfile(s,{name:'Sarah',areas:['family'],onboardingComplete:true,people:[{role:'child',name:'Lily'}]});return s;}
const open=async s=>(await s.list('tasks')).filter(t=>t.status==='open');
const tokenFrom=body=>body.match(/\/bear\/r\/([A-Za-z0-9_-]{43})/)[1];

test('swimming: weekly stays hers; this Wednesday is offered to Bron, and next week is back to normal',async()=>{
 const s=await sarah();
 const r=await dropBear(s,null,{text:SAID,via:'text'},{},NOW);
 const tasks=await open(s);assert.equal(tasks.length,1,'one job, not three');const [t]=tasks;
 assert.match(t.title,/^Lily.?s swimming$/i);assert.equal(t.repeat,'week');assert.equal(t.dueAt,'2027-01-06');assert.equal(t.dueTime,null,'no time is made up');
 assert.equal(t.forPerson,'Lily');assert.deepEqual(t.understood.owner,{who:'Bron',kind:'proposed',scope:'once'});
 assert.match(t.notes||'',/Context: I usually do both trips/);assert.doesNotMatch(t.notes||'',/Bron/,'notes come round next week, so Bron isn’t in them');
 assert.match(r.note,/ready to hand to Bron/);assert.match(r.note,/weeks after stay with you/);
 assert.equal(r.action.href,`/bear/brain/${t.id}?share=Bron`);assert.equal(t.delegation??null,null,'Drop Bear sends nothing');
 // She taps Ask Bron: sent is not agreed.
 const D={rows:memoryDelegations(),sms:mockSms(),baseUrl:'https://bear.example',notify:async()=>{}};
 const c=await createRequest(s,D,{taskId:t.id,name:'Bron',phone:'0412 345 678',message:null,idempotencyKey:'swim-0001-abcdefgh'},NOW);
 assert.equal(c.delegation.status,'SENT');assert.match(mockOutbox().at(-1).body,/Lily’s swimming by Wednesday 6 January/);
 await syncOwner(s,D.rows,async()=>{},NOW);assert.equal((await s.get('tasks',t.id)).delegation.status,'SENT');
 const token=tokenFrom(mockOutbox().at(-1).body);
 assert.equal((await recipientAction(D,token,{action:'accept'},NOW)).status,'ACCEPTED');
 await syncOwner(s,D.rows,async()=>{},NOW);const mid=await s.get('tasks',t.id);assert.equal(mid.delegation.status,'ACCEPTED');assert.equal(mid.status,'open','a yes is not the trip done');
 const WED=new Date('2027-01-06T17:30:00+11:00');
 await recipientAction(D,token,{action:'done',confirm:true},WED);
 await syncOwner(s,D.rows,id=>completeTask(s,{taskId:id,method:'shared',evidence:'helper'},WED),WED);
 assert.equal((await s.get('tasks',t.id)).status,'done');
 const [next]=await open(s);
 assert.equal(next.dueAt,'2027-01-13');assert.equal(next.forPerson,'Lily');assert.equal(next.repeat,'week');
 assert.equal(next.delegation??null,null);assert.equal(next.understood?.owner??null,null,'next Wednesday is hers again');
});

test('only that shape folds: another job, another day or no repeat leaves the line as it was',()=>{
 const one=t=>understand(t,{children:['Lily']}).segments;
 const [f]=one(SAID);assert.equal(f.owner.scope,'once');assert.equal(f.person,'Lily');
 assert.equal(one('Lily has swimming every Wednesday. Ask Bron to cover this Thursday.')[0].owner?.scope,undefined,'a different day');
 assert.equal(one('Lily has swimming on Wednesday. Ask Bron to cover it.')[0].owner?.scope,undefined,'nothing repeats');
 assert.equal(one('Bins go out every Tuesday. Book the dentist. Ask Bron to cover this Tuesday.')[0].owner?.scope,undefined,'another job in the line');
 assert.equal(one('Lily has swimming every Wednesday. Ask them to cover this Wednesday.')[0].owner?.scope,undefined,'not a name');
 // A single hand-over still reads as it always did.
 assert.deepEqual(one('Ask Bron to cover swimming this Wednesday')[0].owner,{who:'Bron',kind:'proposed'});
});
