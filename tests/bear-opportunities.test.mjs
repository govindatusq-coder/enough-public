// Proactive Help, Phase 2: moments to help (daily, weekly, seasonal, dates she gave Bear), the decision about which deserve a
// notification, and her answers. The spec's first-week reference scenario (section 19) is the acceptance test.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {planMessages,buildMessages} from '../lib/bear/services/messages.ts';
import {setProactive,saveSystem} from '../lib/bear/systems/service.ts';
import {candidatesOn,decide,regionalDates,easterSunday,settle} from '../lib/bear/systems/opportunities.ts';
import {answerHelp,readyHelp} from '../lib/bear/systems/help.ts';
import {stamp} from '../lib/bear/store/store.ts';

const TZ='Australia/Sydney';
const at=(d,hm='08:00')=>new Date(`${d}T${hm}:00+11:00`);
const local=iso=>new Intl.DateTimeFormat('en-AU',{timeZone:TZ,weekday:'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso)).replace(/\s+/g,' ');
// The reference profile: Meals, Birthdays and Weekly planning; partner and primary-school children; Monday–Friday; afternoons
// and weekends; Australia, early December; no tasks entered.
async function sarah(o={}){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);
 await saveProfile(s,{name:'Sarah',onboardingComplete:true,country:'AU',...(o.profile||{})});
 await setProactive(s,{on:o.on??true,categories:o.categories||['meals','celebrations','planning'],household:['partner','primary'],week:'mon_fri',windows:o.windows||['afternoon','weekend'],via:'onboarding'},at('2026-12-06'));
 return s;
}
const helps=ms=>ms.filter(m=>m.kind==='help');
const DAYS=['2026-12-07','2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13'];   // Mon–Sun
// One morning: Bear works out its plan (as when she opens Bear or her phone syncs); what goes out today is what's due today.
async function morning(s,d){const ms=await planMessages(s,at(d));return helps(ms).filter(m=>m.at.slice(0,10)===new Date(at(d)).toISOString().slice(0,10)||local(m.at).startsWith(new Intl.DateTimeFormat('en-AU',{timeZone:TZ,weekday:'short'}).format(at(d))));}
const idOf=m=>m.help.oppId;

test('first week (spec section 19): dinner Monday, Christmas Wednesday, nothing invented, a lighter week on Sunday', async()=>{
 const s=await sarah();const log={};
 for(const d of DAYS){const today=(await morning(s,d)).filter(m=>Date.parse(m.at)<Date.parse(at(d,'23:59')));log[d]=today;
  if(d==='2026-12-07'){
   assert.equal(today.length,1,'Monday: one');const m=today[0];
   assert.equal(m.title,'Dinner sorted?');assert.match(m.body,/three easy dinner ideas/);assert.equal(local(m.at),'Mon 3:30 pm','in her afternoon window');
   assert.equal(m.url,`/bear/helps?help=${encodeURIComponent(idOf(m))}`,'opens that help, not the home page');
   // She opens it: three ideas, honest that Bear doesn't know her family's tastes or dietary needs. She keeps them.
   const r=await readyHelp(s,idOf(m),at(d,'15:35'));const h=r.items[0];
   assert.equal(h.prepared.items.length,3);assert.match(h.prepared.note,/doesn’t know your family’s tastes or dietary needs/);
   await answerHelp(s,{id:h.id,action:'remember'},at(d,'15:36'));
   const p=await ensureProfile(s);assert.equal(p.systems['004'].items.length,3,'remembered for next time');
  }
  if(d==='2026-12-08')assert.equal(today.length,0,'Tuesday: never two days running');
  if(d==='2026-12-09'){
   assert.equal(today.length,1);assert.equal(today[0].title,'Any Christmas gifts still to sort?');
   assert.doesNotMatch(today[0].body,/your Christmas|you celebrate/i,'asks; never assumes she celebrates');
   const r=await answerHelp(s,{id:idOf(today[0]),action:'sort',items:['Mum, Emma and the teacher']},at(d,'16:00'));
   assert.equal(r.saved,3,'recipients captured');
   const tasks=(await s.list('tasks')).map(t=>t.title).sort();assert.deepEqual(tasks,['Gift for Emma','Gift for Mum','Gift for the teacher']);
  }
  if(d==='2026-12-10')assert.equal(today.length,0,'Thursday: no gift research was asked for or prepared, so nothing is claimed');
  if(d==='2026-12-12')assert.equal(today.length,0,'Saturday: no usual groceries or shop day yet, so no shopping');
  if(d==='2026-12-13'){
   assert.equal(today.length,1);const m=today[0];assert.equal(m.title,'Next week, a little lighter.');assert.equal(local(m.at),'Sun 10:00 am');
   const plan=(await readyHelp(s,idOf(m),at(d,'10:05'))).items[0].prepared.items;
   assert.ok(plan.some(x=>/Still to sort: Gift for/.test(x)),'from what she actually gave Bear');assert.ok(plan.some(x=>/Easy dinners for busy nights: /.test(x)));
   const ms=await planMessages(s,at(d,'10:06'));assert.ok(!ms.some(x=>x.kind==='brief'&&x.at.startsWith('2026-12-13')),'the weekly note gives way');
  }
 }
 const sent=Object.values(log).flat();
 assert.ok(sent.length<=4,'about one a day at most, usually fewer');
 for(const m of sent)assert.doesNotMatch(`${m.title} ${m.body}`,/healthy|nutritio|gluten|dairy|allerg|vegetarian|favourite|haven’t opened|been a while|miss you/i,'no dietary claims, no "favourite", never because she hasn’t opened Bear');
 for(const p of (await ensureProfile(s)).facts||[])assert.notEqual(p.key,'birthday','no birthdays invented');
});

test('Saturday shopping only once she has usual groceries and a shop day', async()=>{
 const s=await sarah({categories:['groceries']});
 assert.equal(candidatesOn({profile:await ensureProfile(s),tasks:[],now:at('2026-12-12')},'2026-12-12').length,0);
 await saveSystem(s,{systemId:'002',items:[{text:'Milk',source:'added'},{text:'Bread',source:'added'}],answer:{id:'shop_day',value:'Sunday'}},at('2026-12-06'));
 const sat=helps(await planMessages(s,at('2026-12-12'))).find(m=>local(m.at).startsWith('Sat'));
 assert.equal(sat?.title,'Shopping this weekend?');assert.match(sat.body,/2 things/);
 const r=await answerHelp(s,{id:idOf(sat),action:'sort'},at('2026-12-12','10:05'));assert.equal(r.created,2,'onto her groceries list, only after yes');
});

test('ignored prompts make Bear quieter; four in a row rests a week', async()=>{
 const s=await sarah({categories:['meals','celebrations','planning','school']});let sent=[];
 for(let k=0;k<28;k++){const d=new Date(Date.UTC(2026,11,7+k)).toISOString().slice(0,10);
  const ms=helps(await planMessages(s,at(d))).filter(m=>new Intl.DateTimeFormat('en-CA',{timeZone:TZ}).format(new Date(m.at))===d);sent.push(...ms.map(m=>d));}
 const days=[...new Set(sent)];
 for(let i=1;i<days.length;i++){const gap=(Date.parse(days[i])-Date.parse(days[i-1]))/864e5;assert.ok(gap>=2,`not two days running (${days[i-1]} → ${days[i]})`);}
 assert.ok(days.length<=5,`four weeks of silence brings only a handful (${days.join(', ')})`);
 const gaps=days.slice(1).map((d,i)=>(Date.parse(d)-Date.parse(days[i]))/864e5);
 assert.ok(gaps.length>=3&&gaps[1]>=3&&gaps[2]>=3&&(gaps[3]===undefined||gaps[3]>=7),`after four ignored, a week's rest (${gaps.join(', ')})`);
 const p=await ensureProfile(s);assert.ok(Object.values(p.oppHistory).some(x=>x.state==='ignored'),'silence is recorded as ignored (weak evidence)');
});

test('"Not relevant" to Christmas: not asked again this season; "Not today" only waits', async()=>{
 const s=await sarah({categories:['celebrations']});
 const c=helps(await planMessages(s,at('2026-12-07'))).find(m=>m.title==='Any Christmas gifts still to sort?');assert.ok(c);
 await answerHelp(s,{id:idOf(c),action:'irrelevant'},at('2026-12-07','16:00'));
 for(const d of ['2026-12-09','2026-12-14','2026-12-18'])assert.ok(!helps(await planMessages(s,at(d))).some(m=>/Christmas/.test(m.title)),d);
 assert.equal((await readyHelp(s,null,at('2026-12-09'))).items.length,0,'not in Bear Helps either');
 const t=await sarah({categories:['celebrations']});const c2=helps(await planMessages(t,at('2026-12-07')))[0];
 await answerHelp(t,{id:idOf(c2),action:'later'},at('2026-12-07','16:00'));
 const back=[];for(const d of ['2026-12-08','2026-12-09','2026-12-10','2026-12-11','2026-12-12','2026-12-13','2026-12-14'])back.push(...helps(await planMessages(t,at(d))).filter(m=>/Christmas/.test(m.title)));
 assert.ok(back.length>=1&&Date.parse(back[0].at)>=Date.parse(at('2026-12-10')),'asked again after a few days, not before');
});

test('birthdays: only confirmed ones, three weeks ahead, with the ideas she saved; nothing invented', async()=>{
 const s=await sarah({categories:['celebrations']});
 const now=at('2027-01-20');const base={profile:await ensureProfile(s),tasks:[],now};
 assert.ok(!candidatesOn(base,'2027-01-24').some(o=>o.systemId==='014'),'no birthday known: none');
 await saveProfile(s,{facts:[{subject:'Liam',key:'birthday',value:'2019-02-14',level:'inferred',source:'task',system:'014',at:now.toISOString()}]});
 assert.ok(!candidatesOn({...base,profile:await ensureProfile(s)},'2027-01-24').some(o=>o.systemId==='014'),'a guessed birthday is never planned around');
 await saveSystem(s,{systemId:'013',person:'Emma',items:[{text:'A bike',source:'added'}],answer:{id:'birthday',value:'2019-02-14'}},now);
 const o=candidatesOn({...base,profile:await ensureProfile(s)},'2027-01-24').find(x=>x.systemId==='014');
 assert.equal(o.title,'Emma’s birthday is in 3 weeks (Sun 14 Feb).');assert.match(o.body,/A bike/);assert.equal(o.knowledge,'confirmed');
 assert.deepEqual(o.task,{title:'Emma’s birthday present',due:'2027-02-11'},'a to-do only if she says yes');
 assert.equal((await s.list('tasks')).length,0,'no task until then');
});

test('dates she gave Bear: rego, renewals and the car service are offered once, a set time before, and never duplicated', async()=>{
 const s=await sarah({categories:['cars','bills']});const now=at('2026-12-08');
 await saveProfile(s,{facts:[{subject:null,key:'rego_due',value:'2027-01-15',level:'confirmed',source:'answer',system:'135',at:now.toISOString()},
  {subject:null,key:'last_service',value:'2026-01-20',level:'confirmed',source:'answer',system:'072',at:now.toISOString()},{subject:null,key:'service_every',value:'Every 12 months',level:'confirmed',source:'answer',system:'072',at:now.toISOString()}]});
 const i={profile:await ensureProfile(s),tasks:[],now};
 const rego=candidatesOn(i,'2026-12-25').find(o=>o.systemId==='135');assert.equal(rego.title,'The car rego is due Fri 15 Jan.');assert.equal(rego.outcome,'offer');
 assert.ok(!candidatesOn(i,'2026-12-24').some(o=>o.systemId==='135'),'only on its day');
 const svc=candidatesOn(i,'2026-12-30').find(o=>o.systemId==='072');assert.match(svc.title,/car service is due around Wed 20 Jan/);assert.match(svc.body,/Worked out from the last one/);
 const t={id:'x',title:'Pay rego',status:'open',dueAt:'2027-01-15',isDemo:false,listId:null};
 assert.ok(!candidatesOn({...i,tasks:[t]},'2026-12-25').some(o=>o.systemId==='135'),'already on her list for that day: not offered');
});

test('regional dates only for her country; the plan respects off, her window and "only when I open the app"', async()=>{
 assert.equal(easterSunday(2027),'2027-03-28');assert.deepEqual(regionalDates('AU',2027).map(r=>r.date),['2027-05-09','2027-09-05','2027-03-26']);
 assert.deepEqual(regionalDates('US',2027).map(r=>r.date),['2027-05-09','2027-06-20']);assert.deepEqual(regionalDates('Other',2027),[]);assert.deepEqual(regionalDates(null,2027),[]);
 const off=await sarah({on:false});assert.equal(helps(await planMessages(off,at('2026-12-07'))).length,0,'off: nothing');
 const eve=await sarah({windows:['evening']});const m=helps(await planMessages(eve,at('2026-12-07')))[0];assert.equal(local(m.at),'Mon 7:00 pm','her window');
 const quiet=await sarah({profile:{temporal:{comms:'only_when_open'}}});assert.equal(helps(await planMessages(quiet,at('2026-12-07'))).length,0,'"only when I open it": no notifications');
 assert.ok((await readyHelp(quiet,null,at('2026-12-07','16:00'))).items.length>0,'but it is still there in Bear Helps');
 const hard=await sarah({profile:{dayMode:'wiped',dayModeSetAt:at('2026-12-07','07:00').toISOString()}});
 assert.ok(!helps(await planMessages(hard,at('2026-12-07'))).some(x=>local(x.at).startsWith('Mon')),'a wiped-out day: nothing');
});

test('unanswered for two days counts as ignored; "Less like this" twice stops that kind of help', async()=>{
 const s=await sarah({categories:['meals']});const m=helps(await planMessages(s,at('2026-12-07')))[0];
 let p=await ensureProfile(s);assert.equal(p.oppHistory[idOf(m)].state,'offered');
 assert.equal(settle(p,at('2026-12-08')),null,'not yet');
 assert.equal(settle(p,at('2026-12-10'))[idOf(m)].state,'ignored');
 await answerHelp(s,{id:idOf(m),action:'less'},at('2026-12-07','16:00'));await answerHelp(s,{id:idOf(m),action:'less'},at('2026-12-07','16:01'));
 p=await ensureProfile(s);assert.equal(p.systemHints['004'].weight,-2);
 assert.equal(decide({profile:p,tasks:[],now:at('2026-12-14')},14).filter(o=>o.systemId==='004').length,0,'no more dinner ideas');
});

// ---------- Phase 3 ----------
import {engagementOf,pacing,allowed} from '../lib/bear/systems/opportunities.ts';
import {armOf,helpFunnel} from '../lib/bear/systems/insights.ts';
import {editLearned,proactiveView} from '../lib/bear/systems/service.ts';

const add=(s,o)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o}));

