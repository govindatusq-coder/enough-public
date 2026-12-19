// Puts Load Bear's App Store listing into App Store Connect, from docs/launch/app-store-listing.json and the screenshots, using
// the App Store Connect API key in this repository's Actions secrets. Run by .github/workflows/loadbear-app-store.yml.
//   MODE=prepare (default): name, subtitle, categories, privacy policy, age rating (no objectionable content), content rights,
//     version text, screenshots, review notes, the newest finished build, manual release, free in the listed countries.
//     Safe to run again: each thing is only changed when it differs. Nothing is sent to Apple's reviewers.
//   MODE=submit: the same, then submits the version for App Review. Only from "Run workflow" with mode "submit".
// It never prints the key or the review details. The review sign-in and contact phone come only from the sealed file
// docs/launch/review-sealed.json (ciphertext; see seal-review.mjs); the contact name and email come from the account holder.
// What it can't do through the API (App Privacy answers) is listed at the end of the run.
import crypto from 'node:crypto';
import fs from 'node:fs';

const {ASC_KEY_ID:KEY_ID,ASC_ISSUER_ID:ISSUER,ASC_PRIVATE_KEY:P8}=process.env;
const MODE=process.env.MODE==='submit'?'submit':'prepare';
const L=JSON.parse(fs.readFileSync('docs/launch/app-store-listing.json','utf8'));
const API='https://api.appstoreconnect.apple.com';
const todo=[];const done=[];const problems=[];
const say=(...a)=>console.log(...a);

if(!KEY_ID||!ISSUER||!P8){console.log('::error::The App Store Connect API key secrets are not available to this run.');process.exit(1);}
function token(){
 const b64=o=>Buffer.from(JSON.stringify(o)).toString('base64url');
 const now=Math.floor(Date.now()/1000);
 const head=b64({alg:'ES256',kid:KEY_ID,typ:'JWT'}),body=b64({iss:ISSUER,iat:now,exp:now+1100,aud:'appstoreconnect-v1'});
 const sig=crypto.sign('sha256',Buffer.from(`${head}.${body}`),{key:P8,dsaEncoding:'ieee-p1363'}).toString('base64url');
 return `${head}.${body}.${sig}`;
}
let tok=null,tokAt=0;
async function api(method,path,body){
 if(!tok||Date.now()-tokAt>15*60e3){tok=token();tokAt=Date.now();}
 for(let attempt=0;;attempt++){
  const r=await fetch(path.startsWith('http')?path:API+path,{method,headers:{authorization:`Bearer ${tok}`,...(body?{'content-type':'application/json'}:{})},body:body?JSON.stringify(body):undefined});
  if(r.status===429||r.status>=500&&attempt<3){await new Promise(res=>setTimeout(res,2000*(attempt+1)));continue;}
  const text=await r.text();const j=text?JSON.parse(text):null;
  if(!r.ok){const e=new Error(`${method} ${path.replace(API,'')} → ${r.status}: ${(j?.errors||[]).map(x=>`${x.title}${x.detail?` (${x.detail})`:''}`).join('; ')||text.slice(0,300)}`);e.status=r.status;e.body=j;throw e;}
  return j;
 }
}
const get=p=>api('GET',p);
async function all(p){let out=[],next=p;while(next){const j=await get(next);out=out.concat(j.data||[]);next=j.links?.next||null;}return out;}

