'use client';
// Confetti when she ticks something off: a proper burst from where she tapped, with a shower from both top corners, about
// two seconds, then gone, with a quiet little wink of a sound and a tap you can feel. Nothing to dismiss, no streaks, and it never covers a
// button for longer than that.
// When the phone asks for reduced motion the pieces don't fly: they appear around the tick and quietly fade.
import {pulse} from './feel';
import {haptic,isNativeApp} from '@/lib/bear/client-native';
const COLOURS=['#FF5147','#FFC845','#3FA77A','#5B8DEF','#F7A1C4','#102A43','#FF8A3D','#9B7BF7'];
export const reducedMotion=()=>{try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}};

type Bit={x:number;y:number;vx:number;vy:number;w:number;h:number;rot:number;spin:number;wob:number;col:string;shape:0|1|2;delay:number};
let live:HTMLCanvasElement|null=null;

// ---------- sound: a quiet "wink" that drifts into a dream as the confetti falls, made on the spot (no file to download) ----------
// As long as the confetti, and it follows the phone: on an iPhone the ring/silent switch mutes it. She can turn it off in
// Settings → Sounds (kept on this device).
const SOUND_KEY='bear-sound';
export const soundOn=()=>{try{return localStorage.getItem(SOUND_KEY)!=='off';}catch{return true;}};
export const setSoundOn=(on:boolean)=>{try{localStorage.setItem(SOUND_KEY,on?'on':'off');}catch{/* stays as it was */}};
let audio:AudioContext|null=null;let stale=false;
const ctxOf=()=>{if(typeof window==='undefined')return null;if(audio&&audio.state!=='closed')return audio;
 const A=(window as unknown as {AudioContext?:typeof AudioContext;webkitAudioContext?:typeof AudioContext}).AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!A)return null;try{audio=new A();}catch{audio=null;}return audio;};
