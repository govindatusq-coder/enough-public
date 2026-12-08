'use client';
// Proactive Help under a Drop Bear result: one quiet suggestion ("Suggested: Staples Groceries · Build my staples list ·
// Dismiss"), and the light sheet that builds the system from what she already said, a few common things she can tick, and one
// question. Nothing is kept until she saves; "Not now" and "Dismiss" are always there.
import {useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Sheet} from './ui';

export interface SystemSuggestion{systemId:string;name:string;line:string;build:string;mode:'build'|'ask';person:string|null;activity:string|null;day:string|null;place:string|null;taskIds:string[];built:boolean}
interface Question{id:string;text:string;kind:'date'|'yesno'|'text'|'choice';options?:string[]}
export interface SheetData{systemId:string;name:string;title:string;intro:string;captured:string[];suggested:string[];question:Question|null;save:string;use:'keep'|'file'|'checklist';person:string|null;place:string|null}
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);

export function SystemHint({s}:{s:SystemSuggestion}){
 const [state,setState]=useState<'open'|'gone'|'done'>('open');const [note,setNote]=useState('');
 const [sheet,setSheet]=useState<SheetData|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 async function decline(how:'dismiss'|'later'){setSheet(null);setState('gone');await apiSend('/api/bear/systems',{action:how,systemId:s.systemId}).catch(()=>null);}
 async function open(){setBusy(true);setErr(null);
  try{const q=new URLSearchParams({system:s.systemId,tasks:s.taskIds.join(',')});if(s.person)q.set('person',s.person);if(s.place)q.set('place',s.place);
   setSheet((await apiGet<{sheet:SheetData}>(`/api/bear/systems?${q}`)).sheet);}
  catch(e){setErr((e as Error).message||'That didn’t open. Try again.');}finally{setBusy(false);}}
 // A yes/no about a routine ("Does swimming usually happen on Tuesdays?"): answered right here.
 async function answer(yes:boolean){setBusy(true);
  try{await apiSend('/api/bear/systems',{action:'save',systemId:s.systemId,activity:s.activity,answer:{id:'day',value:yes&&s.day?s.day:'not weekly'},
    items:yes&&s.activity&&s.day?[{text:`${cap(s.activity)}: ${s.day}s`,source:'added'}]:[]});
   setNote(yes?`Got it: ${s.activity} on ${s.day}s. Bear will keep that in mind for busy nights.`:'Thanks. Bear won’t assume a day.');setState('done');}
  catch{setErr('That didn’t save. Try again.');}finally{setBusy(false);}}
 if(state==='gone')return null;
 if(state==='done')return <p className="sys-hint-done" role="status">{note}</p>;
 return <div className="sys-hint" aria-label={`Suggested: ${s.name}`}>
  <p className="sys-hint-label">Suggested: {s.name}</p>
  <p className="sys-hint-line">{s.line}</p>
  <div className="sys-hint-actions">
   {s.mode==='ask'?<><button type="button" className="link-btn" disabled={busy} onClick={()=>answer(true)}>Yes, every week</button><span aria-hidden="true">·</span>
    <button type="button" className="link-btn" disabled={busy} onClick={()=>answer(false)}>Not usually</button></>
    :<button type="button" className="link-btn" disabled={busy} onClick={open}>{busy?'One moment…':s.build}</button>}
   <span aria-hidden="true">·</span><button type="button" className="link-btn faint" disabled={busy} onClick={()=>decline('dismiss')}>Dismiss</button>
  </div>
  {err&&<p className="note coral small" role="alert">{err}</p>}
  {sheet&&<BuildSheet data={sheet} s={s} onClose={()=>setSheet(null)} onLater={()=>decline('later')} onSaved={t=>{setSheet(null);setNote(t);setState('done');}}/>}
 </div>;
}

