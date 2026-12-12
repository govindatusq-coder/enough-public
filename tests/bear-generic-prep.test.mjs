// Generic jobs: Bear offers "Ask someone to do it" when someone else reasonably could (with a message ready to send, carrying
// her budget and the time), and leaves small one-offs and personal things as they were. No generic checklists, call scripts
// or starter plans: with nothing specific to add, Bear prepares nothing. Bear never sends anything; the message is hers.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {giveToBear,stepAction} from '../lib/bear/rre/service.ts';
import {buildPlan,selectedPath} from '../lib/bear/rre/plan.ts';
import {handable,worthPreparing} from '../lib/bear/rre/model.ts';

const NOW=new Date('2026-11-24T18:40:00+11:00');const TODAY='2026-11-24';
const plan=(title,dueAt=null)=>buildPlan({id:'t',title,original:title,dueAt,listId:null,today:TODAY,minutesGuess:15},NOW);

test('a bigger generic job starts with Bear’s starter plan and offers Ask someone; doing it herself stays the default',()=>{
 const p=plan('Plan weekly breakfasts, lunches and dinners','2026-11-27');
 assert.equal(p.selected,'do','doing it herself is still chosen');
 assert.equal(selectedPath(p).steps[0].id,'starter');assert.equal(selectedPath(p).steps[0].who,'bear');
 assert.ok(p.pathways.some(x=>x.id==='ask'&&x.label==='Ask someone to do it'));
});
test('small one-offs stay a plain "Do it"; personal things are never offered to someone else',()=>{
 const small=plan('Return the library books');assert.equal(selectedPath(small).steps[0].who,'you');assert.equal(worthPreparing('Return the library books',null,15),false);
 assert.equal(handable('Review monthly bank and credit card statements'),false);assert.equal(handable('Book my GP appointment'),false);
 assert.equal(handable('Scrub toilets, sinks and shower glass'),true);
 assert.ok(!plan('Create the household budget','2026-11-27').pathways.some(x=>x.id==='ask'),'her money stays hers');
});

async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
test('nobody else named: no stock “could you take care of …” message, and nothing claims to be ready to check',async()=>{
 const s=await user();
 const r=await unload(s,null,{text:'Can you handle planning weekly breakfasts, lunches, and dinners before Friday 09:00? I am working most of the day. Please avoid extra errands if possible. Budget around A$45 if we need to buy something.',via:'text'},NOW);
 assert.equal(r.added.length,1);const d=await giveToBear(s,null,r.added[0].id,NOW);
 assert.equal(d.prepared,null,'a message to nobody in particular is not help');assert.notEqual(d.status,'awaiting_approval');
});
test('someone else could take it: just a message she can send, carrying her budget and the time; no generic plan',async()=>{
 const s=await user();
 const r=await unload(s,null,{text:'Can you handle planning weekly breakfasts, lunches, and dinners before Friday 09:00? I am working most of the day. Please avoid extra errands if possible. Budget around A$45 if we need to buy something.',via:'text'},NOW);
 const id=r.added[0].id;const t=await s.get('tasks',id);await s.update('tasks',id,{understood:{...(t.understood||{schema:'lbuit-1',labels:[],condition:null,unsureDate:false,tentative:false}),owner:{who:'Sam',kind:'proposed'}}});
 const d=await giveToBear(s,null,id,NOW);const p=d.prepared;
 assert.equal(p.kind,'draft');assert.deepEqual(p.lines,[],'no generic checklist lines');
 assert.match(p.draft.body,/Could you take care of .*by Friday 27 Nov at 09:00\? There’s up to A\$45 for it\./);
 assert.match(p.note,/Bear never sends messages/);assert.notEqual(d.status,'awaiting_approval','a stock hand-on message is not work to check');
});
test('a budget said beside a different task in the same message is not borrowed',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Clean the gutters before Friday\nBuy a birthday present, budget $30',via:'text'},NOW);
 const gut=r.added.find(a=>/gutters/i.test(a.title));const d=await giveToBear(s,null,gut.id,NOW);
 assert.ok(!JSON.stringify(d.prepared||{}).includes('$30'),'the $30 belongs to the present');
});
test('choosing Ask someone gives just the message, and if they can’t, it comes back to her unchanged',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Clean the gutters before Friday',via:'text'},NOW);const id=r.added[0].id;
 await stepAction(s,id,{action:'switch',pathway:'ask',explicit:true},NOW);const d=await giveToBear(s,null,id,NOW);
 assert.equal(d.prepared.kind,'draft');assert.equal(d.prepared.lines.length,0);assert.match(d.prepared.draft.body,/Could you take care of clean the gutters|Could you take care of the gutters|gutters/i);
 assert.match(d.prepared.note,/comes back to you unchanged/);
});

// Bills, forms and bookings Bear hasn't seen: no generic checklist or call script. Nothing is prepared, and it's her step.
async function giveD(text){const s=await user();const r=await unload(s,null,{text,via:'text'},NOW);assert.equal(r.added.length,1,text);return giveToBear(s,null,r.added[0].id,NOW);}
for(const text of ['Pay the water bill by Friday','Fill in the swimming lessons registration form for Leo by Friday','Book the dog’s annual vet checkup before Friday','Call the council about the bins']){
 test(`nothing generic for “${text}”: nothing prepared, and it’s her step`,async()=>{
  const d=await giveD(text);assert.equal(d.prepared,null,JSON.stringify(d.prepared));assert.equal(d.current?.who??'you','you');
 });
}
test('a bill Bear has read keeps its real payment details',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Pay the water bill by Friday',via:'text'},NOW);const id=r.added[0].id;
 await s.insert('bills',{id:globalThis.crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),taskId:id,biller:'Unitywater',amountCents:18420,dueAt:'2026-11-27',status:'open'});
 const d=await giveToBear(s,null,id,NOW);assert.equal(d.prepared?.kind,'bill');assert.match(d.prepared.lines.join(' '),/\$184\.20/);
});
test('a bigger job still says when to start: a day before the deadline, never a day already past',()=>{
 assert.equal(plan('Plan weekly breakfasts, lunches and dinners','2026-11-27').deadlines.action,'2026-11-26');
 assert.equal(plan('Return the library books').deadlines.action,null,'no deadline, no start date');
});
