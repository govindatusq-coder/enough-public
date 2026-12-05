import {spawn} from 'node:child_process';import {createRequire} from 'node:module';
const {chromium}=createRequire(process.cwd()+'/package.json')('playwright');
const port=3092,base='http://127.0.0.1:'+port;const out=process.argv[2];
const server=spawn(process.execPath,['node_modules/next/dist/bin/next','start','--hostname','localhost','--port',String(port)],{env:{...process.env,BEAR_DEV_STORE:'memory',BEAR_DEV_NAME:'Sarah',NEXT_TELEMETRY_DISABLED:'1',ANTHROPIC_API_KEY:''},stdio:'ignore'});
const delay=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<60;i++){try{if((await fetch(base+'/bear/welcome')).ok)break;}catch{}await delay(1000);}
const b=await chromium.launch();const p=await (await b.newContext({viewport:{width:390,height:844},deviceScaleFactor:2,isMobile:true,hasTouch:true})).newPage();
await p.goto(base+'/bear/welcome');await p.evaluate(()=>{try{localStorage.setItem('bear-intro-seen','1');}catch{}});
await p.goto(base+'/bear/onboarding');await p.click('button:has-text("Let’s start")');
for(let i=0;i<7;i++){await p.waitForSelector('.ob-top .ob-skip');await p.click('.ob-top .ob-skip');await delay(250);}
await p.waitForSelector('h1:has-text("What does your work look like?")');await p.click('.ob-top .ob-skip');
await p.waitForSelector('h1:has-text("Who do you look after?")');await p.click('.ob-opt:has-text("Children")');await p.click('.ob-opt:has-text("Pets")');await delay(300);
await p.screenshot({path:out,fullPage:true});await b.close();server.kill();
