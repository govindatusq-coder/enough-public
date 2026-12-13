// Real-browser check (in-memory store, no AI): "Bear, help me with this" asks a few questions first, then does real work from
// the answers. Email Rajib → questions → a written email to check; dinners → five dinners → the week and an honest line about
// ingredients (AI off). Run after npm run build:  node scripts/test-bear-help-brief-browser.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-help-brief-results',port=3098,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sam',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore',detached:true});
const stop=()=>{try{process.kill(-server.pid,'SIGTERM');}catch{server.kill();}};
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
let failed=0;const step=async(name,fn)=>{try{await fn();console.log('ok -',name);}catch(e){failed++;console.log('FAIL -',name,String(e.message).split('\n')[0]);await p.screenshot({path:`${out}/fail-${failed}.png`,fullPage:true}).catch(()=>null);}};
const b=await chromium.launch();
const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Brisbane'});
await c.addInitScript(()=>{try{localStorage.setItem('bear-reminders-later',String(Date.now()));}catch{}});
const p=await c.newPage();await p.goto(base+'/bear/welcome');
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);
await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString(),aiConsent:{on:false,at:new Date().toISOString()}},'PUT').catch(()=>null);
const idOf=async text=>{const r=await api('/api/bear/board/dump',{text});return (r.added[0]||r.routed?.groups?.[0]?.added?.[0]).id;};
try{
 const rajib=await idOf('Email Rajib about the health regulation matters');
 await step('Email Rajib: Bear asks first, then writes the email from the answers',async()=>{
  await p.goto(`${base}/bear/brain/${rajib}?give=1`);await p.waitForSelector('.help-brief');
  const txt=await p.textContent('.help-brief');assert.match(txt,/health regulation matters/);assert.match(txt,/earlier emails or letters with Rajib/);assert.match(txt,/What do you need from Rajib\?/);
  assert.ok(await p.isDisabled('.help-brief button:has-text("Go")'),'Go waits for the needed answers');
  await p.screenshot({path:`${out}/1-email-questions.png`});
  await p.fill('#brief-topic','Which permits we need before the March inspection');await p.click('.help-brief button:has-text("A reply or answer")');
  await p.click('.help-brief button:has-text("Go")');await p.waitForSelector('#prepared .v2-draft');
  const prep=await p.textContent('#prepared');assert.match(prep,/An email to Rajib/);assert.match(prep,/Hi Rajib/);assert.match(prep,/March inspection/);assert.doesNotMatch(prep,/\[[^\]]+\]/);
  await p.screenshot({path:`${out}/2-email-written.png`,fullPage:true});
 });
 const meals=await idOf('Plan this week’s dinners');
 await step('Dinners: five dinners, how many, specials? Then the week, honestly without AI',async()=>{
  await p.goto(`${base}/bear/brain/${meals}`);await p.click('button:has-text("Bear, help me with this"), button:has-text("Give it to Bear")');await p.waitForSelector('.help-brief');
  assert.equal(await p.locator('.help-brief .help-list input').count(),5);
  for(const [i,v] of ['Spag bol','Chicken curry','Tacos','Fish and chips','Stir fry'].entries())await p.fill(`#brief-dinners-${i}`,v);
  await p.click('.help-brief button:has-text("4")');await p.click('.help-brief button:has-text("No thanks")');
  await p.screenshot({path:`${out}/3-meal-questions.png`,fullPage:true});
  await p.click('.help-brief button:has-text("Go")');await p.waitForSelector('#prepared');
  const prep=await p.textContent('#prepared');assert.match(prep,/Monday: Spag bol/);assert.match(prep,/Friday: Stir fry/);assert.match(prep,/couldn’t list the ingredients/);
  assert.doesNotMatch(prep,/\$\d/,'no prices made up');
  await p.screenshot({path:`${out}/4-meal-week.png`,fullPage:true});
 });
}finally{await b.close();stop();}
console.log(failed?`${failed} failed`:'all passed');process.exit(failed?1:0);
