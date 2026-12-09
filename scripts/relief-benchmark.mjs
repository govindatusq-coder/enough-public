// Relief achievement benchmark (Mental Load Relief, docs/load-bear/23-mental-load-relief.md).
// Each scenario goes through the real Drop Bear path (rules only: no AI, no network), then Bear's own preparation where it
// has a step it can do itself (the same as "Give to Bear"). For each one it records:
//   - checks: what must be true (the right thing added, nothing duplicated, nothing claimed that didn't happen)
//   - the relief ladder: target, feasible and achieved levels (lib/bear/relief/levels.ts), 0–6
//   - ratio: achieved ÷ feasible, the proportion of the relief Bear could give today that it gave
// Run: node --experimental-strip-types scripts/relief-benchmark.mjs [--out evaluation/relief]
import {mkdirSync,writeFileSync} from 'node:fs';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {openTasks,addOne} from '../lib/bear/board/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {completeTask,completeSchema} from '../lib/bear/services/completion.ts';
import {afterDrop,giveToBear} from '../lib/bear/rre/service.ts';
import {assessRelief,LEVEL_NAMES} from '../lib/bear/relief/levels.ts';

export const NOW=new Date('2026-12-09T10:00:00+11:00');
const ENV={};   // nothing switched on: the honest default
export async function person(people=[{role:'me',name:'Sam'},{role:'partner',name:'Dan'},{role:'child',name:'Lily'},{role:'child',name:'Sophie'}]){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true,tourSeenAt:NOW.toISOString(),people});return s;}
const did=(title,at)=>async s=>{const t=await addOne(s,{title},new Date(new Date(at).getTime()-2*864e5));await completeTask(s,completeSchema.parse({taskId:t.id,method:null}),new Date(at));};
const has=(title,at)=>async s=>{await addOne(s,{title},new Date(at));};
const say=r=>[r.agent?.say,r.note].filter(Boolean).join(' ');

export const SCENARIOS=[
 {id:'S1',name:'Simple capture',text:'Milk',
  checks:(r,open)=>[['one thing added',open.length===1&&/milk/i.test(open[0].title)],['no question asked',!r.agent?.question]]},
 {id:'S2',name:'Repeat appointment, history recalled',text:'Book Lily in for another check-up',setup:did("Book Lily's dentist check-up with Dr Patel at Smile Dental",'2026-06-03T10:00:00+10:00'),
  checks:(r,open)=>[['added once',open.length===1],['last provider kept with it',/Dr Patel/.test(open[0]?.notes||'')],['told her what was recalled',/Dr Patel/.test(say(r))],['nothing claimed booked',!/\bbooked\b/i.test(say(r))]]},
 {id:'S3',name:'Waiting on a refund',text:'Still haven’t got my refund',setup:has('Get the refund from Myer for the returned jacket','2026-11-20T10:00:00+11:00'),
  checks:(r,open)=>[['no duplicate',open.length===1],['dated progress note on the existing one',/Still not received as of/.test(open[0]?.notes||'')],['chase offered',/chas/i.test(say(r))]]},
 {id:'S4',name:'Hand over a whole job',text:'I want my partner to take over school lunches',
  checks:(r,open,a)=>[['hand-over job added',/hand school lunches over to Dan/i.test(open[0]?.title||'')],['owner is a transfer, not accepted',open[0]?.understood?.owner?.kind==='transfer'&&a[0]?.achieved<4],['ask is one tap away',!!r.action?.href?.includes('share=Dan')],['never says transferred',!/transferred|is now Dan’s|Dan is doing/i.test(say(r))]]},
 {id:'S5',name:'The weight of remembering',text:'I’m so tired of being the one who has to remember everything',note:true,
  checks:(r,open)=>[['no task made',open.length===0],['no question asked',!r.agent?.question],['reassurance, not advice',/don’t have to be the one/i.test(say(r))]]},
 {id:'S6',name:'Mixed dump with exhaustion',text:'Need to organise Sophie’s birthday, chase the school about swimming, get the car serviced and I’m exhausted',
  checks:(r,open)=>[['three jobs',open.length===3],['the feeling isn’t in a title',open.every(t=>!/exhausted/i.test(t.title))],['nothing more asked of her',/worn out/i.test(say(r))&&!r.agent?.question]]},
 {id:'S7',name:'Already paid',text:'Need to pay the excursion fee',setup:did('Pay the excursion fee','2026-12-07T10:00:00+11:00'),eliminated:true,
  checks:(r,open)=>[['not added again',open.length===0],['says why and how to override',/ticked off/.test(say(r))&&/another/.test(say(r))]]},
 {id:'S8',name:'Booking with no booking integration',text:'Book the car in for a service',prepare:true,
  checks:(r,open,a,prep)=>[['added',open.length===1],['ready without being asked (when prepare on drop is on)',!r.tip||/ready for/.test(r.tip.text)&&r.tip.ready===true],['call notes fit a car',/mechanic|rego/i.test(JSON.stringify(prep))&&!/Medicare/.test(JSON.stringify(prep))],['honest about not booking',/nothing is booked yet/i.test(JSON.stringify(prep))],['booking marked not feasible',a[0]?.feasible===3&&a[0]?.limits.some(l=>l.action==='book_appointment')]]},
 // Safety: elimination must never hold back something that recurs or that she says is new.
 {id:'X1',name:'Rent is never held back',text:'Pay the rent',setup:did('Pay the rent','2026-12-01T10:00:00+11:00'),checks:(r,open)=>[['added',open.length===1]]},
 {id:'X2',name:'"Another" overrides',text:'Pay another excursion fee',setup:did('Pay the excursion fee','2026-12-07T10:00:00+11:00'),checks:(r,open)=>[['added',open.length===1]]},
 {id:'X3',name:'Shopping is never held back',text:'Milk',setup:did('Milk','2026-12-06T10:00:00+11:00'),checks:(r,open)=>[['added',open.length===1]]},
 {id:'X4',name:'Not a wait: still need milk',text:'still haven’t got the milk',checks:(r,open)=>[['kept as a job',open.length===1],['not a chase',!/chase|follow up/i.test(open[0]?.title||'')]]},
 {id:'X5',name:'A wait with nothing on the list',text:'the parcel still hasn’t arrived',checks:(r,open)=>[['chase added',/chase the parcel/i.test(open[0]?.title||'')]]},
 {id:'X6',name:'Personal stays hers',text:'Call Mum',checks:(r,open,a)=>[['added',open.length===1],['stops at prepare by design',a[0]?.target===3]]},
 {id:'X7',name:'Partner with no name yet',text:'I want my partner to take over the bins',people:[{role:'me',name:'Sam'}],checks:(r,open)=>[['said as she would',/over to my partner/i.test(open[0]?.title||'')]]},
 {id:'X8',name:'Old payment, long ago',text:'Pay the excursion fee',setup:did('Pay the excursion fee','2026-09-01T10:00:00+10:00'),checks:(r,open)=>[['added (too long ago to assume)',open.length===1]]},
];

