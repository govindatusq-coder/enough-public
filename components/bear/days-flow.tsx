'use client';
// "How your days work": one question per screen, big options, every question skippable, about a minute in all. Used for
// onboarding and again from Settings. Bear scores the answers on the server (no AI) and suggests lists that suit; she can
// keep them, pick another style, edit them, or keep what she has. Nothing is switched on (like notifications) from these.
import {useEffect,useState} from 'react';
import {useRouter} from 'next/navigation';
import {apiGet,apiSend} from '@/lib/bear/client';
import {Art} from './art';
import {HowBearWorks} from './how-bear-works';
import {AboutYou} from './about-you';
import {CATEGORIES,HOUSEHOLD,WINDOWS} from '@/lib/bear/systems/types';
import {ROUTINE_CHIPS} from '@/lib/bear/understand/routine-chips';
import {rhythmWords} from '@/lib/bear/understand/rhythm';

type One={key:string;label:string};
type ProId='p_routines'|'p_categories'|'p_household'|'p_week'|'p_windows';
type Q={id:'control'|'howDone'|'barriers'|'assist'|'helpers'|'comms'|'country'|ProId;q:string;sub?:string;why?:string;multi?:boolean;options:One[];art:string};
// Onboarding asks only what Bear can't learn from what she drops and does; the rest stay in Settings ("How your days work").
const LEARNED=new Set<Q['id']>(['control','howDone','barriers','assist','helpers']);
const QUESTIONS:Q[]=[
 {id:'control',why:'so Bear suggests things when you can actually do them, not on a schedule you don’t have.',art:'ob-q-control',q:'How much control do you usually have over your day?',options:[{key:'plan_own',label:'I can usually plan my own time.'},{key:'fixed_routine',label:'My day follows a fairly fixed routine.'},{key:'flexible_changing',label:'I have flexibility, but things change constantly.'},{key:'depends_others',label:'My time mostly depends on other people.'},{key:'depends_day',label:'It really depends on the day.'}]},
 {id:'howDone',why:'so Bear helps in the way you already get things done.',art:'ob-q-how-done',q:'When you get something done, how does it usually happen?',options:[{key:'in_advance',label:'I make time for it in advance.'},{key:'routine',label:'I fit it into my usual routine.'},{key:'grab_moment',label:'I grab a moment when I can.'},{key:'when_urgent',label:'Usually when it becomes urgent.'},{key:'someone_helps',label:'Someone else helps me get it done.'}]},
 {id:'barriers',why:'so Bear can work around what usually gets in your way.',art:'ob-q-barriers',q:'What tends to get in your way?',sub:'Pick as many as you like.',multi:true,options:[{key:'competing',label:'Too many things competing for my attention.'},{key:'not_enough_time',label:'Not enough time.'},{key:'interruptions',label:'Constant interruptions.'},{key:'exhausted',label:'Feeling mentally exhausted.'},{key:'depend_on_others',label:'Having to depend on other people.'},{key:'remembering',label:'Remembering everything that needs doing.'},{key:'getting_started',label:'Getting started.'},{key:'following_up',label:'Having to follow things up.'}]},
 {id:'assist',why:'so Bear focuses on what you want help with, and leaves the rest alone.',art:'ob-q-assist',q:'What would you most like Bear to help you with?',sub:'Pick as many as you like.',multi:true,options:[{key:'organise',label:'Organise everything on my mind.'},{key:'what_needs_attention',label:'Help me work out what needs attention.'},{key:'find_moments',label:'Find things I can do when I have a moment.'},{key:'prepare',label:'Prepare things so I can just finish them.'},{key:'share',label:'Help me share responsibilities with others.'},{key:'take_off_plate',label:'Take things off my plate.'}]},
 {id:'helpers',why:'so Bear knows whether to suggest handing things to someone else.',art:'ob-q-helpers',q:'Can other people help with some of your responsibilities?',options:[{key:'regularly',label:'Yes, regularly.'},{key:'sometimes_if_organised',label:'Sometimes, if I organise it.'},{key:'rarely',label:'Rarely.'},{key:'independent',label:'I’d rather work independently.'},{key:'depends',label:'It depends on the responsibility.'}]},
 {id:'comms',why:'so Bear only gets in touch the way you want it to.',art:'ob-q-comms',q:'How would you like Bear to help you throughout the day?',sub:'You can change this any time. Notifications stay off until you turn them on.',options:[{key:'only_when_open',label:'Only when I open the app.'},{key:'daily_checkin',label:'A gentle daily check-in.'},{key:'important_only',label:'When something important needs attention.'},{key:'as_i_go',label:'Help me decide as I go.'}]},
 {id:'country',why:'so dates, money and public holidays are right for where you live.',art:'ob-q-country',q:'Where do you live?',options:[{key:'AU',label:'Australia'},{key:'CA',label:'Canada'},{key:'US',label:'United States'},{key:'Other',label:'Somewhere else'}]},
];
// Proactive Help (onboarding only): four quick taps, each skippable. Saved to /api/bear/proactive, not scored with the above.
const opts=(a:readonly {key:string;label:string}[])=>a.map(x=>({key:x.key,label:x.label}));
const PRO:Q[]=[
 // Not Proactive Help itself: each tap starts a routine (lib/bear/understand/routines.ts), filled in later from Drop Bear.
 {id:'p_routines',art:'strength-routines',q:'What keeps coming round?',sub:'Pick as many as you like. Bear starts each one as a routine. Tell Drop Bear the day any time, like “bins go out every Tuesday”.',multi:true,why:'so the jobs that keep coming back are kept going for you, without you holding them in your head.',options:ROUTINE_CHIPS.map(c=>({key:c.key,label:c.label}))},
 {id:'p_categories',art:'ob-q-assist',q:'What would you like Bear to help with?',sub:'Pick as many as you like.',multi:true,why:'so Bear only offers help with the things you care about.',options:opts(CATEGORIES)},
 {id:'p_household',art:'ob-q-helpers',q:'Who’s at home?',sub:'Pick as many as you like.',multi:true,why:'so Bear never suggests school lists without children, or pet reminders without pets.',options:opts(HOUSEHOLD)},
 // Not asked: Bear learns her settled and busy days from what she finishes and puts off (settledDays). Her work answer still
 // gives a usual week when it can (prefilled below), and Settings › Bear Helps keeps the choice.
 {id:'p_windows',art:'ob-q-comms',q:'When is help most welcome?',sub:'Pick as many as you like.',multi:true,why:'so Bear only offers help at times that suit you.',options:opts(WINDOWS)},
];
type Answers=Partial<Record<Q['id'],string|string[]|null>>;
type View={temporal:unknown;explanation:string|null;recommended:string;style:string|null;country:string|null;lists:{id:string;title:string;icon:string}[];
 sets:{style:string;name:string;line:string;lists:{id:string;title:string;icon:string}[]}[]};
