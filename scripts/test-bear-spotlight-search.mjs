// Real-browser check (in-memory store) of the first-time spotlight on Lighten Load → Get it Done, and Bear Brain search by
// keyword and due date across current and completed tasks. Run after npm run build:
//   node scripts/test-bear-spotlight-search.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-spotlight-search-results',port=3093,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
await c.addInitScript(()=>{try{localStorage.setItem('bear-test-spotlight','1');localStorage.setItem('bear-reminders-later',String(Date.now()));}catch{}});
const p=await c.newPage();await p.goto(base+'/bear/welcome');
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
try{
 await step('First time on Get it Done: a spotlight explains the time question, the calendar, Share Bear and What can I do here?',async()=>{
  await p.goto(base+'/bear/moment');await p.click('text=Get it Done');await p.waitForSelector('.spotlight >> text=1 of 4');
  assert.match(await p.textContent('.spotlight'),/How much time have you got\?/);assert.match(await p.textContent('.spotlight'),/only suggests something you can finish/);
  await p.screenshot({path:`${out}/1-spot-time.png`});
  const titles=[];for(let i=0;i<3;i++){await p.click('.spotlight button:has-text("Next")');await delay(250);titles.push(await p.textContent('.spotlight .coach-title'));}
  assert.deepEqual(titles,['See what’s coming up','Share a task','What can I do here?']);await p.screenshot({path:`${out}/2-spot-here.png`});
  await p.click('.spotlight button:has-text("Got it")');await p.waitForSelector('.spotlight',{state:'detached'});
  // Lighten Load reopens where she left it (the time question): the spotlight doesn't come back.
  await p.goto(base+'/bear/moment');await p.waitForSelector('.gm-time');await delay(900);assert.equal(await p.$('.spotlight'),null,'shown only the first time');
  await p.click('.gm-time:has-text("5 min")');await delay(500);assert.equal(await p.$('.spotlight'),null);
 });
 await step('Bear Brain search: keyword finds current tasks; Completed finds done ones; due-date filters narrow it',async()=>{
  await api('/api/bear/board/dump',{text:'Renew Ava’s passport by 20 December'});await api('/api/bear/board/dump',{text:'Book the dentist by 18 December'});
  await api('/api/bear/board/dump',{text:'Return the library books by 22 December'});
  const bd=(await api('/api/bear/board',null,'GET')).board;const all=[...bd.inbox,...Object.values(bd.byList).flat()];const dentist=all.find(t=>/dentist/i.test(t.title));
  await api(`/api/bear/tasks/${dentist.id}/complete`,{method:null});
  await p.goto(base+'/bear/brain');await p.click('button[aria-label="Search"]');await p.waitForSelector('.brain-search');
  await p.fill('.brain-search input[aria-label="Search words"]','passport');await p.waitForSelector('.brain-search >> text=1 match');
  assert.match(await p.textContent('.brain-search .v2-plist'),/Renew Ava’s passport/);await p.screenshot({path:`${out}/3-search-word.png`});
  await p.fill('.brain-search input[aria-label="Search words"]','dentist');await p.waitForSelector('.brain-search >> text=Nothing matches that.');
  await p.click('.brain-search button:has-text("Completed")');await p.waitForSelector('.brain-search .crossed-off:has-text("Book the dentist")');
  assert.match(await p.textContent('.brain-search .v2-plist'),/Done /);await p.screenshot({path:`${out}/4-search-completed.png`});
  await p.fill('.brain-search input[aria-label="Search words"]','');await p.click('.brain-search button:has-text("Current")');
  await p.selectOption('.brain-search select','range');await p.fill('.brain-search input[type=date] >> nth=0','2026-12-19');await p.fill('.brain-search input[type=date] >> nth=1','2026-12-21');
  await p.waitForFunction(()=>/1 match/.test(document.querySelector('.brain-search')?.textContent||'')&&/passport/.test(document.querySelector('.brain-search .v2-plist')?.textContent||''),null,{timeout:10000})
   .catch(async e=>{console.log('  SEARCH STATE:',(await p.textContent('.brain-search')).slice(0,400));throw e;});
  await p.click('.brain-search .v2-prow');await p.waitForURL(/\/bear\/brain\/[0-9a-f-]+$/);await p.screenshot({path:`${out}/5-opened.png`});
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
