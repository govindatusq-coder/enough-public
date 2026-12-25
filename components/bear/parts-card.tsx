'use client';
// A broad thing broken into parts: Bear asks what's involved ("What do you need?", "Which rooms?"), offers a few common
// parts she can tap, and keeps what she adds as a checklist on the task. Ticking the last one finishes it.
// Nothing is added for her, and "It's one job" stops the asking.
import {useEffect,useRef,useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import {parseItemLine} from '@/lib/bear/domain/items';
import type {PartsAsk} from '@/lib/bear/rre/parts';

export interface PartItem{id:string;name:string;quantity:string|null;done:boolean}
const label=(i:PartItem)=>i.quantity?`${i.quantity} ${i.name}`:i.name;
const key=(s:string)=>s.trim().toLowerCase();

export function PartsCard({taskId,parts,items:given,ask,onChanged,say}:{taskId:string;parts:PartsAsk|null;items:PartItem[];ask:boolean;onChanged:()=>void|Promise<void>;say:(t:string)=>void}){
 const [items,setItems]=useState(given);const [text,setText]=useState('');const [busy,setBusy]=useState(false);const input=useRef<HTMLInputElement>(null);
 // A fresh copy from the server (after a save or a reload) replaces the local one.
 const [seen,setSeen]=useState(given);if(seen!==given){setSeen(given);setItems(given);}
 // Opened from "Add what you need" on her list: straight to the box.
 useEffect(()=>{if(ask&&typeof window!=='undefined'&&window.location.hash==='#parts')requestAnimationFrame(()=>{document.getElementById('parts')?.scrollIntoView({block:'start',behavior:'smooth'});input.current?.focus({preventScroll:true});});},[ask]);
 if(!parts&&!items.length)return null;
 const steps=parts?.noun!=='items';
 const save=async(next:PartItem[],was:PartItem[])=>{setItems(next);setBusy(true);
  try{await apiSend(`/api/bear/tasks/${taskId}`,{items:next.map(i=>({...(i.id.startsWith('new:')?{}:{id:i.id}),name:i.name,quantity:i.quantity,estimatedCents:null,done:i.done}))},'PATCH');await onChanged();}
  catch(e){setItems(was);say((e as Error).message||'That didn’t save. Try again.');}finally{setBusy(false);}};
 const add=(raw:string[])=>{const have=new Set(items.map(i=>key(i.name)));const fresh:PartItem[]=[];
  for(const r of raw){const p=parseItemLine(r);if(!p||have.has(key(p.name)))continue;have.add(key(p.name));fresh.push({id:`new:${Math.random().toString(36).slice(2)}`,name:p.name.charAt(0).toUpperCase()+p.name.slice(1),quantity:p.quantity,done:false});}
  if(!fresh.length)return;if(items.length+fresh.length>60){say('That’s plenty for one list. Bear keeps up to 60.');return;}
  void save([...items,...fresh],items);};
 const submit=(e:React.FormEvent)=>{e.preventDefault();const parts=text.split(/\n|,|;/).map(s=>s.trim()).filter(Boolean);if(!parts.length)return;setText('');add(parts);input.current?.focus();};
 const tick=async(i:PartItem)=>{const was=items;const next=items.map(x=>x.id===i.id?{...x,done:!x.done}:x);setItems(next);
  try{await apiSend(`/api/bear/tasks/${taskId}/items`,{itemId:i.id,done:!i.done});await onChanged();}catch{setItems(was);say('That didn’t save. Try again.');}};
 const remove=(i:PartItem)=>void save(items.filter(x=>x.id!==i.id),items);
 const oneJob=async()=>{setBusy(true);try{await apiSend(`/api/bear/tasks/${taskId}`,{oneJob:true},'PATCH');say('Fine: Bear won’t ask about parts for this one.');await onChanged();}catch(e){say((e as Error).message);}finally{setBusy(false);}};
 const left=(parts?.suggest||[]).filter(s=>!items.some(i=>key(i.name)===key(s)));
 const done=items.filter(i=>i.done).length;
 return <section id="parts" className={`v2-card v2-sec parts-card${ask?' asking':''}`} aria-labelledby="parts-h">
  <h2 id="parts-h" className="v2-h3">{items.length?(steps?'The parts':'Your list'):parts!.ask}{items.length>0&&<span className="parts-tally">{done} of {items.length} done</span>}</h2>
  {!items.length&&parts&&<p className="small">{parts.hint}</p>}
  {items.length>0&&<ul className="parts-list">{items.map(i=><li key={i.id} className={i.done?'done':undefined}>
   <button type="button" className={`b-check${i.done?' on':''}`} role="checkbox" aria-checked={i.done} aria-label={`${i.done?'Not done':'Done'}: ${label(i)}`} disabled={i.id.startsWith('new:')} onClick={()=>void tick(i)}><span/></button>
   <span className="parts-name">{label(i)}</span>
   <button type="button" className="parts-x" aria-label={`Remove ${label(i)}`} disabled={busy} onClick={()=>remove(i)}>×</button>
  </li>)}</ul>}
  <form className="parts-add" onSubmit={submit}>
   <label className="sr-only" htmlFor="parts-in">{steps?'Add a part':'Add something'}</label>
   <input id="parts-in" ref={input} className="b-edit" value={text} maxLength={300} placeholder={parts?.placeholder||'Add another'} onChange={e=>setText(e.target.value)}/>
   <button type="submit" className="btn coral sm" disabled={!text.trim()}>Add</button>
  </form>
  {left.length>0&&<><p className="tiny muted" style={{marginTop:10}}>{items.length?'More ideas':'Tap to add'}</p>
   <div className="chips parts-chips">{left.map(s=><button key={s} type="button" className="chip" onClick={()=>add([s])}>＋ {s}</button>)}</div></>}
  {!items.length&&ask&&<p style={{marginTop:10}}><button type="button" className="linklike small" disabled={busy} onClick={()=>void oneJob()}>It’s one job, no parts</button></p>}
 </section>;
}
