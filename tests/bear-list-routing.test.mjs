// Drop Bear's list recognition and routing: collections go to the list they belong in (started if need be, her own name
// kept), explicit instructions win, ambiguity is kept safe for her to choose, follow-ups and corrections use the recent
// capture, single tasks with qualifiers stay single, retries never duplicate, and Undo keeps everything she said.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {brainView} from '../lib/bear/rre/service.ts';
import {planCapture,catalogueType} from '../lib/bear/lists/router.ts';
import {undoRouting,chooseList} from '../lib/bear/lists/service.ts';
import catalogue from '../lib/bear/lists/catalogue.json' with {type:'json'};

const NOW=new Date('2026-11-29T10:00:00+11:00');const TODAY='2026-11-29';
const P=(id,title,members=[])=>({id,title,members,preference:true}),C=(id,title,members=[])=>({id,title,members,preference:false});
const BASE=[P('night','Night Time'),P('time','When I Have Time')];
const plan=(text,lists=BASE,recent=null)=>planCapture(text,lists,recent,TODAY,NOW);
const recent=id=>({listId:id,at:NOW.toISOString()});
const members=g=>g.members.map(m=>m.title);

test('the catalogue is vocabulary: 1,000 base types imported once, 42 additional types, 18 extensions folded into their types',()=>{
 assert.equal(catalogue.counts.base,1000);assert.equal(catalogue.counts.additional,42);assert.equal(catalogue.counts.extensions,18);
 assert.equal(catalogue.types.length,1042);assert.equal(new Set(catalogue.types.map(t=>t.id)).size,1042);
 assert.ok(catalogue.types.filter(t=>t.also).length>0,'extensions widen an existing type');
 assert.equal(catalogueType(['tent','sleeping mats'])?.id,'LB-0881');assert.equal(catalogueType(['a wobbly chair']),null,'one word never nominates a type');
});

