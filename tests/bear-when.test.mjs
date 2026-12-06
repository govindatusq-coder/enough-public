// Drop Bear's date button: the quick choices land on the right days, and what she sets (date, time, Urgent, Repeat, Early
// Reminder) is saved on what she dropped, wins over Bear's reading, and comes round again when a repeating one is ticked off.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload,dumpSchema} from '../lib/bear/board/service.ts';
import {applyWhen,nextDate,whenSchema} from '../lib/bear/services/when.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {presets,dayLabel,summary} from '../lib/bear/when-dates.ts';

const NOW=new Date('2026-12-06T19:27:00+11:00');   // Sunday evening, as in the design
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
async function drop(s,text,when){const r=await unload(s,null,{text,via:'text'},NOW);await applyWhen(s,r.added.map(a=>a.id),whenSchema.parse(when),NOW);return Promise.all(r.added.map(a=>s.get('tasks',a.id)));}

test('the quick choices: Today 6, Tomorrow 7, Next Week (Monday) 7, Next Weekend (Saturday) 12', ()=>{
 const local=new Date(2026,11,6,19,27);
 assert.deepEqual(presets(local),{today:'2026-12-06',tomorrow:'2026-12-07',nextWeek:'2026-12-07',nextWeekend:'2026-12-12'});
 assert.deepEqual(presets(new Date(2026,11,9,9)),{today:'2026-12-09',tomorrow:'2026-12-10',nextWeek:'2026-12-14',nextWeekend:'2026-12-12'},'midweek');
 assert.equal(presets(new Date(2026,11,12,9)).nextWeekend,'2026-12-19','on Saturday, next weekend is next week’s');
 assert.equal(dayLabel('2026-12-09',local),'Wed 9 Dec');
 assert.equal(summary({date:'2026-12-07',time:'09:30',urgent:true,repeat:'week',early:60},local),'Tomorrow · 9:30 am · Urgent · Every week · Remind 1 hour before');
});

test('a day she picks wins over the one Bear read, and Bear reminds her ahead of it', async()=>{
 const s=await person();const [t]=await drop(s,'Return the camp form by Friday',{date:'2026-12-09',time:null});
 assert.equal(t.dueAt,'2026-12-09');assert.equal(t.remind?.on,true);assert.equal(t.remind.by,'bear');
});

test('Urgent with a time: an alarm at that time, and marked red', async()=>{
 const s=await person();const [t]=await drop(s,'Return the camp form',{date:'2026-12-08',time:'08:15',urgent:true});
 assert.equal(t.dueAt,'2026-12-08');assert.equal(t.dueTime,'08:15');assert.equal(t.light?.level,'red');
 assert.equal(t.remind.by,'you');assert.equal(new Date(t.remind.at).toISOString(),new Date('2026-12-08T08:15:00+11:00').toISOString());
});

test('an early reminder: that long before (9 am when there’s no time)', async()=>{
 const s=await person();const [t]=await drop(s,'Pay the swim fees',{date:'2026-12-10',early:1440});
 assert.equal(new Date(t.remind.at).toISOString(),new Date('2026-12-09T09:00:00+11:00').toISOString());assert.equal(t.early,1440);
});

test('Urgent with no date: marked red; Bear’s own reading of the date stays', async()=>{
 const s=await person();const [t]=await drop(s,'Book the vet by 10 December',{date:null,urgent:true});
 assert.equal(t.light?.level,'red');assert.equal(t.dueAt,'2026-12-10');
});

test('repeats: ticked off, the next one is there with the same time and urgency, never one already missed', async()=>{
 const s=await person();const [t]=await drop(s,'Put the bins out',{date:'2026-12-07',time:'19:00',urgent:true,repeat:'week'});
 const r=await completeTask(s,{taskId:t.id,method:null,expectNext:null},new Date('2026-12-07T19:30:00+11:00'));
 const next=await s.get('tasks',r.next.id);
 assert.equal(next.dueAt,'2026-12-14');assert.equal(next.dueTime,'19:00');assert.equal(next.repeat,'week');assert.equal(next.light?.level,'red');assert.equal(next.status,'open');
 // Ticked off weeks late: the next is the first still ahead.
 const r2=await completeTask(s,{taskId:next.id,method:null,expectNext:null},new Date('2027-01-05T10:00:00+11:00'));
 assert.equal((await s.get('tasks',r2.next.id)).dueAt,'2027-01-11');
 assert.equal(nextDate('2026-12-11','weekday'),'2026-12-14','Friday → Monday');assert.equal(nextDate('2026-01-31','month'),'2026-02-28');
});

test('the Drop Bear request accepts it, and only what the button can send', ()=>{
 assert.ok(dumpSchema.parse({text:'x',when:{date:'2026-12-07',time:'09:00',urgent:false,repeat:null,early:null}}).when);
 assert.throws(()=>dumpSchema.parse({text:'x',when:{date:'tomorrow'}}));
 assert.throws(()=>dumpSchema.parse({text:'x',when:{date:'2026-12-07',repeat:'hourly'}}));
});
