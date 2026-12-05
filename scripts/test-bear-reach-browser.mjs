// Real-browser check of how Bear reaches her and brings finished work: reminders on by default, the weekly-note settings, the
// "Your week" card the note opens, a reminder opening straight to what Bear prepared, and the nudge for someone who hasn't
// replied. On the in-memory store. Run after npm run build:
//   node scripts/test-bear-reach-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-reach-results',port=3097,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
// A date a few days ahead, in words Bear reads ("9 December 2026"), in Sydney time.
const ahead=n=>new Date(Date.now()+n*864e5).toLocaleDateString('en-AU',{day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Sydney'});
const b=await chromium.launch();
async function phone(){const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 const p=await c.newPage();await p.goto(base+'/bear/welcome');
 const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
 await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 return {c,p,api};}
async function until(fn,what,ms=15000){const end=Date.now()+ms;let last;while(Date.now()<end){last=await fn();if(last)return last;await delay(400);}throw new Error('timed out: '+what);}
async function added(api,text,word){await api('/api/bear/board/dump',{text});
 return until(async()=>(await api('/api/bear/week',null,'GET')).items.find(i=>i.title.includes(word)),'the task shows in the week');}
try{
 await step('Reminders are on by default for anything with a due date',async()=>{
  const {c,api}=await phone();const item=await added(api,`Return the excursion form by ${ahead(6)}`,'excursion');
  await api('/api/bear/home',null,'GET');   // opening Bear does the background work
  const r=await until(async()=>{const v=(await api(`/api/bear/tasks/${item.taskId}/remind`,null,'GET')).reminder;return v?.on?v:null;},'reminder switched on');
  assert.equal(r.by,'bear');assert.ok(r.when,'with a time she can see');await c.close();
 });
 await step('Me → Reminders: the weekly note’s day and time, busy days, and reminders by default are hers to choose',async()=>{
  const {c,p,api}=await phone();await p.goto(base+'/bear/me');await p.waitForSelector('.brief-settings');
  assert.match(await p.textContent('.brief-settings'),/A note about your week/);assert.match(await p.textContent('.brief-settings'),/Never more than two a day/);
  await p.selectOption('.brief-when select >> nth=0','1');await p.selectOption('.brief-when select >> nth=1',String(7*60+30));
  await until(async()=>{const pr=(await api('/api/bear/profile',null,'GET')).profile;return pr.brief?.weekday===1&&pr.brief?.minute===450;},'saved Monday 7:30 am');
  await p.locator('.brief-settings').scrollIntoViewIfNeeded();await p.screenshot({path:`${out}/1-settings.png`});
  await p.click('.brief-row:has-text("Remind me about anything") input');
  await until(async()=>(await api('/api/bear/profile',null,'GET')).profile.remindDefault===false,'default off saved');await c.close();
 });
 await step('The weekly note opens "Your week": what’s coming up, and what Bear has ready',async()=>{
  const {c,p,api}=await phone();await added(api,`Pay the swimming fees by ${ahead(2)}`,'swimming');await added(api,`Book the vet by ${ahead(5)}`,'vet');
  await p.goto(base+'/bear/brain?week=1');await p.waitForSelector('.week-card >> text=Your week');
  const t=await p.textContent('.week-card');assert.match(t,/swimming fees/i);assert.match(t,/vet/i);
  await p.screenshot({path:`${out}/2-week.png`});await c.close();
 });
 await step('Bear gets what’s due soon ready in the background; the reminder opens straight to the last step',async()=>{
  const {c,p,api}=await phone();const item=await added(api,`Pay the swimming fees by ${ahead(2)}`,'swimming');
  await api('/api/bear/home',null,'GET');
  await until(async()=>(await api(`/api/bear/rre/${item.taskId}`,null,'GET')).prepared,'prepared without her asking');
  await p.goto(`${base}/bear/brain/${item.taskId}?ready=1`);await p.waitForSelector('#prepared >> text=Ready for you: Pay');
  assert.doesNotMatch(p.url(),/ready=1/);await delay(600);await p.screenshot({path:`${out}/3-ready.png`});await c.close();
 });
 await step('A reminder for something not prepared yet: Bear prepares it as she opens it',async()=>{
  const {c,p,api}=await phone();await api('/api/bear/profile',{remindDefault:false},'PUT');
  const {taskId:id}=await added(api,`Pay the council rates by ${ahead(6)}`,'council');await api('/api/bear/home',null,'GET');await delay(1500);
  assert.equal((await api(`/api/bear/rre/${id}`,null,'GET')).prepared,null,'not prepared yet (due later)');
  await p.goto(`${base}/bear/brain/${id}?remind=1`);await p.waitForSelector('#prepared >> text=Ready for you');
  await c.close();
 });
 await step('No reply yet: the nudge is drafted for her to send from her own phone',async()=>{
  const {c,p,api}=await phone();const item=await added(api,`Hear back from the plumber about the quote by ${ahead(4)}`,'plumber');
  await p.goto(`${base}/bear/brain/${item.taskId}?chase=1`);await p.waitForSelector('.checkin-card >> text=A quick nudge');
  const t=await p.textContent('.checkin-card');assert.match(t,/Hi, just following up about the quote\./);assert.match(t,/Bear doesn’t send it for you/);
  assert.match(await p.getAttribute('.checkin-card a:has-text("Open in Messages")','href'),/^sms:/);
  await p.screenshot({path:`${out}/4-nudge.png`});
  await p.click('.checkin-card >> text=Not yet');await p.waitForSelector('text=Bear will ask again in a few days');await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
