// Bear Systems (Proactive Help, Phase 1): the 144-system catalogue is complete and consistent; what she drops is matched by
// Bear's own rules (the spec's examples); one quiet suggestion appears only when it should; and saying yes builds a system
// without duplicating anything.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {SYSTEMS,systemById} from '../lib/bear/systems/catalogue.ts';
import {matchTitles,personIn} from '../lib/bear/systems/match.ts';
import {suggestFor,systemSheet,saveSystem,declineSystem,setProactive,DAILY_CAP} from '../lib/bear/systems/service.ts';
import {CATEGORIES} from '../lib/bear/systems/types.ts';
import {DOMAINS} from '../lib/bear/adaptive/attributes.ts';
import catalogue from '../lib/bear/lists/catalogue.json' with {type:'json'};

const NOW=new Date('2026-12-08T09:00:00+11:00');   // a Tuesday morning in Sydney
const NAMES=`Anchor Meals|Staples Groceries|Weekly Meal Rotation|Emergency Meals|Freezer Inventory|Pantry Essentials|Lunchbox Rotation|Family Food Preferences|Household Consumables|Bulk Buying|Supermarket Specials|Entertaining Menu|Gift Ideas|Birthday Calendar|Christmas Planning|Family Traditions|Social Catch-ups|Thank You List|Family Wishlist|Children’s Friends|Relationship Check-ins|Hosting Checklist|Family Adventures|Important Anniversaries|Weekly Review|Weekly Reset|Sunday Preparation|Morning Launchpad|Evening Reset|Tomorrow’s Essentials|Monthly Review|Term Planning|Seasonal Reset|Busy Week Survival|Low Energy Day|Things I Can Stop Doing|School Essentials|School Calendar|School Holiday Planning|Children’s Clothing Sizes|Growing Out Of|Extracurricular Activities|Children’s Health|School Forms|Parenting Questions|Children’s Milestones|Babysitter Information|Children’s Birthday Parties|Back-to-School System|Things to Teach My Children|Master Travel List|Weekend Away|International Travel|Before We Leave|Returning Home|Family Day Out|Travel Wishlist|Travel Preferences|Children’s Travel Kit|Beach or Pool Bag|Camping Checklist|Work Travel|Home Maintenance Calendar|Things That Need Fixing|Trusted Tradespeople|Appliance Register|Cleaning Rotation|Decluttering Projects|Donate or Sell|Home Improvement Ideas|Garden Calendar|Car Maintenance|Emergency Household Information|Household Replacement List|Annual Renewals|Subscription Review|Upcoming Large Expenses|Family Budget Calendar|Tax Preparation|Insurance Review|Returns and Refunds|Reimbursements|Price Watch|Important Documents|Things Worth Saving For|Money Leaks|Preventative Health Calendar|Prescription Renewals|Questions for My Doctor|Personal Care Calendar|Restorative Activities|Five-Minute Breaks|Personal Wishlist|Books to Read|Things That Make Me Happy|When I’m Overwhelmed|Personal Goals|Things Just for Me|Work Week Preparation|Meeting Preparation|Career Opportunities|Professional Achievements|Professional Development|Work Conversations|Work Wardrobe|Work Bag Essentials|Leave Preparation|Returning from Leave|Networking Follow-ups|Things to Delegate at Work|Shared Household Responsibilities|Things I’m Waiting On|Things Others Can Own|Family Decisions|Partner Handover|Default Parent Responsibilities|Caregiving Coordination|Things Only I Know|Things I Keep Having to Remind People About|Responsibilities to Renegotiate|Outsourcing Opportunities|Pet Care Calendar|Pet Food and Supplies|Veterinary Appointments|School Camp Preparation|School Holiday Care|Teacher Gifts and Appreciation|Children’s Equipment and Activity Supplies|Children’s Chores and Responsibilities|Clothing and Seasonal Wardrobe|Family Medical Appointments|Household Medicines and First Aid|Elderly Parent Support|Household Bills and Payments|Vehicle Registration and Insurance|Appliance Warranties|Digital Accounts and Subscriptions|Wills and Legal Administration|Moving House|Household Emergency Preparedness|Long Weekend Preparation|Errand Bundling|Upcoming Life Transitions|Household Handover and Continuity`.split('|');

