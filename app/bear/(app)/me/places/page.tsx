'use client';
// My places: rename, move the reminder area, set her own opening hours or travel time, turn a place or one reminder off, or remove
// it. Removing a place never touches the lists or tasks linked to it.
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';
import type {PlaceBook,Place} from '@/lib/bear/places/model';
import {isNativeApp,nativeInfo,openSettings,pickPlace,syncNative,type NativeInfo} from '@/lib/bear/client-native';
import {permissionWords} from '@/components/bear/places';
import {ErrorCard,Skeleton} from '@/components/bear/ui';
import {SmartBack} from '@/components/bear/smart-back';
export default function Places(){
 const [book,setBook]=useState<PlaceBook|null>(null);const [lists,setLists]=useState<{id:string;title:string}[]>([]);const [err,setErr]=useState<string|null>(null);
 const [info,setInfo]=useState<NativeInfo|null>(null);const [note,setNote]=useState<string|null>(null);const [edit,setEdit]=useState<string|null>(null);const [draft,setDraft]=useState<Partial<Place>&{hoursText?:string}>({});
 const load=()=>Promise.all([apiGet<{book:PlaceBook}>('/api/bear/places'),apiGet<{lists:{id:string;title:string}[]}>('/api/bear/board/lists')]).then(([p,l])=>{setBook(p.book);setLists(l.lists);}).catch(e=>setErr((e as Error).message));
 useEffect(()=>{void load();if(isNativeApp())nativeInfo().then(setInfo).catch(()=>{});},[]);
 if(err&&!book)return <main id="main" className="bear-screen"><ErrorCard message={err}/></main>;
 if(!book)return <main id="main" className="bear-screen"><Skeleton/></main>;
 const after=async(p:Promise<unknown>)=>{try{await p;await load();await syncNative(true);}catch(e){setErr((e as Error).message);}};
 const words=permissionWords(info);
 const [homeNote,setHomeNote]=[note,setNote];
 return <main id="main" className="bear-screen">
  <SmartBack fallback={{href:'/bear/me',label:'Settings'}}/>
  <h1>My places</h1>
  <p className="small muted" style={{marginTop:6}}>Shops and pick-up points for “Remind me…”. Bear sends at most one reminder per visit, never in your quiet hours. Where you go isn’t stored.</p>
  {info&&!words.ok&&<p className="note coral" style={{marginTop:10}}>{words.text} <button type="button" className="btn ghost sm" onClick={()=>{void openSettings();}}>Open Settings</button></p>}
  {/* Home was only used by "What can I do here?", which has gone. A home spot saved before stays until she forgets it. */}
  {book.home&&<section className="glass" style={{marginTop:16,padding:'12px 14px'}} aria-labelledby="home-h">
   <h2 id="home-h" style={{margin:0,fontSize:17}}>🏠 Home</h2>
   <p className="small muted" style={{margin:'4px 0 8px'}}>A home spot was saved on {new Date(book.home.setAt).toLocaleDateString('en-AU',{day:'numeric',month:'long',year:'numeric'})}. Bear doesn’t use it any more.</p>
   <button type="button" className="btn ghost sm" onClick={()=>after(apiSend('/api/bear/places/home',{},'DELETE')).then(()=>setHomeNote('Home forgotten.'))}>Forget it</button>
  </section>}
  {homeNote&&<p className="tiny muted" role="status" style={{margin:'6px 0 0'}}>{homeNote}</p>}
  {!book.places.length&&<p className="small" style={{marginTop:16}}>No places yet. Open a grocery list in Bear Brain and choose “Remind me at my shops”.</p>}
  <ul className="b-list glass" style={{marginTop:16,padding:'4px 8px'}}>{book.places.map(p=>{const off=book.off.includes(p.id);const links=book.links.filter(l=>l.placeId===p.id);
   return <li key={p.id} className="b-row" style={{flexDirection:'column',alignItems:'stretch'}}>
    <div style={{display:'flex',gap:8,alignItems:'center'}}><strong style={{flex:1}}>📍 {p.name}{off?' (off)':''}</strong>
     <button type="button" className="b-more" onClick={()=>{setEdit(edit===p.id?null:p.id);setDraft({name:p.name,radiusM:p.radiusM,travelMinutes:p.travelMinutes,hoursText:p.hours?.text||''});}}>Edit</button></div>
    {p.address&&<span className="tiny muted">{p.address}</span>}
    <ul className="tiny" style={{margin:'6px 0 0',paddingLeft:18}}>{links.map(l=><li key={l.id}>{l.listId?(lists.find(x=>x.id===l.listId)?.title||'A list')+' list':'A task'} · {l.enabled?'on':'off'} · <button type="button" className="linklike" onClick={()=>after(apiSend('/api/bear/places/links',{id:l.id,enabled:!l.enabled},'PUT'))}>{l.enabled?'Turn off':'Turn on'}</button> · <button type="button" className="linklike" onClick={()=>after(apiSend('/api/bear/places/links',{id:l.id},'DELETE'))}>Remove</button></li>)}</ul>
    {edit===p.id&&<div style={{marginTop:8,display:'grid',gap:6}}>
     <label className="small">Name<br/><input value={draft.name||''} maxLength={80} onChange={e=>setDraft(d=>({...d,name:e.target.value}))}/></label>
     <label className="small">Reminder area: about {draft.radiusM} m<br/><input type="range" min={100} max={400} step={25} value={draft.radiusM||150} onChange={e=>setDraft(d=>({...d,radiusM:+e.target.value}))}/></label>
     <label className="small">Minutes to get there (for leave-by reminders)<br/><input inputMode="numeric" value={draft.travelMinutes??''} onChange={e=>setDraft(d=>({...d,travelMinutes:e.target.value?Math.max(0,Math.min(240,+e.target.value||0)):null}))}/></label>
     <label className="small">Opening hours, if you want Bear to show them (Bear doesn’t look them up)<br/><input value={draft.hoursText||''} maxLength={120} onChange={e=>setDraft(d=>({...d,hoursText:e.target.value}))}/></label>
     <div className="btn-row">
      <button type="button" className="btn coral sm" onClick={()=>after(apiSend(`/api/bear/places/${p.id}`,{name:draft.name,radiusM:draft.radiusM,travelMinutes:draft.travelMinutes??null,hours:draft.hoursText||null},'PUT')).then(()=>setEdit(null))}>Save</button>
      {isNativeApp()&&<button type="button" className="btn ghost sm" onClick={async()=>{const r=await pickPlace({lat:p.lat,lng:p.lng}).catch(()=>null);if(r&&!('cancelled' in r))await after(apiSend(`/api/bear/places/${p.id}`,{lat:r.lat,lng:r.lng,address:r.address},'PUT'));}}>Move it</button>}
      <button type="button" className="btn ghost sm" onClick={()=>after(apiSend(`/api/bear/places/${p.id}`,{off:!off},'PUT'))}>{off?'Turn reminders on':'Turn reminders off'}</button>
      <button type="button" className="btn quiet sm" onClick={()=>after(apiSend(`/api/bear/places/${p.id}`,{},'DELETE'))}>Remove place</button>
     </div></div>}
   </li>;})}</ul>
  {book.places.length>0&&<label className="small" style={{display:'block',marginTop:16}}>After a reminder, wait at least<br/><select value={book.cooldownMin} onChange={e=>after(apiSend('/api/bear/places',{cooldownMin:+e.target.value},'PUT'))}>{[60,120,180,360,720,1440].map(m=><option key={m} value={m}>{m<120?`${m} minutes`:m<1440?`${m/60} hours`:'a day'}</option>)}</select><br/><span className="tiny muted">before reminding you at the same place again.</span></label>}
 </main>;
}
