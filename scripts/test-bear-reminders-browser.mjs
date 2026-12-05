// Real-browser walkthrough of deadline reminders on the task page (in-memory store): Bear's time and why, "Remind me" asking the
// browser for notification permission, snooze, moving the due date, a task without a due date, the older iPhone app's Calendar
// route, and a reminder notification's "Move the due date" landing. Run after npm run build:
//   node scripts/test-bear-reminders-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-reminders-results',port=3095,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:'',BEAR_SERVER_SECRET:'test-secret-for-calendar-links-0123456789'},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const b=await chromium.launch();
// A browser that hasn't been asked about notifications yet (its answer scripted), or an older iPhone app build (no web notifications).
async function phone(kind='browser'){
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 await c.addInitScript(k=>{try{localStorage.setItem('bear-reminders-later',String(Date.now()));}catch{}
  if(k==='old'){window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:()=>false,Plugins:{},nativePromise:()=>new Promise(()=>{})};try{delete window.Notification;}catch{}Object.defineProperty(window,'Notification',{value:undefined,configurable:true});return;}
  const get=()=>{try{return localStorage.getItem('fake-perm')||'default';}catch{return 'default';}};window.__asked=0;
  class N{static get permission(){return get();}static async requestPermission(){window.__asked++;localStorage.setItem('fake-perm','granted');return 'granted';}}
  Object.defineProperty(window,'Notification',{value:N,configurable:true});},kind);
 const p=await c.newPage();await p.goto(base+'/bear/welcome');
 const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
 await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 return {c,p,api};}
async function taskNamed(api,text,re){await api('/api/bear/board/dump',{text});const bd=(await api('/api/bear/board',null,'GET')).board;return [...bd.inbox,...Object.values(bd.byList).flat()].find(t=>re.test(t.title));}
try{
 await step('A task with a deadline shows when Bear would remind her and why; "Remind me" asks for permission and turns it on',async()=>{
  const {c,p,api}=await phone();const t=await taskNamed(api,'Return the excursion permission form by 20 December',/excursion/i);assert.ok(t?.dueAt,'has a due date');
  await p.goto(base+`/bear/brain/${t.id}`);await p.waitForSelector('#reminder >> text=Bear would remind you');
  assert.match(await p.textContent('#reminder'),/before it’s due/);await p.screenshot({path:`${out}/1-suggested.png`});
  await p.click('#reminder >> text=Remind me');await p.waitForSelector('#reminder >> text=Reminder on. You’ll get a notification.');
  assert.equal(await p.evaluate(()=>window.__asked),1,'the browser was asked for permission');
  assert.match(await p.textContent('#reminder'),/On: /);await p.screenshot({path:`${out}/2-on.png`});
  const v=(await api(`/api/bear/tasks/${t.id}/remind`,null,'GET')).reminder;assert.equal(v.on,true);
  await p.click('#reminder >> text=Snooze 1 hour');await p.waitForSelector('#reminder >> text=Snoozed until');
  await p.click('#reminder >> text=Move the due date');await p.fill('#reminder input[type=date]','2026-12-28');await p.click('#reminder form >> text=Save');
  await p.waitForSelector('#reminder >> text=Bear has re-planned the reminder');const v2=(await api(`/api/bear/tasks/${t.id}/remind`,null,'GET')).reminder;
  assert.equal(v2.dueAt,'2026-12-28');assert.ok(Date.parse(v2.at)>Date.parse(v.at),'the reminder moved with the date');await p.screenshot({path:`${out}/3-moved.png`});
  await p.click('#reminder >> text=Turn off');await p.waitForSelector('#reminder >> text=Reminder off.');await c.close();
 });
 await step('No due date: no reminder, but she can add one right there',async()=>{
  const {c,p,api}=await phone();const t=await taskNamed(api,'Sort out the photo albums',/photo/i);
  await p.goto(base+`/bear/brain/${t.id}`);await p.waitForSelector('#reminder >> text=Reminders are for things with a due date');
  await p.click('#reminder >> text=Add a due date');await p.fill('#reminder input[type=date]','2026-12-30');await p.click('#reminder form >> text=Save');
  await p.waitForSelector('#reminder >> text=Bear would remind you');await c.close();
 });
 await step('Older iPhone app build: no notifications possible, so the reminder goes to Calendar (a link that opens an alert event)',async()=>{
  const {c,p,api}=await phone('old');const t=await taskNamed(api,'Pay the school camp fee by 18 December',/camp/i);
  await p.goto(base+`/bear/brain/${t.id}`);await p.click('#reminder >> text=Remind me');
  await p.waitForSelector('#reminder >> text=can’t send notifications');const href=await p.getAttribute('#reminder a:has-text("Add to Calendar")','href');
  assert.match(href,/\/api\/bear\/reminders\/ics\?d=/);const ics=await (await fetch(href)).text();
  assert.match(ics,/BEGIN:VALARM/);assert.match(ics,/camp fee/i);await p.screenshot({path:`${out}/4-old-app-calendar.png`});await c.close();
 });
 await step('A reminder notification’s "Move the due date" lands on the task with the date picker open',async()=>{
  const {c,p,api}=await phone();const t=await taskNamed(api,'Book the dentist by 22 December',/dentist/i);
  await p.goto(base+`/bear/brain/${t.id}?remind=due`);await p.waitForSelector('#reminder input[type=date]');
  assert.equal(await p.inputValue('#reminder input[type=date]'),t.dueAt);await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
