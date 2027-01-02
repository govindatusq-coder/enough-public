// The iPhone widget's summary: her open jobs soonest first, resting routines left out (so a clear list shows "All clear"),
// at most six, and only what the widget needs (id, title, date).
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {completeTask} from '../lib/bear/services/completion.ts';
import {applyWhen,whenSchema} from '../lib/bear/services/when.ts';
import {widgetDigest} from '../lib/bear/services/widget.ts';

const NOW=new Date('2027-01-04T10:00:00+11:00');
const backend=new MemoryBackend();let n=0;
async function person(){const id=`d0d0d0d0-0000-4000-8000-${String(++n).padStart(12,'0')}`;const s=backend.for(id);await ensureProfile(s);await saveProfile(s,{name:'Sarah',areas:['home'],onboardingComplete:true});return s;}

test('an empty list is empty, and a ticked-off routine stays out until it comes back',async()=>{
 const s=await person();
 assert.deepEqual((await widgetDigest(s,NOW)).items,[]);
 const r=await unload(s,null,{text:'change the sheets',via:'text'},NOW);const id=r.added[0].id;
 await applyWhen(s,[id],whenSchema.parse({date:'2027-01-04',repeat:'week'}),NOW);
 assert.equal((await widgetDigest(s,NOW)).count,1);
 await completeTask(s,{taskId:id,method:null,expectNext:null},NOW);
 const d=await widgetDigest(s,NOW);
 assert.equal(d.count,0,'the next round is resting');
 assert.equal(d.v,1);
});

test('soonest first, six at most, only id, title and date',async()=>{
 const s=await person();
 const r=await unload(s,null,{text:'call the dentist. book the car service. buy a birthday card for mum. renew the rego. pay the water bill. email the school. return the library books',via:'text'},NOW);
 assert.ok(r.added.length>=7,`split into ${r.added.length}`);
 await applyWhen(s,[r.added[3].id],whenSchema.parse({date:'2027-01-05'}),NOW);
 await applyWhen(s,[r.added[5].id],whenSchema.parse({date:'2027-01-04'}),NOW);
 const d=await widgetDigest(s,NOW);
 assert.equal(d.count,r.added.length);
 assert.equal(d.items.length,6);
 assert.equal(d.items[0].id,r.added[5].id);
 assert.equal(d.items[1].id,r.added[3].id);
 for(const i of d.items)assert.deepEqual(Object.keys(i).sort(),['dueAt','id','title']);
});
