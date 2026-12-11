// Skip missed days: after a week that went sideways, one tap moves the routines whose days have passed on to their next day,
// so the next one is kept and nothing counts as done. Anything still owed (a bill, a fee, a form) stays open. Undo for a few hours.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {addOne} from '../lib/bear/board/service.ts';
import {applyWhen} from '../lib/bear/services/when.ts';
import {missedOf,isObligation,skipMissed,unskipMissed} from '../lib/bear/rre/missed.ts';
import {loadView} from '../lib/bear/rre/load-groups.ts';

// Mon 7 Dec 2026 7 am: she sets things up. Fri 11 Dec 10 am: back after a week at home with a sick child.
const MON=new Date('2026-12-07T07:00:00+11:00');const FRI=new Date('2026-12-11T10:00:00+11:00');
async function setUp(){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true});
 const make=async(title,date,repeat)=>{const t=await addOne(s,{title},MON);await applyWhen(s,[t.id],{date,time:null,urgent:false,repeat,early:null},MON);return t.id;};
 return {s,lunch:await make('Pack lunch','2026-12-07','weekday'),bins:await make('Bins out','2026-12-01','week'),
  fee:await make('Pay the camp fee','2026-12-08','month'),call:await make('Ring Nan','2026-12-08',null)};
}
const task=(s,id)=>s.get('tasks',id);

test('it counts the days each routine missed and finds the next one',()=>{
 const t={id:'x',title:'Pack lunch',status:'open',repeat:'weekday',dueAt:'2026-12-07',rre:null,isDemo:false};
 assert.deepEqual(missedOf(t,'2026-12-11'),{id:'x',title:'Pack lunch',count:4,from:'2026-12-07',next:'2026-12-11',repeat:'weekday'},'Mon–Thu missed; Friday is still to come');
 assert.equal(missedOf({...t,dueAt:'2026-12-04'},'2026-12-07').next,'2026-12-07','a weekday routine skips the weekend');
 assert.equal(missedOf({...t,dueAt:'2026-12-11'},'2026-12-11'),null,'due today: nothing missed yet');
 assert.equal(missedOf({...t,repeat:null},'2026-12-11'),null,'a one-off past its date is not a routine');
 for(const title of ['Pay the camp fee','School excursion permission slip','Car rego','Netflix subscription','Rent'])assert.ok(isObligation({title,rre:null}),title);
 for(const title of ['Pack lunch','Bins out','Read a book with Mia','Water the garden'])assert.ok(!isObligation({title,rre:null}),title);
 assert.ok(isObligation({title:'Swimming',rre:{kind:'bill'}}),'Bear’s plan says it’s a bill');
});

test('one tap clears the missed lunches and bins, keeps the next ones, and leaves the camp fee open',async()=>{
 const {s,lunch,bins,fee,call}=await setUp();
 const before=await loadView(s,FRI);
 assert.deepEqual(before.missed.map(m=>[m.title,m.count,m.next]),[['Pack lunch',4,'2026-12-11'],['Bins out',2,'2026-12-15']]);
 const {skipped}=await skipMissed(s,null,FRI);
 assert.equal(skipped.length,2);
 assert.equal((await task(s,lunch)).dueAt,'2026-12-11');assert.equal((await task(s,bins)).dueAt,'2026-12-15');
 for(const id of [lunch,bins])assert.equal((await task(s,id)).status,'open','skipped, not done');
 assert.equal((await task(s,fee)).dueAt,'2026-12-08','the camp fee is still owed: untouched');
 assert.equal((await task(s,call)).dueAt,'2026-12-08','a one-off is hers to decide');
 // Nothing was counted as finished: no completions, no relief, nothing for settled days.
 const ev=await s.list('behaviour_events');
 assert.ok(!ev.some(e=>e.type==='task_completed'||(e.type==='relief'&&e.detail.event==='responsibility_completed')));
 assert.ok(ev.some(e=>e.type==='load_action'&&e.detail.action==='skip_missed'&&e.detail.days===6));
 assert.equal((await ensureProfile(s)).adaptive?.weekdays,undefined);
 assert.deepEqual((await loadView(s,FRI)).missed,[],'nothing left to skip');
 // The reminder she had on is planned again for the new day, not left on a day that has gone.
 const r=(await task(s,bins)).remind;if(r?.on)assert.ok(Date.parse(r.at)>FRI.getTime());
});

test('only the routines she names are skipped when she picks one',async()=>{
 const {s,lunch,bins}=await setUp();
 await skipMissed(s,[bins],FRI);
 assert.equal((await task(s,bins)).dueAt,'2026-12-15');assert.equal((await task(s,lunch)).dueAt,'2026-12-07');
});

test('Undo puts them back exactly, but only for a few hours',async()=>{
 const {s,lunch,bins}=await setUp();const was=await task(s,lunch);
 await skipMissed(s,null,FRI);
 assert.deepEqual(await unskipMissed(s,[lunch],new Date(FRI.getTime()+3600e3)),{restored:1});
 const back=await task(s,lunch);assert.equal(back.dueAt,'2026-12-07');assert.deepEqual(back.remind,was.remind);assert.equal(back.skipUndo,null);
 assert.deepEqual(await unskipMissed(s,[bins],new Date(FRI.getTime()+7*3600e3)),{restored:0},'too late');
 assert.equal((await task(s,bins)).dueAt,'2026-12-15');
});
