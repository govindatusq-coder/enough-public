'use client';
// "＋ New list" under her lists in Bear Brain: type a name, or tap a common one she doesn't have yet. Bear picks the icon.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import type {Say} from './board';

const COMMON=['Wellbeing','Groceries','Kids','Work','Money','Home','Gift ideas','Packing'];

export function NewList({have,onAdded,say}:{have:string[];onAdded:(id:string)=>void;say:Say}){
 const [name,setName]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const owned=new Set(have.map(h=>h.trim().toLowerCase()));const picks=COMMON.filter(c=>!owned.has(c.toLowerCase())).slice(0,6);
 async function add(title:string){title=title.trim();if(!title)return;setBusy(true);setErr(null);
  try{const r=await apiSend<{list:{id:string;title:string}}>('/api/bear/board/lists',{title});
   say(owned.has(title.toLowerCase())?`You already have ${r.list.title}.`:`Added ${r.list.title}. Tell Drop Bear “${r.list.title}: …” to fill it.`);setName(null);onAdded(r.list.id);}
  catch(e){setErr((e as Error).message||'That didn’t save just now.');}finally{setBusy(false);}}
 if(name===null)return <button type="button" className="new-list-tile" onClick={()=>setName('')}><span aria-hidden="true">＋</span> New list</button>;
 return <div className="new-list-card">
  <form className="new-list-form" onSubmit={e=>{e.preventDefault();void add(name);}}>
   <input value={name} onChange={e=>setName(e.target.value)} placeholder="Name it, e.g. Uni" maxLength={40} autoFocus aria-label="New list name"/>
   <button type="submit" className="btn coral" disabled={!name.trim()||busy}>{busy?'Adding…':'Add'}</button>
  </form>
  {picks.length>0&&<div className="chips new-list-picks">{picks.map(p=><button key={p} type="button" className="chip" disabled={busy} onClick={()=>void add(p)}>{p}</button>)}</div>}
  {err&&<p className="small" role="alert" style={{color:'var(--coral)',margin:0}}>{err}</p>}
  <button type="button" className="link-btn small" onClick={()=>{setName(null);setErr(null);}}>Cancel</button>
 </div>;
}
