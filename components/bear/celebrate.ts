'use client';
// Confetti when she ticks something off: a proper burst from where she tapped, with a shower from both top corners, about
// two seconds, then gone. Nothing to dismiss, no sound, no streaks, and it never covers a button for longer than that.
// When the phone asks for reduced motion the pieces don't fly: they appear around the tick and quietly fade.
import {pulse} from './feel';
const COLOURS=['#FF5147','#FFC845','#3FA77A','#5B8DEF','#F7A1C4','#102A43','#FF8A3D','#9B7BF7'];
export const reducedMotion=()=>{try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}};

type Bit={x:number;y:number;vx:number;vy:number;w:number;h:number;rot:number;spin:number;wob:number;col:string;shape:0|1|2;delay:number};
let live:HTMLCanvasElement|null=null;

export function confetti(from?:{x:number;y:number}|Element|null){
 if(typeof window==='undefined'||typeof document==='undefined')return;
 pulse(from instanceof Element?from:null);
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
