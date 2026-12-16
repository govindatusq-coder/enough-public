'use client';
// Talking to Bear and hearing Bear, on the phone itself (no audio leaves the device, nothing is recorded or kept).
// useSpeechInput: the phone's speech recognition fills the box for review; the person edits and sends it herself. Where the
// phone won't let the page listen (some iPhone home-screen apps, Siri and Dictation off, permission refused), the box opens
// with the keyboard, whose own microphone always works, and Bear says so plainly. Same behaviour as Drop Bear's box.
// useSpeechOutput: Bear's replies read aloud in an Australian voice where the phone has one; only when asked, one at a time,
// and stopped when the person leaves the screen.
import {useCallback,useEffect,useRef,useState} from 'react';
import {checkNativeSpeech,hasNativeSpeech,nativeListen,speechRefusal} from '../../lib/bear/native-speech.ts';

type Rec={continuous:boolean;interimResults:boolean;lang:string;start():void;stop():void;abort():void;
 onresult:((e:{results:ArrayLike<ArrayLike<{transcript:string}>>})=>void)|null;onerror:((e:{error:string})=>void)|null;onend:(()=>void)|null};
// When the phone once refused to let the page listen, Bear goes straight to the keyboard for a few hours, then tries listening
// again: one refusal (Siri briefly off, a permission prompt dismissed) never turns her voice off for good. The old setting,
// which never expired, is ignored.
export function keyboardOnly(now=Date.now()):boolean{const v=localStorage.getItem('bear-speech')||'';const at=Number(v.split(':')[1]);
 return v.startsWith('keyboard:')&&Number.isFinite(at)&&now-at<6*3600e3;}
const KEYBOARD='Tap the microphone on your keyboard and speak. Bear will take it from there.';

export function useSpeechInput({text,setText,focus}:{text:string;setText:(t:string|((p:string)=>string))=>void;focus:()=>void}){
 const [listening,setListening]=useState(false);const [canTalk,setCanTalk]=useState(false);const [hint,setHint]=useState<string|null>(null);
 const rec=useRef<Rec|null>(null);const before=useRef('');const cancelled=useRef(false);const stopNative=useRef<(()=>void)|null>(null);
 useEffect(()=>{queueMicrotask(()=>{const w=window as unknown as {SpeechRecognition?:new()=>Rec;webkitSpeechRecognition?:new()=>Rec};setCanTalk(!!(w.SpeechRecognition||w.webkitSpeechRecognition));void checkNativeSpeech().then(ok=>{if(ok)setCanTalk(true);});});return()=>{try{rec.current?.abort();}catch{/* gone */}try{stopNative.current?.();}catch{/* gone */}};},[]);
 const keyboard=useCallback((why?:string)=>{setListening(false);setHint(why?`${why} ${KEYBOARD}`:KEYBOARD);focus();},[focus]);
 const toggle=useCallback(()=>{
  if(listening){if(stopNative.current){stopNative.current();return;}try{rec.current?.stop();}catch{/* already stopped */}return;}
  // The iPhone app listens itself: no keyboard step.
  if(hasNativeSpeech()){
   before.current=text.trim()?text.replace(/\s*$/,' '):'';cancelled.current=false;
   const n=nativeListen(said=>{if(!cancelled.current)setText(before.current+said.replace(/^\s+/,''));});stopNative.current=n.stop;setHint(null);setListening(true);
   n.done.then(h=>{if(cancelled.current)return;if(h.text){setText(before.current+h.text.trim());focus();}else setHint('Bear didn’t hear anything. Tap the microphone and try again.');})
    .catch(e=>{if(!cancelled.current)setHint(speechRefusal(e));}).finally(()=>{stopNative.current=null;setListening(false);});
   return;
  }
  const w=window as unknown as {SpeechRecognition?:new()=>Rec;webkitSpeechRecognition?:new()=>Rec};const R=w.SpeechRecognition||w.webkitSpeechRecognition;
  let useKeyboard=false;try{useKeyboard=keyboardOnly();}catch{/* no storage */}
  if(!R||useKeyboard){keyboard();return;}
  const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
  let r:Rec;try{r=new R();}catch{keyboard('Bear can’t listen on this device.');return;}
  r.continuous=!ios;r.interimResults=true;r.lang='en-AU';
  before.current=text.trim()?text.replace(/\s*$/,' '):'';cancelled.current=false;let heard=false,failed=false;const began=Date.now();
  r.onresult=e=>{if(cancelled.current)return;let said='';for(let i=0;i<e.results.length;i++)said+=e.results[i][0].transcript;if(said.trim())heard=true;setText(before.current+said.replace(/^\s+/,''));};
  r.onerror=e=>{failed=true;setListening(false);
   if(e.error==='not-allowed')keyboard('Load Bear isn’t allowed to use the microphone (on iPhone: Settings › Safari › Microphone).');
   else if(e.error==='service-not-allowed'){try{localStorage.setItem('bear-speech',`keyboard:${Date.now()}`);}catch{/* no storage */}keyboard('Your phone doesn’t let Load Bear listen directly here.');}
   else if(e.error==='no-speech')setHint('Bear didn’t hear anything. Tap the microphone and try again.');
   else if(e.error!=='aborted')keyboard('Bear couldn’t listen just then.');};
  r.onend=()=>{setListening(false);if(!cancelled.current){setText(t=>t.trim()?t.trimEnd():'');if(!heard&&!failed&&Date.now()-began<1500)keyboard('Bear couldn’t start listening.');else if(heard)focus();}};
  try{r.start();}catch{keyboard('Bear couldn’t start listening.');return;}
  rec.current=r;setHint(null);setListening(true);
 },[listening,text,setText,keyboard,focus]);
 // Cancel: stop listening and put the box back as it was before.
 const cancel=useCallback(()=>{cancelled.current=true;try{rec.current?.abort();}catch{/* gone */}try{stopNative.current?.();}catch{/* gone */}setListening(false);setText(before.current.trimEnd());setHint(null);},[setText]);
 return {listening,canTalk,hint,toggle,cancel,clearHint:()=>setHint(null)};
}

