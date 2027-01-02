'use client';
import {checkNativeSpeech,hasNativeSpeech,nativeListen,speechRefusal} from '@/lib/bear/native-speech';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
import Link from 'next/link';
import {apiForm,apiGet,apiSend,type ApiError} from '@/lib/bear/client';
import {shrinkAll,UPLOAD_BUDGET} from '@/lib/bear/client-image';
import {buildTriageRequest} from '@/lib/bear/inputProcessor';
import {looksLikeEmail,type FamilyMember} from '@/lib/bear/services/triage-core';
import {TriageCards,TriageProgress,type TriageView} from './triage-cards';
import {CalendarButton,CardEditor} from './card-controls';
import {RoutedNote,type RoutedView} from './routed-note';
import {areaKeys,type AreaKey} from '@/lib/bear/domain/types';
import {formatAU} from '@/lib/bear/domain/dates';
import {chatterReply,replyKind} from '@/lib/bear/services/sorter';

// Tell Bear once. One message (typed or spoken) comes back sorted: each thing with a clear title, its area, a traffic light and
// a timeframe, grouped by how soon it matters. One tap confirms the lot; one sentence or one tap changes a single thing.
type Recognition={lang:string;continuous:boolean;interimResults:boolean;start():void;stop():void;onresult:((e:{resultIndex:number;results:ArrayLike<ArrayLike<{transcript:string}>&{isFinal:boolean}>})=>void)|null;onend:(()=>void)|null;onerror:((e:{error:string})=>void)|null};
const recognitionCtor=():(new()=>Recognition)|null=>{if(typeof window==='undefined')return null;const w=window as unknown as {SpeechRecognition?:new()=>Recognition;webkitSpeechRecognition?:new()=>Recognition};return w.SpeechRecognition||w.webkitSpeechRecognition||null;};
type Light='red'|'amber'|'green';
export interface Item{linkedFrom?:string|null;taskId:string|null;title:string;domain:AreaKey;light:Light;reason:string;when:string;deadline?:string|null;removed?:boolean;nextAction:string|null;already:boolean;check:string|null;error:string|null}
export interface Found{question:string;answer:string;subject:string;date:string|null;dateLabel:string|null;sources:{title:string;url:string}[];remindedAs?:Item|null}
type Result={ask?:{captureId:string;guess:string;question:string};say?:string;page?:{events:number;undated:number};found?:Found[];chat?:'closing'|'more';capture?:{id:string};extraction?:{kind?:string};sorted?:Item[];auto?:{taskId:string;title:string}|null;dump?:{captureId:string}|null;confirmed?:{taskId:string;title:string}|null;info?:{captureId:string;receipt:boolean}|null;unclear?:boolean};
type Other={kind:'ask';captureId:string;guess:string;question:string;answered?:boolean}|{kind:'say';text:string}|{kind:'closing'}|{kind:'more'}|{kind:'done';taskId:string;title:string}|{kind:'info';captureId:string}|{kind:'unclear'}|{kind:'check';href:string;label:string};
const areaLabel:Record<AreaKey,string>={work:'Work',family:'Family',home:'Home',money:'Money',health:'Health',me:'Me'};
const groups:{light:Light;dot:string;label:string}[]=[{light:'red',dot:'🔴',label:'Urgent'},{light:'amber',dot:'🟠',label:'Coming up'},{light:'green',dot:'🟢',label:'Can wait'}];
const noSub=()=>()=>{};
const MAX_PICTURES=20,TRIAGE_BATCH=5;
// One faded line for an exchange that is dealt with.
function doneLine(t:{said:string;items:{removed?:boolean}[];triage?:{cards:unknown[]}|null;found:unknown[];reply?:string;other:{kind:string}|null;file?:boolean}){
 const n=t.items.filter(i=>!i.removed).length+(t.triage?.cards.length||0);
 const said=t.said.length>48?t.said.slice(0,48)+'…':t.said;
 if(n)return `${said} · ${n===1?'1 thing':`${n} things`} sorted`;
 if(t.found.length)return `${said} · looked up`;
 return said;
}
const openPicker=()=>{(document.getElementById('qc-file') as HTMLInputElement|null)?.click();};
// Where the person can go once they have finished telling Bear things.
const places=[{href:'/bear/home',label:'Home'},{href:'/bear/shared',label:'Shared'},{href:'/bear/helps',label:'Bear Helps'},{href:'/bear/me',label:'Settings'}];
const MicIcon=()=><svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 3a3 3 0 0 0-3 3v6a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/></svg>;

type Turn={id:number;said:string;busy:boolean;batch?:string|null;reply?:string;done?:boolean;triage?:TriageView|null;triaging?:boolean;file?:boolean;page?:{events:number;undated:number}|null;items:Item[];found:Found[];other:Other|null;confirmed:boolean;note:string|null;ready?:string[]|null;routed?:RoutedView|null;agent?:AgentReply|null};
type AgentReply={taskId:string|null;action:{label:string;href:string}|null;question:{taskId:string;id:string;text:string}|null};
let turnSeq=0;
const blank=(said:string):Turn=>({id:++turnSeq,said,busy:true,items:[],found:[],other:null,confirmed:false,note:null});

