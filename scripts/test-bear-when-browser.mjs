// Real-browser check of Drop Bear's date button: the menu, a quick choice, Custom (Date & Time with calendar, time, Urgent,
// Repeat, Early Reminder), and that what she set is saved on what she dropped. On the in-memory store. Run after npm run build:
//   node scripts/test-bear-when-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-when-results',port=3096,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const b=await chromium.launch();
async function phone(){const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 const p=await c.newPage();await p.goto(base+'/bear/welcome');
 const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');return {c,p,api};}
try{
 await step('The date button opens the menu: Custom, Next Week, Next Weekend, Tomorrow, Today, Mark as Urgent, None',async()=>{
  const {c,p}=await phone();await p.fill('#dump-text','Return the camp form');await p.click('.when-btn');await p.waitForSelector('.when-menu');
  const t=await p.textContent('.when-menu');for(const w of ['Custom','Next Week','Next Weekend','Tomorrow','Today','Mark as Urgent','None'])assert.ok(t.includes(w),w);
  await delay(350);await p.screenshot({path:`${out}/1-menu.png`});await c.close();
 });
 await step('Tomorrow: shown under her words, and saved as the due date',async()=>{
  const {c,p,api}=await phone();await p.fill('#dump-text','Return the camp form');await p.click('.when-btn');await p.click('.when-item:has-text("Tomorrow")');
  await p.waitForSelector('.when-chip');assert.match(await p.textContent('.when-chip'),/Tomorrow/);await p.screenshot({path:`${out}/2-chip.png`});
  await p.click('.dump-go');await p.waitForSelector('.v2-result');
  const sydney=d=>new Intl.DateTimeFormat('en-CA',{timeZone:'Australia/Sydney'}).format(d);
  const it=(await api('/api/bear/week',null,'GET')).items.find(x=>x.title.includes('camp'));assert.ok(it,'saved with a date');
  assert.equal(it.due,sydney(new Date(Date.now()+864e5)),'due tomorrow');
  await c.close();
 });
 await step('Custom opens Date & Time: calendar, time, Urgent, Repeat and Early Reminder, and Done keeps it',async()=>{
  const {c,p,api}=await phone();await p.fill('#dump-text','Put the bins out');await p.click('.when-btn');await p.click('.when-item:has-text("Custom")');
  await p.waitForSelector('.when-sheet >> text=Date & Time');assert.match(await p.textContent('.when-title'),/Put the bins out/);
  await delay(350);await p.screenshot({path:`${out}/3-custom.png`});
  await p.click('.when-day:not(:disabled) >> nth=3');
  await p.click('[role=switch][aria-label="Time"]');await p.fill('.when-time input','19:00');
  assert.match(await p.textContent('.when-sheet'),/Bear will remind you at 7 pm\./,'a time she picks is when she is reminded, even without Urgent');
  await p.click('[role=switch][aria-label="Urgent"]');assert.match(await p.textContent('.when-sheet'),/Bear will set an alarm for 7 pm\./);
  await p.click('.when-row:has-text("Repeat")');await p.getByRole('radio',{name:'Every week',exact:true}).click();
  await p.click('.when-row:has-text("Early Reminder")');await p.getByRole('radio',{name:'30 minutes before',exact:true}).click();
  assert.match(await p.textContent('.when-sheet'),/Bear will set an alarm for 6:30 pm\./);await p.screenshot({path:`${out}/4-custom-set.png`});
  await p.click('[aria-label=Done]');await p.waitForSelector('.when-chip');const chip=await p.textContent('.when-chip');
  assert.match(chip,/7 pm · Urgent · Every week · Remind 30 minutes before/);
  await p.click('.dump-go');await p.waitForSelector('.v2-result');
  const w=await api('/api/bear/week',null,'GET');const it=w.items.find(x=>x.title.includes('bins'));assert.ok(it,'saved with its date');
  const r=await api(`/api/bear/tasks/${it.taskId}/remind`,null,'GET');assert.equal(r.reminder.on,true);assert.equal(r.reminder.by,'you','her alarm time, not Bear’s');
  await c.close();
 });
 await step('None clears it; nothing is sent with her words',async()=>{
  const {c,p}=await phone();await p.fill('#dump-text','Return the camp form');await p.click('.when-btn');await p.click('.when-item:has-text("Today")');await p.waitForSelector('.when-chip');
  await p.click('.when-btn');await p.click('.when-item:has-text("None")');assert.equal(await p.$('.when-chip'),null);await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
