'use client';
// Bear Rhythm in Bear Brain → Routines (lib/bear/rhythm/service.ts brainView): the routines she keeps (Saturday errands and the
// like), and now and then one Bear has noticed from what she does on the same occasions, to keep or wave away. Nothing here
// needs looking after: a routine she stops doing simply rests.
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import {ChooseDays,dailyLabel,daysText,saveDays,type Repeat} from '@/components/bear/drop-asks';

interface RoutineView{id:string;name:string;when:string|null;next:string|null;paused:boolean;source:string;core:string[];usual:string[];conditional:string[];prep:string[];open:{id:string;title:string}[];lastAt:string|null;resting:boolean}
interface Discovery{key:string;name:string;when:string|null;core:string[];usual:string[];conditional:string[];days:number}
interface Maybe{taskId:string;title:string;suggest:Repeat;when:'morning'|'evening'|null;key:string;habit:boolean}
interface View{on:boolean;off:boolean;routines:RoutineView[];discovery:Discovery|null;maybe?:Maybe[]}
const and=(xs:string[])=>xs.length<2?xs.join(''):`${xs.slice(0,-1).join(', ')} and ${xs[xs.length-1]}`;

// One job Bear thinks comes round: tap it and the choices open underneath it.
function MaybeRow({m,busy,onMake,onDays,onNever}:{m:Maybe;busy:boolean;onMake:()=>void;onDays:(d:number[])=>void;onNever:()=>void}){
 const [open,setOpen]=useState(false);const [picking,setPicking]=useState(false);
 return <div className={`rhythm-maybe-row${open?' open':''}`}>
  <button type="button" className="rhythm-maybe-head" aria-expanded={open} onClick={()=>{setOpen(o=>!o);setPicking(false);}}>
   <span className="rhythm-maybe-title">{m.title}</span><span className="rhythm-maybe-chev" aria-hidden="true">{open?'▴':'▾'}</span></button>
  {open&&(picking?<ChooseDays busy={busy} onSave={onDays} onCancel={()=>setPicking(false)}/>:
   <div className="chips rhythm-maybe-opts"><button type="button" className="chip on" disabled={busy} onClick={onMake}>{dailyLabel(m.suggest,m.when)}</button>
    <button type="button" className="chip" disabled={busy} onClick={()=>setPicking(true)}>Choose days</button>
    <button type="button" className="chip" disabled={busy} onClick={onNever}>Not a routine</button></div>)}
 </div>;
}