async function person({on=true,household}={}){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});
 if(on)await setProactive(s,{on:true,...(household?{household}:{}),via:'onboarding'},NOW);return s;
}
async function drop(s,text){const r=await unload(s,null,{text,via:'text'},NOW);
 const items=[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added),...r.already].filter(x=>x.title);return {r,items,sug:await suggestFor(s,items,NOW)};}

test('the catalogue: all 144 systems, numbered 001–144, named exactly as supplied, with every field defined', ()=>{
 assert.equal(SYSTEMS.length,144);
 assert.deepEqual(SYSTEMS.map(s=>s.id),Array.from({length:144},(_,i)=>String(i+1).padStart(3,'0')));
 assert.deepEqual(SYSTEMS.map(s=>s.name),NAMES);
 assert.equal(new Set(SYSTEMS.map(s=>s.key)).size,144,'no two systems share a key');
 const cats=new Set(CATEGORIES.map(c=>c.key)),ctx=new Set(catalogue.types.map(t=>t.ctx));
 for(const s of SYSTEMS){
  const at=`${s.id} ${s.name}`;
  assert.ok(['collection','replenishment','routine','anticipation','responsibility'].includes(s.kind),at);
  for(const f of ['purpose','removes','offer','build','title','save','prep'])assert.ok(s[f]?.trim(),`${at}: ${f}`);
  for(const f of ['examples','words','ask','cats','minimum','personalise','safe','prohibited','can','notify','suppress','learns','connects','contexts'])assert.ok(s[f].length,`${at}: ${f}`);
  assert.ok(Object.values(s.triggers).some(Boolean),`${at}: triggers`);
  assert.ok(s.cats.every(c=>cats.has(c)),`${at}: onboarding categories`);
  assert.ok(s.connects.every(c=>systemById(c)&&c!==s.id),`${at}: connections point at other real systems`);
  assert.ok(s.contexts.every(c=>ctx.has(c)),`${at}: list catalogue contexts exist (one vocabulary, not two)`);
  assert.ok(DOMAINS.includes(s.domain),`${at}: an existing attribute domain`);
  if(s.kind==='replenishment'||s.kind==='routine'||s.use==='checklist')assert.ok(s.items.length||s.person,`${at}: template items`);
  assert.ok(s.prohibited.some(p=>/who in the household/.test(p)),`${at}: never assumes who does it`);
  assert.ok(matchTitles(s.examples.slice(0,1)).some(m=>m.system.id===s.id),`${at}: its own first example points to it`);
 }
});

test('the spec’s examples are matched by Bear’s own rules', ()=>{
 const best=(t,c={})=>matchTitles(Array.isArray(t)?t:[t],{weekday:'Tuesday',...c})[0];
 assert.equal(best(['Milk','Eggs','Bread','Washing powder']).system.id,'002');
 assert.ok(matchTitles(['Milk','Eggs','Bread','Washing powder']).some(m=>m.system.id==='009'),'household consumables also seen');
 const emma=best('Emma wants a bike for her birthday');assert.equal(emma.system.id,'013');assert.equal(emma.person,'Emma');
 const swim=best('Easy dinner because swimming finishes late');assert.equal(swim.system.id,'042');assert.equal(swim.activity,'swimming');assert.equal(swim.day,'Tuesday');
 assert.ok(matchTitles(['Easy dinner because swimming finishes late']).some(m=>m.system.id==='004'),'emergency meals also seen');
 const mel=best('Pack for Melbourne');assert.equal(mel.system.id,'051');assert.equal(mel.place,'Melbourne');
 assert.equal(best('Book car service').system.id,'072');
 assert.equal(best('Get organised for next week').system.id,'025');
 assert.equal(personIn('Ava’s party next week'),'Ava');assert.equal(personIn('Call the dentist'),null);
});

