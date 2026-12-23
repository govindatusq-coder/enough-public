'use client';
// The task she taps grows into its page. On the tap, the title she tapped and the page's title (.v2-detail-title, named
// task-open in bear.css) are paired by the browser's view transition, so one morphs into the other. The page shows the title
// it was handed straight away while the rest loads, so the move never waits on the server. Only the tapped title is named,
// so a task that shows in two lists never clashes. Without view transitions, or with reduced motion, it's a normal tap.
import {useEffect} from 'react';
import {useRouter} from 'next/navigation';
let handed:{id:string;title:string}|null=null;
export const handedTitle=(id:string)=>handed?.id===id?handed.title:null;
export function ExpandFrom(){
 const router=useRouter();
 useEffect(()=>{
  // A swipe (to delete) ends in a click too: anything where the finger moved is left to the swipe.
  let down:{x:number;y:number}|null=null;
  const press=(e:PointerEvent)=>{down={x:e.clientX,y:e.clientY};};
  const on=(e:MouseEvent)=>{
   const moved=down&&Math.hypot(e.clientX-down.x,e.clientY-down.y)>8;down=null;if(moved)return;
   if(e.defaultPrevented||e.button!==0||e.metaKey||e.ctrlKey||e.shiftKey||e.altKey)return;
   const a=(e.target as HTMLElement|null)?.closest?.('a[href^="/bear/brain/"]') as HTMLAnchorElement|null;if(!a)return;
   const href=a.getAttribute('href')||'';const m=/^\/bear\/brain\/([^/?#]+)/.exec(href);if(!m)return;
   const t=a.querySelector<HTMLElement>('strong')||a.closest('li')?.querySelector<HTMLElement>('.b-title-text,strong')||null;
   handed=t?.textContent?{id:decodeURIComponent(m[1]),title:t.textContent.trim()}:null;
   const doc=document as Document&{startViewTransition?:(cb:()=>Promise<void>)=>unknown};
   if(!t||!doc.startViewTransition||matchMedia('(prefers-reduced-motion: reduce)').matches)return;
   e.preventDefault();e.stopPropagation();
   t.style.viewTransitionName='task-open';
   doc.startViewTransition(()=>new Promise<void>(done=>{
    t.style.viewTransitionName='';router.push(href);const t0=Date.now();
    const look=()=>{if(document.querySelector('.v2-detail-title')||Date.now()-t0>400)done();else setTimeout(look,16);};look();}));
  };
  document.addEventListener('pointerdown',press,true);document.addEventListener('click',on,true);
  return()=>{document.removeEventListener('pointerdown',press,true);document.removeEventListener('click',on,true);};
 },[router]);
 return null;
}