test('events on her list: camp a week before, a trip four days before, with the list ready; one tap makes it, never twice', async()=>{
 const s=await sarah({categories:['school','travel']});const now=at('2026-12-08');
 await add(s,{title:'Emma’s school camp',dueAt:'2026-12-18'});await add(s,{title:'Fly to Bali',dueAt:'2026-12-15'});await add(s,{title:'Dentist',dueAt:'2026-12-11'});
 const i={profile:await ensureProfile(s),tasks:await s.list('tasks'),now};
 const ev=candidatesOn(i,'2026-12-11').filter(o=>o.cycle==='event');
 assert.deepEqual(ev.map(o=>o.title),['Emma’s school camp: Fri 18 Dec.','Fly to Bali: Tue 15 Dec.'],'the dentist needs no list');
 assert.equal(ev[0].person,'Emma');assert.equal(ev[0].prepared.heading,'Emma’s camp');assert.ok(ev[0].prepared.items.includes('Sleeping bag'));
 assert.ok(!candidatesOn(i,'2026-12-10').some(o=>o.cycle==='event'),'only on its day');
 const r=await answerHelp(s,{id:ev[0].id,action:'sort',items:['Sleeping bag','Torch']},at('2026-12-11','16:00'));assert.equal(r.saved,2);
 assert.deepEqual((await s.list('tasks')).filter(t=>t.listId).map(t=>t.title).sort(),['Sleeping bag','Torch'],'only what she ticked');
 const again={profile:await ensureProfile(s),tasks:await s.list('tasks'),now:at('2026-12-11','17:00')};
 assert.ok(!candidatesOn(again,'2026-12-11').some(o=>o.systemId==='125'),'set up for this camp: not offered again');
 const other=await sarah({categories:['meals']});await add(other,{title:'Emma’s school camp',dueAt:'2026-12-18'});
 assert.ok(!candidatesOn({profile:await ensureProfile(other),tasks:await other.list('tasks'),now},'2026-12-11').some(o=>o.cycle==='event'),'only kinds of help she asked for');
});

