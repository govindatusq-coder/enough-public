'use client';
// What a tap opens comes into view by itself, on every screen (onboarding included). After a tap, anything new that appears
// below the fold, or under the bottom bar, is scrolled up into view; the thing she tapped stays on screen, so a tall panel
// opens from her finger rather than jumping past it. A whole new step (onboarding, a question replaced by the next) that
// starts above where she's scrolled to brings her back up to its top. It works inside scrolling sheets and chat too.
// Content that arrives a moment later (after loading) is followed for a short while. It stops the moment she scrolls
// herself, and it never moves for toasts, tours or other floating layers, for typing, or when the tap went to a new page.
import {useCallback,useEffect,useRef,useState} from 'react';
import {usePathname} from 'next/navigation';

const FOLLOW_MS=2200;const SETTLE_MS=90;const PAD=14;

function scrollable(e:Element){const s=getComputedStyle(e);return /(auto|scroll)/.test(s.overflowY)&&e.scrollHeight>e.clientHeight+2;}
// Where a new element lives: a scrolling box, the page, or a floating layer (skipped).
function hostOf(el:Element):Element|'page'|null{
 for(let e:Element|null=el;e&&e!==document.body&&e!==document.documentElement;e=e.parentElement){
  if(e!==el&&scrollable(e))return e;
  const p=getComputedStyle(e).position;if(p==='fixed'||p==='sticky')return null;
  if((e as HTMLElement).dataset?.noReveal!==undefined)return null;
 }
 return 'page';
}

// Something to tap (an answer, a button, a field) below the bottom of the screen, on the page itself.
function moreBelow():boolean{
 if(document.querySelector('.tour,.sheet,.when-sheet,.ai-consent-backdrop,[aria-modal="true"]'))return false;
 const nav=document.querySelector('.bear-nav');const navTop=nav?nav.getBoundingClientRect().top:Infinity;
 const viewBottom=Math.min(window.innerHeight,navTop>window.innerHeight*.5?navTop:window.innerHeight);
 if(document.documentElement.scrollHeight-(window.scrollY+window.innerHeight)<40)return false;
 for(const el of document.querySelectorAll('#bear-root button,#bear-root a[href],#bear-root input,#bear-root textarea,#bear-root [role="radio"],#bear-root [role="checkbox"]')){
  const r=el.getBoundingClientRect();if(r.height<2||r.top<viewBottom-8)continue;if(hostOf(el)!=='page')continue;return true;
 }
 return false;
}

