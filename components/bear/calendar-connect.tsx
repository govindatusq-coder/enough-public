'use client';
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Button} from './ui';

// Settings: connect or disconnect Outlook calendar (GoogleConnect below is the read-only Google equivalent). Shown only when it has been switched on and fully set up; otherwise renders nothing.
export function CalendarConnect(){
 const [s,setS]=useState<{available:boolean;connected:boolean}|null>(null);const [note,setNote]=useState<string|null>(()=>{if(typeof window==='undefined')return null;const q=new URLSearchParams(window.location.search).get('calendar');return q==='connected'?'Connected. Bear can now add events you approve.':q==='error'?'That didn’t connect. Nothing was changed. Try again.':null;});const [busy,setBusy]=useState(false);
 useEffect(()=>{apiGet<{available:boolean;connected:boolean}>('/api/bear/calendar/status').then(setS).catch(()=>setS(null));},[]);
 if(!s?.available)return null;
 async function off(){setBusy(true);try{await apiSend('/api/bear/calendar/account',{},'DELETE');setS({available:true,connected:false});setNote('Disconnected. Bear’s access is removed here. You can also remove it in your Microsoft account.');}catch(e){setNote((e as Error).message);}finally{setBusy(false);}}
 return <section className="section" aria-labelledby="cal"><p className="eyebrow" id="cal">Outlook calendar</p><div className="card">
  {s.connected?<>
   <p className="small">Connected. Bear adds an event only after you approve it (or, if you’ve said so, the kinds listed below), and never changes your other events. With Proactive Help on, Bear also looks at what’s coming up for things like camp or a trip to get ready for, and keeps only those (you can turn that off in Proactive Help).</p>
   <CalendarWithoutAsking/>
   <div className="btn-row"><Button className="sm" variant="quiet" disabled={busy} onClick={off}>Disconnect</Button></div>
  </>:<>
   <p className="small">Let Bear add events like school camps to your Outlook calendar, only after you approve each one. Microsoft will ask you to allow it. Bear never changes your other events. With Proactive Help on, it also looks at what’s coming up for things like camp or a trip to get ready for, and keeps only those.</p>
   <div className="btn-row"><a className="btn primary sm" href="/api/bear/calendar/connect">Connect Outlook calendar</a></div>
  </>}
  {note&&<p className="note" role="status" style={{marginTop:10}}>{note}</p>}
 </div></section>;
}

// What she said Bear can add to her Outlook calendar without asking (standing permissions, lib/bear/engine/standing.ts),
// each with its end date and a Stop. Nothing shows until she has given one, from the offer after approving an event.
type Standing={id:string;active:boolean;expiresAt:string;label:string;actionType:string};
function CalendarWithoutAsking(){
 const [list,setList]=useState<Standing[]>([]);const [note,setNote]=useState<string|null>(null);
 useEffect(()=>{apiGet<{enabled:boolean;permissions:Standing[]}>('/api/bear/standing').then(r=>setList(r.permissions)).catch(()=>setList([]));},[]);
 const on=list.filter(p=>p.active&&p.actionType==='create_calendar_event');
 if(!on.length&&!note)return null;
 async function stop(id:string){try{const r=await apiSend<{permissions:Standing[]}>(`/api/bear/standing?id=${encodeURIComponent(id)}`,{},'DELETE');setList(r.permissions);setNote('Stopped. Bear will ask you first again.');}catch(e){setNote((e as Error).message);}}
 const until=(iso:string)=>new Date(iso).toLocaleDateString('en-AU',{day:'numeric',month:'short'});
 return <div style={{marginTop:10}}>
  {on.map(p=><p key={p.id} className="small" style={{margin:'6px 0 0'}}>Adds {p.label} without asking, until {until(p.expiresAt)}.{' '}
   <button type="button" className="linklike" onClick={()=>stop(p.id)}>Stop</button></p>)}
  {note&&<p className="note" role="status" style={{marginTop:8}}>{note}</p>}
 </div>;
}

// Settings: connect or disconnect Google Calendar, read only, for Proactive Help. Shown only when the owner has set it up.
export function GoogleConnect(){
 const [s,setS]=useState<{available:boolean;connected:boolean}|null>(null);const [busy,setBusy]=useState(false);
 const [note,setNote]=useState<string|null>(()=>{if(typeof window==='undefined')return null;const q=new URLSearchParams(window.location.search).get('google');
  return q==='connected'?'Connected. Bear will look for things to get ready for.':q==='no_access'?'Google didn’t give Bear calendar access, so nothing was connected. Try again and leave the calendar box ticked.':q==='error'?'That didn’t connect. Nothing was changed. Try again.':null;});
 useEffect(()=>{apiGet<{available:boolean;connected:boolean}>('/api/bear/google/account').then(setS).catch(()=>setS(null));},[]);
 if(!s?.available)return null;
 async function off(){setBusy(true);try{await apiSend('/api/bear/google/account',{},'DELETE');setS({available:true,connected:false});setNote('Disconnected. Bear’s access is removed, and so is anything it kept from your Google calendar.');}catch(e){setNote((e as Error).message);}finally{setBusy(false);}}
 return <section className="section" aria-labelledby="gcal"><p className="eyebrow" id="gcal">Google Calendar</p><div className="card">
  {s.connected?<>
   <p className="small">Connected, read only. With Proactive Help on, Bear looks at the next few weeks for things like camp, a trip or a party to get ready for, and keeps only those (title and day). It never changes your calendar.</p>
   <div className="btn-row"><Button className="sm" variant="quiet" disabled={busy} onClick={off}>Disconnect</Button></div>
  </>:<>
   <p className="small">Let Bear look at your Google calendar for things like camp, a trip or a party, so it can have a list ready in time. Read only: Bear never changes your calendar, and keeps only the events it can help with.</p>
   <div className="btn-row"><a className="btn primary sm" href="/api/bear/google/connect">Connect Google Calendar</a></div>
  </>}
  {note&&<p className="note" role="status" style={{marginTop:10}}>{note}</p>}
 </div></section>;
}