test('engagement states come from what she did, and shape pacing; "fewer" and "none" are hers to choose', async()=>{
 const now=at('2026-12-20');const base={proactive:{on:true,answeredAt:at('2026-12-15').toISOString()},systems:{}};
 assert.equal(engagementOf(base,now),'new');
 assert.equal(engagementOf({...base,oppHistory:{'dinner-2026-12-16':{state:'accepted',at:at('2026-12-16').toISOString()}}},now),'first');
 const yes=k=>({state:'accepted',at:at(`2026-12-1${k}`).toISOString()});
 assert.equal(engagementOf({...base,oppHistory:{'dinner-2026-12-16':yes(6),'christmas-2026':yes(7),'shop-2026-12-19':yes(9)}},now),'established');
 const ign=(d,n=1)=>({state:'ignored',at:at(d).toISOString(),n});
 assert.equal(engagementOf({...base,oppHistory:{a:ign('2026-12-16'),b:ign('2026-12-18')}},now),'low');
 const gone={...base,proactive:{on:true,answeredAt:at('2026-10-01').toISOString()},oppHistory:{a:ign('2026-11-20',2),b:ign('2026-11-25'),c:ign('2026-11-28')}};
 assert.equal(engagementOf(gone,now),'dormant');const pg=pacing(gone,now);assert.equal(pg.gap,14);assert.equal(pg.preparedOnly,true,'only something ready, and rarely');
 assert.equal(pacing({...base,proactive:{...base.proactive,notify:'fewer'}},now).gap,4);
 const none=await sarah();await setProactive(none,{notify:'none'},at('2026-12-06'));
 assert.equal(helps(await planMessages(none,at('2026-12-07'))).length,0,'"No notifications": none');
 assert.ok((await readyHelp(none,null,at('2026-12-07','16:00'))).items.length>0,'still ready in Bear Helps');
});