export function RhythmRoutines({say,onCount,onChanged}:{say:(t:string)=>void;onCount?:(n:number)=>void;onChanged?:()=>void}){
 const [v,setV]=useState<View|null>(null);const [busy,setBusy]=useState(false);const [removing,setRemoving]=useState<string|null>(null);
 const load=useCallback(()=>apiGet<View>('/api/bear/rhythm').then(r=>{setV(r);onCount?.(r.routines.length);}).catch(()=>setV(null)),[onCount]);
 useEffect(()=>{void load();},[load]);
 async function act(body:Record<string,unknown>,msg:string){setBusy(true);try{await apiSend('/api/bear/rhythm',body);say(msg);await load();}catch{say('That didn’t save just now.');}finally{setBusy(false);}}
 if(!v||!v.on)return null;
 const d=v.discovery;const maybe=v.maybe||[];
 async function make(m:Maybe){setBusy(true);try{await apiSend(`/api/bear/tasks/${m.taskId}/repeat`,{repeat:m.suggest});await apiSend('/api/bear/rhythm',{action:'repeat_set',key:m.key}).catch(()=>null);
  say(`${m.title}: ${dailyLabel(m.suggest,m.when).toLowerCase()}. Tick it off and the next one comes round.`);onChanged?.();await load();}catch{say('That didn’t save just now.');}finally{setBusy(false);}}
 // Her own days: a weekly routine on just those days (every day when she picks all seven).
 async function makeDays(m:Maybe,days:number[]){setBusy(true);try{await saveDays(m.taskId,days);await apiSend('/api/bear/rhythm',{action:'repeat_set',key:m.key}).catch(()=>null);
  say(`${m.title}: ${daysText(days)}. Tick it off and the next one comes round.`);onChanged?.();await load();}catch{say('That didn’t save just now.');}finally{setBusy(false);}}
 return <div className="rhythm-routines">
  {maybe.length>0&&<div className="rhythm-found rhythm-maybe">
   <p className="small"><strong>These look like routines.</strong> One tap and they come round by themselves.</p>
   {maybe.map(m=><MaybeRow key={m.taskId} m={m} busy={busy} onMake={()=>void make(m)} onDays={days=>void makeDays(m,days)}
    onNever={()=>void act({action:'never',key:m.key},'Fine. Bear won’t ask about that one again.')}/>)}
  </div>}
  {d&&!v.off&&<div className="rhythm-found">
   <p className="small"><strong>Bear noticed</strong> {d.when?`on ${d.when} `:''}you often do {and([...d.core,...d.usual])} together ({d.days} times).{d.conditional.length?` Sometimes ${and(d.conditional)} too.`:''} Keep it as <strong>{d.name}</strong>?</p>
   <div className="chips"><button type="button" className="chip on" disabled={busy} onClick={()=>void act({action:'keep_routine',candidate:d.key},`Kept as ${d.name}.`)}>Keep it</button>
    <button type="button" className="chip" disabled={busy} onClick={()=>void act({action:'not_now',key:`routine:${d.key}`},'Fine. Bear won’t mention it for a month.')}>Not now</button></div>
   <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>void act({action:'never',key:`routine:${d.key}`},'Fine. Bear won’t suggest that one again.')}>Don’t suggest this</button>
  </div>}
  {v.routines.map(r=><div key={r.id} className={`rhythm-card${r.paused?' paused':''}`}>
   <div className="rhythm-card-head"><strong>{r.name}</strong>{r.paused?<span className="small muted"> · paused</span>:r.resting?<span className="small muted"> · resting, here when you need it</span>:r.next?<span className="small muted"> · next {formatAU(r.next,'short')}</span>:null}</div>
   <p className="small muted">{[r.core.length||r.usual.length?`Usually ${and([...r.core,...r.usual])}`:null,r.conditional.length?`sometimes ${and(r.conditional)}`:null,r.prep.length?`${and(r.prep)} beforehand`:null].filter(Boolean).join(' · ')}</p>
   {!!r.open.length&&<p className="small" style={{margin:0}}>On your list for it:</p>}
   {!!r.open.length&&<ul className="rhythm-open">{r.open.map(t=><li key={t.id}><Link href={`/bear/brain/${t.id}`}>{t.title}</Link></li>)}</ul>}
   {removing===r.id?<div className="chips"><span className="small">Stop keeping this routine? Your jobs stay.</span>
     <button type="button" className="chip on" disabled={busy} onClick={()=>void act({action:'remove',routineId:r.id},`${r.name} removed. Your jobs are still there.`).then(()=>setRemoving(null))}>Remove</button>
     <button type="button" className="chip" disabled={busy} onClick={()=>setRemoving(null)}>Cancel</button></div>
    :<div className="rhythm-actions"><button type="button" className="link-btn small" disabled={busy} onClick={()=>void act({action:r.paused?'resume':'pause',routineId:r.id},r.paused?`${r.name} is back.`:`${r.name} paused. Bear won’t mention it.`)}>{r.paused?'Resume':'Pause'}</button>
     <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>setRemoving(r.id)}>Remove</button></div>}
  </div>)}
  {(v.routines.length>0||d)&&<button type="button" className="link-btn small muted rhythm-off" disabled={busy} onClick={()=>void act({action:v.off?'on':'off'},v.off?'Bear will mention routines again.':'Bear won’t suggest routines or repeats. Your routines stay.')}>{v.off?'Let Bear suggest routines again':'Stop Bear suggesting routines'}</button>}
 </div>;
}
