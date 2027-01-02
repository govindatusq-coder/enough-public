// Drop Bear names what went where; shopping is sorted by kind (groceries, presents, waiting for a sale, other things to
// buy); and the people in her life are worked out from her own words, each with the jobs about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {brainView,placedIn} from '../lib/bear/rre/service.ts';
import {planCapture} from '../lib/bear/lists/router.ts';
import {giftFor,shopKind} from '../lib/bear/lists/shop.ts';
import {circleOf,hidePerson,peopleIn,peopleView} from '../lib/bear/people/circle.ts';

const NOW=new Date('2027-01-02T09:00:00+11:00');
const backend=new MemoryBackend();let n=0;
async function sarah(extra={}){const s=backend.for(`5b0b5b0b-0000-4000-8000-${String(++n).padStart(12,'0')}`);await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true,...extra});return s;}
const drop=(s,text)=>dropBear(s,null,{text,via:'text'},{},NOW);
const listOf=async(s,title)=>{const b=await brainView(s,NOW);const c=b.categories.find(x=>x.items.some(i=>i.title===title));return c?.title??null;};

test('what kind of shopping it is, and who a present is for',()=>{
 const cases={'Buy a birthday present for Mum':'gift','Christmas present for my sister Kate':'gift','Buy a new vacuum when it goes on sale':'sale',
  'Wait for the Dyson to be on sale':'sale','Get Jack new school shoes':'buy','Order printer ink':'buy','Pick up a new kettle from Kmart':'buy',
  'Get the car serviced':null,'Pick up Mia from school':null,'Get my eyes tested':null,'Get a quote for the fence':null,'Pay the water bill':null,
  'Order pizza for dinner':null,'Grab a coffee with Sam':null,'Get Bron to call the plumber':null,'Gift ideas for Peter':null};
 for(const [t,k] of Object.entries(cases))assert.equal(shopKind(t),k,t);
 assert.equal(giftFor('Buy a birthday present for Mum'),'Mum');
 assert.equal(giftFor('Christmas present for my sister Kate'),'Kate');
 assert.equal(giftFor('Buy a wedding gift for Tom and Ali'),'Tom and Ali');
 assert.equal(giftFor("Dad's birthday present"),'Dad');
 assert.equal(giftFor('Buy a Christmas present'),null);
});

test('lists by kind: wait for a sale, things to buy, presents for one person; groceries stay groceries',()=>{
 const one=(t,lists=[])=>{const d=planCapture(t,lists,null,'2027-01-02',NOW);return d.kind==='route'?d.groups.map(g=>`${g.title}${g.sub?'/'+g.sub:''}:${(g.members||[]).map(m=>m.title).join('|')}`):[];};
 assert.deepEqual(one('Buy a new vacuum when it goes on sale'),['Wait for a sale:Buy a new vacuum when it goes on sale']);
 assert.deepEqual(one('Wait for the Dyson to be on sale',[{id:'w',title:'Wait for a sale',members:['Vacuum'],preference:false}]),['Wait for a sale:Wait for the Dyson to be on sale']);
 assert.deepEqual(one('Need to buy: a kettle, new runners, printer ink'),['Things to buy:Kettle|New runners|Printer ink']);
 assert.deepEqual(one('Need to buy: milk, eggs, bread'),['Groceries:Milk|Eggs|Bread']);
 assert.deepEqual(one('Presents for Kate: lego, a book'),['Gift ideas/Kate:Lego|Book']);
 assert.deepEqual(one('milk, eggs and bread'),['Groceries:Milk|Eggs|Bread']);
 // A present or a thing to buy stays a job of its own (Bear's help with it still comes).
 assert.deepEqual(one('Buy a birthday present for Mum'),[]);
 assert.deepEqual(one('Get Jack new school shoes'),[]);
});