test('what Bear learned is one record: shown with where it came from, forgotten or corrected by her; paused help comes back', async()=>{
 const s=await sarah({categories:['celebrations']});const now=at('2026-12-08');
 await saveSystem(s,{systemId:'013',person:'Emma',items:[{text:'A bike',source:'added'}],answer:{id:'birthday',value:'2027-01-02'}},now);
 let v=proactiveView(await ensureProfile(s));const f=v.facts.find(x=>x.key==='birthday');
 assert.equal(f.label,'When is Emma’s birthday');assert.equal(f.value,'2 January 2027');assert.equal(f.from,'You told Bear');
 // The same fact serves another system: the birthday moment three weeks out.
 assert.ok(candidatesOn({profile:await ensureProfile(s),tasks:[],now},'2026-12-12').some(o=>o.systemId==='014'),'used by the birthday moment too');
 v=await editLearned(s,{correct:{key:'birthday',subject:'Emma',value:'2027-01-09'}},now);assert.equal(v.facts.find(x=>x.key==='birthday').raw,'2027-01-09');
 assert.ok(!candidatesOn({profile:await ensureProfile(s),tasks:[],now},'2026-12-12').some(o=>o.systemId==='014'),'corrected: the old date is gone');
 v=await editLearned(s,{forgetFact:{key:'birthday',subject:'Emma'}},now);assert.equal(v.facts.length,0);
 const c=helps(await planMessages(s,at('2026-12-08')))[0];await answerHelp(s,{id:idOf(c),action:'irrelevant'},at('2026-12-08','16:00'));
 v=proactiveView(await ensureProfile(s));assert.deepEqual(v.paused.map(x=>[x.id,x.name]),[['m:christmas','Christmas']],'that moment, not all celebrations help');
 v=await editLearned(s,{resume:'m:christmas'},now);assert.equal(v.paused.length,0,'brought back');
});

