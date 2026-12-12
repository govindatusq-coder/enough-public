import {after} from 'next/server';
import type {BearStore} from '@/lib/bear/store/store';
import {flags} from '@/lib/bear/flags';
import {syncPurchase} from '@/lib/bear/purchase/service';
import {syncIntel} from '@/lib/bear/intel/shadow';
// Purchase Intelligence and the unified intelligence shadow reading run after the response has gone (Next.js after()),
// so they can never slow or break the request. Purchase runs first so the intelligence reading can point at it.
// Any failure is swallowed: the task stays exactly as it was left.
export function purchaseAfter(store:BearStore,ids:string[]){
 const purchase=flags.purchaseDetection(),intel=flags.intelShadow();
 if(!ids.length||(!purchase&&!intel))return;
 try{after(async()=>{
  if(purchase)await syncPurchase(store,ids).catch(()=>null);
  if(intel)await syncIntel(store,ids).catch(()=>null);
 });}catch{/* outside a request (tests, scripts): nothing to do */}
}