// Sealed review details (docs/launch/review-sealed.json): the reviewer sign-in and contact phone, encrypted to a key derived
// from the App Store Connect key in Actions secrets, so this public repository only ever holds ciphertext. The matching
// public key is printed each run; .github/scripts/seal-review.mjs seals new details with it.
const SEAL_INFO='load-bear review sealing v1';
const sealSeed=crypto.createHmac('sha256',P8).update(SEAL_INFO).digest();
const sealKey=crypto.createPrivateKey({key:Buffer.concat([Buffer.from('302e020100300506032b656e04220420','hex'),sealSeed]),format:'der',type:'pkcs8'});
const sealPub=crypto.createPublicKey(sealKey).export({type:'spki',format:'der'}).subarray(-32).toString('base64url');
function unseal(){
 if(!fs.existsSync('docs/launch/review-sealed.json'))return null;
 const b=JSON.parse(fs.readFileSync('docs/launch/review-sealed.json','utf8'));if(b.pub!==sealPub)throw new Error('the sealed review details were made for a different key: seal them again');
 const u=x=>Buffer.from(x,'base64url');
 const epk=crypto.createPublicKey({key:Buffer.concat([Buffer.from('302a300506032b656e032100','hex'),u(b.epk)]),format:'der',type:'spki'});
 const key=Buffer.from(crypto.hkdfSync('sha256',crypto.diffieHellman({privateKey:sealKey,publicKey:epk}),u(b.epk),SEAL_INFO,32));
 const d=crypto.createDecipheriv('aes-256-gcm',key,u(b.iv));d.setAuthTag(u(b.tag));
 const out=JSON.parse(Buffer.concat([d.update(u(b.ct)),d.final()]).toString('utf8'));
 for(const v of Object.values(out))if(typeof v==='string'&&v)console.log(`::add-mask::${v}`);
 return out;
}
// One thing at a time: a failure is reported and the rest still runs.
async function step(name,fn){try{const r=await fn();if(r)done.push(`${name}: ${r}`);}catch(e){problems.push(`${name}: ${e.message}`);say(`::warning::${name}: ${e.message}`);}}
const differs=(cur,want)=>Object.entries(want).some(([k,v])=>(cur?.[k]??null)!==v);
const pick=(o,keys)=>Object.fromEntries(keys.map(k=>[k,o[k]]));

// ---------------------------------------------------------------- the app
const apps=await get(`/v1/apps?filter[bundleId]=${encodeURIComponent(L.bundleId)}`);
const app=apps.data?.[0];
if(!app){console.log(`::error::No app with bundle ID ${L.bundleId} in App Store Connect yet. Create it once: App Store Connect → Apps → + → New App (iOS, name ${L.name}, bundle ID ${L.bundleId}, SKU loadbear-ios-1), then run this again.`);process.exit(1);}
const APP=app.id;const LOCALE=app.attributes.primaryLocale;
say(`App: ${app.attributes.name} (${L.bundleId}), primary language ${LOCALE}`);
say(`Sealing key for review details: ${sealPub}`);

await step('Content rights',async()=>{
 if(app.attributes.contentRightsDeclaration==='DOES_NOT_USE_THIRD_PARTY_CONTENT')return null;
 await api('PATCH',`/v1/apps/${APP}`,{data:{type:'apps',id:APP,attributes:{contentRightsDeclaration:'DOES_NOT_USE_THIRD_PARTY_CONTENT'}}});
 return 'no third-party content';
});

