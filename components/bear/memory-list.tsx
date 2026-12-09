'use client';
// What Bear remembers about her life: each item with where it came from and when Bear forgets it, and a way to forget it now.
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import type {ContextItem} from '@/lib/bear/memory/context';
type View={items:ContextItem[];historyDays:number};
const day=(iso:string)=>new Date(iso).toLocaleDateString('en-AU',{day:'numeric',month:'short',year:'numeric'});
export function MemoryList(){
 const [v,setV]=useState<View|null>(null);const [busy,setBusy]=useState<string|null>(null);const [note,setNote]=useState<string|null>(null);
 useEffect(()=>{apiGet<View>('/api/bear/memory').then(setV).catch(()=>{});},[]);
 async function forget(it:ContextItem){setBusy(it.id);try{setV(await apiSend<View>('/api/bear/memory',{id:it.id},'DELETE'));setNote('Forgotten. Bear won’t use it again.');}catch{setNote('That didn’t work. Try again in a moment.');}finally{setBusy(null);}}
 if(!v)return null;
 return <section className="section" aria-labelledby="mem-h"><p className="eyebrow" id="mem-h">What you’ve told Bear</p>
  {v.items.length===0?<p className="faint">Nothing yet. When you mention someone (“Gavin is my manager”) or let a form keep your details, it shows here.</p>:
  <ul className="share-list">{v.items.map(it=><li key={it.id} className="share-card glass" style={{display:'flex',gap:10,alignItems:'center'}}>
   <div style={{flex:1}}><strong>{it.text}</strong>{it.detail&&<p className="tiny">{it.detail}</p>}
    <p className="tiny muted">{it.source}{it.at?` · ${day(it.at)}`:''} · {it.expiresAt?`Bear forgets this on ${day(it.expiresAt)}`:'Kept until you remove it'}</p></div>
   <button type="button" className="btn ghost sm" disabled={busy===it.id} onClick={()=>forget(it)} aria-label={`Forget: ${it.text}`}>Forget</button></li>)}</ul>}
  <p className="tiny muted" style={{marginTop:8}}>Jobs you’ve finished are looked back on for {Math.round(v.historyDays/365)} years to fill in details like who you saw last time, and not after that.</p>
  {note&&<p className="note teal" role="status" style={{marginTop:10}}>{note}</p>}
 </section>;
}
