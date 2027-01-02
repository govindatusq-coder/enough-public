'use client';
import {BriefSettings} from '@/components/bear/brief-settings';
import {SoundSetting} from '@/components/bear/sound-setting';
import {ForwardToBear} from '@/components/bear/forward-to-bear';
import {CalendarConnect,GoogleConnect} from '@/components/bear/calendar-connect';
import {DeleteMyData} from '@/components/bear/delete-my-data';
import {AiConsentSetting} from '@/components/bear/ai-consent';
import {FamilyDetails} from '@/components/bear/family-details';
import {CoverageSettings} from '@/components/bear/coverage-settings';
import {ProactiveSettings} from '@/components/bear/proactive-settings';
import {StudySettings} from '@/components/bear/study-settings';
import {useCallback,useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {HeadspaceSettings} from '@/components/bear/headspace';
import {apiGet,apiSend} from '@/lib/bear/client';
import {devicePermission,turnOnReminders,type Permission,type PushInfo} from '@/lib/bear/client-reminders';
import {isNativeApp,openSettings} from '@/lib/bear/client-native';
import type {Profile} from '@/lib/bear/domain/types';
import {Avatar} from '@/components/bear/art';
import {Tagline} from '@/components/bear/brand';
import {Art} from '@/components/bear/art';
import {applyUpdate,checkForUpdate,CURRENT_BUILD} from '@/components/bear/runtime';
import {Button,ErrorCard,Skeleton,Toast} from '@/components/bear/ui';
import {areaLabels} from '@/lib/bear/domain/labels';
import {domainOptions,handoverOptions,struggleOptions} from '@/lib/bear/load/loadmap';
import {browserClient,linkClient} from '@/lib/supabase/client';
import {ValuesEditor} from '@/components/bear/values-editor';
type Loaded={profile:Profile;user:{email:string|null;name:string};emailConfirmed?:boolean;aiAvailable:boolean;pushAvailable:boolean;dayMode:'good'|'full'|'wiped'|'chaos'|null};
export default function Me(){
 const router=useRouter();const [data,setData]=useState<Loaded|null>(null);const [error,setError]=useState<string|null>(null);const [toast,setToast]=useState<string|null>(null);const [push,setPush]=useState<PushInfo|null>(null);const [updateState,setUpdateState]=useState<'idle'|'checking'|'current'|'update'|'unknown'>('idle');const [perm,setPerm]=useState<Permission>('unknown');const [native,setNative]=useState(false);
 const [nameDraft,setNameDraft]=useState<string|null>(null);
 const [loggingOut,setLoggingOut]=useState<'idle'|'confirm'|'busy'>('idle');
 const [confirmSent,setConfirmSent]=useState<'idle'|'sending'|'sent'>('idle');
 async function sendConfirm(email:string){setConfirmSent('sending');try{const {error}=await linkClient().auth.signInWithOtp({email,options:{shouldCreateUser:false,emailRedirectTo:window.location.origin+'/auth/callback?next=%2Fbear'}});if(error)throw error;setConfirmSent('sent');}catch(e){setConfirmSent('idle');setToast('Bear couldn’t send that just now. Try again in a minute.'+((e as Error).message?` (${(e as Error).message})`:''));}}
 async function logOut(){setLoggingOut('busy');try{await browserClient().auth.signOut({scope:'local'});}catch{/* no auth service here: still leave */}try{sessionStorage.clear();}catch{/* no storage */}// eslint-disable-next-line @next/next/no-location-assign-relative-destination -- full reload clears everything held in memory after logging out
 window.location.assign('/bear/welcome');}
 const [aiTest,setAiTest]=useState<'idle'|'running'|'done'>('idle');const [aiResult,setAiResult]=useState<string|null>(null);
 async function runAiTest(){setAiTest('running');setAiResult(null);try{const r=await apiSend<{ok:boolean;model?:string;latencyMs?:number;read?:{title:string|null;kind:string|null};stage?:string;kind?:string;message?:string}>('/api/bear/ai-check',{});setAiResult(r.ok?`Working. ${r.model} read the test picture as “${r.read?.title||r.read?.kind||'something'}” in ${Math.round((r.latencyMs||0)/100)/10}s.`:`Not working. Stage: ${r.stage}${r.kind?' / '+r.kind:''}. ${r.message}`);}catch(e){setAiResult(`Not working. ${(e as Error).message}`);}finally{setAiTest('done');}}
 const load=useCallback(()=>Promise.all([apiGet<Loaded>('/api/bear/profile'),apiGet<PushInfo>('/api/bear/push')]).then(([d,p])=>{setData(d);setPush(p);setError(null);}).catch(e=>{if(e.status===401)router.replace('/bear/signin');else setError(e.message);}),[router]);
 useEffect(()=>{load();},[load]);
 // The device's notification permission: iOS's answer in the iPhone app. Checked again on coming back (from Settings).
 useEffect(()=>{const check=()=>{setNative(isNativeApp());void devicePermission().then(setPerm);};check();
  const onVisible=()=>{if(document.visibilityState==='visible')check();};document.addEventListener('visibilitychange',onVisible);return()=>document.removeEventListener('visibilitychange',onVisible);},[]);
 async function enableNotifications(){const r=await turnOnReminders(data!.profile.notification,push);setPerm(await devicePermission());setToast(r.message);load();}
 if(error&&!data)return <main id="main" className="bear-screen"><ErrorCard message={error} retry={load}/></main>;
 if(!data)return <main id="main" className="bear-screen"><Skeleton/></main>;
 const p=data.profile;
 return (
  <main id="main" className="bear-screen">
   <p className="eyebrow">Settings</p>
   <div style={{display:'flex',gap:14,alignItems:'center'}}><Avatar size={84}/><div><h1>{p.name||'You'}</h1><p className="muted small">{data.user.email}</p></div></div>
   <section className="section"><p className="eyebrow">Bear Brain and places</p><div className="card" style={{display:'grid',gap:2}}>
    <Link href="/bear/brain" className="row">Bear Brain: everything Bear is holding</Link>
    <Link href="/bear/me/days" className="row">How your days work: so Bear can help in a way that suits you</Link>
    <Link href="/bear/me/lists" className="row">Lists: rename, add, delete, reorder, change icons</Link>
    <Link href="/bear/me/learned" className="row">What Bear has learned about how you like to do things</Link>
    <Link href="/bear/shared" className="row">Shared: what you’ve handed over, and what’s been handed to you</Link>
    <Link href="/bear/me/household" className="row">Your household: who you share with</Link>
    <Link href="/bear/calendar" className="row">Bear’s calendar</Link>
    <Link href="/bear/overview" className="row">Your areas (Family, Home, Money, Work…)</Link>
    <Link href="/bear/ideas" className="row">Bear Ideas</Link>
    <Link href="/bear/wins" className="row">My Wins</Link>
    <Link href="/bear/helps" className="row">Bear Helps</Link>
   </div></section>
   <section className="section"><p className="eyebrow">Your Bear</p><div className="card">
    <div className="row"><span className="grow"><span className="title">Your name</span><br/>{nameDraft===null?<span className="faint">{p.name||'Not set yet'}</span>:<span style={{display:'flex',gap:8,marginTop:6}}><input aria-label="Your first name" value={nameDraft} maxLength={40} onChange={e=>setNameDraft(e.target.value)} style={{minWidth:0,flex:1}}/><Button className="sm" variant="primary" disabled={!nameDraft.trim()} onClick={async()=>{await apiSend('/api/bear/profile',{name:nameDraft.trim()},'PUT');setNameDraft(null);await load();}}>Save</Button></span>}</span>{nameDraft===null&&<Button className="sm" variant="ghost" onClick={()=>setNameDraft(p.name)}>{p.name?'Change':'Add'}</Button>}</div>
    <div className="row"><span className="grow"><span className="title">What&rsquo;s in your life</span><br/><span className="faint">{p.areas.map(a=>areaLabels[a]).join(' · ')||'Nothing picked yet'}</span></span></div>
    <div className="row"><span className="grow"><span className="title">People</span><br/><span className="faint">{p.people.map(x=>x.name||x.role).join(', ')||'Just you'}</span></span></div>
    <div className="row"><span className="grow"><span className="title">Life rhythm</span><br/><span className="faint">{p.lifeRhythm.blocks.length} routines · running on empty: {p.emptyMoments.length?p.emptyMoments.join(', ').replace(/_/g,' '):'not set'}</span></span></div>
    <div className="row"><span className="grow"><span className="title">Tone</span><br/><span className="faint">{{warm:'Warm & encouraging',direct:'Straight to the point',cheeky:'A little cheeky'}[p.pins.preferences.tone]}</span></span></div>
    <div className="row"><span className="grow"><span className="title">Set things up for me</span><br/><span className="faint">{p.pins.preferences.autoSetup===false?'Off: Bear checks each thing with you first':'On: Bear files, plans and reminds without asking, and you can change anything after. Bills are always checked with you.'}</span></span><Button className="sm" variant="ghost" onClick={async()=>{await apiSend('/api/bear/profile',{pins:{...p.pins,preferences:{...p.pins.preferences,autoSetup:p.pins.preferences.autoSetup===false}}},'PUT');await load();}}>{p.pins.preferences.autoSetup===false?'Turn on':'Turn off'}</Button></div>
    <div className="btn-row"><Button className="sm" variant="ghost" onClick={async()=>{await apiSend('/api/bear/profile',{onboardingStep:0},'PUT');router.push('/bear/onboarding');}}>Adjust these</Button><Button className="sm" variant="ghost" href="/bear/me/everything">Everything Bear is holding</Button><Button className="sm" variant="ghost" href="/bear/tour">How Bear works</Button><Button className="sm" variant="ghost" href="/bear/outlook/help">Bear in Outlook</Button></div>
   </div></section>
   <section className="section" aria-labelledby="loadmap"><p className="eyebrow" id="loadmap">My Load Map</p><div className="card">
    {(()=>{const m=p.loadMap;const label=(list:readonly {key:string;label:string}[],keys?:string[])=>keys?.length?keys.map(k=>list.find(o=>o.key===k)?.label||k).join(' · '):'Not set';
     const rows:[string,string][]=[
      ['What you carry',m?Object.entries(m.domains).filter(([,v])=>v).map(([k])=>domainOptions.find(d=>d.key===k)?.label||k).join(' · ')||'Not set':'Not set'],
      ['Household',m?.household?.shape?.length?[m.household.shape.map(x=>({just_me:'Just me',partner:'Partner',children:'Children',dependants:'Other dependants'} as Record<string,string>)[x]).join(' · '),m.household.children?.length?`ages ${m.household.children.map(c=>c.ageBand).join(', ')}`:''].filter(Boolean).join(', '):'Not set'],
      ['What tends to get you',label(struggleOptions,m?.struggles)],
      ['What Bear carries for you',label(handoverOptions,m?.handover)],
      ['How Bear behaves',m?.preferences?[m.preferences.canWait&&({leave:'Leaves what can wait',gentle:'Gentle reminders',visible:'Keeps things visible'} as Record<string,string>)[m.preferences.canWait],m.preferences.urgent&&({tell:'tells you when urgent',persistent:'persistent when urgent',help:'helps when urgent'} as Record<string,string>)[m.preferences.urgent]].filter(Boolean).join(', ')||'Not set':'Not set'],
      ['Where',[m?.locationContext?.region,m?.locationContext?.country].filter(Boolean).join(', ')||'Not set'],
      ['Usual providers',m?.providers?.filter(x=>x.uses>=2).map(x=>x.name).join(' · ')||'None yet'],
      ['What Bear has learned',[m?.learned?.billLeadDays?`Bills come back ${m.learned.billLeadDays} days before they’re due`:'',m?.learned?.followUpDays?`Checks back after ${m.learned.followUpDays} days`:''].filter(Boolean).join('. ')||'Nothing yet'],
     ];
     return rows.map(([t,v])=><div key={t} className="row"><span className="grow"><span className="title">{t}</span><br/><span className="faint">{v}</span></span></div>);})()}
    <div className="btn-row"><Button className="sm" variant="ghost" onClick={()=>router.push('/bear/me/loadmap')}>Change my Load Map</Button>{(p.loadMap?.learned&&Object.keys(p.loadMap.learned).length>0||!!p.loadMap?.providers?.length)&&<Button className="sm" variant="quiet" onClick={async()=>{await apiSend('/api/bear/profile',{loadMap:{...p.loadMap!,learned:{},providers:[]}},'PUT');setToast('Bear has forgotten what it learned.');load();}}>Reset what Bear learned</Button>}</div>
   </div></section>
   <ValuesEditor onSaid={setToast}/>
   <section className="section"><p className="eyebrow">Today</p><div className="card"><p className="small">How&rsquo;s today? Bear goes gentler when you say it&rsquo;s a hard one. It asks again tomorrow.</p><div className="chips" role="group" aria-label="How's today" style={{marginTop:10}}>{(['good','full','wiped','chaos'] as const).map(m=><button key={m} type="button" className="chip" aria-pressed={data.dayMode===m} onClick={async()=>{await apiSend('/api/bear/day',{mode:data.dayMode===m?null:m});await load();}}>{{good:'Good',full:'Full',wiped:'Wiped',chaos:'Chaos'}[m]}</button>)}</div></div></section>
   <section className="section"><p className="eyebrow">Headspace check-ins</p><HeadspaceSettings/></section>
   <section className="section"><p className="eyebrow">Reminders</p><div className="card">
    <p className="small">Bear only gets in touch when it can make something easier. Reminders always show up on My Bear{perm==='granted'?', and as notifications on this device':''}.</p>
    <p className="small muted" style={{marginTop:8}}>{native?<>Notifications on this iPhone: <strong>{perm==='granted'?'on':perm==='denied'?'off in iPhone Settings':'off'}</strong>{perm==='granted'&&<> · When Load Bear is closed: <strong>{push?.phones?(push.iphone?'on':'your phone reminds you'):'connecting…'}</strong></>}</>
     :<>Device notifications: <strong>{perm==='granted'?'on':perm==='denied'?'blocked in your browser settings':'off'}</strong> · Push when the app is closed: <strong>{push?.available?(push.subscriptions?'on':'not set up on this device'):'not connected yet'}</strong></>}</p>
    <ZoneLine saved={p.lifeRhythm.timezone} native={native}/>
    {perm!=='granted'&&perm!=='denied'&&<div className="btn-row"><Button className="sm" onClick={enableNotifications}>Turn on notifications</Button></div>}
    {perm==='denied'&&native&&<div className="btn-row"><Button className="sm" onClick={()=>{void openSettings().catch(()=>{});}}>Open Settings</Button></div>}
    <BriefSettings profile={p} onSaved={setToast}/>
    <SoundSetting/>
    <p className="small" style={{marginTop:10}}><Link href="/bear/me/places">My places</Link> <span className="muted">· shops and pick-up points for location reminders</span></p>
    {!native&&perm==='granted'&&push?.available&&!push.subscriptions&&<div className="btn-row"><Button className="sm" onClick={enableNotifications}>Set up push on this device</Button></div>}
   </div></section>
   <ProactiveSettings onSaid={setToast}/>
   <section className="section"><p className="eyebrow">Reading photos and documents</p><div className="card"><p className="small">{data.aiAvailable?'Photos, screenshots and PDFs of anything (bills, school notes, appointments, forms, messages) are read by the AI service on Bear\u2019s server. Nothing you give Bear is used to train anything, and nothing is paid without you.':data.profile.aiConsent?.on!==true?'AI is off, so Bear can\u2019t read pictures or PDFs. Turn on \u201cLet Bear use AI\u201d under Privacy to use them. Typed, pasted and spoken things still work.':'The AI service is not connected, so pictures and PDFs are off. Typed, pasted and spoken things still work.'}</p>{data.aiAvailable&&<div className="btn-row" style={{marginTop:10}}><Button className="sm" variant="ghost" disabled={aiTest==='running'} onClick={runAiTest}>{aiTest==='running'?'Testing…':'Test photo reading'}</Button></div>}{aiResult&&<p className="small" role="status" style={{marginTop:10,wordBreak:'break-word'}}>{aiResult}</p>}</div></section>
   <CoverageSettings/>
   <StudySettings/>
   <ForwardToBear/>
   <CalendarConnect/>
   <GoogleConnect/>
   <section className="section"><p className="eyebrow">Privacy</p><div className="card"><p className="small">Only you can see what you give Bear. For bills it keeps the biller, amount, dates and payment reference, never card numbers, CVVs or bank passwords. <Link href="/bear/privacy" style={{textDecoration:'underline'}}>Privacy policy</Link> · <Link href="/bear/terms" style={{textDecoration:'underline'}}>Terms of use</Link></p></div><AiConsentSetting/></section>
   <section className="section"><p className="eyebrow">App</p><div className="card"><p className="small">Version <strong>{CURRENT_BUILD}</strong>. Bear checks for a newer version each time you open it.</p>
    <div className="btn-row">{updateState==='update'?<Button className="sm" variant="coral" onClick={applyUpdate}>Update now</Button>:<Button className="sm" variant="ghost" disabled={updateState==='checking'} onClick={async()=>{setUpdateState('checking');setUpdateState(await checkForUpdate());}}>{updateState==='checking'?'Checking…':'Check for updates'}</Button>}</div>
    {updateState==='current'&&<p className="faint" style={{marginTop:8}}>You&rsquo;re on the latest Bear.</p>}{updateState==='unknown'&&<p className="faint" style={{marginTop:8}}>Couldn&rsquo;t check right now. Try again when you&rsquo;re online.</p>}</div></section>
   <section className="section"><p className="eyebrow">Account</p><div className="card">
    <p className="small">Signed in as <strong>{data.user.email}</strong>. Everything you&rsquo;ve given Bear stays safe and will be here when you log back in.</p>
    {data.emailConfirmed===false&&data.user.email&&<div className="note" role="status" style={{marginTop:12,background:'var(--mustard-tint)'}}><div><p className="small"><strong>Confirm your email when you get a chance.</strong> No rush, Bear works either way. It just means you can always get back in if you forget your password.</p>{confirmSent==='sent'?<p className="small" style={{marginTop:6}}>Sent to {data.user.email}. Open the email on any device and tap the link.</p>:<div className="btn-row" style={{marginTop:8}}><Button className="sm" variant="ghost" disabled={confirmSent==='sending'} onClick={()=>sendConfirm(data.user.email!)}>{confirmSent==='sending'?'Sending…':'Send me the link'}</Button></div>}</div></div>}
    <div className="btn-row">{loggingOut==='idle'?<Button className="sm" variant="ghost" onClick={()=>setLoggingOut('confirm')}>Log out</Button>:<><Button className="sm" variant="coral" disabled={loggingOut==='busy'} onClick={logOut}>{loggingOut==='busy'?'Logging out…':'Yes, log out'}</Button><Button className="sm" variant="quiet" disabled={loggingOut==='busy'} onClick={()=>setLoggingOut('idle')}>Stay logged in</Button></>}</div>
   </div></section>
   <FamilyDetails/>
   <DeleteMyData/>
   <div style={{marginTop:32,textAlign:'center'}}><Art file="wordmark" className="wordmark-img" alt="Load Bear"/><Tagline size={20}/></div>
   <Toast message={toast} onDone={()=>setToast(null)}/>
   <p className="faint small" style={{textAlign:'center',marginTop:18}}>Version {(CURRENT_BUILD||'dev').slice(0,7)}</p>
  </main>
 );
}

// Which clock Bear times reminders by: the zone of the phone or computer she is using ("Sydney time (AEDT), the same as this iPhone").
function zoneName(tz:string){const city=(tz.split('/').pop()||tz).replace(/_/g,' ');
 let short='';try{short=new Intl.DateTimeFormat('en-AU',{timeZone:tz,timeZoneName:'short'}).formatToParts(new Date()).find(x=>x.type==='timeZoneName')?.value||'';}catch{/* unknown zone */}
 return `${city} time${short&&!/^GMT|^UTC/.test(short)?` (${short})`:''}`;}
function ZoneLine({saved,native}:{saved:string;native:boolean}){
 let here='';try{here=Intl.DateTimeFormat().resolvedOptions().timeZone||'';}catch{/* no Intl */}
 const device=native?'this iPhone':'this device';
 return <p className="small muted" style={{marginTop:6}}>Reminder times: <strong>{zoneName(saved||'Australia/Sydney')}</strong>{!here||here===saved?`, the same as ${device}.`:`. ${device[0].toUpperCase()+device.slice(1)} is on ${zoneName(here)}, so Bear will switch to it next time you add or change something.`}</p>;
}
