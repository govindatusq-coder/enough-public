'use client';
// Drop Bear's date button: Today, Tomorrow, Next Week, Next Weekend, Mark as Urgent, None, or Custom (a full Date & Time page
// with a calendar, an optional time, Urgent for an alarm, Repeat and an Early Reminder). Nothing is needed: Bear still reads
// dates from what she writes, and what she picks here wins.
import {useEffect,useRef,useState} from 'react';
import {createPortal} from 'react-dom';
import {EARLY,MONTHS,NO_WHEN,REPEATS,DAYS_SHORT,dayLabel,earlyShort,isSet,iso,parse,presets,repeatShort,summary,timeLabel,type Repeat,type When} from '@/lib/bear/when-dates';
export {NO_WHEN,isSet,summary,type When} from '@/lib/bear/when-dates';

const CalIcon=({n}:{n:number})=><span className="when-cal" aria-hidden="true">{n}</span>;
const AlarmIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="13" r="7.5"/><path d="M12 9.5V13l2.2 2M4.5 4.5 2.8 6.2M19.5 4.5l1.7 1.7"/></svg>;
const ClockIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/></svg>;
const CalendarIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 9.5h17M8 3v3.5M16 3v3.5"/><path d="M7.5 13h.01M10.5 13h.01M13.5 13h.01M16.5 13h.01M7.5 16h.01M10.5 16h.01M13.5 16h.01" strokeWidth="2.4"/></svg>;
const RepeatIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17 3l3 3-3 3M4 11V9a3 3 0 0 1 3-3h13M7 21l-3-3 3-3M20 13v2a3 3 0 0 1-3 3H4"/></svg>;
const BellIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15L6 16zM10 20.5a2 2 0 0 0 4 0"/></svg>;
export const WhenGlyph=()=><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="2.5" y="4.5" width="15" height="14" rx="2.5"/><path d="M2.5 9h15M6.5 2.5v3.5M13.5 2.5v3.5"/><path d="M6 12.5h.01M9 12.5h.01M12 12.5h.01M6 15.5h.01M9 15.5h.01" strokeWidth="2.2"/><circle cx="17.5" cy="17.5" r="4.6" fill="#fff"/><path d="M17.5 15.4v2.2l1.4.9"/></svg>;
// The chip's icon: the day's number, or the alarm when it's only urgent.
export const WhenChipIcon=({w}:{w:When})=>w.date?<CalIcon n={parse(w.date).getDate()}/>:<AlarmIcon/>;
function Toggle({on,onChange,label}:{on:boolean;onChange:(v:boolean)=>void;label:string}){return <button type="button" role="switch" aria-checked={on} aria-label={label} className={`when-switch${on?' on':''}`} onClick={()=>onChange(!on)}><span/></button>;}

// The button, its menu, and the Custom page.
export function WhenButton({value,onChange,title,disabled}:{value:When;onChange:(w:When)=>void;title:string;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [custom,setCustom]=useState(false);const wrap=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const off=(e:Event)=>{if(wrap.current&&!wrap.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('pointerdown',off);document.removeEventListener('keydown',esc);};},[open]);
 const p=presets();const pick=(date:string)=>{onChange({...value,date});setOpen(false);};
 const row=(label:string,icon:React.ReactNode,on:boolean,act:()=>void)=><li role="none"><button type="button" role="menuitemcheckbox" aria-checked={on} className="when-item" onClick={act}><span className="when-ico">{icon}</span><span className="grow">{label}</span>{on&&<span className="when-tick" aria-hidden="true">✓</span>}</button></li>;
 const n=(d:string)=>parse(d).getDate();
 return <div className="when-wrap" data-tour="drop-when" ref={wrap}>
  <button type="button" className={`dump-mic when-btn${open||isSet(value)?' on':''}`} aria-haspopup="menu" aria-expanded={open} aria-label={isSet(value)?`When: ${summary(value)}. Change`:'Add a date'} disabled={disabled} onClick={()=>setOpen(o=>!o)}><WhenGlyph/></button>
  {open&&<ul className="when-menu" role="menu" aria-label="When">
   {row('Custom',<span className="when-dots">•••</span>,false,()=>{setOpen(false);setCustom(true);})}
   {row('Next Week',<CalIcon n={n(p.nextWeek)}/>,value.date===p.nextWeek,()=>pick(p.nextWeek))}
   {row('Next Weekend',<CalIcon n={n(p.nextWeekend)}/>,value.date===p.nextWeekend&&p.nextWeekend!==p.nextWeek,()=>pick(p.nextWeekend))}
   {row('Tomorrow',<CalIcon n={n(p.tomorrow)}/>,value.date===p.tomorrow&&p.tomorrow!==p.nextWeek&&p.tomorrow!==p.nextWeekend,()=>pick(p.tomorrow))}
   {row('Today',<CalIcon n={n(p.today)}/>,value.date===p.today,()=>pick(p.today))}
   <li role="separator" className="when-sep"/>
   {row('Mark as Urgent',<AlarmIcon/>,value.urgent,()=>{onChange({...value,urgent:!value.urgent});setOpen(false);})}
   <li role="separator" className="when-sep"/>
   <li role="none"><button type="button" role="menuitemradio" aria-checked={!isSet(value)} className="when-item" onClick={()=>{onChange(NO_WHEN);setOpen(false);}}><span className="when-ico">{!isSet(value)&&<span className="when-tick">✓</span>}</span><span className="grow">None</span></button></li>
  </ul>}
  {custom&&<WhenSheet value={value} title={title} onCancel={()=>setCustom(false)} onDone={w=>{onChange(w);setCustom(false);}}/>}
 </div>;
}

