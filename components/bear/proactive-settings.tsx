'use client';
// Settings › Proactive Help: on or off (off until she turns it on, unless she set it up in onboarding), the four quick answers,
// and what Bear is keeping for her, where she can take anything out or forget a whole thing.
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Button} from './ui';

type Opt={key:string;label:string};
export interface ProactiveView{prefs:{on:boolean;categories?:string[]|null;household?:string[]|null;week?:string|null;windows?:string[]|null};
 systems:{key:string;id:string;name:string;title:string;items:string[];answers:{question:string;value:string}[];listId:string|null}[];
 derived?:{household:string[]|null;week:string|null};options:{categories:Opt[];household:Opt[];week:Opt[];windows:Opt[]}}
const labels=(opts:Opt[],keys?:string[]|null)=>keys?.length?keys.map(k=>opts.find(o=>o.key===k)?.label||k).join(' · '):'Not answered';

// The section on the Settings page.
export function ProactiveSettings({onSaid}:{onSaid?:(t:string)=>void}){
 const [v,setV]=useState<ProactiveView|null>(null);const [busy,setBusy]=useState(false);
 useEffect(()=>{apiGet<ProactiveView>('/api/bear/proactive').then(setV).catch(()=>setV(null));},[]);
 if(!v)return null;
 async function toggle(){setBusy(true);try{const n=await apiSend<ProactiveView>('/api/bear/proactive',{on:!v!.prefs.on,via:'settings'},'PUT');setV(n);onSaid?.(n.prefs.on?'Proactive Help is on.':'Proactive Help is off.');}finally{setBusy(false);}}
 return <section className="section" aria-labelledby="proactive"><p className="eyebrow" id="proactive">Proactive Help</p><div className="card">
  <p className="small">When something you drop could become part of a simple system (your usual groceries, someone’s gift ideas, the car’s servicing), Bear quietly offers to set it up, one thing at a time. At most three a day, and never once you’ve dismissed it.</p>
  <p className="small muted" style={{marginTop:8}}>Proactive Help: <strong>{v.prefs.on?'on':'off'}</strong>{v.systems.length?<> · Bear is keeping <strong>{v.systems.length}</strong> {v.systems.length===1?'thing':'things'} for you</>:null}</p>
  <div className="btn-row"><Button className="sm" variant={v.prefs.on?'quiet':'primary'} disabled={busy} onClick={toggle}>{v.prefs.on?'Turn off':'Turn on'}</Button>
   <Link href="/bear/me/proactive" className="btn ghost sm">{v.prefs.on||v.systems.length?'Your answers and what Bear keeps':'Set it up'}</Link></div>
 </div></section>;
}

// The page: on/off, the four answers (tap to change), and what Bear keeps.
export function ProactivePage(){
 const [v,setV]=useState<ProactiveView|null>(null);const [busy,setBusy]=useState(false);const [note,setNote]=useState<string|null>(null);const [err,setErr]=useState<string|null>(null);
 const [d,setD]=useState<{categories:string[];household:string[];week:string|null;windows:string[]}>({categories:[],household:[],week:null,windows:[]});
 useEffect(()=>{apiGet<ProactiveView>('/api/bear/proactive').then(x=>{setV(x);setD({categories:x.prefs.categories||[],household:x.prefs.household||x.derived?.household||[],week:x.prefs.week??x.derived?.week??null,windows:x.prefs.windows||[]});}).catch(e=>setErr((e as Error).message));},[]);
 if(!v)return err?<p className="note coral" role="alert">{err}</p>:null;
 const flip=(k:'categories'|'household'|'windows',key:string)=>setD(x=>({...x,[k]:x[k].includes(key)?x[k].filter(y=>y!==key):[...x[k],key]}));
 async function save(on?:boolean){setBusy(true);setErr(null);
  try{setV(await apiSend<ProactiveView>('/api/bear/proactive',{...d,...(on!==undefined?{on}:{}),via:'settings'},'PUT'));setNote(on===false?'Proactive Help is off.':'Saved.');}
  catch(e){setErr((e as Error).message||'That didn’t save. Try again.');}finally{setBusy(false);}}
 async function edit(key:string,o:{removeItem?:string;forget?:boolean}){setBusy(true);try{setV(await apiSend<ProactiveView>('/api/bear/systems',{action:'edit',key,...o}));}finally{setBusy(false);}}
 const group=(title:string,k:'categories'|'household'|'windows',opts:Opt[])=><fieldset className="pro-q"><legend className="title">{title}</legend>
  <div className="chips" style={{marginTop:8}}>{opts.map(o=><button key={o.key} type="button" className="chip" aria-pressed={d[k].includes(o.key)} onClick={()=>flip(k,o.key)}>{o.label}</button>)}</div></fieldset>;
 return <>
  <p className="small muted" style={{marginTop:6}}>Proactive Help is <strong>{v.prefs.on?'on':'off'}</strong>. Every answer is optional; Bear only uses what you choose to tell it.</p>
  <div className="card" style={{marginTop:12,display:'grid',gap:14}}>
   {group('What would you like Bear to help with?','categories',v.options.categories)}
   {group('Who’s at home?','household',v.options.household)}
   <fieldset className="pro-q"><legend className="title">What does your usual week look like?</legend>
    <div className="chips" style={{marginTop:8}}>{v.options.week.map(o=><button key={o.key} type="button" className="chip" aria-pressed={d.week===o.key} onClick={()=>setD(x=>({...x,week:x.week===o.key?null:o.key}))}>{o.label}</button>)}</div></fieldset>
   {group('When is help most welcome?','windows',v.options.windows)}
   <div className="btn-row">{v.prefs.on?<><Button className="sm" disabled={busy} onClick={()=>save()}>Save</Button><Button className="sm" variant="quiet" disabled={busy} onClick={()=>save(false)}>Turn off Proactive Help</Button></>
    :<Button className="sm" disabled={busy} onClick={()=>save(true)}>Save and turn on</Button>}</div>
   {note&&<p className="small muted" role="status">{note}</p>}{err&&<p className="note coral" role="alert">{err}</p>}
  </div>
  <h2 style={{marginTop:24}}>What Bear keeps for you</h2>
  {!v.systems.length&&<p className="small muted" style={{marginTop:6}}>Nothing yet. When you say yes to one of Bear’s suggestions, it shows here.</p>}
  <ul className="pro-systems">{v.systems.map(s=><li key={s.key}>
   <p style={{fontWeight:700}}>{s.title}</p>
   {!!s.items.length&&<div className="pro-items">{s.items.map(i=><button key={i} type="button" disabled={busy} aria-label={`Take ${i} out`} onClick={()=>edit(s.key,{removeItem:i})}>{i} ✕</button>)}</div>}
   {s.answers.map(a=><p key={a.question} className="small muted" style={{marginTop:6}}>{a.question} <strong>{a.value}</strong></p>)}
   <div className="btn-row">{s.listId&&<Link href="/bear/brain" className="btn ghost sm">See it in Bear Brain</Link>}<Button className="sm" variant="quiet" disabled={busy} onClick={()=>edit(s.key,{forget:true})}>Forget this</Button></div>
  </li>)}</ul>
 </>;
}
