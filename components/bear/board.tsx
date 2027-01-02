'use client';
import {keyboardOnly} from './speech';
import {checkNativeSpeech,hasNativeSpeech,nativeListen,speechRefusal} from '@/lib/bear/native-speech';
import type {RoutedView} from './routed-note';
import {NO_WHEN,WhenButton,WhenChipIcon,isSet,summary,type When} from '@/components/bear/when-picker';
import {PinGlyph,WhereButton} from '@/components/bear/where-picker';
// The Brain Dump Board: unload, see, sort, share, do. Any step can be the last; nothing is lost between them.
import {useCallback,useEffect,useRef,useState} from 'react';
import Link from 'next/link';
import {apiGet,apiSend} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import type {BoardTask,BoardView} from '@/lib/bear/board/service';
import type {BearList} from '@/lib/bear/board/logic';
import {Sheet} from '@/components/bear/ui';
import {mailtoFor,smsFor} from '@/lib/bear/board/help';
import {confetti,reducedMotion} from './celebrate';

export type Say=(text:string,undo?:()=>void)=>void;

// ---------- Unload: one box for typing and talking ----------
type Rec={start():void;stop():void;abort():void;onresult:((e:{resultIndex:number;results:ArrayLike<{isFinal:boolean;0:{transcript:string}}>})=>void)|null;onend:(()=>void)|null;onerror:((e:{error:string})=>void)|null;continuous:boolean;interimResults:boolean;lang:string};
const DRAFT_KEY='bear-dump-draft';
// What the agent said back, when it took the capture: one line, one next action, or one question.
export interface DumpAgent{say:string;taskId:string|null;action:{label:string;href:string}|null;question:{taskId:string;id:string;text:string}|null;
 /** The reply card's heading. null when Bear only replied and made or changed nothing (a feeling, "wait", support). */
 heading?:string|null}
