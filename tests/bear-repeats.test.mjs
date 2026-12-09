// Jobs she does on a steady rhythm (lib/bear/understand/repeats.ts), offered again through Proactive Help shortly before the
// next one looks due. Conservative: three or more times with steady gaps, or twice a year apart. Bills, repeating jobs and
// shopping are left out; nothing is added until she says yes; with Proactive Help off, nothing is offered.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {stamp} from '../lib/bear/store/store.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {repeatsIn,repeatKey,everyText,alreadyOpen} from '../lib/bear/understand/repeats.ts';
import {readyNow} from '../lib/bear/systems/opportunities.ts';
import {readyHelp,answerHelp} from '../lib/bear/systems/help.ts';

const TZ='Australia/Sydney';
const job=(title,day,extra={})=>({task:{id:`${title}-${day}`,title,...extra},at:`${day}T01:00:00.000Z`});
// Lily's check-up about every six months; the next looks due Mon 21 Dec, 12 days after NOW (Wed 9 Dec 2026).
const CHECKUPS=[job('Book Lily’s check-up','2025-06-22'),job('Book Lily’s next check-up','2025-12-20'),job('Book Lily’s check-up again','2026-06-21')];

test('what a job is, however it was worded around the edges',()=>{
 assert.equal(repeatKey('Book Lily’s next check-up'),repeatKey('Book Lily’s check-up again'));
 assert.equal(repeatKey('Pay the June water bill'),repeatKey('Pay the water bill'));
});

test('three times on steady gaps is a rhythm; the next is worked out from the last',()=>{
 const [r]=repeatsIn(CHECKUPS,TZ);
 assert.equal(r.title,'Book Lily’s check-up');assert.equal(r.count,3);assert.equal(r.last,'2026-06-21');assert.equal(r.next,'2026-12-21');
 assert.equal(everyText(r),'every 6 months');
});

test('conservative: twice is a coincidence unless a year apart; uneven gaps, bills, repeats and shopping never count',()=>{
 assert.deepEqual(repeatsIn(CHECKUPS.slice(0,2),TZ),[],'twice, six months apart');
 const yearly=repeatsIn([job('Book the chimney sweep','2025-04-02'),job('Book the chimney sweep','2026-04-05')],TZ);
 assert.equal(yearly.length,1);assert.ok(yearly[0].yearly);assert.equal(everyText(yearly[0]),'about once a year');
 assert.deepEqual(repeatsIn([job('Ring the plumber','2026-01-05'),job('Ring the plumber','2026-02-02'),job('Ring the plumber','2026-08-20')],TZ),[],'not steady');
 assert.deepEqual(repeatsIn(CHECKUPS.map(d=>({...d,task:{...d.task,billId:'b1'}})),TZ),[],'bills have their own');
 assert.deepEqual(repeatsIn(CHECKUPS.map(d=>({...d,task:{...d.task,repeat:{every:'month'}}})),TZ),[],'already repeating');
 assert.deepEqual(repeatsIn(CHECKUPS.map(d=>({...d,task:{...d.task,items:[{text:'milk'}]}})),TZ),[],'a shopping list');
 assert.deepEqual(repeatsIn(['2026-11-01','2026-11-08','2026-11-15'].map(d=>job('Put the bins out',d)),TZ),[],'weekly chores are too frequent to offer');
});

test('already on her list: not offered',()=>{
 const [r]=repeatsIn(CHECKUPS,TZ);
 assert.ok(alreadyOpen(r,[{title:'Book Lily’s check-up for December'}]));assert.ok(!alreadyOpen(r,[{title:'Book the dentist'}]));
});

test('offered through Proactive Help only when she has it on, and not when switched off by the owner',()=>{
 const profile={userId:'u',proactive:{on:true},lifeRhythm:{timezone:TZ},systems:{}};
 const got=readyNow({profile,tasks:[],now:NOW,done:CHECKUPS}).find(o=>o.id.startsWith('repeat-'));
 assert.ok(got,'offered 12 days ahead');
 assert.equal(got.title,'You’ve done “Book Lily’s check-up” every 6 months.');
 assert.match(got.body,/last one was Sun 21 Jun, so the next looks due around Mon 21 Dec/);
 assert.deepEqual(got.task,{title:'Book Lily’s check-up',due:'2026-12-21'});assert.equal(got.prepared,null,'nothing claimed as prepared');
 assert.equal(readyNow({profile:{...profile,proactive:{on:false}},tasks:[],now:NOW,done:CHECKUPS}).length,0);
 assert.ok(!readyNow({profile,tasks:[],now:NOW,done:CHECKUPS,env:{BEAR_REPEATS:'off'}}).some(o=>o.id.startsWith('repeat-')));
 assert.ok(!readyNow({profile,tasks:[{id:'o',title:'Book Lily’s check-up',status:'open'}],now:NOW,done:CHECKUPS}).some(o=>o.id.startsWith('repeat-')));
});

test('from her own done jobs to Bear Helps, and on her list only once she says yes',async()=>{
 const s=await person();const p=await ensureProfile(s);await s.update('profiles',p.id,{proactive:{on:true}});
 for(const d of CHECKUPS){const t=await addOne(s,{title:d.task.title},NOW);await s.update('tasks',t.id,{status:'done'});
  await s.insert('completions',stamp(s.userId,{taskId:t.id,billId:null,completedAt:d.at,daysBeforeDue:null,method:null}));}
 const before=(await s.list('tasks',{where:[{column:'status',value:'open'}]})).length;
 const help=await readyHelp(s,null,NOW);const item=help.items.find(x=>x.id.startsWith('repeat-'));
 assert.ok(item,'shown in Bear Helps');
 assert.equal((await s.list('tasks',{where:[{column:'status',value:'open'}]})).length,before,'nothing added unasked');
 await answerHelp(s,{id:item.id,action:'sort'},NOW);
 const open=await s.list('tasks',{where:[{column:'status',value:'open'}]});const added=open.find(t=>t.title==='Book Lily’s check-up');
 assert.ok(added);assert.equal(added.dueAt?.slice(0,10),'2026-12-21');
 assert.ok(!(await readyHelp(s,null,NOW)).items.some(x=>x.id.startsWith('repeat-')),'not offered again once on her list');
});

test('the phone plan can carry it too, in a window she chose, once',async()=>{
 const {buildMessages}=await import('../lib/bear/services/messages.ts');
 const profile={userId:'u',proactive:{on:true,windows:['afternoon']},lifeRhythm:{timezone:TZ},systems:{},notification:{}};
 const help=buildMessages({tasks:[],profile,now:NOW,history:CHECKUPS}).filter(m=>m.kind==='help'&&m.url.includes('repeat-'));
 assert.equal(help.length,1);assert.match(help[0].title,/every 6 months/);
 assert.equal(buildMessages({tasks:[],profile,now:NOW}).filter(m=>m.kind==='help'&&m.url.includes('repeat-')).length,0,'no history, no repeat');
});
