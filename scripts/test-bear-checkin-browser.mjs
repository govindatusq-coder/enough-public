// Real-browser check of "Done it?": Bear Brain's "Done any of these?", the task page opened from the phone's "Done ✓" and from
// its "Did you get to it?" check-in. On the in-memory store. Run after npm run build:
//   node scripts/test-bear-checkin-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-checkin-results',port=3098,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);}};
// A date a few days ago, in words Bear reads ("2 December 2026"), in Sydney time.
const ago=n=>new Date(Date.now()-n*864e5).toLocaleDateString('en-AU',{day:'numeric',month:'long',year:'numeric',timeZone:'Australia/Sydney'});
const b=await chromium.launch();
async function phone(){const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});
 const p=await c.newPage();await p.goto(base+'/bear/welcome');
 const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
 await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
 await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');
 return {c,p,api};}
async function overdue(api,title){await api('/api/bear/board/dump',{text:`${title} by ${ago(2)}`});const r=await api('/api/bear/checkin',null,'GET');const c=r.items.find(i=>i.title.startsWith(title.split(' ')[0]));assert.ok(c,'Bear thinks it may be done: '+JSON.stringify(r));return c;}
try{
 await step('Bear Brain: "Done any of these?" shows what was due; one tap ticks it off, with Undo',async()=>{
  const {c,p,api}=await phone();const item=await overdue(api,'Pay the swimming fees');
  await p.goto(base+'/bear/brain');await p.waitForSelector('.done-card >> text=Done any of these?');
  assert.match(await p.textContent('.done-card'),/Pay the swimming fees/);assert.match(await p.textContent('.done-card'),/It was due/);
  await p.screenshot({path:`${out}/1-done-card.png`});
  await p.click(`.done-card button[aria-label="Done: ${item.title}"]`);await p.waitForSelector('.undo-toast >> text=Ticked off');
  assert.equal(!!await p.$('.done-card'),false,'nothing left to ask about');
  assert.equal((await api(`/api/bear/rre/${item.taskId}`,null,'GET')).taskStatus,'done');
  await p.click('.undo-toast button:has-text("Undo")');await p.waitForFunction(async id=>(await (await fetch('/api/bear/rre/'+id)).json()).taskStatus==='open',item.taskId);
  await c.close();
 });
 await step('Bear Brain: "Not yet" puts it away for now and nothing is ticked off',async()=>{
  const {c,p,api}=await phone();const item=await overdue(api,'Return the library books');
  await p.goto(base+'/bear/brain');await p.waitForSelector('.done-card');await p.click('.done-card .done-later');
  await p.waitForSelector('.done-card',{state:'detached'});
  await p.reload();await delay(1500);assert.equal(!!await p.$('.done-card'),false,'still away after a reload');
  assert.equal((await api(`/api/bear/rre/${item.taskId}`,null,'GET')).taskStatus,'open');await c.close();
 });
 await step('From the phone\'s "Done ✓": the task opens already ticked off, with Undo',async()=>{
  const {c,p,api}=await phone();const item=await overdue(api,'Book the vet');
  await p.goto(`${base}/bear/brain/${item.taskId}?done=1`);await p.waitForSelector('text=Ticked off. That’s one less thing to carry.');
  assert.ok(await p.$('.crossed-off'));assert.doesNotMatch(p.url(),/done=1/,'a reload won’t tick it again');
  await p.screenshot({path:`${out}/2-done-from-phone.png`});
  await p.click('.checkin-done button:has-text("Undo")');await p.waitForSelector('.checkin-done',{state:'detached'});
  assert.equal((await api(`/api/bear/rre/${item.taskId}`,null,'GET')).taskStatus,'open');await c.close();
 });
 await step('From the phone\'s "Did you get to it?": asks, Yes ticks it off; Not yet and Move the date are there',async()=>{
  const {c,p,api}=await phone();const item=await overdue(api,'Drop off the permission form');
  await p.goto(`${base}/bear/brain/${item.taskId}?checkin=1`);await p.waitForSelector('.checkin-card >> text=Did you get to it?');
  assert.ok(await p.$('.checkin-card >> text=Not yet'));assert.ok(await p.$('.checkin-card >> text=Move the date'));
  await p.screenshot({path:`${out}/3-checkin.png`});
  await p.click('.checkin-card >> text=Yes, tick it off ✓');await p.waitForSelector('text=Ticked off. That’s one less thing to carry.');
  assert.equal((await api(`/api/bear/rre/${item.taskId}`,null,'GET')).taskStatus,'done');await c.close();
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
