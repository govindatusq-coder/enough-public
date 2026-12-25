// "Give to Bear" from the share sheet, "Remind me at my shops", one useful prompt per visit, and "What can I do here?".
// Locations and visits are simulated (fixture coordinates and timestamps); the phone's rules run here exactly as bundled for
// JavaScriptCore (the bundle itself is loaded and exercised at the end).
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {execFileSync} from 'node:child_process';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {saveLists,openTasks} from '../lib/bear/board/service.ts';
import {routingContext} from '../lib/bear/lists/service.ts';
import {sharePreview} from '../lib/bear/native/preview.ts';
import {commitShare,finishShare} from '../lib/bear/native/share.ts';
import {addPlace,linkPlace,nativeSync,hereFor,placeFeedback,setCollection,updatePlace,placeBook,remindable,setAroundLookup} from '../lib/bear/places/service.ts';
import {parseAround,aroundQuery} from '../lib/bear/places/around.ts';
import {setHome,forgetHome} from '../lib/bear/places/service.ts';
import {doingOf,readMoment} from '../lib/bear/places/context.ts';
import {emptyVisitState,onEnter,onExit,onAction,reconcile,EXIT_CONFIRM_MIN} from '../lib/bear/places/visit.ts';
import {regionsToWatch,IOS_REGION_LIMIT,REFRESH_REGION_ID} from '../lib/bear/places/regions.ts';
import {leaveBy} from '../lib/bear/places/digest.ts';
import {permissionWords} from '../lib/bear/places/permission.ts';
import {parseNominatim,searchPlaces} from '../lib/bear/places/search.ts';

// No map lookups from tests: the shops around her are fixtures (none, unless a test says otherwise).
setAroundLookup(async()=>[]);
const NOW=new Date('2026-11-30T14:00:00+11:00');   // 2 pm Monday in Sydney, outside quiet hours
const at=(min,base=NOW)=>new Date(base.getTime()+min*60000).toISOString();
const WOOLIES={name:'Woolies Marrickville',lat:-33.9105,lng:151.1553,category:'MKPOICategoryFoodMarket',source:'apple_maps'};
const POST={name:'Marrickville Post Office',lat:-33.9112,lng:151.1561,category:'MKPOICategoryPostOffice',source:'apple_maps'};
const SHELL={name:'Shell Coles Express Sydenham',lat:-33.9170,lng:151.1660,category:'MKPOICategoryGasStation',source:'apple_maps'};
const ONBOARD=[{id:'night',title:'Night Time',icon:'🌙',order:0},{id:'calls',title:'Phone Calls',icon:'📞',order:1},{id:'woolies',title:'Woolies',icon:'🛒',order:2}];

async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});await saveLists(s,{lists:ONBOARD.map(l=>({...l}))});return s;}
const share=(captureId,text,o={})=>({captureId,text,choices:o.choices||[],source:{app:o.app??'Messages',url:null,sharedAt:o.sharedAt||NOW.toISOString(),originalAt:o.originalAt??null,kind:o.kind||'text'}});
const id=()=>crypto.randomUUID();
async function groceries(s,items=['Milk','Bread','Eggs']){for(const t of items)await s.insert('tasks',{id:crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title:t,status:'open',dueAt:null,estimatedMinutes:2,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:'woolies'});}
async function task(s,title,extra={}){const t={id:crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),projectId:'p',kind:'task',title,status:'open',dueAt:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null,...extra};await s.insert('tasks',t);return t;}
async function digestOf(s,now=NOW){return (await nativeSync(s,now)).digest;}

// ---------------------------------------------------------------- Change 1: Give to Bear
test('share preview: selected text, a grocery screenshot, an opt-out notice and a mixed dump', async()=>{
 const s=await person();const rc=await routingContext(s);const base={lists:rc.lists,recent:null,today:'2026-11-30',now:NOW.toISOString(),readText:true};
 const sel=sharePreview({...base,text:'Book the car service before the long weekend',source:'text'});
 assert.equal(sel.lines.length,1);assert.equal(sel.lines[0].kind,'task');
 // What Apple's on-device text recognition reads off a typical grocery-list screenshot.
 const shot=sharePreview({...base,text:'Milk\nBread\nEggs\nBananas',source:'image'});
 assert.equal(shot.headline,'Add 4 items to Woolies','her existing grocery list is reused, by its own name');
 const notice=sharePreview({...base,text:'Swimming carnival: students take part automatically. Opt-out only: reply by 17 Dec if you do not want your child to participate.',source:'pdf'});
 assert.equal(notice.headline,'Save school notice');assert.equal(notice.lines[0].kind,'notice');
 const mixed=sharePreview({...base,text:'Milk, eggs, bread\nCall the dentist',source:'text'});
 assert.deepEqual(mixed.lines.map(l=>[l.kind,l.text]),[['add','Add 3 items to Woolies'],['task','Call the dentist']]);
 assert.equal(mixed.question,null,'nothing to ask: the answer would not change what happens');
 const unread=sharePreview({...base,text:'',source:'image'});assert.ok(unread.needsApp);assert.match(unread.lines[0].text,/when you open Load Bear/);
 assert.equal(shot.send,'text');assert.equal(notice.send,'text');assert.equal(unread.send,'file');
 // A photo of a bill isn't a list: the photo itself goes to Bear's document reading (its check screen), not a guess from the words.
 const bill=sharePreview({...base,text:'AGL Energy\nAmount due $214.60\nDue date 12 Dec 2026\nBPAY biller code 12345',source:'image'});
 assert.equal(bill.send,'file');assert.equal(bill.headline,'Save photo for Bear');
});