// Phones only let a page make sound from a tap, and iPhones count the end of a tap (touchend, click), not its start. So every
// tap (not just the first) wakes the audio if the phone has paused it: after the app was in the background, a call, or other
// audio ("suspended", or "interrupted" on iPhone). That way a tick whose chime comes after Bear has saved it still sounds.
// Back from the background, iPhones can leave the audio "running" but silent, so it is rebuilt on the next tap.
if(typeof window!=='undefined'){
 const wake=()=>{
  if(stale&&audio){const old=audio;audio=null;void old.close().catch(()=>{});}stale=false;
  const c=ctxOf();if(!c)return;
  if(c.state!=='running')void c.resume().catch(()=>{});
  try{const b=c.createBuffer(1,1,22050);const src=c.createBufferSource();src.buffer=b;src.connect(c.destination);src.start(0);}catch{/* fine */}
 };
 const quiet=()=>{if(document.visibilityState==='hidden'&&audio)stale=true;};
 for(const ev of ['touchend','click','keydown','pointerup'])window.addEventListener(ev,()=>{if(!audio||stale||audio.state!=='running')wake();},{capture:true,passive:true});
 document.addEventListener('visibilitychange',quiet);window.addEventListener('pagehide',()=>{if(audio)stale=true;});
}
// The wink: Mama Bear's quiet confidence, then a dream. Two soft, warm bell tones, the second a fifth higher (D5, then A5);
// a hazy wash of a chord swells in beneath; and little glassy chimes drift down, note by note, as the confetti falls. It lasts
// as long as the confetti (2.1 s) and fades out with the last piece. Modern and subtle, never loud. An original sound.
// voice() is shared with the tests and the preview, which render it offline; rnd fixes the room's texture in tests.
export const SOUND_SECONDS=2.1;   // the confetti's LIFE, below
export const WINK:[number,number,number][]=[[587.33,0,.75],[880,.11,1]];   // [pitch, when, how loud]
const WASH=[146.83,220,329.63,369.99];   // D3 A3 E4 F#4: open and dreamy, never resolved
const FALL=[1760,1479.98,1318.51,1108.73,987.77,880];   // A6 down to A5, drifting down with the confetti
// Six takes on the same sound, so ticking off several jobs in a row never sounds like a loop. Each moves the key a touch
// (shift, in semitones), changes the wink's second note (wink: semitones above the first; 7 is the original fifth) and the
// order the chimes fall in (indexes into FALL, all in the same scale). Take 0 is the original.
export const TAKES:{shift:number;wink:number;fall:number[]}[]=[
 {shift:0,wink:7,fall:[0,1,2,3,4,5]},
 {shift:2,wink:7,fall:[0,2,1,3,5,4]},
 {shift:-2,wink:9,fall:[1,0,2,4,3,5]},
 {shift:0,wink:12,fall:[0,1,3,2,4,5]},
 {shift:2,wink:9,fall:[1,0,3,2,5,4]},
 {shift:-2,wink:7,fall:[0,2,1,4,3,5]},
];
export function voice(c:BaseAudioContext,dest:AudioNode,t0:number,rnd:()=>number=Math.random,take=0){
 const end=t0+SOUND_SECONDS;const tk=TAKES[take%TAKES.length];const k=Math.pow(2,tk.shift/12);
 const out=c.createGain();out.gain.value=.14;out.connect(dest);   // kept soft: present, never annoying
 // The room: a soft, dark, airy tail, mixed in a little more than before for the dreaminess.
 const len=Math.floor(c.sampleRate*1.1);const ir=c.createBuffer(1,len,c.sampleRate);const d=ir.getChannelData(0);
 for(let i=0;i<len;i++)d[i]=(rnd()*2-1)*Math.pow(1-i/len,3)*.5;
 const room=c.createConvolver();room.buffer=ir;const dark=c.createBiquadFilter();dark.type='lowpass';dark.frequency.value=2800;
 const wet=c.createGain();wet.gain.value=.5;out.connect(dark).connect(room).connect(wet).connect(dest);
 const bell=(f:number,t:number,level:number,decay:number,tine=.9)=>{
  const car=c.createOscillator();car.type='sine';car.frequency.value=f;
  const mod=c.createOscillator();mod.type='sine';mod.frequency.value=f*2;const depth=c.createGain();
  depth.gain.setValueAtTime(f*tine,t);depth.gain.exponentialRampToValueAtTime(1,t+.18);mod.connect(depth).connect(car.frequency);
  const g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+.006);g.gain.exponentialRampToValueAtTime(.0008,t+decay);
  car.connect(g).connect(out);for(const o of [car,mod]){o.start(t);o.stop(t+decay+.05);}
 };
 // 1. The wink.
 WINK.forEach(([f,at,level],i)=>bell((i?WINK[0][0]*Math.pow(2,tk.wink/12):f)*k,t0+at,level,level<1?.55:1.1));
 // 2. The wash: each note two gently detuned soft tones, slowly breathing in and out under a hazy filter.
 {const haze=c.createBiquadFilter();haze.type='lowpass';haze.frequency.setValueAtTime(500,t0);haze.frequency.linearRampToValueAtTime(1400,t0+.9);haze.frequency.linearRampToValueAtTime(700,end);
  const g=c.createGain();g.gain.setValueAtTime(0,t0+.08);g.gain.linearRampToValueAtTime(.32,t0+.75);g.gain.linearRampToValueAtTime(.24,t0+1.5);g.gain.linearRampToValueAtTime(0,end);
  haze.connect(g).connect(out);
  for(const f of WASH)for(const det of [-6,5]){const o=c.createOscillator();o.type='triangle';o.frequency.value=f*k;o.detune.value=det;
   const v=c.createGain();v.gain.value=1/WASH.length;o.connect(v).connect(haze);o.start(t0+.08);o.stop(end);}}
 // 3. The fall: glassy chimes stepping down, a little uneven, each quieter than the last, like confetti settling.
 tk.fall.forEach((n,i)=>{const t=t0+.38+i*.2+rnd()*.05;if(t>end-.45)return;bell(FALL[n]*k,t,.34-i*.035,.5+i*.06,.35);});
 return end;
}
// Which take plays next: any of the six except the one just heard.
let lastTake=-1;
export function nextTake(rnd:()=>number=Math.random){
 let t:number;if(lastTake<0)t=Math.floor(rnd()*TAKES.length);else{t=Math.floor(rnd()*(TAKES.length-1));if(t>=lastTake)t++;}
 lastTake=t;return t;}
export function chime(){
 if(!soundOn())return;const c=ctxOf();if(!c)return;
 const play=()=>{try{voice(c,c.destination,c.currentTime+.01,Math.random,nextTake());}catch{/* no sound: the confetti still comes */}};
 if(c.state==='running'){play();return;}
 // Paused by the phone: wake it and play as soon as it's back, or not at all if that takes so long it would come late.
 const asked=Date.now();c.resume().then(()=>{if(c.state==='running'&&Date.now()-asked<400)play();}).catch(()=>{});
}

