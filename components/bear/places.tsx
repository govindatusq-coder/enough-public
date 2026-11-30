'use client';
// "Remind me at my shops" (and its siblings for other errands), on a list or a task. Short: say what it does, pick the shop (one
// of hers, or find it on Apple Maps), then iOS asks for location and notifications. Declining changes nothing about the list.
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Sheet} from '@/components/bear/ui';
import type {PlaceBook,Place} from '@/lib/bear/places/model';
import {enablePlaceReminders,isNativeApp,nativeInfo,openSettings,pickPlace,syncNative,type NativeInfo} from '@/lib/bear/client-native';

export function useNativeApp(){const [n,setN]=useState(false);useEffect(()=>{queueMicrotask(()=>setN(isNativeApp()));},[]);return n;}
export function usePlaces(){
 const [book,setBook]=useState<PlaceBook|null>(null);const [labels,setLabels]=useState<{id:string;title:string;label:string|null}[]>([]);
 const load=useCallback(()=>apiGet<{book:PlaceBook;lists:{id:string;title:string;label:string|null}[]}>('/api/bear/places').then(r=>{setBook(r.book);setLabels(r.lists);}).catch(()=>{}),[]);
 useEffect(()=>{void load();},[load]);return {book,labels,reload:load};
}

// What she gets from the permissions, in plain words, given what iOS allowed.
export function permissionWords(i:NativeInfo|null):{ok:boolean;text:string}{
 if(!i)return {ok:false,text:''};const l=i.location;
 if(!l.servicesEnabled)return {ok:false,text:'Location Services are off on this iPhone, so Bear can’t notice when you’re near. Your list works as usual.'};
 if(l.status==='denied'||l.status==='restricted')return {ok:false,text:'Location is off for Load Bear, so there won’t be arrival reminders. Your list works as usual, and “What can I do here?” in Lighten Load still works when you pick the place.'};
 if(l.status!=='always')return {ok:false,text:'iOS only lets Load Bear use location while it’s open, so it can’t remind you on arrival. Choose “Always” for Load Bear in Settings → Location if you want these reminders.'};
 if(!l.precise)return {ok:false,text:'Approximate location is on for Load Bear. iOS needs precise location to notice you’re near a shop. Turn on Precise Location in Settings if you want these reminders.'};
 if(!l.monitoringAvailable)return {ok:false,text:'This iPhone can’t watch for places. Your list works as usual.'};
 if(i.notifications==='denied')return {ok:false,text:'Notifications are off for Load Bear, so the reminder can’t show. Turn them on in Settings if you want it.'};
 return {ok:true,text:'On. When you’re near, Bear sends one reminder for that visit (never in your quiet hours). Nothing is ticked off unless you do it.'};
}

type Target={listId?:string|null;taskId?:string|null;title:string;label:string};
export function PlaceReminderSheet({target,book,onClose,onChanged}:{target:Target;book:PlaceBook;onClose:()=>void;onChanged:()=>void}){
 const [step,setStep]=useState<'intro'|'confirm'|'result'>('intro');const [picked,setPicked]=useState<{name:string;lat:number;lng:number;address:string|null;category:string|null;existing?:Place}|null>(null);
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);const [info,setInfo]=useState<NativeInfo|null>(null);
 async function find(){setErr(null);try{const r=await pickPlace(null);if('cancelled' in r)return;setPicked(r);setStep('confirm');}catch(e){setErr((e as Error).message);}}
 async function confirm(){if(!picked)return;setBusy(true);setErr(null);
  try{
   if(picked.existing)await apiSend('/api/bear/places/links',{placeId:picked.existing.id,listId:target.listId??null,taskId:target.taskId??null});
   else await apiSend('/api/bear/places',{place:{name:picked.name,lat:picked.lat,lng:picked.lng,address:picked.address,category:picked.category,source:'apple_maps'},link:{listId:target.listId??null,taskId:target.taskId??null}});
   // Only now, when she has switched it on, does iOS ask (location, then notifications).
   let i:NativeInfo|null=null;try{i=await enablePlaceReminders();}catch{i=await nativeInfo().catch(()=>null);}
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
   {step==='confirm'&&picked&&<>
    <h2 id="place-h">{picked.name}</h2>{picked.address&&<p className="small muted">{picked.address}</p>}
    <p className="small" style={{marginTop:8}}>Remind me about <strong>{target.title}</strong> when I’m near here?</p>
    <div className="btn-row" style={{marginTop:14}}><button type="button" className="btn coral" disabled={busy} onClick={confirm}>{busy?'One moment…':'Yes, remind me here'}</button><button type="button" className="btn ghost" disabled={busy} onClick={()=>setStep('intro')}>Choose another</button></div>
   </>}
   {step==='result'&&<>
    <h2 id="place-h">{words.ok?'Reminder on':'Saved, but iOS won’t remind you yet'}</h2>
    <p className="small">{words.text||'Saved.'}</p>
    <div className="btn-row" style={{marginTop:14}}>{!words.ok&&<button type="button" className="btn ghost" onClick={()=>{void openSettings();}}>Open Settings</button>}<Link className="btn quiet" href="/bear/me/places">My places</Link><button type="button" className="btn coral" onClick={onClose}>Done</button></div>
   </>}
   {err&&<p className="note coral" role="alert" style={{marginTop:10}}>{err}</p>}
 </div></Sheet>;
}

// The action itself, shown on a list or task in the iPhone app: "Remind me at my shops", or where it's already set.
export function PlaceAction({listId=null,taskId=null,title,label}:{listId?:string|null;taskId?:string|null;title:string;label:string|null}){
 const native=useNativeApp();const {book,reload}=usePlaces();const [open,setOpen]=useState(false);
 if(!native||!book||!label)return null;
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
