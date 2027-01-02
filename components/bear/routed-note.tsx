'use client';
// Where a capture went, said plainly: "Created Groceries · 3 items" or "Added 3 items to Woolies", each list one tap away,
// a choice when two lists fit equally, and Undo (the things stay, back in My Brain Dump).
import {useState} from 'react';
import Link from 'next/link';
import {apiSend} from '@/lib/bear/client';

export interface RoutedView{captureId:string;groups:{listId:string|null;title:string;created:boolean;added:{id:string;title:string}[];already:{id:string;title:string}[];options?:{id:string;title:string}[];updated?:{id:string;title:string}|null}[]}
const items=(n:number)=>`${n} ${n===1?'item':'items'}`;
// What went in, by name when there are only a few ("milk, eggs and bread"); a count with the first few otherwise.
const named=(a:{title:string}[])=>{const t=a.map(x=>x.title);if(t.length<=4)return t.length>1?`${t.slice(0,-1).join(', ')} and ${t.at(-1)}`:t[0]||'';return `${t.length} items (${t.slice(0,3).join(', ')}…)`;};
const open=(id:string)=>`/bear/brain?open=${encodeURIComponent(id)}`;

export function RoutedNote({routed,onChanged}:{routed:RoutedView;onChanged?:()=>void}){
 const [state,setState]=useState<'shown'|'undone'|'busy'>('shown');const [picked,setPicked]=useState<Record<number,string>>({});
 const filed=routed.groups.some(g=>(g.listId&&(g.added.length||g.created))||g.options);
 async function undo(){setState('busy');try{await apiSend('/api/bear/lists/undo',{captureId:routed.captureId});setState('undone');onChanged?.();}catch{setState('shown');}}
 async function choose(i:number,o:{id:string;title:string}){try{await apiSend('/api/bear/lists/choose',{captureId:routed.captureId,listId:o.id});setPicked(p=>({...p,[i]:o.title}));onChanged?.();}catch{/* stays in My Brain Dump */}}
 if(state==='undone')return <div className="routed" role="status"><p className="routed-line">Undone. Everything you said is kept in My Brain Dump.</p></div>;
 return <div className="routed" role="status" aria-live="polite">
  {routed.groups.map((g,i)=>{
   if(g.updated)return <p key={i} className="routed-line">Changed to “{g.updated.title}”{g.title?<> in <Link href={open(g.listId!)}>{g.title}</Link></>:null}</p>;
   if(g.options){
    if(picked[i])return <p key={i} className="routed-line">Added {items(g.added.length)} to {picked[i]}</p>;
    return <div key={i} className="routed-line"><p style={{margin:0}}>{g.added.map(a=>a.title).join(', ')}: which list?</p>
     <div className="chips routed-chips">{g.options.map(o=><button key={o.id} type="button" className="chip" onClick={()=>choose(i,o)}>{o.title}</button>)}</div></div>;
   }
   if(!g.listId)return null;
   const n=g.added.length;
   const text=g.created?<>Created <Link href={open(g.listId)}>{g.title}</Link>{n?`: ${named(g.added)}`:''}</>:n?<>Added {named(g.added)} to <Link href={open(g.listId)}>{g.title}</Link></>:<>Already on <Link href={open(g.listId)}>{g.title}</Link></>;
   return <p key={i} className="routed-line">{text}{n&&g.already.length?<span className="faint"> · {g.already.length} already there</span>:null}</p>;
  })}
  {filed&&<button type="button" className="link-btn small routed-undo" disabled={state==='busy'} onClick={undo}>Undo</button>}
 </div>;
}