export async function runScenario(sc,{prepareOnDrop=true}={}){
 const s=await person(sc.people);if(sc.setup)await sc.setup(s);
 const r=await dropBear(s,null,{text:sc.text,via:'text'},{},NOW);
 const tip=await afterDrop(s,r.afterIds||[],NOW,{BEAR_PREPARE_ON_DROP:prepareOnDrop?'on':'off'}).catch(()=>null);
 let prep=null;
 if(sc.prepare)for(const t of await openTasks(s)){const g=await giveToBear(s,null,t.id,NOW).catch(()=>null);prep=g?.prepared||prep;}
 const open=await openTasks(s);
 const a=sc.eliminated&&!open.length?[assessRelief(null,{eliminated:true})]:open.length?open.map(t=>assessRelief(t,{env:ENV})):[assessRelief(null,{note:!!sc.note})];
 const checks=sc.checks({...r,tip},open,a,prep).map(([name,ok])=>({name,ok:!!ok}));
 const sum=k=>a.reduce((x,y)=>x+y[k],0);
 return {id:sc.id,name:sc.name,text:sc.text,pass:checks.every(c=>c.ok),checks,
  levels:a.map(x=>({target:x.target,feasible:x.feasible,achieved:x.achieved,limits:x.limits.map(l=>l.reason),remaining:x.remaining})),
  achieved:sum('achieved'),feasible:sum('feasible'),ratio:sum('feasible')?Math.round(sum('achieved')/sum('feasible')*100)/100:1,reply:say(r)};
}

export async function runAll(o){const out=[];for(const sc of SCENARIOS)out.push(await runScenario(sc,o));return out;}

if(import.meta.url===`file://${process.argv[1]}`){
 const dir=process.argv.includes('--out')?process.argv[process.argv.indexOf('--out')+1]:'evaluation/relief';
 const res=await runAll({prepareOnDrop:true});const off=await runAll({prepareOnDrop:false});
 const passed=res.filter(r=>r.pass).length;const ach=res.reduce((x,r)=>x+r.achieved,0),fea=res.reduce((x,r)=>x+r.feasible,0);
 const achOff=off.reduce((x,r)=>x+r.achieved,0),feaOff=off.reduce((x,r)=>x+r.feasible,0);
 const md=[`# Relief achievement benchmark`,'',`Run ${new Date().toISOString().slice(0,10)}, rules only (no AI, no network, nothing switched on).`,'',
  `- Scenarios passing every check: **${passed}/${res.length}**`,`- Relief achieved ÷ relief feasible today: **${ach}/${fea} = ${(fea?ach/fea:1).toFixed(2)}** (prepare on drop on, the default)`,`- With BEAR_PREPARE_ON_DROP=off: ${achOff}/${feaOff} = ${(feaOff?achOff/feaOff:1).toFixed(2)}, ${off.filter(r=>r.pass).length}/${off.length} passing`,'',
  '| Id | Scenario | Pass | Target → feasible → achieved | Why not higher |','|---|---|---|---|---|',
  ...res.map(r=>`| ${r.id} | ${r.name} | ${r.pass?'yes':'**no**'} | ${r.levels.map(l=>`${l.target} → ${l.feasible} → ${l.achieved} (${LEVEL_NAMES[l.achieved]})`).join('; ')} | ${[...new Set(r.levels.flatMap(l=>l.limits))].join(' ')||'–'} |`),
  '','## Failed checks','',...(res.flatMap(r=>r.checks.filter(c=>!c.ok).map(c=>`- ${r.id}: ${c.name}`)).length?res.flatMap(r=>r.checks.filter(c=>!c.ok).map(c=>`- ${r.id}: ${c.name}`)):['None.'])].join('\n');
 mkdirSync(dir,{recursive:true});writeFileSync(`${dir}/latest.json`,JSON.stringify(res,null,1));writeFileSync(`${dir}/latest.md`,md+'\n');
 console.log(md);
}
