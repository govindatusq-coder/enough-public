'use client';
// "Remind me" on a task with a deadline: her choice. Bear picks the time from what the task depends on and what could go wrong,
// and says why; she can snooze it, pick her own time, move the due date (Bear re-plans), or turn it off.
// How it reaches her depends on where she is: the newer iPhone app sends a notification (iOS asks once); a browser asks for
// notification permission; an older iPhone app build can't send notifications, so the reminder goes into her Calendar instead,
// which alerts her on time.
import {useCallback,useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {turnOnReminders,notificationsSupported} from '@/lib/bear/client-reminders';
import {enableNotifications,isNativeApp,needsAppUpdate,syncNative} from '@/lib/bear/client-native';

type View={eligible:boolean;why:string|null;on:boolean;by:'bear'|'you';at:string|null;when:string|null;ahead:string|null;risk:'low'|'medium'|'high'|null;reasons:string[];
 snoozedUntil:string|null;dueAt:string|null;dueTime:string|null;suggested:{at:string;when:string;ahead:string;reasons:string[];risk:'low'|'medium'|'high'}|null;calendarUrl:string|null};
const localInput=(iso:string)=>{const d=new Date(iso);const p=(n:number)=>String(n).padStart(2,'0');return `${d.getFullYear()}-${p(d.getMonth()+1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;};

// `routine`: its dates come from the days she chose (changed on the routine's own card), so there's no due date to move here.
export function ReminderPanel({taskId,onChanged,compact,routine}:{taskId:string;onChanged?:()=>void;compact?:boolean;routine?:boolean}){
 const [v,setV]=useState<View|null>(null);const [busy,setBusy]=useState(false);const [note,setNote]=useState<string|null>(null);const [err,setErr]=useState<string|null>(null);
 const [mode,setMode]=useState<'none'|'time'|'due'>('none');const [open,setOpen]=useState(false);const [time,setTime]=useState('');const [due,setDue]=useState('');const [dueTime,setDueTime]=useState('');
 const load=useCallback(()=>apiGet<{reminder:View}>(`/api/bear/tasks/${taskId}/remind`).then(r=>{setV(r.reminder);return r.reminder;}).catch(()=>null),[taskId]);
 useEffect(()=>{void load().then(r=>{if(r&&new URLSearchParams(window.location.search).get('remind')==='due'){setMode('due');setDue(r.dueAt||'');setDueTime(r.dueTime||'');}});},[load]);
 if(!v)return null;
 async function act(body:Record<string,unknown>,after?:string){setBusy(true);setErr(null);setNote(null);
  try{const r=await apiSend<{reminder:View;error:string|null}>(`/api/bear/tasks/${taskId}/remind`,body);setV(r.reminder);setMode('none');if(after)setNote(after);await syncNative(true);onChanged?.();return r.reminder;}
  catch(e){setErr((e as Error).message);return null;}finally{setBusy(false);}}
 // Turning it on: the reminder is saved first, then the device is asked whether it may notify.
 async function turnOn(){const r=await act({action:'on'});if(!r)return;
  if(isNativeApp()){try{const i=await enableNotifications();setNote(i.notifications==='denied'?'Reminder saved, but notifications are off for Load Bear in Settings, so it will only show in the app. You can also add it to your Calendar.':'Reminder on. Your phone will remind you.');}catch{setNote('Reminder on.');}return;}
  if(needsAppUpdate()){setNote('This version of the Load Bear app can’t send notifications. Add it to your Calendar and your iPhone will remind you at that time.');return;}
  if(notificationsSupported()&&Notification.permission!=='granted'){const res=await turnOnReminders().catch(()=>null);setNote(res?.granted?'Reminder on. You’ll get a notification.':'Reminder saved. Notifications aren’t allowed in this browser, so it will show in the app; you can also add it to your Calendar.');return;}
  setNote('Reminder on.');}
 const riskWord=(r:View['risk'])=>r==='high'?'It’s a risky one, so Bear reminds you early.':r==='medium'?'Bear leaves some margin.':null;
 const shown=v.on?{when:v.when,ahead:v.ahead,reasons:v.reasons,risk:v.risk}:v.suggested?{when:v.suggested.when,ahead:v.suggested.ahead,reasons:v.suggested.reasons,risk:v.suggested.risk}:null;
 // Compact (a job's page): with no due date it's one quiet line, not a card. It opens to the same date form.
 if(routine&&!v.eligible&&!note&&!err)return null;
 if(compact&&!v.eligible&&mode!=='due'&&!note&&!err)return v.why&&/due date/.test(v.why)?<p className="small muted" id="reminder" style={{marginTop:12}}>{v.dueAt?'':'No due date yet. '}<button type="button" className="linklike" onClick={()=>{setMode('due');setDue(v.dueAt||'');}}>{v.dueAt?'Move the due date':'Add one'}</button></p>:null;
 return <section className="v2-card v2-sec reminder-panel" aria-labelledby="remind-h" id="reminder">
  <h2 id="remind-h" className="v2-h3">Reminder</h2>
  {!v.eligible?<>
   <p className="small muted">{v.why}</p>
   {v.why&&/due date/.test(v.why)&&<button type="button" className="btn ghost sm" onClick={()=>{setMode('due');setDue(v.dueAt||'');}}>{v.dueAt?'Move the due date':'Add a due date'}</button>}
  </>:<>
   {shown&&<p className="small">{v.on?<><strong>{v.snoozedUntil?'Snoozed until':'On:'} {shown.when}</strong>{shown.ahead&&!v.snoozedUntil?` · ${shown.ahead}`:''}{v.by==='you'?' (your time)':''}</>
    :<>Bear would remind you <strong>{shown.when}</strong> · {shown.ahead}.</>}</p>}
   {shown&&v.by==='bear'&&!v.snoozedUntil&&!compact&&<ul className="here-caveats">{[...shown.reasons,...(riskWord(shown.risk)?[riskWord(shown.risk)!]:[])].map(r=><li key={r}>{r}</li>)}</ul>}
   {compact&&v.on&&!open&&<button type="button" className="linklike small" onClick={()=>setOpen(true)}>Change</button>}
   {(!compact||!v.on||open)&&<div className="btn-row" style={{marginTop:10,flexWrap:'wrap'}}>
    {!v.on?<button type="button" className="btn coral sm" disabled={busy} onClick={turnOn}>{busy?'One moment…':'Remind me'}</button>:<>
     <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'snooze',until:'hour'},'Snoozed for an hour.')}>Snooze 1 hour</button>
     <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'snooze',until:'evening'},'Snoozed until this evening.')}>This evening</button>
     <button type="button" className="btn ghost sm" disabled={busy} onClick={()=>act({action:'snooze',until:'tomorrow'},'Snoozed until tomorrow morning.')}>Tomorrow morning</button>
     <button type="button" className="btn quiet sm" disabled={busy} onClick={()=>{setMode(mode==='time'?'none':'time');setTime(v.at?localInput(v.at):'');}}>Change time</button>
    </>}
    {!routine&&<button type="button" className="btn quiet sm" disabled={busy} onClick={()=>{setMode(mode==='due'?'none':'due');setDue(v.dueAt||'');setDueTime(v.dueTime||'');}}>Move the due date</button>}
    {v.on&&<button type="button" className="btn quiet sm" disabled={busy} onClick={()=>act({action:'off'},'Reminder off.')}>Turn off</button>}
   </div>}
   {v.on&&v.calendarUrl&&<p className="small" style={{marginTop:8}}><a href={v.calendarUrl} target="_blank" rel="noopener noreferrer">Add to Calendar</a> <span className="muted">· your iPhone’s Calendar alerts you at that time</span></p>}
  </>}
  {mode==='time'&&<form className="reminder-form" onSubmit={e=>{e.preventDefault();if(time)void act({action:'at',at:new Date(time).toISOString()},'Reminder moved.');}}>
   <label className="small">Remind me at<br/><input type="datetime-local" value={time} onChange={e=>setTime(e.target.value)} required/></label>
   <button type="submit" className="btn coral sm" disabled={busy}>Save</button></form>}
  {mode==='due'&&<form className="reminder-form" onSubmit={e=>{e.preventDefault();if(due)void act({action:'due',dueAt:due,dueTime:dueTime||null},v.on?'Due date moved. Bear has re-planned the reminder.':'Due date saved.');}}>
   <label className="small">Due date<br/><input type="date" value={due} onChange={e=>setDue(e.target.value)} required/></label>
   <label className="small">Time (optional)<br/><input type="time" value={dueTime} onChange={e=>setDueTime(e.target.value)}/></label>
   <button type="submit" className="btn coral sm" disabled={busy}>Save</button></form>}
  {note&&<p className="note teal small" role="status" style={{marginTop:8}}>{note}</p>}
  {err&&<p className="note coral small" role="alert" style={{marginTop:8}}>{err}</p>}
 </section>;
}