test('rule 3: milk, eggs, bread starts Groceries; never a preference list like When I Have Time',()=>{
 const d=plan('Milk, eggs, bread.');assert.equal(d.kind,'route');assert.equal(d.groups.length,1);
 const g=d.groups[0];assert.equal(g.action,'create');assert.equal(g.title,'Groceries');assert.deepEqual(members(g),['Milk','Eggs','Bread']);
 assert.equal(plan('milk\neggs\nbread').groups[0].title,'Groceries','one per line is one list');
});
test('rule 3: her own grocery list keeps its name (Woolies); two that fit equally are a choice, never a third list',()=>{
 const w=plan('Milk, eggs, bread.',[...BASE,C('w','Woolies',['Tim Tams'])]).groups[0];assert.equal(w.action,'append');assert.equal(w.listId,'w');assert.equal(w.title,'Woolies');
 const both=plan('Milk and bread.',[...BASE,C('w','Woolies'),C('c','Costco')]).groups[0];
 assert.equal(both.action,'suggest');assert.deepEqual(both.options.map(o=>o.title),['Woolies','Costco']);assert.deepEqual(members(both),['Milk','Bread']);
 assert.equal(plan('Milk and bread.',[...BASE,C('w','Woolies'),C('c','Costco')],recent('c')).groups[0].listId,'c','the list she was just adding to settles it');
});
test('rule 2: a dump splits by shared purpose: the groceries together, the dentist separate',()=>{
 const d=plan('Milk, eggs, bread. Also ring the dentist.',[...BASE,P('calls','Phone Calls')]);
 assert.deepEqual(members(d.groups[0]),['Milk','Eggs','Bread']);assert.deepEqual(d.loose.map(l=>l.text),['ring the dentist.']);
 assert.equal(plan('Call school, pay rent and buy tape.').kind,'none','three unrelated tasks are not a list');
});
test('rule 2: an occasion binds different actions, keeps its date on each, and a call there also shows in Phone Calls',()=>{
 const g=plan("For Friday's concert, borrow black shoes, buy ribbon and ring Mum.",[...BASE,P('calls','Phone Calls')]).groups[0];
 assert.equal(g.title,"Friday's concert");assert.deepEqual(members(g),['Borrow black shoes','Buy ribbon','Ring Mum']);
 assert.ok(g.members.every(m=>m.due==='2026-12-04'),'the event stays on all three');assert.deepEqual(g.members.map(m=>m.call),[false,false,true]);
});
test('rule 1: explicit instructions win (named list, new list, no list)',()=>{
 const night=plan("Put 'order groceries online' in Nighttime.");assert.deepEqual(night.groups,[]);assert.deepEqual(night.loose,[{text:'order groceries online',listId:'night',whole:true}]);
 const dad=plan('Start a list called Dad’s visit').groups[0];assert.equal(dad.action,'create');assert.equal(dad.title,'Dad’s visit');assert.equal(dad.members.length,0);
 const no=plan("Don't make a list; remind me to buy milk and bread at five");assert.deepEqual(no.groups,[]);assert.equal(no.loose[0].whole,true);
 assert.equal(plan('Add cat food to the usual shop',[...BASE,C('w','Woolies')]).groups[0].listId,'w','one item is enough for an explicit add');
 assert.equal(plan('Move pickup to Thursday').kind,'none','never a list called Thursday');
});
test('scope: things for the cake stay with the cake; Leo’s camp is not Mia’s camp',()=>{
 const cake=plan('I need milk for the cake and batteries for the kitchen scales.',[...BASE,C('cake','Cake prep for Saturday',['Flour'])],recent('cake')).groups[0];
 assert.equal(cake.listId,'cake');assert.equal(cake.members.length,2);
 const leo=plan("Hat and torch for Leo's camp",[...BASE,C('mia',"Mia's camp",['Sleeping bag'])]).groups[0];assert.equal(leo.action,'create');assert.equal(leo.title,"Leo's camp");
 assert.equal(plan("Torch and hat for Mia's camp",[...BASE,C('mia',"Mia's camp")]).groups[0].listId,'mia');
});
test('each person’s order is kept: Jo, me and Lee',()=>{
 const g=plan('Jo wants tofu laksa, I want noodles and Lee wants rice.').groups[0];
 assert.equal(g.title,'Takeaway order');assert.deepEqual(members(g),['Jo: tofu laksa','Me: noodles','Lee: rice']);
 assert.equal(plan('Lee wants dumplings and Jo wants laksa',[...BASE,C('t','Takeaway order',['Me: noodles'])]).groups[0].listId,'t');
});
test('boundaries: one task with qualifiers stays one; negation never buys; conditions stay conditional',()=>{
 assert.equal(plan('Buy the ribbon before Thursday and keep it under $10.').kind,'none');
 assert.equal(plan("Don't buy more cumin").kind,'none');
 assert.equal(plan('If my shift changes, move pickup').kind,'none');
 const mixed=plan('Milk, eggs. Don’t buy more cumin.');assert.deepEqual(members(mixed.groups[0]),['Milk','Eggs']);assert.equal(mixed.loose[0].whole,true);
});
test('rule 6: follow-ups and corrections use the list she was just adding to',()=>{
 const lists=[...BASE,C('g','Groceries',['Milk','Eggs','Bread']),C('fc',"Friday's concert",['Borrow black shoes','Buy ribbon','Ring Mum'])];
 const more=plan('Oh, and bananas.',lists,recent('g')).groups[0];assert.equal(more.listId,'g');assert.deepEqual(members(more),['Bananas']);
 const fix=plan('Actually blue ribbon',lists,recent('fc')).groups[0];assert.equal(fix.action,'update');assert.equal(fix.match,'Buy ribbon');assert.equal(fix.to,'Buy blue ribbon');
 assert.equal(plan('Oh, and bananas.',lists,{listId:'g',at:new Date(NOW.getTime()-3*3600000).toISOString()}).kind,'none','an old capture is not context');
 assert.equal(plan('And the car rego',lists,recent('g')).kind,'none','admin never lands on the shopping list');
});

// ---------- through the real capture flow (the Drop Bear box), on the in-memory store ----------
async function user(lists){
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await saveProfile(s,{name:'Sarah',onboardingComplete:true});const p=await ensureProfile(s);await s.update('profiles',p.id,{lists:lists.map((l,i)=>({...l,order:i}))});return s;
}
const listOf=async(s,title)=>(await ensureProfile(s)).lists.find(l=>l.title===title);
const inList=async(s,id)=>(await s.list('tasks',{where:[{column:'status',value:'open'}]})).filter(t=>t.listId===id).map(t=>t.title).sort();
const onboard=[{id:'night',title:'Night Time',icon:'🌙'},{id:'time',title:'When I Have Time',icon:'✨'}];