export function BrainDumpInput({onUnloaded,say,placeholder='Brain dump it here…',card=false,onFiles,filesBusy=false,onBusy,onDrop,withWhen=false}:{withWhen?:boolean;onBusy?:(busy:boolean)=>void;onDrop?:(text:string)=>void;onUnloaded:(r:{added:{id:string;title:string}[];already:{id:string;title:string}[];tip?:{taskId:string;text:string}|null;routed?:RoutedView|null;agent?:DumpAgent|null;suggestion?:import('./system-hint').SystemSuggestion|null;note?:string|null;action?:{label:string;href:string}|null;undoId?:string|null;asks?:import('./drop-asks').DropAsksView|null;placed?:Record<string,{listId:string;title:string;icon:string}>})=>void;say:Say;placeholder?:string;card?:boolean;onFiles?:(files:File[],note:string|null)=>void;filesBusy?:boolean}){
 const fileRef=useRef<HTMLInputElement>(null);
 const [text,setText]=useState('');const [busy,setBusy]=useState(false);const [failed,setFailed]=useState<string|null>(null);
 const [listening,setListening]=useState(false);const [canTalk,setCanTalk]=useState(false);const [hint,setHint]=useState<string|null>(null);const rec=useRef<Rec|null>(null);const via=useRef<'text'|'voice'>('text');
 const box=useRef<HTMLTextAreaElement>(null);
 // When she wants it done (the date button), sent with her words and cleared once Bear has them.
 const [when,setWhen]=useState<When>(NO_WHEN);const [where,setWhere]=useState('');
 // Photos and PDFs she picked wait here with a preview until she taps the arrow, so she can add a note first (who it's for,
 // what matters, what to leave out). Nothing goes to Bear on picking alone.
 const [staged,setStaged]=useState<{file:File;url:string|null}[]>([]);
 const stagedRef=useRef(staged);useEffect(()=>{stagedRef.current=staged;},[staged]);
 useEffect(()=>()=>{for(const x of stagedRef.current)if(x.url)URL.revokeObjectURL(x.url);},[]);
 function stage(files:File[]){setStaged(l=>[...l,...files.map(file=>({file,url:file.type.startsWith('image/')?URL.createObjectURL(file):null}))].slice(0,20));setFailed(null);setTimeout(()=>box.current?.focus(),0);}
 function unstage(i:number){setStaged(l=>{const x=l[i];if(x?.url)URL.revokeObjectURL(x.url);return l.filter((_,j)=>j!==i);});}
 useEffect(()=>{onBusy?.(busy);},[busy,onBusy]);
 // What she was typing survives the app closing mid-thought.
 const restored=useRef(false);
 useEffect(()=>{queueMicrotask(()=>{try{const d=localStorage.getItem(DRAFT_KEY);if(d)setText(d);}catch{/* no storage */}restored.current=true;const w=window as unknown as {SpeechRecognition?:new()=>Rec;webkitSpeechRecognition?:new()=>Rec};setCanTalk(!!(w.SpeechRecognition||w.webkitSpeechRecognition));void checkNativeSpeech().then(ok=>{if(ok)setCanTalk(true);});});},[]);
 useEffect(()=>{try{if(text)localStorage.setItem(DRAFT_KEY,text);else if(restored.current)localStorage.removeItem(DRAFT_KEY);}catch{/* no storage */}const el=box.current;if(el){el.style.height='auto';el.style.height=Math.min(el.scrollHeight,320)+'px';}},[text]);
 // Talking to Bear. Where the phone lets the page listen, Bear listens. Where it doesn't (some iPhone home-screen apps,
 // Siri and Dictation turned off, permission refused), the box opens with the keyboard, whose own microphone always works,
 // and Bear says so plainly. Nothing fails silently.
 const KEYBOARD='Tap the microphone on your keyboard and speak. Bear will take it from there.';
 function keyboard(why?:string){setListening(false);setHint(why?`${why} ${KEYBOARD}`:KEYBOARD);box.current?.focus();}
 const stopNative=useRef<(()=>void)|null>(null);
 function talk(){
  if(listening){if(stopNative.current){stopNative.current();return;}try{rec.current?.stop();}catch{/* already stopped */}return;}
  // The iPhone app listens itself: tap, speak, and her words appear as she talks; it stops when she pauses or taps again.
  if(hasNativeSpeech()){
   const before=text.trim()?text.replace(/\s*$/,' '):'';
   const n=nativeListen(said=>setText(before+said.replace(/^\s+/,'')));stopNative.current=n.stop;via.current='voice';setHint(null);setListening(true);
   n.done.then(h=>{if(h.text)setText(before+h.text.trim());else setHint('Bear didn’t hear anything. Tap the microphone and try again.');})
    .catch(e=>setHint(speechRefusal(e))).finally(()=>{stopNative.current=null;setListening(false);});
   return;
  }
  const w=window as unknown as {SpeechRecognition?:new()=>Rec;webkitSpeechRecognition?:new()=>Rec};const R=w.SpeechRecognition||w.webkitSpeechRecognition;
  let useKeyboard=false;try{useKeyboard=keyboardOnly();}catch{/* no storage */}
  if(!R||useKeyboard){keyboard();return;}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let r:Rec;try{r=new R();}catch{keyboard('Bear can’t listen on this device.');return;}
  // iPhones handle one phrase at a time best: tap again to add more. Each update rebuilds the whole phrase, so no words double up.
  r.continuous=!ios;r.interimResults=true;r.lang='en-AU';
  const before=text.trim()?text.replace(/\s*$/,' '):'';let heard=false,failed=false;const began=Date.now();
  r.onresult=e=>{let said='';for(let i=0;i<e.results.length;i++)said+=e.results[i][0].transcript;if(said.trim())heard=true;setText(before+said.replace(/^\s+/,''));};
  r.onerror=e=>{failed=true;setListening(false);
   if(e.error==='not-allowed')keyboard('Load Bear isn’t allowed to use the microphone (on iPhone: Settings › Safari › Microphone).');
   else if(e.error==='service-not-allowed'){try{localStorage.setItem('bear-speech',`keyboard:${Date.now()}`);}catch{/* no storage */}keyboard('Your phone doesn’t let Load Bear listen directly here.');}
   else if(e.error==='no-speech')setHint('Bear didn’t hear anything. Tap the microphone and try again.');
   else if(e.error!=='aborted')keyboard('Bear couldn’t listen just then.');};
  r.onend=()=>{setListening(false);setText(t=>t.trim()?t.trimEnd():'');if(!heard&&!failed&&Date.now()-began<1500)keyboard('Bear couldn’t start listening.');};
  try{r.start();}catch{keyboard('Bear couldn’t start listening.');return;}
  rec.current=r;via.current='voice';setHint(null);setListening(true);
 }
 async function unload(){
  const t=text.trim();
  if(staged.length&&onFiles&&!busy&&!filesBusy){
   if(listening){if(stopNative.current)stopNative.current();else rec.current?.stop();}
   const note=[t,withWhen&&isSet(when)?`When: ${summary(when)}`:'',withWhen&&where.trim()?`Where: ${where.trim()}`:''].filter(Boolean).join('\n')||null;
   const files=staged.map(x=>x.file);for(const x of staged)if(x.url)URL.revokeObjectURL(x.url);setStaged([]);setText('');setWhen(NO_WHEN);setWhere('');via.current='text';
   onFiles(files,note);return;
  }
  if(!t||busy)return;if(listening){if(stopNative.current)stopNative.current();else rec.current?.stop();}
  setBusy(true);setFailed(null);onDrop?.(t);
  try{const r=await apiSend<{added:{id:string;title:string}[];already:{id:string;title:string}[];tip?:{taskId:string;text:string}|null;routed?:RoutedView|null;agent?:DumpAgent|null;suggestion?:import('./system-hint').SystemSuggestion|null;note?:string|null;action?:{label:string;href:string}|null;undoId?:string|null;asks?:import('./drop-asks').DropAsksView|null;placed?:Record<string,{listId:string;title:string;icon:string}>}>('/api/bear/board/dump',{text:t,via:via.current,...(withWhen&&isSet(when)?{when}:{}),...(withWhen&&where.trim()?{where:where.trim()}:{})});setText('');setWhen(NO_WHEN);setWhere('');via.current='text';onUnloaded(r);}
  catch(e){setFailed((e as Error).message||'Bear couldn’t take that just now.');}
  finally{setBusy(false);}
 }
 // One box, like the design: type or talk, then the arrow. It grows as she writes more than a line.
 return <section className={card?'drop-card':`dump-box${text.includes('\n')||text.length>34?' tall':''}`} aria-label="Drop it here">
  {staged.length>0&&<div className="drop-staged" role="group" aria-label={`${staged.length===1?'1 picture':`${staged.length} pictures`} ready for Bear`}>
   <ul className="drop-staged-list">{staged.map((x,i)=><li key={i} className="drop-staged-item">
    {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of her own photo (a blob: address), nothing to optimise */}
    {x.url?<img src={x.url} alt=""/>:<span className="drop-staged-doc" aria-hidden="true">PDF</span>}
    <button type="button" className="drop-staged-x" onClick={()=>unstage(i)} aria-label={`Remove ${x.file.name||'this picture'}`}>✕</button></li>)}</ul>
   <p className="drop-staged-hint small">Add a note if you like, then tap the arrow.</p>
  </div>}
  <label htmlFor="dump-text" className="sr-only">{staged.length?'A note for Bear about this (optional)':'What’s on your mind?'}</label>
  <textarea id="dump-text" data-tour="drop-type" ref={box} value={text} rows={1} onChange={e=>{setText(e.target.value);if(!listening)via.current='text';}} onKeyDown={e=>{if(e.key==='Enter'&&(e.metaKey||e.ctrlKey)){e.preventDefault();unload();}}}
   placeholder={listening?'Listening…':staged.length?'Anything Bear should know? Who it’s for, what matters, what to skip (optional)':placeholder} disabled={busy} maxLength={12000}/>
  {withWhen&&isSet(when)&&<p className="when-chip"><button type="button" className="when-chip-text" onClick={()=>setWhen(NO_WHEN)} aria-label={`${summary(when)}. Remove`}><WhenChipIcon w={when}/> {summary(when)} <span aria-hidden="true" className="when-chip-x">✕</span></button></p>}
  {withWhen&&where&&<p className="when-chip"><button type="button" className="when-chip-text" onClick={()=>setWhere('')} aria-label={`${where}. Remove`}><PinGlyph size={18}/> {where} <span aria-hidden="true" className="when-chip-x">✕</span></button></p>}
  {card&&<span className="drop-spacer" aria-hidden="true"/>}
  {withWhen&&<WhereButton value={where} onChange={setWhere} disabled={busy}/>}
  {withWhen&&<WhenButton value={when} onChange={setWhen} title={text.trim().split('\n')[0].slice(0,80)} disabled={busy}/>}
  {onFiles&&<><input ref={fileRef} type="file" accept="image/*,application/pdf" multiple hidden onChange={e=>{const f=[...(e.target.files||[])];e.target.value='';if(f.length)stage(f);}}/>
   <button type="button" className="dump-mic drop-attach" data-tour="drop-photo" onClick={()=>fileRef.current?.click()} aria-label={staged.length?'Add another photo or PDF':'Add a photo or PDF'} disabled={busy||filesBusy}>
    {filesBusy?<span className="dots" aria-hidden="true"><i/><i/><i/></span>:<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><rect x="3" y="5" width="18" height="15" rx="3"/><circle cx="9" cy="11" r="2"/><path d="M21 17l-5-5-9 8"/></svg>}</button></>}
  <button type="button" className={`dump-mic${listening?' on':''}`} data-tour="drop-voice" onClick={talk} aria-pressed={canTalk?listening:undefined} aria-label={listening?'Stop listening':canTalk?'Speak instead':'Speak (uses your keyboard’s microphone)'} disabled={busy}>
   {/* Mic, or a stop square while she's talking: one blurs into the other (icon-swap in bear.css). */}
   {listening?<svg key="stop" className="icon-swap" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><rect x="6.5" y="6.5" width="11" height="11" rx="3"/></svg>
    :<svg key="mic" className="icon-swap" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/></svg>}</button>
  <button type="button" className="dump-go" data-tour="drop-go" onClick={unload} disabled={busy||filesBusy||(!text.trim()&&!staged.length)} aria-label={busy?'Sorting it out':staged.length?'Give to Bear':'Unload'}>
   {busy?<span className="dots" aria-hidden="true"><i/><i/><i/></span>:<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>}
   <span className="sr-only">{busy?'Sorting it out…':staged.length?'Give to Bear':'Unload'}</span></button>
  {(hint||listening)&&<p className="dump-hint small" role="status" aria-live="polite">{listening?'Listening… tap the microphone again when you’re done.':hint}</p>}
  {failed&&<p className="note coral dump-fail" role="alert">{failed} Your words are still here. <button type="button" className="link-btn" onClick={unload}>Try again</button></p>}
 </section>;
}

