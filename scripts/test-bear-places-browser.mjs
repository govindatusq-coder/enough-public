// Real-browser walkthrough of Give to Bear's hand-off, "Remind me at my shops" and "What can I do here?" through the app's normal
// entry points, on the in-memory store. The iPhone side is a stand-in for the Capacitor bridge (window.Capacitor), recording what
// the app would be told and answering the way iOS would (place picked, permission given or not). Run after npm run build:
//   node scripts/test-bear-places-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-places-results',port=3096,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const ONLY=process.env.ONLY||'';let lastPage=null;const step=async(name,fn)=>{if(ONLY&&!name.includes(ONLY))return;try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const WOOLIES={name:'Woolies Marrickville',lat:-33.9105,lng:151.1553,address:'Marrickville Metro',category:'MKPOICategoryFoodMarket'};
// The stand-in iPhone bridge: iOS answers are set per test through window.__ios.
// iOS's answers survive page loads (as they do on a phone), so they're kept in localStorage.
const bridge=()=>{window.__calls=[];try{window.__ios=JSON.parse(localStorage.getItem('__ios')||'null');}catch{}window.__ios=window.__ios||{picked:null,info:null,location:null};
 const info=()=>window.__ios.info||{native:true,location:{status:'not_determined',precise:true,servicesEnabled:true,monitoringAvailable:true,watching:0},notifications:'not_determined'};
 window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:n=>n==='LoadBear',Plugins:{LoadBear:{}},nativePromise:async(plugin,method,o)=>{window.__calls.push({plugin,method,o});
  switch(method){case 'info':case 'enablePlaceReminders':return info();case 'pickPlace':return window.__ios.picked||{cancelled:true};
   case 'currentLocation':if(!window.__ios.location)throw new Error('denied');return window.__ios.location;case 'drainEvents':return {events:[]};default:return {};}}};};
const b=await chromium.launch();
// An older TestFlight build: inside the app, but without Load Bear's own native features (calls to them never answer).
const oldApp=()=>{window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:()=>false,Plugins:{},nativePromise:()=>new Promise(()=>{})};};
async function phone(native=true){const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 if(native==='old')await c.addInitScript(oldApp);else if(native)await c.addInitScript(bridge);const p=await c.newPage();await p.goto(base+'/bear/welcome');
 const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
 await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 await api('/api/bear/board/lists',{lists:[{id:'night',title:'Night Time',icon:'🌙'},{id:'woolies',title:'Woolies',icon:'🛒'}]},'PUT');
 return {c,p,api};}