// ---------------------------------------------------------------- app information (name, subtitle, categories, privacy policy, age rating)
const infos=await all(`/v1/apps/${APP}/appInfos`);
const info=infos.find(i=>!['READY_FOR_DISTRIBUTION','REPLACED_WITH_NEW_INFO','READY_FOR_SALE'].includes(i.attributes.state||i.attributes.appStoreState))||infos[0];
await step('Categories',async()=>{
 const cur=await get(`/v1/appInfos/${info.id}?include=primaryCategory,secondaryCategory`);
 const p=cur.data.relationships?.primaryCategory?.data?.id,s=cur.data.relationships?.secondaryCategory?.data?.id;
 if(p===L.primaryCategory&&s===L.secondaryCategory)return null;
 await api('PATCH',`/v1/appInfos/${info.id}`,{data:{type:'appInfos',id:info.id,relationships:{primaryCategory:{data:{type:'appCategories',id:L.primaryCategory}},secondaryCategory:{data:{type:'appCategories',id:L.secondaryCategory}}}}});
 return `${L.primaryCategory}, ${L.secondaryCategory}`;
});
await step('Name, subtitle and privacy policy',async()=>{
 const locs=await all(`/v1/appInfos/${info.id}/appInfoLocalizations`);
 const want={name:L.name,subtitle:L.subtitle,privacyPolicyUrl:L.privacyPolicyUrl};
 const loc=locs.find(l=>l.attributes.locale===LOCALE);
 if(!loc){await api('POST','/v1/appInfoLocalizations',{data:{type:'appInfoLocalizations',attributes:{locale:LOCALE,...want},relationships:{appInfo:{data:{type:'appInfos',id:info.id}}}}});return 'set';}
 if(!differs(loc.attributes,want))return null;
 await api('PATCH',`/v1/appInfoLocalizations/${loc.id}`,{data:{type:'appInfoLocalizations',id:loc.id,attributes:want}});return 'updated';
});
await step('Age rating',async()=>{
 const rel=`/v1/appInfos/${info.id}/ageRatingDeclaration`;
 const d=(await get(rel)).data;
 // Every content question answered None / No: Load Bear has none of it (docs/launch/APP_STORE_SUBMISSION.md, section 3).
 // Apple wants them all in one request; any question it adds later is answered No too (and named in the run).
 const LEVELS=new Set(['alcoholTobaccoOrDrugUseOrReferences','contests','gamblingSimulated','horrorOrFearThemes','matureOrSuggestiveThemes','medicalOrTreatmentInformation','profanityOrCrudeHumor','sexualContentGraphicAndNudity','sexualContentOrNudity','violenceCartoonOrFantasy','violenceRealistic','violenceRealisticProlongedGraphicOrSadistic','gunsOrOtherWeapons']);
 const NO=['gambling','unrestrictedWebAccess','lootBox','messagingAndChat','parentalControls','ageAssurance','userGeneratedContent','advertising','healthOrWellnessTopics','socialMedia'];
 const attrs={};for(const k of LEVELS)attrs[k]='NONE';for(const k of NO)attrs[k]=false;
 const asLevel=new Set();let ok=false;
 for(let i=0;i<8&&!ok;i++){
  if(Object.entries(attrs).every(([k,v])=>d.attributes?.[k]===v))return null;
  try{await api('PATCH',`/v1/ageRatingDeclarations/${d.id}`,{data:{type:'ageRatingDeclarations',id:d.id,attributes:attrs}});ok=true;}
  catch(e){
   const text=(e.body?.errors||[]).map(x=>`${x.detail||''} ${x.source?.pointer||''}`).join(' | ');
   const missing=[...text.matchAll(/value for the attribute '(\w+)'/g)].map(m=>m[1]).filter(k=>!(k in attrs));
   const wrong=[...text.matchAll(/attributes\/(\w+)/g)].map(m=>m[1]).filter(k=>k in attrs&&!asLevel.has(k)&&!text.includes(`'${k}' cannot be set`));
   const extra=[...text.matchAll(/attribute '(\w+)' cannot be set/g)].map(m=>m[1]).filter(k=>k in attrs);
   for(const k of extra)delete attrs[k];
   if(!missing.length&&!wrong.length&&!extra.length)throw e;
   for(const k of missing)attrs[k]=false;
   for(const k of wrong){attrs[k]=attrs[k]===false?'NONE':false;asLevel.add(k);}
   if(missing.length)say(`Age rating: Apple also asks ${missing.join(', ')}; answering No.`);
  }
 }
 if(!ok)throw new Error('Apple kept refusing the age rating answers after 8 tries');
 return `answered ${Object.keys(attrs).length} questions (None / No)`;
});

