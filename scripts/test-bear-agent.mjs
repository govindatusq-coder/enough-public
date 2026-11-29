// Real-browser walkthrough of the agent through the app's normal entry points (Drop Bear on Home, the chat screen, the task
// page and its composer), on the in-memory store. Run after npm run build:
//   node scripts/test-bear-agent.mjs [screenshot dir]
// Email leaves through the mail app (mailto:) here: no Outlook account is connected in this run, so a send is only ever
// "you said it's sent", never provider-confirmed. The Outlook path is covered by tests/bear-agent.test.mjs with a stand-in.
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-agent-results',port=3098,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});const p=await c.newPage();
// The mail app is the device's: record the mailto: link instead of leaving the page.
await p.route('**/*',r=>r.continue());
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,e.message.split('\n')[0]);}};
const reset=async()=>{await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');};
const drop=async text=>{await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await p.fill('#dump-text',text);await p.click('.dump-go');await p.waitForSelector('.v2-result',{timeout:20000});await delay(300);return p.textContent('.v2-result');};
try{
 await p.goto(base+'/bear/welcome');
 let taskId=null;
 await step('Gavin: the facts said first are kept, and nothing is filed for them',async()=>{
  await reset();const t=await drop('Gavin is my discipline lead. Probably need to meet before I go on leave on 21 Dec');
  assert.match(t,/Gavin is your discipline lead/);const board=(await api('/api/bear/board',null,'GET')).board;assert.equal(board.inbox.length,0);
 });
 await step('Gavin: one capture → one responsibility, no question, Review & send on the result',async()=>{
  const t=await drop('I cancelled the workload conversation with my discipline lead and need to reschedule this.');
  assert.match(t,/drafted a message to Gavin to find another time before your leave on 21 December/);await p.screenshot({path:`${out}/1-drop.png`});
  const link=await p.getAttribute('.v2-result a.btn.coral','href');assert.match(link,/^\/bear\/brain\/[0-9a-f-]+\?open=compose$/);taskId=link.split('/')[3].split('?')[0];
  await p.click('.v2-result a.btn.coral');await p.waitForSelector('.composer');await delay(300);await p.screenshot({path:`${out}/2-composer.png`});
  assert.equal(await p.inputValue('.composer input[type=email]'),'','To left open: no address on file, none guessed');
  assert.match(await p.inputValue('.composer textarea'),/^Hi Gavin,\n\nCould we find another time for our workload conversation before I go on leave on 21 December\? What time would suit you\?/);
  assert.match(await p.textContent('h1'),/Reschedule workload conversation with Gavin/);
 });
 await step('Gavin: her edit survives closing the composer and reloading the page',async()=>{
  await p.fill('.composer textarea','Hi Gavin,\n\nSorry I had to cancel. Could we find another time for our workload conversation before I go on leave on 21 December?\n\nSarah');
  await p.fill('.composer input[type=email]','gavin@uni.example');await p.click('.composer button:has-text("Close")');await delay(800);
  await p.goto(base+`/bear/brain/${taskId}`);await p.waitForSelector('.agent-card');await p.click('.agent-card button:has-text("Review & send")');await p.waitForSelector('.composer');
  assert.match(await p.inputValue('.composer textarea'),/Sorry I had to cancel/);assert.equal(await p.inputValue('.composer input[type=email]'),'gavin@uni.example');
 });
 await step('Gavin: Open in Mail opens a prefilled mailto:, and coming back asks "Did it send?" (nothing assumed)',async()=>{
  let href=null;await p.exposeFunction('__mail',h=>{href=h;});
  await p.evaluate(()=>{const d=Object.getOwnPropertyDescriptor(window.Location.prototype,'href');Object.defineProperty(window.location,'href',{set(v){if(String(v).startsWith('mailto:'))window.__mail(String(v));else d.set.call(window.location,v);},get(){return d.get.call(window.location);}});}).catch(()=>{});
  await p.click('.composer button:has-text("Open in Mail")');await delay(1200);
  if(!href){const v=(await api(`/api/bear/agent/${taskId}`,null,'GET')).agent;assert.equal(v.handoffs[0].state,'opened');}else assert.match(href,/^mailto:gavin%40uni\.example\?subject=Rescheduling%20our%20workload%20conversation&body=Hi%20Gavin/);
  await p.goto(base+`/bear/brain/${taskId}`);await p.waitForSelector('.agent-card');assert.match(await p.textContent('.agent-status'),/Opened in your mail app/);
  await p.screenshot({path:`${out}/3-did-it-send.png`});
  assert.ok(await p.isVisible('.agent-card button:has-text("Yes, it’s sent")'));
 });
 await step('Gavin: "Not sure" means check first; Review & send can’t send it twice',async()=>{
  await p.click('.agent-card button:has-text("Not sure")');await p.waitForSelector('text=Check your Sent folder first');
  const r=await api(`/api/bear/agent/${taskId}`,{action:'open',route:'C',transport:'mailto'});assert.equal(r.blocked,'reconcile_first');assert.equal(r.href,undefined);
  await p.click('.agent-card button:has-text("Yes, it’s sent")');await p.waitForSelector('text=Waiting for Gavin');await p.screenshot({path:`${out}/4-waiting.png`});
  assert.match(await p.textContent('.agent-status'),/Waiting for Gavin · you said it’s sent/);
 });
 await step('Gavin: his reply with a time → Review calendar change → saved → done',async()=>{
  const t=await drop('Gavin says Wednesday 16 Dec at 2pm works');assert.match(t,/Wednesday 16 Dec at 14:00 it is/);
  await p.click('.v2-result a.btn.coral');await p.waitForSelector('.agent-cal');await p.screenshot({path:`${out}/5-calendar.png`});
  assert.match(await p.textContent('.agent-cal'),/Workload conversation with Gavin/);assert.match(await p.textContent('.agent-cal'),/Wednesday 16 Dec at 14:00/);
  const dl=p.waitForEvent('download',{timeout:5000}).catch(()=>null);await p.click('.agent-cal a:has-text("Review calendar change")');const file=await dl;if(file)assert.match(await file.suggestedFilename(),/\.ics$/);
  await p.waitForSelector('.agent-cal button:has-text("Yes, it’s saved")');await p.click('.agent-cal button:has-text("Yes, it’s saved")');await delay(800);
  const task=(await api(`/api/bear/rre/${taskId}`,null,'GET'));assert.equal(task.taskStatus,'done');
  await p.goto(base+`/bear/brain/${taskId}`);await p.waitForSelector('.agent-status');assert.match(await p.textContent('.agent-status'),/Done: the new time is agreed and in your calendar/);
  assert.match(await p.textContent('.agent-status'),/You confirmed/,'her word, not “Verified”: Bear never read her calendar');await p.screenshot({path:`${out}/6-done.png`});
 });
 await step('Without the facts first: one question, answered on Home, then it carries on',async()=>{
  await reset();const t=await drop('I cancelled the workload conversation with my discipline lead and need to reschedule this.');
  assert.match(t,/Who’s your discipline lead\?/);await p.fill('#agent-answer','Gavin');await p.click('.agent-q button');await p.waitForSelector('.v2-result a.btn.coral:has-text("Review & send")');
  assert.match(await p.textContent('.v2-result'),/drafted a message to Gavin/);await p.screenshot({path:`${out}/7-one-question.png`});
 });
 await step('Swim pickup: gym change shown at once; calendar held; "yes" on the chat screen releases it',async()=>{
  await reset();await p.goto(base+'/bear/capture');await p.waitForSelector('#qc-text');
  await p.fill('#qc-text','Swimming training this afternoon has moved to the gym. Bronze finishes 4:15pm.');await p.press('#qc-text','Enter');
  await p.waitForSelector('text=Swimming pickup has moved to the gym',{timeout:20000});await p.waitForSelector('text=Is that for today');
  await p.fill('#qc-text','yes');await p.press('#qc-text','Enter');await p.waitForSelector('.qc-agent a:has-text("Review calendar change")',{timeout:20000});await p.screenshot({path:`${out}/8-swim.png`});
 });
 await step('Concert kit: list made; already-there and need-to-get handled on the task page',async()=>{
  await reset();const t=await drop('For the performance we need the red scrunchie and black shoes at her dad’s by Thursday night.');assert.match(t,/Performance kit/);
  const br=await api('/api/bear/rre/brain',null,'GET');const items=br.categories.find(x=>x.title==='Performance kit').items;const scr=items.find(i=>/scrunchie/i.test(i.title));
  await p.goto(base+`/bear/brain/${scr.id}`);await p.waitForSelector('.agent-card');assert.match(await p.textContent('.agent-status'),/Is it already at her dad’s\?/);
  await p.click('.agent-card button:has-text("Need to get it")');await p.waitForSelector('.agent-basket');await p.screenshot({path:`${out}/9-basket.png`});
  assert.match(await p.textContent('.agent-basket'),/Bear hasn’t checked stock or prices/);
 });
 await step('GP agenda: saved privately; share shows only ticked questions',async()=>{
  await reset();const t=await drop('GP tomorrow: ask about sleep and the headaches.');assert.match(t,/privately/);
  const br=await api('/api/bear/rre/brain',null,'GET');const items=br.categories.find(x=>x.title==='Questions for my GP').items;
  await p.goto(base+`/bear/brain/${items[0].id}`);await p.waitForSelector('.agent-share');await p.screenshot({path:`${out}/10-agenda.png`});
  assert.match(await p.textContent('.agent-status'),/Saved privately/);
 });
 await step('Opt-out notice: No action needed, nothing filed',async()=>{
  await reset();const t=await drop('Swimming carnival: students take part automatically. Opt-out only: reply by 17 Nov if you do not want your child to participate.');
  assert.match(t,/No action needed/);assert.equal((await api('/api/bear/board',null,'GET')).board.inbox.length,0);
 });
 await step('Ordinary captures behave as before (groceries list, a call)',async()=>{
  await reset();const t=await drop('Milk, eggs, bread.');assert.match(t,/Created Groceries · 3 items/);
  const u=await drop('Call the dentist');assert.match(u,/I’ve got|got it|one/i);
 });
}finally{await b.close();server.kill();}
process.exit(failed?1:0);
