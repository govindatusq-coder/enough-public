'use client';
import {useEffect,useState} from 'react';
import {apiGet} from '@/lib/bear/client';
import {notificationsSupported,subscribeThisDevice,turnOnReminders,type PushInfo} from '@/lib/bear/client-reminders';
import {enablePlaceReminders,isNativeApp,nativeInfo,needsAppUpdate,openSettings,type NativeInfo} from '@/lib/bear/client-native';
import {Toast} from '@/components/bear/ui';

// On opening the app: if this device hasn't been asked yet, a small card asks to send reminders. Browsers only show their
// permission prompt after a tap, so the card's button is what asks. "Not now" waits a week before asking again. If she
// already said yes on this device but push isn't set up here yet, it's set up quietly (no question).
// On an iPhone in Safari (not added to the Home Screen) the browser can't send notifications at all, so it says how instead.
// In the Load Bear iPhone app it asks for both things the app's reminders need: notifications, and location (Always, with
// Precise Location) for reminders near her shops. iOS shows each of its own prompts only once, so after that the card says
// exactly what to change in Settings and has a button that opens it, and goes away by itself once everything is on.
const LATER_KEY='bear-reminders-later',PHONE_LATER_KEY='bear-phone-ask-later',WEEK=7*24*60*60*1000;
type Mode='ask'|'ios'|'phone'|'update'|null;
// What the iPhone app still needs, in the order she'd fix it. null: all set (or nothing this app can ask for).
type PhoneStep='ask'|'services'|'settings'|'always'|'precise'|'notifications';
export function phoneStep(i:NativeInfo):PhoneStep|null{const l=i.location;
 if(l.status==='restricted')return null;
 if(l.status==='not_determined'||i.notifications==='not_determined')return 'ask';
 if(!l.servicesEnabled)return 'services';
 if(l.status==='denied')return 'settings';
 if(l.status==='when_in_use')return 'always';
 if(!l.precise)return 'precise';
 if(i.notifications==='denied')return 'notifications';
 return null;}
const PHONE_TEXT:Record<PhoneStep,{title:string;text:React.ReactNode}>={
 ask:{title:'Let Bear remind you at the right time and place',text:'Bear can remind you when something is due, and when you’re near a shop where you can get something on your list. Your iPhone will ask you to allow notifications and location. Where you go stays on your phone.'},
 services:{title:'Location is off on this iPhone',text:<>Turn on <strong>Location Services</strong> in Settings → Privacy &amp; Security, then choose <strong>Always</strong> for Load Bear.</>},
 settings:{title:'Location is off for Load Bear',text:<>To be reminded near your shops: in Settings, tap <strong>Location</strong>, choose <strong>Always</strong> and keep <strong>Precise Location</strong> on.</>},
 always:{title:'One more step for shop reminders',text:<>So Bear can remind you even when Load Bear is closed: in Settings, tap <strong>Location</strong> and choose <strong>Always</strong>. Keep <strong>Precise Location</strong> on.</>},
 precise:{title:'One more step for shop reminders',text:<>In Settings, tap <strong>Location</strong> and turn on <strong>Precise Location</strong>, so Bear can tell when you’re at the shop.</>},
 notifications:{title:'Notifications are off for Load Bear',text:<>Reminders can’t pop up until you turn them on: in Settings, tap <strong>Notifications</strong> and turn on <strong>Allow Notifications</strong>.</>},
};

