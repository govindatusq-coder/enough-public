// Bear Rhythm (lib/bear/rhythm): the 144-responsibility library, rule-based matching that abstains when unsure, recurrence and
// routine discovery from finished jobs, the suggestion limits, and the one quiet question at Drop Bear. Synthetic data only.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,setDayMode} from '../lib/bear/services/profile.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {PATTERNS,DOMAINS12,TRIGGERS,LIBRARY_VERSION,patternById} from '../lib/bear/rhythm/library.ts';
import {read,matchTask} from '../lib/bear/rhythm/match.ts';
import {occurrencesFrom,detectRecurrences,discoverRoutines} from '../lib/bear/rhythm/history.ts';
import {emptyRhythm,mayAsk,shown,turnDown,RHYTHM_LIMITS} from '../lib/bear/rhythm/state.ts';
import {askAfterDrop,answer,brainView} from '../lib/bear/rhythm/service.ts';
import {matchingMetrics,householdMetrics} from '../scripts/rhythm-report.mjs';

test('the library: 144 responsibilities, 12 per domain, every recurrence type, versioned',()=>{
 assert.equal(PATTERNS.length,144);assert.ok(LIBRARY_VERSION);
 for(const d of DOMAINS12)assert.equal(PATTERNS.filter(p=>p.domain===d).length,12,d);
 for(const t of TRIGGERS)assert.ok(PATTERNS.some(p=>p.primary===t||p.secondary.includes(t)),t);
 assert.equal(new Set(PATTERNS.map(p=>p.id)).size,144);
 for(const p of PATTERNS){assert.ok(p.aliases.length>=2,p.id);assert.ok(p.leverage.infrastructure.length+p.leverage.delegation.length+p.leverage.ownership.length>0,p.id);}
 // A phrase belongs to one responsibility only.
 const owner=new Map();for(const p of PATTERNS)for(const a of p.aliases){assert.ok(!owner.has(a)||owner.get(a)===p.id,`${a}: ${owner.get(a)} and ${p.id}`);owner.set(a,p.id);}
 // Needs met on a trip (petrol, milk) are never turned into a fixed repeat.
 assert.equal(patternById('LB061').ask,null);assert.equal(patternById('LB002').ask,null);assert.equal(patternById('LB055').ask,'month');
});
test('every phrase in the library reads back as its own responsibility',()=>{
 for(const p of PATTERNS)for(const a of p.aliases)assert.equal(read(a).match?.pattern.id,p.id,`${a} → ${read(a).match?.pattern.id}`);
});
test('3,168 generated phrasings: precision over recall, and none of the adversarial cases get a wrong answer',()=>{
 const m=matchingMetrics();
 assert.ok(m.positives>=2880,`${m.positives} phrasings`);
 assert.ok(m.precision>=0.98,`precision ${m.precision}`);assert.ok(m.recall>=0.9,`recall ${m.recall}`);
 assert.equal(m.advFP,0,`false positives: ${JSON.stringify(m.advBad)}`);assert.equal(m.advWrong,0,JSON.stringify(m.advBad));
 assert.ok(m.advOk>=m.adversarial-2,JSON.stringify(m.advBad));
});
test('names are kept, compounds stay separate, negation and cancellation say nothing',()=>{
 const r=read('Wash Lily’s uniforms');assert.equal(r.match.pattern.id,'LB026');assert.equal(r.entity,'Lily');
 const c=read('Milk and petrol');assert.equal(c.match,null);assert.deepEqual(c.others.map(o=>o.pattern.id).sort(),['LB002','LB061']);
 assert.equal(read('Fruit and veg').match.pattern.id,'LB004');
 for(const t of ['Don’t need milk this week','Skip the bins this week','No need to mow','Cancel the dentist'])assert.equal(matchTask(t),null,t);
 assert.equal(matchTask('Cancel the appointment')?.pattern.id,'LB141','a cancellation that is the job itself');
 for(const t of ['Call Mum','Gas bill','Milk teeth fell out','Return the call to Jo','Rent a trailer','Pool party for Ava'])assert.equal(matchTask(t),null,t);
 // A wording she confirmed herself beats the rules.
 assert.equal(matchTask('the usual run',{'usual run':'LB001'})?.pattern.id,'LB001');
});