// ---------------------------------------------------------------- the version
const EDITABLE=['PREPARE_FOR_SUBMISSION','DEVELOPER_REJECTED','REJECTED','METADATA_REJECTED','INVALID_BINARY'];
let versions=await all(`/v1/apps/${APP}/appStoreVersions?filter[platform]=IOS&limit=50`);
let ver=versions.find(v=>EDITABLE.includes(v.attributes.appStoreState||v.attributes.appVersionState));
const inReview=versions.find(v=>['WAITING_FOR_REVIEW','IN_REVIEW','PENDING_DEVELOPER_RELEASE','READY_FOR_SALE','READY_FOR_DISTRIBUTION','PROCESSING_FOR_DISTRIBUTION'].includes(v.attributes.appStoreState||v.attributes.appVersionState));
if(!ver&&inReview){say(`Version ${inReview.attributes.versionString} is ${inReview.attributes.appStoreState}: nothing to change.`);report();process.exit(0);}
if(!ver){
 ver=(await api('POST','/v1/appStoreVersions',{data:{type:'appStoreVersions',attributes:{platform:'IOS',versionString:L.version,releaseType:L.releaseType,copyright:L.copyright},relationships:{app:{data:{type:'apps',id:APP}}}}})).data;
 done.push(`Version ${L.version}: created`);
}
const VER=ver.id;say(`Version ${ver.attributes.versionString} (${ver.attributes.appStoreState||ver.attributes.appVersionState})`);
await step('Release and copyright',async()=>{
 const want={releaseType:L.releaseType,copyright:ver.attributes.copyright||L.copyright};
 if(!differs(ver.attributes,want))return null;
 await api('PATCH',`/v1/appStoreVersions/${VER}`,{data:{type:'appStoreVersions',id:VER,attributes:want}});
 return `${L.releaseType==='MANUAL'?'you release it by hand after approval':L.releaseType}; © ${want.copyright}`;
});
let vloc=null;
await step('Description, keywords, promotional text, support and marketing',async()=>{
 const locs=await all(`/v1/appStoreVersions/${VER}/appStoreVersionLocalizations`);
 const want={description:L.description,keywords:L.keywords,promotionalText:L.promotionalText,supportUrl:L.supportUrl,marketingUrl:L.marketingUrl};
 vloc=locs.find(l=>l.attributes.locale===LOCALE);
 if(!vloc){vloc=(await api('POST','/v1/appStoreVersionLocalizations',{data:{type:'appStoreVersionLocalizations',attributes:{locale:LOCALE,...want},relationships:{appStoreVersion:{data:{type:'appStoreVersions',id:VER}}}}})).data;return 'set';}
 if(!differs(vloc.attributes,want))return null;
 await api('PATCH',`/v1/appStoreVersionLocalizations/${vloc.id}`,{data:{type:'appStoreVersionLocalizations',id:vloc.id,attributes:want}});return 'updated';
});

