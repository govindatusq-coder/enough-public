'use client';
// Headspace questions (lib/bear/capacity). Always optional, never preselected, never in the way of help. No streaks, rewards or
// scores pushed at her; numbers only appear in Settings, and she can hide them there.
import {useEffect,useRef,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Art} from './art';

type Opt={value:number|string;label:string};type Item={id:string;text:string;options:Opt[]};
type Offer={id:'cci3'|'cci1'|'wpi1'|'ati1';version:string;items:Item[];pair:'pre'|'post'|null};
type Surface='onboarding'|'lighten_load'|'after_help'|'settings';
const send=(body:Record<string,unknown>)=>apiSend('/api/bear/capacity',body).catch(()=>null);

function Choices({item,value,onPick,compact}:{item:Item;value:unknown;onPick:(v:number|string)=>void;compact?:boolean}){
 return <div className={`chips hs-chips${compact?' hs-compact':''}`} role="radiogroup" aria-label={item.text}>
  {item.options.map(o=><button key={String(o.value)} type="button" role="radio" aria-checked={value===o.value}
   aria-label={typeof o.value==='number'&&item.options.length<=5?`${o.value}: ${o.label}`:o.label} className="chip" onClick={()=>onPick(o.value)}>{o.label}</button>)}
 </div>;
}

/** Onboarding: the three CCI-3 questions on one screen, then on. "Skip for now" needs no reason. */
export function HeadspaceScreen({offer,onDone}:{offer:Offer;onDone:()=>void}){
 const [a,setA]=useState<Record<string,number|string>>({});const started=useRef(0);const [busy,setBusy]=useState(false);
 useEffect(()=>{started.current=Date.now();},[]);
 const answered=Object.keys(a).length;
 async function done(){setBusy(true);await send({action:'record',instrument:offer.id,version:offer.version,answers:a,context:'onboarding',source:'prompted',pair:null,seconds:Math.round((Date.now()-started.current)/1000)});onDone();}
 async function skip(){setBusy(true);await send({action:'mark',instrument:offer.id,mark:'skipped',context:'onboarding'});onDone();}
 return <section className="ob-q hs" aria-live="polite">
  <Art file="capacity-rest" className="ob-art" alt="Mama Bear resting in an armchair with a cup of tea"/>
  <h1 className="ob-h">How’s your headspace?</h1>
  <p className="ob-p">Let’s see how much you’re carrying today.</p>
  {offer.items.map(item=><fieldset key={item.id} className="hs-item"><legend className="hs-q">{item.text}</legend>
   <Choices item={item} value={a[item.id]} onPick={v=>setA(x=>({...x,[item.id]:v}))}/></fieldset>)}
  <button type="button" className="btn coral wide ob-go" disabled={busy||!answered} onClick={done}>{busy?'One moment…':'Done'}</button>
  <button type="button" className="ob-skip ob-later" disabled={busy} onClick={skip}>Skip for now</button>
 </section>;
}
/** Fetches whether onboarding may ask (it is skipped entirely when switched off or already asked). */
export function useOnboardingHeadspace(on:boolean){
 const [offer,setOffer]=useState<Offer|null>(null);
 useEffect(()=>{if(!on)return;apiGet<{offer:Offer|null}>('/api/bear/capacity?surface=onboarding').then(r=>setOffer(r.offer)).catch(()=>null);},[on]);
 return offer;
}

/** One question inside an existing screen (Lighten Load, after finishing something). Shows only when the policy allows; one tap. */
export function RoomCheck({surface}:{surface:Exclude<Surface,'onboarding'|'settings'>}){
 const [offer,setOffer]=useState<Offer|null>(null);const [thanks,setThanks]=useState(false);const shown=useRef(0);
 useEffect(()=>{let live=true;apiGet<{offer:Offer|null}>(`/api/bear/capacity?surface=${surface}`).then(r=>{if(!live||!r.offer)return;
  // Only single-question checks belong inside another screen.
  if(r.offer.items.length!==1)return;setOffer(r.offer);shown.current=Date.now();void send({action:'mark',instrument:r.offer.id,mark:'shown',context:surface,pair:r.offer.pair});}).catch(()=>null);
  return ()=>{live=false;};},[surface]);
 if(thanks)return <p className="hs-thanks small muted" role="status">Thanks.</p>;
 if(!offer)return null;const item=offer.items[0];
 const pick=(v:number|string)=>{void send({action:'record',instrument:offer.id,version:offer.version,answers:{[item.id]:v},context:surface,source:'prompted',pair:offer.pair,seconds:Math.round((Date.now()-shown.current)/1000)});
  setOffer(null);setThanks(true);setTimeout(()=>setThanks(false),1800);};
 const notNow=()=>{void send({action:'mark',instrument:offer.id,mark:'dismissed',context:surface,pair:offer.pair});setOffer(null);};
 return <section className="hs-room" aria-label="Optional quick question">
  <div className="hs-room-head"><p className="hs-q">{item.text}</p><button type="button" className="hs-x" aria-label="Not now" onClick={notNow}>×</button></div>
  <Choices item={item} value={undefined} onPick={pick} compact/>
 </section>;
}

