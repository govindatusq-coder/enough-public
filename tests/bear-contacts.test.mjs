// Bear Brain → Contacts: the directory as shipped, saving her own numbers (private, on her profile), search, the dialler
// number, and the count Bear Brain shows. Nothing here calls, texts or shares anyone.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {CATEGORIES,DIRECTORY,directoryById} from '../lib/bear/contacts/directory.ts';
import {changeContact,contactInput,listContacts,dialOf,findContacts,MAX_CONTACTS} from '../lib/bear/contacts/service.ts';
import {flags} from '../lib/bear/flags.ts';

const backend=new MemoryBackend();let n=0;
async function user(){const s=backend.for(`c1c1c1c1-0000-4000-8000-${String(++n).padStart(12,'0')}`);await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});return s;}
const save=(s,x)=>changeContact(s,contactInput.parse({action:'save',...x}));

test('the directory: 500 contacts, 25 kinds of 20, its own ids (not Bear Rhythm’s LB ids)',()=>{
 assert.equal(DIRECTORY.length,500);assert.equal(CATEGORIES.length,25);
 for(const c of CATEGORIES)assert.equal(DIRECTORY.filter(e=>e.category===c).length,20,c);
 assert.equal(new Set(DIRECTORY.map(e=>e.id)).size,500);assert.ok(DIRECTORY.every(e=>/^C\d{3}$/.test(e.id)));
 assert.equal(DIRECTORY[0].label,'Triple Zero');assert.equal(DIRECTORY[0].dial,'000');
});
test('public numbers say where they came from; templates carry no number; no business is recommended',()=>{
 const phones=DIRECTORY.filter(e=>e.kind==='phone');assert.equal(phones.length,32);
 for(const e of phones){assert.ok(e.phone&&e.dial&&/^\d{3,}$/.test(e.dial),e.label);assert.match(e.url,/^https:\/\//,e.label);assert.equal(e.checked,'2027-01-01',e.label);}
 for(const e of DIRECTORY.filter(x=>x.kind==='link'))assert.ok(e.url&&!e.phone,e.label);
 const t=DIRECTORY.filter(e=>e.kind==='template');assert.equal(t.length,464);
 for(const e of t)assert.ok(!e.phone&&!e.dial&&!e.provider&&!e.url,e.label);
 assert.ok(!JSON.stringify(DIRECTORY).match(/Jetset|Amalfi/),'example businesses are not in the app');
 assert.equal(directoryById.get('C061').label,'Plumber');assert.equal(directoryById.get('C061').kind,'template');
});
test('saving her own: against a kind from the list, or her own kind; edited in place; removed; kept on her profile',async()=>{
 const s=await user();
 const a=await save(s,{ref:'C301',name:'Aqua Kids',phone:'07 3000 1234',note:'Ask for Jo'});
 assert.equal(a.contact.label,'Swimming school');assert.equal(a.contact.category,'Sport and activities');assert.equal(a.contact.ref,'C301');
 const b=await save(s,{category:'Pets',label:'Dog groomer',name:'Fluffy Cuts',phone:'0412 345 678'});assert.equal(b.contact.ref,null);
 assert.equal((await listContacts(s)).length,2);
 const e=await save(s,{id:a.contact.id,name:'Aqua Kids Ipswich',phone:'07 3000 1234'});assert.equal(e.saved.length,2);assert.equal(e.contact.label,'Swimming school','the kind stays');
 assert.equal((await ensureProfile(s)).contacts.find(c=>c.id===a.contact.id).name,'Aqua Kids Ipswich');
 const r=await changeContact(s,contactInput.parse({action:'remove',id:b.contact.id}));assert.deepEqual(r.saved.map(c=>c.name),['Aqua Kids Ipswich']);
 // Someone else's account never sees hers.
 assert.equal((await listContacts(await user())).length,0);
});
test('what isn’t kept: no name or number, a bad number, an unknown kind, her own with no kind, too many',async()=>{
 const s=await user();
 await assert.rejects(()=>save(s,{ref:'C301'}),/name or a number/);
 assert.throws(()=>contactInput.parse({action:'save',ref:'C301',phone:'call me maybe'}));
 assert.throws(()=>contactInput.parse({action:'save',ref:'C301',phone:'12'}));
 await assert.rejects(()=>save(s,{ref:'C999',name:'X'}),/isn’t in the list/);
 await assert.rejects(()=>save(s,{name:'Someone'}),/what kind/);
 await assert.rejects(()=>save(s,{id:crypto.randomUUID(),name:'Gone'}),/isn’t there/);
 assert.throws(()=>contactInput.parse({action:'save',category:'Not a category',label:'x',name:'y'}));
 const p=await ensureProfile(s);await s.update('profiles',p.id,{contacts:Array.from({length:MAX_CONTACTS},(_,i)=>({id:crypto.randomUUID(),ref:null,category:'Pets',label:'Vet',name:`V${i}`,phone:null,note:null,updatedAt:'2027-01-01T00:00:00Z'}))});
 await assert.rejects(()=>save(s,{ref:'C301',name:'One more'}),/up to 300/);
});
test('the dialler gets digits only; a number she typed is shown as she typed it',()=>{
 assert.equal(dialOf('13 19 62'),'131962');assert.equal(dialOf('+61 (412) 345-678'),'+61412345678');assert.equal(dialOf('000'),'000');
 assert.equal(dialOf(''),null);assert.equal(dialOf('12'),null);assert.equal(dialOf(null),null);
});
test('search: by what is wrong, by kind, by a name she saved',()=>{
 const labels=q=>findContacts(q,[]).entries.map(e=>e.label);
 assert.equal(labels('fridge')[0],'Fridge repairer');
 assert.ok(labels('power out').includes('Energex outages'));
 assert.ok(labels('swimming').includes('Swimming school'));
 assert.ok(labels('poison').includes('Poisons Information Centre'));
 assert.deepEqual(labels(''),[]);
 const saved=[{id:'x',ref:'C301',category:'Sport and activities',label:'Swimming school',name:'Aqua Kids',phone:'07 3000 1234',note:null,updatedAt:''},
  {id:'y',ref:null,category:'Pets',label:'Dog groomer',name:'Fluffy Cuts',phone:null,note:'Tuesdays',updatedAt:''}];
 assert.equal(findContacts('aqua',saved).entries[0].label,'Swimming school');
 assert.deepEqual(findContacts('groomer',saved).own.map(c=>c.name),['Fluffy Cuts']);
 assert.deepEqual(findContacts('tuesday',saved).own.map(c=>c.name),['Fluffy Cuts']);
});
test('on unless BEAR_CONTACTS=off',()=>{assert.equal(flags.contacts({}),true);assert.equal(flags.contacts({BEAR_CONTACTS:'off'}),false);});
