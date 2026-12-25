'use client';
// Bear Brain's Routines list: one short question at a time about a routine (which days, what time of day, school terms only),
// each skippable, and an edit panel to change any of it later. Saved through /api/bear/tasks/[id]/routine.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import type {BoardTask} from '@/lib/bear/board/service';
import {DAY_SHORT,WEEK_ORDER,binsLine,routineKey,routineQuestion,schoolish,termsFor,type DayPart,type QuestionId,type RoutineSettings,type SchoolSetting} from '@/lib/bear/understand/routine-settings';
import {AU_STATES,STATE_TERMS,stateFromTimezone,type AuState,type SchoolSystem,type Term} from '@/lib/bear/understand/school-terms';

type Body={days?:number[]|null;part?:DayPart|null;monthDay?:number|null;school?:SchoolSetting|null;asked?:QuestionId[];
 collect?:number[]|null;schoolName?:string;suburb?:string;binWeek?:string};
const save=(id:string,body:Body)=>apiSend(`/api/bear/tasks/${id}/routine`,body,'PATCH');
const ord=(n:number)=>`${n}${n%10===1&&n!==11?'st':n%10===2&&n!==12?'nd':n%10===3&&n!==13?'rd':'th'}`;
const PARTS:[DayPart,string][]=[['morning','Morning'],['afternoon','Afternoon'],['evening','Evening'],['any','Any time']];
const SYSTEMS:[SchoolSystem,string][]=[['state','State school'],['catholic','Catholic school'],['independent','Independent school'],['every','Every weekday']];

export function Days({value,onChange,multi=true}:{value:number[];onChange:(d:number[])=>void;multi?:boolean}){
 return <div className="routine-chips" role="group" aria-label="Days">{WEEK_ORDER.map(d=>{const on=value.includes(d);
  return <button key={d} type="button" className={`chip${on?' on':''}`} aria-pressed={on} onClick={()=>onChange(multi?(on?value.filter(x=>x!==d):[...value,d]):[d])}>{DAY_SHORT[d]}</button>;})}</div>;
}
function Terms({value,onChange}:{value:Term[];onChange:(t:Term[])=>void}){
 const rows=[0,1,2,3].map(i=>value[i]||{start:'',end:''});
 const set=(i:number,k:'start'|'end',v:string)=>onChange(rows.map((r,j)=>j===i?{...r,[k]:v}:r));
 return <div className="routine-terms">{rows.map((r,i)=><div key={i} className="routine-term"><span className="small muted">Term {i+1}</span>
  <label className="ce-field">First day<input type="date" value={r.start} onChange={e=>set(i,'start',e.target.value)}/></label>
  <label className="ce-field">Last day<input type="date" value={r.end} onChange={e=>set(i,'end',e.target.value)}/></label></div>)}</div>;
}
const filled=(t:Term[])=>t.filter(x=>x.start&&x.end&&x.start<=x.end);

