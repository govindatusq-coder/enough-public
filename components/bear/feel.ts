'use client';
// Feeling that something worked, without reading anything: a short pulse on the thing she tapped and, in the iPhone app, a
// small tap from the phone. Both skip themselves when the phone asks for reduced motion (the tap still comes; it isn't motion).
import {haptic} from '@/lib/bear/client-native';
const still=()=>{try{return window.matchMedia('(prefers-reduced-motion: reduce)').matches;}catch{return false;}};
// 'silent': the pulse only (the confetti gives its own, longer, tap pattern).
export function pulse(el?:Element|null,style:'success'|'light'|'silent'='success'){
 if(style!=='silent')void haptic(style);
 if(!el||typeof window==='undefined'||still())return;
 el.classList.remove('feel-pulse');void (el as HTMLElement).offsetWidth;el.classList.add('feel-pulse');
 setTimeout(()=>el.classList.remove('feel-pulse'),650);
}
