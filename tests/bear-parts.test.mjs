// Broad things ("Grocery shopping", "Plan the week's meals", "Clean the house") are really several things. Bear spots them,
// asks what's involved with a few suggestions she can tap, and keeps what she adds as a checklist. It never fills it in.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {brainView,detailView} from '../lib/bear/rre/service.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {updateTask,setItemDone} from '../lib/bear/services/task-edit.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {partsFor} from '../lib/bear/rre/parts.ts';
import {kindOf} from '../lib/bear/rre/model.ts';

const NOW=new Date('2026-12-25T09:00:00+10:00');
const BROAD=['Grocery shopping','Plan the week’s meals','Meal plan for the week','Clean the house','Pack for the Gold Coast trip','Organise Leo’s birthday party','Christmas','Plan the family holiday','Back to school shopping','Declutter the wardrobe','Do my tax return','Write the ethics application','Prepare lecture slides for week 3','Finish marking by Friday','Restock the basics','Organise the garage'];
const ONE=['Milk','Call Mum','Book the dentist for Leo','Pay the water bill','Drink more water in 2027','RSVP to Ava’s party','Buy school shoes for Mia','Take the bins out','Do the laundry','Pick up the kids from swimming','Buy a present for Grandma’s birthday','Renew car rego','Submit group TBD paper','Review the journal article for Psych Bulletin','Go to Sam’s party','Pack lunches','School report','Buy toilet paper'];
test('broad things are spotted; single jobs are left alone',()=>{
 for(const t of BROAD)assert.ok(partsFor(t,kindOf(t,t,null)),`should ask: ${t}`);
 for(const t of ONE)assert.equal(partsFor(t,kindOf(t,t,null)),null,`should not ask: ${t}`);
 assert.equal(partsFor('Grocery shopping').noun,'items');assert.equal(partsFor('Clean the house').noun,'steps');
 assert.ok(partsFor('Plan the week’s meals').suggest.includes('Write the shopping list'));
});
async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam'});return s;}
async function drop(s,text){const before=new Set((await openTasks(s)).map(t=>t.id));await dropBear(s,null,{text,via:'text'},{},NOW);return (await openTasks(s)).find(t=>!before.has(t.id));}
test('she is asked, her answers become a checklist, and the asking stops once something is added',async()=>{
 const s=await user();const t=await drop(s,'Grocery shopping');
 let d=await detailView(s,t.id,NOW);assert.equal(d.askParts,true);assert.equal(d.parts.ask,'What do you need?');assert.deepEqual(d.items,[],'nothing is added for her');
 let b=await brainView(s,NOW);assert.equal(b.items.find(i=>i.id===t.id).parts,'Add what you need');
 await updateTask(s,t.id,{items:[{name:'Milk',quantity:'2 L',estimatedCents:null,done:false},{name:'Bananas',quantity:null,estimatedCents:null,done:false}]});
 d=await detailView(s,t.id,NOW);assert.equal(d.askParts,false);assert.deepEqual(d.items.map(i=>i.name),['Milk','Bananas']);
 b=await brainView(s,NOW);const row=b.items.find(i=>i.id===t.id);assert.equal(row.parts,null);assert.deepEqual(row.tally,{done:0,total:2});
 await setItemDone(s,t.id,{itemId:d.items[0].id,done:true},NOW);b=await brainView(s,NOW);assert.deepEqual(b.items.find(i=>i.id===t.id).tally,{done:1,total:2});
});
test('“It’s one job” stops the asking',async()=>{
 const s=await user();const t=await drop(s,'Clean the house');
 assert.equal((await detailView(s,t.id,NOW)).askParts,true);
 await updateTask(s,t.id,{oneJob:true});assert.equal((await detailView(s,t.id,NOW)).askParts,false);
 assert.equal((await brainView(s,NOW)).items.find(i=>i.id===t.id).parts,null);
});
test('a repeating checklist comes round again, unticked',async()=>{
 const s=await user();const t=await drop(s,'Clean the house');
 await s.update('tasks',t.id,{repeat:'week',dueAt:'2026-12-26'});
 await updateTask(s,t.id,{items:[{name:'Kitchen',quantity:null,estimatedCents:null,done:true},{name:'Bathroom',quantity:null,estimatedCents:null,done:false}]});
 await completeTask(s,{taskId:t.id,method:null,expectNext:null},NOW);
 const next=(await openTasks(s)).find(x=>x.title==='Clean the house'&&x.id!==t.id);assert.ok(next,'the next one came round');
 assert.deepEqual(next.items.map(i=>[i.name,i.done]),[['Kitchen',false],['Bathroom',false]]);
});
