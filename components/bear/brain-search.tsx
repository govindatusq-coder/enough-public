'use client';
// Bear Brain search: a keyword and/or a due date, across current or completed tasks. Results open the task.
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import type {SearchHit} from '@/lib/bear/services/search';

type Status='current'|'completed'|'all';type Due='any'|'overdue'|'today'|'week'|'next30'|'none'|'range';
const DUE:[Due,string][]=[['any','Any date'],['overdue','Overdue'],['today','Due today'],['week','Due this week'],['next30','Next 30 days'],['none','No due date'],['range','Choose dates']];

export function BrainSearch(){
 const [q,setQ]=useState('');const [status,setStatus]=useState<Status>('current');const [due,setDue]=useState<Due>('any');const [from,setFrom]=useState('');const [to,setTo]=useState('');
 const [res,setRes]=useState<{results:SearchHit[];total:number}|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const active=q.trim().length>0||due!=='any'||status!=='current';
 useEffect(()=>{if(!active)return;
  const t=setTimeout(async()=>{setBusy(true);setErr(null);
   const p=new URLSearchParams({q:q.trim(),status,due});if(due==='range'){if(from)p.set('from',from);if(to)p.set('to',to);}
   try{setRes(await apiGet<{results:SearchHit[];total:number}>(`/api/bear/search?${p}`));}catch(e){setErr((e as Error).message);}finally{setBusy(false);}},250);
  return()=>clearTimeout(t);},[q,status,due,from,to,active]);
 const when=(h:SearchHit)=>h.status==='completed'?`Done ${h.completedAt?formatAU(h.completedAt.slice(0,10),'short'):''}`:h.dueAt?`Due ${formatAU(h.dueAt,'short')}${h.dueTime?` ${h.dueTime}`:''}`:'No due date';
 return <section className="v2-card brain-search" aria-label="Search">
  <input className="v2-search" autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder="Search by word, e.g. passport, school, Ava" aria-label="Search words" enterKeyHint="search"/>
  <div className="v2-filters" role="radiogroup" aria-label="Which tasks">{([['current','Current'],['completed','Completed'],['all','All']] as [Status,string][]).map(([k,l])=>
   <button key={k} type="button" role="radio" aria-checked={status===k} className={`chip${status===k?' on':''}`} onClick={()=>setStatus(k)}>{l}</button>)}</div>
  <label className="small brain-search-due">Due date <select value={due} onChange={e=>setDue(e.target.value as Due)} aria-label="Due date">{DUE.filter(([k])=>!(status==='completed'&&k==='overdue')).map(([k,l])=><option key={k} value={k}>{l}</option>)}</select></label>
  {due==='range'&&<div className="brain-search-range"><label className="small">From<input type="date" value={from} onChange={e=>setFrom(e.target.value)}/></label><label className="small">To<input type="date" value={to} onChange={e=>setTo(e.target.value)}/></label></div>}
  {!active&&<p className="faint small" style={{padding:'8px 4px'}}>Type a word, or pick a due date or Completed.</p>}
  {busy&&!res&&<p className="faint small" style={{padding:'8px 4px'}}>Searching…</p>}
  {err&&<p className="note coral small" role="alert">{err}</p>}
  {res&&active&&(res.results.length?<>
   <p className="small muted" style={{padding:'6px 4px 0'}} role="status">{res.total} {res.total===1?'match':'matches'}{res.total>res.results.length?` (showing ${res.results.length})`:''}</p>
   <ul className="v2-plist">{res.results.map(h=><li key={h.id}><Link href={`/bear/brain/${h.id}`} className="v2-prow">
    <i className="v2-dot" style={{background:h.status==='completed'?'#A9B4C2':'var(--coral)'}} aria-hidden="true"/>
    <span className="v2-prow-main"><strong>{h.status==='completed'?<span className="crossed-off">{h.title}</span>:h.title}</strong>
     <span>{[h.list?`${h.list.icon} ${h.list.title}`:null,when(h),h.matched?`matched in ${h.matched}`:null].filter(Boolean).join(' · ')}</span></span></Link></li>)}</ul></>
   :<p className="faint" style={{padding:'14px 4px'}} role="status">Nothing matches that.</p>)}
 </section>;
}