test('one quiet suggestion, worded as in the spec, under each example', async()=>{
 const s=await person();
 assert.equal((await drop(s,'Milk, eggs, bread, washing powder')).sug.line,'Would you like me to remember your usual groceries?');
 const g=await drop(s,'Milk, eggs, bread, washing powder');assert.equal(g.sug,null,'not twice for the same thing while it’s waiting');
 const s2=await person();
 const e=(await drop(s2,'Emma wants a bike for her birthday')).sug;assert.equal(e.line,'Save this to Emma’s gift ideas?');assert.equal(e.build,'Save to Emma’s gift ideas');
 const sheet=await systemSheet(s2,{systemId:'013',person:'Emma',taskIds:e.taskIds},NOW);assert.equal(sheet.question.text,'When is Emma’s birthday?');
 const s3=await person();const w=(await drop(s3,'Easy dinner because swimming finishes late')).sug;
 assert.equal(w.mode,'ask');assert.equal(w.line,'Does swimming usually happen on Tuesdays?');
 const s4=await person();assert.equal((await drop(s4,'Pack for Melbourne')).sug.line,'Want me to prepare your packing list?');
 const s5=await person();assert.equal((await drop(s5,'Book car service')).sug.line,'Want me to keep track of your car servicing?');
});

test('off until she turns it on: existing users see nothing new', async()=>{
 const s=await person({on:false});assert.equal((await drop(s,'Milk, eggs, bread')).sug,null);
 await setProactive(s,{on:true},NOW);assert.ok((await drop(s,'Bananas, yoghurt, cheese')).sug);
});

test('a household with no children is never offered a school system; one with school children is', async()=>{
 const solo=await person({household:['solo']});
 assert.equal((await drop(solo,'Make school lunches')).sug,null);
 assert.equal((await drop(solo,'New school shoes and a school hat')).sug,null);
 const fam=await person({household:['partner','primary']});
 assert.equal((await drop(fam,'Make school lunches')).sug?.systemId,'007');
 const pets=await person({household:['solo']});assert.equal((await drop(pets,'Buy dog food')).sug,null,'no pets, no pet supplies');
});

test('suppression: dismissed waits, three a day at most, a hard day stays quiet, three dismissals in a row rest a week', async()=>{
 const s=await person();
 const first=(await drop(s,'Book car service')).sug;await declineSystem(s,first.systemId,'dismiss',NOW);
 assert.equal((await drop(s,'Car service next month')).sug,null,'dismissed: not again for a while');
 const t=await person();const lines=['Milk, eggs, bread','Pack for Melbourne','Book car service','Get organised for next week'];
 const shown=[];for(const l of lines)shown.push((await drop(t,l)).sug);
 assert.equal(shown.filter(Boolean).length,DAILY_CAP,'three, then quiet for the day');
 const hard=await person();await saveProfile(hard,{dayMode:'wiped',dayModeSetAt:NOW.toISOString()});
 assert.equal((await drop(hard,'Book car service')).sug,null);
 const tired=await person();
 for(const l of ['Book car service','Pack for Melbourne','Get organised for next week']){const x=(await drop(tired,l)).sug;await declineSystem(tired,x.systemId,'dismiss',NOW);}
 const p=await ensureProfile(tired);assert.ok(Date.parse(p.proactive.pausedUntil)>NOW.getTime()+6*86400e3);
});

