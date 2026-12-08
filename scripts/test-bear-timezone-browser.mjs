// Real-browser check that Bear runs on the clock of the device she is using: a phone set to Perth plans in Perth time, a time she
// picks in Date & Time is reminded at that time on her clock, Settings says which zone it is, and when the device's zone changes
// while the app stays open (she flew to Auckland) Bear follows it, and the 7 pm she picked is 7 pm in Auckland. On the in-memory store. Run after npm run build:
//   node scripts/test-bear-timezone-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-timezone-results',port=3097,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
const local=(iso,tz)=>new Intl.DateTimeFormat('en-CA',{timeZone:tz,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(iso)).replace(',','');
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU'});
const p=await c.newPage();
// The device clock, set the way a phone's is (and changeable later, as when she lands somewhere else).
const cdp=await c.newCDPSession(p);await cdp.send('Emulation.setTimezoneOverride',{timezoneId:'Australia/Perth'});
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
const zone=async()=>(await api('/api/bear/profile',null,'GET')).profile.lifeRhythm.timezone;
try{
 await p.goto(base+'/bear/welcome');
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 await step('A phone set to Perth: Bear takes its time zone as soon as she opens Home',async()=>{
  await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await delay(500);
  assert.equal(await zone(),'Australia/Perth');
 });
 await step('A time she picks (7 pm, no Urgent) is when she is reminded, on her Perth clock',async()=>{
  await p.fill('#dump-text','Call the dentist');await p.click('.when-btn');await p.click('.when-item:has-text("Custom")');
  await p.waitForSelector('.when-sheet');await p.click('.when-day:not(:disabled) >> nth=3');
  await p.click('[role=switch][aria-label="Time"]');await p.fill('.when-time input','19:00');
  assert.match(await p.textContent('.when-sheet'),/Bear will remind you at 7 pm\./);
  await p.click('[aria-label=Done]');await p.click('.dump-go');await p.waitForSelector('.v2-result');
  const it=(await api('/api/bear/week',null,'GET')).items.find(x=>x.title.includes('dentist'));assert.ok(it,'saved with its date');
  const r=(await api(`/api/bear/tasks/${it.taskId}/remind`,null,'GET')).reminder;
  assert.equal(r.by,'you');assert.equal(local(r.at,'Australia/Perth'),`${it.due} 19:00`,'7 pm on her clock');
 });
 await step('Settings says which clock: Perth time, the same as this device',async()=>{
  await p.goto(base+'/bear/me');await p.waitForSelector('text=Reminder times');
  assert.match(await p.textContent('main'),/Reminder times: Perth time \(AWST\), the same as this device\./);
  await p.locator('text=Reminder times').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/1-settings-perth.png`});
 });
 await step('Her device moves to Auckland while the app stays open: Bear follows it',async()=>{
  await cdp.send('Emulation.setTimezoneOverride',{timezoneId:''});await cdp.send('Emulation.setTimezoneOverride',{timezoneId:'Pacific/Auckland'});
  assert.equal(await p.evaluate(()=>Intl.DateTimeFormat().resolvedOptions().timeZone),'Pacific/Auckland');
  await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await delay(500);
  assert.equal(await zone(),'Pacific/Auckland');
  const it=(await api('/api/bear/week',null,'GET')).items.find(x=>x.title.includes('dentist'));
  const r=(await api(`/api/bear/tasks/${it.taskId}/remind`,null,'GET')).reminder;
  assert.equal(local(r.at,'Pacific/Auckland'),`${it.due} 19:00`,'the 7 pm she picked is 7 pm on her new clock');
  await p.goto(base+'/bear/me');await p.waitForSelector('text=Reminder times');
  assert.match(await p.textContent('main'),/Reminder times: Auckland time \(NZDT\), the same as this device\./);
  await p.locator('text=Reminder times').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/2-settings-auckland.png`});
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