const uuid=()=>crypto.randomUUID();
const ios=(p,o)=>p.evaluate(o=>{const v={...(window.__ios||{}),...o};localStorage.setItem('__ios',JSON.stringify(v));window.__ios=v;},o);
try{
 await step('Give to Bear: the share is saved once by its id, and the confirmation opens the list it went into',async()=>{
  const {c,p,api}=await phone();const id=uuid();
  const payload={captureId:id,send:'text',text:'Milk, eggs, bread\nCall the dentist',choices:[],files:[],source:{app:null,url:null,sharedAt:new Date().toISOString(),originalAt:null,kind:'text'}};
  await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');
  // What the iPhone app does on opening: hand over the share (twice here, as a retry would).
  assert.equal(await p.evaluate(x=>window.__bearShare(x),payload),true);await delay(1500);
  await p.evaluate(x=>window.__bearShare(x),payload);await delay(1500);
  const calls=await p.evaluate(()=>window.__calls.filter(c=>c.method==='captureDone').map(c=>c.o.id));assert.ok(calls.includes(id),'the phone is told it can let go of its copy');
  const board=(await api('/api/bear/board',null,'GET')).board;const inWoolies=board.byList.woolies||[];
  assert.equal(inWoolies.filter(t=>/milk/i.test(t.title)).length,1,'saved once');
  const all=[...board.inbox,...Object.values(board.byList).flat()];assert.ok(all.some(t=>/dentist/i.test(t.title)),'the call is its own task');
  // Tapping "Saved to Load Bear" opens /bear/opening, which lands on the list.
  await p.goto(base+`/bear/opening?capture=${id}`);await p.waitForURL(/\/bear\/brain\?open=woolies/,{timeout:15000});
  await p.waitForSelector('[data-drop="woolies"] .v2-cat-list');await p.screenshot({path:`${out}/1-opened-list.png`});await c.close();
 });
 await step('Give to Bear: an opt-out notice is kept (no task) and its confirmation opens the kept notice',async()=>{
  const {c,p}=await phone();const id=uuid();
  await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');
  await p.evaluate(x=>window.__bearShare(x),{captureId:id,send:'text',text:'Swimming carnival: students take part automatically. Opt-out only: reply by 17 Dec if you do not want your child to participate.',choices:[],files:[],source:{app:null,url:null,sharedAt:new Date().toISOString(),originalAt:'2026-11-27T22:15:00.000Z',kind:'pdf'}});
  await p.goto(base+`/bear/opening?capture=${id}`);await p.waitForURL(/\/bear\/saved\//,{timeout:15000});await p.waitForSelector('text=Kept for you');
  assert.match(await p.textContent('main'),/originally from/);await p.screenshot({path:`${out}/2-kept-notice.png`});await c.close();
 });
 await step('Remind me at my shops: on the list, pick the shop, iOS gives "While Using" only: saved, and told exactly what is missing',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  await p.goto(base+'/bear/brain?open=woolies');await p.waitForSelector('text=Remind me at my shops');await p.screenshot({path:`${out}/3-list-action.png`});
  await ios(p,{picked:WOOLIES,info:{native:true,location:{status:'when_in_use',precise:true,servicesEnabled:true,monitoringAvailable:true,watching:0},notifications:'authorized'}});
  await p.click('text=Remind me at my shops');await p.waitForSelector('text=Find the place');await p.click('text=Find the place');
  await p.waitForSelector('text=Yes, remind me here');await p.click('text=Yes, remind me here');
  await p.waitForSelector('text=Saved, but iOS won’t remind you yet');assert.match(await p.textContent('.place-sheet'),/Choose “Always”/);
  await p.screenshot({path:`${out}/4-while-using.png`});
  const book=(await api('/api/bear/places',null,'GET')).book;assert.equal(book.places.length,1);assert.equal(book.links[0].listId,'woolies');
  const sync=await p.evaluate(()=>window.__calls.filter(c=>c.method==='sync').map(c=>JSON.parse(c.o.json)).at(-1));
  assert.equal(sync.digest.places[0].groups[0].count,3,'the phone gets the place with what is on the list');
  await p.click('.place-sheet >> text=Done');await p.waitForSelector('text=Woolies Marrickville');
  assert.ok((await api('/api/bear/board',null,'GET')).board.byList.woolies.length>=3,'the list is untouched and fully usable');await c.close();
 });
 await step('Remind me at my shops with Always + precise: "Reminder on"; approximate location is explained',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  await p.goto(base+'/bear/brain?open=woolies');await p.waitForSelector('text=Remind me at my shops');
  await ios(p,{picked:WOOLIES,info:{native:true,location:{status:'always',precise:true,servicesEnabled:true,monitoringAvailable:true,watching:1},notifications:'authorized'}});
  await p.click('text=Remind me at my shops');await p.click('text=Find the place');await p.click('text=Yes, remind me here');
  await p.waitForSelector('text=Reminder on');await p.screenshot({path:`${out}/5-reminder-on.png`});await p.click('.place-sheet >> text=Done');
  await ios(p,{info:{native:true,location:{status:'always',precise:false,servicesEnabled:true,monitoringAvailable:true,watching:0},notifications:'authorized'}});
  await p.goto(base+'/bear/me/places');await p.waitForSelector('text=Approximate location is on');await p.screenshot({path:`${out}/6-my-places.png`});await c.close();
 });
 await step('A notification for two errands opens the place page; a single one opens the list; nothing is ticked off',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  const {place}=await api('/api/bear/places',{place:{...WOOLIES,source:'apple_maps'},link:{listId:'woolies'}});
  await api('/api/bear/board/dump',{text:'Pick up the parcel'});const parcel=Object.values((await api('/api/bear/board',null,'GET')).board.byList).flat().concat((await api('/api/bear/board',null,'GET')).board.inbox).find(t=>/parcel/i.test(t.title));
  await api(`/api/bear/tasks/${parcel.id}/collection`,{status:'ready',placeId:place.id,holdUntil:null},'PUT');
  await p.goto(base+`/bear/here?place=${place.id}`);await p.waitForSelector('text=Near Woolies Marrickville?');
  const t=await p.textContent('main');assert.match(t,/Woolies list/);assert.match(t,/parcel ready for pickup/);await p.screenshot({path:`${out}/7-here.png`});
  await p.click('text=Woolies list');await p.waitForURL(/\/bear\/brain\?open=woolies/);
  assert.ok((await api('/api/bear/board',null,'GET')).board.byList.woolies.length>=3,'opening ticked nothing off');await c.close();
 });
 await step('Lighten Load → Get it Done → What can I do here?: one suggestion with its reason; hours not claimed; Recharge and Talk it out still there',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});await api('/api/bear/places',{place:{...WOOLIES,source:'apple_maps'},link:{listId:'woolies'}});
  await ios(p,{location:{lat:-33.9106,lng:151.1554,accuracyM:25}});
  await p.goto(base+'/bear/moment');await p.waitForSelector('text=Recharge');assert.ok(await p.isVisible('text=Talk it out'));
  await p.click('text=Get it Done');await p.click('text=What can I do here?');await p.waitForSelector('.here-card >> text=3 things on your Woolies list',{timeout:15000});
  const card=await p.textContent('.here-card');assert.match(card,/Woolies list/);assert.match(card,/3 things on your Woolies list/);assert.match(card,/Opening hours not checked/);
  await p.screenshot({path:`${out}/8-what-here.png`});
  await p.click('text=Wrong time or place');await p.waitForSelector('text=Bear won’t offer that here for now');await c.close();
 });
 await step('What can I do here? at home: asks "Are you at home?", Yes saves home, then suggests what fits home and the time',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/board/dump',{text:'Pay the swimming invoice'});
  await ios(p,{location:{lat:-33.9050,lng:151.1500,accuracyM:20}});
  await p.goto(base+'/bear/moment');await p.click('text=Get it Done');await p.click('text=What can I do here?');
  await p.waitForSelector('.here-card >> text=Are you at home right now?',{timeout:15000});await p.screenshot({path:`${out}/11-home-ask.png`});
  await p.click('.here-card >> text=Yes, this is home');await p.waitForSelector('.here-card >> text=Saved. Bear will know when you’re home.');
  const card=await p.textContent('.here-card');assert.match(card,/At home · \w+day (morning|afternoon|evening|night)/);assert.match(card,/Pay the swimming invoice/);
  assert.match(card,/You’re at home (this \w+|tonight), and it can be done online from here/);assert.doesNotMatch(card,/Are you at home right now/);
  await p.screenshot({path:`${out}/12-at-home.png`});
  const book=(await api('/api/bear/places',null,'GET')).book;assert.equal(book.home.lat,-33.905);
  // Settings → Places shows home and can forget it.
  await p.goto(base+'/bear/me/places');await p.waitForSelector('text=🏠 Home');await p.click('text=Forget home');await p.waitForSelector('text=Home forgotten.');
  assert.equal((await api('/api/bear/places',null,'GET')).book.home,null);await c.close();
 });
 await step('What can I do here? without location (a browser that says no): she picks one of her places',async()=>{
  const {c,p,api}=await phone(false);await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});await api('/api/bear/places',{place:{...WOOLIES,source:'apple_maps'},link:{listId:'woolies'}});
  await c.setGeolocation(null).catch(()=>{});
  await p.goto(base+'/bear/moment');await p.click('text=Get it Done');await p.click('text=What can I do here?');
  await p.waitForSelector('.here-card >> text=📍 Woolies Marrickville',{timeout:15000});await p.click('.here-card >> text=📍 Woolies Marrickville');
  await p.waitForSelector('.here-card >> text=3 things on your Woolies list');await c.close();
 });
 await step('An older iPhone app build: Find the place searches by name, saves the shop and links the list; honest that arrival reminders need the newer app',async()=>{
  const {c,p,api}=await phone('old');await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  // The search service is outside this test: answer as OpenStreetMap does, through the app's own search route.
  await p.route('**/api/bear/places/search?**',r=>r.fulfill({json:{places:[{name:'Woolworths',address:'Marrickville Metro, 34 Victoria Road, Marrickville',lat:-33.9105,lng:151.1553,kind:'supermarket'}]}}));
  await p.goto(base+'/bear/brain?open=woolies');await p.click('text=Remind me at my shops');await p.click('text=Find the place');
  await p.fill('input[aria-label="Shop or centre name"]','Woolworths Marrickville');await p.click('.place-sheet >> text=Search');
  await p.waitForSelector('.place-sheet >> text=Marrickville Metro');await p.screenshot({path:`${out}/9-search.png`});
  await p.click('.place-sheet >> text=Woolworths');await p.click('text=Yes, remind me here');await p.waitForSelector('text=Place saved');
  assert.match(await p.textContent('.place-sheet'),/newer Load Bear app/);
  const book=(await api('/api/bear/places',null,'GET')).book;assert.deepEqual([book.places[0].name,book.places[0].kind,book.links[0].listId],['Woolworths','supermarket','woolies']);
  assert.equal(await p.evaluate(()=>window.__calls?.length??0),0,'nothing asked of the missing native feature');await c.close();
 });
 await step('What can I do here? without location and with no saved places: she types where she is, picks it, and Bear answers',async()=>{
  const {c,p,api}=await phone('old');await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  await p.route('**/api/bear/places/search?**',r=>r.fulfill({json:{places:[{name:'Coles Marrickville',address:'Marrickville Metro, Marrickville',lat:-33.9105,lng:151.1553,kind:'supermarket'}]}}));
  await p.goto(base+'/bear/moment');await p.click('text=Get it Done');await p.click('text=What can I do here?');
  await p.waitForSelector('.here-card >> text=Where are you right now?');assert.doesNotMatch(await p.textContent('.here-card'),/version of the Load Bear app|iPhone app, open a grocery list/);
  await p.fill('.here-card input[aria-label="Where are you?"]','Coles Marrickville');await p.click('.here-card button:has-text("Search")');
  await p.click('.here-card .here-found >> text=Coles Marrickville');await p.waitForSelector('.here-card >> text=3 things on your Woolies list you could get here');
  await p.screenshot({path:`${out}/10-typed-place.png`});
  assert.equal((await api('/api/bear/places',null,'GET')).book.places[0].name,'Coles Marrickville','kept for next time');
  await p.click('.here-card >> text=Somewhere else?');await p.waitForSelector('.here-card input[aria-label="Where are you?"]');await c.close();
 });
 await step('In a browser (not the iPhone app) lists show no location action',async()=>{
  const {c,p,api}=await phone(false);await api('/api/bear/board/dump',{text:'Milk, eggs, bread'});
  await p.goto(base+'/bear/brain?open=woolies');await p.waitForSelector('[data-drop="woolies"] .v2-cat-list');await delay(800);
  assert.equal(await p.isVisible('text=Remind me at my shops'),false);await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
