// Bear Rhythm's synthetic test material (docs/bear-rhythm/results.md). Generated, deterministic, no real data.
// 1. positives(): 22 phrasings for each of the 144 responsibilities (3,168), from the library's own phrases with everyday
//    lead-ins, tails, capitals, a typo and Australian shorthand. This measures robustness to how people write a job down,
//    not real-world recall: the wording comes from the same vocabulary the matcher uses.
// 2. ADVERSARIAL: hand-written cases (negation, cancellation, ambiguity, one-offs, compounds, names, AU terms, misspellings,
//    health and money), each with the answer Bear should give, including "nothing".
// 3. households(): eight synthetic households' finished jobs over twelve weeks, with the routines planted in them.
import {PATTERNS} from '../../lib/bear/rhythm/library.ts';

const LEADS=['','Need to ','Remember to ','I need to ','gotta ','pls ','Must ','remind me to ','Reminder: ','we need to ','Don’t forget to ','todo '];
const TAILS=['',' today',' this weekend',' tmrw',' asap',' on Saturday',' next week',' again','!!',' this arvo'];
function typo(s){const w=s.split(' ');let i=-1,len=0;w.forEach((x,j)=>{if(x.length>len&&/^[a-z]+$/.test(x)){len=x.length;i=j;}});
 if(len<6)return null;const x=w[i];const k=Math.floor(x.length/2);w[i]=x.slice(0,k)+x[k+1]+x[k]+x.slice(k+2);return w.join(' ');}
const cap=s=>s.replace(/^./,c=>c.toUpperCase());
export function positives(perPattern=22){
 const out=[];
 for(const p of PATTERNS){
  const aliases=p.aliases;let n=0,i=0;const seen=new Set();
  while(n<perPattern&&i<perPattern*6){
   const a=aliases[i%aliases.length];const lead=LEADS[(i+p.id.charCodeAt(4))%LEADS.length];const tail=TAILS[(i*3+p.id.charCodeAt(3))%TAILS.length];
   let text=i%7===6?(typo(a)||a):a;
   text=(i%3===0?cap(lead+text):lead+text)+tail;
   if(i%5===4)text=text.toUpperCase();
   i++;if(seen.has(text.toLowerCase()))continue;seen.add(text.toLowerCase());out.push({text,expect:p.id,typo:i%7===0});n++;
  }
 }
 return out;
}