const at=(d,h,tz='Australia/Sydney')=>new Date(new Date(`${d}T${String(h).padStart(2,'0')}:30:00Z`).getTime()-offset(d,tz)*36e5).toISOString();
function offset(d,tz){const f=new Intl.DateTimeFormat('en-US',{timeZone:tz,timeZoneName:'shortOffset'}).formatToParts(new Date(`${d}T12:00:00Z`)).find(x=>x.type==='timeZoneName').value;const m=/GMT([+-]\d+)(?::(\d+))?/.exec(f);return m?Number(m[1])+(m[2]?Math.sign(Number(m[1]))*Number(m[2])/60:0):0;}
test('recurrence: duplicates count once, three days needed, steady vs irregular, daylight saving and time zones',()=>{
 let i=0;const J=(title,d,h=9,tz)=>({taskId:'t'+i++,title,at:at(d,h,tz)});
 // Ticked twice on one day is one occurrence.
 const dup=occurrencesFrom([J('Groceries','2026-11-07'),J('Grocery shopping','2026-11-07',15)],'Australia/Sydney');assert.equal(dup.length,1);assert.equal(dup[0].taskIds.length,2);
 assert.equal(detectRecurrences(occurrencesFrom([J('Bins out','2026-11-03',19),J('Bins out','2026-11-10',19)],'Australia/Sydney')).length,0,'two is not a pattern');
 // Saturday mornings across the start of daylight saving (4 Oct 2026) stay Saturday mornings.
 const dst=occurrencesFrom(['2026-09-19','2026-09-26','2026-10-03','2026-10-10','2026-10-17'].map(d=>J('Groceries',d,9)),'Australia/Sydney');
 const r=detectRecurrences(dst)[0];assert.equal(r.medianDays,7);assert.ok(r.steady);assert.equal(r.weekday,6);assert.equal(r.window,'morning');assert.equal(r.next,'2026-10-24');
 // 7am Saturday in Perth is Friday in UTC: still Saturday for her.
 const perth=occurrencesFrom(['2026-11-07','2026-11-14','2026-11-21'].map(d=>J('Petrol',d,7,'Australia/Perth')),'Australia/Perth');assert.equal(detectRecurrences(perth)[0].weekday,6);
 // Irregular: it recurs, but no next date is guessed.
 const irr=detectRecurrences(occurrencesFrom(['2026-08-01','2026-08-06','2026-08-18','2026-09-17','2026-09-26'].map(d=>J('Haircut',d)),'Australia/Sydney'))[0];
 assert.equal(irr.steady,false);assert.equal(irr.next,null);
 // Seasonal: the months are kept.
 const sea=detectRecurrences(occurrencesFrom(['2024-12-10','2025-12-12','2026-12-09'].map(d=>J('Christmas shopping',d)),'Australia/Sydney'))[0];assert.deepEqual(sea.months,[12]);
 assert.deepEqual(discoverRoutines([]),[],'no history, no routines');
});
test('routine discovery on eight synthetic households: every planted routine, nothing invented',()=>{
 const h=householdMetrics();assert.equal(h.found,h.expected,JSON.stringify(h.rows.map(r=>[r.name,r.routines])));assert.equal(h.falseRoutines,0,JSON.stringify(h.rows.map(r=>r.extra)));
 const org=h.rows.find(r=>r.name==='organised').hit[0].got;
 assert.deepEqual(org.core.sort(),['LB001','LB061']);assert.equal(org.name,'Saturday morning errands');assert.ok(org.conditional.includes('LB051'),'pharmacy only some weeks');
});
test('limits: two a day, 30 days’ rest, never again, new evidence, off, and rest days',()=>{
 const now=new Date('2026-12-25T09:00:00+11:00');const g={today:'2026-12-25',now,evidence:3};
 let s=emptyRhythm('v');assert.ok(mayAsk(s,'k',g).ok);
 s=shown(shown(s,'2026-12-25'),'2026-12-25');assert.equal(mayAsk(s,'k',g).why,'daily_limit');assert.ok(mayAsk(s,'k',{...g,today:'2026-12-26'}).ok);
 s=turnDown(emptyRhythm('v'),'k',false,3,now);assert.equal(mayAsk(s,'k',g).why,'resting');
 const later={...g,now:new Date(now.getTime()+(RHYTHM_LIMITS.restDays+1)*864e5)};
 assert.equal(mayAsk(s,'k',later).why,'no_new_evidence','a month later with nothing new, still quiet');
 assert.ok(mayAsk(s,'k',{...later,evidence:5}).ok,'two more occurrences: may ask once more');
 assert.equal(mayAsk(turnDown(emptyRhythm('v'),'k',true,3,now),'k',{...later,evidence:50}).why,'never');
 assert.equal(mayAsk({...emptyRhythm('v'),off:true},'k',g).why,'off');
 assert.equal(mayAsk(emptyRhythm('v'),'k',{...g,dayMode:'wiped',dayModeToday:true}).why,'rest_day');
});

