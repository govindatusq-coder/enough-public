// "Done it?": a chance to tick something off once she has probably done it. Bear asks; it never ticks anything off itself.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {checkins,checkinsFor,notYet,afterDueAt} from '../lib/bear/services/checkin.ts';
import {nativeSync} from '../lib/bear/places/service.ts';

const TZ='Australia/Sydney';
const NOW=new Date('2026-12-04T18:30:00+11:00');   // Friday 6:30 pm
const task=(o)=>({id:o.id||crypto.randomUUID(),userId:'u',createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title:'A task',status:'open',dueAt:null,dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...o});
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}

test('what she has probably done: due in the last fortnight, due earlier today, or Bear reminded her; most likely first, three at most', ()=>{
 const ts=[
  task({id:'yday',title:'Pay the swimming fees',dueAt:'2026-12-03'}),
  task({id:'tue',title:'Return the library books',dueAt:'2026-12-01'}),
  task({id:'old',title:'Something from ages ago',dueAt:'2026-11-01'}),
  task({id:'today5',title:'Drop off the form',dueAt:'2026-12-04',dueTime:'17:00'}),
  task({id:'tonight',title:'Book the vet',dueAt:'2026-12-04',dueTime:'20:00'}),
  task({id:'future',title:'Order the cake',dueAt:'2026-12-10'}),
  task({id:'rem',title:'Call the plumber',dueAt:'2026-12-10',remind:{on:true,at:'2026-12-04T08:30:00+11:00',by:'bear',snoozedUntil:null,risk:null,reasons:[],reminderId:null,setAt:NOW.toISOString()}}),
  task({id:'waiting',title:'Hear back from school',dueAt:'2026-12-03',readiness:'waiting'}),
  task({id:'gp',title:'Pick up the prescription',dueAt:'2026-12-03'}),
 ];
 const all=checkinsFor(ts,'2026-12-04',NOW,TZ,{},10);
 assert.deepEqual(all.map(c=>c.taskId),['today5','yday','gp','tue','rem']);
 assert.equal(all.find(c=>c.taskId==='today5').reason,'It was due at 5 pm today.');
 assert.equal(all.find(c=>c.taskId==='yday').reason,'It was due yesterday.');
 assert.equal(all.find(c=>c.taskId==='tue').reason,'It was due Tuesday.');
 assert.equal(all.find(c=>c.taskId==='rem').reason,'Bear reminded you about it.');
 assert.equal(all.find(c=>c.taskId==='gp').title,'Something on your list','health things are worded generically');
 assert.ok(!all.some(c=>['old','tonight','future','waiting'].includes(c.taskId)),'not too old, not before its time, not waiting on someone');
 assert.equal(checkinsFor(ts,'2026-12-04',NOW,TZ).length,3,'three at most');
 assert.ok(!checkinsFor(ts,'2026-12-04',NOW,TZ,{yday:'2026-12-06T00:00:00Z'},10).some(c=>c.taskId==='yday'),'"Not yet" waits');
});
test('"Not yet" means not asked again for two days; nothing is ever ticked off by Bear', async()=>{
 const s=await person();await s.insert('tasks',task({id:'t1',userId:s.userId,title:'Pay the swimming fees',dueAt:'2026-12-03'}));
 assert.equal((await checkins(s,NOW)).items.length,1);
 await notYet(s,'t1',NOW);assert.equal((await checkins(s,NOW)).items.length,0);
 assert.equal((await checkins(s,new Date(NOW.getTime()+49*3600e3))).items.length,1,'asked again after two days');
 assert.equal((await s.get('tasks','t1')).status,'open');
});
test('the phone gets a "Did you get to it?" check-in after the due date, for reminders she switched on', async()=>{
 assert.equal(afterDueAt({dueAt:'2026-12-05',dueTime:null},TZ),'2026-12-05T08:30:00.000Z','7:30 pm that evening');
 assert.equal(afterDueAt({dueAt:'2026-12-05',dueTime:'14:00'},TZ),'2026-12-05T08:30:00.000Z','an afternoon time: still the evening');
 assert.equal(afterDueAt({dueAt:'2026-12-05',dueTime:'19:00'},TZ),'2026-12-05T09:00:00.000Z','an hour after an evening time');
 assert.equal(afterDueAt({dueAt:'2026-12-05',dueTime:'20:30'},TZ),'2026-12-05T21:30:00.000Z','late at night: the next morning instead');
 const s=await person();
 await s.insert('tasks',task({id:'on',userId:s.userId,title:'Pay the swimming fees',dueAt:'2026-12-08',remind:{on:true,at:'2026-12-07T08:30:00+11:00',by:'bear',snoozedUntil:null,risk:null,reasons:[],reminderId:null,setAt:NOW.toISOString()}}));
 await s.insert('tasks',task({id:'off',userId:s.userId,title:'Order the cake',dueAt:'2026-12-08'}));
 const r=(await nativeSync(s,NOW)).reminders;const after=r.filter(x=>x.id.includes('-after-'));
 assert.equal(after.length,1);assert.equal(after[0].taskId,'on');assert.equal(after[0].title,'Did you get to it?');
 assert.match(after[0].body,/Pay the swimming fees\. Tick it off, or move the date\./);assert.equal(after[0].url,'/bear/brain/on?checkin=1');
 assert.ok(after[0].id.startsWith('remind-'),'the phone tidies it away like any reminder once it is done');
});