// [text, expected pattern id, or null for "Bear should say nothing", tag]
export const ADVERSARIAL=[
 // negation and cancellation
 ['Don’t need milk this week',null,'negation'],['No need to mow',null,'negation'],['Skip the bins this week',null,'negation'],
 ['Not buying bread',null,'negation'],['We don’t need petrol',null,'negation'],['Stop the dog food delivery',null,'negation'],
 ['Cancel the dentist',null,'cancel'],['Reschedule the physio',null,'cancel'],['Cancel the car service',null,'cancel'],
 // nothing to do with the library, or too vague to say
 ['Call Mum',null,'unknown'],['Email the principal',null,'unknown'],['Sort out the thing',null,'unknown'],['Book it',null,'unknown'],
 ['Check',null,'unknown'],['Pay',null,'unknown'],['Return the call to Jo',null,'lookalike'],['Tax invoice for the client',null,'lookalike'],
 ['Gas bill',null,'lookalike'],['Milk teeth fell out',null,'lookalike'],['Pool party for Ava',null,'lookalike'],['Rent a trailer',null,'lookalike'],
 ['Dinner with Sam',null,'lookalike'],['Work out what to do about Gran',null,'lookalike'],['Interest rates going up',null,'lookalike'],
 ['Internet is down again',null,'lookalike'],['Get the results',null,'ambiguous'],['Buy a new fridge',null,'unknown'],['Think about Christmas',null,'unknown'],
 ['Water',null,'ambiguous'],['Return library books',  'LB044','lookalike'],['Pack school bag','LB045','lookalike'],
 // Australian terms and shorthand
 ['Do a woolies run','LB001','au'],['Pick up script from the chemist','LB051','au'],['Renew rego','LB065','au'],['Top up opal','LB069','au'],
 ['Get the green slip','LB065','au'],['Book the kids into vac care','LB048','au'],['Servo on the way home','LB061','au'],['Dunny roll','LB010','au'],
 ['School pick up this arvo','LB068','au'],['Return and earn','LB034','au'],['Pay the council rates','LB079','au'],['WWCC renewal','LB140','au'],
 ['Lodge tax with mytax','LB081','au'],['Bin night','LB033','au'],['Kiss and drop','LB068','au'],['Book a GP appt','LB050','au'],
 ['Pressie for Ava','LB109','au'],['Xmas shopping','LB115','au'],['Chemist pick up','LB051','au'],['Fill up the ute','LB061','au'],
 // misspellings
 ['grocerys','LB001','typo'],['Perscription pick up','LB051','typo'],['vaccum the house','LB029','typo'],['Put out the recyling','LB034','typo'],
 ['Restock the medicaton','LB055','typo'],['Car registraton','LB065','typo'],['Book the dentst','LB049','typo'],['Do the laundary','LB025','typo'],
 ['Mow the lawm','LB089','typo'],['Wash the uniforns','LB026','typo'],
 // compound entries: two things, never merged into one
 ['Milk and petrol','compound','compound'],['Bins and recycling','compound','compound'],['Pick up script, then petrol','compound','compound'],
 ['Fruit and veg','LB004','not-compound'],['Meat and fish','LB005','not-compound'],
 // names (people, pets): kept, not matched
 ['Wash Lily’s uniforms','LB026','entity'],['Lily’s dentist appointment','LB049','entity'],['Book Biscuit in for the groomer','LB101','entity'],
 ['Buy a present for Grandma','LB109','entity'],['Take the dog to the vet','LB102','entity'],['Walk Rex','LB099?','entity'],
 // health and money
 ['Restock stimulant medication','LB055','health'],['Order more insulin','LB055','health'],['Pick up prescription','LB051','health'],
 ['Renew my script','LB052','health'],['Flu shot for the kids','LB054','health'],['Claim the physio from Medibank','LB056','health'],
 ['Pay rent','LB078','money'],['Pay the mortgage','LB077','money'],['Check the budget','LB080','money'],['Cancel Netflix','LB082?','money'],
 // explicit repeats are her own words, read elsewhere
 ['Bins out every Tuesday','LB033','explicit'],['Water the plants every Sunday','LB088','explicit'],
];

// ---------- households ----------
let seed=1;const rnd=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648;};
const pad=n=>String(n).padStart(2,'0');
function day(start,i){const d=new Date(`${start}T12:00:00Z`);d.setUTCDate(d.getUTCDate()+i);return d.toISOString().slice(0,10);}
function local(dayIso,h,tz){// a local clock time in tz → ISO instant (search the offset; handles daylight saving)
 for(const off of [-12,-11,-10,-9,-8,-7,-6,-5,-4,-3,-2,-1,0,1,2,3,4,5,6,7,8,9,10,11,12,13,14]){
  const t=new Date(`${dayIso}T${pad(h)}:15:00Z`);t.setUTCHours(t.getUTCHours()-off);
  const f=new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',hourCycle:'h23'}).formatToParts(t);
  const g=k=>f.find(x=>x.type===k).value;if(`${g('year')}-${g('month')}-${g('day')}`===dayIso&&Number(g('hour'))===h)return t.toISOString();}
 throw new Error('no time');}
const weekday=iso=>new Date(`${iso}T12:00:00Z`).getUTCDay();

