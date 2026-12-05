'use client';
// What the weekly note opens on Bear Brain: the next seven days (with what Bear has ready, one tap to the last step) and what
// she got done this week. No streaks or targets: just the count, and how much of it Bear set up.
import {useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';

type Week={items:{taskId:string;title:string;due:string;ready:string|null;url:string}[];more:number;done:number;bear:number};
export function WeekCard(){
 const [w,setW]=useState<Week|null>(null);
 useEffect(()=>{apiGet<Week>('/api/bear/week').then(setW).catch(()=>{});},[]);
 if(!w)return null;
 return <section className="v2-card done-card week-card" aria-labelledby="week-h">
  <h2 id="week-h" className="v2-h3">Your week</h2>
  {w.done>0&&<p className="small" style={{margin:'4px 0 8px'}}>You got <strong>{w.done} {w.done===1?'thing':'things'}</strong> done this week{w.bear?<>, and Bear set up <strong>{w.bear}</strong> of them</>:null}.</p>}
  {w.items.length?<ul className="done-list">{w.items.map(i=><li key={i.taskId} className="done-row">
   <Link href={i.url} className="done-text"><strong>{i.title}</strong><span>{formatAU(i.due,'weekday')} {formatAU(i.due,'short')}{i.ready?` · Ready for you: ${i.ready}`:''}</span></Link>
  </li>)}</ul>:<p className="small muted">Nothing due in the next seven days.</p>}
  {w.more>0&&<p className="tiny muted" style={{marginTop:6}}>And {w.more} more.</p>}
 </section>;
}