async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);
 await s.update('profiles',(await s.list('profiles'))[0].id,{onboardingComplete:true,name:'Sam'});return s;}
const items=r=>[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added)];
async function did(s,title,iso){const r=await dropBear(s,null,{text:title,via:'text'},{},new Date(iso));const id=(r.added[0]||r.routed?.groups?.[0]?.added[0])?.id;assert.ok(id,title);
 await completeTask(s,{taskId:id,method:null,expectNext:null},new Date(iso));}
test('Drop Bear: “Part of your usual Saturday errands?”, then the routine is hers, and “Just this once” rests it',async()=>{
 const s=await user();
 const shop=['Weekly shop','Grocery shopping','Big shop','Food shopping'];
 for(const [i,d] of ['2026-11-28','2026-12-05','2026-12-12','2026-12-19'].entries()){await did(s,shop[i],at(d,9));await did(s,'Get petrol',at(d,10));}
 const NOW=new Date(at('2026-12-24',18));
 const r=await dropBear(s,null,{text:'Get petrol',via:'text'},{},NOW);
 const ask=await askAfterDrop(s,r.added,NOW);
 assert.equal(ask?.kind,'routine');assert.equal(ask.name,'Saturday morning errands');assert.deepEqual(ask.also,['Groceries']);assert.equal(ask.routineId,null,'one Bear noticed, not yet hers');
 const a=await answer(s,{action:'add_to_routine',key:ask.key,taskId:ask.taskId,routineId:ask.routineId,candidate:ask.candidate},NOW);
 assert.equal((await s.get('tasks',ask.taskId)).routineId,a.routineId);
 const v=await brainView(s,NOW);assert.equal(v.routines.length,1);assert.equal(v.routines[0].name,'Saturday morning errands');
 assert.equal(v.routines[0].next,'2026-12-26');assert.ok(v.routines[0].open.some(t=>t.id===ask.taskId));assert.equal(v.discovery,null,'already kept');
 // Next time: her own routine is named; "Just this once" rests that question.
 const NEXT=new Date(at('2026-12-31',18));const r2=await dropBear(s,null,{text:'Supermarket shop',via:'text'},{},NEXT);
 const ask2=await askAfterDrop(s,items(r2),NEXT);assert.equal(ask2?.kind,'routine');assert.equal(ask2.routineId,a.routineId);
 await answer(s,{action:'not_now',key:ask2.key},NEXT);
 const r3=await dropBear(s,null,{text:'Weekly shop',via:'text'},{},new Date(NEXT.getTime()+864e5));
 assert.equal(await askAfterDrop(s,items(r3),new Date(NEXT.getTime()+864e5)),null,'rested for 30 days');
 // Paused: nothing is said about it.
 await answer(s,{action:'pause',routineId:a.routineId},NEXT);assert.equal((await brainView(s,NEXT)).routines[0].paused,true);
 await answer(s,{action:'remove',routineId:a.routineId},NEXT);
 assert.equal((await brainView(s,NEXT)).routines.length,0);assert.equal((await s.get('tasks',ask.taskId)).routineId,null,'her job stays, just not in a routine');
});
test('Drop Bear: medication asks if it comes round; one question per drop, two a day; none on a wiped day, none when off',async()=>{
 const s=await user();const NOW=new Date('2026-12-25T09:00:00+11:00');
 const r=await dropBear(s,null,{text:'Restock stimulant medication',via:'text'},{},NOW);
 const a=await askAfterDrop(s,r.added,NOW);assert.equal(a?.kind,'repeat');assert.equal(a.suggest,'month');assert.equal(a.basis,'library');
 const b=await askAfterDrop(s,(await dropBear(s,null,{text:'Renew the rego',via:'text'},{},NOW)).added,NOW);assert.equal(b?.suggest,'year');
 assert.equal(await askAfterDrop(s,(await dropBear(s,null,{text:'Take the bins out',via:'text'},{},NOW)).added,NOW),null,'two a day');
 for(const t of ['Get petrol','Call Mum','Pack for the trip'])assert.equal(await askAfterDrop(s,(await dropBear(s,null,{text:t,via:'text'},{},new Date('2026-12-26T09:00:00+11:00'))).added,new Date('2026-12-26T09:00:00+11:00')),null,t);
 const w=await user();await setDayMode(w,'wiped',NOW);
 assert.equal(await askAfterDrop(w,(await dropBear(w,null,{text:'Restock medication',via:'text'},{},NOW)).added,NOW),null,'not on a wiped day');
 const o=await user();await answer(o,{action:'off'},NOW);
 assert.equal(await askAfterDrop(o,(await dropBear(o,null,{text:'Restock medication',via:'text'},{},NOW)).added,NOW),null,'off');
 process.env.BEAR_RHYTHM_ENGINE='off';try{const f=await user();assert.equal(await askAfterDrop(f,(await dropBear(f,null,{text:'Restock medication',via:'text'},{},NOW)).added,NOW),null);}finally{delete process.env.BEAR_RHYTHM_ENGINE;}
});
test('history beats the library: “You’ve done this about every fortnight”',async()=>{
 const s=await user();
 for(const d of ['2026-10-03','2026-10-17','2026-10-31','2026-11-14','2026-11-28'])await did(s,'Mow the lawn',at(d,15));
 const NOW=new Date(at('2026-12-10',9));const a=await askAfterDrop(s,(await dropBear(s,null,{text:'Mow the lawn',via:'text'},{},NOW)).added,NOW);
 assert.equal(a?.kind,'repeat');assert.equal(a.basis,'history');assert.equal(a.suggest,'fortnight');assert.match(a.every,/every fortnight \(5 times\)/);
});