/** Each household: done jobs (title, at), its time zone, and what Bear should find. */
export function households(){
 seed=7;const H=[];
 const mk=(name,tz,start,days,plan,expect)=>{const done=[];let n=0;
  for(let i=0;i<days;i++){const d=day(start,i);for(const [title,h] of plan(d,i,weekday(d)))done.push({taskId:`${name}-${n++}`,title,at:local(d,h,tz)});}
  H.push({name,tz,done,expect});};
 const noise=['Call Mum','Email school','Reply to Jo','Book swimming lessons','Sort the photos','Fix the gate'];
 // 1. Highly organised: Saturday morning groceries + petrol, pharmacy some weeks; Sunday evening meal plan; bins Tuesday night.
 mk('organised','Australia/Sydney','2026-09-05',84,(d,i,w)=>w===6?[['Groceries',9],['Get petrol',10],...(i%21===0?[['Pick up script',10]]:[]),...(i%14===7?[['Post the parcel',11]]:[])]
  :w===0?[['Plan meals for the week',19],['Make school lunches',20]]:w===2?[['Bins out',19]]:[],
  {routines:[{core:['LB001','LB061'],weekday:6,window:'morning'}],recur:{LB033:'week',LB001:'week'}});
 // 2. Affluent, time-poor: groceries delivered on any day; nothing done together.
 mk('time-poor','Australia/Melbourne','2026-09-05',84,(d,i)=>i%6===0?[['Online shop',21]]:i%17===0?[['Book the car in for a service',8]]:i%5===2?[[noise[i%6],13]]:[],
  {routines:[],recur:{}});
 // 3. Working mother, interrupted: groceries + petrol Thursday evenings most weeks, Saturday mornings the rest.
 mk('interrupted','Australia/Brisbane','2026-09-05',84,(d,i,w)=>{const wk=Math.floor(i/7);const thu=wk%4!==3;
  return (thu&&w===4)?[['Grocery shopping',18],['Fill up the car',18]]:(!thu&&w===6)?[['Groceries',10],['Petrol',11]]:w===1?[['School lunches',7]]:[];},
  {routines:[{core:['LB001','LB061'],weekday:4}],recur:{LB001:'week'}});
 // 4. Shift worker: every 9 days, groceries + petrol + pharmacy run after a night shift.
 mk('shift','Australia/Perth','2026-09-05',90,(d,i)=>i%9===0?[['Groceries',7],['Petrol',7],...(i%18===0?[['Collect prescription',8]]:[])]:i%4===1?[['Walk the dog',16]]:[],
  {routines:[{core:['LB001','LB061'],weekday:null}],recur:{}});
 // 5. Single parent: Saturday groceries, petrol and library books, with a dog walk most days (everyday, never a routine member).
 mk('single-parent','Australia/Adelaide','2026-09-05',84,(d,i,w)=>[...(w===6?[['Woolies',9],['Petrol',10],['Return library books',10]]:[]),...(i%7!==3?[['Walk the dog',17]]:[])],
  {routines:[{core:['LB001','LB061','LB044'],weekday:6}],recur:{LB044:'week'}});
 // 6. Shared care: kids every second week; the big shop and uniforms on those Sundays only.
 mk('shared-care','Australia/Sydney','2026-09-06',84,(d,i,w)=>w===0&&Math.floor(i/7)%2===0?[['Big shop',10],['Wash school uniforms',15],['Make school lunches',19]]:[],
  {routines:[{core:['LB001','LB026'],weekday:0}],recur:{LB026:'fortnight'}});
 // 7. Overload: many unrelated things every day, chosen at random. Any routine found here is a false association.
 const pool=PATTERNS.filter(p=>p.days!==1).slice(0,40).map(p=>p.aliases[0]);
 mk('overload','Australia/Sydney','2026-09-05',84,()=>{const k=4+Math.floor(rnd()*3);const s=new Set();while(s.size<k)s.add(pool[Math.floor(rnd()*pool.length)]);return [...s].map((t,j)=>[t,8+j*2]);},
  {routines:[],recur:{}});
 // 8. Inconsistent engagement: three weeks on, six weeks of nothing, three weeks on.
 mk('inconsistent','Australia/Hobart','2026-09-05',84,(d,i,w)=>{const wk=Math.floor(i/7);if(wk>=3&&wk<9)return [];return w===6?[['Groceries',9],['Get petrol',10]]:[];},
  {routines:[{core:['LB001','LB061'],weekday:6}],recur:{LB001:'week'}});
 return H;
}