// When the alarm goes off, in her words: "Bear will set an alarm for 6:30 pm" (30 minutes before 7 pm), "for 9 am the day before".
// Without Urgent, a time she picked (or an early reminder) is still exactly when Bear reminds her: "Bear will remind you at 7 pm".
function alarmNote(w:When,what='set an alarm for'){
 const due=parse(w.date!);const [h,m]=(w.time||'09:00').split(':').map(Number);due.setHours(h,m,0,0);const at=new Date(due.getTime()-(w.early||0)*60e3);
 const days=Math.round((new Date(due.getFullYear(),due.getMonth(),due.getDate()).getTime()-new Date(at.getFullYear(),at.getMonth(),at.getDate()).getTime())/864e5);
 const when=timeLabel(`${pad2(at.getHours())}:${pad2(at.getMinutes())}`);
 return `Bear will ${what} ${when}${days===1?' the day before':days>1?`, ${days} days before`:w.time||w.early?'':' on the day'}.`;
}
const pad2=(n:number)=>String(n).padStart(2,'0');
// The Custom page. Shown over everything (outside the card, whose blur would otherwise trap it).
function WhenSheet({value,title,onCancel,onDone}:{value:When;title:string;onCancel:()=>void;onDone:(w:When)=>void}){
 const p=presets();const [w,setW]=useState<When>(value.date?value:{...value,date:p.today});
 const [month,setMonth]=useState(()=>{const d=parse(w.date||p.today);return new Date(d.getFullYear(),d.getMonth(),1);});
 const [page,setPage]=useState<'main'|'repeat'|'early'>('main');
 const [root,setRoot]=useState<Element|null>(null);
 useEffect(()=>{queueMicrotask(()=>setRoot(document.querySelector('.bear')||document.body));const o=document.body.style.overflow;document.body.style.overflow='hidden';return()=>{document.body.style.overflow=o;};},[]);
 const set=(patch:Partial<When>)=>setW(x=>({...x,...patch}));
 const first=(month.getDay()+6)%7;const days=new Date(month.getFullYear(),month.getMonth()+1,0).getDate();
 const cells=[...Array(first).fill(null),...Array.from({length:days},(_,i)=>i+1)];
 const thisMonth=new Date(parse(p.today).getFullYear(),parse(p.today).getMonth(),1);
 const canBack=month>thisMonth;
 const note=w.urgent?(w.date?alarmNote(w):'Pick a date for the alarm.'):w.date&&(w.time||w.early!==null)?`${alarmNote(w,'remind you at')} Turn on Urgent to set an alarm.`:'Turn on Urgent to set an alarm.';
 if(!root)return null;
 return createPortal(<div className="when-sheet" role="dialog" aria-modal="true" aria-labelledby="when-h">
  <div className="when-sheet-in">
  {page==='main'?<>
   <header className="when-head">
    <button type="button" className="when-round" aria-label="Cancel" onClick={onCancel}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18"/></svg></button>
    <h2 id="when-h">Date &amp; Time</h2>
    <button type="button" className="when-round coral" aria-label="Done" onClick={()=>onDone(w.date?w:{...w,time:null,repeat:null,early:null})}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></button>
   </header>
   <p className="when-title">{title||'Your new to-do'}</p>
   <section className="when-card">
    <div className="when-row"><span className="when-ico"><CalendarIcon/></span><span className="grow"><strong>Date</strong>{w.date&&<span className="when-sub">{dayLabel(w.date)}</span>}</span>
     <Toggle label="Date" on={!!w.date} onChange={v=>set(v?{date:p.today}:{date:null,time:null})}/></div>
    {w.date&&<div className="when-calendar">
     <div className="when-month"><button type="button" className="when-month-name" onClick={()=>setMonth(thisMonth)} aria-label="Back to this month">{MONTHS[month.getMonth()]} {month.getFullYear()} <span aria-hidden="true">›</span></button>
      <span className="grow"/><button type="button" className="when-arrow" aria-label="Previous month" disabled={!canBack} onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()-1,1))}>‹</button>
      <button type="button" className="when-arrow" aria-label="Next month" onClick={()=>setMonth(new Date(month.getFullYear(),month.getMonth()+1,1))}>›</button></div>
     <div className="when-grid" role="grid" aria-label={`${MONTHS[month.getMonth()]} ${month.getFullYear()}`}>
      {DAYS_SHORT.map(d=><span key={d} className="when-dow" aria-hidden="true">{d}</span>)}
      {cells.map((d,i)=>{if(!d)return <span key={'e'+i}/>;const day=iso(new Date(month.getFullYear(),month.getMonth(),d,12));const past=day<p.today;
       return <button key={day} type="button" className={`when-day${day===w.date?' on':''}${day===p.today?' today':''}`} disabled={past} aria-pressed={day===w.date} aria-label={dayLabel(day)} onClick={()=>set({date:day})}>{d}</button>;})}
     </div>
    </div>}
    <div className="when-row"><span className="when-ico"><ClockIcon/></span><span className="grow"><strong>Time</strong>{w.time&&<span className="when-sub">{timeLabel(w.time)}</span>}</span>
     <Toggle label="Time" on={!!w.time} onChange={v=>set(v?{time:'09:00',date:w.date||p.today}:{time:null})}/></div>
    {w.time&&<label className="when-time"><span className="sr-only">Time</span><input type="time" value={w.time} step={300} onChange={e=>e.target.value&&set({time:e.target.value})}/></label>}
    <div className="when-row last"><span className="when-ico"><AlarmIcon/></span><span className="grow"><strong>Urgent</strong></span>
     <Toggle label="Urgent" on={w.urgent} onChange={v=>set({urgent:v})}/></div>
   </section>
   <p className="when-note">{note}</p>
   <section className="when-card">
    <button type="button" className="when-row link" disabled={!w.date} onClick={()=>setPage('repeat')}><span className="when-ico"><RepeatIcon/></span><span className="grow"><strong>Repeat</strong></span><span className="when-val">{repeatShort(w.repeat)}</span><span className="when-chev" aria-hidden="true">›</span></button>
    <button type="button" className="when-row link last" disabled={!w.date} onClick={()=>setPage('early')}><span className="when-ico"><BellIcon/></span><span className="grow"><strong>Early Reminder</strong></span><span className="when-val">{earlyShort(w.early)}</span><span className="when-chev" aria-hidden="true">›</span></button>
   </section>
   {!w.date&&<p className="when-note">Repeat and reminders need a date.</p>}
  </>:<>
   <header className="when-head">
    <button type="button" className="when-round" aria-label="Back" onClick={()=>setPage('main')}><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M15 5l-7 7 7 7"/></svg></button>
    <h2 id="when-h">{page==='repeat'?'Repeat':'Early Reminder'}</h2><span className="when-round ghost" aria-hidden="true"/>
   </header>
   <section className="when-card" role="radiogroup" aria-label={page==='repeat'?'Repeat':'Early Reminder'}>
    {(page==='repeat'?REPEATS:EARLY).map((o,i,all)=>{const on=page==='repeat'?w.repeat===o.key:w.early===o.key;
     return <button key={String(o.key)} type="button" role="radio" aria-checked={on} className={`when-row link${i===all.length-1?' last':''}`} onClick={()=>{set(page==='repeat'?{repeat:o.key as Repeat|null}:{early:o.key as number|null});setPage('main');}}>
      <span className="grow">{o.label}</span>{on&&<span className="when-tick" aria-hidden="true">✓</span>}</button>;})}
   </section>
   {page==='early'&&<p className="when-note">{w.time?`Before ${timeLabel(w.time)} on the day it’s due.`:'With no time set, “at the time” means 9 am on the day.'}</p>}
  </>}
  </div>
 </div>,root);
}
