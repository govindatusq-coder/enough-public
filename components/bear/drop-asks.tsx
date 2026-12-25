'use client';
// Drop Bear's two quick questions, right under what it took (lib/bear/understand/drop-asks.ts): does this come round regularly,
// and keep this list as a master list. One tap answers; "Just once" / "Not now" leave everything as it is.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';

export type Repeat='day'|'weekday'|'week'|'fortnight'|'month'|'year';
export interface DropAsksView{repeat:{taskId:string;title:string;suggest:Repeat}|null;master:{listId:string;title:string;count:number}|null}
const LABEL:Record<Repeat,string>={day:'Every day',weekday:'Every weekday',week:'Every week',fortnight:'Every fortnight',month:'Every month',year:'Every year'};
const ORDER:Repeat[]=['week','fortnight','month','year'];

export function DropAsks({asks}:{asks:DropAsksView|null|undefined}){
 const [rep,setRep]=useState<string|null>(null);const [mas,setMas]=useState<string|null>(null);const [busy,setBusy]=useState<string|null>(null);
 if(!asks||(!asks.repeat&&!asks.master))return null;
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

// On a master list in Bear Brain: put the regulars back on, ready to tick (only the ones not already there).
export function MasterRefill({listId,count,onDone,say}:{listId:string;count:number;onDone:()=>void;say:(t:string)=>void}){
 const [busy,setBusy]=useState(false);
 async function go(){setBusy(true);try{const r=await apiSend<{added:number}>(`/api/bear/board/lists/${listId}/master`,{action:'refill'});say(r.added?`${r.added===1?'One regular':`${r.added} regulars`} back on the list.`:'Your regulars are all on the list already.');onDone();}
  catch{say('That didn’t work just now.');}finally{setBusy(false);}}
 async function stop(){setBusy(true);try{await apiSend(`/api/bear/board/lists/${listId}/master`,{action:'stop'});say('It’s an ordinary list again.');onDone();}catch{say('That didn’t work just now.');}finally{setBusy(false);}}
 return <div className="master-refill"><button type="button" className="chip on" disabled={busy} onClick={()=>void go()}>↻ Add my regulars ({count})</button>
  <button type="button" className="link-btn small muted" disabled={busy} onClick={()=>void stop()}>Stop keeping it</button></div>;
}
