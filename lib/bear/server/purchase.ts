import {after} from 'next/server';
import type {BearStore} from '@/lib/bear/store/store';
import {flags} from '@/lib/bear/flags';
import {syncPurchase} from '@/lib/bear/purchase/service';
// Purchase Intelligence runs after the response has gone (Next.js after()), so it can never slow or break the request.
// Any failure is swallowed: the task stays exactly as she left it.
export function purchaseAfter(store:BearStore,ids:string[]){
 if(!ids.length||!flags.purchaseDetection())return;
 try{after(async()=>{await syncPurchase(store,ids).catch(()=>null);});}catch{/* outside a request (tests, scripts): nothing to do */}
}
