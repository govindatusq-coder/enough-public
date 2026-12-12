'use client';
// A short spotlight walk-through over a screen, shown the first time someone gets there (once per device), skippable at any point.
// Each step highlights one thing on the screen (found by a data-tour attribute) and says, in a line or two, what it does.
import {useCallback,useEffect,useLayoutEffect,useState} from 'react';

export interface SpotStep{target:string;title:string;text:string}
type Box={top:number;left:number;width:number;height:number};

export function Spotlight({id,steps}:{id:string;steps:SpotStep[]}){
 const key=`bear-spot-${id}`;
 const [on,setOn]=useState(false);const [i,setI]=useState(0);const [box,setBox]=useState<Box|null>(null);
 useEffect(()=>{let seen=false,forced=false;try{seen=!!localStorage.getItem(key);forced=!!localStorage.getItem('bear-test-spotlight');}catch{/* no storage: show it */}
  // Not over automated test browsers unless a test asks for it.
  if(seen||(navigator.webdriver&&!forced))return;const t=setTimeout(()=>setOn(true),350);return()=>clearTimeout(t);},[key]);
 // Another prompt comes first (the tour of the navigation bar after onboarding, the AI question, the reminders question):
 // this waits behind it and carries on when it closes.
 const [blocked,setBlocked]=useState(false);
 useEffect(()=>{if(!on)return;const tick=()=>setBlocked(!!document.querySelector('[aria-modal="true"]:not(.spotlight)'));tick();const t=setInterval(tick,400);return()=>clearInterval(t);},[on]);
 const close=useCallback(()=>{setOn(false);try{localStorage.setItem(key,new Date().toISOString());}catch{/* fine */}},[key]);
 const measure=useCallback(()=>{const el=document.querySelector<HTMLElement>(`[data-tour="${steps[i]?.target}"]`);
  if(!el){setBox(null);return;}el.scrollIntoView({block:'center',behavior:'instant' as ScrollBehavior});const r=el.getBoundingClientRect();const pad=8;
  setBox({top:r.top-pad,left:r.left-pad,width:r.width+pad*2,height:r.height+pad*2});},[i,steps]);
 useLayoutEffect(()=>{if(!on||blocked)return;const raf=requestAnimationFrame(measure);window.addEventListener('resize',measure);
  return()=>{cancelAnimationFrame(raf);window.removeEventListener('resize',measure);};},[on,blocked,measure]);
 useEffect(()=>{if(!on||blocked)return;const k=(e:KeyboardEvent)=>{if(e.key==='Escape')close();};window.addEventListener('keydown',k);return()=>window.removeEventListener('keydown',k);},[on,blocked,close]);
 if(!on||blocked||!steps.length)return null;
 const s=steps[i];const last=i===steps.length-1;
 const vh=typeof window!=='undefined'?window.innerHeight:800;const above=!!box&&box.top>vh/2;
 const note:React.CSSProperties=box?(above?{bottom:vh-box.top+14}:{top:box.top+box.height+14}):{top:'40%'};
 return <div className="coach spotlight" role="dialog" aria-modal="true" aria-labelledby="spot-title">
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
 </div>;
}