/** The next question about one routine, inline under it in the list. */
export function RoutineAsk({task,timeZone,schools,onSaved,say,onSkip}:{task:BoardTask;timeZone:string;schools:string[];onSaved:()=>void;say:(t:string)=>void;onSkip?:()=>void}){
 const q=routineQuestion(task,{timeZone,schools});
 const [days,setDays]=useState<number[]>([]);const [md,setMd]=useState(1);const [terms,setTerms]=useState<Term[]>([]);const [busy,setBusy]=useState(false);
 const [text,setText]=useState<string|null>(null);const [touched,setTouched]=useState(false);
 if(!q)return null;
 // The collection day Bear can guess from the put-out day she gave before (the day after), until she taps her own.
 const picked=touched||!q.suggest?days:q.suggest.split(',').map(Number);
 // A school or suburb: Bear looks it up (term dates, the council's bin weeks), which can take a little while.
 const typed=(text??q.input?.value??'').trim();
 const lookingUp=q.id==='suburb'||(q.id==='terms'&&!task.routine?.school?.looked);
 const send=async(body:Body)=>{setBusy(true);try{await save(task.id,{...body,asked:[q.id]});setDays([]);setTerms([]);onSaved();}catch(e){say((e as Error).message);}finally{setBusy(false);}};
 const skip=<button type="button" className="link-btn small" disabled={busy} onClick={()=>onSkip?onSkip():send({})}>{onSkip?'Not now':'Skip'}</button>;
 const school=task.routine?.school||null;
 return <div className="routine-ask" role="group" aria-label={`About ${task.title}`}>
  <p className="routine-q">{q.text}</p>
  {q.id==='days'&&<><Days value={days} onChange={setDays} multi={q.multi}/><div className="routine-act"><button type="button" className="btn coral sm" disabled={busy||!days.length} onClick={()=>send({days})}>Save</button>{skip}</div></>}
  {q.id==='collect'&&<><Days value={picked} onChange={d=>{setTouched(true);setDays(d);}}/><p className="tiny muted">They’ll go out the evening before.</p><div className="routine-act"><button type="button" className="btn coral sm" disabled={busy||!picked.length} onClick={()=>send({collect:picked})}>Save</button>{skip}</div></>}
  {q.input&&lookingUp&&<form className="routine-act" onSubmit={e=>{e.preventDefault();if(typed.length>1)send(q.id==='suburb'?{suburb:typed}:{schoolName:typed});}}>
   <label className="sr-only" htmlFor={`in-${task.id}`}>{q.input.label}</label>
   <input id={`in-${task.id}`} className="routine-input" value={text??q.input.value??''} placeholder={q.input.placeholder} onChange={e=>setText(e.target.value)} maxLength={q.id==='suburb'?80:100} autoComplete="off"/>
   <button type="submit" className="btn coral sm" disabled={busy||typed.length<2}>{busy?'Looking it up…':'Look it up'}</button>
   {q.id==='terms'&&<button type="button" className="link-btn small" disabled={busy} onClick={()=>send({school:{system:'every'}})}>Every weekday instead</button>}{skip}</form>}
  {q.id==='binWeek'&&<><div className="routine-chips">{q.options!.map(o=><button key={o.value} type="button" className="chip" disabled={busy} onClick={()=>send({binWeek:o.value})}>{o.label}</button>)}</div>
   {task.routine?.bins?.source&&<p className="tiny muted">From <a href={task.routine.bins.source.url} target="_blank" rel="noopener noreferrer">{task.routine.bins.source.title||'the council’s site'}</a></p>}<div className="routine-act">{skip}</div></>}
  {q.id==='monthDay'&&<div className="routine-act"><label className="sr-only" htmlFor={`md-${task.id}`}>Day of the month</label>
   <select id={`md-${task.id}`} value={md} onChange={e=>setMd(+e.target.value)}>{Array.from({length:31},(_,i)=>i+1).map(n=><option key={n} value={n}>{ord(n)}</option>)}</select>
   <button type="button" className="btn coral sm" disabled={busy} onClick={()=>send({monthDay:md})}>Save</button>{skip}</div>}
  {(q.id==='part'||q.id==='school'||q.id==='state')&&<><div className="routine-chips">{q.options!.map(o=><button key={o.value} type="button" className={`chip${q.suggest===o.value?' suggested':''}`} disabled={busy}
   onClick={()=>send(q.id==='part'?{part:o.value as DayPart}:q.id==='school'?{school:{system:o.value as SchoolSystem,state:['state','catholic'].includes(o.value)?stateFromTimezone(timeZone):null}}:{school:{...(school||{system:'state'}),state:o.value as AuState}})}>
   {o.label}{q.suggest===o.value&&<span className="tiny muted"> · likely</span>}</button>)}</div><div className="routine-act">{skip}</div></>}
  {q.id==='terms'&&!lookingUp&&<><Terms value={terms} onChange={setTerms}/><div className="routine-act">
   <button type="button" className="btn coral sm" disabled={busy||!filled(terms).length} onClick={()=>send({school:{...(school||{system:'independent'}),terms:filled(terms)}})}>Save</button>
   <button type="button" className="link-btn small" disabled={busy} onClick={()=>send({school:{system:'every'}})}>Every weekday instead</button>{skip}</div></>}
 </div>;
}