// Everyday wording written separately from the library (not copied from its phrases), to show how often Bear stays quiet on
// words it doesn't know. Expected answers are what a person would say the job is; null where it's not one of the 144.
export const UNSEEN=[
 ['Grab a few things from Coles on the way home','LB001'],['Nip to Aldi','LB001'],['Restock the fridge','LB001'],['More milk','LB002'],
 ['Loaf of sourdough','LB003'],['Bananas and apples','LB004'],['Chicken thighs for Thursday','LB005'],['Run out of rice','LB006'],
 ['Muesli bars for the kids','LB007'],['New toothbrushes','LB008'],['Washing powder','LB009'],['Out of loo paper','LB010'],
 ['Biscuits for the dog','LB011'],['AA batteries','LB012'],['Work out dinners for next week','LB013'],['Cook a big batch of bolognese','LB014'],
 ['Make the kids’ lunches for tomorrow','LB015'],['Get the mince out of the freezer','LB018'],['Clean out the fridge before the shop','LB019'],
 ['Run the dishwasher before bed','LB022'],['Empty the dishwasher','LB023'],['Get a load of washing on','LB025'],['Wash Max’s school polo','LB026'],
 ['Strip the beds','LB027'],['Vacuum the lounge','LB029'],['Mop the kitchen floor','LB030'],['Scrub the shower screen','LB031'],
 ['Wheelie bins out tonight','LB033'],['Yellow bin out','LB034'],['Take the bags to the op shop','LB143'],['Sign the excursion note','LB038'],
 ['Pay the school camp invoice','LB039'],['Pick up the booklist stuff from Officeworks','LB040'],['New black school shoes for Ava','LB041'],
 ['Read with Leo for his reader','LB043'],['Library bag in for Wednesday','LB044'],['Book the kids’ dental check','LB049'],['Make a GP appointment','LB050'],
 ['Grab my script from the chemist','LB051'],['Need a new script from the GP','LB052'],['Book an eye test','LB053'],['Book flu jabs','LB054'],
 ['Running low on my tablets','LB055'],['Put the physio claim through','LB056'],['Chase my blood test results','LB057'],['Book a physio session','LB058'],
 ['Top up the first aid kit','LB059'],['More sunscreen for school bags','LB060'],['Tank’s nearly empty','LB061'],['Car’s due for a service','LB062'],
 ['Get the flat tyre fixed','LB063'],['Check the tyre pressures','LB064'],['Rego’s due','LB065'],['Renew the car insurance','LB066'],
 ['Clean the inside of the car','LB067'],['Drop the kids at school','LB068'],['Put money on the Opal card','LB069'],['Pay that parking fine','LB070'],
 ['Pay the power bill','LB073'],['Water bill came','LB074'],['NBN bill','LB075'],['Pay the Telstra bill','LB076'],['Mortgage payment','LB077'],
 ['Rent’s due Friday','LB078'],['Rates notice','LB079'],['Go through the budget','LB080'],['Get the tax stuff to the accountant','LB081'],
 ['Cancel the Stan subscription','LB082'],['Renew the contents insurance','LB083'],['Change the smoke alarm battery','LB085'],['Clean the aircon filters','LB086'],
 ['Get the gutters cleaned','LB087'],['Water the veggies','LB088'],['Grass needs cutting','LB089'],['Pull out the weeds','LB090'],
 ['Get someone in for the termites','LB091'],['Fix the dripping tap','LB092'],['Replace the hallway light globe','LB093'],['Feed the cat','LB097'],
 ['Take the dog for a walk','LB099'],['Change the kitty litter','LB100'],['Book the dog in for a wash','LB101'],['Take Biscuit to the vet','LB102'],
 ['Give the dog his Nexgard','LB104'],['Renew the dog’s council rego','LB105'],['Book the cattery for the holidays','LB107'],
 ['Buy a present for Ava’s friend','LB109'],['Card for Grandad','LB110'],['Plan Leo’s party','LB111'],['RSVP to the party','LB113'],
 ['Book the Airbnb for Easter','LB116'],['Pack for the beach weekend','LB117'],['Renew Leo’s passport','LB118'],['Book a haircut','LB121'],
 ['Go to pilates','LB122'],['Pick up the dry cleaning','LB124'],['Submit my expenses','LB129'],['Charge the iPads','LB130'],
 ['Post the parcel to Mum','LB133'],['Pick up the parcel from the post office','LB134'],['Return the jeans to Myer','LB135'],
 ['Get a quote for the fence','LB137'],['Renew my licence','LB140'],['Move the dentist appointment','LB141'],['Update my address with the bank','LB142'],
 // not one of the 144
 ['Text Jo about Saturday',null],['Look into a new phone plan',null],['Think about the holidays',null],['Ring the council about the footpath',null],
 ['Buy a new couch',null],['Sort out Leo’s room',null],['Email the teacher about reading',null],['Organise the garage',null],
];