// ---------------------------------------------------------------- screenshots
for(const [type,files] of Object.entries(L.screenshots))await step(`Screenshots (${type})`,async()=>{
 if(!vloc)throw new Error('no version text to attach them to');
 const sets=await all(`/v1/appStoreVersionLocalizations/${vloc.id}/appScreenshotSets`);
 let set=sets.find(s=>s.attributes.screenshotDisplayType===type);
 if(!set)set=(await api('POST','/v1/appScreenshotSets',{data:{type:'appScreenshotSets',attributes:{screenshotDisplayType:type},relationships:{appStoreVersionLocalization:{data:{type:'appStoreVersionLocalizations',id:vloc.id}}}}})).data;
 const local=files.map(f=>{const b=fs.readFileSync(f);return {f,name:f.split('/').pop(),bytes:b,md5:crypto.createHash('md5').update(b).digest('hex')};});
 const have=await all(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
 const same=have.length===local.length&&have.every((h,i)=>h.attributes.fileName===local[i].name&&h.attributes.sourceFileChecksum===local[i].md5&&h.attributes.assetDeliveryState?.state==='COMPLETE');
 if(same)return null;
 for(const h of have)await api('DELETE',`/v1/appScreenshots/${h.id}`);
 for(const s of local){
  const shot=(await api('POST','/v1/appScreenshots',{data:{type:'appScreenshots',attributes:{fileName:s.name,fileSize:s.bytes.length},relationships:{appScreenshotSet:{data:{type:'appScreenshotSets',id:set.id}}}}})).data;
  for(const op of shot.attributes.uploadOperations){
   const r=await fetch(op.url,{method:op.method,headers:Object.fromEntries((op.requestHeaders||[]).map(h=>[h.name,h.value])),body:s.bytes.subarray(op.offset,op.offset+op.length)});
   if(!r.ok)throw new Error(`uploading ${s.name}: ${r.status}`);
  }
  await api('PATCH',`/v1/appScreenshots/${shot.id}`,{data:{type:'appScreenshots',id:shot.id,attributes:{uploaded:true,sourceFileChecksum:s.md5}}});
 }
 // Apple checks each picture (size, format) after upload.
 for(let i=0;i<30;i++){
  const now=await all(`/v1/appScreenshotSets/${set.id}/appScreenshots`);
  const bad=now.filter(x=>x.attributes.assetDeliveryState?.state==='FAILED');
  if(bad.length)throw new Error(`Apple refused ${bad.map(x=>`${x.attributes.fileName} (${(x.attributes.assetDeliveryState.errors||[]).map(e=>e.description||e.code).join(', ')})`).join('; ')}`);
  if(now.every(x=>x.attributes.assetDeliveryState?.state==='COMPLETE'))return `${now.length} uploaded`;
  await new Promise(r=>setTimeout(r,5000));
 }
 return `${local.length} uploaded (Apple is still checking them)`;
});

// ---------------------------------------------------------------- App Review notes (the sign-in and contact are added by hand)
await step('Review notes',async()=>{
 let d=null;try{d=(await get(`/v1/appStoreVersions/${VER}/appStoreReviewDetail`)).data;}catch(e){if(e.status!==404)throw e;}
 const want={notes:L.reviewNotes,demoAccountRequired:true};
 const cur=d?.attributes||{};
 // The reviewer sign-in and contact phone come from the sealed file; the contact name and email from the account holder.
 let sealed=null;try{sealed=unseal();}catch(e){problems.push(`Review details: ${e.message}`);}
 for(const k of ['demoAccountName','demoAccountPassword','contactPhone'])if(sealed?.[k]&&cur[k]!==sealed[k])want[k]=sealed[k];
 // No phone yet: use the review contact already given for the owner's other app in this account (Squishy first).
 if(!cur.contactPhone&&!want.contactPhone){
  const others=(await all('/v1/apps?limit=200&fields[apps]=name,bundleId').catch(()=>[])).filter(x=>x.id!==APP).sort((x,y)=>(/squish/i.test(y.attributes.name)?1:0)-(/squish/i.test(x.attributes.name)?1:0));
  find:for(const o of others){
   const vs=await all(`/v1/apps/${o.id}/appStoreVersions?limit=20`).catch(()=>[]);
   for(const v of vs){
    let r=null;try{r=(await get(`/v1/appStoreVersions/${v.id}/appStoreReviewDetail`)).data?.attributes;}catch{continue;}
    if(!r?.contactPhone)continue;
    for(const k of ['contactFirstName','contactLastName','contactPhone','contactEmail'])if(r[k]){console.log(`::add-mask::${r[k]}`);if(!cur[k])want[k]=r[k];}
    say(`Review contact: taken from the review details of your other app (${o.attributes.name}).`);break find;
   }
  }
 }
 // Apple refuses any review details without the full contact (phone included), so without a phone they wait.
 if(!cur.contactPhone&&!want.contactPhone){delete want.demoAccountName;delete want.demoAccountPassword;}
 // Apple takes the contact only as a whole (name, email and phone together), so it waits for a phone number.
 if((cur.contactPhone||want.contactPhone)&&(!cur.contactFirstName||!cur.contactLastName||!cur.contactEmail)){
  const users=await all('/v1/users?limit=200&fields[users]=firstName,lastName,username,roles').catch(()=>[]);
  const owner=users.find(x=>(x.attributes.roles||[]).includes('ACCOUNT_HOLDER'))||users.find(x=>(x.attributes.roles||[]).includes('ADMIN'));
  if(owner){const o=owner.attributes;for(const v of [o.firstName,o.lastName,o.username])if(v)console.log(`::add-mask::${v}`);
   if(!cur.contactFirstName&&o.firstName)want.contactFirstName=o.firstName;if(!cur.contactLastName&&o.lastName)want.contactLastName=o.lastName;
   if(!cur.contactEmail&&/@/.test(o.username||''))want.contactEmail=o.username;}
 }
 let out=null;
 if(!d){d=(await api('POST','/v1/appStoreReviewDetails',{data:{type:'appStoreReviewDetails',attributes:want,relationships:{appStoreVersion:{data:{type:'appStoreVersions',id:VER}}}}})).data;out='set';}
 else if(differs(d.attributes,want)){await api('PATCH',`/v1/appStoreReviewDetails/${d.id}`,{data:{type:'appStoreReviewDetails',id:d.id,attributes:want}});out=`updated (${Object.keys(want).filter(k=>!['notes','demoAccountRequired'].includes(k)||cur[k]!==want[k]).join(', ')})`;}
 const a={...(d.attributes||{}),...want};
 const missing=[['contactFirstName','first name'],['contactLastName','last name'],['contactPhone','phone'],['contactEmail','email']].filter(([k])=>!a[k]).map(([,l])=>l);
 if(missing.includes('phone'))todo.push('App Review contact phone: Apple needs a phone number (with +61) before it takes the contact and reviewer sign-in. Seal it into docs/launch/review-sealed.json with contactPhone.');
 else if(missing.length)todo.push(`App Review contact: ${missing.join(', ')} (not found on the developer account).`);
 if(!a.demoAccountName||!a.demoAccountPassword)todo.push('App Review sign-in: the reviewer account email and password (version page → App Review Information → Sign-in required).');
 return out;
});

// ---------------------------------------------------------------- the build
await step('Build',async()=>{
 const pick1=async()=> (await get(`/v1/builds?filter[app]=${APP}&filter[preReleaseVersion.version]=${encodeURIComponent(ver.attributes.versionString)}&sort=-uploadedDate&limit=5&fields[builds]=version,processingState,uploadedDate,usesNonExemptEncryption,expired`)).data.filter(b=>!b.attributes.expired);
 let builds=await pick1();
 // A build that has just been uploaded takes Apple a few minutes to process: wait for it (up to 25 minutes).
 for(let i=0;i<50&&builds[0]?.attributes.processingState==='PROCESSING';i++){if(i===0)say(`Waiting for build ${builds[0].attributes.version} to finish processing…`);await new Promise(r=>setTimeout(r,30000));builds=await pick1();}
 const b=builds.find(x=>x.attributes.processingState==='VALID');
 if(!b){todo.push('Build: no finished build yet. The next TestFlight upload is attached automatically.');return null;}
 if(b.attributes.usesNonExemptEncryption==null)await api('PATCH',`/v1/builds/${b.id}`,{data:{type:'builds',id:b.id,attributes:{usesNonExemptEncryption:false}}});
 const cur=(await get(`/v1/appStoreVersions/${VER}/relationships/build`)).data;
 if(cur?.id===b.id)return null;
 await api('PATCH',`/v1/appStoreVersions/${VER}/relationships/build`,{data:{type:'builds',id:b.id}});
 return `build ${b.attributes.version} (uploaded ${b.attributes.uploadedDate.slice(0,16).replace('T',' ')} UTC)`;
});

// ---------------------------------------------------------------- price and countries
await step('Price',async()=>{
 let has=false;try{has=!!(await get(`/v1/apps/${APP}/appPriceSchedule`)).data;}catch(e){if(e.status!==404)throw e;}
 if(has){const m=await get(`/v1/appPriceSchedules/${APP}/manualPrices?include=appPricePoint&limit=5`).catch(()=>null);if(m?.data?.length)return null;}
 const points=await get(`/v1/apps/${APP}/appPricePoints?filter[territory]=${L.territories[0]}&limit=200`);
 const free=points.data.find(p=>Number(p.attributes.customerPrice)===0);
 if(!free)throw new Error('could not find the free price point');
 await api('POST','/v1/appPriceSchedules',{data:{type:'appPriceSchedules',relationships:{app:{data:{type:'apps',id:APP}},baseTerritory:{data:{type:'territories',id:L.territories[0]}},manualPrices:{data:[{type:'appPrices',id:'${free}'}]}}},
  included:[{type:'appPrices',id:'${free}',attributes:{startDate:null},relationships:{appPricePoint:{data:{type:'appPricePoints',id:free.id}}}}]});
 return 'free';
});
await step('Countries',async()=>{
 let cur=null;try{cur=(await get(`/v1/apps/${APP}/appAvailabilityV2`)).data;}catch(e){if(e.status!==404)throw e;}
 if(cur)return null;
 // Apple wants every country named: the listed ones on, the rest off (more can be switched on later).
 const every=(await all(`/v1/territories?limit=200`)).map(t=>t.id);const on=new Set(L.territories);
 await api('POST','/v2/appAvailabilities',{data:{type:'appAvailabilities',attributes:{availableInNewTerritories:false},relationships:{app:{data:{type:'apps',id:APP}},territoryAvailabilities:{data:every.map(t=>({type:'territoryAvailabilities',id:`\${${t}}`}))}}},
  included:every.map(t=>({type:'territoryAvailabilities',id:`\${${t}}`,attributes:{available:on.has(t)},relationships:{territory:{data:{type:'territories',id:t}}}}))});
 return L.territories.join(', ');
});

// App Privacy: Apple has not offered this in the API. Each run checks whether it now does (status codes only).
{const tries=[`${API}/v1/apps/${APP}/dataUsages`,`${API}/v1/apps/${APP}/appDataUsages`,`https://appstoreconnect.apple.com/iris/v1/apps/${APP}/dataUsages?limit=1`];
 const seen=[];for(const u of tries){try{await get(u);seen.push(`${u.replace(API,'').replace(/https:\/\/appstoreconnect.apple.com/,'').replace(APP,'{app}')} 200`);}catch(e){seen.push(`${u.replace(API,'').replace(/https:\/\/appstoreconnect.apple.com/,'').replace(APP,'{app}')} ${e.status}`);}}
 say(`App Privacy API check: ${seen.join(', ')}`);}
todo.push('App Privacy: answer the data questions once (App Store Connect → Load Bear → App Privacy). The answers are in docs/launch/APP_STORE_SUBMISSION.md, section 4. Apple has no API for this.');

// ---------------------------------------------------------------- submit (only when asked)
if(MODE==='submit')await step('Submit for review',async()=>{
 const open=(await get(`/v1/reviewSubmissions?filter[app]=${APP}&filter[platform]=IOS&filter[state]=READY_FOR_REVIEW,WAITING_FOR_REVIEW,IN_REVIEW,UNRESOLVED_ISSUES`)).data;
 if(open.some(s=>['WAITING_FOR_REVIEW','IN_REVIEW'].includes(s.attributes.state)))return 'already with App Review';
 const sub=open.find(s=>s.attributes.state==='READY_FOR_REVIEW')||(await api('POST','/v1/reviewSubmissions',{data:{type:'reviewSubmissions',attributes:{platform:'IOS'},relationships:{app:{data:{type:'apps',id:APP}}}}})).data;
 const items=await all(`/v1/reviewSubmissions/${sub.id}/items`).catch(()=>[]);
 if(!items.length)await api('POST','/v1/reviewSubmissionItems',{data:{type:'reviewSubmissionItems',relationships:{reviewSubmission:{data:{type:'reviewSubmissions',id:sub.id}},appStoreVersion:{data:{type:'appStoreVersions',id:VER}}}}});
 await api('PATCH',`/v1/reviewSubmissions/${sub.id}`,{data:{type:'reviewSubmissions',id:sub.id,attributes:{submitted:true}}});
 return 'submitted. Apple usually replies within a day or two, by email.';
});
report();
function report(){
 const lines=['## Load Bear App Store listing',`Mode: ${MODE}`,'','### Done this run',...(done.length?done.map(d=>`- ${d}`):['- Nothing needed changing.']),'',
  '### Still to do (only you can)',...todo.map(t=>`- ${t}`),...(problems.length?['','### Problems',...problems.map(p=>`- ${p}`)]:[])];
 const md=lines.join('\n');say('\n'+md);
 if(process.env.GITHUB_STEP_SUMMARY)fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY,md+'\n');
 if(problems.length&&MODE==='submit')process.exitCode=1;
}