export function BuildSheet({data,s,onClose,onLater,onSaved}:{data:SheetData;s?:SystemSuggestion|null;onClose:()=>void;onLater:()=>void;onSaved:(note:string)=>void}){
 const [kept,setKept]=useState<string[]>(data.captured);const [extra,setExtra]=useState<string[]>([]);const [picked,setPicked]=useState<string[]>([]);
 const [adding,setAdding]=useState(false);const [add,setAdd]=useState('');const [ans,setAns]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const toggle=(list:string[],set:(v:string[])=>void,x:string)=>set(list.includes(x)?list.filter(y=>y!==x):[...list,x]);
 const filing=data.use==='file';
 function addOne(){const t=add.trim();if(!t)return;if(![...data.captured,...extra].some(x=>x.toLowerCase()===t.toLowerCase())){setExtra([...extra,t]);setKept([...kept,t]);}setAdd('');}
 async function save(){setBusy(true);setErr(null);
  try{const items=[...kept.filter(x=>data.captured.includes(x)).map(text=>({text,source:'captured'})),...picked.map(text=>({text,source:'template'})),...kept.filter(x=>extra.includes(x)).map(text=>({text,source:'added'}))];
   await apiSend('/api/bear/systems',{action:'save',systemId:data.systemId,person:data.person,place:data.place,items:filing?items.filter(i=>i.source!=='captured'):items,taskIds:s?.taskIds||[],answer:ans.trim()&&data.question?{id:data.question.id,value:ans.trim()}:null});
   onSaved(filing?`Saved to ${data.title}.`:data.use==='checklist'?`${data.title} is ready in Bear Brain.`:`Saved. Bear will remember ${data.title.charAt(0).toLowerCase()+data.title.slice(1)}.`);}
  catch(e){setErr((e as Error).message||'That didn’t save. Try again.');setBusy(false);}}
 const q=data.question;
 return <Sheet label={data.title} onClose={onClose}>
  <div className="sys-sheet">
   <h2 className="sys-sheet-h">{data.title}</h2>
   {data.captured.length>0&&<><h3 className="sys-sheet-sub">Already captured</h3>
    <ul className="sys-ticks">{data.captured.map(x=><li key={x}><label><input type="checkbox" checked={kept.includes(x)} disabled={filing} onChange={()=>toggle(kept,setKept,x)}/> {x}</label></li>)}</ul></>}
   {data.suggested.length>0&&<><h3 className="sys-sheet-sub">{data.captured.length?'Other common ones':'Common ones'} <span className="faint">(tick any that apply)</span></h3>
    <ul className="sys-ticks">{data.suggested.map(x=><li key={x}><label><input type="checkbox" checked={picked.includes(x)} onChange={()=>toggle(picked,setPicked,x)}/> {x}</label></li>)}</ul></>}
   {extra.length>0&&<ul className="sys-ticks">{extra.map(x=><li key={x}><label><input type="checkbox" checked={kept.includes(x)} onChange={()=>toggle(kept,setKept,x)}/> {x}</label></li>)}</ul>}
   {adding&&<form className="sys-add" onSubmit={e=>{e.preventDefault();addOne();}}><label className="sr-only" htmlFor="sys-add">Add something</label>
    <input id="sys-add" className="qc-select" value={add} onChange={e=>setAdd(e.target.value)} maxLength={80} autoFocus placeholder="Add something"/><button type="submit" className="btn ghost sm">Add</button></form>}
   {q&&<div className="sys-q"><label htmlFor="sys-q">{q.text} <span className="faint">(optional)</span></label>
    {q.kind==='date'&&<input id="sys-q" type="date" className="qc-select" value={ans} onChange={e=>setAns(e.target.value)}/>}
    {q.kind==='text'&&<input id="sys-q" className="qc-select" value={ans} maxLength={80} onChange={e=>setAns(e.target.value)}/>}
    {(q.kind==='choice'||q.kind==='yesno')&&<div className="sys-choices" role="radiogroup" aria-labelledby="sys-q">{(q.kind==='yesno'?['Yes','No']:q.options||[]).map(o=>
     <button key={o} type="button" role="radio" aria-checked={ans===o} className={`chip${ans===o?' on':''}`} onClick={()=>setAns(ans===o?'':o)}>{o}</button>)}</div>}
   </div>}
   {err&&<p className="note coral small" role="alert">{err}</p>}
   <div className="sys-sheet-actions">
    <button type="button" className="btn coral wide" disabled={busy} onClick={save}>{busy?'One moment…':data.save}</button>
    {!adding&&<button type="button" className="btn ghost wide" disabled={busy} onClick={()=>setAdding(true)}>Add something</button>}
    <button type="button" className="btn quiet wide" disabled={busy} onClick={onLater}>Not now</button>
   </div>
  </div>
 </Sheet>;
}