// Bear's voice: a woman's voice with an Australian accent. Best first: the phone's better-quality Australian women's voices,
// then any Australian woman's voice, then any Australian voice that isn't a known man's, then a British woman's voice.
const AU_WOMEN=/karen|catherine|natasha|freya|elsie|matilda|annette|isla|female|woman/i,MEN=/\b(lee|gordon|william|james|daniel|oliver|male|man)\b/i,BETTER=/premium|enhanced|natural|neural|siri/i;
export function pickVoice(voices:SpeechSynthesisVoice[]):SpeechSynthesisVoice|null{
 const au=voices.filter(x=>/^en[-_]AU$/i.test(x.lang));const gb=voices.filter(x=>/^en[-_]GB$/i.test(x.lang));
 return au.find(x=>AU_WOMEN.test(x.name)&&BETTER.test(x.name))||au.find(x=>AU_WOMEN.test(x.name))||au.find(x=>!MEN.test(x.name))||gb.find(x=>/female|serena|kate|stephanie|martha/i.test(x.name))||au[0]||null;
}
export function useSpeechOutput(){
 const [can,setCan]=useState(false);const [playing,setPlaying]=useState<string|null>(null);const [failed,setFailed]=useState<string|null>(null);
 useEffect(()=>{queueMicrotask(()=>setCan(typeof window!=='undefined'&&'speechSynthesis' in window&&typeof SpeechSynthesisUtterance!=='undefined'));
  const stopAll=()=>{try{window.speechSynthesis?.cancel();}catch{/* none */}setPlaying(null);};
  const hide=()=>{if(document.visibilityState==='hidden')stopAll();};
  window.addEventListener('pagehide',stopAll);document.addEventListener('visibilitychange',hide);
  return()=>{window.removeEventListener('pagehide',stopAll);document.removeEventListener('visibilitychange',hide);stopAll();};},[]);
 const stop=useCallback(()=>{try{window.speechSynthesis.cancel();}catch{/* none */}setPlaying(null);},[]);
 const play=useCallback((id:string,text:string)=>{
  if(!can)return;try{window.speechSynthesis.cancel();}catch{/* none */}setFailed(null);
  const u=new SpeechSynthesisUtterance(text);u.lang='en-AU';u.rate=0.98;
  u.pitch=1.06;
  u.onend=()=>setPlaying(p=>p===id?null:p);u.onerror=e=>{setPlaying(p=>p===id?null:p);if((e as SpeechSynthesisErrorEvent).error!=='canceled'&&(e as SpeechSynthesisErrorEvent).error!=='interrupted')setFailed(id);};
  setPlaying(id);
  // Phones load their voices a moment after the page; wait briefly for them so the right voice is used from the first reply.
  const go=()=>{const v=pickVoice(window.speechSynthesis.getVoices());if(v)u.voice=v;window.speechSynthesis.speak(u);};
  if(window.speechSynthesis.getVoices().length)go();
  else{let done=false;const once=()=>{if(done)return;done=true;go();};window.speechSynthesis.addEventListener('voiceschanged',once,{once:true});setTimeout(once,800);}
 },[can]);
 return {can,playing,failed,play,stop};
}
