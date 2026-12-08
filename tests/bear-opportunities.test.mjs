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
const idOf=m=>m.id.slice(5);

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