test('experiments: nobody enrolled unless switched on; arms are stable per person; the funnel counts help and annoyance', ()=>{
 assert.equal(armOf('help_window','u1',{}),'control');
 const env={BEAR_EXPERIMENTS:'help_window'};const arms=new Set(Array.from({length:40},(_,k)=>armOf('help_window',`user-${k}`,env)));
 assert.deepEqual([...arms].sort(),['control','later'],'both arms used');assert.equal(armOf('help_window','user-7',env),armOf('help_window','user-7',env),'stable');
 const ev=(event,d={})=>({type:'proactive',detail:{event,system:'004',knowledge:'general',...d}});
 const f=helpFunnel([ev('help_planned'),ev('help_planned'),ev('help_planned',{knowledge:'confirmed',system:'014'}),ev('help_opened'),ev('help_remember'),ev('help_less'),{type:'capture',detail:{}}]);
 assert.equal(f.planned,3);assert.equal(f.opened,1);assert.equal(f.helpRate,0.33);assert.equal(f.annoyRate,0.33);
 assert.deepEqual(f.by['knowledge:general'],{planned:2,helped:1,annoyed:1});
});

test('an hour into her window for the "later" arm only when the experiment is on', async()=>{
 const s=await sarah();const p=await ensureProfile(s);
 const id=[...Array(200).keys()].map(k=>`u${k}`).find(u=>armOf('help_window',u,{BEAR_EXPERIMENTS:'help_window'})==='later');
 const plan=decide({profile:{...p,userId:id},tasks:[],now:at('2026-12-07'),env:{BEAR_EXPERIMENTS:'help_window'}},1);assert.equal(local(plan[0].at),'Mon 4:30 pm');
 assert.equal(local(decide({profile:{...p,userId:id},tasks:[],now:at('2026-12-07'),env:{}},1)[0].at),'Mon 3:30 pm');
});

