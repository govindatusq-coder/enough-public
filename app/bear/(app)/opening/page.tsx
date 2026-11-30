'use client';
// Where a "Saved to Load Bear" notification opens: it waits (briefly) for the shared thing to be saved, then opens exactly what
// was saved (the list, the responsibility, or the kept notice). It never guesses a destination.
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import Link from 'next/link';
import {apiGet} from '@/lib/bear/client';
import {redeliverShares} from '@/lib/bear/client-native';
export default function Opening(){
 const router=useRouter();const [slow,setSlow]=useState(false);const [gone,setGone]=useState(false);
 useEffect(()=>{const id=new URLSearchParams(window.location.search).get('capture')||'';let stop=false;let n=0;
  const tick=async()=>{if(stop)return;n++;
   try{const r=await apiGet<{state:'done'|'pending'|'unknown';dest:string|null}>(`/api/bear/share/commit?id=${encodeURIComponent(id)}`);
    if(r.state==='done'&&r.dest){router.replace(r.dest);return;}if(r.state==='unknown'&&n>12){setGone(true);return;}}catch{/* signed out or offline: keep trying briefly */}
   if(n===8)setSlow(true);if(n<40)setTimeout(tick,1000);};
  void redeliverShares();void tick();const onSaved=(e:Event)=>{const d=(e as CustomEvent<{id:string;dest:string|null}>).detail;if(d.id===id&&d.dest)router.replace(d.dest);};
  window.addEventListener('bear-share-saved',onSaved);return()=>{stop=true;window.removeEventListener('bear-share-saved',onSaved);};},[router]);
 return <main id="main" className="bear-screen">
  <h1 style={{marginTop:40}}>Saving it…</h1>
  {!slow&&!gone&&<p className="small muted">Bear is putting it where it goes.</p>}
  {slow&&!gone&&<p className="small">This is taking longer than usual. It’s safe on your phone and will be saved as soon as Bear can reach the internet.</p>}
  {gone&&<p className="small">Bear can’t find that share. If it was saved earlier, it’s in <Link href="/bear/brain">Bear Brain</Link>.</p>}
  <p style={{marginTop:16}}><Link className="btn ghost sm" href="/bear/brain">Open Bear Brain</Link></p>
 </main>;
}