test('flow: Groceries is created with exactly three items, then oh-and-bananas joins it, and a retry adds nothing',async()=>{
 const s=await user(onboard);
 const r=await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},NOW);const g=await listOf(s,'Groceries');
 assert.ok(g,'Groceries exists');assert.deepEqual(await inList(s,g.id),['Bread','Eggs','Milk']);assert.equal(r.routed.groups[0].created,true);assert.equal(r.routed.groups[0].added.length,3);
 assert.deepEqual(await inList(s,'time'),[],'nothing slips into When I Have Time');
 await unload(s,null,{text:'Oh, and bananas.',via:'text'},new Date(NOW.getTime()+60000));assert.deepEqual(await inList(s,g.id),['Bananas','Bread','Eggs','Milk']);
 const again=await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},new Date(NOW.getTime()+120000));
 assert.equal((await ensureProfile(s)).lists.filter(l=>l.title==='Groceries').length,1,'one list');assert.deepEqual(await inList(s,g.id),['Bananas','Bread','Eggs','Milk'],'one copy of each');
 assert.equal(again.routed.groups[0].added.length,0);assert.equal(again.routed.groups[0].already.length,3);
});
test('flow: her Woolies list is used and keeps its name; no Groceries list',async()=>{
 const s=await user([...onboard,{id:'w',title:'Woolies',icon:'🛒'}]);
 await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},NOW);
 assert.deepEqual(await inList(s,'w'),['Bread','Eggs','Milk']);assert.equal(await listOf(s,'Groceries'),undefined);
});
test('flow: groceries and the dentist split; the dentist shows in Phone Calls',async()=>{
 const s=await user([...onboard,{id:'calls',title:'Phone Calls',icon:'📞'}]);
 const r=await unload(s,null,{text:'Milk, eggs, bread. Also ring the dentist.',via:'text'},NOW);
 const g=await listOf(s,'Groceries');assert.deepEqual(await inList(s,g.id),['Bread','Eggs','Milk']);
 assert.equal(r.added.length,1);const brain=await brainView(s,NOW);
 assert.ok(brain.categories.find(c=>c.id==='calls').items.some(i=>/dentist/i.test(i.title)),'the dentist is in Phone Calls');
});
test('flow: Friday’s concert holds all three; Ring Mum also shows in Phone Calls as the same task',async()=>{
 const s=await user([...onboard,{id:'calls',title:'Phone Calls',icon:'📞'}]);
 await unload(s,null,{text:"For Friday's concert, borrow black shoes, buy ribbon and ring Mum.",via:'text'},NOW);
 const c=await listOf(s,"Friday's concert");assert.deepEqual(await inList(s,c.id),['Borrow black shoes','Buy ribbon','Ring Mum']);
 const brain=await brainView(s,NOW);const mum=brain.categories.find(x=>x.id===c.id).items.find(i=>i.title==='Ring Mum');
 assert.ok(brain.categories.find(x=>x.id==='calls').items.some(i=>i.id===mum.id),'the same task, in Phone Calls too');
 assert.equal(brain.total,3,'counted once');
});
test('flow: "put order groceries online in Nighttime" is one Nighttime task and no grocery list',async()=>{
 const s=await user(onboard);await unload(s,null,{text:"Put 'order groceries online' in Nighttime.",via:'text'},NOW);
 assert.equal((await inList(s,'night')).length,1);assert.equal((await ensureProfile(s)).lists.length,2);
});
test('flow: two grocery lists fit, so the things wait in My Brain Dump until she picks one',async()=>{
 const s=await user([...onboard,{id:'w',title:'Woolies',icon:'🛒'},{id:'c',title:'Costco',icon:'🛒'}]);
 const r=await unload(s,null,{text:'Milk and bread.',via:'text'},NOW);const g=r.routed.groups[0];
 assert.deepEqual(g.options.map(o=>o.title),['Woolies','Costco']);assert.equal((await ensureProfile(s)).lists.length,4,'no third list');
 assert.deepEqual(await inList(s,null),['Bread','Milk'],'kept safe in My Brain Dump');
 await chooseList(s,r.dumpId,'c',NOW);assert.deepEqual(await inList(s,'c'),['Bread','Milk']);assert.deepEqual(await inList(s,null),[]);
});
test('flow: Undo keeps everything she said and the list’s earlier items; a list it started goes',async()=>{
 const s=await user([...onboard,{id:'w',title:'Woolies',icon:'🛒'}]);
 await unload(s,null,{text:'Cat food',via:'text'},NOW);await s.update('tasks',(await s.list('tasks'))[0].id,{listId:'w'});
 const r=await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},NOW);await undoRouting(s,r.dumpId);
 assert.deepEqual(await inList(s,'w'),['Cat food'],'what was already on Woolies stays');assert.deepEqual(await inList(s,null),['Bread','Eggs','Milk'],'nothing she said is lost');
 const s2=await user(onboard);const r2=await unload(s2,null,{text:'Milk, eggs, bread.',via:'text'},NOW);await undoRouting(s2,r2.dumpId);
 assert.equal(await listOf(s2,'Groceries'),undefined,'the list it started is gone');assert.equal((await inList(s2,null)).length,3);
 const cap=await s2.get('captures',r2.dumpId);assert.equal(cap.text,'Milk, eggs, bread.','the original capture is kept');
});
test('flow: the ribbon with a deadline and a budget is one task, and no list',async()=>{
 const s=await user(onboard);const r=await unload(s,null,{text:'Buy the ribbon before Thursday and keep it under $10.',via:'text'},NOW);
 assert.equal(r.added.length,1);assert.equal(r.routed,null);assert.equal((await ensureProfile(s)).lists.length,2);
 const t=await s.get('tasks',r.added[0].id);assert.equal(t.dueAt,'2026-12-03');assert.match(t.sorted.originalInput,/under \$10/);
});
test('flow: cake things stay with the cake; each takeaway order is kept; Leo’s camp is its own list; no-list makes one reminder',async()=>{
 const s=await user([...onboard,{id:'cake',title:'Cake prep for Saturday',icon:'🍽️'},{id:'mia',title:"Mia's camp",icon:'🎒'}]);
 const p=await ensureProfile(s);await s.update('profiles',p.id,{lastRoute:{listId:'cake',at:NOW.toISOString()}});
 await unload(s,null,{text:'I need milk for the cake and batteries for the kitchen scales.',via:'text'},NOW);
 assert.deepEqual(await inList(s,'cake'),['Batteries for the kitchen scales','Milk for the cake']);assert.equal(await listOf(s,'Groceries'),undefined);
 await unload(s,null,{text:'Jo wants tofu laksa, I want noodles and Lee wants rice.',via:'text'},NOW);
 const t=await listOf(s,'Takeaway order');assert.deepEqual(await inList(s,t.id),['Jo: tofu laksa','Lee: rice','Me: noodles']);
 await unload(s,null,{text:"Hat and torch for Leo's camp",via:'text'},NOW);
 const leo=await listOf(s,"Leo's camp");assert.deepEqual(await inList(s,leo.id),['Hat','Torch']);assert.deepEqual(await inList(s,'mia'),[]);
 const before=(await s.list('tasks')).length;const r=await unload(s,null,{text:"Don't make a list; remind me to buy milk and bread at five",via:'text'},NOW);
 assert.equal((await s.list('tasks')).length,before+1,'one reminder');assert.equal(r.routed.groups.length,0);
 const dad=await unload(s,null,{text:'Start a list called Dad’s visit',via:'text'},NOW);assert.ok(await listOf(s,'Dad’s visit'),'an empty list she asked for');assert.equal(dad.routed.groups[0].created,true);
});
test('flow: a retry after an interrupted save finishes the job: one list, one copy of each, nothing orphaned',async()=>{
 const s=await user(onboard);const p=await ensureProfile(s);
 // The first attempt got as far as starting Groceries and filing Milk before it was cut off.
 await s.update('profiles',p.id,{lists:[...p.lists,{id:'g1',title:'Groceries',icon:'🛒',order:9}]});
 const first=await unload(s,null,{text:'Milk',via:'text'},NOW);await s.update('tasks',first.added[0].id,{listId:'g1'});
 await unload(s,null,{text:'Milk, eggs, bread.',via:'text'},NOW);
 assert.equal((await ensureProfile(s)).lists.filter(l=>l.title==='Groceries').length,1);assert.deepEqual(await inList(s,'g1'),['Bread','Eggs','Milk']);
 assert.equal((await s.list('tasks',{where:[{column:'status',value:'open'}]})).length,3,'no stray copies anywhere');
});
test('a pasted school notice keeps its ordinary reading: its gear list is not turned into a packing list',()=>{
 assert.equal(plan('Year 5 camp is on 18 December. Permission forms are due 10 December. Payment of $180 is due 12 December. Students need a sleeping bag, water bottle and enclosed shoes.').kind,'none');
 assert.equal(plan('Students need a sleeping bag and a torch').kind,'none','a sentence about what someone needs is not a list');
});
test('one responsibility with a shared verb stays one task, even with an occasion',()=>{
 assert.equal(plan('Can you handle buying gifts and cards for classmates birthday parties before Friday 09:00?').kind,'none');
 assert.equal(plan("Hat and torch for Leo's camp").kind,'route','separate things still make a list');
});