// What Bear says when the answer is not a sorted list or a finding.
const otherFor=(r:Result):Other|null=>r.ask?{kind:'ask',...r.ask}:r.say?{kind:'say',text:r.say}:r.chat?{kind:r.chat}:r.sorted?.length||r.found?.length?null:r.confirmed?{kind:'done',taskId:r.confirmed.taskId,title:r.confirmed.title}:r.info?{kind:'info',captureId:r.info.captureId}:r.unclear?{kind:'unclear'}
    :r.dump?{kind:'check',href:`/bear/sort/${r.dump.captureId}`,label:'That’s a few things. Line them up'}:r.auto?{kind:'done',taskId:r.auto.taskId,title:r.auto.title}
    :r.capture?{kind:'check',href:`/bear/verify/${r.capture.id}`,label:r.extraction?.kind==='bill'?'That looks like a bill. Check what I read':'Check what I read'}:{kind:'unclear'};

// A conversation: what you said and what Bear did with it stay on screen, newest at the bottom, with the box docked under it.
export function QuickCapture({onChanged,hero,links,initial}:{onChanged:()=>void;hero?:(started:boolean)=>React.ReactNode;links?:(attach:()=>void)=>React.ReactNode;initial?:string}){
 const [text,setText]=useState(initial||'');const [turns,setTurns]=useState<Turn[]>([]);const [error,setError]=useState<string|null>(null);const [changing,setChanging]=useState<number|null>(null);const [hint,setHint]=useState(false);
 const [listening,setListening]=useState(false);const webVoice=useSyncExternalStore(noSub,()=>!!recognitionCtor(),()=>false);const [nativeVoice,setNativeVoice]=useState(false);useEffect(()=>{void checkNativeSpeech().then(setNativeVoice);},[]);const voice=webVoice||nativeVoice;const usedVoice=useRef(false);const rec=useRef<Recognition|null>(null);const end=useRef<HTMLSpanElement>(null);
 useEffect(()=>()=>{try{rec.current?.stop();}catch{/* already stopped */}},[]);
 // Keep the newest thing in view, the way a chat does.
 useEffect(()=>{if(turns.length)end.current?.scrollIntoView({block:'end',behavior:'smooth'});},[turns,changing]);
 const stopNative=useRef<(()=>void)|null>(null);
 function listen(){
  if(listening){if(stopNative.current){stopNative.current();return;}try{rec.current?.stop();}catch{/* already stopped */}return;}
  // The iPhone app listens itself.
  if(hasNativeSpeech()){
   const before=text.trim()?text.trimEnd()+' ':'';
   const n=nativeListen(said=>setText(before+said.trim()));stopNative.current=n.stop;setError(null);setListening(true);
   n.done.then(h=>{if(h.text){usedVoice.current=true;setText(before+h.text.trim());}}).catch(e=>setError(speechRefusal(e))).finally(()=>{stopNative.current=null;setListening(false);});
   return;
  }
  const C=recognitionCtor();if(!C)return;const r=new C();r.lang='en-AU';r.continuous=true;r.interimResults=false;
  r.onresult=e=>{let add='';for(let i=e.resultIndex;i<e.results.length;i++)if(e.results[i].isFinal)add+=e.results[i][0].transcript;if(add){usedVoice.current=true;setText(t=>(t?t.trimEnd()+' ':'')+add.trim());}};
  r.onend=()=>setListening(false);r.onerror=e=>{setListening(false);if(e.error==='not-allowed')setError('The microphone is blocked. Allow it in your browser settings, or type instead.');};
  rec.current=r;setError(null);try{r.start();setListening(true);}catch{setListening(false);}
 }
 const busy=turns.some(t=>t.busy);
 const [open,setOpen]=useState<Set<number>>(()=>new Set());
 // After "Looks good", the list shows its confirmation for a moment, then folds away.
 const fold=(id:number)=>{setOpen(s=>{const n=new Set(s);n.delete(id);return n;});setTimeout(()=>patch(id,t=>({...t,done:true})),1600);};
 // The recent conversation, as the AI needs it: what the person said, and what Bear said and did in reply.
 const history=()=>turns.filter(t=>!t.busy).slice(-10).flatMap(t=>{
  const bear=[t.reply,t.triage?.summary,...(t.triage?.cards||[]).map(c=>`Added: ${c.card_headline} (${c.area}, ${c.when})`),...t.items.map(i=>`${i.already?'Already on the list':'Added'}: ${i.title} (${areaLabel[i.domain]}, ${i.when})`),...t.found.map(f=>f.answer),
   t.other?.kind==='say'?t.other.text:t.other?.kind==='ask'?t.other.question:t.other?.kind==='closing'?'All sorted. I’m here whenever you need me.':''].filter(Boolean).join('\n');
  return [{role:'user' as const,content:t.file?`(gave Bear a picture: ${t.said})`:t.said.slice(0,3500)},...(bear?[{role:'assistant' as const,content:bear.slice(0,3500)}]:[])];
 });
 const [aiChat,setAiChat]=useState<boolean|null>(null);const aiTrouble=useRef<string|null>(null);
 const pendingAsk=()=>{const last=turns[turns.length-1];const o=last?.other;return o?.kind==='ask'&&!o.answered?{turnId:last.id,captureId:o.captureId,guess:o.guess}:null;};
 const patch=(id:number,fn:(t:Turn)=>Turn)=>setTurns(list=>list.map(t=>t.id===id?fn(t):t));
 // Several new things: ask which of them Bear can get ready itself, so the reply can say so (once per turn).
 const askedReady=useRef(new Set<number>());
 useEffect(()=>{for(const t of turns){if(t.busy||askedReady.current.has(t.id))continue;const ids=t.items.filter(i=>i.taskId&&!i.already&&!i.removed).map(i=>i.taskId!);
  if(ids.length<2)continue;askedReady.current.add(t.id);
  apiSend<{ready:string[]}>('/api/bear/rre/ready',{taskIds:ids}).then(r=>setTurns(l=>l.map(x=>x.id===t.id?{...x,ready:r.ready}:x))).catch(()=>{/* the line is optional */});}},[turns]);
 const idsOf=(t:Turn)=>t.items.map(i=>i.taskId).filter((x):x is string=>!!x);
 const swap=(id:number,next:Item)=>patch(id,t=>({...t,items:t.items.map(x=>x.taskId===next.taskId?{...next,already:x.already}:x)}));
 // Pictures she picked wait in the dock with a preview until she sends, so she can add a note first. Nothing is read on picking.
 const [staged,setStaged]=useState<{file:File;url:string|null}[]>([]);
 const stagedRef=useRef(staged);useEffect(()=>{stagedRef.current=staged;},[staged]);
 useEffect(()=>()=>{for(const x of stagedRef.current)if(x.url)URL.revokeObjectURL(x.url);},[]);
 function stage(files:File[]){setStaged(l=>[...l,...files.map(file=>({file,url:file.type.startsWith('image/')?URL.createObjectURL(file):null}))]);setError(null);setTimeout(()=>document.getElementById('qc-text')?.focus(),0);}
 function unstage(i:number){setStaged(l=>{const x=l[i];if(x?.url)URL.revokeObjectURL(x.url);return l.filter((_,j)=>j!==i);});}
 async function send(){
  if(staged.length&&!busy){const note=text.trim()||null;const files=staged.map(x=>x.file);for(const x of staged)if(x.url)URL.revokeObjectURL(x.url);setStaged([]);setText('');try{rec.current?.stop();}catch{/* not listening */}usedVoice.current=false;void upload(files,note);return;}
  const body=text.trim();if(!body||busy)return;try{rec.current?.stop();}catch{/* not listening */}
  setError(null);setHint(false);setText('');const viaVoice=usedVoice.current;usedVoice.current=false;
  // Bear asked its one question about a picture: this message is the answer, and it becomes the task.
  const asking=pendingAsk();
  if(asking&&changing===null){
   const turn=blank(body);setTurns(l=>[...l.map(x=>x.id===asking.turnId&&x.other?.kind==='ask'?{...x,other:{...x.other,answered:true}}:x),turn]);
   try{const r=await apiSend<Result>(`/api/bear/captures/${asking.captureId}/answer`,{text:body,...(asking.guess?{guess:asking.guess}:{})});
    patch(turn.id,t=>({...t,busy:false,items:r.sorted||[],other:r.sorted?.length?null:otherFor(r)}));onChanged();}
   catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id).map(x=>x.id===asking.turnId&&x.other?.kind==='ask'?{...x,other:{...x.other,answered:false}}:x));setText(body);setError((e as ApiError).message||'That didn’t save. Try again.');}
   return;
  }
  // "Change something": the next thing said is a correction to that turn, not a new to-do.
  const target=changing!==null?turns.find(t=>t.id===changing):null;
  if(target&&idsOf(target).length){
   const turn=blank(body);setTurns(l=>[...l,turn]);
   try{const r=await apiSend<{changed:Item|null}>('/api/bear/sort',{taskIds:idsOf(target),text:body},'PATCH');
    if(r.changed){swap(target.id,r.changed);setChanging(null);onChanged();
     patch(turn.id,t=>({...t,busy:false,other:{kind:'say',text:`Done. “${r.changed!.title}” is now ${groups.find(g=>g.light===r.changed!.light)!.label.toLowerCase()}, under ${areaLabel[r.changed!.domain]}${r.changed!.when&&r.changed!.when!=='No date'?`, ${r.changed!.when.charAt(0).toLowerCase()+r.changed!.when.slice(1)}`:''}.`}}));}
    else patch(turn.id,t=>({...t,busy:false,other:{kind:'say',text:'I wasn’t sure which one you meant. Tap it in the list above instead.'}}));
   }catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id));setText(body);setError((e as ApiError).message||'That didn’t save. Try again.');}
   return;
  }
  setChanging(null);const turn=blank(body);const past=history();setTurns(l=>[...l,turn]);
  // A pasted or forwarded email, or a long notice: read in full by triage, not chatted about.
  if((looksLikeEmail(body)||body.length>700)&&!/^\s*https?:\/\/\S+\s*$/.test(body)){
   try{if(await runTriage(turn.id,{text:body}))return;}catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id));setText(body);setError((e as ApiError).message||'Bear could not read that. Try again.');return;}
  }
  // Mama Bear's chat: the AI decides whether this is a chat, a question, a link or things to do.
  if(aiChat!==false){
   try{const recent=turns.flatMap(t=>t.items.map(i=>i.taskId)).filter((x):x is string=>!!x).slice(-60);
    const r=await apiSend<{reply?:string;sorted?:Item[];changed?:Item[];fallback?:boolean;reason?:string;code?:string;routed?:RoutedView;agent?:AgentReply}>('/api/bear/chat',{text:body,history:past,recent});
    if(!r.fallback){for(const c of r.changed||[])setTurns(l=>l.map(x=>x.items.some(i=>i.taskId===c.taskId)?{...x,items:x.items.map(i=>i.taskId===c.taskId?{...c,already:i.already}:i)}:x));
     patch(turn.id,t=>({...t,busy:false,reply:r.reply||'',items:r.sorted||[],confirmed:true,routed:r.routed||null,agent:r.agent||null}));if(r.agent)onChanged();if(r.changed?.length)onChanged();if(r.sorted?.length)onChanged();setAiChat(true);return;}
    // Only a missing AI stops the app asking again; a one-off failure or the daily limit is tried afresh next message.
    if(r.reason==='off')setAiChat(false);
    aiTrouble.current=r.reason==='error'?`code ${r.code||'?'}`:null;
   }catch{/* the app's own reading takes it below */}
  }
  // Without the AI: the app's own reading. Chatter, frustration and questions about the app are answered, never filed.
  const answering=!!turns.filter(t=>t.id!==turn.id).at(-1)?.agent?.question;   // Bear's last message asked something
  const chat=answering?null:replyKind(body);
  if(chat){patch(turn.id,t=>({...t,busy:false,other:{kind:chat}}));return;}
  const talk=answering?null:chatterReply(body);if(talk){patch(turn.id,t=>({...t,busy:false,other:{kind:'say',text:talk+(aiTrouble.current?` (Bear’s thinking had a problem: ${aiTrouble.current})`:'')}}));return;}
  try{
   const r=await apiSend<Result>('/api/bear/captures',{method:viaVoice?'voice':'text',text:body});
   const other=otherFor(r);
   patch(turn.id,t=>({...t,busy:false,items:r.sorted||[],found:r.found||[],other,page:r.page||null,routed:(r as {routed?:RoutedView}).routed||null,confirmed:!!(r as {routed?:RoutedView}).routed||t.confirmed,agent:(r as {agent?:AgentReply}).agent||null}));onChanged();
  }catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id));setText(body);setError((e as ApiError).message||'Bear could not take that. Try again.');}
 }
 // Triage: photos, PDFs and pasted emails go to Claude's vision in one pass, anchored to today and the family.
 const family=useRef<FamilyMember[]|null>(null);
 async function familyProfile(){if(family.current)return family.current;try{const r=await apiGet<{profile:{family?:FamilyMember[]}}>('/api/bear/profile');family.current=r.profile.family||[];}catch{family.current=[];}return family.current;}
 // Returns false when triage is not available (no AI key), so the caller uses the app's older reading.
 // Up to 20 pictures are read 5 at a time (the server takes about 4.5 MB per request, and 5 keeps each picture sharp enough to
 // read small print). Each batch is told what the earlier ones already found, so a notice that runs over several screenshots
 // is not listed twice. Cards appear as each batch finishes.
 async function runTriage(turnId:number,input:{files?:File[];text?:string;note?:string|null}):Promise<boolean>{
  const files=input.files||[];const batches:File[][]=[];for(let i=0;i<files.length;i+=TRIAGE_BATCH)batches.push(files.slice(i,i+TRIAGE_BATCH));if(!batches.length)batches.push([]);
  const acc:{view:TriageView|null}={view:null};const leftovers:string[]=[];
  for(let i=0;i<batches.length;i++){
   const from=i*TRIAGE_BATCH+1,to=Math.min(files.length,(i+1)*TRIAGE_BATCH);
   patch(turnId,t=>({...t,triaging:true,batch:batches.length>1?`Reading pictures ${from}–${to} of ${files.length}…`:null}));
   const context=acc.view?.cards.length?`Earlier pictures in this same set have already been read. Already listed: ${acc.view.cards.map(c=>c.card_headline).join('; ')}. List only new things; leave out anything already listed.`:'';
   try{
    const req=await buildTriageRequest({files:batches[i],text:[i===0?input.text||'':'',context].filter(Boolean).join('\n\n')||undefined,note:input.note},await familyProfile());
    // The reading service can be busy for a moment when batches come one after another: wait and try the batch again
    // (twice at most) rather than stopping part-way.
    let r:TriageView&{code?:string}|null=null;
    for(let attempt=0;;attempt++){
     try{r=await apiSend<TriageView&{code?:string}>('/api/bear/triage',req);break;}
     catch(e){const s=(e as ApiError).status;if(attempt>=2||!(s===0||s===429||s===502||s===503||s===504))throw e;
      patch(turnId,t=>({...t,batch:`The reading service is busy. Trying pictures ${from}–${to} again in a moment…`}));await new Promise(res=>setTimeout(res,attempt===0?12000:25000));
      patch(turnId,t=>({...t,batch:batches.length>1?`Reading pictures ${from}–${to} of ${files.length}…`:null}));}
    }
    if(!r)throw new Error('Bear could not read those pictures.');
    leftovers.push(...((r as {unplaced?:string[]}).unplaced||[]));
    if(r.code==='missing_key'){if(i===0){patch(turnId,t=>({...t,triaging:false,batch:null}));return false;}break;}
    const prev=acc.view;const seen=new Set<string>((prev?.cards||[]).map(c=>c.taskId).filter((x):x is string=>!!x));
    const bid=(r as {batchId?:string|null}).batchId;acc.view=prev?{reasoning:[prev.reasoning,r.reasoning].filter(Boolean).join(`\n\n— pictures ${from}–${to} —\n`),summary:prev.summary||r.summary,cards:[...prev.cards,...r.cards.filter(c=>!c.taskId||!seen.has(c.taskId))],batchIds:[...(prev.batchIds||[]),...(bid?[bid]:[])]}:{reasoning:r.reasoning,summary:r.summary,cards:r.cards,batchIds:bid?[bid]:[]};
    const view=acc.view;patch(turnId,t=>({...t,triage:view,busy:i<batches.length-1}));if(r.cards.length)onChanged();
   }catch(e){
    const err=e as ApiError;if(i===0&&err.body?.code==='missing_key'){patch(turnId,t=>({...t,triaging:false,batch:null}));return false;}
    if(!acc.view)throw e;
    const msg=`I read pictures 1–${from-1}. The rest didn’t go through (${err.message||'a problem reading them'}). Send those again.`;
    patch(turnId,t=>({...t,busy:false,triaging:false,batch:null,other:{kind:'say',text:msg}}));return true;
   }
  }
  // Lines Bear read but had no time left to file go through the ordinary typed route, and are named here.
  if(leftovers.length){
   try{const d=await apiSend<{added:{title:string}[];already:{title:string}[]}>('/api/bear/board/dump',{text:leftovers.join('\n'),via:'text'});const all=[...d.added,...d.already].map(x=>x.title);
    patch(turnId,t=>({...t,other:{kind:'say',text:`I also filed ${all.length===1?'one more thing':`${all.length} more things`} from that page: ${all.join('; ')}.`}}));onChanged();}
   catch{patch(turnId,t=>({...t,other:{kind:'say',text:`I read these but couldn’t file them yet. Type or paste them in: ${leftovers.join('; ')}.`}}));}
  }
  patch(turnId,t=>({...t,busy:false,triaging:false,batch:null}));return true;
 }

 // A photo, screenshot or PDF given in the chat: Bear reads the page and answers here, the same as for words.
 async function upload(files:File[],note:string|null=null){
  if(busy||!files.length)return;setError(null);setHint(false);setChanging(null);const list=files.slice(0,MAX_PICTURES);if(files.length>MAX_PICTURES)setError(`I’ll read the first ${MAX_PICTURES}. Send the rest after.`);
  const turn={...blank([list.length>1?`${list.length} pictures`:list[0].name||'A photo',note].filter(Boolean).join(': ')),file:true};setTurns(l=>[...l,turn]);
  try{if(await runTriage(turn.id,{files:list,note}))return;}catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id));setError((e as ApiError).message||'Bear could not read that. Try again.');return;}
  try{
   const ready=await shrinkAll(list);const total=ready.reduce((n,f)=>n+f.size,0);
   // A PDF cannot be made smaller here; say so plainly rather than let the upload fail.
   if(total>UPLOAD_BUDGET*1.15)throw new Error(ready.some(f=>f.type==='application/pdf')?'That PDF is too big to send with the pictures. Send it on its own.':'Those pictures are too big to send together. Try fewer at once.');
   const form=new FormData();for(const f of ready)form.append('file',f);form.append('method',list[0].type==='application/pdf'?'upload':'screenshot');if(note)form.append('text',note);
   const r=await apiForm<Result>('/api/bear/captures',form);
   patch(turn.id,t=>({...t,busy:false,items:r.sorted||[],found:[],other:otherFor(r),page:r.page||null}));onChanged();
  }catch(e){setTurns(l=>l.filter(t=>t.id!==turn.id));setError((e as ApiError).message||'Bear could not read that. Try again.');}
 }
 async function tap(turn:Turn,item:Item,change:{light?:Light;domain?:AreaKey}){
  if(!item.taskId)return;swap(turn.id,{...item,...change});
  try{const r=await apiSend<{changed:Item|null}>('/api/bear/sort',{taskIds:idsOf(turn),taskId:item.taskId,...change},'PATCH');if(r.changed)swap(turn.id,r.changed);onChanged();}catch{swap(turn.id,item);setError('That didn’t save. Try again.');}
 }
 async function keep(turn:Turn,id:string){try{const r=await apiSend<{auto:{taskId:string;title:string}|null}>(`/api/bear/captures/${id}/keep`,{});patch(turn.id,t=>({...t,other:r.auto?{kind:'done',taskId:r.auto.taskId,title:r.auto.title}:{kind:'check',href:`/bear/verify/${id}`,label:'Check what I read'}}));onChanged();}catch{setError('That didn’t save. Try again.');}}
 async function remind(turn:Turn,f:Found){
  try{const r=await apiSend<{item:Item}>('/api/bear/sort',{question:f.question,subject:f.subject||f.question.slice(0,80),date:f.date,answer:f.answer,sources:f.sources});patch(turn.id,t=>({...t,found:t.found.map(x=>x===f?{...f,remindedAs:r.item}:x)}));onChanged();}
  catch(e){setError((e as ApiError).message||'That didn’t save. Try again.');}
 }
 const started=turns.length>0;const last=turns[turns.length-1];
 // Bear asks "Anything else?" once the latest turn needs nothing more from the person.
 const settled=(t:Turn)=>!t.busy&&!t.reply&&!(t.other?.kind==='ask'&&!t.other.answered)&&t.other?.kind!=='closing'&&t.other?.kind!=='more'&&(t.confirmed||t.items.length===1||!t.items.some(i=>i.taskId))&&t.found.every(f=>!f.date||f.remindedAs||t.items.length>0);
 return <div className={`chat${started?' started':''}`}>
  <div className="chat-scroll">
   {hero?.(started)}
   {started&&<div className="qc-thread" aria-live="polite">
    {turns.map(turn=>{const placed=turn.items.filter(i=>i.taskId);const isChanging=changing===turn.id;
     // Dealt with: an earlier exchange, or a list the person approved, folds into one faded line. Tap to see it again.
     const waiting=turn.other?.kind==='ask'&&!turn.other.answered;
     if(!turn.busy&&!waiting&&!isChanging&&!open.has(turn.id)&&(turn.done||turn.id!==last?.id))return <button key={turn.id} type="button" className="qc-turn qc-done" onClick={()=>setOpen(s=>new Set(s).add(turn.id))} aria-label={`Show: ${doneLine(turn)}`}><span aria-hidden="true">✓</span> {doneLine(turn)}</button>;
     return <div key={turn.id} className="qc-turn">
     <p className="qc-said">{turn.file?<><span aria-hidden="true">📎 </span><span className="sr-only">File: </span></>:null}{turn.said.length>220?turn.said.slice(0,220)+'…':turn.said}</p>
     {turn.triage&&<TriageCards key={turn.triage.cards.length} t={turn.triage} onApproved={()=>fold(turn.id)}/>}
     {turn.busy&&turn.triaging&&<>{turn.batch&&<p className="qc-next qc-batch" role="status">{turn.batch}</p>}<TriageProgress key={turn.batch||'one'}/></>}
     {turn.busy&&!turn.triaging&&<p className="qc-reply muted">{turn.file||/^https?:\/\//i.test(turn.said.trim())?'Bear’s reading the page…':/\b(search|look up|find out|google|research|when|what|how much)\b/i.test(turn.said)?'Bear’s looking into it…':'Bear’s sorting it…'}</p>}
     {turn.routed&&<div className="qc-reply"><RoutedNote routed={turn.routed} onChanged={onChanged}/></div>}
     {turn.reply&&<p className="qc-reply qc-bear">{turn.reply}</p>}
     {turn.agent?.action&&<div className="btn-row qc-agent" style={{marginTop:6}}><Link className="btn coral sm" href={turn.agent.action.href}>{turn.agent.action.label}</Link></div>}
     {turn.found.map((f,k)=><div key={k} className="qc-reply qc-found">
      <p className="qc-head">I looked it up.</p>
      <p className="qc-answer">{f.answer}</p>
      <p className="qc-sources">{f.sources.map((s,i)=><a key={s.url} href={s.url} target="_blank" rel="noopener noreferrer">{i===0?'Source: ':''}{(()=>{try{return new URL(s.url).hostname.replace(/^www\./,'');}catch{return s.title||'link';}})()}</a>)}</p>
      <p className="qc-next">Found online. Worth a quick check of the source before you rely on it.</p>
      {f.date&&!f.remindedAs&&<div className="btn-row" style={{marginTop:8}}><button type="button" className="btn coral sm" onClick={()=>remind(turn,f)}>Remind me for {f.dateLabel}</button></div>}
      {f.remindedAs&&<p className="qc-note" role="status">Saved. {f.remindedAs.taskId?<Link href={`/bear/tasks/${f.remindedAs.taskId}`} style={{textDecoration:'underline'}}>{f.remindedAs.title}</Link>:f.remindedAs.title} · {f.remindedAs.when}. I’ll remind you as it gets close.</p>}
     </div>)}
     {turn.items.length>0&&<div className="qc-reply qc-sorted">
      {!turn.reply&&<p className="qc-head">{turn.page?`I found ${turn.page.events} things on that page.`:turn.items.length===1?'I’ve sorted this for you.':`Got it. I’ve found ${turn.items.length} things to take care of.`}</p>}
      {!!turn.ready?.length&&<p className="qc-next qc-ready">I can help get {turn.ready.length===1?'one of these':`${turn.ready.length} of these`} ready. <Link href={turn.ready.length===1?`/bear/tasks/${turn.ready[0]}`:'/bear/brain'} className="qc-link">Show me</Link></p>}
      {turn.page&&turn.page.events>turn.items.length&&<p className="qc-next">{turn.page.events-turn.items.length} already past, so I left {turn.page.events-turn.items.length===1?'it':'them'} out.</p>}
      {turn.page&&turn.page.undated>0&&<p className="qc-next">{turn.page.undated===1?'One has':`${turn.page.undated} have`} no date on the page, so I haven’t guessed one.</p>}
      {groups.map(g=>{const list=turn.items.filter(i=>i.light===g.light);if(!list.length)return null;
       return <section key={g.light} className={`qc-group ${g.light}`} aria-label={g.label}>
        <p className="qc-group-head"><span aria-hidden="true">{g.dot}</span> {g.label}</p>
        <ul>{list.map((i,k)=><li key={i.taskId||i.title+k} className="qc-card">
         {i.removed?<span className="qc-removed">{i.title}</span>:i.taskId?<Link className="qc-title" href={`/bear/tasks/${i.taskId}`}>{i.title}</Link>:<span className="qc-title">{i.title}</span>}
         <span className="qc-meta"><span className={`qc-area area-${i.domain}`}>{areaLabel[i.domain]}</span> · {i.when}{i.linkedFrom?` · Added “${i.linkedFrom}” to this`:i.already?' · Already on my list':''}</span>
         {i.nextAction&&!i.error&&!i.check&&<span className="qc-next">{i.nextAction}</span>}
         {i.check&&<Link className="qc-next" href={i.check} style={{textDecoration:'underline'}}>That looks like a bill. Check what I read</Link>}
         {i.error&&<span className="qc-next">I couldn’t take this one. {i.error}</span>}
         {i.taskId&&!i.removed&&<span className="tc-actions"><CalendarButton title={i.title} deadline={i.deadline??null} taskId={i.taskId} onDated={d=>swap(turn.id,{...i,deadline:d,when:`Due ${formatAU(d,'short')}`})}/></span>}
         {isChanging&&i.taskId&&!i.removed&&<CardEditor taskId={i.taskId} title={i.title} deadline={i.deadline??null} light={i.light} area={i.domain} onChange={x=>swap(turn.id,{...i,...(x.title?{title:x.title}:{}),...(x.deadline!==undefined?{deadline:x.deadline}:{}),...(x.when?{when:x.when}:{}),...(x.light?{light:x.light}:{}),...(x.area?{domain:x.area as AreaKey}:{}),...(x.removed?{removed:true}:{})})}/>}
        </li>)}</ul>
       </section>;})}
      {/* One thing needs no ceremony: it is simply done, with a quiet way to change it. Several things get one confirmation. */}
      {placed.length>0&&turn.items.length===1&&!isChanging&&!turn.confirmed&&<button type="button" className="qc-link qc-change" onClick={()=>{setChanging(turn.id);document.getElementById('qc-text')?.focus();}}>Change something</button>}
      {placed.length>0&&!turn.confirmed&&(turn.items.length>1||isChanging)&&<div className="qc-confirm">
       <p className="qc-ask">{isChanging?'Change what you need above (it saves as you go), or tell me in a sentence.':'Want me to get started?'}</p>
       <div className="btn-row" style={{marginTop:6}}>
        <button type="button" className="btn coral sm" onClick={()=>{patch(turn.id,t=>({...t,confirmed:true}));fold(turn.id);if(isChanging)setChanging(null);}}>Looks good, Bear</button>
        {!isChanging&&<button type="button" className="btn quiet sm" onClick={()=>{setChanging(turn.id);document.getElementById('qc-text')?.focus();}}>Change something</button>}
       </div>
      </div>}
      {turn.confirmed&&<p className="qc-note" role="status">On it. I’ll bring each one back when it needs you.</p>}
     </div>}
     {turn.other?.kind==='ask'&&<p className="qc-reply qc-question">{turn.other.question}</p>}
     {turn.other?.kind==='say'&&<p className="qc-reply">{turn.other.text}</p>}
     {!turn.reply&&turn.agent?.action&&<div className="btn-row qc-agent" style={{marginTop:6}}><Link className="btn coral sm" href={turn.agent.action.href}>{turn.agent.action.label}</Link></div>}
     {turn.reply&&replyKind(turn.said)==='closing'&&<nav className="qc-places" aria-label="Where to next">{places.map(p=><Link key={p.href} href={p.href} className="chip sm">{p.label}</Link>)}</nav>}
     {turn.other?.kind==='closing'&&<div className="qc-reply qc-closing">
      <p style={{margin:0}}>All sorted. I’m here whenever you need me.</p>
      <nav className="qc-places" aria-label="Where to next">{places.map(p=><Link key={p.href} href={p.href} className="chip sm">{p.label}</Link>)}</nav>
     </div>}
     {turn.other?.kind==='more'&&<p className="qc-reply">Go ahead. What else is on your mind?</p>}
     {turn.other?.kind==='done'&&<p className="qc-reply"><strong>Sorted:</strong> <Link href={`/bear/tasks/${turn.other.taskId}`}>{turn.other.title}</Link>.</p>}
     {turn.other?.kind==='info'&&<p className="qc-reply">Nothing for you to do there, so I didn’t add a to-do. <button type="button" className="qc-link" onClick={()=>{const o=turn.other;if(o?.kind==='info')void keep(turn,o.captureId);}}>Keep it anyway</button></p>}
     {turn.other?.kind==='unclear'&&<p className="qc-reply">I couldn’t tell what you need from that. Say a little more?</p>}
     {turn.other?.kind==='check'&&<p className="qc-reply"><Link href={turn.other.href} style={{fontWeight:700,textDecoration:'underline'}}>{turn.other.label}</Link></p>}
    </div>;})}
    {last&&settled(last)&&changing===null&&<p className="qc-reply qc-else">Anything else?</p>}
    <span ref={end} className="qc-end"/>
   </div>}
  </div>
  <div className="chat-dock">
   {error&&<p className="note" role="alert" style={{marginBottom:8}}>{error}</p>}
   {hint&&!voice&&!text&&<p className="qc-hint" role="status">Tap the microphone on your keyboard and say it. Bear will take it from there.</p>}
   {staged.length>0&&<div className="drop-staged qc-staged" role="group" aria-label={`${staged.length===1?'1 picture':`${staged.length} pictures`} ready for Bear`}>
    <ul className="drop-staged-list">{staged.map((x,i)=><li key={i} className="drop-staged-item">
     {/* eslint-disable-next-line @next/next/no-img-element -- a local preview of her own photo (a blob: address), nothing to optimise */}
     {x.url?<img src={x.url} alt=""/>:<span className="drop-staged-doc" aria-hidden="true">PDF</span>}
     <button type="button" className="drop-staged-x" onClick={()=>unstage(i)} aria-label={`Remove ${x.file.name||'this picture'}`}>✕</button></li>)}
     <li><button type="button" className="drop-staged-item drop-staged-add" onClick={openPicker} aria-label="Add another picture">+</button></li></ul>
    <p className="drop-staged-hint small">Add a note if you like, then send.</p>
   </div>}
   <form className="qc-pill" onSubmit={e=>{e.preventDefault();void send();}}>
    <label htmlFor="qc-text" className="sr-only">What do you need to do?</label>
    <textarea id="qc-text" value={text} onChange={e=>setText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'&&!e.shiftKey){e.preventDefault();void send();}}} placeholder={listening?'Listening…':staged.length?'Anything Bear should know? (optional)':last?.other?.kind==='ask'&&!last.other.answered?'e.g. “Pay the $25 by Friday”':changing!==null?'e.g. “the dentist is urgent”':started&&last?.other?.kind!=='closing'?'Anything else?':'What do you need to do?'} rows={1} maxLength={20000} disabled={busy}/>
    {/* The microphone is always there. Where the browser can't listen itself, it opens the keyboard, whose own microphone can. */}
    <button type="button" className={`qc-go qc-voice${listening?' on':''}`} onClick={()=>{if(voice){listen();return;}document.getElementById('qc-text')?.focus();setHint(true);}} aria-pressed={voice?listening:undefined} aria-label={listening?'Stop listening':'Say it'}><MicIcon/></button>
    {(text.trim()||staged.length>0)&&<button type="submit" className="qc-go" disabled={busy} aria-label={changing!==null&&!staged.length?'Change it':'Give it to Bear'}><svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7"/></svg></button>}
   </form>
   <input id="qc-file" type="file" className="sr-only" accept="image/*,application/pdf" multiple aria-label="Add photos or a file" tabIndex={-1} onChange={e=>{const fs=[...(e.target.files||[])];e.target.value='';if(fs.length)stage(fs);}}/>
   {links?.(openPicker)}
  </div>
 </div>;
}
