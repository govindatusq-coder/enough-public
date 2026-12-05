'use client';
// Me → Reminders: reminders on by default, the weekly note (which day, what time) and the busy-day note. Saved as she taps.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import type {Profile} from '@/lib/bear/domain/types';

const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const TIMES=Array.from({length:31},(_,i)=>6*60+i*30);   // 6 am to 9 pm
const clock=(m:number)=>{const h=Math.floor(m/60),mm=m%60;return `${h%12||12}${mm?':'+String(mm).padStart(2,'0'):''} ${h<12?'am':'pm'}`;};
const DEFAULT={on:true,weekday:0,minute:19*60,today:true,todayMinute:7*60+45};

export function BriefSettings({profile,onSaved}:{profile:Profile;onSaved:(msg:string)=>void}){
 const [brief,setBrief]=useState({...DEFAULT,...(profile.brief||{})});const [remind,setRemind]=useState(profile.remindDefault!==false);const [err,setErr]=useState<string|null>(null);
 const q=profile.notification;
 async function save(patch:{brief?:typeof brief;remindDefault?:boolean},msg:string){setErr(null);
  try{await apiSend('/api/bear/profile',patch,'PUT');onSaved(msg);}catch{setErr('That didn’t save. Try again.');}}
 const setB=(b:typeof brief,msg:string)=>{setBrief(b);void save({brief:b},msg);};
 return <div className="brief-settings">
  <label className="brief-row"><input type="checkbox" checked={remind} onChange={e=>{setRemind(e.target.checked);void save({remindDefault:e.target.checked},e.target.checked?'Bear will remind you about anything with a due date.':'Bear will only remind you about the ones you turn on.');}}/>
   <span><strong>Remind me about anything with a due date</strong><br/><span className="tiny muted">Bear times each one from what it depends on and what could go wrong. You can turn any one off on the task.</span></span></label>
  <label className="brief-row"><input type="checkbox" checked={brief.on} onChange={e=>setB({...brief,on:e.target.checked},e.target.checked?'Your weekly note is on.':'No weekly note.')}/>
   <span><strong>A note about your week</strong><br/><span className="tiny muted">What’s coming up, what Bear has ready, and what you got done.</span></span></label>
  {brief.on&&<div className="brief-when"><label><span className="sr-only">Day</span><select value={brief.weekday} onChange={e=>setB({...brief,weekday:Number(e.target.value)},'Saved.')}>{DAYS.map((d,i)=><option key={d} value={i}>{d}</option>)}</select></label>
   <label><span className="sr-only">Time</span><select value={brief.minute} onChange={e=>setB({...brief,minute:Number(e.target.value)},'Saved.')}>{TIMES.map(m=><option key={m} value={m}>{clock(m)}</option>)}</select></label></div>}
  <label className="brief-row"><input type="checkbox" checked={brief.today} onChange={e=>setB({...brief,today:e.target.checked},e.target.checked?'Bear will send a note on busy days.':'No busy-day notes.')}/>
   <span><strong>A heads-up on busy days</strong><br/><span className="tiny muted">First thing, when three or more things are due that day.</span></span></label>
  <p className="tiny muted" style={{marginTop:8}}>Never more than two a day (a third only for something due within a day), and never between {clock(q.quietStartMinute)} and {clock(q.quietEndMinute)}.</p>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </div>;
}
