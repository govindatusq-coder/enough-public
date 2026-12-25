'use client';
// Drop Bear's two quick questions, right under what it took (lib/bear/understand/drop-asks.ts): does this come round regularly,
// and keep this list as a master list. One tap answers; "Just once" / "Not now" leave everything as it is.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import {Days} from '@/components/bear/routine-ask';
import {DAY_SHORT,WEEK_ORDER} from '@/lib/bear/understand/routine-settings';

export type Repeat='day'|'weekday'|'week'|'fortnight'|'month'|'year';
export type RhythmAskView=
 |{kind:'routine';key:string;taskId:string;title:string;routineId:string|null;candidate:string|null;name:string;also:string[]}
 |{kind:'repeat';key:string;taskId:string;title:string;suggest:Repeat;basis:'history'|'library'|'habit';every:string|null;when?:'morning'|'evening'|null};
// "Every night" for a bedtime habit, "Every morning" for vitamins: the same daily repeat, said the way she'd say it.
export const dailyLabel=(r:Repeat,when?:'morning'|'evening'|null)=>r==='day'&&when==='evening'?'Every night':r==='day'&&when==='morning'?'Every morning':LABEL[r];
export interface GroceryAskView{taskId:string;title:string;type:string|null;brand:string|null}
export interface DropAsksView{repeat:{taskId:string;title:string;suggest:Repeat}|null;master:{listId:string;title:string;count:number}|null;rhythm?:RhythmAskView|null;grocery?:GroceryAskView|null}
const LABEL:Record<Repeat,string>={day:'Every day',weekday:'Every weekday',week:'Every week',fortnight:'Every fortnight',month:'Every month',year:'Every year'};
const ORDER:Repeat[]=['week','fortnight','month','year'];

export function DropAsks({asks}:{asks:DropAsksView|null|undefined}){
 const [rep,setRep]=useState<string|null>(null);const [mas,setMas]=useState<string|null>(null);const [busy,setBusy]=useState<string|null>(null);
 if(!asks||(!asks.repeat&&!asks.master&&!asks.rhythm&&!asks.grocery))return null;
 if(asks.rhythm)return <RhythmAsk ask={asks.rhythm}/>;
 if(asks.grocery&&!asks.repeat&&!asks.master)return <GroceryAsk ask={asks.grocery}/>;
 const r=asks.repeat;const m=asks.master;
 const options=r?[r.suggest,...ORDER.filter(o=>o!==r.suggest)]:[];
 async function repeat(choice:Repeat|null){if(!r)return;if(!choice){setRep('Fine, just this once.');return;}setBusy('r');
  try{await apiSend(`/api/bear/tasks/${r.taskId}/repeat`,{repeat:choice});setRep(`${LABEL[choice]}. When you tick it off, the next one comes round.`);}
  catch{setRep('That didn’t save. You can set it on the task.');}finally{setBusy(null);}}
 async function master(keep:boolean){if(!m)return;setBusy('m');
  try{await apiSend(`/api/bear/board/lists/${m.listId}/master`,{action:keep?'keep':'skip'});setMas(keep?`${m.title} is a master list now. Next time, “Add my regulars” puts them all back.`:'Fine. Bear won’t ask about this list again.');}
  catch{setMas('That didn’t save. Try again from the list.');}finally{setBusy(null);}}
 return <div className="drop-asks">
  {r&&<div className="drop-ask"><p className="drop-ask-q">Does <strong>{r.title}</strong> come round regularly?</p>
   {rep?<p className="small teal-text" role="status">{rep}</p>:<div className="chips drop-ask-chips">
    {options.map((o,i)=><button key={o} type="button" className={`chip${i===0?' on':''}`} disabled={!!busy} onClick={()=>void repeat(o)}>{LABEL[o]}</button>)}
    <button type="button" className="chip" disabled={!!busy} onClick={()=>void repeat(null)}>Just once</button></div>}</div>}
  {m&&<div className="drop-ask"><p className="drop-ask-q">Keep <strong>{m.title}</strong> as a master list? What’s on it is remembered, and next time it all comes back with one tap.</p>
   {mas?<p className="small teal-text" role="status">{mas}</p>:<div className="chips drop-ask-chips">
    <button type="button" className="chip on" disabled={!!busy} onClick={()=>void master(true)}>Yes, keep it</button>
    <button type="button" className="chip" disabled={!!busy} onClick={()=>void master(false)}>Not now</button></div>}</div>}
 </div>;
}

