'use client';
// Bear Brain's "Done any of these?": the few things she has probably done (due in the last few days, or Bear reminded her),
// each one tap to tick off (with Undo) or "Not yet". Bear never ticks anything off by itself. Hidden when there's nothing.
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {confetti} from '@/components/bear/celebrate';
import type {Checkin} from '@/lib/bear/services/checkin';

export function DoneCard({say,onChanged}:{say:(text:string,undo?:()=>void)=>void;onChanged:()=>void}){
 const [items,setItems]=useState<Checkin[]|null>(null);const [busy,setBusy]=useState<string|null>(null);
 const load=useCallback(()=>apiGet<{items:Checkin[]}>('/api/bear/checkin').then(r=>setItems(r.items)).catch(()=>setItems([])),[]);
 useEffect(()=>{void load();},[load]);
 async function tick(c:Checkin,e:React.MouseEvent<HTMLButtonElement>){const from=e.currentTarget;setBusy(c.taskId);
  try{await apiSend(`/api/bear/tasks/${encodeURIComponent(c.taskId)}/complete`,{method:null});confetti(from);
   setItems(x=>(x||[]).filter(i=>i.taskId!==c.taskId));onChanged();
   say(`Ticked off: ${c.title}`,()=>{apiSend(`/api/bear/tasks/${encodeURIComponent(c.taskId)}/reopen`,{}).then(()=>{onChanged();void load();}).catch(()=>{});});}
  catch{say('That didn’t save. Try again.');}finally{setBusy(null);}}
 function notYet(c:Checkin){setItems(x=>(x||[]).filter(i=>i.taskId!==c.taskId));apiSend('/api/bear/checkin',{taskId:c.taskId},'PUT').catch(()=>{});}
 if(!items?.length)return null;
 return <section className="v2-card done-card" aria-labelledby="done-h">
  <h2 id="done-h" className="v2-h3">Done any of these?</h2>
  <p className="tiny muted" style={{margin:'2px 0 8px'}}>Tick them off and they’re off your mind.</p>
  <ul className="done-list">{items.map(c=><li key={c.taskId} className="done-row">
   <button type="button" className="done-tick" aria-label={`Done: ${c.title}`} disabled={busy===c.taskId} onClick={e=>void tick(c,e)}><span aria-hidden="true">✓</span></button>
   <Link href={c.url} className="done-text"><strong>{c.title}</strong><span>{c.reason}</span></Link>
   <button type="button" className="done-later" onClick={()=>notYet(c)}>Not yet</button>
  </li>)}</ul>
 </section>;
}