/** Everything about one routine's timing, changeable in one go. */
export function RoutineEdit({task,timeZone,onSaved,onClose,say}:{task:BoardTask;timeZone:string;onSaved:()=>void;onClose:()=>void;say:(t:string)=>void}){
 const r:RoutineSettings=task.routine||{};const repeat=task.repeat||'week';
 const weekly=['day','weekday','week','fortnight'].includes(repeat);const isSchool=schoolish(task)||!!r.school;
 const [days,setDays]=useState<number[]>(r.days||[]);const [part,setPart]=useState<DayPart|null>(r.part||null);const [md,setMd]=useState<number|null>(r.monthDay||null);
 const [system,setSystem]=useState<SchoolSystem|null>(r.school?.system||null);const [state,setState]=useState<AuState|null>(r.school?.state||stateFromTimezone(timeZone));
 const [terms,setTerms]=useState<Term[]>(r.school?.terms||[]);const [busy,setBusy]=useState(false);
 const [name,setName]=useState(r.school?.name||'');
 const isBins=weekly&&(routineKey(task)==='bins'||!!r.bins);
 const [collect,setCollect]=useState<number[]>(r.bins?.collect||[]);const [suburb,setSuburb]=useState(r.bins?.suburb||'');
 const needTerms=system==='independent'||(!!system&&system!=='every'&&!!state&&!STATE_TERMS[state]);
 async function go(){setBusy(true);try{
  const body:Body={part};if(weekly&&!isBins)body.days=days.length?days:null;if(repeat==='month')body.monthDay=md;
  if(isBins&&collect.length&&collect.join()!==(r.bins?.collect||[]).join())body.collect=collect;
  if(isBins&&suburb.trim().length>1&&suburb.trim()!==(r.bins?.suburb||''))body.suburb=suburb.trim();
  if(isSchool)body.school=system?{system,state:['state','catholic'].includes(system)?state:null,terms:filled(terms).length?filled(terms):null,name:name.trim()||null}:null;
  // A new school name: Bear looks up its term dates (unless she typed them in herself).
  const nameChanged=name.trim()!==(r.school?.name||''),ownTerms=JSON.stringify(filled(terms))!==JSON.stringify(r.school?.terms||[]);
  if(body.school&&system!=='every'&&name.trim().length>1&&!ownTerms&&(nameChanged||(!r.school?.looked&&!filled(terms).length))){body.schoolName=name.trim();body.school.terms=null;}
  await save(task.id,body);onSaved();onClose();}catch(e){say((e as Error).message);}finally{setBusy(false);}}
 const bins=binsLine(task);
 const src=state?STATE_TERMS[state]:undefined;
 return <div className="routine-ask routine-edit-panel" role="group" aria-label={`When: ${task.title}`}>
  {weekly&&!isBins&&<><p className="routine-q">Which days?</p><Days value={days} onChange={setDays}/></>}
  {isBins&&<><p className="routine-q">Which day are they collected?</p><Days value={collect} onChange={setCollect}/><p className="tiny muted">They’ll go out the evening before.</p>
   <label className="ce-field" style={{marginTop:8}}>Suburb, for which bins go out each week<input value={suburb} onChange={e=>setSuburb(e.target.value)} maxLength={80} placeholder="For example, Marrickville NSW" autoComplete="off"/></label>
   {bins&&<p className="tiny muted">Next: {bins}{r.bins?.source?<> · from <a href={r.bins.source.url} target="_blank" rel="noopener noreferrer">{r.bins.council||'the council'}</a></>:null}</p>}
   {r.bins?.weekA?.length&&r.bins.anchor?<button type="button" className="link-btn small" disabled={busy} onClick={async()=>{setBusy(true);try{await save(task.id,{binWeek:'swap'});onSaved();onClose();}catch(e){say((e as Error).message);}finally{setBusy(false);}}}>Wrong week? Swap them</button>:null}</>}
  {repeat==='month'&&<><p className="routine-q">Which day of the month?</p><select value={md??''} onChange={e=>setMd(e.target.value?+e.target.value:null)} aria-label="Day of the month"><option value="">Not set</option>{Array.from({length:31},(_,i)=>i+1).map(n=><option key={n} value={n}>{ord(n)}</option>)}</select></>}
  <p className="routine-q">What time of day?</p>
  <div className="routine-chips">{PARTS.map(([v,l])=><button key={v} type="button" className={`chip${part===v?' on':''}`} aria-pressed={part===v} onClick={()=>setPart(part===v?null:v)}>{l}</button>)}</div>
  {isSchool&&<><p className="routine-q">Only on school days?</p>
   <div className="routine-chips">{SYSTEMS.map(([v,l])=><button key={v} type="button" className={`chip${system===v?' on':''}`} aria-pressed={system===v} onClick={()=>setSystem(system===v?null:v)}>{l}</button>)}</div>
   {(system==='state'||system==='catholic')&&<label className="ce-field" style={{marginTop:8}}>State<select value={state||''} onChange={e=>setState((e.target.value||null) as AuState|null)}><option value="">Choose</option>{AU_STATES.map(s=><option key={s} value={s}>{s}</option>)}</select></label>}
   {system==='catholic'&&<p className="tiny muted">Catholic schools usually follow the state’s terms, but can differ by a day or two. Check your school’s calendar, or add its dates below.</p>}
   {src&&(system==='state'||system==='catholic')&&<p className="tiny muted">Term dates from the {state} education department ({src.terms[0].start.slice(0,4)}–{src.terms[src.terms.length-1].end.slice(0,4)}). Pupil-free days aren’t included.</p>}
   {(needTerms||system==='catholic')&&<><label className="ce-field" style={{marginTop:8}}>Your school, and Bear will look up its term dates<input value={name} onChange={e=>setName(e.target.value)} maxLength={100} placeholder="For example, St Joseph’s Primary, Bardon" autoComplete="off"/></label>
    {r.school?.source&&filled(terms).length?<p className="tiny muted">Dates from <a href={r.school.source.url} target="_blank" rel="noopener noreferrer">{r.school.source.title||'the school’s site'}</a>. Check them against the school’s calendar.</p>:null}
    {r.school?.looked==='not_found'&&!filled(terms).length&&<p className="tiny muted">Bear couldn’t find {r.school.name||'your school'}’s term dates online.</p>}
    <details className="routine-own"><summary className="small muted">Or add the dates yourself</summary><Terms value={terms} onChange={setTerms}/></details></>}
  </>}
  {isSchool&&system&&system!=='every'&&!termsFor({school:{system,state,terms:filled(terms)}})&&<p className="tiny muted">Until the dates are added, it comes round every weekday.</p>}
  <div className="routine-act"><button type="button" className="btn coral sm" disabled={busy} onClick={go}>{busy?'Saving…':'Save'}</button><button type="button" className="link-btn small" onClick={onClose}>Cancel</button></div>
 </div>;
}
