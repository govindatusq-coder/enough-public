'use client';
// "Delete list" at the foot of an open list in Bear Brain. She chooses what happens to what's on it; Undo brings it all back.
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import type {Say} from './board';

type Deleted={list:{id:string;title:string;icon:string;order:number};moved:string[];dropped:string[];also:string[]};

export function DeleteList({listId,title,count,onDone,say}:{listId:string;title:string;count:number;onDone:()=>void;say:Say}){
 const [asking,setAsking]=useState(false);const [busy,setBusy]=useState(false);
 async function go(items:'keep'|'drop'){setBusy(true);
  try{const r=await apiSend<Deleted>(`/api/bear/board/lists/${listId}?items=${items}`,{},'DELETE');
   const undo=()=>{apiSend(`/api/bear/board/lists/${listId}/restore`,r).then(()=>{say(`${title} is back.`);onDone();}).catch(()=>say('That didn’t come back just now. Try again.'));};
   say(items==='drop'||!count?`Deleted ${title}.`:`Deleted ${title}. ${count===1?'Its one thing is':`Its ${count} things are`} in My Brain Dump.`,undo);onDone();}
  catch(e){say((e as Error).message||'That didn’t delete just now.');setBusy(false);}}
 if(!asking)return <div className="del-list"><button type="button" className="del-list-btn" onClick={()=>setAsking(true)}>Delete list</button></div>;
 const n=count===1?'its one thing':`its ${count} things`;
 return <div className="del-list asking" role="group" aria-label={`Delete ${title}`}>
  <p className="del-list-q">Delete <strong>{title}</strong>?</p>
  {count>0?<>
   <button type="button" className="btn ghost" disabled={busy} onClick={()=>void go('keep')}>Delete list, move {n} to My Brain Dump</button>
   <button type="button" className="btn coral" disabled={busy} onClick={()=>void go('drop')}>Delete list and {n}</button>
  </>:<button type="button" className="btn coral" disabled={busy} onClick={()=>void go('keep')}>Delete list</button>}
  <button type="button" className="link-btn small" disabled={busy} onClick={()=>setAsking(false)}>Cancel</button>
 </div>;
}
