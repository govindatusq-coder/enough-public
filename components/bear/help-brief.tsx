'use client';
// "Bear, help me with this": Bear's few questions about the job (lib/bear/rre/brief.ts), all on one card. Optional ones say
// so; Go stays off until the needed ones are answered. Nothing is done until Go.
import {useState} from 'react';
import {missing,type Brief,type BriefAnswers} from '@/lib/bear/rre/brief';

export function HelpBrief({brief,busy,onGo,onCancel,onSkip}:{brief:Brief;busy:boolean;onGo:(a:BriefAnswers)=>void;onCancel:()=>void;onSkip?:()=>void}){
 const [a,setA]=useState<BriefAnswers>({});
 const set=(id:string,v:string|string[])=>setA(x=>({...x,[id]:v}));
 const left=missing(brief,a);
 return <section className="v2-card v2-sec help-brief" aria-labelledby="brief-h">
  <h2 id="brief-h" className="v2-h3">Bear, help me with this</h2>
  <p className="small muted">{brief.intro}</p>
  <form onSubmit={e=>{e.preventDefault();if(!left.length&&!busy)onGo(a);}}>
   {brief.questions.map(q=>{const id=`brief-${q.id}`;
    return <div key={q.id} className="help-q">
     <label className="routine-q" htmlFor={q.kind==='choice'?undefined:q.kind==='list'?`${id}-0`:id} id={`${id}-l`}>{q.text}{q.optional&&<span className="tiny muted"> (optional)</span>}</label>
     {q.kind==='choice'&&<div className="routine-chips" role="group" aria-labelledby={`${id}-l`}>{q.options!.map(o=><button key={o} type="button" className={`chip${a[q.id]===o?' on':''}`} aria-pressed={a[q.id]===o} onClick={()=>set(q.id,a[q.id]===o?'':o)}>{o}</button>)}</div>}
     {q.kind==='text'&&<input id={id} className="b-edit" value={(a[q.id] as string)||''} maxLength={300} placeholder={q.placeholder} onChange={e=>set(q.id,e.target.value)}/>}
     {q.kind==='long'&&<textarea id={id} className="b-edit" rows={q.id==='history'?4:3} value={(a[q.id] as string)||''} maxLength={q.id==='history'?6000:1500} placeholder={q.placeholder} onChange={e=>set(q.id,e.target.value)}/>}
     {q.kind==='list'&&<div className="help-list">{Array.from({length:q.count||5},(_,i)=>{const cur=Array.isArray(a[q.id])?(a[q.id] as string[]):[];
      return <input key={i} id={`${id}-${i}`} className="b-edit" value={cur[i]||''} maxLength={80} placeholder={i===0?q.placeholder:`Dinner ${i+1}`} aria-label={`${q.text}: ${i+1}`}
       onChange={e=>{const next=[...cur];while(next.length<(q.count||5))next.push('');next[i]=e.target.value;set(q.id,next);}}/>;})}</div>}
    </div>;})}
   <div className="btn-row" style={{marginTop:12}}>
    <button type="submit" className="btn coral" disabled={busy||left.length>0}>{busy?'Bear is on it…':'Go'}</button>
    <button type="button" className="btn ghost" disabled={busy} onClick={onCancel}>Cancel</button>
    {onSkip&&<button type="button" className="linklike" disabled={busy} onClick={onSkip}>Skip the questions</button>}
   </div>
   {left.length>0&&<p className="tiny muted" style={{marginTop:6}}>Answer the ones without “optional” and Bear can start.</p>}
   <p className="tiny muted" style={{marginTop:6}}>Bear only uses what you tell it here. It never sends, buys or books anything.</p>
  </form>
 </section>;
}
