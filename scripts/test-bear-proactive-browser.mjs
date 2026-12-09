// Real-browser check of Proactive Help (Bear Systems, Phase 1): the four onboarding taps are saved; dropping groceries shows one
// quiet suggestion and the sheet builds "Your usual groceries" from what she said, a common item she ticks and one answer; a gift
// idea is saved to Emma’s gift ideas with her birthday; a routine question is answered right under the result; and Settings shows
// Proactive Help and what Bear keeps; someone who already said who's at home and how she works isn't asked again; and Bear Helps
// shows what's ready (Phase 2), opened straight from a notification's link; and Settings shows what Bear has
// learned and how often it may notify (Phase 3); Settings offers Google Calendar (read only) and the owner page asks for the
// owner key. On the in-memory store. Run after npm run build:
//   node scripts/test-bear-proactive-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-proactive-results',port=3098,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:'',
 BEAR_GOOGLE_CLIENT_ID:'test-client',BEAR_GOOGLE_CLIENT_SECRET:'test-secret',BEAR_TOKEN_KEY:Buffer.alloc(32,3).toString('base64'),BEAR_CRON_SECRET:'owner-test-key',SUPABASE_SERVICE_ROLE_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
const p=await c.newPage();
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
const dropIt=async text=>{await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await p.fill('#dump-text',text);await p.click('.dump-go');await p.waitForSelector('.v2-result');};
try{
 await p.goto(base+'/bear/welcome');await p.evaluate(()=>localStorage.setItem('bear-intro-seen','1'));
 await step('Onboarding ends with the four Proactive Help taps, and they are saved',async()=>{
  await p.goto(base+'/bear/onboarding');await p.click('text=Let’s start');
  for(let i=0;i<9;i++){await p.click('.ob-skip');await delay(150);}
  await p.waitForSelector('h1:has-text("What would you like Bear to help with?")');
  await p.click('.ob-opt:has-text("Groceries & supplies")');await p.click('.ob-opt:has-text("Birthdays & celebrations")');await p.click('.ob-opt:has-text("Children & school")');
  await p.screenshot({path:`${out}/1-onboarding-categories.png`});await p.click('.ob-go');
  await p.waitForSelector('h1:has-text("Who’s at home?")');await p.click('.ob-opt:has-text("Partner")');await p.click('.ob-opt:has-text("Primary school children")');await p.click('.ob-go');
  await p.waitForSelector('h1:has-text("What does your usual week look like?")');await p.click('.ob-opt:has-text("Monday–Friday")');
  await p.waitForSelector('h1:has-text("When is help most welcome?")');await p.click('.ob-opt:has-text("Evening")');await p.click('.ob-go');
  await p.waitForSelector('.ob-done');
  const v=await api('/api/bear/proactive',null,'GET');
  assert.equal(v.prefs.on,true);assert.deepEqual(v.prefs.categories,['groceries','celebrations','school']);assert.deepEqual(v.prefs.household,['partner','primary']);
  assert.equal(v.prefs.week,'mon_fri');assert.deepEqual(v.prefs.windows,['evening']);
  await p.click('text=Skip for now, keep Bear’s originals');await p.waitForURL(/\/bear\/home/);
 });
 await step('Groceries: one quiet suggestion under the result, then the sheet builds her usual groceries',async()=>{
  await dropIt('Milk, eggs, bread');await p.waitForSelector('.sys-hint');
  assert.match(await p.textContent('.sys-hint'),/Suggested: Staples Groceries.*Would you like me to remember your usual groceries\?.*Build my staples list.*Dismiss/);
  assert.equal(await p.locator('.sys-hint').count(),1,'one suggestion');
  await p.locator('.sys-hint').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/2-suggestion.png`});
  await p.click('.sys-hint >> text=Build my staples list');await p.waitForSelector('.sys-sheet');
  const sheet=await p.textContent('.sys-sheet');assert.match(sheet,/Your usual groceries.*Already captured.*Milk.*Other common ones/);
  await p.click('.sys-sheet label:has-text("Butter")');await p.click('.sys-choices >> text=Saturday');
  await p.screenshot({path:`${out}/3-sheet.png`});
  await p.click('.sys-sheet >> text=Save my staples');await p.waitForSelector('.sys-hint-done');
  const v=await api('/api/bear/proactive',null,'GET');const st=v.systems.find(s=>s.id==='002');
  assert.deepEqual(st.items.sort(),['Bread','Butter','Eggs','Milk']);
 });
 await step('A gift idea: saved to Emma’s gift ideas, with her birthday',async()=>{
  await dropIt('Emma wants a bike for her birthday');await p.waitForSelector('.sys-hint');
  assert.match(await p.textContent('.sys-hint'),/Save this to Emma’s gift ideas\?/);
  await p.click('.sys-hint >> text=Save to Emma’s gift ideas');await p.waitForSelector('.sys-sheet');
  assert.match(await p.textContent('.sys-sheet'),/When is Emma’s birthday\?/);
  await p.fill('#sys-q','2027-03-14');await p.click('.sys-sheet-actions >> text=Save');await p.waitForSelector('.sys-hint-done');
  assert.match(await p.textContent('.sys-hint-done'),/Saved to Emma’s gift ideas\./);
  const lists=(await api('/api/bear/board/lists',null,'GET')).lists;assert.ok(lists.some(l=>l.title==='Emma’s gift ideas'));
 });
 await step('A routine question is answered right under the result',async()=>{
  await dropIt('Easy dinner because swimming finishes late');await p.waitForSelector('.sys-hint');
  assert.match(await p.textContent('.sys-hint'),/Does swimming usually happen on \w+days\?/);
  await p.click('.sys-hint >> text=Yes, every week');await p.waitForSelector('.sys-hint-done');
  assert.match(await p.textContent('.sys-hint-done'),/Got it: swimming on \w+days/);
 });
 await step('Settings: Proactive Help is on, and shows what Bear keeps',async()=>{
  await p.goto(base+'/bear/me');await p.waitForSelector('#proactive');
  assert.match(await p.textContent('main'),/Proactive Help: on · Bear is keeping 3 things for you/);
  await p.locator('#proactive').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/4-settings.png`});
  await p.click('text=Your answers and what Bear keeps');await p.waitForSelector('.pro-systems');
  const t=await p.textContent('main');assert.match(t,/Your usual groceries/);assert.match(t,/Emma’s gift ideas/);assert.match(t,/Which day do you usually shop\? Saturday/);
  await p.screenshot({path:`${out}/5-proactive-page.png`,fullPage:true});
  await p.click('[aria-label="Take Butter out"]');await p.waitForFunction(()=>!document.querySelector('[aria-label="Take Butter out"]'));
 });
 await step('Already told Bear about work and home: onboarding skips those two taps and uses her answers',async()=>{
  await api('/api/bear/profile',{loadMap:{domains:{},workPattern:{type:'full_time'},household:{shape:['partner'],pets:true}}},'PUT');
  await p.goto(base+'/bear/onboarding');await p.click('text=Let’s start');
  for(let i=0;i<9;i++){await p.click('.ob-skip');await delay(150);}
  await p.waitForSelector('h1:has-text("What would you like Bear to help with?")');
  assert.equal(await p.locator('.ob-dots i').count(),11,'two screens fewer');
  await p.click('.ob-opt:has-text("Weekly planning")');await p.click('.ob-go');
  await p.waitForSelector('h1:has-text("When is help most welcome?")');await p.click('.ob-opt:has-text("Morning")');await p.click('.ob-go');
  await p.waitForSelector('.ob-done');
  const v=await api('/api/bear/proactive',null,'GET');
  assert.deepEqual(v.prefs.household,['partner','pets']);assert.equal(v.prefs.week,'mon_fri');assert.deepEqual(v.prefs.windows,['morning']);
 });
 await step('Bear Helps: "Ready for you" shows prepared dinner ideas, honestly worded, and remembers them on request',async()=>{
  // Every day is a working day for "Every week is different", so this holds whatever day it runs.
  await api('/api/bear/proactive',{categories:['meals'],week:'varies',windows:['afternoon']},'PUT');
  const r=await api('/api/bear/proactive/help',null,'GET');const id=r.items.find(x=>x.systemId==='004')?.id;assert.ok(id,'dinner is ready');
  await p.goto(base+'/bear/helps?help='+encodeURIComponent(id));await p.waitForSelector('.ready-card.focus');
  const t=await p.textContent('.ready-card.focus');assert.match(t,/Dinner sorted\?.*three easy dinner ideas/);
  assert.match(t,/Three easy dinner ideas/,'a notification opens the ideas straight away');assert.equal(await p.locator('.ready-card.focus .ready-items li').count(),3);
  await p.screenshot({path:`${out}/6-ready-for-you.png`});
  await p.click('.ready-card.focus >> text=Remember for next time');await p.waitForSelector('.ready-card .sys-hint-done');
  assert.match(await p.textContent('.ready-card .sys-hint-done'),/Saved\. Bear will offer these again/);
  const v=await api('/api/bear/proactive',null,'GET');assert.ok(v.systems.some(x=>x.id==='004'&&x.items.length===3),'kept as her easy dinners');
 });
 await step('Settings (Phase 3): what Bear has learned, with where it came from, and how often it may send a notification',async()=>{
  await p.goto(base+'/bear/me/proactive');await p.waitForSelector('text=What Bear has learned');
  const t=await p.textContent('main');assert.match(t,/When is Emma’s birthday: 14 March 2027/);assert.match(t,/You told Bear/);
  await p.click('.chip:has-text("A couple of times a week")');await p.click('button:has-text("Save")');await p.waitForSelector('text=Saved.');
  assert.equal((await api('/api/bear/proactive',null,'GET')).prefs.notify,'fewer');
  await p.locator('text=What Bear has learned').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/7-learned.png`});
 });
 await step('Settings: Google Calendar card, and Connect goes to Google asking only to read calendar events',async()=>{
  await p.goto(base+'/bear/me');await p.waitForSelector('text=Connect Google Calendar');
  const t=await p.textContent('#gcal + .card');assert.match(t,/Read only: Bear never changes your calendar/);
  const r=await fetch(base+'/api/bear/google/connect',{redirect:'manual'});assert.equal(r.status,302);
  const u=new URL(r.headers.get('location'));assert.equal(u.origin+u.pathname,'https://accounts.google.com/o/oauth2/v2/auth');
  assert.equal(u.searchParams.get('scope'),'https://www.googleapis.com/auth/calendar.events.readonly');assert.equal(u.searchParams.get('client_id'),'test-client');
  assert.match(r.headers.get('set-cookie')||'',/bear_g_oauth=.*HttpOnly/);
  await p.locator('#gcal').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/9-google-calendar.png`});
 });
 await step('Owner page: asks for the owner key; a wrong key is refused, the right one reaches the summary',async()=>{
  await p.goto(base+'/bear/owner');await p.waitForSelector('text=Owner key');
  await p.fill('input[type=password]','wrong');await p.click('button:has-text("Show the numbers")');await p.waitForSelector('text=Not allowed.');
  await p.fill('input[type=password]','owner-test-key');await p.click('button:has-text("Show the numbers")');
  await p.waitForSelector('text=SUPABASE_SERVICE_ROLE_KEY is not set');   // no database here: it says so rather than showing made-up numbers
  await p.screenshot({path:`${out}/10-owner.png`});
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