test('Thursday gift ideas (spec section 19): only because she asked on Wednesday, ready the next day, honest about what they are', async()=>{
 const s=await sarah();await saveProfile(s,{people:[{role:'child',name:'Emma'}]});
 for(const d of DAYS.slice(0,2))await morning(s,d);
 const wed=(await morning(s,'2026-12-09'))[0];assert.equal(wed.title,'Any Christmas gifts still to sort?');
 await answerHelp(s,{id:idOf(wed),action:'sort',items:['Mum, Emma and the teacher']},at('2026-12-09','16:00'));
 const r=await answerHelp(s,{id:idOf(wed),action:'prepare'},at('2026-12-09','16:01'));assert.equal(r.prepared,'2026-12-10');
 const thu=(await morning(s,'2026-12-10')).filter(m=>local(m.at).startsWith('Thu'));
 assert.equal(thu.length,1,'she asked: it comes the next day, even straight after Wednesday');assert.equal(thu[0].title,'Gift ideas are ready.');
 assert.equal(thu[0].body,'A few ideas each for Mum, Emma and the teacher, as you asked.');
 const h=(await readyHelp(s,idOf(thu[0]),at('2026-12-10','15:35'))).items[0];
 assert.match(h.prepared.items[0],/^Mum: A framed family photo/);assert.match(h.prepared.items[1],/^Emma: A book series to start/,'Emma is her child (from her family)');
 assert.match(h.prepared.items[2],/^The teacher: A card the kids write themselves/);
 assert.match(h.prepared.note,/not researched products or prices/);
 const fri=(await morning(s,'2026-12-11')).filter(m=>local(m.at).startsWith('Fri'));assert.equal(fri.length,0,'and the usual pacing after that');
});

// ---------- regressions found in review ----------
test('a confirmed birthday is not lost behind something sent the day before; it stays offerable for a few days', async()=>{
 const s=await sarah({categories:['celebrations']});
 await saveSystem(s,{systemId:'013',person:'Emma',items:[{text:'A bike',source:'added'}],answer:{id:'birthday',value:'2019-01-07'}},at('2026-12-01'));
 const ms=helps(await planMessages(s,at('2026-12-15')));const days=ms.map(m=>[m.help.oppId,local(m.at)]);
 assert.ok(ms.some(m=>m.help.oppId==='birthday-emma-2027'),`the birthday still goes (${JSON.stringify(days)})`);
 const b=ms.find(m=>m.help.oppId==='birthday-emma-2027');assert.match(b.title,/^Emma’s birthday is in (3 weeks|\d+ days) \(Thu 7 Jan\)\.$/);
});

test('"Not today" on a dated offer brings it back tomorrow; a birthday with ideas can still become a to-do', async()=>{
 const s=await sarah({categories:['celebrations']});
 await saveSystem(s,{systemId:'013',person:'Emma',items:[{text:'A bike',source:'added'}],answer:{id:'birthday',value:'2019-01-07'}},at('2026-12-01'));
 const i=()=>ensureProfile(s).then(profile=>({profile,tasks:[],now:at('2026-12-17','16:00')}));
 const o=candidatesOn(await i(),'2026-12-17').find(x=>x.systemId==='014');
 assert.ok(o.actions.includes('sort'),'Add it to my list is there');assert.ok(!o.actions.includes('remember'));
 await answerHelp(s,{id:o.id,action:'later'},at('2026-12-17','16:00'));
 const r=await readyHelp(s,null,at('2026-12-18','09:00'));assert.ok(r.items.some(x=>x.id===o.id),'back in Bear Helps the next day');
 const add=await answerHelp(s,{id:o.id,action:'sort'},at('2026-12-18','09:05'));assert.equal(add.created,1);
 assert.deepEqual((await s.list('tasks')).map(t=>[t.title,t.dueAt?.slice(0,10)]),[['Emma’s birthday present','2027-01-04']]);
});