/** Repeat on her chosen days of the week. */
export async function saveDays(taskId:string,days:number[]){
 await apiSend(`/api/bear/tasks/${taskId}/repeat`,{repeat:days.length===7?'day':'week'});
 if(days.length<7)await apiSend(`/api/bear/tasks/${taskId}/routine`,{days},'PATCH');
}
export const daysText=(days:number[])=>days.length===7?'every day':days.length===5&&[1,2,3,4,5].every(d=>days.includes(d))?'weekdays':WEEK_ORDER.filter(d=>days.includes(d)).map(d=>DAY_SHORT[d]).join(', ');

/** Pick the days, then save. */
export function ChooseDays({busy,onSave,onCancel}:{busy:boolean;onSave:(days:number[])=>void;onCancel:()=>void}){
 const [days,setDays]=useState<number[]>([]);
 return <div className="rhythm-days"><p className="small muted">Which days?</p><Days value={days} onChange={setDays}/>
  <div className="chips"><button type="button" className="chip on" disabled={busy||!days.length} onClick={()=>onSave(days)}>Save{days.length?` (${daysText(days)})`:''}</button>
   <button type="button" className="chip" disabled={busy} onClick={onCancel}>Back</button></div></div>;
}

// Bear Rhythm's one quiet question (lib/bear/rhythm/service.ts): part of a routine she keeps, or does it repeat. Every answer is
// remembered: "Just this once" rests it for 30 days, "Don't ask again" for good.
function RhythmAsk({ask}:{ask:RhythmAskView}){
 const [done,setDone]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [picking,setPicking]=useState(false);
 const post=(body:Record<string,unknown>)=>apiSend<{name?:string}>('/api/bear/rhythm',body);
 async function run(f:()=>Promise<string>){setBusy(true);try{setDone(await f());}catch{setDone('That didn’t save. Nothing has changed.');}finally{setBusy(false);}}
 const rest=(forever:boolean)=>run(async()=>{await post({action:forever?'never':'not_now',key:ask.key});return forever?'Fine. Bear won’t ask that again.':'Fine, just this once.';});
 if(ask.kind==='routine'){
  // "your usual Saturday morning errands", "your usual morning errands": weekdays keep their capital.
  const where=/^(?:Sun|Mon|Tues|Wednes|Thurs|Fri|Satur)day/.test(ask.name)?ask.name:ask.name.replace(/^./,c=>c.toLowerCase());
  return <div className="drop-asks"><div className="drop-ask rhythm-ask"><p className="drop-ask-q">Part of your usual <strong>{where}</strong>?{ask.also.length?<span className="small muted"> With {ask.also.join(', ')}.</span>:null}</p>
   {done?<p className="small teal-text" role="status">{done}</p>:<><div className="chips drop-ask-chips">
    <button type="button" className="chip on" disabled={busy} onClick={()=>void run(async()=>{const r=await post({action:'add_to_routine',key:ask.key,taskId:ask.taskId,routineId:ask.routineId,candidate:ask.candidate});return `Added to ${r.name||ask.name}. You’ll see it there in Bear Brain → Routines.`;})}>Add to routine</button>
    <button type="button" className="chip" disabled={busy} onClick={()=>void rest(false)}>Just this once</button></div>
    <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>void rest(true)}>Don’t ask again</button></>}</div></div>;
 }
 const weeklyish=['day','weekday','week','fortnight'].includes(ask.suggest);
 const options=ask.suggest==='day'?(['day','weekday','week'] as Repeat[]):[ask.suggest,...ORDER.filter(o=>o!==ask.suggest)];
 return <div className="drop-asks"><div className="drop-ask rhythm-ask"><p className="drop-ask-q">{ask.every?<>{ask.every} Make <strong>{ask.title}</strong> repeat?</>:ask.basis==='habit'?<>Make <strong>{ask.title}</strong> a routine?</>:<>Does <strong>{ask.title}</strong> come round regularly?</>}</p>
  {done?<p className="small teal-text" role="status">{done}</p>:<><div className="chips drop-ask-chips">
   {options.map((o,i)=><button key={o} type="button" className={`chip${i===0?' on':''}`} disabled={busy} onClick={()=>void run(async()=>{await apiSend(`/api/bear/tasks/${ask.taskId}/repeat`,{repeat:o});await post({action:'repeat_set',key:ask.key}).catch(()=>null);return ask.basis==='habit'?`${dailyLabel(o,ask.when)} it is. It’s in Bear Brain → Routines.`:`${LABEL[o]}. When you tick it off, the next one comes round.`;})}>{dailyLabel(o,ask.when)}</button>)}
   {weeklyish&&<button type="button" className="chip" disabled={busy} onClick={()=>setPicking(true)}>Choose days</button>}
   <button type="button" className="chip" disabled={busy} onClick={()=>void rest(false)}>Just once</button></div>
   {picking&&<ChooseDays busy={busy} onCancel={()=>setPicking(false)} onSave={days=>void run(async()=>{await saveDays(ask.taskId,days);await post({action:'repeat_set',key:ask.key}).catch(()=>null);return `${daysText(days).replace(/^./,c=>c.toUpperCase())} it is. It’s in Bear Brain → Routines.`;})}/>}
   <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>void rest(true)}>Don’t ask again</button></>}</div></div>;
}

