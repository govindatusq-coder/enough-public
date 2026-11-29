// Generic jobs: Bear sets out a starter plan first (check what's already at home or done, what's needed, her budget, the
// time), offers "Ask someone to do it" when someone else reasonably could, and leaves small one-offs and personal things as
// they were. Bear never sends anything; the message is hers to send.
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
test('the starter plan carries what she said: check first, her budget, fewer trips, the time; and a message she can send',async()=>{
 const s=await user();
 const r=await unload(s,null,{text:'Can you handle planning weekly breakfasts, lunches, and dinners before Friday 09:00? I am working most of the day. Please avoid extra errands if possible. Budget around A$45 if we need to buy something.',via:'text'},NOW);
 assert.equal(r.added.length,1);const d=await giveToBear(s,null,r.added[0].id,NOW);const p=d.prepared;
 assert.equal(p.kind,'draft');const text=p.lines.join('\n');
 assert.match(text,/Check first: what you already have at home, and whether anyone has already done it/);
 assert.match(text,/Budget: up to A\$45/);assert.match(text,/Keep trips to a minimum/);assert.match(text,/Done by: Friday 27 Nov at 09:00/);
 assert.match(p.draft.body,/Could you take care of .*by Friday 27 Nov at 09:00\? There’s up to A\$45 for it\./);
 assert.match(p.note,/Bear never sends anything/);assert.equal(d.status,'awaiting_approval','shown as Ready to check, like everything Bear prepares');
});
test('a budget said beside a different task in the same message is not borrowed',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Clean the gutters before Friday\nBuy a birthday present, budget $30',via:'text'},NOW);
 const gut=r.added.find(a=>/gutters/i.test(a.title));const d=await giveToBear(s,null,gut.id,NOW);
 assert.ok(!d.prepared.lines.some(l=>/\$30/.test(l)),'the $30 belongs to the present');
});
test('choosing Ask someone gives just the message, and if they can’t, it comes back to her unchanged',async()=>{
 const s=await user();const r=await unload(s,null,{text:'Clean the gutters before Friday',via:'text'},NOW);const id=r.added[0].id;
 await stepAction(s,id,{action:'switch',pathway:'ask',explicit:true},NOW);const d=await giveToBear(s,null,id,NOW);
 assert.equal(d.prepared.kind,'draft');assert.equal(d.prepared.lines.length,0);assert.match(d.prepared.draft.body,/Could you take care of clean the gutters|Could you take care of the gutters|gutters/i);
 assert.match(d.prepared.note,/comes back to you unchanged/);
});

// Bills, forms and bookings Bear hasn't seen get a checklist of what to have ready, and bigger jobs say when to start.
async function give(text){const s=await user();const r=await unload(s,null,{text,via:'text'},NOW);assert.equal(r.added.length,1,text);return (await giveToBear(s,null,r.added[0].id,NOW)).prepared;}
test('a bill Bear hasn’t seen: a payment checklist, never a claimed amount',async()=>{
 const p=await give('Pay the water bill by Friday');assert.equal(p.kind,'bill');const t=p.lines.join('\n');
 assert.match(t,/already paid or on direct debit/);assert.match(t,/biller code and reference/);assert.match(t,/Amount: on the latest bill/);assert.match(p.note,/can’t pay for you/);
});
test('a form: what to have ready, and who signs',async()=>{
 const p=await give('Fill in the swimming lessons registration form for Leo by Friday');assert.equal(p.kind,'form');const t=p.lines.join('\n');
 assert.match(t,/date of birth/);assert.match(t,/Who signs: you, or another parent or guardian/);assert.match(t,/already been done, sent or renewed/);
});
test('booking an appointment by phone: call notes with what to ask and have ready',async()=>{
 const p=await give('Book the dog’s annual vet checkup before Friday');assert.equal(p.kind,'call');const t=p.lines.join('\n');
 assert.match(t,/Ring the vet/);assert.match(t,/vaccination record/);assert.match(p.note,/can’t make calls/);
});
test('a bigger job says when to start: a day before the deadline, never a day already past',async()=>{
 const p=plan('Plan weekly breakfasts, lunches and dinners','2026-11-27');assert.equal(p.deadlines.action,'2026-11-26');
 const prep=await give('Plan weekly breakfasts, lunches and dinners before Friday 09:00');assert.ok(prep.lines.some(l=>/^Start by: Thursday 26 Nov/.test(l)),prep.lines.join('|'));
 const soon=await give('Plan weekly breakfasts, lunches and dinners by tomorrow');assert.ok(soon.lines.some(l=>/^Start by: today,/.test(l)),soon.lines.join('|'));
 const now=await give('Plan weekly breakfasts, lunches and dinners by tonight');assert.ok(!now.lines.some(l=>/^Start by/.test(l)),'today’s job never says start yesterday');
 assert.equal(plan('Return the library books').deadlines.action,null,'no deadline, no start date');
});
