'use client';
// One-tap send: Bear's draft opens in her own Mail or Messages, filled in, and the same tap tells Bear it's sent, so Bear moves
// on to waiting for the reply and checks back. Bear never sends anything itself: she presses Send in her own app.
// If she didn't send it after all, "I didn't send it" puts things back (for a few hours).
import {useState} from 'react';
import {apiSend} from '@/lib/bear/client';
import {mailtoFor,smsFor} from '@/lib/bear/board/help';

export type Draft={to:string;subject:string;body:string};
const isMail=(d:Draft)=>!!d.subject||/@/.test(d.to);

/** The button: opens her Mail or Messages with Bear's draft in it, and marks it sent. onSent gets the task as it is now. */
export function SendDraftButton<T=unknown>({taskId,draft,onSent,className='btn coral sm'}:{taskId:string;draft:Draft;onSent:(task:T)=>void;className?:string}){
 const mail=isMail(draft);
 return <a className={className} href={mail?mailtoFor(draft):smsFor(draft)}
  onClick={()=>{void apiSend<T>(`/api/bear/rre/${taskId}/step`,{action:'sent'}).then(onSent).catch(()=>{/* not one Bear can mark: her app still opened */});}}>
  {mail?'Send in Mail':'Send in Messages'}</a>;
}

/** After a one-tap send: what happens next, and the way back if she didn't send it. */
export function SentNote<T=unknown>({taskId,onUndone,onClose}:{taskId:string;onUndone:(task:T)=>void;onClose:()=>void}){
 const [busy,setBusy]=useState(false);const [err,setErr]=useState(false);
 return <p className="note teal" role="status" style={{marginTop:10}}>
  Marked as sent. Bear will keep an eye out for the reply and check back with you.{' '}
  <button type="button" className="linklike" disabled={busy} onClick={async()=>{setBusy(true);setErr(false);
   try{onUndone(await apiSend<T>(`/api/bear/rre/${taskId}/step`,{action:'unsend'}));onClose();}catch{setErr(true);}finally{setBusy(false);}}}>
   {busy?'One moment…':'I didn’t send it'}</button>
  {err&&<> That can’t be put back now (it was more than a few hours ago, or something else has changed since).</>}
 </p>;
}
