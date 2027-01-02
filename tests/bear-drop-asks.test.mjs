// Drop Bear asks, only when it fits: does this come round regularly (medication, the bins, the car service), and should a list
// she'll use again be kept as a master list whose regulars come back with one tap. Medication is wellbeing, not shopping.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {listsOf} from '../lib/bear/board/logic.ts';
import {domainOf} from '../lib/bear/adaptive/domain.ts';
import {likelyRepeat,reusableList,dropAsks,wellbeingHome} from '../lib/bear/understand/drop-asks.ts';
import {setRepeat,masterList} from '../lib/bear/lists/master.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {brainView} from '../lib/bear/rre/service.ts';

const NOW=new Date('2026-12-25T09:00:00+10:00');
async function user(lists){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam',...(lists?{lists}:{})});return s;}

test('medication is her wellbeing; a child’s medication is the family’s',()=>{
 for(const t of ['Restock stimulant medication','Refill my script','Pick up meds from the chemist','Get my prescription filled','Order more insulin'])assert.equal(domainOf(t,'general').domain,'wellbeing',t);
 for(const t of ['Get Leo’s medication for camp','Kids medicine for camp'])assert.equal(domainOf(t,'general').domain,'child_health',t);
});
test('what usually comes round again is spotted; one-offs are left alone',()=>{
 assert.equal(likelyRepeat('Restock stimulant medication'),'month');
 assert.equal(likelyRepeat('Grocery shopping'),'week');
 assert.equal(likelyRepeat('Take the bins out'),'week');
 assert.equal(likelyRepeat('Car service'),'year');
 assert.equal(likelyRepeat('Mow the lawn'),'fortnight');
 for(const t of ['Call Mum','RSVP to Ava’s party','Buy a present for Grandma','Book flights to Bali','Email the principal'])assert.equal(likelyRepeat(t),null,t);
 assert.equal(likelyRepeat('Buy new vitamins for the trip'),null,'said as a one-off');
 assert.ok(reusableList('Groceries'));assert.ok(reusableList('Packing list'));assert.ok(!reusableList('Gift ideas'));assert.ok(!reusableList('Work'));
});
test('Restock stimulant medication lands in Wellbeing and asks if it comes round; saying monthly makes it repeat',async()=>{
 const s=await user([{id:'w',title:'Work',icon:'💼',order:0},{id:'m',title:'Money',icon:'💳',order:1},{id:'wb',title:'Wellbeing',icon:'🧘',order:2},{id:'h',title:'Home',icon:'🏠',order:3}]);
 const r=await dropBear(s,null,{text:'Restock stimulant medication',via:'text'},{},NOW);
 const t=(await openTasks(s)).find(x=>/medication/i.test(x.title));assert.ok(t);
 const b=await brainView(s,NOW);assert.equal(b.items.find(i=>i.id===t.id).category,'wb','filed under Wellbeing');
 const a=await dropAsks(s,r);assert.equal(a.repeat?.taskId,t.id);assert.equal(a.repeat.suggest,'month');
 await setRepeat(s,t.id,'month',NOW);assert.equal((await s.get('tasks',t.id)).repeat,'month');
 assert.equal((await dropAsks(s,r)).repeat,null,'asked once: it repeats now');
 await completeTask(s,{taskId:t.id,method:null,expectNext:null},NOW);
 // Next month's is made, but rests off her lists until a few days before it's due (lib/bear/rhythm/rest.ts).
 const next=(await openTasks(s,{resting:true})).find(x=>/medication/i.test(x.title));assert.ok(next,'next month’s is there');assert.notEqual(next.id,t.id);
 assert.ok(next.restUntil,'resting until its day');assert.ok(!(await openTasks(s)).some(x=>/medication/i.test(x.title)),'her list is clear');
});
test('a grocery list can be kept as a master list; its regulars come back with one tap',async()=>{
 const s=await user();
 const r=await dropBear(s,null,{text:'Groceries: milk, bread, bananas',via:'text'},{},NOW);
 const g=r.routed?.groups?.[0];assert.ok(g?.listId,'went to a list');
 const a=await dropAsks(s,r);assert.equal(a.master?.listId,g.listId);
 await masterList(s,g.listId,'keep',NOW);
 let l=listsOf(await ensureProfile(s)).find(x=>x.id===g.listId);assert.equal(l.master,true);assert.equal(l.regulars.length,3);
 assert.equal((await dropAsks(s,r)).master,null,'asked once');
 // Tick them all off; one tap puts them back.
 for(const t of (await openTasks(s)).filter(x=>x.listId===g.listId))await completeTask(s,{taskId:t.id,method:null,expectNext:null},NOW);
 assert.equal((await openTasks(s)).filter(x=>x.listId===g.listId).length,0);
 assert.ok(listsOf(await ensureProfile(s)).some(x=>x.id===g.listId),'a master list isn’t put away');
 const back=await masterList(s,g.listId,'refill',NOW);assert.equal(back.added,3);
 assert.equal((await masterList(s,g.listId,'refill',NOW)).added,0,'never twice');
 // Something new added to it joins the regulars.
 await dropBear(s,null,{text:'Groceries: coffee, tea',via:'text'},{},NOW);
 l=listsOf(await ensureProfile(s)).find(x=>x.id===g.listId);assert.ok(l.regulars.some(x=>/coffee/i.test(x)));
});
test('Not now means not asked again; one-off jobs and lists are never asked about',async()=>{
 const s=await user();
 const r=await dropBear(s,null,{text:'Groceries: eggs, butter',via:'text'},{},NOW);const id=r.routed.groups[0].listId;
 await masterList(s,id,'skip',NOW);assert.equal((await dropAsks(s,r)).master,null);
 const r2=await dropBear(s,null,{text:'RSVP to Ava’s party',via:'text'},{},NOW);const a=await dropAsks(s,r2);assert.equal(a.repeat,null);assert.equal(a.master,null);
});
test('with no Wellbeing list yet, her medication starts one (and it isn’t put in Time-Permitting)',async()=>{
 const s=await user();
 const r=await dropBear(s,null,{text:'Restock stimulant medication',via:'text'},{},NOW);
 const id=await wellbeingHome(s,r.added);assert.ok(id);
 const l=listsOf(await ensureProfile(s)).find(x=>x.id===id);assert.equal(l.title,'Wellbeing');
 const b=await brainView(s,NOW);assert.equal(b.items.find(i=>/medication/i.test(i.title)).category,id);
 assert.equal(await wellbeingHome(s,r.added),null,'only one');
 const r2=await dropBear(s,null,{text:'Email the principal about camp',via:'text'},{},NOW);
 const s2=await user();const r3=await dropBear(s2,null,{text:'Email the principal about camp',via:'text'},{},NOW);assert.equal(await wellbeingHome(s2,r3.added),null,'nothing else starts one');void r2;
});
