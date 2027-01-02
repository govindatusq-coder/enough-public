'use client';
// One responsibility: what needs to be true, by when, how Bear plans to get there, what's happened, and what's next.
import {use,useRef,useCallback,useEffect,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import {areaKeys,type AreaKey} from '@/lib/bear/domain/types';
import {areaLabels} from '@/lib/bear/domain/labels';
import {mailtoFor,smsFor} from '@/lib/bear/board/help';
import {SendDraftButton,SentNote} from '@/components/bear/send-draft';
import type {BearList} from '@/lib/bear/board/logic';
import {PinGlyph,mapsHref} from '@/components/bear/where-picker';
import {ErrorCard,Skeleton,TopBar} from '@/components/bear/ui';
import {handedTitle} from '@/components/bear/expand';
import {Icon} from '@/components/bear/v2';
import {DelegationPanel,ShareBearSheet,useShareBear} from '@/components/bear/share-bear';
import {confetti} from '@/components/bear/celebrate';
import {AgentPanel} from '@/components/bear/agent-panel';
import {CollectionPanel} from '@/components/bear/places';
import {ReminderPanel} from '@/components/bear/reminder-panel';
import {PreparedFeedback} from '@/components/bear/prepared-feedback';
import {nudgeText} from '@/lib/bear/domain/nudge';
import {briefFor,type BriefAnswers} from '@/lib/bear/rre/brief';
import {HelpBrief} from '@/components/bear/help-brief';
import {PartsCard} from '@/components/bear/parts-card';
import {RoutineEdit} from '@/components/bear/routine-ask';
import {GroceryPrefRow} from '@/components/bear/drop-asks';
import type {BoardTask} from '@/lib/bear/board/service';
import {binsLine,routineWords} from '@/lib/bear/understand/routine-settings';

type Detail=Awaited<ReturnType<typeof import('@/lib/bear/rre/service').detailView>>;
// What her button says for each kind of step.
const doneLabel:Record<string,string>={order:'I’ve ordered it',buy:'I’ve bought it',ask:'I’ve sent it',send:'I’ve sent it',call:'Done, I’ve called',book:'Booked',pay:'Paid',check:'Done',review:'I’ve picked some',wrap:'Wrapped',first:'Done for now',do:'Done',arrived:'It’s arrived',got:'Got it',booked:'Booked',done:'Done',buyGifts:'Bought them'};
const fmt=(d:string|null)=>d?`${formatAU(d,'weekday')} ${formatAU(d,'short')}`:null;
const clock=(t:string)=>{const [h,m]=t.split(':').map(Number);return `${h%12||12}${m?':'+String(m).padStart(2,'0'):''} ${h<12?'am':'pm'}`;};
const zone=()=>{try{return Intl.DateTimeFormat().resolvedOptions().timeZone||'Australia/Sydney';}catch{return 'Australia/Sydney';}};
// The last step on something Bear prepared: what she does now (Bear never sends, pays or books it for her).
const readyLabel:Record<string,string>={draft:'Review & send',bill:'Pay',call:'Book',form:'Check & submit',shopping:'Choose & order',shortlist:'Choose & order'};
export default function ResponsibilityPage({params}:{params:Promise<{id:string}>}){
 const {id}=use(params);
 const [d,setD]=useState<Detail|null>(null);const [lists,setLists]=useState<BearList[]>([]);const [err,setErr]=useState<string|null>(null);const [busy,setBusy]=useState<string|null>(null);const [saved,setSaved]=useState<string|null>(null);
 const [area,setArea]=useState<AreaKey|null>(null);const [hint,setHint]=useState('');
 const load=useCallback(()=>Promise.all([apiGet<Detail>(`/api/bear/rre/${id}`),apiGet<{lists:BearList[]}>('/api/bear/board/lists'),apiGet<{area:AreaKey}>(`/api/bear/tasks/${id}/area`).catch(()=>null)]).then(([x,l,a])=>{setD(x);setLists(l.lists);if(a)setArea(a.area);setErr(null);}).catch(e=>setErr((e as Error).message)),[id]);
 useEffect(()=>{load();},[load]);
 // Opened from a notification: "Done ✓" (tick it off now, with Undo) or "Did you get to it?" (ask, one tap answers).
 const [check,setCheck]=useState<'done'|'ask'|'ticked'|'later'|null>(null);const ticking=useRef(false);
 const [arrived,setArrived]=useState<'ready'|'chase'|'remind'|'give'|null>(null);const [giving,setGiving]=useState(false);const [draftCopied,setDraftCopied]=useState(false);const prepping=useRef(false);const [briefOpen,setBriefOpen]=useState(false);const [editWhen,setEditWhen]=useState(false);const [nextId,setNextId]=useState<string|null>(null);const [noHelp,setNoHelp]=useState(false);const [nudged,setNudged]=useState<'copied'|'replied'|'later'|null>(null);
 useEffect(()=>{const q=new URLSearchParams(window.location.search);const c=q.get('done')==='1'?'done':q.get('checkin')==='1'?'ask':null;
  const a=q.get('ready')==='1'?'ready':q.get('chase')==='1'?'chase':q.get('remind')==='1'?'remind':q.get('give')==='1'?'give':null;if(a)queueMicrotask(()=>setArrived(a));
  if(c||a==='ready'||a==='chase'||a==='give'){if(c)queueMicrotask(()=>setCheck(c));q.delete('done');q.delete('checkin');q.delete('ready');q.delete('chase');q.delete('give');history.replaceState(history.state,'',window.location.pathname+(q.toString()?'?'+q:''));}},[]);
 // Opened from a reminder: if Bear hasn't done its part yet (she hasn't opened Load Bear since), it does it now, so the reminder
 // still brings finished work. Then the prepared work is what she sees first.
 // "Bear, help me with this": one tap. Bear does its part now (looks it up, finds the club's contact, gets a draft ready)
 // and what it prepared is the first thing she sees; she doesn't have to find Give it to Bear herself.
 useEffect(()=>{if(!d||arrived!=='give'||prepping.current)return;const finished=d.taskStatus==='done'||d.status==='completed';
  if(finished){queueMicrotask(()=>setArrived(null));return;}
  // A routine needs no questions or plan: its card (when, done, ask someone, remind me) is what she sees.
  if(d.repeat){prepping.current=true;queueMicrotask(()=>{setArrived(null);document.getElementById('routine-h')?.scrollIntoView({block:'start',behavior:'smooth'});});return;}
  // Nothing prepared and Bear hasn't asked yet: a few quick questions first, so what Bear makes is built from what the person knows.
  if(!d.prepared&&!d.briefAnswered){prepping.current=true;queueMicrotask(()=>{setArrived(null);setBriefOpen(true);requestAnimationFrame(()=>document.getElementById('brief-h')?.scrollIntoView({block:'start',behavior:'smooth'}));});return;}
  prepping.current=true;queueMicrotask(()=>{setGiving(true);void apiSend<Detail>(`/api/bear/rre/${id}/give`,{}).then(n=>{setD(n);setArrived('ready');}).catch(e=>{setErr((e as Error).message);setArrived(null);}).finally(()=>setGiving(false));});},[arrived,d,id]);
 useEffect(()=>{if(!d||(arrived!=='ready'&&arrived!=='remind'))return;const finished=d.taskStatus==='done'||d.status==='completed';if(finished)return;
  if(!d.prepared&&d.bearShown&&d.current?.who==='bear'&&!prepping.current){prepping.current=true;queueMicrotask(()=>{void apiSend<Detail>(`/api/bear/rre/${id}/give`,{}).then(n=>{setD(n);setArrived('ready');}).catch(()=>{});});return;}
  if(d.prepared&&arrived==='ready')queueMicrotask(()=>document.getElementById('prepared')?.scrollIntoView({block:'start',behavior:'smooth'}));},[arrived,d,id]);
 // A sign-up search runs after Bear has answered: check back every few seconds until it's done (the page shows "Bear is looking").
 const searching=d?.prepared?.searching||null;
 // How long it has been looking, so she can see it's still working.
 const [looked,setLooked]=useState(0);
 useEffect(()=>{if(!searching)return;const tick=()=>setLooked(Math.max(0,Math.round((Date.now()-Date.parse(searching))/1000)));queueMicrotask(tick);const t=setInterval(tick,1000);return ()=>clearInterval(t);},[searching]);
 useEffect(()=>{if(!searching)return;let n=0;const t=setInterval(()=>{if(++n>60){clearInterval(t);return;}
  void apiGet<Detail>(`/api/bear/rre/${id}`).then(x=>{setD(x);if(!x.prepared?.searching){clearInterval(t);queueMicrotask(()=>document.getElementById('prepared')?.scrollIntoView({block:'start',behavior:'smooth'}));}}).catch(()=>{});},5000);
  return ()=>clearInterval(t);},[searching,id]);
 const tickOff=useCallback(async()=>{if(ticking.current)return;ticking.current=true;setErr(null);
  try{await apiSend(`/api/bear/tasks/${id}/complete`,{method:null});await load();setCheck('ticked');confetti(document.querySelector('.v2-detail-title'));}
  catch(e){const m=(e as Error).message||'';if(/already/i.test(m)){await load();setCheck('ticked');}else{setErr('That didn’t save. Nothing was lost; try again.');setCheck('ask');}}
  finally{ticking.current=false;}},[id,load]);
 // A routine ticked off: the next one is made straight away (resting off her lists until its day), and she can open it.
 async function routineDone(){setBusy('done');setErr(null);
  try{const r=await apiSend<{next?:{id:string;dueAt:string|null;backOn?:string|null}|null}>(`/api/bear/tasks/${id}/complete`,{method:null});await load();confetti(document.querySelector('.v2-detail-title'));
   // Her list stays clear: the next one rests until a day or so before it's due, then comes back by itself.
   if(r.next){setNextId(r.next.id);setSaved(r.next.backOn&&r.next.dueAt?`Done. It’s off your list until ${fmt(r.next.backOn)}, ready for ${fmt(r.next.dueAt)}.`:`Done. The next one is ${r.next.dueAt?fmt(r.next.dueAt):'in your routines'}.`);}else setSaved('Done.');}
  catch{setErr('That didn’t save. Nothing was lost; try again.');}finally{setBusy(null);}}
 async function untick(){try{await apiSend(`/api/bear/tasks/${id}/reopen`,{});await load();setCheck(null);}catch{setErr('That didn’t undo. Try again.');}}
 async function notYet(){apiSend('/api/bear/checkin',{taskId:id},'PUT').catch(()=>{});setCheck('later');}
 useEffect(()=>{if(check!=='done'||!d)return;const open=d.taskStatus!=='done'&&d.status!=='completed';queueMicrotask(()=>{if(open)void tickOff();else setCheck('ticked');});},[check,d,tickOff]);
 const [sentNote,setSentNote]=useState(false);
 const [agentOn,setAgentOn]=useState(false);const [pkg,setPkg]=useState<string|null>(null);
 const sb=useShareBear();const [asking,setAsking]=useState<{preset:{name:string;phone:string}|null}|null>(null);
 // From Drop Bear's "Ask Tom": Share Bear opens with the person filled in. Nothing is sent until she sends it.
 useEffect(()=>{const q=new URLSearchParams(window.location.search);const who=(q.get('share')||'').trim().slice(0,40);if(!who)return;
  // "your wife" (Bear doesn't know her name yet): open at who, to pick or type it.
  queueMicrotask(()=>setAsking({preset:/^your\s/i.test(who)?null:{name:who,phone:''}}));q.delete('share');history.replaceState(history.state,'',window.location.pathname+(q.toString()?'?'+q:''));},[]);
 // When Share Bear news has just updated this task (an answer, a "done"), show the task as it is now.
 const sbStatus=sb.state?.requests.find(r=>r.taskId===id)?.status;useEffect(()=>{if(sbStatus&&d?.delegation&&d.delegation.status!==sbStatus)load();},[sbStatus]);// eslint-disable-line react-hooks/exhaustive-deps
 async function act(key:string,path:string,body:unknown,after?:string|((next:Detail)=>string|null)){setBusy(key);setErr(null);const was=d?.taskStatus==='done'||d?.status==='completed';
  try{const next=await apiSend<Detail>(path,body);setD(next);const said=typeof after==='function'?after(next):after;if(said)setSaved(said);
   // The whole task is finished (not just a step): a little confetti and the title crossed off.
   if(!was&&(next.taskStatus==='done'||next.status==='completed'))confetti(document.querySelector('.v2-detail-title'));}
  catch(e){setErr((e as Error).message);}finally{setBusy(null);}}
 // Work, Home, Family…: her correction moves it and teaches Bear the words that gave it away.
 async function moveArea(next:AreaKey){const was=area;setArea(next);setBusy('area');try{await apiSend(`/api/bear/tasks/${id}/area`,{area:next});setSaved(`Moved to ${areaLabels[next]}. Bear will put things like this in ${areaLabels[next]} from now on.`);}catch(e){setArea(was);setErr((e as Error).message);}finally{setBusy(null);}}
 async function classify(listId:string){setBusy('cat');try{await apiSend(`/api/bear/board/tasks/${id}/move`,{listId});await load();setSaved('Category changed. Bear will remember where you put things like this.');}catch(e){setErr((e as Error).message);}finally{setBusy(null);}}
 if(err&&!d)return <main id="main" className="bear-screen"><TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/><ErrorCard message={err} retry={load}/></main>;
 if(!d){const hint=handedTitle(id);return <main id="main" className="bear-screen v2-screen">{hint&&<><TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/><h1 className="v2-detail-title" style={{marginTop:38}}>{hint}</h1></>}<Skeleton/></main>;}
 const cur=d.current;const done=d.taskStatus==='done'||d.status==='completed';
 // Share Bear: the request this task is linked to (if any), and whether someone is helping with it right now.
 const req=d.delegation?sb.state?.requests.find(r=>r.id===d.delegation!.id)||null:null;
 const helping=!!req&&['PENDING_SEND','SENT','ACCEPTED'].includes(req.status);
 const refresh=()=>{load();sb.reload();};
 const brief=briefFor({title:d.title,routineStarter:d.routineStarter});
 // A routine (the washing, the bins): no plan to follow, just when it comes round, done, someone else, a reminder.
 const routine=d.repeat?{title:d.title,repeat:d.repeat,dueAt:d.dueAt,dueTime:d.dueTime,routineStarter:d.routineStarter,routine:d.routine}:null;
 const openBrief=()=>{setBriefOpen(true);requestAnimationFrame(()=>document.getElementById('brief-h')?.scrollIntoView({block:'start',behavior:'smooth'}));};
 const give=()=>act('give',`/api/bear/rre/${id}/give`,{},n=>n.prepared?(n.prepared.kind==='note'&&!n.prepared.links.length?null:/^A message (?:to hand it on|asking someone to do it)$/.test(n.prepared.title)?'Bear wrote a message you can send to hand it on.':'Bear has prepared this for you to check.'):n.found?'Bear found something online for this.':'Bear had nothing specific to add, so it’s your step now.');
 // The answers stay on the card if saving fails, so nothing typed is lost.
 const answer=async(a:BriefAnswers)=>{setBusy('brief');setErr(null);
  try{const n=await apiSend<Detail>(`/api/bear/rre/${id}/brief`,{answers:a});setD(n);setBriefOpen(false);if(n.prepared){prepping.current=true;setArrived('ready');}else setNoHelp(true);}
  catch(e){setErr((e as Error).message||'That didn’t go through. Your answers are still here; try again.');}finally{setBusy(null);}};
 return <main id="main" className="bear-screen v2-screen">
  <TopBar back={{href:'/bear/brain',label:'Bear Brain'}}/>
  <p className={`v2-status s-${routine&&!done?'ready':d.status}`}>{routine&&!done?routineWords(routine):d.statusLabel}</p>
  {/* The row she tapped grows into this title (components/bear/expand.tsx). */}
  <h1 className="v2-detail-title">{done?<span className="crossed-off">{d.title}</span>:d.title}</h1>
  {/* Where it happens (from Drop Bear's 📍, or her edit): a tap opens it in Maps. */}
  {d&&"location" in d&&d.location&&<p style={{margin:0}}><a className="task-where" href={mapsHref(d.location)} target="_blank" rel="noopener noreferrer"><PinGlyph size={16}/><span>{d.location}</span></a></p>}
  {!done&&!helping&&!routine&&<p className="sb-entry-row"><button type="button" className="sb-entry" onClick={()=>setAsking({preset:null})}><span aria-hidden="true">🐻</span> Share Bear</button></p>}
  {check==='ask'&&!done&&<section className="v2-card checkin-card" aria-labelledby="ci-h"><h2 id="ci-h" className="v2-h3">Did you get to it?</h2>
   <div className="btn-row"><button type="button" className="btn coral sm" onClick={()=>void tickOff()}>Yes, tick it off ✓</button><button type="button" className="btn ghost sm" onClick={()=>void notYet()}>Not yet</button>
    <a className="btn ghost sm" href={`/bear/brain/${encodeURIComponent(id)}?remind=due`}>Move the date</a></div></section>}
  {check==='ticked'&&done&&<p className="note teal checkin-done" role="status" style={{marginTop:10}}>Ticked off. That’s one less thing to carry. <button type="button" className="linklike" onClick={()=>void untick()}>Undo</button></p>}
  {check==='later'&&<p className="note" role="status" style={{marginTop:10}}>No worries. Bear will check in again in a couple of days.</p>}
  {arrived==='chase'&&!done&&(()=>{const text=nudgeText(d.title,d.waitingFor,d.signOff);return <section className="v2-card checkin-card" aria-labelledby="nudge-h">
   <h2 id="nudge-h" className="v2-h3">{d.waitingFor?`A quick nudge for ${d.waitingFor.split(/\s+/)[0]}`:'A quick nudge'}</h2>
   {nudged==='replied'?<p className="note teal" role="status">Good. Bear won’t ask about this again.</p>:nudged==='later'?<p className="note" role="status">Fine. Bear will ask again in a few days.</p>:<>
   <p className="small" style={{whiteSpace:'pre-wrap'}}>{text}</p>
   <div className="btn-row" style={{marginTop:8}}><a className="btn coral sm" href={smsFor({to:'',body:text})}>Open in Messages</a><a className="btn ghost sm" href={mailtoFor({to:'',subject:`Following up: ${d.title}`,body:text})}>Open in Mail</a>
    <button type="button" className="btn ghost sm" onClick={()=>{void navigator.clipboard?.writeText(text).then(()=>setNudged('copied')).catch(()=>{});}}>{nudged==='copied'?'Copied':'Copy'}</button></div>
   <p className="tiny muted" style={{marginTop:6}}>Bear doesn’t send it for you: you pick who it goes to.</p>
   <div className="btn-row" style={{marginTop:6}}>{cur?.kind==='wait'&&<button type="button" className="linklike" onClick={()=>{void act('rep',`/api/bear/rre/${id}/step`,{action:'replied'});setNudged('replied');}}>They’ve replied</button>}
    <button type="button" className="linklike" onClick={()=>setNudged('later')}>Not yet</button></div></>}
  </section>;})()}
  {saved&&<p className="note teal" role="status" style={{marginTop:10}}>{saved}{nextId&&<> <Link href={`/bear/brain/${nextId}`} className="linklike">Open it</Link></>}</p>}
  {giving&&<p className="note teal" role="status" style={{marginTop:10}}>Bear is on it: looking into this now. A search can take a minute or two.</p>}
  {d.listId&&/\b(?:groceries|grocery|shopping|woolies|woolworths|coles|aldi|iga|costco|supermarket)\b/i.test(lists.find(l=>l.id===d.listId)?.title||'')&&<GroceryPrefRow taskId={d.id} title={d.title} pref={d.pref}/>}
  {req&&<DelegationPanel r={req} onChanged={refresh} askAgain={preset=>setAsking({preset})}/>}
  {asking&&<ShareBearSheet task={{id:d.id,title:d.title,due:d.dueAt||d.deadlines.outcome,dueTime:d.dueTime}} state={sb.state} preset={asking.preset} packageText={pkg} onClose={()=>setAsking(null)} onDone={refresh}/>}
  {err&&<p className="note coral" role="alert" style={{marginTop:10}}>{err}</p>}

  {/* The agent's card: one next action and what the evidence shows. When it's there, it replaces the plan's own Next. */}
  <AgentPanel taskId={id} onPresent={setAgentOn} onPackage={setPkg} onChanged={load}/>
  {!done&&<CollectionPanel taskId={id} title={d.title} collection={d.collection} onChanged={load}/>}
  {/* Someone has said yes: she isn't asked to do the next step; Bear watches and tells her if anything changes. */}
  {!done&&req?.status==='ACCEPTED'&&<p className="note" style={{marginTop:14}}>{req.to} is handling this. Bear will remind them on the day and tell you if anything changes.</p>}
  {!done&&routine&&<section className="v2-card v2-sec v2-next" aria-labelledby="routine-h">
   <h2 id="routine-h" className="v2-h3">{d.dueAt?`Next: ${fmt(d.dueAt)}${d.dueTime?`, ${clock(d.dueTime)}`:''}`:'When does it come round?'}</h2>
   {binsLine(routine)&&<p><strong>{binsLine(routine)}</strong></p>}
   {d.dueAt?<button type="button" className="btn coral wide" disabled={!!busy} onClick={()=>void routineDone()}>{busy==='done'?'Saving…':'Done'}</button>
    :!editWhen&&<button type="button" className="btn coral wide" onClick={()=>setEditWhen(true)}>Set the days</button>}
   {!helping&&<button type="button" className="btn ghost wide" style={{marginTop:8}} onClick={()=>setAsking({preset:null})}>Ask someone to do it</button>}
   {d.dueAt&&!editWhen&&<p style={{marginTop:10}}><button type="button" className="link-btn small" onClick={()=>setEditWhen(true)}>Change the days or time</button></p>}
   {editWhen&&<RoutineEdit task={{...routine,id:d.id} as unknown as BoardTask} timeZone={zone()} onSaved={load} onClose={()=>setEditWhen(false)} say={t=>setErr(t)}/>}
   <p className="tiny muted" style={{marginTop:8}}>Ticking it off brings the next one round.</p>
  </section>}
  {/* A broad thing (the grocery shop, the week's meals, cleaning the house): what's involved, as a checklist she fills in. */}
  {!done&&<PartsCard taskId={id} parts={d.parts} items={d.items} ask={d.askParts} onChanged={load} say={t=>setSaved(t)}/>}
  {!done&&noHelp&&!routine&&<section className="v2-card v2-sec" aria-labelledby="nohelp-h"><h2 id="nohelp-h" className="v2-h3">Bear can’t do this one itself</h2>
   <p className="small">What you told Bear is saved with the task. It can still take it off your mind:</p>
   <div className="btn-row" style={{marginTop:8}}><button type="button" className="btn coral sm" onClick={()=>{setNoHelp(false);document.getElementById('reminder')?.scrollIntoView({block:'start',behavior:'smooth'});}}>Remind me</button>
    <button type="button" className="btn ghost sm" onClick={()=>{setNoHelp(false);setAsking({preset:null});}}>Ask someone to do it</button></div></section>}
  {!done&&briefOpen&&!routine&&<HelpBrief brief={brief} busy={busy==='brief'||busy==='give'} onGo={a=>void answer(a)} onCancel={()=>setBriefOpen(false)} onSkip={brief.kind==='general'?()=>{setBriefOpen(false);void give();}:undefined}/>}
  {/* One card: the next step, its button, when it's needed by, and (folded away) other ways to do it. */}
  {!done&&!routine&&!agentOn&&req?.status!=='ACCEPTED'&&<section className="v2-card v2-sec v2-next" aria-labelledby="next-h"><h2 id="next-h" className="v2-h3">Next</h2>
   {cur?.who==='bear'&&<><p>{d.next?`${d.next.text} (about ${d.next.minutes} min of your time)`:cur.text}</p>
    <button type="button" className="btn coral wide" disabled={!!busy||briefOpen} onClick={()=>brief.kind!=='general'&&!d.briefAnswered&&!d.prepared?openBrief():void give()}>{busy==='give'?'One moment…':'Give it to Bear'}</button></>}
   {cur&&cur.who==='you'&&cur.kind!=='wait'&&<><p><strong>{cur.text}</strong>{cur.userMinutes>1?` · about ${cur.userMinutes} min`:''}</p>
    <button type="button" className="btn coral wide" disabled={!!busy} onClick={()=>act('done',`/api/bear/rre/${id}/step`,{action:'done'})}>{busy==='done'?'Saving…':doneLabel[cur.id]||'Done'}</button>
    {cur.id!=='first'&&!briefOpen&&<button type="button" className="btn ghost wide" style={{marginTop:8}} disabled={!!busy} onClick={openBrief}>Bear, help me with this</button>}
    {cur.id==='first'&&!d.prepared&&<button type="button" className="btn ghost wide" style={{marginTop:8}} disabled={!!busy} onClick={()=>act('give',`/api/bear/rre/${id}/give`,{},n=>n.prepared?'Bear has some small steps for you below.':'Bear couldn’t come up with anything specific for this one.')}>{busy==='give'?'One moment…':'Ask Bear for small steps'}</button>}</>}
   {cur?.kind==='wait'&&<><p>{cur.text}{d.dependencies.find(x=>x.status==='open')?.expectedBy?`: expected by ${fmt(d.dependencies.find(x=>x.status==='open')!.expectedBy)}. Bear will check back then.`:''}</p>
    <div className="btn-row">{d.dependencies.some(x=>x.kind==='delivery')?<><button type="button" className="btn coral sm" disabled={!!busy} onClick={()=>act('arr',`/api/bear/rre/${id}/step`,{action:'arrived'})}>It’s arrived</button><button type="button" className="btn ghost sm" disabled={!!busy} onClick={()=>act('no',`/api/bear/rre/${id}/step`,{action:'not_arrived'},'Bear has moved to another way to get it.')}>It hasn’t come</button></>
     :<button type="button" className="btn coral sm" disabled={!!busy} onClick={()=>act('rep',`/api/bear/rre/${id}/step`,{action:'replied'})}>They’ve replied</button>}</div></>}
   {d.deadlines.outcome&&<p className="small muted" style={{marginTop:10}}>Needed by {fmt(d.deadlines.outcome)}{d.deadlines.opportunity&&d.pathway.id==='online'?` · order by about ${fmt(d.deadlines.opportunity)}`:''}</p>}
   {d.alternatives.some(a=>a.feasibility!=='infeasible')&&<details className="v2-other"><summary className="small">Do it another way</summary><ul className="v2-alts" style={{marginTop:10}}>{d.alternatives.filter(a=>a.feasibility!=='infeasible').map(a=><li key={a.id}>
    <div><strong>{a.label}</strong><span className="small muted"> · about {a.minutes[0]}–{a.minutes[1]} min</span></div>
    <button type="button" className="btn ghost sm" disabled={!!busy} onClick={()=>act('sw'+a.id,`/api/bear/rre/${id}/step`,{action:'switch',pathway:a.id,explicit:true},`Done: Bear will ${a.label.toLowerCase()} instead${['online','shop'].includes(a.id)?', and remember you prefer this':''}.`)}>Switch</button>
   </li>)}</ul></details>}
  </section>}
  {done&&<p className="note teal" style={{marginTop:14}}>Done. {d.outcome}.</p>}
  {!done&&<ReminderPanel taskId={id} onChanged={load} compact routine={!!routine}/>}

  {/* What Bear found on the web for this job (only when real pages back it; nothing otherwise). */}
  {!done&&d.found&&d.prepared?.title!=='What Bear found'&&<section className="v2-card v2-sec"><details className="v2-sum"><summary><span className="v2-sum-text"><span className="v2-h3">What Bear found</span><span className="v2-sum-sub">Tap to see the details</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></summary>
   <p>{d.found.answer}</p>
   {d.found.steps.length>0&&<ul className="v2-lines">{d.found.steps.map((l,i)=><li key={i}>{l}</li>)}</ul>}
   {d.found.date&&<p className="small">{d.found.dateWhat?`${d.found.dateWhat.charAt(0).toUpperCase()}${d.found.dateWhat.slice(1)}`:'Date'}: {fmt(d.found.date)} (check the page)</p>}
   {d.found.links.map((l,i)=><a key={l.url} className="btn ghost sm" style={{marginTop:8,marginRight:8}} href={l.url} target="_blank" rel="noopener noreferrer">{i===0?'Open':'Also'}: {l.title.slice(0,48)}</a>)}
   <p className="tiny muted" style={{marginTop:8}}>Bear found this online{d.found.areaFrom==='connection'&&d.found.area?` near ${d.found.area} (worked out roughly from your internet connection)`:''} and hasn’t checked it’s right for you.</p>
  </details></section>}
  {sentNote&&<SentNote<Detail> taskId={id} onUndone={n=>setD(n)} onClose={()=>setSentNote(false)}/>}
  {d.prepared&&!(routine&&!d.prepared.draft)&&<section id="prepared" className={`v2-card v2-sec${arrived==='ready'&&!done?' ready-now':''}`}><h2 className="v2-h3">{searching?`Bear is looking${looked>=5?` (${looked<60?`${looked}s`:`${Math.floor(looked/60)}m ${looked%60}s`})`:'…'}`:arrived==='ready'&&!done?(d.prepared.kind==='note'&&!d.prepared.links.length?'Where Bear got to':`Ready for you: ${readyLabel[d.prepared.kind]||'Confirm'}`):'What Bear has done'}</h2>
   {/* The explanation folds away: a tap on the title opens it (open already when she came here because it's ready). */}
   {(d.prepared.lines.length>0||d.prepared.links.length>0||!!d.prepared.note)?<details className="v2-sum" open={(arrived==='ready'&&!done)||undefined}><summary><span className="v2-sum-text"><strong>{d.prepared.title}</strong><span className="v2-sum-sub">Tap to see the details</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></summary>
   {d.prepared.lines.length>0&&<ul className="v2-lines">{d.prepared.lines.map((l,i)=><li key={i}>{l}</li>)}</ul>}
   {d.prepared.links.map(l=><a key={l.url} className="btn ghost sm" style={{marginTop:8,marginRight:8}} href={l.url} target={l.url.startsWith('http')?'_blank':undefined} rel="noopener noreferrer">{l.label}</a>)}
   <p className="tiny muted" style={{marginTop:8}}>{d.prepared.note}</p>
   {d.prepared.updated&&!d.prepared.stale&&<p className="tiny muted">Bear updated this because {d.prepared.updated.reason}.</p>}
   {!searching&&!(d.prepared.kind==='note'&&d.prepared.title==='Where to sign up'&&!d.prepared.links.length)&&<PreparedFeedback<Detail> taskId={id} onDone={(n,said)=>{setD(n);setSaved(said);}}/>}
   </details>:<p><strong>{d.prepared.title}</strong></p>}
   {d.prepared.draft&&<div className="v2-draft"><p className="small" style={{whiteSpace:'pre-wrap'}}>{d.prepared.draft.body}</p><div className="btn-row">{!done&&!d.prepared.searching?<SendDraftButton<Detail> taskId={id} draft={d.prepared.draft} onSent={n=>{setD(n);setSentNote(true);}}/>:d.prepared.draft.subject?<a className="btn ghost sm" href={mailtoFor(d.prepared.draft)}>Open in Mail</a>:<a className="btn ghost sm" href={smsFor(d.prepared.draft)}>Open in Messages</a>}<button type="button" className="btn ghost sm" onClick={()=>{const b=d.prepared?.draft?.body;if(b)void navigator.clipboard?.writeText(b).then(()=>setDraftCopied(true)).catch(()=>{});}}>{draftCopied?'Copied':'Copy'}</button><Link className="btn ghost sm" href={`/bear/help/${id}`}>Edit it</Link></div></div>}
   {/* A sign-up Bear couldn't place: one question, then it searches again. */}
   {!done&&!searching&&!d.prepared.limit&&d.prepared.kind==='note'&&d.prepared.title==='Where to sign up'&&<form style={{marginTop:10}} onSubmit={async e=>{e.preventDefault();const v=hint.trim();if(!v)return;setBusy('give');setErr(null);
     try{await apiSend(`/api/bear/tasks/${id}`,{notes:v},'PATCH');}catch(x){setErr((x as Error).message);setBusy(null);return;}setBusy(null);
     await act('give',`/api/bear/rre/${id}/give`,{},n=>n.prepared?.links.length?'Bear found the sign-up page.':null);}}>
    <label className="small" htmlFor="signup-hint">Which club, or your suburb?</label>
    <div className="btn-row" style={{marginTop:6}}><input id="signup-hint" className="b-edit" value={hint} maxLength={120} placeholder="e.g. Rebels, North Mackay" onChange={e=>setHint(e.target.value)} style={{flex:1,minWidth:0}}/>
     <button type="submit" className="btn coral sm" disabled={!!busy||!hint.trim()}>{busy==='give'?'Looking…':'Look again'}</button></div></form>}
   {d.prepared.stale&&<p className="tiny">Worth a quick check: {d.prepared.stale.reason} since Bear made this.</p>}
  </section>}

  {/* The rest is there if she wants it, folded away: the plan, who's carrying what, category and history. */}
  <details className="v2-card v2-sec"><summary className="v2-h3">More about this</summary>
   {d.original&&d.original!==d.title&&<p className="small muted" style={{marginTop:8}}>You said: “{d.original}”</p>}
   {!routine&&<><p className="small" style={{marginTop:8}}><b>The plan: {d.pathway.label.toLowerCase()}.</b> {d.pathway.description}{d.pathway.chosenBy==='you'?' You chose this.':''}</p>
   <ol className="v2-steps">{d.steps.map(s=><li key={s.id} className={`st-${s.state}`}><span>{s.who==='bear'?'Bear: ':''}{s.text}</span></li>)}</ol>
   {d.pathway.evidence.length>0&&<p className="tiny muted">{d.pathway.evidence.map(e=>e.note).join(' ')}</p>}
   {d.deadlines.followUp&&<p className="small" style={{marginTop:8}}>Bear checks back {fmt(d.deadlines.followUp)}.</p>}</>}
   {!done&&!routine&&d.carrying&&<><p className="small" style={{marginTop:10}}><b>Who’s carrying what</b></p>
    <ul className="carry-list">{([['anticipation','Noticing it'],['identification','Working out the options'],['decision','Deciding'],['execution','Doing it'],['monitoring','Keeping track']] as const).map(([k,l])=>{const w=d.carrying.labour[k];
     return <li key={k}><span>{l}</span><b className={`cw-${w}`}>{w==='bear'?'Bear':w==='you'?'You':w==='someone_else'?'Someone else':w==='done'?'Done':'Not needed'}</b></li>;})}</ul></>}
   <label className="ce-field" style={{marginTop:12}}>Category
    <select value={d.category?.id||''} disabled={busy==='cat'} onChange={e=>classify(e.target.value)}>{lists.map(l=><option key={l.id} value={l.id}>{l.icon} {l.title}</option>)}</select></label>
   {area&&<label className="ce-field" style={{marginTop:10}}>Area
    <select value={area} disabled={busy==='area'} onChange={e=>moveArea(e.target.value as AreaKey)}>{areaKeys.map(k=><option key={k} value={k}>{areaLabels[k]}</option>)}</select></label>}
   {d.log.length>0&&<><p className="small" style={{marginTop:12}}><b>History</b></p><ul className="v2-lines">{[...d.log].reverse().map((l,i)=><li key={i} className="small">{new Date(l.at).toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}: {l.text}</li>)}</ul></>}
   <p className="small" style={{marginTop:12}}><Link href={`/bear/help/${id}`} className="link-btn">Notes and drafts</Link> · <Link href={`/bear/tasks/${id}`} className="link-btn">More details</Link></p>
  </details>
 </main>;
}
