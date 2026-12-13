'use client';
// A short spotlight walk-through over a screen, shown the first time someone gets there (once per account, kept on the
// profile so a new account on the same phone sees it too), skippable at any point. Each step highlights one thing on the
// screen (found by a data-tour attribute) and says, in a line or two, what it does.
import {useCallback,useEffect,useLayoutEffect,useState} from 'react';
import {createPortal} from 'react-dom';
import {apiGet,apiSend} from '@/lib/bear/client';

// `enter` runs as a step starts (open a list, open a task's options so they can be shown); `opens` says that step opens a
// sheet itself, so the walk-through doesn't wait behind it. `fallback` is highlighted when `target` isn't on the screen.
// `optional` steps are left out when what they point at isn't on the screen when the walk-through starts.
export interface SpotStep{target:string;title:string;text:string;fallback?:string;enter?:()=>void;opens?:boolean;optional?:boolean}
type Box={top:number;left:number;width:number;height:number};
const shown=(t:string)=>{const el=document.querySelector<HTMLElement>(`[data-tour="${t}"]`);return !!el&&el.getBoundingClientRect().height>0;};

export function Spotlight({id,steps,onDone}:{id:string;steps:SpotStep[];onDone?:()=>void}){
 const [on,setOn]=useState(false);const [i,setI]=useState(0);const [box,setBox]=useState<Box|null>(null);
 useEffect(()=>{let forced=false;try{forced=!!localStorage.getItem('bear-test-spotlight');}catch{/* no storage */}
  // Not over automated test browsers unless a test asks for it.
  if(navigator.webdriver&&!forced)return;let gone=false;let t:ReturnType<typeof setTimeout>|undefined;
  apiGet<{profile:{spotsSeen?:Record<string,string>|null}}>('/api/bear/profile').then(({profile})=>{if(gone||profile.spotsSeen?.[id])return;
   t=setTimeout(()=>{if(!gone)setOn(true);},500);}).catch(()=>null);
  return()=>{gone=true;if(t)clearTimeout(t);};},[id]);
 // Another prompt comes first (the tour of the navigation bar after onboarding, the AI question, the reminders question):
 // this waits behind it and carries on when it closes.
 const [blocked,setBlocked]=useState(false);
 const opens=!!steps[i]?.opens;
 useEffect(()=>{if(!on)return;const tick=()=>setBlocked(!opens&&(!!document.querySelector('[aria-modal="true"]:not(.spotlight)')||new URLSearchParams(window.location.search).get('tour')==='1'));tick();const t=setInterval(tick,400);return()=>clearInterval(t);},[on,opens]);
 const enter=steps[i]?.enter;useEffect(()=>{if(on&&!blocked)enter?.();},[on,blocked,enter]);
 // Seen (finished or skipped): kept on the profile, so it isn't shown again on any device for this account.
 const close=useCallback(()=>{setOn(false);onDone?.();apiSend('/api/bear/profile',{spotSeen:id},'PUT').catch(()=>null);},[id,onDone]);
 const measure=useCallback(()=>{const find=(t?:string)=>t?document.querySelector<HTMLElement>(`[data-tour="${t}"]`):null;const el=find(steps[i]?.target)||find(steps[i]?.fallback);
  if(!el){setBox(null);return;}el.scrollIntoView({block:'center',behavior:'instant' as ScrollBehavior});const r=el.getBoundingClientRect();const pad=8;
  setBox({top:r.top-pad,left:r.left-pad,width:r.width+pad*2,height:r.height+pad*2});},[i,steps]);
 // Measured again a moment later too: a list or a sheet the step opened takes a frame or two to appear.
 useLayoutEffect(()=>{if(!on||blocked)return;const raf=requestAnimationFrame(measure);const t1=setTimeout(measure,180),t2=setTimeout(measure,480);window.addEventListener('resize',measure);
  return()=>{cancelAnimationFrame(raf);clearTimeout(t1);clearTimeout(t2);window.removeEventListener('resize',measure);};},[on,blocked,measure]);
 useEffect(()=>{if(!on||blocked)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[on,blocked,close]);
 if(!on||blocked||!steps.length)return null;
 const s=steps[i];
 // Optional steps whose thing isn't on the screen (no jobs grouped yet, no question today) are passed over.
 const here=steps.map(x=>!x.optional||shown(x.target));const next=here.findIndex((h,k)=>k>i&&h);const last=next<0;
 const count=here.filter(Boolean).length,at=here.slice(0,i+1).filter(Boolean).length;
 const vh=typeof window!=='undefined'?window.innerHeight:800;// The note goes on whichever side of the highlight has more room (a task's options fill the bottom half).
 const above=!!box&&box.top>vh-(box.top+box.height);
 const note:React.CSSProperties=box?(above?{bottom:vh-box.top+14}:{top:box.top+box.height+14}):{top:'40%'};
 // Portalled to the Bear root, like sheets, so it sits above a task's options when a step opens them.
 return createPortal(<div className="coach spotlight" role="dialog" aria-modal="true" aria-labelledby="spot-title">
  {box?<div className="coach-spot" style={{top:box.top,left:box.left,width:box.width,height:box.height}}/>:<div className="coach-dim"/>}
  <div className="coach-note" style={note}>
   <p className="coach-count small muted">{at} of {count}</p>
   <h2 id="spot-title" className="coach-title">{s.title}</h2>
   <p className="coach-text">{s.text}</p>
   <div className="coach-actions">
    {!last&&<button type="button" className="one-thing-link" onClick={close}>Skip</button>}
    <button type="button" className="btn coral sm" autoFocus onClick={()=>last?close():setI(next)}>{last?'Got it':'Next'}</button>
   </div>
  </div>
 </div>,document.getElementById('bear-root')||document.body);
}