function iosSafariTab(){const ua=navigator.userAgent;const ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return ios&&/Safari\//.test(ua)&&!/CriOS|FxiOS|EdgiOS/.test(ua)&&!(navigator as Navigator&{standalone?:boolean}).standalone&&!matchMedia('(display-mode: standalone)').matches;}
function askedRecently(key=LATER_KEY){try{const t=Number(localStorage.getItem(key)||0);return Date.now()-t<WEEK;}catch{return false;}}

export function ReminderAsk(){
 const [mode,setMode]=useState<Mode>(null);const [busy,setBusy]=useState(false);const [toast,setToast]=useState<string|null>(null);
 const [step,setStep]=useState<PhoneStep|null>(null);
 useEffect(()=>{
  // Not over the first-run tour, and not in automated test browsers unless a test asks for it.
  const q=new URLSearchParams(window.location.search);if(q.get('tour')==='1')return;
  let forced=false;try{forced=!!localStorage.getItem('bear-test-reminder-ask');}catch{/* no storage */}
  if(navigator.webdriver&&!forced)return;
  let cancelled=false;
  // In the iPhone app: check again whenever she comes back (from Settings, or iOS's own prompt), and go away once all is on.
  const recheck=async(first:boolean)=>{const i=await nativeInfo().catch(()=>null);if(!i||cancelled)return;const s=phoneStep(i);
   setStep(s);setMode(m=>s?(m==='phone'||(first&&!askedRecently(PHONE_LATER_KEY))?'phone':m):(m==='phone'?null:m));};
  const onVisible=()=>{if(document.visibilityState==='visible'&&isNativeApp())void recheck(false);};
  document.addEventListener('visibilitychange',onVisible);
  const t=setTimeout(async()=>{   // after the opening splash
   if(isNativeApp()){await recheck(true);return;}
   if(needsAppUpdate()){if(!askedRecently(PHONE_LATER_KEY)&&!cancelled)setMode('update');return;}
   if(notificationsSupported()){
    if(Notification.permission==='granted'){const push=await apiGet<PushInfo>('/api/bear/push').catch(()=>null);if(push&&push.available&&!push.subscriptions)subscribeThisDevice(push).catch(()=>{});return;}
    if(Notification.permission==='default'&&!askedRecently()&&!cancelled)setMode('ask');
    return;}
   if(iosSafariTab()&&!askedRecently()&&!cancelled)setMode('ios');
  },2300);
  return()=>{cancelled=true;clearTimeout(t);document.removeEventListener('visibilitychange',onVisible);};
 },[]);
 const later=()=>{try{localStorage.setItem(mode==='phone'||mode==='update'?PHONE_LATER_KEY:LATER_KEY,String(Date.now()));}catch{/* no storage */}setMode(null);};
 async function yes(){setBusy(true);try{const r=await turnOnReminders();setToast(r.message);}finally{setBusy(false);setMode(null);}}
 async function phoneYes(){setBusy(true);
  try{const i=await enablePlaceReminders();const s=phoneStep(i);setStep(s);
   if(!s){setMode(null);setToast('All set. Bear will remind you when things are due, and when you’re near your shops.');}}
  catch{setToast('That didn’t work. Try again from Settings → Places.');setMode(null);}
  finally{setBusy(false);}}
 if(mode==='phone'&&step){const c=PHONE_TEXT[step];
  return <>
   <aside className="reminder-ask" role="region" aria-labelledby="reminder-ask-title" data-step={step}>
    <h2 id="reminder-ask-title" className="reminder-ask-title">{c.title}</h2>
    <p className="reminder-ask-text">{c.text}</p>
    <div className="reminder-ask-actions">
     <button type="button" className="one-thing-link" onClick={later}>Not now</button>
     {step==='ask'?<button type="button" className="btn coral sm" disabled={busy} onClick={phoneYes}>{busy?'One moment…':'Turn on'}</button>
      :<button type="button" className="btn coral sm" onClick={()=>{openSettings().catch(()=>{});}}>Open Settings</button>}
    </div>
   </aside>
   <Toast message={toast} onDone={()=>setToast(null)}/>
  </>;}
 if(mode==='update')return <>
  <aside className="reminder-ask" role="region" aria-labelledby="reminder-ask-title" data-step="update">
   <h2 id="reminder-ask-title" className="reminder-ask-title">Update Load Bear for reminders</h2>
   <p className="reminder-ask-text">This version of the app can’t use your location or send reminders. Update Load Bear in the <strong>App Store</strong> (or TestFlight, if that’s where you got it), then open it again.</p>
   <div className="reminder-ask-actions">
    <button type="button" className="one-thing-link" onClick={later}>Not now</button>
    <a className="btn coral sm" href="itms-apps://apps.apple.com/">Open App Store</a>
   </div>
  </aside>
 </>;
 return <>
  {mode&&mode!=='phone'&&<aside className="reminder-ask" role="region" aria-labelledby="reminder-ask-title">
   <h2 id="reminder-ask-title" className="reminder-ask-title">Can Bear send you reminders?</h2>
   {mode==='ask'
    ?<p className="reminder-ask-text">Only when something is due or needs you.</p>
    :<p className="reminder-ask-text">On iPhone, reminders need Load Bear on your Home Screen: tap Share, then <strong>Add to Home Screen</strong>, and open it from there.</p>}
   <div className="reminder-ask-actions">
    <button type="button" className="one-thing-link" onClick={later}>Not now</button>
    {mode==='ask'?<button type="button" className="btn coral sm" disabled={busy} onClick={yes}>{busy?'One moment…':'Yes, remind me'}</button>
     :<button type="button" className="btn coral sm" onClick={later}>Got it</button>}
   </div>
  </aside>}
  <Toast message={toast} onDone={()=>setToast(null)}/>
 </>;
}