test('share commit: a retry of the same capture is saved once, even after an interruption; sharing again on purpose still works', async()=>{
 const s=await person();const cid=id();
 const first=await commitShare(s,null,share(cid,'Milk, eggs, bread'),{},NOW);
 assert.equal(first.state,'saved');assert.equal(first.dest,'/bear/brain?open=woolies');
 const n=(await openTasks(s)).length;
 const again=await commitShare(s,null,share(cid,'Milk, eggs, bread'),{},new Date(NOW.getTime()+5000));
 assert.equal(again.state,'already');assert.equal(again.dest,first.dest);assert.equal((await openTasks(s)).length,n,'no duplicates');
 // The app died after starting (pending recorded, nothing finished): a retry soon after waits; a later retry finishes it once.
 const cid2=id();const p=await ensureProfile(s);await s.update('profiles',p.id,{nativeCaptures:[...(p.nativeCaptures||[]),{id:cid2,at:NOW.toISOString(),state:'pending',dest:null,summary:null}]});
 assert.equal((await commitShare(s,null,share(cid2,'Butter'),{},new Date(NOW.getTime()+30000))).state,'in_progress');
 const resumed=await commitShare(s,null,share(cid2,'Butter'),{},new Date(NOW.getTime()+3*60000));assert.equal(resumed.state,'saved');
 assert.equal((await openTasks(s)).filter(t=>/butter/i.test(t.title)).length,1);
 assert.equal((await commitShare(s,null,share(cid2,'Butter'),{},new Date(NOW.getTime()+4*60000))).state,'already');
 // Intentionally sharing the same list again (a new id) goes through; what's already on the list isn't doubled.
 const third=await commitShare(s,null,share(id(),'Milk, eggs, bread'),{},new Date(NOW.getTime()+60000));
 assert.equal(third.state,'saved');assert.equal((await openTasks(s)).filter(t=>t.listId==='woolies'&&/milk/i.test(t.title)).length,1);
});

test('share commit: her list choice in the share sheet wins; a mixed dump splits; the source and its time are kept apart from event dates', async()=>{
 const s=await person();
 const r=await commitShare(s,null,share(id(),'Milk, eggs, bread',{choices:[{group:0,listId:null,title:'Aldi run'}]}),{},NOW);
 assert.equal(r.state,'saved');const lists=(await ensureProfile(s)).lists;const aldi=lists.find(l=>l.title==='Aldi run');assert.ok(aldi,'a new list with her name');
 assert.equal(r.dest,`/bear/brain?open=${aldi.id}`);
 // A different person (so "the list she just used" doesn't apply): groceries go to her Woolies list, the call stands alone.
 const s2=await person();
 const mixed=await commitShare(s2,null,share(id(),'Cheese, apples\nCall the dentist',{sharedAt:'2026-11-30T03:00:00Z',originalAt:'2026-11-27T22:15:00Z'}),{},NOW);
 assert.equal(mixed.dest,'/bear/brain?open=woolies');
 const open=await openTasks(s2);const dentist=open.find(t=>/dentist/i.test(t.title));assert.ok(dentist,'the call is its own task');assert.notEqual(dentist.listId,'woolies');
 assert.equal(dentist.dueAt,null,'neither the share time nor the original time becomes a due date');
 const cap=(await s2.list('captures')).find(c=>c.source&&/dentist/.test(c.text));
 assert.deepEqual([cap.source.sharedAt,cap.source.originalAt,cap.source.app],['2026-11-30T03:00:00Z','2026-11-27T22:15:00Z','Messages']);
});