// ---------- haptics: a celebration you can feel ----------
// In the iPhone app: the "success" tap, then two light taps as the confetti flies. On Android phones, a short buzz pattern.
// iPhone Safari (not the app) has no way for a web page to buzz.
function cheer(){
 if(isNativeApp()){void haptic('success');setTimeout(()=>void haptic('light'),140);setTimeout(()=>void haptic('light'),260);return;}
 try{(navigator as Navigator&{vibrate?:(p:number[])=>boolean}).vibrate?.([18,60,12,40,12]);}catch{/* no buzz here */}
}

// quiet: confetti only (a page that celebrates as it opens, not a tick of hers).
export function confetti(from?:{x:number;y:number}|Element|null,opts:{quiet?:boolean}={}){
 if(typeof window==='undefined'||typeof document==='undefined')return;
 pulse(from instanceof Element?from:null,'silent');if(!opts.quiet){cheer();chime();}
 const r=from instanceof Element?from.getBoundingClientRect():null;
 const W=window.innerWidth,H=window.innerHeight;
 const ox=r?r.left+r.width/2:from&&'x' in from?from.x:W/2;
 const oy=r?r.top+r.height/2:from&&'y' in from?from.y:H/3;
 // One burst at a time: a quick second tick restarts it rather than stacking canvases.
 if(live){live.remove();live=null;}
 const c=document.createElement('canvas');const dpr=Math.min(window.devicePixelRatio||1,2);
 c.width=W*dpr;c.height=H*dpr;c.setAttribute('aria-hidden','true');c.className='bear-confetti';
 Object.assign(c.style,{position:'fixed',inset:'0',width:'100vw',height:'100vh',pointerEvents:'none',zIndex:'9999'});
 document.body.appendChild(c);live=c;const ctx=c.getContext('2d');if(!ctx){c.remove();live=null;return;}ctx.scale(dpr,dpr);
 const still=reducedMotion();const rnd=Math.random;
 const bit=(x:number,y:number,a:number,v:number,i:number,delay=0):Bit=>({x,y,vx:Math.cos(a)*v,vy:Math.sin(a)*v,w:6+rnd()*6,h:9+rnd()*8,rot:rnd()*6,
  spin:(rnd()-.5)*.35,wob:rnd()*6,col:COLOURS[i%COLOURS.length],shape:(i%5===0?1:i%7===0?2:0) as 0|1|2,delay});
 const bits:Bit[]=[];
 if(still){for(let i=0;i<36;i++){const a=rnd()*Math.PI*2,d=20+rnd()*90;bits.push({...bit(ox+Math.cos(a)*d,oy+Math.sin(a)*d,0,0,i),spin:0});}}
 else{
  // The burst from her tick.
  for(let i=0;i<90;i++)bits.push(bit(ox,oy,-Math.PI/2+(rnd()-.5)*Math.PI*1.3,6+rnd()*9,i));
  // A shower from both top corners, a moment later.
  for(let i=0;i<40;i++){const left=i%2===0;bits.push(bit(left?-10:W+10,H*.05+rnd()*H*.15,left?-Math.PI/5-rnd()*.5:-Math.PI+Math.PI/5+rnd()*.5,7+rnd()*7,i+3,120+rnd()*180));}
 }
 const start=performance.now();const LIFE=still?900:SOUND_SECONDS*1000;   // the sound lasts exactly as long
 const frame=(t:number)=>{if(live!==c)return;const el=t-start;const k=el/LIFE;ctx.clearRect(0,0,W,H);
  for(const b of bits){if(el<b.delay)continue;
   if(!still){b.vy+=.24;b.vx*=.988;b.vy*=.992;b.wob+=.12;b.x+=b.vx+Math.sin(b.wob)*.8;b.y+=b.vy;b.rot+=b.spin;}
   ctx.save();ctx.globalAlpha=still?Math.max(0,Math.sin(Math.min(1,k)*Math.PI)):Math.max(0,1-Math.pow(Math.max(0,k-.15)/.85,2));
   ctx.translate(b.x,b.y);ctx.rotate(b.rot);ctx.fillStyle=b.col;
   if(b.shape===1){ctx.beginPath();ctx.arc(0,0,b.w/2,0,Math.PI*2);ctx.fill();}
   else if(b.shape===2){ctx.fillRect(-b.w*.2,-b.h,b.w*.4,b.h*2);}   // a thin streamer
   else{ctx.scale(1,Math.cos(b.wob));ctx.fillRect(-b.w/2,-b.h/2,b.w,b.h);}   // a flat piece, flipping as it falls
   ctx.restore();}
  if(k<1)requestAnimationFrame(frame);else{c.remove();if(live===c)live=null;}};
 requestAnimationFrame(frame);
}
