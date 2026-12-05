// Real-browser check of the reminders ask on opening the app, on the in-memory store. Run after npm run build:
//   node scripts/test-bear-reminder-ask.mjs [screenshot dir]
// Browsers only show their permission prompt after a tap, so the ask is a card whose button calls the browser's prompt.
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-reminder-ask-results',port=3097,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,e.message.split('\n')[0]);}};
const b=await chromium.launch();
// A fresh phone whose browser hasn't been asked yet (permission "default"), with the browser's answer scripted.
async function phone(answer){
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 await c.addInitScript(a=>{try{localStorage.setItem('bear-test-reminder-ask','1');}catch{}
  // The browser remembers her answer across reloads, as a real one does.
  const get=()=>{try{return localStorage.getItem('fake-perm')||'default';}catch{return 'default';}};window.__asked=0;
  class N{static get permission(){return get();}static async requestPermission(){window.__asked++;try{localStorage.setItem('fake-perm',a);}catch{}return a;}}
  Object.defineProperty(window,'Notification',{value:N,configurable:true});},answer);
 const p=await c.newPage();
 await p.goto(base+'/bear/welcome');
 await p.evaluate(()=>fetch('/api/bear/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({onboardingComplete:true,tourSeenAt:new Date().toISOString()})}));
 return {c,p};
}
// The Load Bear iPhone app: a stand-in for its bridge (window.Capacitor). What iOS answers to its prompts is scripted, and
// remembered across reloads like the real phone. `answer` is what she picks: 'always', 'when_in_use' or 'denied'.
async function iphone({start='not_determined',answer='always',old=false}={}){
 const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 await c.addInitScript(({start,answer,old})=>{try{localStorage.setItem('bear-test-reminder-ask','1');if(!localStorage.getItem('fake-loc'))localStorage.setItem('fake-loc',start);}catch{}
  window.__calls=[];const loc=()=>localStorage.getItem('fake-loc');
  const info=()=>({native:true,location:{status:loc(),precise:true,servicesEnabled:true,monitoringAvailable:true,watching:0},notifications:loc()==='not_determined'?'not_determined':'authorized'});
  if(old){window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:()=>false,Plugins:{},nativePromise:()=>new Promise(()=>{})};return;}
  window.Capacitor={isNativePlatform:()=>true,isPluginAvailable:n=>n==='LoadBear',Plugins:{LoadBear:{}},nativePromise:async(plugin,method)=>{window.__calls.push(method);
   if(method==='enablePlaceReminders'&&loc()==='not_determined')localStorage.setItem('fake-loc',answer);
   if(method==='info'||method==='enablePlaceReminders')return info();
   if(method==='drainEvents')return {events:[]};return {};}};},{start,answer,old});
 const p=await c.newPage();
 await p.goto(base+'/bear/welcome');
 await p.evaluate(()=>fetch('/api/bear/profile',{method:'PUT',headers:{'content-type':'application/json'},body:JSON.stringify({onboardingComplete:true,tourSeenAt:new Date().toISOString()})}));
 return {c,p};
}
try{
 await step('iPhone app: opening it asks for location and notifications; "Turn on" asks iOS, then says it is all set',async()=>{
  const {c,p}=await iphone({answer:'always'});await p.goto(base+'/bear/home');
  await p.waitForSelector('.reminder-ask[data-step="ask"]',{timeout:8000});await p.screenshot({path:`${out}/5-iphone-ask.png`});
  assert.match(await p.textContent('.reminder-ask'),/right time and place/);
  await p.click('.reminder-ask button:has-text("Turn on")');await p.waitForSelector('.reminder-ask',{state:'detached'});
  assert.ok((await p.evaluate(()=>window.__calls)).includes('enablePlaceReminders'));
  await p.waitForSelector('text=All set');
  await p.reload();await delay(3500);assert.equal(!!await p.$('.reminder-ask'),false,'not asked again once all is on');await c.close();
 });
 await step('iPhone app: she picks "While Using", so it says to choose Always in Settings, opens Settings, and goes once she has',async()=>{
  const {c,p}=await iphone({answer:'when_in_use'});await p.goto(base+'/bear/home');
  await p.waitForSelector('.reminder-ask[data-step="ask"]',{timeout:8000});await p.click('.reminder-ask button:has-text("Turn on")');
  await p.waitForSelector('.reminder-ask[data-step="always"]');await p.screenshot({path:`${out}/6-iphone-always.png`});
  assert.match(await p.textContent('.reminder-ask'),/choose Always/);
  await p.click('.reminder-ask button:has-text("Open Settings")');assert.ok((await p.evaluate(()=>window.__calls)).includes('openSettings'));
  // She changes it in Settings and comes back to Load Bear.
  await p.evaluate(()=>{localStorage.setItem('fake-loc','always');document.dispatchEvent(new Event('visibilitychange'));});
  await p.waitForSelector('.reminder-ask',{state:'detached'});await c.close();
 });
 await step('iPhone app: location turned off for Load Bear shows how to turn it on in Settings',async()=>{
  const {c,p}=await iphone({start:'denied'});await p.goto(base+'/bear/home');
  await p.waitForSelector('.reminder-ask[data-step="settings"]',{timeout:8000});assert.match(await p.textContent('.reminder-ask'),/Location is off for Load Bear/);await c.close();
 });
 await step('Older iPhone app build: says to update it in TestFlight',async()=>{
  const {c,p}=await iphone({old:true});await p.goto(base+'/bear/home');
  await p.waitForSelector('.reminder-ask[data-step="update"]',{timeout:8000});assert.match(await p.textContent('.reminder-ask'),/TestFlight/);await c.close();
 });
 await step('Opening the app asks; "Yes, remind me" calls the browser prompt and records yes',async()=>{
  const {c,p}=await phone('granted');await p.goto(base+'/bear/home');
  await p.waitForSelector('.reminder-ask',{timeout:8000});await p.screenshot({path:`${out}/1-ask.png`});
  assert.match(await p.textContent('.reminder-ask'),/Can Bear send you reminders\?/);
  await p.click('.reminder-ask button:has-text("Yes, remind me")');await p.waitForSelector('.reminder-ask',{state:'detached'});
  assert.equal(await p.evaluate(()=>window.__asked),1);
  const prof=await p.evaluate(async()=>(await (await fetch('/api/bear/profile')).json()).profile.notification);assert.equal(prof.permission,'granted');
  await p.reload();await delay(3500);assert.equal(!!await p.$('.reminder-ask'),false,'not asked again once she said yes');await c.close();
 });
 await step('"Not now" closes it without the browser prompt, and it stays away on the next opening',async()=>{
  const {c,p}=await phone('granted');await p.goto(base+'/bear/home');await p.waitForSelector('.reminder-ask',{timeout:8000});
  await p.click('.reminder-ask button:has-text("Not now")');await p.waitForSelector('.reminder-ask',{state:'detached'});
  assert.equal(await p.evaluate(()=>window.__asked),0);
  await p.goto(base+'/bear/brain');await delay(3500);assert.equal(!!await p.$('.reminder-ask'),false);await c.close();
 });
 await step('Saying no in the browser is respected: reminders stay in the app, no second ask',async()=>{
  const {c,p}=await phone('denied');await p.goto(base+'/bear/home');await p.waitForSelector('.reminder-ask',{timeout:8000});
  await p.click('.reminder-ask button:has-text("Yes, remind me")');await p.waitForSelector('text=Reminders will still show up here in the app');
  const prof=await p.evaluate(async()=>(await (await fetch('/api/bear/profile')).json()).profile.notification);assert.equal(prof.permission,'denied');
  await p.reload();await delay(3500);assert.equal(!!await p.$('.reminder-ask'),false);await c.close();
 });
 await step('Not shown over the first-run tour',async()=>{
  const {c,p}=await phone('granted');await p.goto(base+'/bear/home?tour=1');await delay(3500);assert.equal(!!await p.$('.reminder-ask'),false);await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
