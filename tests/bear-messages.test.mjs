// What Bear says on her phone, and when: reminders on by default, the weekly note, a "today" note on busy days, chases for
// people who haven't replied, wins, and one set of limits for all of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {buildMessages,fitMessages,readyStep,planMessages} from '../lib/bear/services/messages.ts';
import {remindByDefault,setRemind} from '../lib/bear/reminders/service.ts';
import {updateTask} from '../lib/bear/services/task-edit.ts';
import {stamp} from '../lib/bear/store/store.ts';

const TZ='Australia/Sydney';
const NOW=new Date('2026-12-05T10:00:00+11:00');   // Saturday 10 am
const task=(o)=>({id:o.id||crypto.randomUUID(),userId:'u',createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o});
const profile=(o={})=>({lifeRhythm:{timezone:TZ},notification:{pushEnabled:true,quietStartMinute:21*60,quietEndMinute:7*60,permission:'granted'},...o});
const local=(iso)=>new Intl.DateTimeFormat('en-AU',{timeZone:TZ,weekday:'short',hour:'numeric',minute:'2-digit',hour12:true}).format(new Date(iso)).replace(/\s+/g,' ');
async function person(o={}){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true,...o});return s;}
const add=(s,o)=>s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o}));

test('reminders are on by default for anything with a due date; what she turned off stays off', async()=>{
 const s=await person();
 const a=await add(s,{title:'Return the excursion form',dueAt:'2026-12-10'});
 const b=await add(s,{title:'Pay the rego',dueAt:'2026-12-12'});
 const c=await add(s,{title:'Sort the garage'});                       // no date: nothing to remind ahead of
 const d=await add(s,{title:'Old thing',dueAt:'2026-12-01'});           // already past
 const e=await add(s,{title:'Example task',dueAt:'2026-12-10',isDemo:true});
 await setRemind(s,b.id,{action:'off'},NOW);
 assert.equal(await remindByDefault(s,NOW),1);
 const got=async id=>(await s.get('tasks',id)).remind;
 assert.equal((await got(a.id)).on,true);assert.equal((await got(a.id)).by,'bear');assert.ok((await got(a.id)).at);
 assert.equal((await got(b.id)).on,false,'she turned it off: it stays off');
 assert.equal(await got(c.id),undefined);assert.equal(await got(d.id),undefined);assert.equal(await got(e.id),undefined);
 assert.equal(await remindByDefault(s,NOW),0,'nothing new: nothing done');
 const off=await person({remindDefault:false});await add(off,{title:'Return the excursion form',dueAt:'2026-12-10'});
 assert.equal(await remindByDefault(off,NOW),0,'default switched off: only the ones she turns on');
});

test('moving the due date in the editor moves the reminder with it', async()=>{
 const s=await person();const a=await add(s,{title:'Return the excursion form',dueAt:'2026-12-10'});
 await remindByDefault(s,NOW);const before=(await s.get('tasks',a.id)).remind.at;
 // The editor uses the real clock, so the new date is always a fortnight from today.
 await updateTask(s,a.id,{dueAt:new Date(Date.now()+14*864e5).toISOString().slice(0,10)});
 const after=(await s.get('tasks',a.id)).remind;assert.equal(after.on,true);assert.ok(Date.parse(after.at)>Date.parse(before),'timed for the new date');
});