test('"Not relevant" on one birthday or one bill leaves the others alone', async()=>{
 const s=await sarah({categories:['celebrations']});const now=at('2026-12-17');
 await saveProfile(s,{facts:[{subject:'Emma',key:'birthday',value:'2019-01-07',level:'confirmed',source:'answer',system:'014',at:now.toISOString()},
  {subject:'Liam',key:'birthday',value:'2020-01-08',level:'confirmed',source:'answer',system:'014',at:now.toISOString()}]});
 const emma=candidatesOn({profile:await ensureProfile(s),tasks:[],now},'2026-12-17').find(x=>x.id==='birthday-emma-2027');
 await answerHelp(s,{id:emma.id,action:'irrelevant'},now);
 const p=await ensureProfile(s);const c=candidatesOn({profile:p,tasks:[],now},'2026-12-18');
 assert.equal(allowed(p,c.find(x=>x.id==='birthday-liam-2027'),now),null,'Liam’s still comes');
 assert.ok(allowed(p,c.find(x=>x.id==='birthday-emma-2027'),now),'Emma’s does not');
});

test('a withdrawn re-offer puts her earlier answer back; an answer during planning is not overwritten; re-offers are new notifications', async()=>{
 const s=await sarah({categories:['celebrations']});
 await saveProfile(s,{oppHistory:{'christmas-2026':{state:'ignored',at:at('2026-12-01','15:30').toISOString(),n:3,sent:at('2026-12-01','15:30').toISOString()}}});
 const m=helps(await planMessages(s,at('2026-12-09')))[0];assert.equal(m.help.oppId,'christmas-2026');assert.notEqual(m.id,'help-christmas-2026','a new id per day, so the server sends it');
 let h=(await ensureProfile(s)).oppHistory['christmas-2026'];assert.equal(h.state,'offered');assert.equal(h.prev.state,'ignored');
 await setProactive(s,{on:false},at('2026-12-09','09:00'));await setProactive(s,{on:true},at('2026-12-09','09:01'));
 await saveProfile(s,{dayMode:'wiped',dayModeSetAt:at('2026-12-09','09:02').toISOString()});
 await planMessages(s,at('2026-12-09','09:03'));h=(await ensureProfile(s)).oppHistory['christmas-2026'];
 assert.ok(h.state==='ignored'&&h.n===3||h.state==='offered'&&h.prev?.n===3,`the old answer survives (${JSON.stringify(h)})`);
});

test('a dentist appointment does not hide the rego; opening a notification late still counts as opened; Tuesday answers in Bear Helps don’t block Wednesday', async()=>{
 const s=await sarah({categories:['cars','celebrations']});const now=at('2026-12-08');
 await saveProfile(s,{facts:[{subject:null,key:'rego_due',value:'2027-01-15',level:'confirmed',source:'answer',system:'135',at:now.toISOString()}]});
 await add(s,{title:'Dentist',dueAt:'2027-01-15'});
 assert.ok(candidatesOn({profile:await ensureProfile(s),tasks:await s.list('tasks'),now},'2026-12-25').some(o=>o.systemId==='135'),'a different thing that day');
 await add(s,{title:'Pay the rego',dueAt:'2027-01-15'});
 assert.ok(!candidatesOn({profile:await ensureProfile(s),tasks:await s.list('tasks'),now},'2026-12-25').some(o=>o.systemId==='135'),'the rego itself: not offered');
 const t=await sarah({categories:['celebrations','meals']});const m=helps(await planMessages(t,at('2026-12-07')))[0];
 const r=await readyHelp(t,idOf(m),at('2026-12-10','12:00'));assert.equal(r.focus,idOf(m));
 assert.equal((await ensureProfile(t)).oppHistory[idOf(m)].state,'opened','opened, even after two days');
 const u=await sarah({categories:['celebrations','meals']});
 const tue=(await readyHelp(u,null,at('2026-12-08','12:00'))).items.find(x=>x.id==='christmas-2026');await answerHelp(u,{id:tue.id,action:'done'},at('2026-12-08','12:01'));
 const wed=helps(await planMessages(u,at('2026-12-09'))).filter(x=>local(x.at).startsWith('Wed'));assert.equal(wed.length,1,'answering in Bear Helps is not a notification');
});
