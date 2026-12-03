'use client';
// "Remind me at my shops" (and its siblings for other errands), on a list or a task. Short: say what it does, pick the shop (one
// of hers, or find it on Apple Maps), then iOS asks for location and notifications. Declining changes nothing about the list.
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Sheet} from '@/components/bear/ui';
import type {PlaceBook,Place} from '@/lib/bear/places/model';
import {enablePlaceReminders,isNativeApp,needsAppUpdate,nativeInfo,openSettings,pickPlace,syncNative,type NativeInfo} from '@/lib/bear/client-native';
import {permissionWords} from '@/lib/bear/places/permission';
export {permissionWords};

export function useNativeApp(){const [n,setN]=useState(false);useEffect(()=>{queueMicrotask(()=>setN(isNativeApp()));},[]);return n;}
export function usePlaces(){
 const [book,setBook]=useState<PlaceBook|null>(null);const [labels,setLabels]=useState<{id:string;title:string;label:string|null}[]>([]);
 const load=useCallback(()=>apiGet<{book:PlaceBook;lists:{id:string;title:string;label:string|null}[]}>('/api/bear/places').then(r=>{setBook(r.book);setLabels(r.lists);}).catch(()=>{}),[]);
 useEffect(()=>{void load();},[load]);return {book,labels,reload:load};
}

type Target={listId?:string|null;taskId?:string|null;title:string;label:string};
type Found={name:string;address:string|null;lat:number;lng:number;kind:string};
export function PlaceReminderSheet({target,book,onClose,onChanged}:{target:Target;book:PlaceBook;onClose:()=>void;onChanged:()=>void}){
 const [step,setStep]=useState<'intro'|'search'|'confirm'|'result'>('intro');const [picked,setPicked]=useState<{name:string;lat:number;lng:number;address:string|null;category:string|null;kind?:string;existing?:Place}|null>(null);
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);const [info,setInfo]=useState<NativeInfo|null>(null);
 // The newer iPhone app opens Apple Maps; anything else (an older app build, a browser) searches by name right here.
 const native=isNativeApp();const [q,setQ]=useState('');const [found,setFound]=useState<Found[]|null>(null);
 async function find(){setErr(null);if(!native){setStep('search');return;}try{const r=await pickPlace(null);if('cancelled' in r)return;setPicked(r);setStep('confirm');}catch(e){setErr((e as Error).message);}}
 async function search(e?:React.FormEvent){e?.preventDefault();if(q.trim().length<2)return;setBusy(true);setErr(null);
  try{const r=await apiGet<{places:Found[]}>(`/api/bear/places/search?q=${encodeURIComponent(q.trim())}`);setFound(r.places);}catch(x){setErr((x as Error).message);}finally{setBusy(false);}}
 async function confirm(){if(!picked)return;setBusy(true);setErr(null);
  try{
   if(picked.existing)await apiSend('/api/bear/places/links',{placeId:picked.existing.id,listId:target.listId??null,taskId:target.taskId??null});
   else await apiSend('/api/bear/places',{place:{name:picked.name,lat:picked.lat,lng:picked.lng,address:picked.address,category:picked.category,...(picked.kind?{kind:picked.kind}:{}),source:native?'apple_maps':'manual'},link:{listId:target.listId??null,taskId:target.taskId??null}});
   // Only now, when she has switched it on, does iOS ask (location, then notifications). Without the newer app there's nothing to ask.
   let i:NativeInfo|null=null;if(native){try{i=await enablePlaceReminders();}catch{i=await nativeInfo().catch(()=>null);}}
   setInfo(i);await syncNative(true);onChanged();setStep('result');
  }catch(e){setErr((e as Error).message);}finally{setBusy(false);}}
 const words=permissionWords(info);
 return <Sheet label={target.label} onClose={onClose}><div className="place-sheet">
   {step==='intro'&&<>
    <h2 id="place-h">{target.label}</h2>
    <p className="small">When you’re near the place you choose, Bear sends one reminder with what’s on <strong>{target.title}</strong>, so you don’t have to remember it at the door.</p>
    <p className="tiny muted">Your location is used on your phone to notice you’re near your places. Where you go isn’t stored or sent to Bear.</p>
    {book.places.length>0&&<><p className="small" style={{marginTop:12}}>One of your places:</p>
     <div className="chips" style={{gap:6}}>{book.places.map(p=><button type="button" key={p.id} className="chip" onClick={()=>{setPicked({name:p.name,lat:p.lat,lng:p.lng,address:p.address,category:null,existing:p});setStep('confirm');}}>📍 {p.name}</button>)}</div></>}
    <div className="btn-row" style={{marginTop:14}}><button type="button" className="btn coral" onClick={find}>{book.places.length?'Find another place':'Find the place'}</button><button type="button" className="btn quiet" onClick={onClose}>Not now</button></div>
   </>}
   {step==='search'&&<>
    <h2 id="place-h">Find the place</h2>
    <form onSubmit={search} style={{display:'flex',gap:8,marginTop:6}}><input autoFocus value={q} onChange={e=>setQ(e.target.value)} placeholder="e.g. Woolworths Marrickville" aria-label="Shop or centre name" enterKeyHint="search" style={{flex:1,minWidth:0}}/><button type="submit" className="btn coral sm" disabled={busy||q.trim().length<2}>{busy?'…':'Search'}</button></form>
    {found&&(found.length?<ul className="v2-plist" style={{marginTop:10}}>{found.map((f,i)=><li key={i}><button type="button" className="v2-prow" style={{width:'100%',textAlign:'left'}} onClick={()=>{setPicked({name:f.name,lat:f.lat,lng:f.lng,address:f.address,category:null,kind:f.kind});setStep('confirm');}}><span className="v2-prow-main"><strong>{f.name}</strong><span>{f.address||''}</span></span></button></li>)}</ul>
     :<p className="small muted" style={{marginTop:10}}>Nothing found. Try the shop and suburb, like “Coles Newtown”.</p>)}
    <div className="btn-row" style={{marginTop:12}}><button type="button" className="btn quiet" onClick={()=>setStep('intro')}>Back</button></div>
   </>}
   {step==='confirm'&&picked&&<>
    <h2 id="place-h">{picked.name}</h2>{picked.address&&<p className="small muted">{picked.address}</p>}
    <p className="small" style={{marginTop:8}}>Remind me about <strong>{target.title}</strong> when I’m near here?</p>
    <div className="btn-row" style={{marginTop:14}}><button type="button" className="btn coral" disabled={busy} onClick={confirm}>{busy?'One moment…':'Yes, remind me here'}</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>setStep('intro')}>Choose another</button></div>
   </>}
   {step==='result'&&<>
    <h2 id="place-h">{!native?'Place saved':words.ok?'Reminder on':'Saved, but iOS won’t remind you yet'}</h2>
    <p className="small">{!native?'Arrival reminders start once the newer Load Bear app is on your phone. Until then, “What can I do here?” in Lighten Load can use this place.':words.text||'Saved.'}</p>
    <div className="btn-row" style={{marginTop:14}}>{native&&!words.ok&&<button type="button" className="btn ghost" onClick={()=>{void openSettings();}}>Open Settings</button>}<Link className="btn quiet" href="/bear/me/places">My places</Link><button type="button" className="btn coral" onClick={onClose}>Done</button></div>
   </>}
   {err&&<p className="note coral" role="alert" style={{marginTop:10}}>{err}</p>}
 </div></Sheet>;
}