test('the weekly note: the week ahead, what Bear has ready, and what she got done', ()=>{
 const ready={v:1,execution:{state:'ready_for_review',prepared:{kind:'bill',title:'Swim fees',lines:[],links:[],note:'',at:NOW.toISOString()},log:[],key:null}};
 const tasks=[task({title:'Pay the swim fees',dueAt:'2026-12-08',rre:ready}),task({title:'Return the excursion form',dueAt:'2026-12-10'}),task({title:'Book the vet',dueAt:'2026-12-12'}),task({title:'Next month',dueAt:'2027-01-20'})];
 const done=[{at:'2026-12-01T10:00:00Z',bear:true},{at:'2026-12-03T10:00:00Z',bear:false},{at:'2026-12-04T10:00:00Z',bear:true},{at:'2026-11-20T10:00:00Z',bear:true}];
 const ms=buildMessages({tasks,profile:profile(),now:NOW,done});
 const brief=ms.find(m=>m.kind==='brief');
 assert.equal(local(brief.at),'Sun 7:00 pm');assert.equal(brief.title,'Your week');
 assert.equal(brief.body,'3 things this week: Pay the swim fees (Tue), Return the excursion form (Thu) and 1 more. I’ve done most of the first one. You got 3 things done this week, and Bear set up 2 of them.');
 // She picks the day and time.
 const mon=buildMessages({tasks,profile:profile({brief:{weekday:1,minute:7*60+30}}),now:NOW,done:[]}).find(m=>m.kind==='brief');
 assert.equal(local(mon.at),'Mon 7:30 am');
 assert.ok(!buildMessages({tasks,profile:profile({brief:{on:false}}),now:NOW}).some(m=>m.kind==='brief'),'off: no weekly note');
 assert.ok(!buildMessages({tasks:[],profile:profile(),now:NOW}).some(m=>m.kind==='brief'),'nothing to say: no buzz');
});

test('a reminder for something Bear has prepared opens straight to the last step', ()=>{
 const prep=(kind)=>({rre:{execution:{state:'ready_for_review',prepared:{kind}}}});
 assert.deepEqual(readyStep({id:'t',...prep('draft')}),{label:'Review & send',url:'/bear/brain/t?ready=1'});
 assert.equal(readyStep({id:'t',...prep('bill')}).label,'Pay');assert.equal(readyStep({id:'t',...prep('call')}).label,'Book');assert.equal(readyStep({id:'t',...prep('note')}).label,'Confirm');
 assert.equal(readyStep({id:'t',rre:{execution:{state:'preparing',prepared:null}}}),null);
 const t=task({title:'Pay the swim fees',dueAt:'2026-12-10',...prep('bill'),remind:{on:true,at:'2026-12-08T19:30:00+11:00',by:'bear',reasons:[]}});
 const m=buildMessages({tasks:[t],profile:profile(),now:NOW}).find(x=>x.kind==='remind');
 assert.equal(m.body,'Bear has it ready: Pay. Due Thu 10 Dec.');assert.equal(m.url,`/bear/brain/${t.id}?ready=1`);assert.equal(m.category,'BEAR_REMIND');
});

test('a "today" note on busy days, first thing', ()=>{
 const tasks=['Swim fees','Excursion form','Book the vet'].map(title=>task({title,dueAt:'2026-12-09'}));
 const m=buildMessages({tasks,profile:profile(),now:NOW}).find(x=>x.kind==='today');
 assert.equal(local(m.at),'Wed 7:45 am');assert.equal(m.body,'3 things due today: Swim fees, Excursion form and 1 more.');
 assert.ok(!buildMessages({tasks:tasks.slice(0,2),profile:profile(),now:NOW}).some(x=>x.kind==='today'),'two things is not a busy day');
});

test('chasing: two, five and nine days after she started waiting, one at a time', ()=>{
 const agent={milestone:'waiting_person',waitingFor:'Sam Jones',handoffs:[{state:'user_reported',updatedAt:'2026-12-04T09:00:00+11:00'}],watches:[]};
 const t=task({title:'Ask Sam about the Saturday swim carpool',agent});
 const ms=buildMessages({tasks:[t],profile:profile(),now:NOW});const c=ms.filter(x=>x.kind==='chase');
 assert.equal(c.length,1);assert.equal(local(c[0].at),'Sun 10:00 am');
 assert.equal(c[0].title,'No reply from Sam yet');assert.equal(c[0].body,'Sam hasn’t replied about the Saturday swim carpool. Want Bear to draft a quick nudge?');assert.equal(c[0].url,`/bear/brain/${t.id}?chase=1`);
 const later=buildMessages({tasks:[t],profile:profile(),now:new Date('2026-12-06T11:00:00+11:00')}).find(x=>x.kind==='chase');assert.equal(local(later.at),'Wed 10:00 am');
 const w=task({title:'Hear back from the plumber',listId:'waiting',createdAt:'2026-12-04T09:00:00+11:00'});
 assert.equal(buildMessages({tasks:[w],profile:profile(),now:NOW}).find(x=>x.kind==='chase').body,'Still waiting to hear back on the plumber? Bear can draft a quick nudge.');
 const replied=task({title:'Saturday swim carpool',agent:{...agent,milestone:'agreed',waitingFor:null}});
 assert.ok(!buildMessages({tasks:[replied],profile:profile(),now:NOW}).some(x=>x.kind==='chase'),'replied: no chase');
});

