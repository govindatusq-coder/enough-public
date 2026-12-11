'use client';
// Inside a list of related jobs: how far along it is, the one thing to do next (and why), what's waiting on someone else,
// what usually comes next once things are done, and what's already been ticked off. Bear keeps track so she doesn't have to.
import {useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {apiSend} from '@/lib/bear/client';
import type {ListProgress} from '@/lib/bear/lists/progress';

export function ListProgressCard({listId,title,progress,openIds,onAdded,say}:{listId:string;title:string;progress:ListProgress;openIds:string;onAdded:()=>void;say:(text:string)=>void}){
 const [p,setP]=useState(progress);const [busy,setBusy]=useState<string|null>(null);const [looking,setLooking]=useState(false);const [allDone,setAllDone]=useState(false);
 const asked=useRef<string|null>(null);
 // A fresh look from Bear Brain (after a reload) replaces what's shown.
 const [prev,setPrev]=useState(progress);if(prev!==progress){setPrev(progress);setP(progress);}
 // Once per look at the list as it stands: Bear's AI is asked to look it over when the list has changed since it last did.
 useEffect(()=>{if(asked.current===openIds)return;const first=asked.current===null;asked.current=openIds;
  if(first&&progress.fresh)return;
  let live=true;queueMicrotask(()=>{if(live)setLooking(true);});
  apiSend<ListProgress|{gone:true}>('/api/bear/lists/coach',{listId}).then(r=>{if(live&&'tracks' in r)setP(r);}).catch(()=>{/* the rules' answer stands */}).finally(()=>{if(live)setLooking(false);});
  return ()=>{live=false;};
 },[listId,openIds,progress.fresh]);
 async function add(step:string){setBusy(step);try{await apiSend('/api/bear/board/add',{title:step,listId});say(`Added to ${title}.`);onAdded();}catch(e){say((e as Error).message);}finally{setBusy(null);}}
 async function notNeeded(step:string){setBusy(step);try{const r=await apiSend<ListProgress|{gone:true}>('/api/bear/lists/coach',{listId,dismiss:step});if('tracks' in r)setP(r);}catch(e){say((e as Error).message);}finally{setBusy(null);}}
 const doneCount=p.total-p.left;const pct=p.total?Math.round(doneCount/p.total*100):0;
 const shownDone=allDone?p.done:p.done.slice(0,4);
 return <div className="lp" aria-live="polite">
  <div className="lp-bar-row"><span className="lp-count">{p.allDone?'All done':`${doneCount} of ${p.total} done`}</span>
   <span className="lp-bar" role="progressbar" aria-label={`${title} progress`} aria-valuemin={0} aria-valuemax={p.total} aria-valuenow={doneCount}><i style={{width:`${pct}%`}}/></span></div>
  {p.next&&<Link href={`/bear/brain/${p.next.taskId}`} className="lp-next">
   <span className="lp-label">Next</span><span className="lp-next-title">{p.next.title}</span><span className="lp-why">{p.next.why}</span>
  </Link>}
  {!p.next&&!p.allDone&&!!p.waiting.length&&<p className="lp-why lp-pad">Everything left is waiting on someone else. Bear will keep an eye on it.</p>}
  {p.allDone&&!p.suggest.length&&<p className="lp-why lp-pad">Everything on {title} is done. Bear will archive it, so it’s nothing more to hold in your head.</p>}
  {p.allDone&&!!p.suggest.length&&<p className="lp-why lp-pad">Everything on {title} is done. Bear will archive it in a couple of days, once you’ve had a chance to look at what usually comes next.</p>}
  {!!p.waiting.length&&<p className="lp-waiting"><span className="lp-label">Waiting on</span> {p.waiting.map(w=>w.title).join(' · ')}</p>}
  {!!p.suggest.length&&<div className="lp-suggest"><span className="lp-label">{p.allDone?'What usually comes next':'Also worth doing'}</span>
   {p.suggest.map(s=><div key={s.title} className="lp-step"><div><b>{s.title}</b><span className="lp-why">{s.why}</span></div>
    <div className="lp-step-actions"><button type="button" className="lp-btn" disabled={!!busy} onClick={()=>add(s.title)}>Add</button><button type="button" className="lp-btn ghost" disabled={!!busy} onClick={()=>notNeeded(s.title)}>Not needed</button></div></div>)}
  </div>}
  {looking&&<p className="lp-why lp-pad">Bear is looking over the list…</p>}
  {!!p.done.length&&<div className="lp-done"><span className="lp-label">Done</span>
   <ul>{shownDone.map(d=><li key={d.id}><span aria-hidden="true">✓</span> {d.title}</li>)}</ul>
   {p.done.length>4&&!allDone&&<button type="button" className="lp-more" onClick={()=>setAllDone(true)}>Show all {p.done.length}</button>}
  </div>}
 </div>;
}