type History={prefs:{enabled:boolean;hideScores:boolean};answers:{at:string;instrument:string;status:string;score:number|null}[];pairs:number|{at:string|null;change:number;minutes:number}[];feedback:string[]};
const NAME:Record<string,string>={cci3:'Headspace (3 questions)',cci1:'Mental room (1 question)',wpi1:'Work interference',ati1:'Time on household admin'};
/** Settings: turn the questions off, hide numbers, check in when she wants, see or delete her answers. */
export function HeadspaceSettings(){
 const [h,setH]=useState<History|null>(null);const [checking,setChecking]=useState(false);const [msg,setMsg]=useState<string|null>(null);
 const load=()=>apiGet<History>('/api/bear/capacity?view=history').then(setH).catch(()=>null);
 useEffect(()=>{void load();},[]);
 if(!h)return null;
 const set=async(p:Partial<History['prefs']>)=>{await apiSend('/api/bear/capacity',p,'PUT').catch(()=>null);await load();};
 const recent=h.answers.filter(a=>a.status==='complete').slice(0,6);
 return <div className="card hs-settings">
  <p className="small">Bear sometimes asks one short, optional question about how much room you have in your head, at most once a day, and never while you’re in the middle of something. These are new questions Bear is trying out. They aren’t a test, a diagnosis or a score of you.</p>
  <div className="chips" role="group" aria-label="Headspace questions" style={{marginTop:10}}>
   <button type="button" className="chip" aria-pressed={h.prefs.enabled} onClick={()=>set({enabled:!h.prefs.enabled})}>{h.prefs.enabled?'Questions on':'Questions off'}</button>
   <button type="button" className="chip" aria-pressed={h.prefs.hideScores} onClick={()=>set({hideScores:!h.prefs.hideScores})}>Hide numbers</button>
  </div>
  {checking?<div style={{marginTop:12}}><p className="hs-q">How much mental room do you have right now?</p>
   <div className="chips hs-chips hs-compact" role="radiogroup" aria-label="How much mental room do you have right now?">{['None','Very little','Some','Quite a bit','Plenty'].map((l,v)=><button key={l} type="button" role="radio" aria-checked={false} className="chip" aria-label={`${v}: ${l}`} onClick={async()=>{await send({action:'record',instrument:'cci1',version:'1.0.0',answers:{reserve:v},context:'settings',source:'self',pair:null});setChecking(false);setMsg('Saved.');await load();}}>{l}</button>)}</div></div>
   :<div className="btn-row" style={{marginTop:10}}><button type="button" className="btn ghost sm" onClick={()=>{setMsg(null);setChecking(true);}}>Check in now</button></div>}
  {msg&&<p className="small muted" role="status">{msg}</p>}
  {recent.length>0&&<ul className="hs-list">{recent.map(a=><li key={a.at}><span>{new Date(a.at).toLocaleDateString('en-AU',{day:'numeric',month:'short'})} · {NAME[a.instrument]||a.instrument}</span>{a.score!==null&&<span className="muted">{a.score} / 100</span>}</li>)}</ul>}
  {recent.length>0&&!h.prefs.hideScores&&<p className="small muted">Higher means more room. Numbers are rounded here; Bear keeps your exact answers.</p>}
  {h.answers.length>0&&<div className="btn-row" style={{marginTop:10}}><button type="button" className="linklike small" onClick={async()=>{if(!confirm('Delete all your headspace answers? This can’t be undone.'))return;await apiSend('/api/bear/capacity',{},'DELETE').catch(()=>null);setMsg('Deleted.');await load();}}>Delete my answers</button></div>}
 </div>;
}

/** Bear Brain: a few plain lines about what Bear actually did this week. Nothing when there's nothing recorded. */
export function RoomMade(){
 const [lines,setLines]=useState<string[]>([]);
 useEffect(()=>{apiGet<{feedback:string[]}>('/api/bear/capacity?view=feedback').then(r=>setLines(r.feedback||[])).catch(()=>null);},[]);
 if(!lines.length)return null;
 return <section className="v2-card hs-made" aria-label="This week"><p className="hs-made-h">{lines[0]}</p>{lines.slice(1).map(l=><p key={l} className="small">{l}</p>)}</section>;
}