import {habitOf} from '../lib/bear/rhythm/habits.ts';
test('daily habits are routines: bedtime, water, vitamins; one-offs and chores are not',()=>{
 for(const t of ['Go to bed on time for 2027','Get to bed by 10','Early nights','Drink more water','Drink 2 litres of water','Take my vitamins','Meditate','Journal','Read before bed','Floss','Exercise more','Phone away by 9'])assert.ok(habitOf(t),t);
 assert.equal(habitOf('Go to bed on time for 2027').when,'evening');assert.equal(habitOf('Take my vitamins').when,'morning');
 for(const t of ['Go to bed early tonight','Buy a new bed','Water the plants','Take the bins out','Book flights','Do the dishes','Feed the cat','Early night before the flight','Pay the water bill'])assert.equal(habitOf(t),null,t);
});
test('“Go to bed on time for 2027” is offered as a routine at Drop Bear, and jobs already on her lists can be set up in one tap',async()=>{
 const s=await user();const NOW=new Date('2026-12-25T20:00:00+11:00');
 const r=await dropBear(s,null,{text:'Go to bed on time for 2027',via:'text'},{},NOW);
 const a=await askAfterDrop(s,items(r),NOW);
 assert.equal(a?.kind,'repeat');assert.equal(a.basis,'habit');assert.equal(a.suggest,'day');assert.equal(a.when,'evening');
 const n=await user();const rn=await dropBear(n,null,{text:'Go to bed in the new year',via:'text'},{},NOW);const an=await askAfterDrop(n,items(rn),NOW);assert.equal(an?.basis,'habit','a resolution is not a one-off: '+JSON.stringify([rn.added,rn.routed,an]));
 // Already on her lists, never asked (made before this existed): Bear Brain → Routines lists them, habits first.
 const o=await user();
 for(const t of ['Refill my sleep medication','Go to bed on time for 2027','Call Mum','Restock stimulant medication'])await dropBear(o,null,{text:t,via:'text'},{},NOW);
 const before=(await o.list('profiles'))[0].rhythm?.today?.n||0;
 const v=await brainView(o,NOW,false);
 assert.deepEqual(v.maybe.map(m=>[m.title,m.suggest]),[['Go to bed on time for 2027','day'],['Refill my sleep medication','month'],['Restock stimulant medication','month']]);
 assert.equal((await o.list('profiles'))[0].rhythm?.today?.n||0,before,'a peek is not counted as a suggestion');
 await answer(o,{action:'never',key:v.maybe[1].key},NOW);
 assert.deepEqual((await brainView(o,NOW,false)).maybe.map(m=>m.title),['Go to bed on time for 2027','Restock stimulant medication'],'“Not a routine” is remembered');
});
