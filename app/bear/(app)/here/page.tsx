'use client';
// What a location notification opens when more than one thing can be done at a place: the list(s) and errands there, each one
// tap away. Opening this ticks nothing off.
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {syncNative} from '@/lib/bear/client-native';
import {ErrorCard,Skeleton,TopBar} from '@/components/bear/ui';
type Group={key:string;kind:'list'|'task';title:string;count:number;url:string;deadline:{at:string}|null};
export default function Here(){
 const [d,setD]=useState<{place:{id:string;name:string;off:boolean};groups:Group[]}|null>(null);const [err,setErr]=useState<string|null>(null);const [note,setNote]=useState<string|null>(null);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get('place')||'';apiGet<typeof d>(`/api/bear/places/at?place=${encodeURIComponent(id)}`).then(setD).catch(e=>setErr((e as Error).message));},[]);
 if(err)return <main id="main" className="bear-screen"><TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/><ErrorCard message={err}/></main>;
 if(!d)return <main id="main" className="bear-screen"><Skeleton/></main>;
 async function off(){await apiSend(`/api/bear/places/${d!.place.id}`,{off:true},'PUT');await syncNative(true);setNote(`Reminders at ${d!.place.name} are off. Turn them back on in My places.`);}
 return <main id="main" className="bear-screen v2-screen">
  <TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/>
  <h1 className="v2-detail-title">Near {d.place.name}?</h1>
  {d.groups.length?<ul className="v2-plist">{d.groups.map(g=><li key={g.key}><Link className="v2-prow" href={g.url}><span className="v2-prow-main"><strong>{g.kind==='list'?`${g.title} list`:g.title}</strong><span>{g.kind==='list'?`${g.count} thing${g.count===1?'':'s'}`:g.deadline?`Held until ${new Date(g.deadline.at).toLocaleTimeString('en-AU',{hour:'numeric',minute:'2-digit'})}`:'Ready'}</span></span></Link></li>)}</ul>
   :<p className="small">Nothing needs doing here right now.</p>}
  {!d.place.off&&!note&&<button type="button" className="btn quiet sm" style={{marginTop:16}} onClick={off}>Turn off reminders for this place</button>}
  {note&&<p className="note teal" role="status">{note}</p>}
 </main>;
}
