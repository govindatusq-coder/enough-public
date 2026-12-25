// Drop Bear files each thing in the list for its area of life (Work, Wellbeing, Family, Home, Money, Goals), whether her lists
// are Bear's own areas, her own names (groceries go on her Groceries list, started if need be), or Bear's when-and-how lists with Work and Wellbeing added. Drinking more water is
// wellbeing, never Work, even after she has moved unrecognised jobs into Work. And the first step fits the thing.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {brainView,detailView} from '../lib/bear/rre/service.ts';
import {listsForStyle} from '../lib/bear/adaptive/lists.ts';
import {STARTER_LISTS} from '../lib/bear/board/logic.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {kindOf} from '../lib/bear/rre/model.ts';

const NOW=new Date('2026-12-25T09:00:00+10:00');const AT=NOW.toISOString();
const CORPUS=[
// Work (academic, clinical, office)
['Update SWP onboarding course','W'],['Update cpd logs on APS website','W'],['Honours project descriptions - for Aayla','W'],
['Submit umbrella review for publication','W'],['Submit group TBD paper','W'],['Mark the PSY101 essays','W'],['Finish marking by Friday','W'],
['Write the ethics application','W'],['Respond to reviewer comments on the manuscript','W'],['Prepare lecture slides for week 3','W'],
['Email the honours students about their drafts','W'],['Book a meeting with the head of school','W'],['Grant application due 15 March','W'],
['Review the journal article for Psych Bulletin','W'],['Timesheet','W'],['Submit my leave form','W'],['Performance review prep','W'],
['Supervision session notes for Jess','W'],['Clinical notes for Tuesday clients','W'],['Renew my AHPRA registration','W'],
['Finish the quarterly report for my manager','W'],['Send the invoice to the client','W'],['Prepare the board presentation','W'],
['Reply to work emails','W'],['Update my LinkedIn profile','W'],['Conference abstract due Monday','W'],['Upload grades to Moodle','W'],
['Check the unit outline for next semester','W'],['Book room for the lab meeting','W'],['Teaching evaluation survey','W'],
// Wellbeing
['Drink more water in 2027','B'],['Drink 2 litres of water a day','B'],['Go to the gym 3 times a week','B'],['Walk 10,000 steps','B'],
['Book a massage','B'],['Meditate for 10 minutes each morning','B'],['Go to bed earlier','B'],['Get more sleep','B'],['Book my mammogram','B'],
['Skin check with the dermatologist','B'],['Book a physio appointment for my back','B'],['See my psychologist','B'],['Yoga on Saturday','B'],
['Eat more vegetables','B'],['Cut back on sugar','B'],['Drink less wine','B'],['Take my vitamins','B'],['Stretch every night','B'],
['Book a pap smear','B'],['Get my blood test done','B'],['Make a GP appointment for my headaches','B'],['Go for a run','B'],
['Swim laps at the pool','B'],['Less screen time before bed','B'],['Journal every day','B'],['Book a haircut for me','B'],
['Get my eyes tested','B'],['Lose 5 kg','B'],['Quit vaping','B'],['Book a facial','B'],['Pilates class Thursday','B'],['Self care day','B'],
['Refill my prescription','B'],['Dentist check up for me','B'],['Mental health day','B'],
// Family, kids and social
['Book the dentist for Leo','F'],['Mia needs a gold coin for free dress day','F'],['Email Mrs Patel about the excursion form','F'],
['Sign the permission slip','F'],['Buy a present for Grandma’s birthday','F'],['RSVP to Ava’s party','F'],['Pick up the kids from swimming','F'],
['Organise Leo’s birthday party','F'],['Call Mum','F'],['Book vacation care for the holidays','F'],['Buy school shoes for Mia','F'],
['Parent teacher interviews next week','F'],['Pay the school fees','M'],['Get Leo’s immunisations','F'],['Plan the family holiday','F'],
['Dinner with Sarah and Tom Saturday','F'],['Send a thank you card to Jo','F'],['Book the babysitter for Friday','F'],['Check on Dad at the nursing home','F'],
['Soccer registration for Leo','F'],['Buy a gift for the teacher','F'],['Catch up with Kate for coffee','F'],
// Home and household
['Call the plumber about the leaking tap','H'],['Clean the gutters','H'],['Mow the lawn','H'],['Milk','S'],['Bread','S'],['Buy toilet paper','S'],
['Do the laundry','H'],['Vacuum the lounge','H'],['Declutter the wardrobe','H'],['Fix the fence','H'],['Book the carpet cleaner','H'],
['Meal plan for the week','H'],['Defrost the chicken','H'],['Take the bins out','H'],['Renew car rego','H'],['Book a car service','H'],
['Take the dog to the vet','H'],['Buy dog food','S'],['Replace the smoke alarm battery','H'],['Clean out the fridge','H'],['Change the sheets','H'],
// Money
['Pay the water bill $90','M'],['Do my tax return','M'],['Check the bank statement','M'],['Renew home insurance','M'],['Pay council rates','M'],
['Set up a budget','M'],['Transfer money to savings','M'],['Claim the Medicare rebate','M'],['Cancel the Netflix subscription','M'],['Pay the credit card','M'],
// Personal goals
['Learn Spanish','G'],['Read 20 books this year','G'],['Learn to play the piano','G'],['Write a novel one day','G'],['Start a vegetable garden','G'],
['Do a pottery course','G'],['Run a half marathon in 2027','B'],['Travel to Japan someday','G'],['Learn to sew','G'],['Start a podcast','G'],
];
const SETUPS={
 'Bear’s areas':{lists:()=>listsForStyle('areas'),style:'areas',want:{W:'Work',B:'My Wellbeing',F:'Family',H:'Home',M:'Money',G:'Personal Goals',S:'Groceries'}},
 'her own names':{lists:()=>['Work','Kids & Family','Home','Money','Wellbeing','Goals'].map((t,i)=>({id:`c${i}`,title:t,icon:'📝',order:i})),style:'custom',want:{W:'Work',B:'Wellbeing',F:'Kids & Family',H:'Home',M:'Money',G:'Goals',S:'Groceries'}},
 'when-and-how lists plus Work and Wellbeing':{lists:()=>[{id:'w1',title:'Work',icon:'💼',order:-2},...STARTER_LISTS.map(l=>({...l})),{id:'w2',title:'Wellbeing',icon:'🩺',order:20}],style:null,want:null},
};
async function placed(setup,extra={}){
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const p=await ensureProfile(s);
 await s.update('profiles',p.id,{lists:setup.lists(),listStyle:setup.style,onboardingComplete:true,name:'Sam',...extra});
 const made=[];
 for(const [text,g] of CORPUS){const before=new Set((await openTasks(s)).map(t=>t.id));await dropBear(s,null,{text,via:'text'},{},NOW);made.push({text,g,id:(await openTasks(s)).map(t=>t.id).find(id=>!before.has(id))});}
 const b=await brainView(s,NOW);const where=new Map();for(const c of b.categories)for(const i of c.items)if(!where.has(i.id))where.set(i.id,c.title);
 return {s,b,made,where};
}
for(const [name,setup] of Object.entries(SETUPS)){
 test(`every thing lands in the list for its area of life (${name})`,async()=>{
  const {made,where}=await placed(setup);const wrong=[];
  for(const m of made){const got=where.get(m.id)||'(none)';
   const ok=setup.want?setup.want[m.g]===got:m.g==='W'?got==='Work':m.g==='B'?got==='Wellbeing':!['Work','Wellbeing'].includes(got);
   if(!ok)wrong.push(`[${m.g}] ${m.text} → ${got}`);}
  assert.deepEqual(wrong,[]);
 });
}
test('moving unrecognised jobs into Work never sends drinking water to Work (a single shared word or "general" proves nothing)',async()=>{
 const s=new MemoryBackend().for(globalThis.crypto.randomUUID());const p=await ensureProfile(s);
 await s.update('profiles',p.id,{lists:SETUPS['her own names'].lists(),listStyle:'custom',onboardingComplete:true,name:'Sam',
  listLearning:[{word:'2027',listId:'c0',n:3,at:AT},{word:'more',listId:'c0',n:2,at:AT},{word:'water',listId:'c0',n:2,at:AT}],
  adaptive:{category:[{key:'d:general',listId:'c0',n:4,explicit:true,at:AT},{key:'pd:general|general',listId:'c0',n:4,explicit:true,at:AT}],corrections:[],strategy:{}}});
 for(const text of ['Drink more water in 2027','Update the family calendar'])await dropBear(s,null,{text,via:'text'},{},NOW);
 const b=await brainView(s,NOW);const at=Object.fromEntries(b.categories.flatMap(c=>c.items.map(i=>[i.title,c.title])));
 assert.equal(at['Drink more water in 2027'],'Wellbeing');assert.equal(at['Update the family calendar'],'Kids & Family');
 const water=b.items.find(i=>i.title==='Drink more water in 2027');assert.equal(water.statusLabel,'At your own pace','a habit is never “Ready for action”');
});
test('Bear’s first step fits the thing: habits are goals, health checks are bookings, collecting the kids isn’t shopping',()=>{
 const k=t=>kindOf(t,t,null);
 for(const t of ['Drink more water in 2027','Get more sleep','Eat more vegetables','Lose 5 kg','Go to the gym 3 times a week','Read 20 books this year','Learn Spanish'])assert.equal(k(t),'aspiration',t);
 for(const t of ['Book my mammogram','Skin check with the dermatologist','Get my eyes tested','Get my blood test done','Get Leo’s immunisations','Book a facial'])assert.equal(k(t),'appointment',t);
 for(const t of ['Pick up the kids from swimming','Mia needs a gold coin for free dress day'])assert.notEqual(k(t),'acquire',t);
 assert.equal(k('Buy school shoes for Mia'),'acquire');assert.equal(k('Buy a present for Grandma’s birthday'),'gifts');
});
test('no “what’s needed and the budget” plan for everyday jobs, her own work or a catch-up',async()=>{
 const {s,made}=await placed(SETUPS['Bear’s areas']);
 for(const text of ['Do the laundry','Take the bins out','Mow the lawn','Finish marking by Friday','Prepare lecture slides for week 3','Dinner with Sarah and Tom Saturday','Yoga on Saturday','RSVP to Ava’s party']){
  const d=await detailView(s,made.find(m=>m.text===text).id,NOW);assert.equal(d.current?.who,'you',`${text}: ${d.current?.text}`);
 }
 const party=await detailView(s,made.find(m=>m.text==='Organise Leo’s birthday party').id,NOW);assert.equal(party.current?.who,'bear','a party still gets a plan');
});
