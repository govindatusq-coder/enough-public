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
try{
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
