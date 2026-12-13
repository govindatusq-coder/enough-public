// Real-browser check (in-memory store): the first-visit spotlights on Drop Bear and Bear Brain, and routines that ask which
// days, what time of day and (school lunches) school terms only, one question at a time in Bear Brain. Run after npm run build:
//   node scripts/test-bear-routines-tour-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-routines-tour-results',port=3097,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sam',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore',detached:true});
// The whole group, so next start's own server process doesn't outlive the run.
const stop=()=>{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill();}};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);await p.screenshot({path:`${out}/fail-${failed}.png`}).catch(()=>null);}};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Brisbane'});
await c.addInitScript(()=>{try{localStorage.setItem('bear-test-spotlight','1');localStorage.setItem('bear-reminders-later',String(Date.now()));}catch{}});
const p=await c.newPage();await p.goto(base+'/bear/welcome');
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
const prof=(await api('/api/bear/profile',null,'GET')).profile;
await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString(),lifeRhythm:{...prof.lifeRhythm,timezone:'Australia/Brisbane'}},'PUT');
const titles=async n=>{const t=[await p.textContent('.spotlight .coach-title')];for(let i=1;i<n;i++){await p.click('.spotlight button:has-text("Next")');await delay(300);t.push(await p.textContent('.spotlight .coach-title'));}return t;};
try{
 await step('Drop Bear, first visit (after the AI question): typing, due date, photo, voice note, hand it over; not shown again',async()=>{
  await p.goto(base+'/bear/home');await p.waitForSelector('.ai-consent-card');await delay(900);
  assert.equal(await p.$('.spotlight'),null,'waits behind the AI question');await p.click('.ai-consent-card button:has-text("No thanks")');
  await p.waitForSelector('.spotlight >> text=1 of 5');assert.match(await p.textContent('.spotlight'),/One thing or lots at once/);
  await p.screenshot({path:`${out}/1-drop-type.png`});
  assert.deepEqual(await titles(5),['Type it out','Add a due date','Snap a photo','Say it','Hand it over']);
  await p.screenshot({path:`${out}/2-drop-go.png`});
  await p.click('.spotlight button:has-text("Got it")');await p.waitForSelector('.spotlight',{state:'detached'});
  await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await delay(900);assert.equal(await p.$('.spotlight'),null,'only the first time');
 });
 await api('/api/bear/board/routines',{keys:['lunches','bins','laundry','restock','bills']});
 await api('/api/bear/board/dump',{text:'Book the dentist for Ava'});
 await step('Bear Brain, first visit: tasks, priorities, routines, lists; then a real task opened up: tick it off, its details, its ⋯ options, Bear help me; search',async()=>{
  await p.goto(base+'/bear/brain');await p.waitForSelector('.spotlight >> text=1 of 9');
  const t=await titles(3);await p.screenshot({path:`${out}/3-brain-routines.png`});
  await p.click('.spotlight button:has-text("Next")');await delay(300);t.push(await p.textContent('.spotlight .coach-title'));
  // Tick it off: the first list with a task is opened and that task is highlighted.
  await p.click('.spotlight button:has-text("Next")');await p.waitForSelector('[data-tour="task-row"]');await delay(600);t.push(await p.textContent('.spotlight .coach-title'));
  const inside=async sel=>p.evaluate(sel=>{const a=document.querySelector('.coach-spot')?.getBoundingClientRect(),b=document.querySelector(sel)?.getBoundingClientRect();return !!a&&!!b&&a.left<=b.left+1&&a.top<=b.top+1&&a.right>=b.right-1&&a.bottom>=b.bottom-1;},sel);
  assert.ok(await inside('[data-tour="task-row"]'),'the task itself is highlighted');assert.match(await p.textContent('.spotlight'),/circle on the left/);
  await p.screenshot({path:`${out}/3a-tick.png`});
  await p.click('.spotlight button:has-text("Next")');await delay(600);t.push(await p.textContent('.spotlight .coach-title'));assert.ok(await inside('[data-tour="task-detail"]'),'the arrow to open it');
  await p.screenshot({path:`${out}/3b-details.png`});
  // Move or edit: the task's ⋯ options are opened and shown.
  await p.click('.spotlight button:has-text("Next")');await p.waitForSelector('.sheet [data-tour="task-menu"]');await delay(700);t.push(await p.textContent('.spotlight .coach-title'));
  const opts=await p.textContent('.sheet [data-tour="task-menu"]');for(const o of ['Edit','Move to list','Bear, help me with this','Remind me','Details','Delete'])assert.ok(opts.includes(o),o);
  assert.ok(await inside('.sheet [data-tour="task-menu"]'),'the options are highlighted');await p.screenshot({path:`${out}/3c-options.png`});
  await p.click('.spotlight button:has-text("Next")');await delay(600);t.push(await p.textContent('.spotlight .coach-title'));assert.ok(await inside('[data-tour="task-help"]'));
  await p.screenshot({path:`${out}/3d-help.png`});
  await p.click('.spotlight button:has-text("Next")');await p.waitForSelector('.sheet',{state:'detached'});await delay(400);t.push(await p.textContent('.spotlight .coach-title'));
  assert.deepEqual(t,['All your tasks','Priority Actions','Routines','Your lists','Tick it off','Task details','Move or edit','Bear, help me','Search']);
  await p.screenshot({path:`${out}/4-brain-search.png`});await p.click('.spotlight button:has-text("Got it")');await p.waitForSelector('.spotlight',{state:'detached'});
  assert.equal(await p.$('.sheet'),null,'nothing left open');
 });
 const row=t=>p.locator('.routine-row',{hasText:t}).first();
 await step('Routines: an invite, not generic rows; school lunches only in term, then the time of day',async()=>{
  await p.click('button:has-text("Routines")');await p.waitForSelector('.routine-invite');
  // Tapped in onboarding with nothing said yet: not listed as routines ("Every week"), but an invite to say when.
  assert.equal(await p.locator('.routine-row').count(),0,'no generic routines listed');
  assert.match(await p.textContent('.routine-invite'),/Tell Bear when/);await p.screenshot({path:`${out}/5-invite.png`});
  await p.click('.routine-invite button.chip:has-text("School lunches")');await p.waitForSelector('.routine-ask');
  assert.equal(await p.locator('.routine-ask').count(),1,'one question at a time');
  assert.match(await p.textContent('.routine-ask'),/Only on school days, not in the holidays\?/);
  assert.ok(await p.$('text=Grocery shopping'),'Restock the basics is now Grocery shopping');
  await p.screenshot({path:`${out}/5-ask-school.png`});
  await p.click('.routine-ask button:has-text("State school terms")');
  await p.waitForFunction(()=>/QLD state school terms/.test(document.body.textContent||''));
  assert.match(await row('School lunches').textContent(),/School days · QLD state school terms · next \d+ \w+/);
  await p.waitForSelector('.routine-ask >> text=When do you make the lunches?');await p.click('.routine-ask button:has-text("Evening")');
  await p.waitForFunction(()=>/evenings/.test(document.querySelector('.routine-row')?.textContent||''));
  assert.match(await row('School lunches').textContent(),/· evenings · next \d+ \w+, 7 pm/);
  await p.screenshot({path:`${out}/6-lunches-set.png`});
 });
 await step('Bins: collection day, out the evening before, which bins this week; then edit Laundry to Mon & Thu mornings',async()=>{
  await p.click('.routine-invite button.chip:has-text("Bins out")');
  await p.waitForSelector('.routine-ask >> text=Which day are the bins collected?');await p.click('.routine-ask button:has-text("Tue")');await p.click('.routine-ask button:has-text("Save")');
  await p.waitForFunction(()=>/Mondays · evenings · for Tue pick-up · next \d+ \w+, 7 pm/.test(document.body.textContent||''));
  await p.waitForSelector('.routine-ask >> text=Which suburb?');await p.fill('.routine-ask input','Ashgrove QLD');await p.click('.routine-ask button:has-text("Look it up")');
  // No AI in this test: Bear says so and asks which bin goes out, rather than guessing.
  await p.waitForSelector('.routine-ask >> text=Which bin goes out');await p.screenshot({path:`${out}/7a-which-bin.png`});
  await p.click('.routine-ask button:has-text("Yellow recycling")');
  await p.waitForFunction(()=>/Red general waste \+ Yellow recycling/.test(document.body.textContent||''));
  await p.click('.routine-invite button.chip:has-text("Laundry")');await p.waitForSelector('.routine-ask >> text=Which days do you do the washing?');
  await p.click('.routine-ask button:has-text("Mon")');await p.click('.routine-ask button:has-text("Thu")');await p.click('.routine-ask button:has-text("Save")');
  await p.waitForFunction(()=>/Mon & Thu · next/.test(document.body.textContent||''));
  await row('Laundry').locator('button.routine-edit').click();await p.waitForSelector('.routine-edit-panel');
  await p.click('.routine-edit-panel button:has-text("Morning")');
  await p.screenshot({path:`${out}/7-edit-laundry.png`});
  await p.click('.routine-edit-panel button:has-text("Save")');await p.waitForSelector('.routine-edit-panel',{state:'detached'});
  await p.waitForFunction(()=>/Mon & Thu · mornings/.test(document.body.textContent||''));
  // Not for her: removed, not listed.
  await p.click('.routine-invite button.chip:has-text("Pay the bills")');await p.click('button:has-text("Not for me, remove it")');
  await p.waitForFunction(()=>!/Pay the bills/.test(document.querySelector('.routine-invite')?.textContent||''));
  await p.screenshot({path:`${out}/8-routines.png`,fullPage:true});
 });
 await step('A routine’s page: when it’s next, Done, ask someone, remind me; no plan or questions',async()=>{
  await row('Laundry').locator('a.v2-prow').click();await p.waitForSelector('#routine-h');
  const page=await p.textContent('main');
  assert.match(await p.textContent('.v2-status'),/Mon & Thu · mornings/);assert.match(await p.textContent('#routine-h'),/^Next: \w+ \d+ \w+, 8 am$/);
  for(const no of ['Ready for you to check','Bear, help me with this','The plan:','Give it to Bear'])assert.ok(!page.includes(no),`no “${no}”`);
  assert.ok(await p.$('button:has-text("Ask someone to do it")'));assert.equal(await p.$('text=Move the due date'),null,'the days set the dates, not a due date');
  await p.screenshot({path:`${out}/9-routine-page.png`,fullPage:true});
  await p.click('#routine-h ~ button:has-text("Done")');await p.waitForSelector('text=The next one is');
  await p.click('a:has-text("Open it")');await p.waitForSelector('#routine-h');assert.match(await p.textContent('#routine-h'),/^Next: /);
 });
 await step('Bear Brain tour is not shown again',async()=>{await p.goto(base+'/bear/brain');await p.waitForSelector('.v2-brain-head');await delay(900);assert.equal(await p.$('.spotlight'),null);});
}finally{await b.close();stop();}
process.exit(failed?1:0);
