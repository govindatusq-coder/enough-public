'use client';
// Drop Bear's 📍 button, beside the date: where it happens. She types a place or an address, or taps one of the places she has
// already saved (Settings → Places). It goes on what she drops, and shows on the task with a link to open it in Maps. Optional,
// nothing is looked up, and her own location is never read: only what she types or picks.
import {useEffect,useRef,useState} from 'react';
import {apiGet} from '@/lib/bear/client';

export const PinGlyph=({size=24}:{size?:number})=><svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z"/><circle cx="12" cy="10" r="2.4"/></svg>;

// Opens the place in the phone's maps (Apple Maps on iPhone; Google Maps elsewhere). Only when she taps it.
export const mapsHref=(where:string)=>`https://maps.apple.com/?q=${encodeURIComponent(where)}`;

let saved:string[]|null=null;
export function WhereButton({value,onChange,disabled}:{value:string;onChange:(w:string)=>void;disabled?:boolean}){
 const [open,setOpen]=useState(false);const [draft,setDraft]=useState(value);const [places,setPlaces]=useState<string[]>(saved||[]);
 const wrap=useRef<HTMLDivElement>(null);
 useEffect(()=>{if(!open)return;const off=(e:Event)=>{if(wrap.current&&!wrap.current.contains(e.target as Node))setOpen(false);};const esc=(e:KeyboardEvent)=>{if(e.key==='Escape')setOpen(false);};
  document.addEventListener('pointerdown',off);document.addEventListener('keydown',esc);return()=>{document.removeEventListener('pointerdown',off);document.removeEventListener('keydown',esc);};},[open]);
 useEffect(()=>{if(!open||saved)return;apiGet<{book:{places:{name:string;address:string|null}[]}}>('/api/bear/places').then(r=>{saved=r.book.places.map(p=>p.address?`${p.name}, ${p.address}`:p.name).slice(0,6);setPlaces(saved);}).catch(()=>{});},[open]);
 const done=(w:string)=>{onChange(w.trim().slice(0,160));setOpen(false);};
 return <div className="when-wrap where-wrap" ref={wrap}>
  <button type="button" className={`dump-mic when-btn where-btn${open||value?' on':''}`} aria-haspopup="dialog" aria-expanded={open} aria-label={value?`Where: ${value}. Change`:'Add a place'} disabled={disabled} onClick={()=>{setDraft(value);setOpen(o=>!o);}}><PinGlyph/></button>
  {open&&<div className="when-menu where-menu" role="dialog" aria-label="Where">
   <form onSubmit={e=>{e.preventDefault();done(draft);}}>
    <label htmlFor="where-text" className="where-h">Where is it?</label>
    <input id="where-text" value={draft} onChange={e=>setDraft(e.target.value)} placeholder="A place or address, e.g. Marrickville Library" maxLength={160} autoFocus autoComplete="street-address" enterKeyHint="done"/>
    {places.length>0&&<div className="where-saved" aria-label="Your places">{places.map(p=><button key={p} type="button" className="chip" onClick={()=>done(p)}><PinGlyph size={15}/>{p}</button>)}</div>}
    <div className="where-actions">
     {value&&<button type="button" className="link-btn small" onClick={()=>done('')}>Remove place</button>}
     <button type="submit" className="btn coral sm" disabled={!draft.trim()&&!value}>Done</button>
    </div>
   </form>
  </div>}
 </div>;
}
