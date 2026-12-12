'use client';
// Under what Bear prepared: "Something's wrong" (what was wrong, and a few words if she likes) or "Dismiss". Either one sets it
// aside straight away. A report keeps her words on this job for Bear's next look; only the reason is counted for whoever runs
// Load Bear, so they can fix what Bear gets wrong.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';

const REASONS=[{key:'wrong_place',label:'Wrong place or club'},{key:'wrong_details',label:'Details are wrong'},{key:'message',label:'Message needs changing'},
 {key:'not_asked',label:'Not what I asked for'},{key:'other',label:'Something else'}] as const;
type Reason=typeof REASONS[number]['key'];

export function PreparedFeedback<T>({taskId,onDone}:{taskId:string;onDone:(next:T,said:string)=>void}){
 const [open,setOpen]=useState(false);const [reason,setReason]=useState<Reason|null>(null);const [note,setNote]=useState('');
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 async function send(action:'wrong'|'dismiss'){setBusy(true);setErr(null);
  try{const next=await apiSend<T>(`/api/bear/rre/${taskId}/report`,action==='wrong'?{action,reason:reason||'other',...(note.trim()?{note:note.trim()}:{})}:{action});
   onDone(next,action==='wrong'?'Thanks for telling Bear. It has set that aside and will use what you said next time.':'Set aside.');}
  catch(e){setErr((e as Error).message||'That didn’t go through. Try again.');}finally{setBusy(false);}}
 if(!open)return <div className="btn-row pf-row"><button type="button" className="btn quiet sm" onClick={()=>setOpen(true)}>Something’s wrong</button>
  <button type="button" className="btn quiet sm" disabled={busy} onClick={()=>void send('dismiss')}>Dismiss</button>{err&&<p className="small" role="alert">{err}</p>}</div>;
 return <form className="pf-form" onSubmit={e=>{e.preventDefault();void send('wrong');}}>
  <fieldset><legend className="small"><strong>What’s wrong?</strong></legend>
   <div className="chips">{REASONS.map(r=><button key={r.key} type="button" className="chip" aria-pressed={reason===r.key} onClick={()=>setReason(reason===r.key?null:r.key)}>{r.label}</button>)}</div></fieldset>
  <label className="small" htmlFor={`pf-note-${taskId}`}>Tell Bear more (optional)</label>
  <textarea id={`pf-note-${taskId}`} className="b-edit" rows={2} maxLength={300} value={note} placeholder="e.g. It’s the Woodend club, not Ipswich" onChange={e=>setNote(e.target.value)}/>
  <div className="btn-row"><button type="submit" className="btn coral sm" disabled={busy||(!reason&&!note.trim())}>{busy?'Sending…':'Tell Bear'}</button>
   <button type="button" className="btn quiet sm" onClick={()=>{setOpen(false);setReason(null);setNote('');}}>Cancel</button></div>
  {err&&<p className="small" role="alert">{err}</p>}
 </form>;
}