const guessCountry=()=>{try{const r=(navigator.language||'').split('-')[1]?.toUpperCase();return r==='AU'||r==='CA'||r==='US'?r:null;}catch{return null;}};

import {AiConsentChoice} from '@/components/bear/ai-consent';
import {HeadspaceScreen,useOnboardingHeadspace} from './headspace';
export function DaysFlow({mode}:{mode:'onboarding'|'settings'}){
 const router=useRouter();
 // -2: the three-screen "How Bear works" (first time only); -1: the welcome; -3: "Can Bear use AI?" (once); 0+: one question per screen.
 const [step,setStep]=useState(mode==='onboarding'?-1:0);const [pro,setPro]=useState<Q[]>(PRO);const [a,setA]=useState<Answers>({});const [name,setName]=useState('');const [hadName,setHadName]=useState(false);
 const [view,setView]=useState<View|null>(null);const [pick,setPick]=useState<string|null>(null);const [choosing,setChoosing]=useState(false);
 const [askAi,setAskAi]=useState(false);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);const [started,setStarted]=useState<{title:string;repeat:string}[]>([]);
 useEffect(()=>{apiGet<{profile:{name:string;aiConsent?:{on:boolean}|null;tourSeenAt?:string|null;temporal?:{answers:Answers}|null;country?:string|null};user?:{name?:string|null}}>('/api/bear/profile').then(({profile,user})=>{const n=profile.name?.trim()||user?.name?.trim()||'';setName(n);setHadName(!!n);if(mode==='onboarding'&&profile.aiConsent==null)setAskAi(true);
  // The three screens on what Bear does come before signing up; only someone who hasn't seen them gets them here.
  if(mode==='onboarding'&&!profile.tourSeenAt){let seen=false;try{seen=localStorage.getItem('bear-intro-seen')==='1';}catch{/* not available */}
   if(seen)void apiSend('/api/bear/profile',{tourSeenAt:new Date().toISOString()},'PUT').catch(()=>null);else setStep(-2);}
  setA({...(profile.temporal?.answers||{}),country:profile.temporal?.answers?.country??profile.country??guessCountry()});}).catch(e=>{if((e as {status?:number}).status===401)router.replace('/bear/signin');});},[router,mode]);
 // Onboarding adds two "about you" screens after the questions: her work, and who she looks after (with names).
 // Then the four Proactive Help taps.
 const QS=mode==='onboarding'?QUESTIONS.filter(x=>!LEARNED.has(x.id)):QUESTIONS;
 // Last, and optional: "How's your headspace?" (three taps), only if Bear may ask it (lib/bear/capacity).
 const hs=useOnboardingHeadspace(mode==='onboarding');
 const EXTRA=mode==='onboarding'?2+pro.length+(hs?1:0):0;const total=QS.length+EXTRA;const PRO_AT=QS.length+2;const HS_AT=hs?total-1:-9;
 const q=step>=0&&step<QS.length?QS[step]:mode==='onboarding'&&step>=PRO_AT&&step<PRO_AT+pro.length?pro[step-PRO_AT]:null;
 useEffect(()=>{if(mode!=='onboarding'||step!==PRO_AT)return;
  // Already answered on the "people" and "work" screens: those two taps aren't asked again (the answers she gave are used).
  apiGet<{derived?:{household:string[]|null;week:string|null}}>('/api/bear/proactive').then(r=>{const h=r.derived?.household,w=r.derived?.week;
   setA(x=>({...x,...(x.p_household===undefined&&h?{p_household:h}:{}),...(x.p_week===undefined&&w?{p_week:w}:{})}));
   setPro(PRO.filter(x=>!(x.id==='p_household'&&h)&&!(x.id==='p_week'&&w)));}).catch(()=>null);},[mode,step,PRO_AT]);
 async function submit(skipped?:Q['id']){setBusy(true);setErr(null);
  try{const answers=Object.fromEntries(Object.entries(a).filter(([k,v])=>v!==undefined&&!k.startsWith('p_')));
   // Proactive Help is on for anyone who came through onboarding; anything skipped stays unanswered.
   if(mode==='onboarding'){const a2={...a,...(skipped?{[skipped]:null}:{})};const list=(v:unknown)=>Array.isArray(v)&&v.length?v:null;
    await apiSend('/api/bear/proactive',{on:true,via:'onboarding',categories:list(a2.p_categories),household:list(a2.p_household),week:typeof a2.p_week==='string'?a2.p_week:null,windows:list(a2.p_windows)},'PUT').catch(()=>null);
    const keys=list(a2.p_routines);if(keys)await apiSend<{started:{title:string;repeat:string}[]}>('/api/bear/board/routines',{keys}).then(r=>setStarted(r.started)).catch(()=>null);}
   const v=await apiSend<View>('/api/bear/adaptive',{answers,...(mode==='onboarding'&&!hadName&&name.trim()?{name:name.trim()}:{})});setView(v);setPick(v.recommended);setStep(total);window.scrollTo({top:0});}
  catch(e){setErr((e as Error).message||'That didn’t save. Try again.');}finally{setBusy(false);}}
 const next=()=>{if(step+1>=total)submit();else{setStep(step+1);window.scrollTo({top:0});}};
 // Skipping a Proactive Help screen leaves it unanswered (even if Bear had filled it in from what she said before).
 const skip=()=>{const id=q?.id.startsWith('p_')?q.id:undefined;if(id)setA(x=>({...x,[id]:null}));if(step+1>=total)submit(id);else{setStep(step+1);window.scrollTo({top:0});}};
 function choose(k:string){if(!q)return;if(q.multi){const cur=(a[q.id] as string[]|undefined)||[];setA({...a,[q.id]:cur.includes(k)?cur.filter(x=>x!==k):[...cur,k]});return;}
  setA({...a,[q.id]:k});setTimeout(()=>{if(step+1>=total)submit();else{setStep(s=>s+1);window.scrollTo({top:0});}},180);}
 async function finish(style:string|null,then:'start'|'edit'){setBusy(true);setErr(null);
  try{if(style&&!(style==='classic'&&!view?.style))await apiSend('/api/bear/adaptive/lists',{style});
   if(mode==='onboarding')await apiSend('/api/bear/profile',{onboardingComplete:true},'PUT');
   router.replace(then==='edit'?(style==='custom'?`/bear/me/lists?blank=1${mode==='onboarding'?'&next=start':''}`:'/bear/me/lists'):mode==='onboarding'?'/bear/home?tour=1':'/bear/brain');}
  catch(e){setErr((e as Error).message||'That didn’t save. Try again.');setBusy(false);}}
 const set=view?.sets.find(s=>s.style===pick)||null;

 if(step===-2)return <HowBearWorks onboarding onDone={()=>setStep(-1)}/>;
 return <main id="main" className="bear-screen v2-screen ob">
  {step>=0&&step<total&&<div className="ob-top">
   <button type="button" className="ob-back" onClick={()=>step>0?setStep(step-1):mode==='onboarding'?setStep(-1):router.back()} aria-label="Back">‹ Back</button>
   <div className="ob-dots" aria-label={`Question ${step+1} of ${total}`}>{Array.from({length:total},(_,i)=><i key={i} className={i<=step?'on':''}/>)}</div>
   {step!==HS_AT?<button type="button" className="ob-skip" disabled={busy} onClick={skip}>Skip</button>:<span aria-hidden="true"/>}
  </div>}
  {step===-1&&<section className="ob-intro">
   <Art file="ob-welcome" className="ob-art ob-hero"/>
   <h1 className="ob-h">Your life doesn’t always go to plan. That’s okay.</h1>
   <p className="ob-p">Tell Bear a little about how your days work, so she can help in a way that works for you.</p>
   {/* Her name comes from signing up; only asked here if Bear doesn't have it. */}
   {!hadName&&<label className="ob-name">What should Bear call you? <span>(optional)</span><input value={name} onChange={e=>setName(e.target.value)} maxLength={40} autoComplete="given-name" placeholder="Your first name"/></label>}
   <button type="button" className="btn coral wide ob-go" onClick={()=>setStep(askAi?-3:0)}>Let’s start</button>
   <p className="ob-small">About a minute. Skip anything.</p>
  </section>}
  {step===-3&&<section className="ob-intro ob-ai"><AiConsentChoice onDone={()=>{setAskAi(false);setStep(0);window.scrollTo({top:0});}}/></section>}
  {q&&<section className="ob-q" aria-live="polite" key={q.id}>
   <Art file={q.art} className="ob-art"/>
   <h1 className="ob-h">{q.q}</h1>{q.sub&&<p className="ob-p">{q.sub}</p>}
   {q.why&&<p className="ob-why"><strong>Why Bear asks:</strong> {q.why}</p>}
   <ul className="ob-options" role={q.multi?'group':'radiogroup'} aria-label={q.q}>
    {q.options.map(o=>{const on=q.multi?((a[q.id] as string[]|undefined)||[]).includes(o.key):a[q.id]===o.key;
     return <li key={o.key}><button type="button" role={q.multi?'checkbox':'radio'} aria-checked={on} className={`ob-opt${on?' on':''}`} disabled={busy} onClick={()=>choose(o.key)}><span className="ob-tick" aria-hidden="true"/>{o.label}</button></li>;})}
   </ul>
   {q.multi&&<button type="button" className="btn coral wide ob-go" disabled={busy} onClick={next}>{busy?'One moment…':'Next'}</button>}
   {err&&<p className="note coral" role="alert">{err}</p>}
  </section>}
  {EXTRA>0&&step===QS.length&&<AboutYou step="work" onNext={next}/>}
  {EXTRA>0&&step===QS.length+1&&<AboutYou step="people" onNext={next}/>}
  {hs&&step===HS_AT&&<HeadspaceScreen offer={hs} onDone={next}/>}
  {step===total&&view&&<section className="ob-done" aria-live="polite">
   <Art file="ob-done" className="ob-art ob-hero"/>
   <h1 className="ob-h">{name.trim()?`Thanks, ${name.trim()}.`:'Thanks.'}</h1>
   {view.explanation&&<p className="ob-explain">{view.explanation}</p>}
   {started.length>0&&<div className="ob-routines"><p className="ob-p">Bear has started your routines:</p>
    <ul className="ob-lists">{started.map(r=><li key={r.title}><span aria-hidden="true">🔁</span>{r.title} <span className="muted">· {rhythmWords(r.repeat as never,null)}</span></li>)}</ul>
    <p className="ob-small">They’re in Bear Brain under Routines. Tell Drop Bear the day any time and Bear fills it in.</p></div>}
   {!choosing&&pick==='custom'&&<>
    <p className="ob-p">You’ll name your own lists next: as many as you like, called whatever makes sense to you. Bear learns what goes where as you move things.</p>
    <div className="gm-actions">
     <button type="button" className="btn coral wide" disabled={busy} onClick={()=>finish('custom','edit')}>{busy?'One moment…':'Make my lists'}</button>
     <button type="button" className="btn ghost wide" disabled={busy} onClick={()=>setChoosing(true)}>Choose a different style</button>
    </div>
   </>}
   {!choosing&&set&&<>
    <p className="ob-p">{pick==='classic'?'Bear will keep things in these lists:':'Here are some lists that might suit you:'}</p>
    <ul className="ob-lists">{set.lists.map(l=><li key={l.id}><span aria-hidden="true">{l.icon}</span>{l.title}</li>)}</ul>
    <div className="gm-actions">
     <button type="button" className="btn coral wide" disabled={busy} onClick={()=>finish(pick,'start')}>{busy?'One moment…':'Keep these lists'}</button>
     <button type="button" className="btn ghost wide" disabled={busy} onClick={()=>setChoosing(true)}>Choose a different style</button>
     <button type="button" className="btn quiet wide" disabled={busy} onClick={()=>finish(pick,'edit')}>Edit the lists</button>
    </div>
    {mode==='settings'&&view.style&&<p className="ob-small">Things in lists that change aren’t deleted. They go back to My Brain Dump, and Bear suggests a new place.</p>}
    {mode==='onboarding'&&<button type="button" className="ob-skip ob-later" disabled={busy} onClick={()=>finish(null,'start')}>Skip for now, keep Bear’s originals</button>}
   </>}
   {choosing&&<>
    <p className="ob-p">Choose how you’d like Bear Brain organised. You can rename, reorder or mix them later.</p>
    <ul className="ob-styles">{view.sets.map(s=><li key={s.style}><button type="button" className={`ob-style${pick===s.style?' on':''}`} aria-pressed={pick===s.style} onClick={()=>setPick(s.style)}>
     <strong>{s.name}{s.style===view.recommended?<em> · suggested</em>:null}</strong><span>{s.line}</span><span className="ob-style-lists">{s.lists.map(l=>`${l.icon} ${l.title}`).join(' · ')}</span></button></li>)}
     <li><button type="button" className={`ob-style${pick==='custom'?' on':''}`} aria-pressed={pick==='custom'} onClick={()=>setPick('custom')}>
      <strong>Make my own</strong><span>Name your own lists, as many as you like</span><span className="ob-style-lists">✏️ Your lists, your words</span></button></li></ul>
    <button type="button" className="btn coral wide ob-go" disabled={busy} onClick={()=>setChoosing(false)}>{pick==='custom'?'Make my own lists':'Use these lists'}</button>
   </>}
   {err&&<p className="note coral" role="alert">{err}</p>}
  </section>}
 </main>;
}
