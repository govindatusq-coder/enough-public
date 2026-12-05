'use client';
// "What can I do here?" in Lighten Load → Get it Done. She asks; Bear looks at where she is (or the place she picks) and offers ONE
// thing with its reason and a direct action. Nothing is claimed about opening hours or stock unless she told Bear. Optional,
// weakly-supported ideas live here, never as unprompted alerts. "Useful here" / "Wrong time or place" teach Bear narrowly.
import {useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {currentLocation,isNativeApp,needsAppUpdate} from '@/lib/bear/client-native';
// An older iPhone app build has no location permission at all, so Bear doesn't try; she says where she is instead.
import type {HereResult} from '@/lib/bear/places/nearby';
import type {PlaceBook} from '@/lib/bear/places/model';

type Where={kind:'here';lat:number;lng:number;accuracyM:number|null}|{kind:'place';placeId:string};
export async function locate():Promise<{lat:number;lng:number;accuracyM:number|null}|null>{
 // An older Load Bear iPhone app isn't allowed location by iOS at all (the permission isn't in that build), so don't try.
 if(needsAppUpdate())return null;
 if(isNativeApp()){try{const r=await currentLocation();return {lat:r.lat,lng:r.lng,accuracyM:r.accuracyM};}catch{return null;}}
 if(typeof navigator==='undefined'||!navigator.geolocation)return null;
 return new Promise(res=>navigator.geolocation.getCurrentPosition(p=>res({lat:p.coords.latitude,lng:p.coords.longitude,accuracyM:p.coords.accuracy}),()=>res(null),{timeout:8000,maximumAge:120000,enableHighAccuracy:false}));
}
export function HereCard({minutes,onHome}:{minutes:number|null;onHome:()=>void}){
 const [book,setBook]=useState<PlaceBook|null>(null);const [r,setR]=useState<HereResult|null>(null);const [busy,setBusy]=useState(false);
 const [where,setWhere]=useState<Where|null>(null);const [noLoc,setNoLoc]=useState(false);const [fuel,setFuel]=useState(false);const [thanks,setThanks]=useState<string|null>(null);
 const ask=useCallback(async(w:Where|null,askFuel=false,skip:string[]=[])=>{setBusy(true);setThanks(null);
  try{const body=w?.kind==='place'?{placeId:w.placeId,here:null}:w?{here:{lat:w.lat,lng:w.lng,accuracyM:w.accuracyM},placeId:null}:{here:null,placeId:null};
   setR(await apiSend<HereResult>('/api/bear/places/here',{...body,minutes,askFuel,skip}));}catch{setR({suggestion:null,near:[],why:'Bear couldn’t look just now. Nothing has changed.'});}finally{setBusy(false);}},[minutes]);
 // Asked for "here": use her location once, for this answer only (never stored). If it isn't available, she picks a place.
 useEffect(()=>{let live=true;(async()=>{const b=await apiGet<{book:PlaceBook}>('/api/bear/places').then(x=>x.book).catch(()=>null);if(live)setBook(b);
  const loc=await locate();if(!live)return;if(loc){const w:Where={kind:'here',...loc};setWhere(w);await ask(w);}else{setNoLoc(true);setR(null);}})();return()=>{live=false;};},[ask]);
 // Finding where she is by name (no location needed): search, pick, and the place is saved and asked about straight away.
 type Found={name:string;address:string|null;lat:number;lng:number;kind:string};
 const [finding,setFinding]=useState(false);const [q,setQ]=useState('');const [found,setFound]=useState<Found[]|null>(null);const [searching,setSearching]=useState(false);const [findErr,setFindErr]=useState<string|null>(null);
 async function find(e:React.FormEvent){e.preventDefault();if(q.trim().length<2)return;setSearching(true);setFindErr(null);
  try{setFound((await apiGet<{places:Found[]}>(`/api/bear/places/search?q=${encodeURIComponent(q.trim())}`)).places);}catch{setFindErr('Place search isn’t answering just now. Try again in a minute.');}finally{setSearching(false);}}
 async function pick(f:Found){setFindErr(null);
  try{const r=await apiSend<{place:{id:string};book:PlaceBook}>('/api/bear/places',{place:{name:f.name,lat:f.lat,lng:f.lng,address:f.address,kind:f.kind,source:'manual'}});
   setBook(r.book);setFound(null);setQ('');setFinding(false);setNoLoc(false);const w:Where={kind:'place',placeId:r.place.id};setWhere(w);await ask(w,fuel);}
  catch{setFindErr('That place didn’t save. Try again.');}}
 const s=r?.suggestion;
 // "Something else": what she has already seen this time is skipped.
 const [seen,setSeen]=useState<string[]>([]);
 async function another(){if(!s)return;const next=[...seen,s.key];setSeen(next);await ask(where,fuel,next);}
 // Home: asked once she has a location and Bear doesn't know where home is. "Not home" isn't asked again today.
 const [homeAsk,setHomeAsk]=useState<'ask'|'saving'|null>(null);
 useEffect(()=>{if(!r?.askHome||where?.kind!=='here')return;let later=0;try{later=Number(localStorage.getItem('bear-home-ask-later')||0);}catch{/* no storage */}
  if(Date.now()-later>20*3600e3)queueMicrotask(()=>setHomeAsk('ask'));},[r,where]);
 async function thisIsHome(){if(where?.kind!=='here')return;setHomeAsk('saving');
  try{await apiSend('/api/bear/places/home',{lat:where.lat,lng:where.lng,accuracyM:where.accuracyM},'PUT');setHomeAsk(null);setSeen([]);await ask(where,fuel);setThanks('Saved. Bear will know when you’re home.');}
  catch{setHomeAsk('ask');setFindErr('That didn’t save. Try again.');}}
 function notHome(){try{localStorage.setItem('bear-home-ask-later',String(Date.now()));}catch{/* no storage */}setHomeAsk(null);}
 const [keeping,setKeeping]=useState(false);
 async function keep(f:NonNullable<NonNullable<HereResult['suggestion']>['newPlace']>){setKeeping(true);
  try{const x=await apiSend<{place:{id:string};book:PlaceBook}>('/api/bear/places',{place:{name:f.name,lat:f.lat,lng:f.lng,address:f.address,kind:f.kind,source:'manual'}});
   setBook(x.book);setR(cur=>cur?.suggestion?{...cur,suggestion:{...cur.suggestion,newPlace:undefined,placeId:x.place.id}}:cur);setThanks(`Saved. ${f.name} is one of your places now.`);}
  catch{setFindErr('That place didn’t save. Try again.');}finally{setKeeping(false);}}
 async function tell(verdict:'useful'|'wrong'){if(!s)return;await apiSend('/api/bear/places/feedback',{placeId:s.placeId,taskId:s.taskId||s.listId||s.key,verdict},'PUT').catch(()=>{});
  // The note is shown after the next suggestion has loaded, so it isn't wiped by it.
  if(verdict==='wrong'){await ask(where,fuel);setThanks('Got it. Bear won’t offer that here for now.');}else setThanks('Thanks. Bear will keep that in mind here.');}
 return <section className="gm-card here-card" aria-live="polite">
  <p className="gm-kicker">What can I do here?</p>
  {busy&&<p className="gm-card-line">Looking at what’s around you…</p>}
  {!busy&&r?.where?.label&&<p className="gm-card-small here-moment">{r.where.label}</p>}
  {!busy&&homeAsk&&<div className="here-home" role="group" aria-label="Are you at home?">
   <p className="gm-card-line"><strong>Are you at home right now?</strong></p>
   <p className="gm-card-small">So Bear can tell when you’re home and suggest things you can do there. Only this spot is kept, in your Load Bear, and you can forget it in Settings → Places.</p>
   <div className="chips gm-chips"><button type="button" className="chip" disabled={homeAsk==='saving'} onClick={()=>void thisIsHome()}>{homeAsk==='saving'?'Saving…':'Yes, this is home'}</button><button type="button" className="chip" onClick={notHome}>No</button></div>
  </div>}
  {!busy&&s&&<>
   <h1 className="gm-card-title">{s.title}</h1>
   <p className="gm-card-line">{s.why}</p>
   {s.placeId.startsWith('ctx:')?(s.strength==='weak'&&<p className="gm-card-small">A possibility, not a sure thing</p>)
    :<p className="gm-card-small">{s.placeName}{s.strength==='weak'?' · a possibility, not a sure thing':''}</p>}
   {s.caveats.length>0&&<ul className="here-caveats">{s.caveats.map(c=><li key={c}>{c}</li>)}</ul>}
   <div className="gm-actions">
    <Link className="btn coral wide" href={s.action.url} target={s.action.url.startsWith('http')?'_blank':undefined}>{s.action.label}</Link>
    {s.checkUrl&&<a className="btn ghost wide" href={s.checkUrl} target="_blank" rel="noopener noreferrer">Check hours in Maps</a>}
    <button type="button" className="btn quiet wide" onClick={()=>void another()}>Something else</button>
   </div>
   {/* A shop from the map she hasn't saved: one tap keeps it as one of her places (for reminders there, and next time). */}
   {s.newPlace&&<button type="button" className="gm-more" disabled={keeping} onClick={()=>void keep(s.newPlace!)}>{keeping?'Saving…':`Save ${s.placeName} to my places`}</button>}
   {!thanks?<div className="chips gm-chips" role="group" aria-label="Was this right?"><button type="button" className="chip" onClick={()=>tell('useful')}>Useful here</button><button type="button" className="chip" onClick={()=>tell('wrong')}>Wrong time or place</button></div>:<p className="gm-card-small" role="status">{thanks}</p>}
  </>}
  {!busy&&!s&&r&&<p className="gm-card-line">{r.why}</p>}
  {!busy&&!s&&seen.length>0&&<button type="button" className="gm-more" onClick={()=>{setSeen([]);void ask(where,fuel);}}>Show the first idea again</button>}
  {!busy&&!s&&thanks&&<p className="gm-card-small" role="status">{thanks}</p>}
  {!busy&&noLoc&&!r&&<p className="gm-card-line">Where are you right now?</p>}
  {!busy&&book&&book.places.length>0&&<div className="chips gm-chips" role="group" aria-label="Your places">{book.places.map(p=><button type="button" key={p.id} className="chip" aria-pressed={where?.kind==='place'&&where.placeId===p.id} onClick={()=>{const w:Where={kind:'place',placeId:p.id};setWhere(w);void ask(w,fuel);}}>📍 {p.name}</button>)}
   {book.places.some(p=>p.kind==='petrol')&&<button type="button" className="chip" aria-pressed={fuel} onClick={()=>{setFuel(!fuel);void ask(where,!fuel);}}>⛽ Fuel options</button>}</div>}
  {/* Wherever she is, she can say so: type the shop or place, pick it, and Bear answers (and keeps the place for next time). */}
  {!busy&&(noLoc||finding)&&<form className="here-find" onSubmit={find}>
   <input value={q} onChange={e=>setQ(e.target.value)} placeholder={book?.places.length?'Somewhere else? e.g. Coles Newtown':'Type the shop or place, e.g. Coles Newtown'} aria-label="Where are you?" enterKeyHint="search"/>
   <button type="submit" className="btn coral sm" disabled={searching||q.trim().length<2}>{searching?'…':'Search'}</button></form>}
  {!busy&&found&&(found.length?<ul className="v2-plist here-found">{found.map((f,i)=><li key={i}><button type="button" className="v2-prow" style={{width:'100%',textAlign:'left'}} onClick={()=>void pick(f)}><span className="v2-prow-main"><strong>{f.name}</strong><span>{f.address||''}</span></span></button></li>)}</ul>
   :<p className="gm-card-small">Nothing found. Try the shop and suburb, like “Coles Newtown”.</p>)}
  {!busy&&!noLoc&&!finding&&<button type="button" className="gm-more" onClick={()=>setFinding(true)}>Somewhere else?</button>}
  {findErr&&<p className="gm-card-small" role="alert">{findErr}</p>}
  <div className="gm-actions"><button type="button" className="btn quiet wide" onClick={onHome}>Not now</button></div>
 </section>;
}
