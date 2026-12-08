'use client';
// Proactive Help in Bear Helps: "Ready for you", what Bear has prepared or is worth asking today (a notification opens the
// one it was about). Every card has the same honest answers: Show me / Help me sort it, Already sorted, Not today, Not
// relevant; prepared ideas can be remembered for next time, and "More like this · Less like this" tunes what comes up.
import {Suspense,useEffect,useState} from 'react';
import {useSearchParams} from 'next/navigation';
import {apiGet,apiSend} from '@/lib/bear/client';
import {BuildSheet,type SheetData} from './system-hint';

type Action='show'|'sort'|'done'|'later'|'irrelevant'|'remember'|'more'|'less'|'prepare';
interface Help{id:string;systemId:string;title:string;body:string;prepared:{kind:string;heading:string;items:string[];note?:string|null;links?:{label:string;url:string}[]|null}|null;actions:Action[];
 task:{title:string;due:string}|null;capture:{label:string;placeholder:string;item:string}|null;state:string|null}
const THANKS:Partial<Record<Action,string>>={done:'Good. Bear won’t ask about that again.',later:'No problem. Not today.',irrelevant:'Got it. Bear won’t bring that up.',
 remember:'Saved. Bear will offer these again on nights like this.',more:'Thanks. Bear will offer more like this.',less:'Thanks. Bear will offer less like this.'};

// A notification opens the help it was about (?help=<id>).
export function ReadyHelp(){return <Suspense fallback={null}><Ready/></Suspense>;}
function Ready(){
 const focus=useSearchParams().get('help');
 const [items,setItems]=useState<Help[]|null>(null);
 useEffect(()=>{apiGet<{items:Help[]}>(`/api/bear/proactive/help${focus?`?help=${encodeURIComponent(focus)}`:''}`).then(r=>setItems(r.items)).catch(()=>setItems([]));},[focus]);
 if(!items?.length)return null;
 return <section className="section" aria-labelledby="ready-h"><p id="ready-h" className="eyebrow teal">Ready for you</p>
  <div className="ready-list">{items.map(h=><ReadyCard key={h.id} h={h} open={h.id===focus}/>)}</div></section>;
}

function ReadyCard({h,open}:{h:Help;open:boolean}){
 const [shown,setShown]=useState(open&&!!h.prepared);const [note,setNote]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 const [asking,setAsking]=useState(false);const [names,setNames]=useState('');const [sheet,setSheet]=useState<SheetData|null>(null);const [err,setErr]=useState<string|null>(null);
 const [tuned,setTuned]=useState<string|null>(null);const [offerPrep,setOfferPrep]=useState(false);
 async function act(action:Action,items?:string[]){setBusy(true);setErr(null);
  try{const r=await apiSend<{sheet:string|null;created:number;saved:number;prepared:string|null}>('/api/bear/proactive/help',{id:h.id,action,...(items?{items}:{})});
   if(action==='show'){setShown(true);return;}
   if(action==='prepare'){setOfferPrep(false);setNote('Bear will have a few ideas for each ready tomorrow afternoon, in Bear Helps.');return;}
   if(action==='more'||action==='less'){setTuned(THANKS[action]!);return;}
   if(action==='sort'){
    if(r.sheet){setSheet((await apiGet<{sheet:SheetData}>(`/api/bear/systems?system=${r.sheet}`)).sheet);return;}
    if(h.capture&&r.saved)setOfferPrep(true);
    setNote(h.task?`On your list: ${h.task.title}.`:r.created?`Added ${r.created===1?'1 thing':`${r.created} things`} to your list.`:r.saved?`Done. ${r.saved===1?'1 thing is':`${r.saved} things are`} ready in Bear Brain.`:'Done.');return;}
   setNote(THANKS[action]||'Done.');}
  catch(e){setErr((e as Error).message||'That didn’t work. Try again.');}finally{setBusy(false);}}
 if(note)return <div className="ready-card glass"><p className="ready-title">{h.title}</p><p className="sys-hint-done" role="status">{note}</p>
  {offerPrep&&<div className="sys-hint-actions ready-actions"><button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act('prepare')}>Find a few ideas for each</button>
   <button type="button" className="link-btn faint" disabled={busy} onClick={()=>setOfferPrep(false)}>No thanks</button></div>}
  {err&&<p className="note coral small" role="alert">{err}</p>}</div>;
 const has=(a:Action)=>h.actions.includes(a);
 return <div className={`ready-card glass${open?' focus':''}`} id={`help-${h.id}`}>
  <p className="ready-title">{h.title}</p><p className="ready-body small">{h.body}</p>
  {shown&&h.prepared&&<div className="ready-prepared"><h3 className="sys-sheet-sub">{h.prepared.heading}</h3>
   <ul className="ready-items">{h.prepared.items.map(x=><li key={x}>{x}</li>)}</ul>{!!h.prepared.links?.length&&<p className="small ready-links">Found on: {h.prepared.links.map((l,k)=><span key={l.url}>{k?' · ':''}<a href={l.url} target="_blank" rel="noopener noreferrer">{l.label}</a></span>)}</p>}
   {h.prepared.note&&<p className="faint small">{h.prepared.note}</p>}</div>}
  {asking&&h.capture&&<form className="sys-add" onSubmit={e=>{e.preventDefault();if(names.trim())act('sort',[names.trim()]);}}>
   <label className="sr-only" htmlFor={`cap-${h.id}`}>{h.capture.label}</label>
   <input id={`cap-${h.id}`} className="qc-select" value={names} onChange={e=>setNames(e.target.value)} maxLength={200} autoFocus placeholder={h.capture.placeholder}/>
   <button type="submit" className="btn ghost sm" disabled={busy||!names.trim()}>Save</button></form>}
  {asking&&h.capture&&<p className="faint small">{h.capture.label} Bear makes a short list in Bear Brain, nothing more.</p>}
  <div className="sys-hint-actions ready-actions">
   {has('show')&&!shown&&<button type="button" className="btn coral sm" disabled={busy} onClick={()=>act('show')}>Show me</button>}
   {has('sort')&&!asking&&<button type="button" className={`btn ${has('show')&&!shown?'ghost':'coral'} sm`} disabled={busy} onClick={()=>h.capture?setAsking(true):act('sort')}>{h.task?'Add it to my list':'Help me sort it'}</button>}
   {has('remember')&&shown&&<button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act('remember')}>Remember for next time</button>}
   {has('done')&&<button type="button" className="link-btn" disabled={busy} onClick={()=>act('done')}>Already sorted</button>}
   {has('later')&&<button type="button" className="link-btn faint" disabled={busy} onClick={()=>act('later')}>Not today</button>}
   {has('irrelevant')&&<button type="button" className="link-btn faint" disabled={busy} onClick={()=>act('irrelevant')}>Not relevant</button>}
  </div>
  {shown&&!tuned&&<p className="ready-tune small faint"><button type="button" className="link-btn faint" disabled={busy} onClick={()=>act('more')}>More like this</button><span aria-hidden="true"> · </span>
   <button type="button" className="link-btn faint" disabled={busy} onClick={()=>act('less')}>Less like this</button></p>}
  {tuned&&<p className="faint small" role="status">{tuned}</p>}
  {err&&<p className="note coral small" role="alert">{err}</p>}
  {sheet&&<BuildSheet data={sheet} onClose={()=>setSheet(null)} onLater={()=>{setSheet(null);act('later');}} onSaved={t=>{setSheet(null);setNote(t);}}/>}
 </div>;
}
