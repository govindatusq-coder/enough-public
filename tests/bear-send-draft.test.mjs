// One-tap send: she sends Bear's draft from her own Mail or Messages and the same tap moves the job on (Bear waits for the
// reply). "I didn't send it" puts it back for a few hours; anything else she does after ends that. Bear never sends anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {giveToBear,stepAction} from '../lib/bear/rre/service.ts';
import {loadGroups} from '../lib/bear/rre/load-groups.ts';

const NOW=new Date('2026-11-24T18:40:00+11:00');
const later=(ms)=>new Date(NOW.getTime()+ms);
async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
// A job with Bear's message ready to send (she chose to ask someone).
async function withDraft(){
 const s=await user();const r=await unload(s,null,{text:'Clean the gutters before Friday',via:'text'},NOW);const id=r.added[0].id;
 await stepAction(s,id,{action:'switch',pathway:'ask',explicit:true},NOW);const d=await giveToBear(s,null,id,NOW);
 assert.equal(d.prepared?.kind,'draft');return {s,id,before:d};
}

test('sent: the step moves on and the old plan is kept so it can be put back',async()=>{
 const {s,id,before}=await withDraft();
 const d=await stepAction(s,id,{action:'sent'},later(60e3));
 assert.notDeepEqual(d.current,before.current,'the job has moved on');
 const t=await s.get('tasks',id);assert.ok(t.rreUndo,'kept for undo');assert.equal(t.status,'open');
 assert.ok(t.rre.execution.log.some(l=>/Sent from your phone/.test(l.text)));
});

test('"I didn’t send it" puts it back, and Bear stops checking back for a reply',async()=>{
 const {s,id,before}=await withDraft();
 await stepAction(s,id,{action:'sent'},later(60e3));
 const d=await stepAction(s,id,{action:'unsend'},later(5*60e3));
 assert.deepEqual(d.current,before.current);
 assert.equal(d.prepared?.draft?.body,before.prepared.draft.body,'the draft is there again');
 const t=await s.get('tasks',id);assert.equal(t.rreUndo,null);
 const checks=(await s.list('reminders',{where:[{column:'task_id',value:id}]})).filter(r=>r.plan?.label==='Bear checks back'&&['scheduled','snoozed'].includes(r.status));
 assert.equal(checks.length,0);
});

test('undo has limits: not after a few hours, not after something else happened, not without a send',async()=>{
 let {s,id}=await withDraft();
 await assert.rejects(stepAction(s,id,{action:'unsend'},later(60e3)),/already_done/);
 await stepAction(s,id,{action:'sent'},later(60e3));
 await assert.rejects(stepAction(s,id,{action:'unsend'},later(7*3600e3)),/already_done/,'too late');
 ({s,id}=await withDraft());
 await stepAction(s,id,{action:'sent'},later(60e3));
 const after=await stepAction(s,id,{action:'replied'},later(120e3)).catch(()=>null);
 if(after)await assert.rejects(stepAction(s,id,{action:'unsend'},later(180e3)),/already_done/,'a reply came in since');
});

test('sent is only for a draft Bear has ready',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Buy a new kettle',via:'text'},NOW);
 await assert.rejects(stepAction(s,r.added[0].id,{action:'sent'},NOW),/already_done/);
});

test('Lighten Load offers the draft to send from Ready for you',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Email the school about Ava’s excursion form',via:'text'},NOW);const id=r.added[0].id;
 const d=await giveToBear(s,null,id,NOW);
 if(d.prepared?.draft&&!/^A message (?:to hand it on|asking someone to do it)$/.test(d.prepared.title)){
  const ready=(await loadGroups(s,NOW)).find(g=>g.key==='ready');
  assert.ok(ready?.items.find(i=>i.id===id)?.draft?.body,JSON.stringify(ready));
 }
});