test('a nudge reads naturally', async()=>{
 const {nudgeAbout,nudgeText}=await import('../lib/bear/domain/nudge.ts');
 assert.equal(nudgeAbout('Hear back from the plumber about the quote'),'about the quote');
 assert.equal(nudgeAbout('Chase Sam re Saturday'),'about Saturday');
 assert.equal(nudgeAbout('Sam to confirm the carpool'),'about the carpool');
 assert.equal(nudgeAbout('Follow up the school excursion money'),'on the school excursion money');
 assert.equal(nudgeText('Hear back from the plumber about the quote',null,'Sarah'),'Hi, just following up about the quote. Could you let me know when you get a chance? Thanks, Sarah');
 assert.equal(nudgeText('Chase Sam re Saturday','Sam Jones',null),'Hi Sam, just following up about Saturday. Could you let me know when you get a chance? Thanks');
});

test('the limits: never in quiet hours, two a day (a third only if due within a day), one per task, and her own choice', ()=>{
 const m=(id,at,o={})=>({id,kind:'remind',taskId:id,at,title:id,body:'',url:'/',category:null,essential:false,...o});
 const o={tz:TZ,quiet:{startMinute:21*60,endMinute:7*60},now:NOW};
 const late=fitMessages([m('a','2026-12-06T22:30:00+11:00')],o);assert.equal(local(late[0].at),'Mon 7:00 am','moved to when quiet hours end');
 const early=fitMessages([m('a','2026-12-07T05:00:00+11:00')],o);assert.equal(local(early[0].at),'Mon 7:00 am');
 const day=[m('a','2026-12-07T08:30:00+11:00'),m('b','2026-12-07T12:00:00+11:00'),m('c','2026-12-07T19:30:00+11:00'),m('d','2026-12-07T18:00:00+11:00',{essential:true})];
 assert.deepEqual(fitMessages(day,o).map(x=>x.id).sort(),['a','b','d'],'two, plus the one due within a day');
 assert.deepEqual(fitMessages([m('a','2026-12-07T08:30:00+11:00'),m('a2','2026-12-07T19:30:00+11:00',{taskId:'a',kind:'checkin'})],o).map(x=>x.id),['a'],'one per task a day');
 assert.equal(fitMessages(day,{...o,comms:'only_when_open'}).length,0);
 assert.deepEqual(fitMessages(day,{...o,comms:'important_only'}).map(x=>x.id),['d']);
 assert.equal(fitMessages(day,{...o,comms:'daily_checkin'}).length,1);
 assert.equal(fitMessages([m('a','2026-12-05T09:00:00+11:00')],o).length,0,'already past: dropped');
});

test('private things stay private in every message', ()=>{
 const t=task({title:'Pick up the prescription',dueAt:'2026-12-09',remind:{on:true,at:'2026-12-08T19:30:00+11:00',by:'bear',reasons:['x']}});
 const all=buildMessages({tasks:[t,task({title:'b',dueAt:'2026-12-09'}),task({title:'c',dueAt:'2026-12-09'})],profile:profile(),now:NOW});
 assert.ok(all.length>=2);assert.ok(!JSON.stringify(all).includes('prescription'));
});

test('planned from her own data', async()=>{
 const s=await person();await add(s,{title:'Return the excursion form',dueAt:'2026-12-10'});await remindByDefault(s,NOW);
 const ms=await planMessages(s,NOW);assert.ok(ms.some(x=>x.kind==='remind'));assert.ok(ms.some(x=>x.kind==='checkin'));assert.ok(ms.some(x=>x.kind==='brief'));
});
