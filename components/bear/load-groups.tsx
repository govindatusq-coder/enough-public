'use client';
// Lighten Load, under the three choices: her load at a glance, in four groups (Ready for you, Due now, Hand it off, Still
// waiting). Each folds away until tapped and only groups with something in them show. A thing opens its task; "Hand it off"
// opens the ask with the person she named already filled in. A draft Bear has ready opens in her own Mail or Messages; Bear
// never sends anything itself.
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet} from '@/lib/bear/client';
import type {LoadGroup,LoadGroupKey} from '@/lib/bear/rre/load-groups';
import {Icon} from './v2';
import {SendDraftButton,SentNote} from './send-draft';

const DOT:Record<LoadGroupKey,string>={ready:'#3FA77A',due:'var(--coral)',handoff:'#F0A030',waiting:'#A9B4C2'};
const HINT:Record<LoadGroupKey,string>={ready:'Bear has done its part. You just check it.',due:'Past its date, today or tomorrow.',handoff:'Someone else could take these. Tap one to ask them.',waiting:'Nothing for you to do until they come back.'};

export function LoadGroups(){
 const [groups,setGroups]=useState<LoadGroup[]|null>(null);const [open,setOpen]=useState<LoadGroupKey|null>(null);const [sent,setSent]=useState<string|null>(null);
 const load=()=>apiGet<{groups:LoadGroup[]}>('/api/bear/rre/load').then(r=>setGroups(r.groups)).catch(()=>setGroups(g=>g||[]));
 useEffect(()=>{void load();},[]);
 if(!groups?.length&&!sent)return null;
 return <section className="gm-load" aria-label="Your load at a glance">
  {sent&&<SentNote taskId={sent} onUndone={()=>void load()} onClose={()=>setSent(null)}/>}
  {(groups||[]).map(g=>{const on=open===g.key;return <div key={g.key} className="v2-card v2-fold">
   <button type="button" className="v2-fold-head" aria-expanded={on} onClick={()=>setOpen(on?null:g.key)}>
    <span><i className="v2-dot" style={{background:DOT[g.key],display:'inline-block',marginRight:10,verticalAlign:'middle'}} aria-hidden="true"/>{g.title} ({g.count})</span>
    <span className={`v2-chev${on?' down':''}`} aria-hidden="true">{Icon.chevron()}</span></button>
   {on&&<><p className="small muted" style={{margin:'0 4px 6px'}}>{HINT[g.key]}</p>
    <ul className="v2-plist">{g.items.map(i=><li key={i.id}><Link href={g.key==='handoff'&&i.who?`/bear/brain/${i.id}?share=${encodeURIComponent(i.who)}`:`/bear/brain/${i.id}`} className="v2-prow">
     <span className="v2-prow-main"><strong>{i.title}</strong><span>{i.line}</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></Link>
     {i.draft&&<div style={{padding:'0 4px 12px'}}><SendDraftButton taskId={i.id} draft={i.draft} onSent={()=>{setSent(i.id);void load();}}/></div>}</li>)}</ul>
    {g.count>g.items.length&&<Link href="/bear/brain" className="small" style={{display:'block',margin:'2px 4px 10px'}}>{g.count-g.items.length} more in Bear Brain</Link>}</>}
  </div>;})}
 </section>;
}