test('share commit: an opt-out notice is kept as a record (no task) and opens the saved notice', async()=>{
 const s=await person();const before=(await openTasks(s)).length;
 const r=await commitShare(s,null,share(id(),'Swimming carnival: students take part automatically. Opt-out only: reply by 17 Dec if you do not want your child to participate.',{kind:'pdf'}),{},NOW);
 assert.equal(r.state,'saved');assert.match(r.summary,/No action needed/);assert.match(r.dest,/^\/bear\/saved\//);
 assert.equal((await openTasks(s)).length,before);
 const cap=await s.get('captures',decodeURIComponent(r.dest.split('/').pop()));assert.equal(cap.source.kind,'pdf');
 const photo=id();assert.equal((await commitShare(s,null,share(photo,'',{kind:'image'}),{},NOW)).state,'needs_file','a photo goes the document way');
 assert.equal((await commitShare(s,null,share(photo,'',{kind:'image'}),{},new Date(NOW.getTime()+20000))).state,'in_progress','not uploaded twice while the first upload runs');
 await finishShare(s,photo,'/bear/brain/abc','Saved');const again=await commitShare(s,null,share(photo,'',{kind:'image'}),{},new Date(NOW.getTime()+60000));
 assert.deepEqual([again.state,again.dest],['already','/bear/brain/abc']);
});

// ---------------------------------------------------------------- Change 2 + 3: places and one prompt per visit
async function shops(){const s=await person();await groceries(s);const {place}=await addPlace(s,WOOLIES,NOW);await linkPlace(s,{placeId:place.id,listId:'woolies',taskId:null},NOW);return {s,place};}

test('a place is kept apart from its lists: reusable, editable, removable; the action is worded for what the list holds', async()=>{
 const {s,place}=await shops();assert.equal(place.kind,'supermarket');assert.equal(place.radiusM,150);
 const again=await addPlace(s,WOOLIES,NOW);assert.equal(again.place.id,place.id,'the same shop picked twice is one place');
 const r=await remindable(s);assert.equal(r.lists.find(l=>l.id==='woolies').label,'Remind me at my shops');
 await task(s,'Buy a birthday present online',{listId:'night'});await task(s,'Call the chemist',{listId:'calls'});
 const r2=await remindable(s);assert.equal(r2.lists.some(l=>l.id==='night'||l.id==='calls'),false,'how/when lists never get a location action');
 await updatePlace(s,place.id,{name:'Woolies',radiusM:5000});const b=await placeBook(s);assert.equal(b.places[0].name,'Woolies');assert.equal(b.places[0].radiusM,400,'kept within the size iOS handles well');
 assert.equal((await ensureProfile(s)).lists.length,3,'lists untouched');
});

test('boundary jitter in a car park gives one prompt for the visit; re-entry later is held by the cooldown', async()=>{
 const {s,place}=await shops();const d=await digestOf(s);let st=emptyVisitState();const prompts=[];
 const enter=(m)=>{const r=onEnter(st,d,place.id,at(m));st=r.state;if(r.notice)prompts.push(r.notice);return r;};
 enter(0);st=onExit(st,place.id,at(2));enter(3);st=onExit(st,place.id,at(5));enter(7);st=onExit(st,place.id,at(9));enter(12);
 assert.equal(prompts.length,1);assert.equal(prompts[0].body,'Woolies list (3).');assert.equal(prompts[0].title,'Near Woolies Marrickville?','asks: she may only be passing');
 st=onExit(st,place.id,at(20));const later=enter(20+EXIT_CONFIRM_MIN+30);assert.equal(later.notice,null);assert.equal(later.reason,'cooldown');
 st=onExit(st,place.id,at(70));const tomorrow=enter(60*20);assert.ok(tomorrow.notice,'a new visit after the cooldown can prompt');
});

test('ticking off the groceries cancels the prompt; nothing completes an errand by being nearby or tapping', async()=>{
 const {s,place}=await shops();let d=await digestOf(s);const r=onEnter(emptyVisitState(),d,place.id,at(0));assert.ok(r.notice);
 assert.equal((await openTasks(s)).filter(t=>t.listId==='woolies').length,3,'arriving completed nothing');
 const acted=onAction(r.state,{action:'open',placeId:place.id,visitId:r.visitId,at:at(1)});
 assert.equal((await openTasks(s)).filter(t=>t.listId==='woolies').length,3,'tapping completed nothing');
 for(const t of (await openTasks(s)).filter(t=>t.listId==='woolies'))await s.update('tasks',t.id,{status:'done'});
 d=await digestOf(s,new Date(NOW.getTime()+600000));
 const rec=reconcile(acted,d,new Date(NOW.getTime()+600000));assert.deepEqual(rec.cancel,[r.notice.id]);
 assert.equal(onEnter(emptyVisitState(),d,place.id,at(15)).reason,'nothing to do here right now');
});

test('errands at the same place are grouped into one prompt; a single one opens directly, a group opens the compact page', async()=>{
 const {s,place}=await shops();const parcel=await task(s,'Pick up the parcel');
 await setCollection(s,parcel.id,{status:'ready',placeId:place.id,holdUntil:null},NOW);
 const d=await digestOf(s);const r=onEnter(emptyVisitState(),d,place.id,at(0));
 assert.equal(r.notice.body,'Woolies list (3) + parcel ready for pickup.');assert.equal(r.notice.url,`/bear/here?place=${place.id}`);
 const solo=await shops();const one=onEnter(emptyVisitState(),await digestOf(solo.s),solo.place.id,at(0));assert.equal(one.notice.url,'/bear/brain?open=woolies');
 // A parcel not yet ready is not actionable: no prompt for it.
 const s2=await person();const {place:po}=await addPlace(s2,POST,NOW);const p2=await task(s2,'Collect the parcel');await setCollection(s2,p2.id,{status:'not_ready',placeId:po.id,holdUntil:null},NOW);
 assert.equal(onEnter(emptyVisitState(),await digestOf(s2),po.id,at(0)).reason,'nothing to do here right now');
});

test('"Not this visit" survives a restart (state saved and reloaded) and ends with the visit; "Turn off for this place" sticks', async()=>{
 const {s,place}=await shops();const d=await digestOf(s);
 let r=onEnter(emptyVisitState(),d,place.id,at(0));let st=onAction(r.state,{action:'not_this_visit',placeId:place.id,visitId:r.visitId,at:at(1)});
 st=JSON.parse(JSON.stringify(st));   // the app was killed; the phone reloads the saved state
 st=onExit(st,place.id,at(3));r=onEnter(st,d,place.id,at(5));assert.equal(r.notice,null);assert.equal(r.reason,'not this visit');
 st=onExit(r.state,place.id,at(30));r=onEnter(st,d,place.id,at(60*5));assert.ok(r.notice,'a later visit is a new visit');
 st=onAction(r.state,{action:'turn_off',placeId:place.id,visitId:r.visitId,at:at(60*5+1)});
 assert.deepEqual(st.outbox.map(o=>o.kind),['not_this_visit','turn_off'],'handed to the app to save');
 st=onExit(st,place.id,at(60*6));assert.equal(onEnter(st,d,place.id,at(60*30)).reason,'turned off for this place');
 await updatePlace(s,place.id,{off:true});const d2=await digestOf(s);assert.equal(d2.places[0].off,true);
 assert.equal(regionsToWatch(d2,null).length,0,'a place that is off is not watched at all');
});

test('quiet hours hold a prompt; a material new deadline is the only exception to the cooldown', async()=>{
 const {s,place}=await shops();const night=new Date('2026-11-30T22:30:00+11:00');
 assert.equal(onEnter(emptyVisitState(),await digestOf(s,night),place.id,night.toISOString()).reason,'quiet hours');
 let r=onEnter(emptyVisitState(),await digestOf(s),place.id,at(0));let st=onExit(r.state,place.id,at(10));
 const parcel=await task(s,'Pick up the parcel');await setCollection(s,parcel.id,{status:'ready',placeId:place.id,holdUntil:'2026-11-30T17:00:00+11:00'},NOW);
 r=onEnter(st,await digestOf(s),place.id,at(40));assert.ok(r.notice,'a parcel held until 5 pm is new and real');assert.equal(r.reason,'prompted: new deadline');assert.equal(r.notice.level,'active');
 st=onExit(r.state,place.id,at(50));assert.equal(onEnter(st,await digestOf(s),place.id,at(80)).reason,'cooldown','the same deadline again is not new');
});

test('a task someone else accepted does not notify the previous owner; private things are worded generically', async()=>{
 const s=await person();const {place}=await addPlace(s,POST,NOW);
 const handed=await task(s,'Post the parcel to Mum',{delegation:{id:'d1',to:'Sam',status:'ACCEPTED',at:NOW.toISOString()}});
 await linkPlace(s,{placeId:place.id,taskId:handed.id,listId:null},NOW);
 assert.equal((await digestOf(s)).places[0].groups.length,0);
 const asked=await task(s,'Post the birthday card',{delegation:{id:'d2',to:'Sam',status:'SENT',at:NOW.toISOString()}});await linkPlace(s,{placeId:place.id,taskId:asked.id,listId:null},NOW);
 assert.equal((await digestOf(s)).places[0].groups.length,1,'asked but not accepted: still hers');
 const s2=await person();const {place:mall}=await addPlace(s2,{...WOOLIES,name:'Marrickville Metro',category:'MKPOICategoryStore'},NOW);
 const script=await task(s2,'Pick up the prescription');await linkPlace(s2,{placeId:mall.id,taskId:script.id,listId:null},NOW);
 const n=onEnter(emptyVisitState(),await digestOf(s2),mall.id,at(0)).notice;assert.equal(n.title,'Something to do near here?');assert.doesNotMatch(n.body,/prescription/i);
});

test('a confirmed collection cut-off schedules the earlier "leave by" reminder (not just an arrival alert)', async()=>{
 const s=await person();const {place}=await addPlace(s,POST,NOW);
 const parcel=await task(s,'Pick up the parcel');await setCollection(s,parcel.id,{status:'ready',placeId:place.id,holdUntil:'2026-11-30T17:00:00+11:00'},NOW);
 const lb=leaveBy('2026-11-30T17:00:00+11:00',null,NOW);assert.equal(lb.leaveBy,new Date('2026-11-30T16:20:00+11:00').toISOString());assert.equal(lb.estimated,true);
 const d=await digestOf(s);assert.equal(d.timed.length,1);const r=d.timed[0];
 assert.equal(r.at,new Date('2026-11-30T16:05:00+11:00').toISOString());assert.equal(r.title,'Leave by 4:20 pm to collect it');assert.equal(r.url,`/bear/brain/${parcel.id}`);
 assert.match(r.body,/held until 5:00 pm.*estimate/);
 const after=await digestOf(s,new Date('2026-11-30T16:30:00+11:00'));assert.equal(after.timed.length,0,'past the last sensible departure: no reminder that can’t be met');
 await s.update('tasks',parcel.id,{status:'done'});assert.equal((await digestOf(s)).timed.length,0,'collected and ticked off: nothing left scheduled');
});

test('iOS region limit: the actionable and nearest places are watched, with a refresh region when there are more than 20', async()=>{
 const s=await person();await groceries(s,['Milk']);
 for(let i=0;i<25;i++){const {place}=await addPlace(s,{...WOOLIES,name:`Shop ${i}`,lat:-33.9+i*0.01},NOW);await linkPlace(s,{placeId:place.id,listId:'woolies',taskId:null},NOW);}
 const d=await digestOf(s);const here={lat:-33.9,lng:151.1553};const r=regionsToWatch(d,here);
 assert.equal(r.length,IOS_REGION_LIMIT);assert.equal(r.at(-1).id,REFRESH_REGION_ID);assert.equal(r[0].id,d.places.find(p=>p.name==='Shop 0').id);
});

test('permission denied, revoked later, While Using only, approximate, Location Services off: the place stays, and she is told exactly what is missing', async()=>{
 const st=(location,notifications='authorized')=>({location:{precise:true,servicesEnabled:true,monitoringAvailable:true,...location},notifications});
 assert.equal(permissionWords(st({status:'always'})).ok,true);
 const denied=permissionWords(st({status:'denied'}));assert.equal(denied.ok,false);assert.match(denied.text,/Your list works as usual/);assert.doesNotMatch(denied.text,/What can I do here/);
 assert.match(permissionWords(st({status:'when_in_use'})).text,/Always/);
 assert.match(permissionWords(st({status:'always',precise:false})).text,/Precise Location/);
 assert.match(permissionWords(st({status:'always',servicesEnabled:false})).text,/Location Services are off/);
 assert.match(permissionWords(st({status:'always'},'denied')).text,/Notifications are off/);
 // Revoked after it was working: the saved place and link are untouched, and the phone stops watching (it only watches with
 // Always + precise; see PlaceMonitor.refreshRegions), while "What can I do here?" still works by picking the place.
 const {s,place}=await shops();assert.equal(permissionWords(st({status:'denied'})).ok,false);
 assert.equal((await placeBook(s)).links.length,1);
 assert.ok((await hereFor(s,{here:null,placeId:place.id,minutes:null,askFuel:false},NOW)).suggestion);
});

test('finding a shop by name (older app builds): OpenStreetMap results become places of the right kind; only her words are sent', async()=>{
 // The shape OpenStreetMap's search returns (jsonv2), trimmed.
 const sample=[{name:'Woolworths',display_name:'Woolworths, Marrickville Metro, 34 Victoria Road, Marrickville, Sydney, New South Wales, 2204, Australia',lat:'-33.9105',lon:'151.1553',category:'shop',type:'supermarket'},
  {name:'Shell Coles Express',display_name:'Shell Coles Express, Princes Highway, Sydenham, Australia',lat:'-33.917',lon:'151.166',category:'amenity',type:'fuel'},
  {name:'Marrickville Post Office',display_name:'Marrickville Post Office, Marrickville Road, Marrickville, Australia',lat:'-33.911',lon:'151.156',category:'amenity',type:'post_office'},
  {display_name:'',lat:'x',lon:'y'}];
 const r=parseNominatim(sample);assert.equal(r.length,3);
 assert.deepEqual([r[0].name,r[0].kind,r[0].lat],['Woolworths','supermarket',-33.9105]);assert.match(r[0].address,/^Marrickville Metro/);assert.doesNotMatch(r[0].address,/Australia/);
 assert.deepEqual(r.slice(1).map(x=>x.kind),['petrol','post_office']);
 let asked=null;const found=await searchPlaces('Woolworths Marrickville',{fetcher:async(u,init)=>{asked={u:String(u),ua:init.headers['User-Agent']};return {ok:true,json:async()=>sample};}});
 assert.equal(found.length,3);assert.match(asked.u,/q=Woolworths\+Marrickville/);assert.match(asked.ua,/^LoadBear/);assert.doesNotMatch(asked.u,/lat|lon|viewbox/,'no position sent unless given');
 // Saving one keeps the kind it found.
 const s=await person();const {place}=await addPlace(s,{name:r[1].name,lat:r[1].lat,lng:r[1].lng,address:r[1].address,kind:r[1].kind,source:'manual'},NOW);assert.equal(place.kind,'petrol');
});

// ---------------------------------------------------------------- Change 4: What can I do here?
test('What can I do here: one suggestion with its reason and action; hours are never claimed', async()=>{
 const {s,place}=await shops();
 const r=await hereFor(s,{here:{lat:WOOLIES.lat,lng:WOOLIES.lng,accuracyM:30},placeId:null,minutes:10,askFuel:false},NOW);
 assert.equal(r.suggestion.title,'Woolies list');assert.match(r.suggestion.why,/3 things on your Woolies list/);assert.equal(r.suggestion.action.url,'/bear/brain?open=woolies');
 assert.ok(r.suggestion.caveats.includes('Opening hours not checked.'));assert.match(r.suggestion.checkUrl,/^https:\/\/maps\.apple\.com\//);
 // Location denied or unavailable: she can still pick the place.
 const picked=await hereFor(s,{here:null,placeId:place.id,minutes:null,askFuel:false},NOW);assert.equal(picked.suggestion.title,'Woolies list');
 // "Wrong time or place" is narrow and short-lived.
 await placeFeedback(s,{placeId:place.id,taskId:'woolies',verdict:'wrong'},NOW);
 assert.equal((await hereFor(s,{here:null,placeId:place.id,minutes:null,askFuel:false},NOW)).suggestion,null);
 assert.ok((await hereFor(s,{here:null,placeId:place.id,minutes:null,askFuel:false},new Date(NOW.getTime()+13*3600e3))).suggestion,'back after 12 hours');
});

test('a shop she has just found (nothing linked to it yet) suggests her grocery list', async()=>{
 const s=await person();await groceries(s);const {place}=await addPlace(s,{...WOOLIES,name:'Coles Marrickville',kind:'supermarket'},NOW);
 const r=await hereFor(s,{here:null,placeId:place.id,minutes:10,askFuel:false},NOW);
 assert.equal(r.suggestion.title,'Woolies list');assert.match(r.suggestion.why,/3 things on your Woolies list you could get here/);assert.equal(r.suggestion.action.url,'/bear/brain?open=woolies');
 assert.ok(r.suggestion.caveats.some(c=>/hasn’t checked whether they have everything/.test(c)));
 // A Night Time list of online orders isn't offered at the supermarket.
 const s2=await person();await task(s2,'Order the school photos online',{listId:'night'});const {place:p2}=await addPlace(s2,WOOLIES,NOW);
 assert.equal((await hereFor(s2,{here:null,placeId:p2.id,minutes:10,askFuel:false},NOW)).suggestion,null);
});

test('a passing petrol station with no fuel task suggests nothing; a fuel task or asking about fuel does', async()=>{
 const s=await person();const {place}=await addPlace(s,SHELL,NOW);assert.equal(place.kind,'petrol');
 const near={here:{lat:SHELL.lat,lng:SHELL.lng,accuracyM:20},placeId:null,minutes:5,askFuel:false};
 const none=await hereFor(s,near,NOW);assert.equal(none.suggestion,null);
 const ask=await hereFor(s,{...near,askFuel:true},NOW);assert.match(ask.suggestion.caveats.join(' '),/can’t tell how much fuel you have/);
 await task(s,'Fill up the car with petrol');const fuel=await hereFor(s,near,NOW);assert.match(fuel.suggestion.why,/Fuel is on your list/);
 // Proximity to a supermarket doesn't make fuel relevant there either.
 const s2=await person();await task(s2,'Get petrol');const {place:w}=await addPlace(s2,WOOLIES,NOW);
 assert.equal((await hereFor(s2,{here:null,placeId:w.id,minutes:null,askFuel:false},NOW)).suggestion,null);
});

// ---------------------------------------------------------------- the bundle the phone runs
test('the phone bundle is up to date and gives the same answers through its JSON interface', async()=>{
 execFileSync(process.execPath,['scripts/build-native-core.mjs','--check'],{stdio:'pipe'});
 const ctx={};vm.createContext(ctx);vm.runInContext(readFileSync(new URL('../native-loadbear/Shared/bear-core.js',import.meta.url),'utf8'),ctx);
 const {s,place}=await shops();const d=JSON.stringify(await digestOf(s));
 const r=JSON.parse(ctx.BearCore.enter('',d,place.id,at(0),''));assert.equal(r.notice.body,'Woolies list (3).');
 const st=JSON.parse(ctx.BearCore.action(JSON.stringify(r.state),JSON.stringify({action:'not_this_visit',placeId:place.id,visitId:r.visitId,at:at(1)})));
 assert.equal(JSON.parse(ctx.BearCore.enter(JSON.stringify(st),d,place.id,at(2),'')).reason,'not this visit');
 assert.equal(JSON.parse(ctx.BearCore.enter('{garbled',d,place.id,at(2),'')).reason,'prompted','unreadable saved state starts fresh rather than failing');
});

// ---------------------------------------------------------------- What can I do here? with the real shops around her
// What OpenStreetMap's Overpass API returns: a Coles (a building, so a centre point), a chemist, an unnamed parcel locker with a
// brand, a café (not an errand place) and the same Coles mapped again as a point.
const HERE={lat:-33.9100,lng:151.1550};
const OSM={elements:[
 {type:'way',id:11,center:{lat:-33.9112,lon:151.1556},tags:{shop:'supermarket',name:'Coles Marrickville Metro','addr:street':'Smidmore Street'}},
 {type:'node',id:12,lat:-33.9113,lon:151.1557,tags:{shop:'supermarket',name:'Coles Marrickville Metro'}},
 {type:'node',id:13,lat:-33.9090,lon:151.1570,tags:{amenity:'pharmacy',name:'Priceline Pharmacy'}},
 {type:'node',id:14,lat:-33.9105,lon:151.1545,tags:{amenity:'parcel_locker',brand:'Australia Post'}},
 {type:'node',id:15,lat:-33.9101,lon:151.1551,tags:{amenity:'cafe',name:'Two Chaps'}},
]};
test('the shops around her are read from the map: errand places only, duplicates merged, nearest first; position rounded', ()=>{
 const a=parseAround(OSM,HERE);
 assert.deepEqual(a.map(x=>[x.name,x.kind]),[['Australia Post parcel locker','collection_point'],['Coles Marrickville Metro','supermarket'],['Priceline Pharmacy','pharmacy']]);
 assert.ok(a.every(x=>x.id.startsWith('osm:')&&x.distanceM<400));
 assert.match(aroundQuery({lat:-33.910049,lng:151.155012}),/around:700,-33\.91,151\.155\)/,'sent to about 100 m, never her exact spot');
});
test('What can I do here with no saved places: her grocery list at the Coles around the corner, and she can save it', async()=>{
 const s=await person();await groceries(s);
 const r=await hereFor(s,{here:{...HERE,accuracyM:20},placeId:null,minutes:15,askFuel:false},NOW,{around:async()=>parseAround(OSM,HERE)});
 assert.equal(r.suggestion.title,'Woolies list');assert.match(r.suggestion.why,/3 things on your Woolies list you could get at Coles Marrickville Metro \(about \d+ m away\)/);
 assert.equal(r.suggestion.newPlace.name,'Coles Marrickville Metro');assert.equal(r.suggestion.newPlace.kind,'supermarket');
 assert.ok(r.suggestion.caveats.includes('Opening hours not checked.'));
 // Something vague ("buy a birthday present") is never pinned on a shop she hasn't chosen.
 const s2=await person();await task(s2,'Buy a birthday present for Mia');
 const r2=await hereFor(s2,{here:{...HERE,accuracyM:20},placeId:null,minutes:15,askFuel:false},NOW,{around:async()=>parseAround(OSM,HERE)});
 assert.equal(r2.suggestion,null);assert.match(r2.why,/Nothing on your lists needs the shops around you right now \(Australia Post parcel locker, Coles Marrickville Metro, Priceline Pharmacy\)/);
 // A prescription goes to the chemist.
 const s3=await person();await task(s3,'Pick up the prescription');
 const r3=await hereFor(s3,{here:{...HERE,accuracyM:20},placeId:null,minutes:15,askFuel:false},NOW,{around:async()=>parseAround(OSM,HERE)});
 assert.equal(r3.suggestion.placeName,'Priceline Pharmacy');assert.match(r3.suggestion.why,/Priceline Pharmacy \(about \d+ m away\) looks like a place you could do this/);
});
test('What can I do here: a saved place still comes first, and a failed map lookup says so instead of "no places"', async()=>{
 const {s}=await shops();
 const r=await hereFor(s,{here:{lat:WOOLIES.lat,lng:WOOLIES.lng,accuracyM:30},placeId:null,minutes:10,askFuel:false},NOW,{around:async()=>parseAround(OSM,HERE)});
 assert.equal(r.suggestion.placeName,'Woolies Marrickville');assert.equal(r.suggestion.newPlace,undefined);
 const s2=await person();await groceries(s2);
 const down=await hereFor(s2,{here:{...HERE,accuracyM:20},placeId:null,minutes:10,askFuel:false},NOW,{around:async()=>{throw new Error('down');}});
 assert.equal(down.suggestion,null);assert.match(down.why,/couldn’t look up the shops around you/);
 const empty=await hereFor(s2,{here:{...HERE,accuracyM:20},placeId:null,minutes:10,askFuel:false},NOW);
 assert.match(empty.why,/can’t see any shops within a few minutes of you/);
});

// ---------------------------------------------------------------- What can I do here? reads the moment: home, time, open hours
const HOME_AT={lat:-33.9050,lng:151.1500};
const FRI_7PM=new Date('2026-12-04T19:00:00+11:00'),MON_10AM=new Date('2026-11-30T10:00:00+11:00'),TUE_11PM=new Date('2026-12-01T23:00:00+11:00');
const dueIn=(days,base)=>new Date(base.getTime()+days*864e5).toISOString().slice(0,10);
test('what kind of doing a task is: a call (business or personal), online, at home, an errand', ()=>{
 assert.equal(doingOf({title:'Call the dentist to book a check-up',listId:null}),'call_business');
 assert.equal(doingOf({title:'Ring Mum about Sunday',listId:null}),'call_person');
 assert.equal(doingOf({title:'Pay the swimming invoice',listId:null}),'online');
 assert.equal(doingOf({title:'Fold the washing',listId:null}),'at_home');
 assert.equal(doingOf({title:'Milk',listId:'woolies'}),'errand');
 assert.equal(doingOf({title:'Order nappies online',listId:null}),'online','ordering online is done from anywhere, not at the shop');
 assert.equal(readMoment(FRI_7PM,'Australia/Sydney','home',15).label,'At home · Friday evening · 15 min');
});
test('at home on a Friday evening: something online that is due, not the dentist (closed) and no shop lookup', async()=>{
 const s=await person();await setHome(s,{...HOME_AT,accuracyM:20},FRI_7PM);
 await task(s,'Call the dentist to book a check-up',{dueAt:dueIn(1,FRI_7PM)});
 await task(s,'Pay the swimming invoice',{dueAt:dueIn(1,FRI_7PM),estimatedMinutes:5});
 await task(s,'Fold the washing',{estimatedMinutes:15});
 let looked=0;const r=await hereFor(s,{here:{...HOME_AT,accuracyM:25},placeId:null,minutes:15,askFuel:false},FRI_7PM,{around:async()=>{looked++;return [];}});
 assert.equal(looked,0,'shops are not looked up at home');
 assert.equal(r.where.setting,'home');assert.equal(r.askHome,false);
 assert.equal(r.suggestion.title,'Pay the swimming invoice');
 assert.match(r.suggestion.why,/^You’re at home this evening, and it can be done online from here\. It’s due tomorrow\. About 5 min, and you have 15\./);
 assert.equal(r.suggestion.action.url,`/bear/brain/${encodeURIComponent(r.suggestion.taskId)}`);
 // "Something else": the job that needs her at home.
 const next=await hereFor(s,{here:{...HOME_AT,accuracyM:25},placeId:null,minutes:15,askFuel:false,skip:[r.suggestion.key]},FRI_7PM);
 assert.equal(next.suggestion.title,'Fold the washing');assert.match(next.suggestion.why,/needs you at home/);
 // Nothing else that fits: said plainly.
 const none=await hereFor(s,{here:{...HOME_AT,accuracyM:25},placeId:null,minutes:15,askFuel:false,skip:[r.suggestion.key,next.suggestion.key]},FRI_7PM);
 assert.equal(none.suggestion,null);assert.match(none.why,/Nothing on your lists fits right now at home/);
});
test('out on a weekday morning: places are open, so ring the dentist; jobs for home wait', async()=>{
 const s=await person();await setHome(s,{...HOME_AT,accuracyM:20},MON_10AM);
 await task(s,'Fold the washing',{estimatedMinutes:15,dueAt:dueIn(0,MON_10AM)});await task(s,'Call the dentist to book a check-up',{estimatedMinutes:5});
 const r=await hereFor(s,{here:{lat:-33.95,lng:151.20,accuracyM:20},placeId:null,minutes:10,askFuel:false},MON_10AM);
 assert.equal(r.where.setting,'out');assert.equal(r.suggestion.title,'Call the dentist to book a check-up');assert.match(r.suggestion.why,/places are open now, so it’s a good time to ring/);
 // At 11 pm nobody is rung, and the washing still needs home.
 const late=await hereFor(s,{here:{lat:-33.95,lng:151.20,accuracyM:20},placeId:null,minutes:10,askFuel:false},TUE_11PM);
 assert.equal(late.suggestion,null);
});
test('home is only ever saved on her say-so: asked when unknown, remembered, and can be forgotten', async()=>{
 const s=await person();await task(s,'Pay the swimming invoice',{dueAt:dueIn(1,FRI_7PM)});
 const first=await hereFor(s,{here:{...HOME_AT,accuracyM:25},placeId:null,minutes:15,askFuel:false},FRI_7PM);
 assert.equal(first.askHome,true);assert.notEqual(first.where.setting,'home');
 const book=await setHome(s,{...HOME_AT,accuracyM:40},FRI_7PM);assert.equal(book.home.radiusM,150);assert.equal(book.home.lat,HOME_AT.lat);
 const after=await hereFor(s,{here:{lat:HOME_AT.lat+0.001,lng:HOME_AT.lng,accuracyM:25},placeId:null,minutes:15,askFuel:false},FRI_7PM);
 assert.equal(after.askHome,false);assert.equal(after.where.setting,'home','about 110 m away is still home');
 const far=await hereFor(s,{here:{lat:HOME_AT.lat+0.01,lng:HOME_AT.lng,accuracyM:25},placeId:null,minutes:15,askFuel:false},FRI_7PM);
 assert.notEqual(far.where.setting,'home','a kilometre away is not');
 assert.equal((await forgetHome(s)).home,null);
});
