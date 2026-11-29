// Real-browser check of Drop Bear's list routing, including persistence after reloading. Run after npm run build:
//   node scripts/test-bear-lists.mjs [screenshot dir]
import {spawn} from 'node:child_process';import {mkdirSync} from 'node:fs';import {createRequire} from 'node:module';import assert from 'node:assert/strict';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const out=process.argv[2]||'.bear-lists-results',port=3097,base='http://127.0.0.1:'+port;
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1'},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));
for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
mkdirSync(out,{recursive:true});
const b=await chromium.launch();const c=await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true,locale:'en-AU',timezoneId:'Australia/Sydney'});const p=await c.newPage();
const api=(path,body,method='POST')=>p.evaluate(async([path,body,method])=>{const r=await fetch(path,{method,headers:{'content-type':'application/json'},body:body?JSON.stringify(body):undefined});return r.json();},[path,body,method]);
const ok=[];const step=async(name,fn)=>{try{await fn();ok.push('ok - '+name);console.log('ok -',name);}catch(e){console.log('FAIL -',name,e.message);}};
const reset=async lists=>{await api('/api/bear/me/data',{confirm:'DELETE'},'DELETE').catch(()=>null);await api('/api/bear/profile',{onboardingComplete:true,tourSeenAt:new Date().toISOString()},'PUT');await api('/api/bear/board/lists',{lists},'PUT');};
const drop=async text=>{await p.goto(base+'/bear/home');await p.waitForSelector('#dump-text');await p.fill('#dump-text',text);await p.click('.dump-go');await p.waitForSelector('.v2-result',{timeout:20000});await delay(300);return (await p.textContent('.v2-result')).replace(/\s+/g,' ');};
const brainList=async title=>{const br=await api('/api/bear/rre/brain',null,'GET');const cat=br.categories.find(x=>x.title===title);return cat?cat.items.map(i=>i.title).sort():null;};
try{
 await p.goto(base+'/bear/welcome');
 const onboard=[{id:'night',title:'Night Time',icon:'🌙'},{id:'time',title:'When I Have Time',icon:'✨'}];
 await step('Milk, eggs, bread → Created Groceries · 3 items, opens straight to it, still there after reloading',async()=>{
  await reset(onboard);const t=await drop('Milk, eggs, bread.');assert.match(t,/Created Groceries · 3 items/);await p.screenshot({path:`${out}/1-created.png`});
  await p.click('.routed a:has-text("Groceries")');await p.waitForURL(/open=/);await p.waitForSelector('.v2-cat[aria-expanded], .v2-cat');await delay(600);
  await p.screenshot({path:`${out}/2-opened.png`});
  await p.reload();await p.waitForSelector('.v2-cat');assert.deepEqual(await brainList('Groceries'),['Bread','Eggs','Milk']);assert.deepEqual(await brainList('When I Have Time'),[]);
 });
 await step('Oh, and bananas → Added 1 item to Groceries',async()=>{const t=await drop('Oh, and bananas.');assert.match(t,/Added 1 item to Groceries/);assert.deepEqual(await brainList('Groceries'),['Bananas','Bread','Eggs','Milk']);});
 await step('Undo puts them back in My Brain Dump and removes the list it started',async()=>{
  const t=await drop('Hat and torch for Leo’s camp');assert.match(t,/Created Leo’s camp · 2 items/);await p.click('.routed-undo');await p.waitForSelector('text=Undone.');
  assert.equal(await brainList('Leo’s camp'),null);const all=(await api('/api/bear/board',null,'GET')).board;assert.ok(all.inbox.some(x=>x.title==='Hat')&&all.inbox.some(x=>x.title==='Torch'));
 });
 await step('Woolies keeps its name; mixed dump shows both outcomes; dentist in Phone Calls',async()=>{
  await reset([...onboard,{id:'calls',title:'Phone Calls',icon:'📞'},{id:'new',title:'Woolies',icon:'🛒'}]);
  const t=await drop('Milk, eggs, bread. Also ring the dentist.');assert.match(t,/Added 3 items to Woolies/);assert.match(t,/one other thing/);await p.screenshot({path:`${out}/3-woolies.png`});
  assert.deepEqual(await brainList('Woolies'),['Bread','Eggs','Milk']);assert.equal(await brainList('Groceries'),null);assert.ok((await brainList('Phone Calls')).some(x=>/dentist/i.test(x)));
 });
 await step('Woolies and Costco both fit → a choice; picking Costco files them',async()=>{
  await reset([...onboard,{id:'new',title:'Woolies',icon:'🛒'},{id:'new',title:'Costco',icon:'🛒'}]);
  const t=await drop('Milk and bread.');assert.match(t,/which list\?/);await p.screenshot({path:`${out}/4-choice.png`});
  await p.click('.routed-chips button:has-text("Costco")');await p.waitForSelector('text=Added 2 items to Costco');assert.deepEqual(await brainList('Costco'),['Bread','Milk']);assert.equal(await brainList('Groceries'),null);
 });
 await step('Friday’s concert, with Ring Mum also in Phone Calls; reload keeps it',async()=>{
  await reset([...onboard,{id:'calls',title:'Phone Calls',icon:'📞'}]);
  const t=await drop("For Friday's concert, borrow black shoes, buy ribbon and ring Mum.");assert.match(t,/Created Friday's concert · 3 items/);
  await p.reload();assert.deepEqual(await brainList("Friday's concert"),['Borrow black shoes','Buy ribbon','Ring Mum']);assert.ok((await brainList('Phone Calls')).includes('Ring Mum'));
 });
 await step('“Groceries” on its own starts Groceries with the shop in it; “milk eggs bread” without commas joins it; nothing in Night Time',async()=>{
  await reset(onboard);const t=await drop('Groceries');assert.match(t,/Created Groceries · 1 item/);
  const u=await drop('milk eggs bread');assert.match(u,/Added 3 items to Groceries/);await p.screenshot({path:`${out}/6-groceries.png`});
  assert.deepEqual(await brainList('Groceries'),['Bread','Do the grocery shop','Eggs','Milk']);assert.deepEqual(await brainList('Night Time'),[]);
 });
 await step('the chat screen routes the same way',async()=>{
  await reset(onboard);await p.goto(base+'/bear/capture');await p.waitForSelector('#qc-text');await p.fill('#qc-text','Milk, eggs, bread.');await p.press('#qc-text','Enter');
  await p.waitForSelector('.routed-line:has-text("Created Groceries")',{timeout:20000});await p.screenshot({path:`${out}/5-chat.png`});assert.deepEqual(await brainList('Groceries'),['Bread','Eggs','Milk']);
 });
}finally{await b.close();server.kill();}