// The action itself, shown on a list or task in the iPhone app (any build): "Remind me at my shops", or where it's already set.
// In an older build the place is found by name and saved; arrival reminders start with the newer build.
export function PlaceAction({listId=null,taskId=null,title,label}:{listId?:string|null;taskId?:string|null;title:string;label:string|null}){
 const native=useNativeApp();const {book,reload}=usePlaces();const [open,setOpen]=useState(false);
 const [old,setOld]=useState(false);useEffect(()=>{queueMicrotask(()=>setOld(needsAppUpdate()));},[]);
 if(!(native||old)||!book||!label)return null;
 const links=book.links.filter(l=>(listId?l.listId===listId:l.taskId===taskId));
 const at=links.map(l=>({l,p:book.places.find(p=>p.id===l.placeId)})).filter(x=>x.p);
 return <>
  {at.length?<p className="place-on small"><span aria-hidden="true">📍</span> {at.map(x=>x.p!.name).join(', ')}{at.some(x=>!x.l.enabled)?' (off)':''} · <Link href="/bear/me/places">Change</Link></p>
   :<button type="button" className="chip place-chip" onClick={()=>setOpen(true)}><span aria-hidden="true">📍</span> {label}</button>}
  {open&&<PlaceReminderSheet target={{listId,taskId,title,label}} book={book} onClose={()=>setOpen(false)} onChanged={()=>{void reload();}}/>}
 </>;
}

// A parcel or order to pick up: is it ready, and until when? Only "ready" makes it something to remind her about.
type Collection={status:'not_ready'|'ready'|'collected';placeId:string|null;holdUntil:string|null}|null;
export function CollectionPanel({taskId,title,collection,onChanged}:{taskId:string;title:string;collection:Collection;onChanged:()=>void}){
 const {book}=usePlaces();const [until,setUntil]=useState('');const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 if(!/\b(parcel|package|order|collect|pick ?up|click (?:and|&) collect)\b/i.test(title))return null;
 async function set(status:'ready'|'not_ready'|'collected'){setBusy(true);setErr(null);
  try{const hold=status==='ready'&&until?new Date(until).toISOString():null;await apiSend(`/api/bear/tasks/${taskId}/collection`,{status,placeId:collection?.placeId??null,holdUntil:hold},'PUT');await syncNative(true);onChanged();}
  catch(e){setErr((e as Error).message);}finally{setBusy(false);}}
 const place=collection?.placeId?book?.places.find(p=>p.id===collection.placeId):null;
 return <section className="v2-card v2-sec" aria-labelledby="collect-h"><h2 id="collect-h" className="v2-h3">Collecting it</h2>
  {collection?.status==='ready'?<p className="small">Ready to collect{place?` at ${place.name}`:''}{collection.holdUntil?`, held until ${new Date(collection.holdUntil).toLocaleString('en-AU',{weekday:'short',hour:'numeric',minute:'2-digit'})}`:''}.</p>
   :collection?.status==='collected'?<p className="small">You said you’ve collected it. Tick it off when it’s all done.</p>
   :<p className="small muted">Bear only reminds you about this once you say it’s ready.</p>}
  {collection?.status!=='ready'&&<label className="small" style={{display:'block',marginTop:8}}>Held until (if you know)<br/><input type="datetime-local" value={until} onChange={e=>setUntil(e.target.value)}/></label>}
  <div className="btn-row" style={{marginTop:10}}>
   {collection?.status!=='ready'?<button type="button" className="btn coral sm" disabled={busy} onClick={()=>set('ready')}>It’s ready to collect</button>:<button type="button" className="btn ghost sm" disabled={busy} onClick={()=>set('collected')}>I’ve collected it</button>}
   {collection?.status==='ready'&&<button type="button" className="btn quiet sm" disabled={busy} onClick={()=>set('not_ready')}>Not ready after all</button>}
  </div>
  <div style={{marginTop:10}}><PlaceAction taskId={taskId} title={title} label="Remind me where I collect it"/></div>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </section>;
}