// Everyday grocery captures make or use the grocery list: the shop itself, and items without commas. Never Night Time.
test('the grocery shop and comma-less grocery items go to her grocery list (started if need be), never Night Time',async()=>{
 const {MemoryBackend}=await import('../lib/bear/store/memory.ts');const {ensureProfile,saveProfile}=await import('../lib/bear/services/profile.ts');
 const {unload,saveLists}=await import('../lib/bear/board/service.ts');const {brainView}=await import('../lib/bear/rre/service.ts');
 const NOW=new Date('2026-11-30T09:00:00+11:00');
 const cases={'groceries':'Do the grocery shop','Weekly shop':'Do the weekly shop','Grocery shopping':'Do the grocery shopping','Pick up groceries on the way home':'Pick up groceries on the way home',
  'Order groceries for Thursday':'Order groceries for Thursday','milk eggs bread':'Milk','need milk eggs and bread':'Eggs'};
 for(const [text,title] of Object.entries(cases)){
  const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
  await saveLists(s,{lists:[{id:'night',title:'Night Time',icon:'🌙'},{id:'calls',title:'Phone Calls',icon:'📞'},{id:'time',title:'When I Have Time',icon:'✨'}]});
  const r=await unload(s,null,{text,via:'text'},NOW);assert.ok(r.routed?.groups[0]?.created,`${text}: Groceries started`);
  const b=await brainView(s,NOW);const g=b.categories.find(c=>c.title==='Groceries');assert.ok(g?.items.some(i=>i.title===title),`${text} → Groceries`);
  assert.equal(b.categories.find(c=>c.id==='night').items.length,0,`${text}: nothing in Night Time`);
 }
});
test('"shop" alone, or the shop plus something else, is read the usual way; a single item is not a list',async()=>{
 const {groceryShop,groceryRun}=await import('../lib/bear/lists/router.ts');
 assert.equal(groceryShop('Shop'),null);assert.equal(groceryShop('Go to the shop'),null);assert.equal(groceryShop('Groceries and call mum'),null);
 assert.equal(groceryRun('buy milk'),null);assert.equal(groceryRun('Call Mum'),null);assert.equal(groceryRun('milk, eggs'),null,'commas use the ordinary list reading');
});
test('a list set’s catch-all never leaks: unplaceable things go to her general list, not whichever list is first',async()=>{
 const {MemoryBackend}=await import('../lib/bear/store/memory.ts');const {ensureProfile,saveProfile}=await import('../lib/bear/services/profile.ts');
 const {unload,saveLists}=await import('../lib/bear/board/service.ts');const {brainView}=await import('../lib/bear/rre/service.ts');const NOW=new Date('2026-11-30T09:00:00+11:00');
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 await saveLists(s,{lists:[{id:'night',title:'Night Time',icon:'🌙'},{id:'calls',title:'Phone Calls',icon:'📞'},{id:'time',title:'When I Have Time',icon:'✨'}]});
 await unload(s,null,{text:'Fix the fence\nMow the lawn',via:'text'},NOW);const b=await brainView(s,NOW);
 assert.deepEqual(b.categories.find(c=>c.id==='time').items.map(i=>i.title).sort(),['Fix the fence','Mow the lawn']);
 assert.equal(b.categories.find(c=>c.id==='night').items.length,0);
});
test('a colon in a time, or a request, is never a list heading (found by the 30,000-evaluation harness)',async()=>{
 const {planCapture}=await import('../lib/bear/lists/router.ts');
 for(const t of ['Can you handle walk the dog by Wednesday 9:00? I am working most of the day.','Pick up Leo at 3:30: bring his hat','Need to: call the bank, pay rent','Dentist 10:15: bring the referral'])
  assert.ok(planCapture(t,[],null,'2026-11-23').kind==='none'||!planCapture(t,[],null,'2026-11-23').groups.some(g=>g.action==='create'),t);
 const ok=planCapture('Launch checklist: proofread page, confirm support cover',[],null,'2026-11-23');assert.equal(ok.groups[0].title,'Launch checklist');
});