test('building: staples are remembered once, with where each came from; nothing is made a to-do', async()=>{
 const s=await person();const {sug}=await drop(s,'Milk, eggs, bread');
 const sheet=await systemSheet(s,{systemId:'002',taskIds:sug.taskIds},NOW);
 assert.deepEqual(sheet.captured.sort(),['Bread','Eggs','Milk']);assert.ok(sheet.suggested.includes('Butter')&&!sheet.suggested.includes('Milk'));
 const before=(await s.list('tasks',{})).length;
 const save=()=>saveSystem(s,{systemId:'002',items:[...sheet.captured.map(text=>({text,source:'captured'})),{text:'Butter',source:'template'}],taskIds:sug.taskIds,answer:{id:'shop_day',value:'Saturday'}},NOW);
 await save();await save();
 const p=await ensureProfile(s);const inst=p.systems['002'];
 assert.deepEqual(inst.items.map(i=>i.text),['Bread','Eggs','Milk','Butter'],'saved twice, kept once');
 assert.equal(inst.items[0].level,'observed');assert.equal(inst.items[3].level,'confirmed');
 assert.equal((await s.list('tasks',{})).length,before,'staples are not obligations');
 assert.deepEqual(p.facts.map(f=>[f.key,f.value,f.level,f.source]),[['shop_day','Saturday','confirmed','answer']]);
 assert.equal((await drop(s,'Bananas, yoghurt, cheese')).sug,null,'she has it: Bear doesn’t ask again');
});

test('building: a gift idea is filed in Emma’s gift ideas (one list, however often), and her birthday is kept', async()=>{
 const s=await person();const {sug}=await drop(s,'Emma wants a bike for her birthday');
 await saveSystem(s,{systemId:'013',person:'Emma',taskIds:sug.taskIds,answer:{id:'birthday',value:'2027-03-14'}},NOW);
 const p=await ensureProfile(s);const list=p.lists.find(l=>l.title==='Emma’s gift ideas');assert.ok(list);
 assert.equal((await s.get('tasks',sug.taskIds[0])).listId,list.id);
 assert.deepEqual(p.facts.map(f=>[f.subject,f.key,f.value]),[['Emma','birthday','2027-03-14']]);
 const two=await drop(s,'Emma would love a scooter');assert.equal(two.sug?.line,'Save this to Emma’s gift ideas?','a collection she has can take more');
 await saveSystem(s,{systemId:'013',person:'Emma',taskIds:two.sug.taskIds},NOW);
 assert.equal((await ensureProfile(s)).lists.filter(l=>l.title==='Emma’s gift ideas').length,1);
});

test('building: a packing list is made once as a checklist for this trip, and remembered for next time', async()=>{
 const s=await person();const {sug}=await drop(s,'Pack for Melbourne');
 const sheet=await systemSheet(s,{systemId:'051',taskIds:sug.taskIds,place:sug.place},NOW);assert.equal(sheet.title,'Packing list: Melbourne');
 const items=['Phone charger','Toiletries','Jacket'].map(text=>({text,source:'template'}));
 await saveSystem(s,{systemId:'051',place:'Melbourne',items,taskIds:sug.taskIds},NOW);await saveSystem(s,{systemId:'051',place:'Melbourne',items,taskIds:sug.taskIds},NOW);
 const p=await ensureProfile(s);const list=p.lists.find(l=>l.title==='Packing list: Melbourne');
 const inList=(await s.list('tasks',{})).filter(t=>t.listId===list.id).map(t=>t.title).sort();
 assert.deepEqual(inList,['Jacket','Phone charger','Toiletries']);
 assert.equal(p.systems['051'].items.length,3);
});

test('a routine question answered under the result is kept as she said it, and not asked again', async()=>{
 const s=await person();const {sug}=await drop(s,'Easy dinner because swimming finishes late');
 await saveSystem(s,{systemId:'042',activity:'swimming',answer:{id:'day',value:'Tuesday'},items:[{text:'Swimming: Tuesdays',source:'added'}]},NOW);
 const p=await ensureProfile(s);assert.deepEqual(p.facts.map(f=>[f.subject,f.key,f.value,f.level]),[['swimming','activity_day','Tuesday','confirmed']]);
 assert.notEqual((await drop(s,'Swimming finishes late again, easy dinner')).sug?.systemId,'042','the activity isn’t asked about again');
 assert.equal((await drop(s,'Soccer training runs late')).sug?.line,'Does soccer usually happen on Tuesdays?','another activity still gets its question');
 assert.ok(sug);
});