// ---------- A checklist row ----------
const lightDot=(l:BoardTask['light'])=>l==='red'?'var(--coral)':l==='amber'?'var(--mustard)':null;
// Swipe a row to the left to show a bin; tap the bin to delete (the usual undo follows). A short swipe springs back, a tap
// on an open row closes it, and up-and-down scrolling is left alone.
const BIN_W=84;
// Past its stops the row keeps following her finger, but less and less (a rubber band), so it never just stops dead.
const band=(v:number)=>{const lo=-BIN_W*1.4;return v>0?Math.min(28,v*.25):v<lo?lo+(v-lo)*.3:v;};
export function Swipe({onDelete,label,children,className,...rest}:{onDelete:()=>void;label:string;children:React.ReactNode;className?:string}&Omit<React.LiHTMLAttributes<HTMLLIElement>,'children'|'className'>){
 const [x,setX]=useState(0);const [live,setLive]=useState(false);
 const start=useRef<{x:number;y:number;base:number;mode:null|'h'|'v'}|null>(null);const moved=useRef(false);
 const end=()=>{const s=start.current;start.current=null;setLive(false);if(s?.mode==='h')setX(v=>v<-BIN_W/2?-BIN_W:0);};
 return <li {...rest} className={`b-swipe${className?' '+className:''}`}
  onPointerDown={e=>{if(e.pointerType==='mouse'&&e.button!==0)return;if((e.target as HTMLElement).closest('.b-handle,input,textarea,.b-bin'))return;start.current={x:e.clientX,y:e.clientY,base:x,mode:null};moved.current=false;}}
  onPointerMove={e=>{const s=start.current;if(!s)return;const dx=e.clientX-s.x,dy=e.clientY-s.y;
   if(!s.mode){if(Math.abs(dx)<8&&Math.abs(dy)<8)return;s.mode=Math.abs(dx)>Math.abs(dy)*1.2?'h':'v';if(s.mode==='h'){setLive(true);(e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);}}
   if(s.mode!=='h')return;moved.current=true;setX(band(s.base+dx));}}
  onPointerUp={end} onPointerCancel={end} onDragStart={e=>{if(start.current)e.preventDefault();}}
  onClickCapture={e=>{if(moved.current){e.preventDefault();e.stopPropagation();moved.current=false;return;}
   if(x!==0&&!(e.target as HTMLElement).closest('.b-bin')){e.preventDefault();e.stopPropagation();setX(0);}}}>
  {x<0&&<button type="button" className="b-bin" style={{width:-x}} aria-label={`Delete ${label}`} onClick={()=>{setX(0);onDelete();}}>
   <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6"/></svg>{-x>=BIN_W*0.8&&<span>Delete</span>}</button>}
  <div className="b-swipe-in" style={{transform:x?`translateX(${x}px)`:undefined,transition:live?'none':undefined}}>{children}</div>
 </li>;
}

// `tour`: this row is the one Bear Brain's first-visit walk-through points at (tick it off, open it, its options).
export function TaskRow({task,lists,index,count,actions,dragging,fresh,detailHref,meta,tour,parts,tally}:{task:BoardTask;lists:BearList[];index:number;count:number;actions:RowActions;dragging:boolean;fresh?:boolean;detailHref?:string;meta?:string|null;tour?:boolean;parts?:string|null;tally?:{done:number;total:number}|null}){
 // Reorder from the keyboard: arrow keys on the handle. Focus follows the row to its new place.
 const nudge=(d:-1|1)=>{const to=index+d;if(to<0||to>=count)return;actions.move(task,task.listId,to);actions.say(`Moved ${d<0?'up':'down'}: ${task.title}`);requestAnimationFrame(()=>requestAnimationFrame(()=>(document.querySelector(`[data-row="${task.id}"] .b-handle`) as HTMLElement|null)?.focus()));};
 const [editing,setEditing]=useState(false);const [title,setTitle]=useState(task.title);const [menu,setMenu]=useState(false);
 // Ticking it off: the box fills, a line crosses the title, a little confetti, then the row goes (Undo stays on the toast).
 const [crossing,setCrossing]=useState(false);
 function tick(e:React.MouseEvent<HTMLButtonElement>){if(crossing)return;setCrossing(true);confetti(e.currentTarget);setTimeout(()=>actions.complete(task),reducedMotion()?150:750);}
 function save(){setEditing(false);const t=title.trim();if(t&&t!==task.title)actions.rename(task,t);else setTitle(task.title);}
 return <Swipe className="b-swipe-row" data-row={task.id} data-list={task.listId||'inbox'} data-index={index} label={task.title} onDelete={()=>actions.remove(task)}><div className={`b-row${dragging?' dragging':''}${fresh?' fresh':''}${crossing?' crossing':''}`} data-tour={tour?'task-row':undefined}>
  <button type="button" className={`b-check${crossing?' on':''}`} role="checkbox" aria-checked={crossing} aria-label={`Done: ${task.title}`} onClick={tick}><span/></button>
  <div className="b-main">
   {editing?<input className="b-edit" value={title} autoFocus maxLength={120} onChange={e=>setTitle(e.target.value)} onBlur={save} onKeyDown={e=>{if(e.key==='Enter')save();if(e.key==='Escape'){setTitle(task.title);setEditing(false);}}} aria-label="Edit"/>
   :<button type="button" className="b-title" onClick={()=>{setTitle(task.title);setEditing(true);}} aria-label={`${task.title}. Tap to edit`}><span className="b-title-text">{task.title}</span></button>}
   <div className="b-meta">
    {lightDot(task.light)&&<i className="b-dot" style={{background:lightDot(task.light)!}} aria-label={task.light==='red'?'Urgent':'Soon'}/>}
    {task.dueAt&&<span>{formatAU(task.dueAt,'short')}{task.dueTime?` · ${task.dueTime}`:''}</span>}
    {meta&&<span>{meta}</span>}
    {task.pref&&<span className="b-pref">{task.pref}</span>}
    {tally&&<span>{tally.done} of {tally.total} done</span>}
    {parts&&detailHref&&<Link href={`${detailHref}#parts`} className="b-tag b-parts">＋ {parts}</Link>}
    {task.readiness==='in_progress'&&<Link href={`/bear/help/${task.id}`} className="b-tag">Started · pick up</Link>}
    {task.readiness==='waiting'&&<span className="b-tag">{task.shared?`With ${task.shared.who}`:'Waiting'}</span>}
    {task.shared?.direction==='in'&&<span className="b-tag">From {task.shared.who}</span>}
    {task.shared?.direction==='out'&&task.readiness!=='waiting'&&<span className="b-tag">Shared with {task.shared.who}</span>}
   </div>
  </div>
  {detailHref&&<Link href={detailHref} className="b-more b-detail" data-tour={tour?'task-detail':undefined} aria-label={`Open ${task.title}`}><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m9 6 6 6-6 6"/></svg></Link>}
  <button type="button" className="b-more" data-tour={tour?'task-more':undefined} aria-label={`More for ${task.title}`} aria-haspopup="dialog" onClick={()=>setMenu(true)}>
   <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="5" cy="12" r="1.8"/><circle cx="12" cy="12" r="1.8"/><circle cx="19" cy="12" r="1.8"/></svg></button>
  <button type="button" className="b-handle" aria-label={`Reorder ${task.title}. Use the up and down arrow keys`} onPointerDown={e=>actions.dragStart(e,task)} onKeyDown={e=>{if(e.key==='ArrowUp'){e.preventDefault();nudge(-1);}else if(e.key==='ArrowDown'){e.preventDefault();nudge(1);}}}>
   <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><circle cx="9" cy="6" r="1.6"/><circle cx="15" cy="6" r="1.6"/><circle cx="9" cy="12" r="1.6"/><circle cx="15" cy="12" r="1.6"/><circle cx="9" cy="18" r="1.6"/><circle cx="15" cy="18" r="1.6"/></svg></button>
  {menu&&<RowMenu task={task} lists={lists} actions={actions} onClose={()=>setMenu(false)}/>}
 </div></Swipe>;
}

type Person={id:string;name:string;email:string|null;phone:string|null;joined?:boolean};
function RowMenu({task,lists,actions,onClose}:{task:BoardTask;lists:BearList[];actions:RowActions;onClose:()=>void}){
 const [people,setPeople]=useState<Person[]>([]);
 const [view,setView]=useState<'main'|'move'|'remind'|'share'>('main');
 const [when,setWhen]=useState('');const [who,setWho]=useState('');const [mode,setMode]=useState<'info'|'action'|'transfer'>('action');const [note,setNote]=useState('');
 const [link,setLink]=useState<string|null>(null);const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const [naming,setNaming]=useState<string|null>(null);
 async function newList(){const title=(naming||'').trim();if(!title)return;setBusy(true);setErr(null);
  try{const r=await apiSend<{list:BearList}>('/api/bear/board/lists',{title});await apiSend(`/api/bear/board/tasks/${task.id}/move`,{listId:r.list.id});onClose();actions.say(`Moved to your new list: ${r.list.title}`);actions.refresh();}
  catch(e){setErr((e as Error).message);}finally{setBusy(false);}}
 async function share(){setBusy(true);setErr(null);try{const r=await apiSend<{link:string}>('/api/bear/shares',{taskId:task.id,mode,toName:who.trim(),note:note.trim()||null});setLink(r.link);actions.refresh();}catch(e){setErr((e as Error).message);}finally{setBusy(false);}}
 async function sendLink(){if(!link)return;const text=mode==='transfer'?`Could you take over “${task.title}”?`:mode==='action'?`Could you do this: “${task.title}”?`:`For your info: “${task.title}”`;
  try{if(navigator.share){await navigator.share({title:'Load Bear',text,url:link});return;}}catch{/* cancelled */}
  try{await navigator.clipboard.writeText(`${text} ${link}`);actions.say('Link copied. Paste it in a message to them.');}catch{actions.say('Copy this link and send it to them: '+link);}}
 return <Sheet label={task.title} onClose={onClose}>
  <h2 style={{fontSize:19,marginBottom:12}}>{task.title}</h2>
  {view==='main'&&<div className="menu-list" data-tour="task-menu">
   {/* Fewer choices: editing is a tap on the title, moving up and down is the handle, details is the arrow. */}
   <button type="button" onClick={()=>setView('move')}>Move to a list</button>
   <Link href={`/bear/brain/${task.id}?give=1`} data-tour="task-help">Bear, help me with this</Link>
   {!task.shared||task.shared.direction==='out'?<button type="button" onClick={()=>{setView('share');apiGet<{people:Person[]}>('/api/bear/board/household').then(r=>setPeople(r.people)).catch(()=>{});}}>Share Bear</button>:null}
   <button type="button" onClick={()=>setView('remind')}>Remind me</button>
   <button type="button" className="danger" onClick={()=>{onClose();actions.remove(task);}}>Delete</button>
  </div>}
  {view==='move'&&<div className="menu-list">
   {/* A new list, made here and the job moved straight into it. */}
   {naming===null?<button type="button" className="menu-new" onClick={()=>setNaming('')}>＋ New list</button>
   :<form className="menu-new-form" onSubmit={e=>{e.preventDefault();void newList();}}>
     <input value={naming} onChange={e=>setNaming(e.target.value)} placeholder="Name the list, e.g. Uni" maxLength={40} autoFocus aria-label="New list name"/>
     <button type="submit" className="btn coral sm" disabled={!naming.trim()||busy}>{busy?'Making it…':'Make it and move'}</button>
    </form>}
   {lists.map(l=><button type="button" key={l.id} aria-current={task.listId===l.id||undefined} onClick={()=>{onClose();actions.move(task,l.id);}}>{l.icon} {l.title}</button>)}
   <button type="button" aria-current={!task.listId||undefined} onClick={()=>{onClose();actions.move(task,null);}}>🧠 Back to My Brain Dump</button>
  </div>}
  {view==='remind'&&<div style={{display:'grid',gap:12}}>
   <label className="ce-field">When<input type="datetime-local" value={when} onChange={e=>setWhen(e.target.value)}/></label>
   <p className="tiny muted">Only if you want one. Bear won’t nag about anything you don’t ask for.</p>
   <button type="button" className="btn coral sm" disabled={!when||busy} onClick={async()=>{setBusy(true);setErr(null);try{const at=new Date(when);if(!(at.getTime()>Date.now()))throw new Error('Pick a time that is still ahead of you.');await apiSend(`/api/bear/tasks/${task.id}/plan`,{when:at.toISOString(),label:'You asked',key:'custom',followUpIfUnpaid:false});onClose();actions.say(`I’ll remind you ${at.toLocaleString('en-AU',{weekday:'short',day:'numeric',month:'short',hour:'numeric',minute:'2-digit'})}.`);}catch(e){setErr((e as Error).message);}finally{setBusy(false);}}}>Set reminder</button>
  </div>}
  {view==='share'&&(link?<div style={{display:'grid',gap:12}}>
   <p className="small">Send this link to {who}. When they open it and say yes, {mode==='transfer'?'it becomes theirs and leaves your lists':mode==='action'?'Bear shows you when they’ve done it':'they can see it'}.</p>
   {(()=>{const p=people.find(x=>x.name.toLowerCase()===who.trim().toLowerCase());const text=`${mode==='transfer'?`Could you take over “${task.title}”?`:mode==='action'?`Could you do this: “${task.title}”?`:`For your info: “${task.title}”`} ${link}`;
    return <div className="btn-row" style={{marginTop:0}}>
     {p?.email&&<a className="btn coral sm" href={mailtoFor({to:p.email,subject:`Load Bear: ${task.title}`,body:text})}>Email it to {p.name}</a>}
     {p?.phone&&<a className={`btn ${p.email?'ghost':'coral'} sm`} href={smsFor({to:p.phone,body:text})}>Text it to {p.name}</a>}
     <button type="button" className={`btn ${p?.email||p?.phone?'ghost':'coral'} sm`} onClick={sendLink}>{p?.email||p?.phone?'Other ways':'Send the link'}</button>
    </div>;})()}
   <p className="tiny muted" style={{wordBreak:'break-all'}}>{link}</p>
  </div>:<div style={{display:'grid',gap:12}}>
   {people.length>0&&<div className="chips" role="group" aria-label="Your household" style={{gap:6}}>{people.map(p=><button type="button" key={p.id} className="chip" aria-pressed={who.trim().toLowerCase()===p.name.toLowerCase()} onClick={()=>setWho(p.name)}>{p.name}{p.joined?' ✓':''}</button>)}</div>}
   <label className="ce-field">{people.length?'Or someone else':'Who'}<input value={who} onChange={e=>setWho(e.target.value)} placeholder="James" maxLength={60}/></label>
   <div className="menu-list" role="radiogroup" aria-label="How">
    {([['info','Share information','They can see it. It stays yours.'],['action','Ask them to do it','They do this part. You keep the bigger picture.'],['transfer','Hand it over','It becomes theirs once they accept.']] as const).map(([k,l,d])=>
     <button type="button" key={k} role="radio" aria-checked={mode===k} className={mode===k?'on':''} onClick={()=>setMode(k)}><strong>{l}</strong><span className="tiny muted" style={{display:'block'}}>{d}</span></button>)}
   </div>
   <label className="ce-field">Note (optional)<input value={note} onChange={e=>setNote(e.target.value)} maxLength={500}/></label>
   <button type="button" className="btn coral sm" disabled={!who.trim()||busy} onClick={share}>{busy?'Making the link…':'Make a link to send'}</button>
   <Link href="/bear/me/household" className="tiny link-btn">Edit your household</Link>
  </div>)}
  {err&&<p className="note coral" role="alert" style={{marginTop:10}}>{err}</p>}
 </Sheet>;
}

// ---------- The board ----------
export interface RowActions{complete(t:BoardTask):void;rename(t:BoardTask,title:string):void;move(t:BoardTask,listId:string|null,index?:number):void;ignore(t:BoardTask):void;remove(t:BoardTask):void;dragStart(e:React.PointerEvent,t:BoardTask):void;refresh():void;say:Say}

// onMove: a screen that shows tasks grouped some other way (Bear Brain's categories) moves its copy at the same moment.
export function useBoardActions(board:BoardView|null,setBoard:(f:(b:BoardView|null)=>BoardView|null)=>void,reload:()=>Promise<unknown>,say:Say,onMove?:(t:BoardTask,listId:string|null,index?:number)=>void){
 const pending=useRef(new Map<string,ReturnType<typeof setTimeout>>());
 const [drag,setDrag]=useState<{id:string;y:number;x:number}|null>(null);
 const local=useCallback((f:(t:BoardTask[])=>BoardTask[])=>setBoard(b=>b?{...b,inbox:f(b.inbox),byList:Object.fromEntries(Object.entries(b.byList).map(([k,v])=>[k,f(v)]))}:b),[setBoard]);
 const fail=useCallback((e:unknown)=>{say((e as Error).message||'That didn’t save. Nothing was lost.');reload();},[say,reload]);
 // A delete waits a few seconds so it can be undone. If the app closes in the meantime it is still carried out.
 useEffect(()=>{const flush=()=>{for(const [id,t] of pending.current){clearTimeout(t);fetch(`/api/bear/tasks/${id}/drop`,{method:'POST',credentials:'same-origin',keepalive:true,headers:{'Content-Type':'application/json'},body:'{}'}).catch(()=>{});}pending.current.clear();};window.addEventListener('pagehide',flush);return()=>window.removeEventListener('pagehide',flush);},[]);
 const actions:RowActions={
  say,refresh:()=>{reload();},
  complete(t){local(a=>a.filter(x=>x.id!==t.id));setBoard(b=>b?{...b,doneToday:[{id:t.id,title:t.title},...b.doneToday]}:b);
   apiSend<{archived?:{id:string;title:string}[];next?:{backOn?:string|null}|null}>(`/api/bear/tasks/${t.id}/complete`,{method:null}).then(r=>{const undo=()=>apiSend(`/api/bear/tasks/${t.id}/reopen`,{}).then(()=>reload()).catch(fail);
    // The last job on a list: the list is finished and puts itself away. Undo brings back the job and the list.
    const gone=r.archived||[];
    // A routine: her list stays clear, and she's told when it's back (lib/bear/rhythm/rest.ts).
    const back=r.next?.backOn?` Off your list until ${formatAU(r.next.backOn,'weekday').slice(0,3)} ${formatAU(r.next.backOn,'short')}.`:'';
    if(!gone.length){say(`Done: ${t.title}.${back}`,undo);if(r.next)reload();return;}
    say(gone.length===1?`${gone[0].title} is all done, so Bear has archived it.`:`${gone.map(g=>g.title).join(' and ')} are all done, so Bear has archived them.`,undo);reload();}).catch(fail);},
  rename(t,title){local(a=>a.map(x=>x.id===t.id?{...x,title}:x));apiSend(`/api/bear/tasks/${t.id}`,{title},'PATCH').catch(fail);},
  move(t,listId,index){
   onMove?.(t,listId,index);
   setBoard(b=>{if(!b)return b;const strip=(a:BoardTask[])=>a.filter(x=>x.id!==t.id);const moved={...t,listId,suggestion:listId?null:t.suggestion};
    const inbox=strip(b.inbox);const byList=Object.fromEntries(Object.entries(b.byList).map(([k,v])=>[k,strip(v)]));
    const target=listId?(byList[listId]??=[]):inbox;target.splice(index??target.length,0,moved);return {...b,inbox,byList};});
   // Shown straight away; if the server says no, the screen reloads to what's really saved and she's told.
   if(listId!==t.listId){const l=board?.lists.find(x=>x.id===listId);say(l?`Moved to ${l.icon} ${l.title}`:'Back in My Brain Dump',()=>actions.move({...t,listId},t.listId));}
   apiSend(`/api/bear/board/tasks/${t.id}/move`,{listId,...(index!==undefined?{index}:{})}).catch(fail);},
  ignore(t){local(a=>a.map(x=>x.id===t.id?{...x,suggestion:null}:x));apiSend(`/api/bear/board/tasks/${t.id}/ignore`,{}).catch(fail);},
  remove(t){local(a=>a.filter(x=>x.id!==t.id));
   const timer=setTimeout(()=>{pending.current.delete(t.id);apiSend(`/api/bear/tasks/${t.id}/drop`,{}).catch(fail);},6000);pending.current.set(t.id,timer);
   say(`Deleted: ${t.title}`,()=>{const p=pending.current.get(t.id);if(p){clearTimeout(p);pending.current.delete(t.id);}reload();});},
  dragStart(e,t){
   e.preventDefault();const el=e.currentTarget as HTMLElement;el.setPointerCapture?.(e.pointerId);setDrag({id:t.id,x:e.clientX,y:e.clientY});
   const row=el.closest('.b-row') as HTMLElement|null;const startY=e.clientY;
   const over=(x:number,y:number)=>{document.querySelectorAll('.drop-on').forEach(n=>n.classList.remove('drop-on'));if(row)row.style.visibility='hidden';const hit=document.elementFromPoint(x,y) as HTMLElement|null;if(row)row.style.visibility='';return hit;};
   const move=(ev:PointerEvent)=>{if(row)row.style.transform=`translateY(${ev.clientY-startY}px)`;const hit=over(ev.clientX,ev.clientY);(hit?.closest('[data-row]')||hit?.closest('[data-drop]'))?.classList.add('drop-on');};
   const up=(ev:PointerEvent)=>{
    window.removeEventListener('pointermove',move);window.removeEventListener('pointerup',up);window.removeEventListener('pointercancel',up);
    if(row)row.style.transform='';const hit=over(ev.clientX,ev.clientY);document.querySelectorAll('.drop-on').forEach(n=>n.classList.remove('drop-on'));setDrag(null);
    const r=hit?.closest('[data-row]') as HTMLElement|null;const d=hit?.closest('[data-drop]') as HTMLElement|null;
    if(r&&r.dataset.row!==t.id){const l=r.dataset.list==='inbox'?null:r.dataset.list!;actions.move(t,l,Number(r.dataset.index));}
    else if(!r&&d){const l=d.dataset.drop==='inbox'?null:d.dataset.drop!;if(l!==t.listId)actions.move(t,l);}
   };
   window.addEventListener('pointermove',move);window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
  },
 };
 return {actions,dragging:drag?.id||null};
}

export function AddRow({listId,onAdded,say}:{listId:string|null;onAdded:()=>void;say:Say}){
 const [v,setV]=useState('');const [busy,setBusy]=useState(false);
 async function add(){const t=v.trim();if(!t)return;setBusy(true);try{await apiSend('/api/bear/board/add',{title:t,listId});setV('');onAdded();}catch(e){say((e as Error).message);}finally{setBusy(false);}}
 return <li className="b-row add"><span className="b-plus" aria-hidden="true">+</span><input value={v} onChange={e=>setV(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')add();}} placeholder="Add one" aria-label="Add one" maxLength={120} disabled={busy}/>{v.trim()&&<button type="button" className="link-btn" onClick={add} disabled={busy}>Add</button>}</li>;
}

// ---------- "I've got a moment" ----------
interface Pick{taskId:string;title:string;minutes:number;why:string|null}
export function MomentPicker({onDone,open,onToggle}:{onDone:(id:string,title:string)=>void;open:boolean;onToggle:()=>void}){
 const [res,setRes]=useState<{minutes:number;picks:Pick[];heldBack:string|null}|null>(null);const [busy,setBusy]=useState<number|null>(null);
 async function ask(m:number){setBusy(m);try{setRes(await apiSend('/api/bear/board/moment',{minutes:m}));}catch{setRes({minutes:m,picks:[],heldBack:null});}finally{setBusy(null);}}
 return <section className="moment home-card" aria-label="When I have a moment">
  <button type="button" className="home-card-head" aria-expanded={open} onClick={onToggle}>
   <span className="home-card-icon moment-icon" aria-hidden="true"><svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="13.5" r="7.5"/><path d="M12 13.5V9.5M10 2.5h4M12 2.5V6M18.5 6.5l1.5-1.5"/></svg></span>
   <span className="home-card-text"><strong>Lighten Load</strong><span>Find something you can tackle now</span></span>
   <span className={`home-chev${open?' up':''}`} aria-hidden="true"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M6 9l6 6 6-6"/></svg></span>
  </button>
  {open&&<div className="moment-row">
   <div className="chips" style={{gap:6}}>{[[5,'5 min'],[10,'10 min'],[20,'20 min'],[60,'Some time']].map(([m,l])=><button key={m} type="button" className="chip" aria-pressed={res?.minutes===m} disabled={busy!==null} onClick={()=>ask(m as number)}>{l}</button>)}</div></div>}
  {open&&res&&<div className="moment-out" aria-live="polite">
   {res.picks.length?<><p className="small">{res.minutes>=60?'Here’s what you could tackle':`You’ve got ${res.minutes} minutes. Here ${res.picks.length===1?'is one thing':`are ${res.picks.length===2?'two':'three'} things`} you could tackle`}. Only if you feel like it.</p>
    <ul className="b-list">{res.picks.map(p=><li key={p.taskId} className="b-row"><button type="button" className="b-check" role="checkbox" aria-checked={false} aria-label={`Done: ${p.title}`} onClick={()=>{onDone(p.taskId,p.title);setRes(r=>r?{...r,picks:r.picks.filter(x=>x.taskId!==p.taskId)}:r);}}><span/></button><div className="b-main"><Link href={`/bear/help/${p.taskId}`} className="b-title">{p.title}</Link><div className="b-meta"><span>about {p.minutes} min</span>{p.why&&<span className="b-tag">{p.why}</span>}</div></div></li>)}</ul>
    <Link href={`/bear/brain/${res.picks[0].taskId}?give=1`} className="btn ghost sm" style={{marginTop:8}}>Help me with the first one</Link></>
   :<p className="small">Nothing on your lists fits {res.minutes>=60?'right now':`${res.minutes} minutes`} and can be done right now. That’s fine.</p>}
   {res.heldBack&&<p className="tiny muted" style={{marginTop:6}}>{res.heldBack}</p>}
  </div>}
 </section>;
}

// ---------- "Bear sorts, you check" ----------
// Bear puts its guesses into lists in one go, grouped so she can glance over them. Untick anything wrong: it stays in
// My Brain Dump and Bear stops suggesting it. Nothing moves until she says "Looks right", and Undo puts it all back.
export function BearSortSheet({board,onClose,onSorted}:{board:BoardView;onClose:()=>void;onSorted:(r:{moved:{taskId:string;listId:string;suggestion:BoardTask['suggestion']}[];skipped:{taskId:string;suggestion:BoardTask['suggestion']}[]})=>void}){
 const guessed=board.inbox.filter(t=>t.suggestion&&board.lists.some(l=>l.id===t.suggestion!.listId));const unsure=board.inbox.filter(t=>!guessed.includes(t));
 const [keep,setKeep]=useState<Record<string,boolean>>(()=>Object.fromEntries(guessed.map(t=>[t.id,true])));
 const [busy,setBusy]=useState(false);const [err,setErr]=useState<string|null>(null);
 const yes=guessed.filter(t=>keep[t.id]).length;
 async function go(){setBusy(true);setErr(null);
  try{const r=await apiSend<{moved:{taskId:string;listId:string;suggestion:BoardTask['suggestion']}[];skipped:{taskId:string;suggestion:BoardTask['suggestion']}[]}>('/api/bear/board/sort',{moves:guessed.filter(t=>keep[t.id]).map(t=>({taskId:t.id,listId:t.suggestion!.listId})),skip:guessed.filter(t=>!keep[t.id]).map(t=>t.id)});onSorted(r);}
  catch(e){setErr((e as Error).message);setBusy(false);}}
 return <Sheet label="Bear sorted these" onClose={onClose}>
  <h2 style={{fontSize:20}}>{guessed.length?`Bear sorted ${guessed.length} of ${board.inbox.length}`:'Bear isn’t sure about these'}</h2>
  {guessed.length>0&&<p className="small muted" style={{marginTop:4}}>Untick anything that’s wrong. It stays in My Brain Dump.</p>}
  <div className="sort-groups">
   {board.lists.map(l=>{const items=guessed.filter(t=>t.suggestion!.listId===l.id);if(!items.length)return null;
    return <div key={l.id} className="sort-group"><p className="sort-list"><span aria-hidden="true">{l.icon}</span> {l.title}</p>
     <ul className="b-list">{items.map(t=><li key={t.id} className="b-row sort-row"><button type="button" className={`b-check${keep[t.id]?' on':''}`} role="checkbox" aria-checked={!!keep[t.id]} aria-label={`${t.title}: put in ${l.title}`} onClick={()=>setKeep(k=>({...k,[t.id]:!k[t.id]}))}><span/></button>
      <div className="b-main"><span className="b-title" style={keep[t.id]?undefined:{color:'var(--ink-3)'}}>{t.title}</span>{t.suggestion!.by==='learned'&&<span className="tiny muted">Where you usually put these</span>}</div></li>)}</ul></div>;})}
  </div>
  {unsure.length>0&&<p className="small muted sort-unsure">Not sure: {unsure.map(t=>t.title).join(', ')}. {unsure.length===1?'It stays':'They stay'} in My Brain Dump.</p>}
  {err&&<p className="note coral" role="alert" style={{marginTop:10}}>{err}</p>}
  <div className="btn-row" style={{marginTop:16}}>
   {guessed.length>0&&<button type="button" className="btn coral" disabled={busy} onClick={go}>{busy?'Sorting…':yes===guessed.length?'Looks right':yes?`Sort these ${yes}`:'Leave them all'}</button>}
   <button type="button" className="btn ghost" onClick={onClose} disabled={busy}>Not now</button>
  </div>
 </Sheet>;
}
