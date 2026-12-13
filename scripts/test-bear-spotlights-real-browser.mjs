// Real-browser check of the first-visit walk-throughs as a phone sees them (no test shortcuts; the browser reports itself as
// an ordinary one): a fresh account gets the AI question first, then the navigation tour, then Drop Bear's walk-through;
// Lighten Load and Bear Brain have theirs; each is shown once per account, and a second account on the same phone sees them
// again. Run after npm run build:  node scripts/test-bear-spotlights-real-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-spotlights-results',port=3099,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sam',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore',detached:true});
const stop=()=>{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill();}};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);await p.screenshot({path:`${out}/fail-${failed}.png`}).catch(()=>null);}};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Brisbane'});
// What a phone reports: not an automated browser. The reminders question is put off so it doesn't sit over the screen.
await c.addInitScript(()=>{Object.defineProperty(Navigator.prototype,'webdriver',{get:()=>false});try{localStorage.setItem('bear-reminders-later',String(Date.now()));sessionStorage.setItem('bear-splash','1');}catch{}});
const p=await c.newPage();await p.goto(base+'/bear/welcome');
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
const fresh=async()=>{await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');await api('/api/bear/board/dump',{text:'Email Rajib about the health regulation matters'});};
const title=()=>p.textContent('.spotlight .coach-title');
const through=async()=>{const t=[await title()];for(let k=0;k<12;k++){const n=await p.$('.spotlight button:has-text("Next")');if(!n)break;await n.click();await delay(700);t.push(await title());}await p.click('.spotlight button:has-text("Got it")');await p.waitForSelector('.spotlight',{state:'detached'});return t;};
try{
 await fresh();
 await step('Straight after onboarding: the AI question on its own first, then the navigation tour, then Drop Bear’s walk-through',async()=>{
  await p.goto(base+'/bear/home?tour=1');await p.waitForSelector('.ai-consent-card');await delay(1200);
  assert.equal(await p.$('.coach'),null,'nothing over the AI question');await p.screenshot({path:`${out}/1-ai-first.png`});
  await p.click('.ai-consent-card button:has-text("No thanks")');
  await p.waitForSelector('.coach:not(.spotlight) >> text=1 of 3');assert.equal(await p.$('.spotlight'),null,'the page walk-through waits for the navigation tour');
  await p.screenshot({path:`${out}/2-nav-tour.png`});
  for(let k=0;k<2;k++){await p.click('.coach:not(.spotlight) button:has-text("Next")');await delay(300);}await p.click('.coach:not(.spotlight) button:has-text("Got it")');
  await p.waitForSelector('.spotlight >> text=Type it out',{timeout:8000});await p.screenshot({path:`${out}/3-drop-tour.png`});
  assert.deepEqual(await through(),['Type it out','Add a due date','Snap a photo','Say it','Hand it over']);
 });
 await step('Lighten Load: Recharge, Talk it out, Get it Done (and the jobs at a glance when there are some)',async()=>{
  await p.goto(base+'/bear/moment');await p.waitForSelector('.spotlight >> text=Recharge',{timeout:8000});await p.screenshot({path:`${out}/4-lighten.png`});
  const t=await through();assert.deepEqual(t.slice(0,3),['Recharge','Talk it out','Get it Done']);
 });
 await step('Bear Brain: its walk-through, with a real task opened up',async()=>{
  await p.goto(base+'/bear/brain');await p.waitForSelector('.spotlight >> text=All your tasks',{timeout:8000});
  const t=await through();assert.ok(t.includes('Move or edit')&&t.includes('Search'));assert.equal(await p.$('.sheet'),null);
 });
 await step('Each one only once for this account',async()=>{
  for(const u of ['/bear/home','/bear/moment','/bear/brain']){await p.goto(base+u);await delay(2200);assert.equal(await p.$('.spotlight'),null,u);}
 });
 await step('A second account on the same phone sees them again',async()=>{
  await fresh();await api('/api/bear/profile',{aiConsent:{on:false,at:new Date().toISOString()}},'PUT');
  await p.goto(base+'/bear/home');await p.waitForSelector('.spotlight >> text=Type it out',{timeout:8000});
  await p.goto(base+'/bear/moment');await p.waitForSelector('.spotlight >> text=Recharge',{timeout:8000});
 });
}finally{await b.close();stop();}
console.log(failed?`${failed} failed`:'all passed');process.exit(failed?1:0);
