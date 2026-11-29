'use client';
// The agent's card on a responsibility: where it stands, the ONE next action, and what each handoff can actually prove.
// Review & send opens Load Bear's own composer (Outlook sends it when connected; otherwise her mail app, prefilled). Opening
// another app or coming back proves nothing, so Bear asks what happened rather than assuming.
import {useCallback,useEffect,useRef,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import {Sheet} from './ui';
import {icsHref} from './card-controls';
import type {AgentView} from '@/lib/bear/agent/service';

type View=AgentView&{accounts:{outlookMail:boolean;canConnectMail?:boolean}};
type Res={agent:View|null;href?:string;message?:string;blocked?:string};
const when=(d:string,t:string|null)=>`${formatAU(d,'weekday')} ${formatAU(d,'short')}${t?` at ${t}`:''}`;

export function AgentPanel({taskId,onChanged,onPresent,onPackage}:{taskId:string;onChanged?:()=>void;onPresent?:(on:boolean)=>void;onPackage?:(text:string|null)=>void}){
 const [v,setV]=useState<View|null|undefined>(undefined);const [msg,setMsg]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 const [composing,setComposing]=useState(false);const [siblings,setSiblings]=useState<{id:string;title:string}[]>([]);const [answer,setAnswer]=useState('');const [ref,setRef]=useState('');
 const [picked,setPicked]=useState<Set<string>>(new Set([taskId]));const [shareText,setShareText]=useState<string|null>(null);
 const load=useCallback(()=>apiGet<{agent:View|null}>(`/api/bear/agent/${taskId}`).then(r=>{setV(r.agent);onPresent?.(!!r.agent);const d=r.agent?.delegation;onPackage?.(d?[`${d.scope}.`,...d.checklist,d.fallbackDeadline?`Latest: ${new Date(d.fallbackDeadline).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}`:'',d.portalUrl||'',d.acceptanceMeans].filter(Boolean).join('\n'):null);return r.agent;}).catch(()=>{setV(null);onPresent?.(false);return null;}),[taskId]);// eslint-disable-line react-hooks/exhaustive-deps
 // "Review & send" from the chat lands here with ?open=compose: the composer opens straight away.
 useEffect(()=>{load().then(a=>{const o=new URLSearchParams(window.location.search).get('open');if(a?.draft&&o==='compose'&&a.next?.open==='compose')setComposing(true);
  // Sharing an agenda offers the other questions on the same private list, each one ticked only by her.
  if(a?.workflow==='agenda'&&a.listId)apiGet<{board?:{byList:Record<string,{id:string;title:string}[]>}}>('/api/bear/board').then(b=>setSiblings((b.board?.byList[a.listId!]||[]).map(x=>({id:x.id,title:x.title})))).catch(()=>{});});},[load]);
 // Back from another app: show where things stand (the card then asks what happened; returning alone proves nothing).
 useEffect(()=>{const back=()=>{if(document.visibilityState==='visible')load();};document.addEventListener('visibilitychange',back);return()=>document.removeEventListener('visibilitychange',back);},[load]);
 async function act(body:Record<string,unknown>){setBusy(true);setMsg(null);
  try{const r=await apiSend<Res>(`/api/bear/agent/${taskId}`,body);if(r.agent)setV(r.agent);if(r.message)setMsg(r.message);onChanged?.();return r;}
  catch(e){setMsg((e as Error).message);return null;}finally{setBusy(false);}}
 if(v===undefined||v===null)return null;
 const last=(route:string)=>v.handoffs.filter(h=>h.route===route).at(-1);
 const n=v.next;const lastC=last('C');
 return <section className="v2-card v2-sec v2-next agent-card" aria-labelledby="agent-h">
  <h2 id="agent-h" className="v2-h3">Next</h2>
  <p className="agent-status" role="status">{v.status}{v.evidence==='verified'?<span className="agent-badge verified">Verified</span>:v.evidence==='reported'?<span className="agent-badge reported">You confirmed</span>:v.evidence==='awaiting'?<span className="agent-badge awaiting">Awaiting evidence</span>:null}</p>
  {v.question&&<form className="agent-q" onSubmit={e=>{e.preventDefault();if(answer.trim())act({action:'answer',questionId:v.question!.id,answer:answer.trim()}).then(()=>setAnswer(''));}}>
   <label className="ce-field">{v.question.text}<input value={answer} onChange={e=>setAnswer(e.target.value)} autoComplete="off"/></label>
   <button type="submit" className="btn coral sm" disabled={busy||!answer.trim()}>Tell Bear</button></form>}
  {v.unresolved.length>0&&!v.question&&<p className="tiny muted">Still to fill in when you act: {v.unresolved.join(', ')}.</p>}

  {n?.open==='compose'&&<button type="button" className="btn coral wide" onClick={()=>setComposing(true)}>Review &amp; send</button>}
  {(n?.open==='return'||n?.open==='reconcile')&&(v.workflow==='reschedule'||v.workflow==='opt_out')&&lastC&&<div><p className="small">{n.open==='reconcile'?'Check your Sent folder first. Did it go?':'Did it send?'}</p>
   <div className="btn-row"><button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'return',handoffId:lastC.id,outcome:'sent'})}>Yes, it’s sent</button>
    <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'return',handoffId:lastC.id,outcome:'not_sent'})}>Not yet</button>
    {n.open==='return'&&<button type="button" className="btn quiet sm" disabled={busy} onClick={()=>act({action:'return',handoffId:lastC.id,outcome:'unsure'})}>Not sure</button>}</div></div>}

  {n?.open==='calendar'&&v.hold&&<div className="agent-cal"><p className="small"><strong>{v.hold.title}</strong><br/>{when(v.hold.start.slice(0,10),v.hold.start.includes('T')?v.hold.start.slice(11,16):null)}{v.hold.location?` · ${v.hold.location}`:''}{v.workflow==='notice_change'?' · this one only, not the whole series':''}</p>
   {last('CAL')?.state==='opened'?<><p className="small">Saved it in your calendar?</p><div className="btn-row"><button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('CAL')!.id,outcome:'saved'})}>Yes, it’s saved</button><button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('CAL')!.id,outcome:'not_sent'})}>Not yet</button></div></>
    :<a className="btn coral wide" href={icsHref(v.hold)} download="load-bear.ics" onClick={()=>{act({action:'open',route:'CAL',transport:'ics'});}}>Review calendar change</a>}</div>}
  {n?.open==='directions'&&v.directions&&<a className="btn ghost sm" href={v.directions} target="_blank" rel="noopener noreferrer" onClick={()=>act({action:'open',route:'MAP',transport:'maps'})}>Open directions</a>}

  {n?.open==='locate'&&<div className="btn-row"><button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'locate',where:'there'})}>Already there</button><button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'locate',where:'need'})}>{busy?'Looking into it…':'Need to get it'}</button></div>}
  {v.basket&&n?.open==='basket'&&<div className="agent-basket">{v.basket.answer&&<p className="small">{v.basket.answer}</p>}
   <p className="tiny muted">{v.basket.checked?'Found online just now. Stock and prices change, so check them at checkout.':'Bear hasn’t checked stock or prices. This opens a search.'}</p>
   <a className="btn coral wide" href={v.basket.links[0].url} target="_blank" rel="noopener noreferrer" onClick={()=>act({action:'open',route:'S',transport:'web'})}>Review basket</a>
   {v.basket.links.slice(1).map(l=><a key={l.url} className="link-btn small" href={l.url} target="_blank" rel="noopener noreferrer">{l.title}</a>)}</div>}
  {n?.open==='return'&&v.workflow==='kit_item'&&last('S')&&<div className="btn-row"><button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('S')!.id,outcome:'ordered'})}>I’ve ordered it</button><button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('S')!.id,outcome:'not_sent'})}>Not yet</button></div>}
  {(n?.open==='received'||n?.open==='arrived')&&last('S')&&<button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('S')!.id,outcome:n.open==='received'?'received':'arrived'})}>{n.label}</button>}

  {n?.open==='share'&&!shareText&&<div className="agent-share"><p className="small">Only the questions you tick are shared. The rest stay private.</p>
   <ul className="v2-lines">{(siblings||[]).map(s=><li key={s.id}><label><input type="checkbox" checked={picked.has(s.id)} onChange={e=>setPicked(p=>{const x=new Set(p);if(e.target.checked)x.add(s.id);else x.delete(s.id);return x;})}/> {s.title}</label></li>)}</ul>
   <button type="button" className="btn ghost sm" disabled={busy||!picked.size} onClick={async()=>{const r=await act({action:'share',taskIds:[...picked]});const text=r?.message||'';setShareText(text);
    try{if(navigator.share)await navigator.share({text});else await navigator.clipboard.writeText(text);}catch{/* dismissed: the agenda stays private */}}}>Share questions</button></div>}
  {shareText!==null&&last('Q')?.state==='opened'&&<div><p className="small">Did you share them?</p><div className="btn-row"><button type="button" className="btn coral sm" onClick={()=>act({action:'return',handoffId:last('Q')!.id,outcome:'sent'}).then(()=>setShareText(null))}>Yes</button><button type="button" className="btn ghost sm" onClick={()=>act({action:'return',handoffId:last('Q')!.id,outcome:'not_sent'}).then(()=>setShareText(null))}>No, keep them private</button></div></div>}

  {v.payment&&<div className="agent-pay"><ul className="v2-lines"><li>To: {v.payment.biller}</li>{v.payment.amount&&<li>Amount: {v.payment.amount}</li>}{v.payment.reference&&<li>Reference: {v.payment.reference}</li>}{v.payment.due&&<li>Due: {formatAU(v.payment.due,'short')}</li>}</ul>
   {n?.open==='payment'&&<button type="button" className="btn coral wide" disabled={busy} onClick={()=>act({action:'open',route:'Y',transport:'web'})}>Review payment</button>}
   {n?.open==='payment'&&<p className="tiny muted">Pay in your own banking app or the biller’s site. Bear never sees your bank details.</p>}
   {(n?.open==='return'||n?.open==='reconcile')&&last('Y')&&<div><p className="small">{n.open==='reconcile'?'Check your bank first: is there a payment for this?':'Did the payment go through?'}</p>
    <label className="ce-field">Receipt or reference (optional)<input value={ref} onChange={e=>setRef(e.target.value)}/></label>
    <div className="btn-row"><button type="button" className="btn coral sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('Y')!.id,outcome:'paid',reference:ref.trim()||null})}>Yes, it’s paid</button>
     <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('Y')!.id,outcome:'not_sent'})}>It didn’t go through</button>
     {n.open==='return'&&<button type="button" className="btn quiet sm" disabled={busy} onClick={()=>act({action:'return',handoffId:last('Y')!.id,outcome:'unsure'})}>Not sure</button>}</div></div>}</div>}

  {msg&&<p className="note teal small" role="status" style={{marginTop:10}}>{msg}</p>}
  {v.handoffs.length>0&&<details className="agent-evidence"><summary className="tiny">What Bear knows</summary><ul className="v2-lines">{v.handoffs.map(h=><li key={h.id} className="tiny">{new Date(h.at).toLocaleString('en-AU',{day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}: {h.route==='C'?'Email':h.route==='CAL'?'Calendar':h.route==='Y'?'Payment':h.route==='S'?'Basket':h.route==='Q'?'Shared questions':h.route} · {h.label}{h.account?` (${h.account})`:''}</li>)}</ul></details>}
  {composing&&v.draft&&<Composer taskId={taskId} view={v} onClose={()=>{setComposing(false);load();}} act={act}/>}
 </section>;
}

// Load Bear's email composer: the right account, a verified recipient (or To left open), subject and an editable message.
// Every change is kept as she types, so closing loses nothing.
function Composer({taskId,view,onClose,act}:{taskId:string;view:View;onClose:()=>void;act:(b:Record<string,unknown>)=>Promise<Res|null>}){
 const d=view.draft!;const [to,setTo]=useState(d.to);const [subject,setSubject]=useState(d.subject);const [body,setBody]=useState(d.body);const [sending,setSending]=useState(false);const [note,setNote]=useState<string|null>(null);
 const dirty=useRef(false);const latest=useRef({to,subject,body});useEffect(()=>{latest.current={to,subject,body};},[to,subject,body]);
 const persist=useCallback(async()=>{if(!dirty.current)return;dirty.current=false;await apiSend(`/api/bear/agent/${taskId}`,{action:'save_draft',...latest.current}).catch(()=>{dirty.current=true;});},[taskId]);
 useEffect(()=>{const t=setInterval(persist,1500);return()=>{clearInterval(t);persist();};},[persist]);
 const edit=(f:(x:string)=>void)=>(e:React.ChangeEvent<HTMLInputElement|HTMLTextAreaElement>)=>{dirty.current=true;f(e.target.value);};
 const outlook=view.accounts.outlookMail;
 async function send(){setSending(true);setNote(null);dirty.current=true;await persist();
  if(outlook){const r=await act({action:'send'});setSending(false);if(r?.blocked==='no_recipient'){setNote('Choose who it goes to first.');return;}if(r?.agent?.handoffs.some(h=>h.route==='C'&&h.state==='provider_confirmed')||r?.blocked==='already_done')onClose();else if(r?.message)setNote(r.message);return;}
  const r=await act({action:'open',route:'C',transport:'mailto'});setSending(false);if(r?.href){window.location.href=r.href;onClose();}else if(r?.message)setNote(r.message);}
 return <Sheet label="Review and send" onClose={()=>{persist();onClose();}}>
  <div className="composer">
   <h2 className="v2-h3" style={{margin:0}}>Review &amp; send</h2>
   <p className="tiny muted">{outlook?'From your Outlook. Load Bear sends it and checks it’s in Sent Items.':'Opens in your mail app, ready to send. Your mail app can’t tell Bear whether it went, so Bear will ask.'}
    {!outlook&&view.accounts.canConnectMail&&<> <a className="link-btn" href={`/api/bear/calendar/connect?with=mail&back=${encodeURIComponent(`/bear/brain/${taskId}?open=compose`)}`}>Send from Outlook instead</a></>}</p>
   <label className="ce-field">To<input type="email" value={to} onChange={edit(setTo)} placeholder={d.toOptions.length?'Pick one below':'Choose who it goes to'} autoComplete="email"/></label>
   {d.toOptions.length>1&&<div className="chips">{d.toOptions.map(o=><button key={o.email} type="button" className={`chip sm${to===o.email?' on':''}`} onClick={()=>{dirty.current=true;setTo(o.email);}}>{o.name} · {o.email}</button>)}</div>}
   {!to&&!d.toOptions.length&&<p className="tiny muted">Bear doesn’t have an address for them, and won’t guess one.</p>}
   <label className="ce-field">Subject<input value={subject} onChange={edit(setSubject)}/></label>
   <label className="ce-field">Message<textarea rows={8} value={body} onChange={edit(setBody)}/></label>
   {note&&<p className="note coral small" role="alert">{note}</p>}
   <div className="btn-row"><button type="button" className="btn coral" disabled={sending||(outlook&&!to.includes('@'))} onClick={send}>{sending?'One moment…':outlook?'Send':'Open in Mail'}</button>
    <button type="button" className="btn quiet" onClick={()=>{persist();onClose();}}>Close</button></div>
   <p className="tiny muted">Closing keeps your draft.</p>
  </div>
 </Sheet>;
}
