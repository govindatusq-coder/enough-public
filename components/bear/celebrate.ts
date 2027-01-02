'use client';
// Confetti when she ticks something off: a proper burst from where she tapped, with a shower from both top corners, about
// two seconds, then gone, with a little "ta-da" and a tap you can feel. Nothing to dismiss, no streaks, and it never covers a
// button for longer than that.
// When the phone asks for reduced motion the pieces don't fly: they appear around the tick and quietly fade.
import {pulse} from './feel';
import {haptic,isNativeApp} from '@/lib/bear/client-native';
const COLOURS=['#FF5147','#FFC845','#3FA77A','#5B8DEF','#F7A1C4','#102A43','#FF8A3D','#9B7BF7'];
export const reducedMotion=()=>{try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}};

type Bit={x:number;y:number;vx:number;vy:number;w:number;h:number;rot:number;spin:number;wob:number;col:string;shape:0|1|2;delay:number};
let live:HTMLCanvasElement|null=null;

// ---------- sound: a short 50s-style "ta-da", made on the spot (no file to download) ----------
// Gentle, under two seconds, and it follows the phone: on an iPhone the ring/silent switch mutes it. She can turn it off in
// Settings → Sounds (kept on this device).
const SOUND_KEY='bear-sound';
export const soundOn=()=>{try{return localStorage.getItem(SOUND_KEY)!=='off';}catch{return true;}};
export const setSoundOn=(on:boolean)=>{try{localStorage.setItem(SOUND_KEY,on?'on':'off');}catch{/* stays as it was */}};
let audio:AudioContext|null=null;
const ctxOf=()=>{if(typeof window==='undefined')return null;if(audio)return audio;
 const A=(window as unknown as {AudioContext?:typeof AudioContext;webkitAudioContext?:typeof AudioContext}).AudioContext||(window as unknown as {webkitAudioContext?:typeof AudioContext}).webkitAudioContext;
 if(!A)return null;try{audio=new A();}catch{audio=null;}return audio;};
// Phones only allow sound after a tap: the first tap anywhere wakes the audio, so a tick after a save can still chime.
if(typeof window!=='undefined'){const wake=()=>{const c=ctxOf();if(c&&c.state==='suspended')void c.resume().catch(()=>{});
 if(c){try{const b=c.createBuffer(1,1,22050);const s=c.createBufferSource();s.buffer=b;s.connect(c.destination);s.start(0);}catch{/* fine */}}
 window.removeEventListener('pointerdown',wake,true);window.removeEventListener('keydown',wake,true);};
 window.addEventListener('pointerdown',wake,true);window.addEventListener('keydown',wake,true);}
// The "ta-da", in the spirit of the brand's 1950s poster Mama Bear: a cheeky slide-whistle swoop up, a vibraphone flourish on a
// jazzy major-sixth chord (C E G A, the sound of a 50s TV jingle) landing on a shimmering high C, and glockenspiel sparkles
// that fall with the confetti. An original tune. voice() is shared with the tests and the preview, which render it offline.
// rnd: the sparkles' timing (fixed in tests so a render is repeatable).
export const FLOURISH:[number,number][]=[[523.25,.16],[659.25,.21],[783.99,.26],[880,.31],[1046.5,.38]];   // C5 E5 G5 A5 → C6
const SPARKLE=[2093,2349.3,2637,3136,3520];   // C7 D7 E7 G7 A7: always in tune with the chord
export function voice(c:BaseAudioContext,dest:AudioNode,t0:number,rnd:()=>number=Math.random){
 const out=c.createGain();out.gain.value=.3;
 // A small room: a short, softened echo.
 const echo=c.createDelay(.5);echo.delayTime.value=.11;const fb=c.createGain();fb.gain.value=.2;const soft=c.createBiquadFilter();soft.type='lowpass';soft.frequency.value=3000;
 const wet=c.createGain();wet.gain.value=.25;out.connect(dest);out.connect(echo);echo.connect(soft).connect(fb).connect(echo);soft.connect(wet).connect(dest);
 const env=(g:GainNode,t:number,level:number,decay:number,attack=.004)=>{g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(level,t+attack);g.gain.exponentialRampToValueAtTime(.0008,t+decay);};
 // 1. The swoop: a slide whistle up, with a little wobble.
 {const t=t0,o=c.createOscillator();o.type='sine';o.frequency.setValueAtTime(520,t);o.frequency.exponentialRampToValueAtTime(1500,t+.15);
  const wob=c.createOscillator();wob.frequency.value=14;const wd=c.createGain();wd.gain.value=18;wob.connect(wd).connect(o.frequency);
  const g=c.createGain();g.gain.setValueAtTime(0,t);g.gain.linearRampToValueAtTime(.32,t+.03);g.gain.linearRampToValueAtTime(.22,t+.12);g.gain.exponentialRampToValueAtTime(.0008,t+.19);
  o.connect(g).connect(out);o.start(t);wob.start(t);o.stop(t+.22);wob.stop(t+.22);}
 // 2. The vibraphone: each bar a warm tone, a soft metallic overtone, and the gentle wobble of a vibraphone's motor.
 const trem=c.createOscillator();trem.frequency.value=5.5;const td=c.createGain();td.gain.value=.35;trem.connect(td);trem.start(t0);trem.stop(t0+1.8);
 FLOURISH.forEach(([f,at],i)=>{const t=t0+at;const last=i===FLOURISH.length-1;
  const bus=c.createGain();bus.gain.value=1;td.connect(bus.gain);bus.connect(out);
  for(const [mult,type,level,decay] of [[1,'sine',last?.85:.6,last?1.3:.5],[3.98,'sine',.12,.18],[2,'triangle',.06,.25]] as [number,OscillatorType,number,number][]){
   const o=c.createOscillator();o.type=type;o.frequency.setValueAtTime(f*mult,t);const g=c.createGain();env(g,t,level,decay);o.connect(g).connect(bus);o.start(t);o.stop(t+decay+.05);}
 });
 // 3. Sparkles: tiny glockenspiel pings, scattered like the confetti coming down.
 for(let i=0;i<6;i++){const t=t0+.5+i*.11+rnd()*.06;const f=SPARKLE[Math.floor(rnd()*SPARKLE.length)];
  const o=c.createOscillator();o.type='sine';o.frequency.setValueAtTime(f,t);const g=c.createGain();env(g,t,.16-i*.018,.22,.002);o.connect(g).connect(out);o.start(t);o.stop(t+.26);}
 return t0+1.9;
}
export function chime(){
 if(!soundOn())return;const c=ctxOf();if(!c)return;
 try{if(c.state==='suspended')void c.resume().catch(()=>{});voice(c,c.destination,c.currentTime+.01);}
 catch{/* no sound: the confetti still comes */}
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
 const start=performance.now();const LIFE=still?900:2100;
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
