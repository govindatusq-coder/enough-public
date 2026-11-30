'use client';
// Something she gave Bear that needed no task (a notice kept as a record), with where it came from and when.
import {use,useEffect,useState} from 'react';
import {apiGet} from '@/lib/bear/client';
import {ErrorCard,Skeleton,TopBar} from '@/components/bear/ui';
type Saved={id:string;text:string|null;createdAt:string;source:{app:string|null;url:string|null;sharedAt:string;originalAt:string|null;kind:string}|null};
const when=(s:string)=>new Date(s).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'});
export default function SavedCapture({params}:{params:Promise<{id:string}>}){
 const {id}=use(params);const [c,setC]=useState<Saved|null>(null);const [err,setErr]=useState<string|null>(null);
 useEffect(()=>{apiGet<{capture:Saved}>(`/api/bear/saved/${encodeURIComponent(id)}`).then(r=>setC(r.capture)).catch(e=>setErr((e as Error).message));},[id]);
 if(err)return <main id="main" className="bear-screen"><TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/><ErrorCard message={err}/></main>;
 if(!c)return <main id="main" className="bear-screen"><Skeleton/></main>;
 return <main id="main" className="bear-screen v2-screen">
  <TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/>
  <h1 className="v2-detail-title">Kept for you</h1>
  <p className="small muted">Nothing needed doing, so Bear kept it as a record.</p>
  <section className="v2-card v2-sec"><p style={{whiteSpace:'pre-wrap'}}>{c.text}</p></section>
  <p className="tiny muted" style={{marginTop:8}}>{c.source?`Shared ${c.source.app?`from ${c.source.app} `:''}${when(c.source.sharedAt)}${c.source.originalAt?` · originally from ${when(c.source.originalAt)}`:''}`:`Saved ${when(c.createdAt)}`}</p>
 </main>;
}
