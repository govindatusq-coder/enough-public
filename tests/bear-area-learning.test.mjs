// Work vs Home: her kind of work and her own corrections, on top of the general rules (lib/bear/domain/area-learning.ts).
// Rules only: no AI, no network.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {setTaskArea} from '../lib/bear/services/task-edit.ts';
import {classify} from '../lib/bear/services/sorter.ts';
import {refineArea,learnArea,tellingWords} from '../lib/bear/domain/area-learning.ts';

const NOW=new Date('2026-12-09T10:00:00+11:00');
async function person(extra={}){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sam',onboardingComplete:true,...extra});return s;}
const areaOf=async(s,re)=>{const t=(await openTasks(s)).find(x=>re.test(x.title));return t?(await s.get('projects',t.projectId)).areaKey:null;};
const withField=field=>({loadMap:{domains:{},workPattern:{type:'full_time',field}}});

test('the kind of work she does brings its own work words',()=>{
 const cases=[['teaching','Mark year 9 essays'],['teaching','Write lesson plans for next week'],['trades','Quote for the Smith kitchen reno'],['trades','Restock the van'],
  ['retail','Order stock for the shop'],['business','Chase unpaid invoices'],['business','Send invoice to Jenkins'],['health','Finish patient notes'],['office','Review the contract for Acme']];
 for(const [f,t] of cases){assert.notEqual(classify(t).domain,'work',`${t}: the general rules alone miss it`);assert.equal(refineArea(t,classify(t).domain,withField(f)),'work',`${f}: ${t}`);}
});
test('work words never take over a child\'s things, health, or someone not working',()=>{
 assert.equal(refineArea("Read Mia's school reports",'family',withField('teaching'),['Mia']),'family');
 assert.equal(refineArea('Book the dentist','health',withField('health')),'health');
 assert.equal(refineArea('Order stock for the shop','me',{loadMap:{domains:{},workPattern:{type:'not_working',field:'retail'}}}),'me');
 assert.equal(refineArea('Mow the lawn','home',withField('trades')),'home');
});
test('her correction teaches the telling words, not the ones that belong elsewhere',()=>{
 assert.deepEqual(tellingWords('Finish the Hendricks quote','work'),['hendricks','quote']);
 assert.ok(!tellingWords('Clean the office kitchen','work').includes('kitchen'),'kitchen stays a home word');
 const l=learnArea([],'Finish the Hendricks quote','work','2026-12-09T00:00:00Z');
 assert.equal(refineArea('Call Hendricks about the deposit','me',{areaLearning:l}),'work');
 // Latest correction wins.
 const l2=learnArea(l,'Hendricks dinner party','me','2026-12-10T00:00:00Z');assert.equal(l2.find(x=>x.word==='hendricks').area,'me');
});
test('end to end: set her work in onboarding, then drop; correct one task and the next one goes to Work too',async()=>{
 const s=await person(withField('teaching'));
 await dropBear(s,null,{text:'Mark year 9 essays',via:'text'},{},NOW);assert.equal(await areaOf(s,/essays/i),'work');
 const s2=await person();await dropBear(s2,null,{text:'Finish the Hendricks quote',via:'text'},{},NOW);
 const t=(await openTasks(s2)).find(x=>/Hendricks/.test(x.title));assert.notEqual(await areaOf(s2,/Hendricks/),'work','the rules alone miss it');
 await setTaskArea(s2,t.id,'work');assert.equal(await areaOf(s2,/Hendricks quote/),'work');
 await dropBear(s2,null,{text:'Email Hendricks the revised figures',via:'text'},{},NOW);assert.equal(await areaOf(s2,/revised figures/),'work');
});
