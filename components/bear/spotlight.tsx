'use client';
// A short spotlight walk-through over a screen, shown the first time someone gets there (once per device), skippable at any point.
// Each step highlights one thing on the screen (found by a data-tour attribute) and says, in a line or two, what it does.
import {useCallback,useEffect,useLayoutEffect,useState} from 'react';
import {createPortal} from 'react-dom';

// `enter` runs as a step starts (open a list, open a task's options so they can be shown); `opens` says that step opens a
// sheet itself, so the walk-through doesn't wait behind it. `fallback` is highlighted when `target` isn't on the screen.
export interface SpotStep{target:string;title:string;text:string;fallback?:string;enter?:()=>void;opens?:boolean}
type Box={top:number;left:number;width:number;height:number};

export function Spotlight({id,steps,onDone}:{id:string;steps:SpotStep[];onDone?:()=>void}){
 const key=`bear-spot-${id}`;
 const [on,setOn]=useState(false);const [i,setI]=useState(0);const [box,setBox]=useState<Box|null>(null);
 useEffect(()=>{let seen=false,forced=false;try{seen=!!localStorage.getItem(key);forced=!!localStorage.getItem('bear-test-spotlight');}catch{/* no storage: show it */}
  // Not over automated test browsers unless a test asks for it.
  if(seen||(navigator.webdriver&&!forced))return;const t=setTimeout(()=>setOn(true),350);return()=>clearTimeout(t);},[key]);
 // Another prompt comes first (the tour of the navigation bar after onboarding, the AI question, the reminders question):
 // this waits behind it and carries on when it closes.
 const [blocked,setBlocked]=useState(false);
 const opens=!!steps[i]?.opens;
 useEffect(()=>{if(!on)return;const tick=()=>setBlocked(!opens&&!!document.querySelector('[aria-modal="true"]:not(.spotlight)'));tick();const t=setInterval(tick,400);return()=>clearInterval(t);},[on,opens]);
 const enter=steps[i]?.enter;useEffect(()=>{if(on&&!blocked)enter?.();},[on,blocked,enter]);
 const close=useCallback(()=>{setOn(false);onDone?.();try{localStorage.setItem(key,new Date().toISOString());}catch{/* fine */}},[key,onDone]);
 const measure=useCallback(()=>{const find=(t?:string)=>t?document.querySelector<HTMLElement>(`[data-tour="${t}"]`):null;const el=find(steps[i]?.target)||find(steps[i]?.fallback);
  if(!el){setBox(null);return;}el.scrollIntoView({block:'center',behavior:'instant' as ScrollBehavior});const r=el.getBoundingClientRect();const pad=8;
  setBox({top:r.top-pad,left:r.left-pad,width:r.width+pad*2,height:r.height+pad*2});},[i,steps]);
 // Measured again a moment later too: a list or a sheet the step opened takes a frame or two to appear.
 useLayoutEffect(()=>{if(!on||blocked)return;const raf=requestAnimationFrame(measure);const t1=setTimeout(measure,180),t2=setTimeout(measure,480);window.addEventListener('resize',measure);
  return()=>{cancelAnimationFrame(raf);clearTimeout(t1);clearTimeout(t2);window.removeEventListener('resize',measure);};},[on,blocked,measure]);
 useEffect(()=>{if(!on||blocked)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[on,blocked,close]);
 if(!on||blocked||!steps.length)return null;
 const s=steps[i];const last=i===steps.length-1;
 const vh=typeof window!=='undefined'?window.innerHeight:800;// The note goes on whichever side of the highlight has more room (a task's options fill the bottom half).
 const above=!!box&&box.top>vh-(box.top+box.height);
 const note:React.CSSProperties=box?(above?{bottom:vh-box.top+14}:{top:box.top+box.height+14}):{top:'40%'};
 // Portalled to the Bear root, like sheets, so it sits above a task's options when a step opens them.
 return createPortal(<div className="coach spotlight" role="dialog" aria-modal="true" aria-labelledby="spot-title">
  {box?<div className="coach-spot" style={{top:box.top,left:box.left,width:box.width,height:box.height}}/>:<div className="coach-dim"/>}
  <div className="coach-note" style={note}>
   <p className="coach-count small muted">{i+1} of {steps.length}</p>
   <h2 id="spot-title" className="coach-title">{s.title}</h2>
   <p className="coach-text">{s.text}</p>
   <div className="coach-actions">
    {!last&&<button type="button" className="one-thing-link" onClick={close}>Skip</button>}
    <button type="button" className="btn coral sm" autoFocus onClick={()=>last?close():setI(i+1)}>{last?'Got it':'Next'}</button>
   </div>
  </div>
 </div>,document.getElementById('bear-root')||document.body);
}
