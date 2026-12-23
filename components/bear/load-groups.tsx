'use client';
// Lighten Load, under the three choices: her load at a glance, in four groups (Ready for you, Due now, Hand it off, Still
// waiting). Each folds away until tapped and only groups with something in them show. A thing opens its task; "Hand it off"
// opens the ask with the person she named already filled in. Everything here can be dismissed (it stays in Bear Brain). A draft Bear has ready opens in her own Mail or Messages; Bear
// never sends anything itself.
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend,peek} from '@/lib/bear/client';
import type {LoadGroup,LoadGroupKey} from '@/lib/bear/rre/load-groups';
import type {Missed} from '@/lib/bear/rre/missed';
import {Icon} from './v2';
import {SendDraftButton,SentNote} from './send-draft';
import {pulse} from './feel';

const DOT:Record<LoadGroupKey,string>={ready:'#3FA77A',due:'var(--coral)',handoff:'#F0A030',waiting:'#A9B4C2'};
const HINT:Record<LoadGroupKey,string>={ready:'Bear has done its part. You just check it.',due:'Past its date, today or tomorrow.',handoff:'Someone else could take these. Tap one to ask them.',waiting:'Nothing for you to do until they come back.'};

export function LoadGroups(){
 const [groups,setGroups]=useState<LoadGroup[]|null>(()=>peek<{groups:LoadGroup[]}>('/api/bear/rre/load')?.groups||null);const [open,setOpen]=useState<LoadGroupKey|null>(null);const [more,setMore]=useState<LoadGroupKey|null>(null);const [sent,setSent]=useState<string|null>(null);
 const [missed,setMissed]=useState<Missed[]>(()=>peek<{missed?:Missed[]}>('/api/bear/rre/load')?.missed||[]);const [setAside,setSetAside]=useState<string|null>(null);const [busy,setBusy]=useState<string|null>(null);const [err,setErr]=useState<string|null>(null);
 const load=()=>apiGet<{groups:LoadGroup[];missed?:Missed[]}>('/api/bear/rre/load').then(r=>{setGroups(r.groups);setMissed(r.missed||[]);}).catch(()=>setGroups(g=>g||[]));
 useEffect(()=>{void load();},[]);
 // Dismiss: Bear's draft or prep is set aside (the job itself stays in Bear Brain), and Bear won't make it again by itself.
 async function dismiss(id:string,title:string){setBusy(id);setErr(null);
  try{await apiSend(`/api/bear/rre/${id}/report`,{action:'dismiss'});setSetAside(title);pulse(null,'light');await load();}catch{setErr('That didn’t go through. Try again.');}finally{setBusy(null);}}
 // Dismiss anything else here: it leaves Lighten Load (the job stays in Bear Brain). Undo brings it back.
 const [hidden,setHidden]=useState<{ids:string[];group:string;title:string}|null>(null);
 async function hide(ids:string[],group:string,title:string,undo=false){setBusy(ids[0]);setErr(null);
  try{const r=await apiSend<{groups:LoadGroup[];missed?:Missed[]}>('/api/bear/rre/load',{ids,group,...(undo?{undo:true}:{})});setGroups(r.groups);setMissed(r.missed||[]);setHidden(undo?null:{ids,group,title});pulse(null,'light');}
  catch{setErr('That didn’t go through. Try again.');}finally{setBusy(null);}}
 if(!groups?.length&&!sent&&!missed.length&&!setAside&&!hidden)return null;
 return <section className="gm-load" aria-label="Your load at a glance" data-tour="lighten-groups">
  {sent&&<SentNote taskId={sent} onUndone={()=>void load()} onClose={()=>setSent(null)}/>}
  {hidden&&<div className="note teal skip-done" role="status"><p style={{margin:0}}>Dismissed: {hidden.title}. It’s still in Bear Brain.</p>
   <button type="button" className="btn quiet sm" onClick={()=>void hide(hidden.ids,hidden.group,hidden.title,true)} disabled={!!busy}>Undo</button></div>}
  <SkipMissed missed={missed} onChange={()=>void load()} onDismiss={()=>void hide(missed.map(m=>m.id),'missed','Missed while things were busy')}/>
  {setAside&&<p className="note" role="status">Set aside: {setAside}. The job is still in Bear Brain, and Bear won’t make this again unless you ask.</p>}
  {err&&<p className="note coral" role="alert">{err}</p>}
  {(groups||[]).map(g=>{const on=open===g.key;return <div key={g.key} className="v2-card v2-fold">
   <button type="button" className="v2-fold-head" aria-expanded={on} onClick={()=>setOpen(on?null:g.key)}>
    <span><i className="v2-dot" style={{background:DOT[g.key],display:'inline-block',marginRight:10,verticalAlign:'middle'}} aria-hidden="true"/>{g.title} ({g.count})</span>
    <span className={`v2-chev${on?' down':''}`} aria-hidden="true">{Icon.chevron()}</span></button>
   {on&&<><p className="small muted" style={{margin:'0 4px 6px'}}>{HINT[g.key]}</p>
    {/* Three at a time: fewer to choose between. Each one opens on a tap; ✕ dismisses it (it stays in Bear Brain). */}
    <ul className="v2-plist ll-list">{(more===g.key?g.items:g.items.slice(0,3)).map(i=><li key={i.id} className="ll-item"><div className="ll-row"><Link href={g.key==='handoff'&&i.who?`/bear/brain/${i.id}?share=${encodeURIComponent(i.who)}`:`/bear/brain/${i.id}`} className="v2-prow">
     <span className="v2-prow-main"><strong>{i.title}</strong><span>{i.line}</span></span></Link>
     <button type="button" className="ll-x" aria-label={`Dismiss: ${i.title}`} title="Dismiss" disabled={busy===i.id} onClick={()=>void (i.dismiss?dismiss(i.id,i.title):hide([i.id],g.key,i.title))}>{busy===i.id?<span className="ll-spin" aria-hidden="true"/>:Icon.close()}</button></div>
     {i.draft&&<div className="btn-row" style={{padding:'0 4px 12px'}}><SendDraftButton taskId={i.id} draft={i.draft} onSent={()=>{setSent(i.id);pulse(null);void load();}}/></div>}</li>)}</ul>
    {more!==g.key&&g.items.length>3&&<button type="button" className="ll-more" onClick={()=>setMore(g.key)}>Show {g.items.length-3} more</button>}
    {g.count>1&&<button type="button" className="ll-more quiet" disabled={!!busy} onClick={()=>void hide(g.allIds||g.items.map(i=>i.id),g.key,`${g.title} (${g.count})`)}>Dismiss all</button>}
    {g.count>g.items.length&&<Link href="/bear/brain" className="small" style={{display:'block',margin:'2px 4px 10px'}}>{g.count-g.items.length} more in Bear Brain</Link>}</>}
  </div>;})}
 </section>;
}

