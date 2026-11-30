'use client';
import {useEffect,useState} from 'react';
import {apiGet} from '@/lib/bear/client';
import {notificationsSupported,subscribeThisDevice,turnOnReminders,type PushInfo} from '@/lib/bear/client-reminders';
import {Toast} from '@/components/bear/ui';

// On opening the app: if this device hasn't been asked yet, a small card asks to send reminders. Browsers only show their
// permission prompt after a tap, so the card's button is what asks. "Not now" waits a week before asking again. If she
// already said yes on this device but push isn't set up here yet, it's set up quietly (no question).
// On an iPhone in Safari (not added to the Home Screen) the browser can't send notifications at all, so it says how instead.
const LATER_KEY='bear-reminders-later',WEEK=7*24*60*60*1000;
type Mode='ask'|'ios'|null;

function iosSafariTab(){const ua=navigator.userAgent;const ios=/iPad|iPhone|iPod/.test(ua)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 return ios&&/Safari\//.test(ua)&&!/CriOS|FxiOS|EdgiOS/.test(ua)&&!(navigator as Navigator&{standalone?:boolean}).standalone&&!matchMedia('(display-mode: standalone)').matches;}
function askedRecently(){try{const t=Number(localStorage.getItem(LATER_KEY)||0);return Date.now()-t<WEEK;}catch{return false;}}

export function ReminderAsk(){
 const [mode,setMode]=useState<Mode>(null);const [busy,setBusy]=useState(false);const [toast,setToast]=useState<string|null>(null);
 useEffect(()=>{
  // Not over the first-run tour, and not in automated test browsers unless a test asks for it.
  const q=new URLSearchParams(window.location.search);if(q.get('tour')==='1')return;
  let forced=false;try{forced=!!localStorage.getItem('bear-test-reminder-ask');}catch{/* no storage */}
  if(navigator.webdriver&&!forced)return;
  let cancelled=false;
  const t=setTimeout(async()=>{   // after the opening splash
   if(notificationsSupported()){
    if(Notification.permission==='granted'){const push=await apiGet<PushInfo>('/api/bear/push').catch(()=>null);if(push&&push.available&&!push.subscriptions)subscribeThisDevice(push).catch(()=>{});return;}
    if(Notification.permission==='default'&&!askedRecently()&&!cancelled)setMode('ask');
    return;}
   if(iosSafariTab()&&!askedRecently()&&!cancelled)setMode('ios');
  },2300);
  return()=>{cancelled=true;clearTimeout(t);};
 },[]);
 const later=()=>{try{localStorage.setItem(LATER_KEY,String(Date.now()));}catch{/* no storage */}setMode(null);};
 async function yes(){setBusy(true);try{const r=await turnOnReminders();setToast(r.message);}finally{setBusy(false);setMode(null);}}
 return <>
  {mode&&<aside className="reminder-ask" role="region" aria-labelledby="reminder-ask-title">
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