export function Reveal(){
 const path=usePathname();
 // The screen (path) the cue was shown on: a new screen hides it straight away, with no extra render.
 const [shownOn,setShownOn]=useState<string|null>(null);const more=shownOn!==null&&shownOn===path;const shownAt=useRef(0);
 const check=useCallback(()=>{const m=moreBelow();setShownOn(m?window.location.pathname:null);if(m)shownAt.current=window.scrollY;},[]);
 const checkRef=useRef(check);
 // A new screen: look once it has drawn (and again after it has loaded).
 useEffect(()=>{const a=setTimeout(check,700),b=setTimeout(check,2000);return ()=>{clearTimeout(a);clearTimeout(b);};},[path,check]);
 // The cue goes once she scrolls (she's found it), or when there's nothing more below.
 useEffect(()=>{if(!more)return;const f=()=>{if(Math.abs(window.scrollY-shownAt.current)>40||!moreBelow())setShownOn(null);};window.addEventListener('scroll',f,{passive:true});return ()=>window.removeEventListener('scroll',f);},[more]);
 useEffect(()=>{
  const root=document.getElementById('bear-root');if(!root||typeof MutationObserver==='undefined')return;
  let armed:{at:number;path:string;target:Element;top:number}|null=null;let added=new Set<Element>();let timer:ReturnType<typeof setTimeout>|null=null;
  const smooth=()=>window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth';
  let own=0;const disarm=()=>{armed=null;added=new Set();if(timer){clearTimeout(timer);timer=null;}};
  const onClick=(ev:MouseEvent)=>{
   const t=ev.target as Element|null;if(!t||!root.contains(t))return;
   // Whatever the tap did (even a jump to a new step), look again for anything out of sight once it has drawn.
   if(!(t as HTMLElement).closest?.('.reveal-more')){setTimeout(()=>checkRef.current(),650);setTimeout(()=>checkRef.current(),1800);}
   if(t.closest('input,textarea,select,[contenteditable="true"],[data-no-reveal]'))return;
   added=new Set();armed={at:Date.now(),path:location.pathname+location.search,target:t.closest('button,a,[role="button"],label,summary')||t,top:t.getBoundingClientRect().top};
  };
  const settle=()=>{
   timer=null;const a=armed;if(!a)return;
   if(Date.now()-a.at>FOLLOW_MS){disarm();return;}
   if(location.pathname!==a.path.split('?')[0])return disarm();
   // Only the outermost of what's new, still on the page, with some size.
   const nodes=[...added].filter(n=>n.isConnected&&![...added].some(m=>m!==n&&m.contains(n)));
   const groups=new Map<Element|'page',DOMRect[]>();
   for(const n of nodes){const r=n.getBoundingClientRect();if(r.width<2||r.height<2)continue;const h=hostOf(n);if(!h)continue;(groups.get(h)||groups.set(h,[]).get(h)!).push(r);}
   if(!groups.size)return;
   const nav=document.querySelector('.bear-nav');const navTop=nav?nav.getBoundingClientRect().top:Infinity;
   const viewBottom=Math.min(window.innerHeight,navTop>window.innerHeight*.5?navTop:window.innerHeight)-PAD;
   const tapped=a.target.isConnected?a.target.getBoundingClientRect():null;
   for(const [host,rects] of groups){
    const top=Math.min(...rects.map(r=>r.top)),bottom=Math.max(...rects.map(r=>r.bottom));
    const box=host==='page'?{top:PAD,bottom:viewBottom}:(()=>{const r=host.getBoundingClientRect();return {top:r.top+PAD,bottom:Math.min(r.bottom,viewBottom)-PAD};})();
    let delta=0;
    if(!tapped&&bottom-top>window.innerHeight*.5){
     // The whole step was replaced (a screen's worth, not a line added up top): it starts at its top, scrolling back up if need be.
     delta=top<box.top?top-box.top:0;
    }else if(bottom>box.bottom){
     // Bring the bottom of the new part up, but never past its own top, nor the thing she tapped.
     delta=Math.min(bottom-box.bottom,top-box.top,tapped?tapped.top-box.top:Infinity);
    }
    if(Math.abs(delta)<6)continue;
    own=Date.now();if(host==='page')window.scrollBy({top:delta,behavior:smooth()});else host.scrollBy({top:delta,behavior:smooth()});
   }
   setTimeout(()=>checkRef.current(),450);
  };
  const mo=new MutationObserver(list=>{
   if(!armed)return;if(Date.now()-armed.at>FOLLOW_MS){disarm();return;}
   for(const m of list)for(const n of m.addedNodes)if(n.nodeType===1)added.add(n as Element);else if(n.nodeType===3&&n.parentElement&&(n.textContent||'').trim().length>40)added.add(n.parentElement);
   if(timer)clearTimeout(timer);timer=setTimeout(settle,SETTLE_MS);
  });
  mo.observe(root,{childList:true,subtree:true});
  // She's scrolling herself, or the screen scrolled itself (the "More below" cue, a jump to a new step): leave it be.
  const mine=()=>disarm();const scrolled=()=>{if(armed&&Date.now()-own>900)disarm();};window.addEventListener('scroll',scrolled,{passive:true});
  document.addEventListener('click',onClick,true);
  window.addEventListener('wheel',mine,{passive:true});window.addEventListener('touchmove',mine,{passive:true});
  const keys=(e:KeyboardEvent)=>{if(['PageDown','PageUp','ArrowDown','ArrowUp','Home','End',' '].includes(e.key)&&!(e.target as Element)?.closest?.('button,a'))disarm();};
  window.addEventListener('keydown',keys);
  return ()=>{mo.disconnect();document.removeEventListener('click',onClick,true);window.removeEventListener('wheel',mine);window.removeEventListener('touchmove',mine);window.removeEventListener('keydown',keys);window.removeEventListener('scroll',scrolled);if(timer)clearTimeout(timer);};
 },[]);
 if(!more)return null;
 return <button type="button" className="reveal-more" data-no-reveal="" onClick={()=>{setShownOn(null);window.scrollBy({top:window.innerHeight*.6,behavior:window.matchMedia?.('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'});}}>More below<span aria-hidden="true">⌄</span></button>;
}