// Skip missed days: routines whose days went by while things were busy (a sick child, a trip). One tap moves each on to its
// next day, so the next one stays and nothing counts as done. Bills, fees and forms aren't here: they're still owed.
const UNIT:Record<Missed['repeat'],[string,string]>={day:['day','days'],weekday:['weekday','weekdays'],week:['week','weeks'],fortnight:['fortnight','fortnights'],month:['month','months'],year:['year','years']};
const dayText=(d:string)=>new Intl.DateTimeFormat('en-AU',{timeZone:'UTC',weekday:'short',day:'numeric',month:'short'}).format(new Date(`${d}T12:00:00Z`));
function SkipMissed({missed,onChange,onDismiss}:{missed:Missed[];onChange:()=>void;onDismiss:()=>void}){
 const [done,setDone]=useState<Missed[]|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 async function skip(){setBusy(true);setErr(null);try{const r=await apiSend<{skipped:Missed[]}>('/api/bear/rre/skip-missed',{ids:missed.map(m=>m.id)});setDone(r.skipped);onChange();}
  catch{setErr('That didn’t go through. Try again.');}finally{setBusy(false);}}
 async function undo(){if(!done)return;setBusy(true);try{await apiSend('/api/bear/rre/skip-missed',{undo:done.map(m=>m.id)});setDone(null);onChange();}catch{setErr('Too late to undo that one.');}finally{setBusy(false);}}
 if(done)return <div className="note teal skip-done" role="status"><p style={{margin:0}}>Skipped. {done.map(m=>`${m.title}: next ${dayText(m.next)}`).join(' · ')}.</p>
  <button type="button" className="btn quiet sm" onClick={undo} disabled={busy}>Undo</button></div>;
 if(!missed.length)return null;
 return <div className="v2-card skip-missed"><h3 style={{margin:'0 0 4px'}}>Missed while things were busy</h3>
  <p className="small muted" style={{margin:'0 0 10px'}}>Their days have passed. Skip them and Bear keeps the next one on. Nothing is marked done.</p>
  <ul className="skip-list">{missed.slice(0,6).map(m=><li key={m.id}><Link href={`/bear/brain/${m.id}`}><strong>{m.title}</strong></Link> <span className="muted">· {m.count} missed {UNIT[m.repeat][m.count===1?0:1]} · next {dayText(m.next)}</span></li>)}</ul>
  {missed.length>6&&<p className="small muted">And {missed.length-6} more.</p>}
  <button type="button" className="btn coral wide" onClick={skip} disabled={busy}>{busy?'One moment…':'Skip missed days'}</button>
  <button type="button" className="btn quiet sm" style={{marginTop:8}} onClick={onDismiss} disabled={busy}>Dismiss</button>
  {err&&<p className="small" role="alert" style={{color:'var(--coral)',margin:'8px 0 0'}}>{err}</p>}</div>;
}
