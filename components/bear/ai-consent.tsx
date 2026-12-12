'use client';
import Link from 'next/link';
import {useEffect,useState} from 'react';
import {apiGet,apiSend} from '@/lib/bear/client';

// "Can Bear use AI to read what you give it?" Asked once (in onboarding, or as a card for anyone who signed up before it was
// asked), and changeable in Settings. Until she says yes nothing goes to the AI service: Bear sorts what she types on its own
// rules, and photos and documents can't be read.
export const AI_WHAT='To understand what you type, say, photograph or share, Bear sends it to Anthropic, an AI company in the United States. Anthropic reads it and sends back what it found, and Bear uses it to look things up on the web for you. Anthropic doesn’t use it to train its AI.';
export const AI_WITHOUT='Without AI, Bear still sorts what you type using its own rules, but it can’t read photos or documents, or look things up for you.';

async function save(on:boolean){await apiSend('/api/bear/profile',{aiConsent:{on,at:new Date().toISOString()}},'PUT');}

export function AiConsentChoice({onDone,heading='h1'}:{onDone:(on:boolean)=>void;heading?:'h1'|'h2'}){
 const [busy,setBusy]=useState<boolean|null>(null);const [err,setErr]=useState<string|null>(null);
 async function choose(on:boolean){setBusy(on);setErr(null);try{await save(on);onDone(on);}catch(e){setErr((e as Error).message||'That didn’t save. Try again.');setBusy(null);}}
 const H=heading;
 return <div className="ai-consent">
  <H id="ai-consent-title" className="ob-h">Can Bear use AI to read what you give it?</H>
  <p className="ob-p">{AI_WHAT}</p>
  <p className="ob-p">{AI_WITHOUT}</p>
  <div className="ai-consent-actions">
   <button type="button" className="btn coral wide" disabled={busy!==null} onClick={()=>choose(true)}>{busy===true?'One moment…':'Yes, use AI'}</button>
   <button type="button" className="btn ghost wide" disabled={busy!==null} onClick={()=>choose(false)}>{busy===false?'One moment…':'No thanks'}</button>
  </div>
  <p className="ob-small">You can change this any time in Settings. <Link href="/bear/privacy" style={{textDecoration:'underline'}}>Privacy notice</Link></p>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </div>;
}

// For anyone who finished signing up before Bear asked: once, over whatever screen she opens first.
export function AiConsentAsk(){
 const [show,setShow]=useState(false);
 useEffect(()=>{apiGet<{profile:{onboardingComplete?:boolean;aiConsent?:{on:boolean}|null}}>('/api/bear/profile').then(({profile})=>{if(profile.onboardingComplete&&profile.aiConsent==null)setShow(true);}).catch(()=>null);},[]);
 if(!show)return null;
 return <div className="ai-consent-backdrop">
  <section className="ai-consent-card" role="dialog" aria-modal="true" aria-labelledby="ai-consent-title"><AiConsentChoice heading="h2" onDone={()=>setShow(false)}/></section>
 </div>;
}

// Settings: the same answer as a switch.
export function AiConsentSetting(){
 const [on,setOn]=useState<boolean|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 useEffect(()=>{apiGet<{profile:{aiConsent?:{on:boolean}|null}}>('/api/bear/profile').then(({profile})=>setOn(profile.aiConsent?.on===true)).catch(()=>null);},[]);
 async function flip(){if(on===null)return;setBusy(true);setErr(null);try{await save(!on);setOn(!on);}catch(e){setErr((e as Error).message||'That didn’t save. Try again.');}finally{setBusy(false);}}
 return <div className="card ai-consent-setting">
  <label className="ai-switch-row"><span><strong>Let Bear use AI</strong><span className="small">{on?'On. ':'Off. '}{AI_WHAT}</span></span>
   <input type="checkbox" role="switch" checked={!!on} disabled={on===null||busy} onChange={flip} aria-describedby="ai-without"/></label>
  <p id="ai-without" className="small">{AI_WITHOUT}</p>
  {err&&<p className="note coral" role="alert">{err}</p>}
 </div>;
}