test('a present, a kettle or a wait-for-a-sale never lands in the grocery list; her shopping lists take them',async()=>{
 const s=await sarah();
 await drop(s,'milk, eggs and bread');
 await drop(s,'Buy a birthday present for Mum');
 await drop(s,'Buy a new kettle');
 assert.equal(await listOf(s,'Milk'),'Groceries');
 assert.notEqual(await listOf(s,'Buy a birthday present for Mum'),'Groceries');
 assert.notEqual(await listOf(s,'Buy a new kettle'),'Groceries');
 await drop(s,'Gift ideas for Peter: lego, a book');
 await drop(s,'Need to buy: runners, printer ink');
 await drop(s,'Christmas present for my sister Kate');
 await drop(s,'Pick up a new kettle from Kmart');
 assert.equal(await listOf(s,'Christmas present for my sister Kate'),'Gift ideas');
 assert.equal(await listOf(s,'Pick up a new kettle from Kmart'),'Things to buy');
 assert.equal(await listOf(s,'Milk'),'Groceries');
});

test('Drop Bear can say which list each new thing went to (the same list Bear Brain shows it in)',async()=>{
 const s=await sarah();
 await drop(s,'Gift ideas for Peter: lego');
 const r=await drop(s,'Buy a present for my sister Kate\nCall the dentist');
 const placed=await placedIn(s,r.added.map(a=>a.id),NOW);
 assert.equal(Object.keys(placed).length,r.added.length);
 const gift=r.added.find(a=>/present/i.test(a.title));
 assert.equal(placed[gift.id].title,'Gift ideas');
 for(const a of r.added)assert.equal(placed[a.id].title,await listOf(s,a.title),a.title);
 assert.deepEqual(await placedIn(s,[],NOW),{});
});

test('who a job is about, from her words only',()=>{
 const who=t=>peopleIn(t,['Jack']).map(p=>p.relation?`${p.name}(${p.relation})`:p.name);
 assert.deepEqual(who('Christmas present for my sister Kate'),['Kate(sister)']);
 assert.deepEqual(who('Buy a birthday present for Mum'),['Mum(mum)']);
 assert.deepEqual(who('Call Jo about Saturday'),['Jo']);
 assert.deepEqual(who('Email my boss about leave'),['My boss(boss)']);
 assert.deepEqual(who('Kate, my sister, wants the recipe'),['Kate(sister)']);
 assert.deepEqual(who('Get Jack new school shoes'),['Jack']);
 for(const t of ['Pop the bins out','Call Telstra about the bill','Book Dr Smith','Pay the rego','Buy a Christmas present','Pick up the parcel on Monday'])assert.deepEqual(who(t),[],t);
});

test('the people in her life: family first, each with the jobs about them; nothing sent, a wrong one can be removed',async()=>{
 const s=await sarah({people:[{role:'child',name:'Lily'}]});
 await drop(s,'Christmas present for my sister Kate');
 await drop(s,'Call Kate about Boxing Day');
 await drop(s,'Sign Lily up for swimming');
 await drop(s,'Email my boss about leave');
 await drop(s,'Lunch with Priya on Friday');
 const {people}=await peopleView(s,NOW);
 const by=Object.fromEntries(people.map(p=>[p.name,p]));
 assert.equal(by.Kate.relation,'sister');assert.equal(by.Kate.group,'family');
 assert.equal(by.Kate.jobs.length,2,JSON.stringify(by.Kate.jobs));
 assert.equal(by.Lily.group,'family');assert.ok(by.Lily.jobs.some(j=>/swimming/i.test(j.title)));
 assert.equal(by['My boss'].group,'work');
 assert.ok(by.Priya);
 assert.equal(people[0].group,'family');
 assert.ok(!people.some(p=>p.name==='Sarah'),'she is not in her own list');
 const after=await hidePerson(s,'Priya',NOW);
 assert.ok(!after.people.some(p=>p.name==='Priya'));
 assert.ok((await peopleView(s,NOW)).people.some(p=>p.name==='Kate'),'removing one keeps the rest');
 const tasks=await s.list('tasks');assert.ok(tasks.every(t=>!('peopleHidden' in t)));
});

test('someone seen once in a finished job is not listed; a profile person with no jobs is',()=>{
 const profile={name:'Sarah',people:[{role:'partner',name:'Tom'}],knownPeople:[],household:[],family:[]};
 const old={id:'a',title:'Call Jo back',status:'done',updatedAt:'2026-12-20T00:00:00Z'};
 const c=circleOf(profile,[old],NOW);
 assert.deepEqual(c.map(p=>p.name),['Tom']);
 assert.equal(c[0].group,'family');
});
