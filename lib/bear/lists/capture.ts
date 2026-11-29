// The chat-style capture (and the AI chat) use the same list routing as the Drop Bear box. Returns null when the capture
// holds no collection or list instruction, so the caller carries on exactly as before.
import {stamp,type BearStore} from '../store/store.ts';
import type {Capture} from '../domain/types.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {sortOne} from '../services/sorter.ts';
import {placeSorted,sortParts,todayFor,type SortedItem} from '../services/sort-service.ts';
import {createOne} from '../board/service.ts';
import {planCapture} from './router.ts';
import {applyRoute,routingContext,type Routed} from './service.ts';

export async function routeCaptureText(store:BearStore,text:string,via:'text'|'voice',provider:StructuredModelProvider|null,now=new Date()):Promise<{routed:Routed;sorted:SortedItem[]}|null>{
 const {today,children}=await todayFor(store,now);const rc=await routingContext(store);
 const decision=planCapture(text,rc.lists,rc.recent,today,now);if(decision.kind==='none')return null;
 // Her words are kept first, as a capture, whatever happens next.
 const capture=await store.insert('captures',stamp<Capture>(store.userId,{method:via,status:'verified',text,documentId:null,extractionId:null,error:null,isDemo:false}));
 const routed=await applyRoute(store,decision,{captureId:capture.id,today,now,create:(s,listId,rank)=>createOne(store,s,capture.id,today,rank,listId,now)});
 const sorted:SortedItem[]=[];
 for(const l of decision.loose){
  const parts=l.whole||l.listId?[sortOne(l.text,today)]:await sortParts(l.text,provider,today,children);
  for(const p of parts){const item=await placeSorted(store,p,via,today,now);if(l.listId&&item.taskId)await store.update('tasks',item.taskId,{listId:l.listId});sorted.push(item);}
 }
 return {routed,sorted};
}