// A grocery thing: the type and brand she likes, kept on it and remembered for next time (lib/bear/lists/grocery-prefs.ts).
export function GroceryAsk({ask}:{ask:GroceryAskView}){
 const [type,setType]=useState(ask.type||'');const [brand,setBrand]=useState(ask.brand||'');const [done,setDone]=useState<string|null>(null);const [busy,setBusy]=useState(false);
 async function save(any:boolean){setBusy(true);try{await apiSend(`/api/bear/tasks/${ask.taskId}/pref`,any?{type:type||null,brand:null,any:true}:{type:type||null,brand:brand||null});
  setDone(any?'Any brand it is. Bear won’t ask about that one again.':`Saved${[type,brand].filter(Boolean).length?`: ${[type,brand].filter(Boolean).join(' · ')}`:''}. Next time it’s already there.`);}
  catch{setDone('That didn’t save. You can add it on the item.');}finally{setBusy(false);}}
 return <div className="drop-asks"><div className="drop-ask grocery-ask"><p className="drop-ask-q">Any type or brand you like for <strong>{ask.title}</strong>? Bear will remember.</p>
  {done?<p className="small teal-text" role="status">{done}</p>:<><div className="grocery-pref-fields">
   <label className="small">Type<input className="input" value={type} maxLength={40} placeholder="e.g. fresh" onChange={e=>setType(e.target.value)}/></label>
   <label className="small">Brand<input className="input" value={brand} maxLength={40} placeholder="e.g. San Remo" onChange={e=>setBrand(e.target.value)}/></label></div>
   <div className="chips drop-ask-chips"><button type="button" className="chip on" disabled={busy||(!type.trim()&&!brand.trim())} onClick={()=>void save(false)}>Save</button>
    <button type="button" className="chip" disabled={busy} onClick={()=>void save(true)}>Any brand is fine</button></div></>}</div></div>;
}

// On a grocery item's own page: the type and brand she likes, changeable any time.
export function GroceryPrefRow({taskId,title,pref}:{taskId:string;title:string;pref:{type:string|null;brand:string|null;any?:boolean}|null}){
 const [open,setOpen]=useState(false);const text=pref?[pref.type,pref.brand].filter(Boolean).join(' · ')||(pref.any?'Any brand':''):'';
 if(open)return <GroceryAsk ask={{taskId,title,type:pref?.type||null,brand:pref?.brand||null}}/>;
 return <p className="small task-pref"><span className="muted">Type and brand: </span>{text||<span className="muted">none yet</span>} <button type="button" className="link-btn small" onClick={()=>setOpen(true)}>{text?'Change':'Add'}</button></p>;
}

// On a master list in Bear Brain: put the regulars back on, ready to tick (only the ones not already there).
export function MasterRefill({listId,count,onDone,say}:{listId:string;count:number;onDone:()=>void;say:(t:string)=>void}){
 const [busy,setBusy]=useState(false);
 async function go(){setBusy(true);try{const r=await apiSend<{added:number}>(`/api/bear/board/lists/${listId}/master`,{action:'refill'});say(r.added?`${r.added===1?'One regular':`${r.added} regulars`} back on the list.`:'Your regulars are all on the list already.');onDone();}
  catch{say('That didn’t work just now.');}finally{setBusy(false);}}
 async function stop(){setBusy(true);try{await apiSend(`/api/bear/board/lists/${listId}/master`,{action:'stop'});say('It’s an ordinary list again.');onDone();}catch{say('That didn’t work just now.');}finally{setBusy(false);}}
 return <div className="master-refill"><button type="button" className="chip on" disabled={busy} onClick={()=>void go()}>↻ Add my regulars ({count})</button>
  <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>void stop()}>Stop keeping it</button></div>;
}
