// Saving something given to Bear from the iPhone share sheet. The phone gives every share an id (made when she tapped Save, and
// written to the shared app container before the sheet closed), so:
//   - a retry of the same share (the app was closed mid-way, the network dropped) returns what was already saved, never twice;
//   - sharing the same thing again on purpose is a new id, and goes through like any new capture;
//   - the confirmation can open exactly what was saved (the list, the responsibility, or the kept notice).
// It goes through Drop Bear's own path (the agent first, then lists, then Bear's reading), with her list choice applied.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Capture} from '../domain/types.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {ensureProfile} from '../services/profile.ts';
import {unload} from '../board/service.ts';
import {agentIntake} from '../agent/service.ts';
import {applyChoices} from './preview.ts';
import {listsOf} from '../board/logic.ts';

export const shareCommitSchema=z.object({
 captureId:z.string().regex(/^[0-9A-Fa-f-]{36}$/),
 text:z.string().max(12000),
 choices:z.array(z.object({group:z.number().int().min(0).max(20),listId:z.string().max(80).nullable(),title:z.string().max(40).nullable().optional()}).strict()).max(10).default([]),
 source:z.object({app:z.string().max(80).nullable(),url:z.string().max(2000).nullable(),sharedAt:z.string().datetime({offset:true}),originalAt:z.string().datetime({offset:true}).nullable(),kind:z.enum(['text','url','image','pdf'])}).strict(),
}).strict();
export type ShareCommit=z.infer<typeof shareCommitSchema>;
export interface ShareResult{state:'saved'|'already'|'in_progress'|'needs_file';dest:string|null;summary:string|null}
const PENDING_MS=2*60000;

async function mark(store:BearStore,id:string,patch:{state:'pending'|'done';dest:string|null;summary:string|null},now:Date){
 const p=await ensureProfile(store);const list=(p.nativeCaptures||[]).filter(x=>x.id!==id);
 await store.update('profiles',p.id,{nativeCaptures:[...list,{id,at:now.toISOString(),...patch}].slice(-100),revision:p.revision+1});
}
export async function shareStatus(store:BearStore,id:string){return (await ensureProfile(store)).nativeCaptures?.find(x=>x.id===id)||null;}

export async function commitShare(store:BearStore,provider:StructuredModelProvider|null,input:ShareCommit,deps:Parameters<typeof agentIntake>[2]['deps'],now=new Date()):Promise<ShareResult>{
 const seen=await shareStatus(store,input.captureId);
 if(seen?.state==='done')return {state:'already',dest:seen.dest,summary:seen.summary};
 if(seen?.state==='pending'&&now.getTime()-Date.parse(seen.at)<PENDING_MS)return {state:'in_progress',dest:null,summary:null};
 const text=input.text.trim();
 await mark(store,input.captureId,{state:'pending',dest:null,summary:null},now);
 // A photo or PDF that goes the document way: the app uploads the file through the usual path, then reports where it landed
 // (finishShare). Until then a retry is told it's in progress, so it is never uploaded twice.
 if(!text)return {state:'needs_file',dest:null,summary:null};
 const source:NonNullable<Capture['source']>={via:'share_sheet',...input.source};
 let dest:string|null=null,summary:string|null=null;
 // The agent first (a reply with a time, a notice needing nothing, a reschedule), exactly as Drop Bear does, unless she already
 // picked a list in the share sheet (then it's a list, and the list path honours her pick).
 const ag=!input.choices.length&&text.length<=1500?await agentIntake(store,text,{via:'text',deps},now):null;
 if(ag){
  summary=ag.say;
  if(ag.routed?.groups?.[0]?.listId)dest=`/bear/brain?open=${encodeURIComponent(ag.routed.groups[0].listId)}`;
  else if(ag.taskId)dest=`/bear/brain/${encodeURIComponent(ag.taskId)}`;
  // A kept notice (no action needed): find the capture the agent kept, note where it came from, and open it.
  const caps=(await store.list('captures')).filter(c=>c.text===text&&Date.parse(c.createdAt)>=now.getTime()-60000);
  const cap=caps.sort((a,b)=>b.createdAt.localeCompare(a.createdAt))[0];
  if(cap){await store.update('captures',cap.id,{source});if(!dest)dest=`/bear/saved/${encodeURIComponent(cap.id)}`;}
 }else{
  const profile=await ensureProfile(store);const lists=listsOf(profile);
  const r=await unload(store,provider,{text,via:'text'},now,{source,adjust:d=>applyChoices(d,input.choices,lists)});
  const g=r.routed?.groups.find(x=>x.listId);
  dest=g?.listId?`/bear/brain?open=${encodeURIComponent(g.listId)}`:r.added[0]?`/bear/brain/${encodeURIComponent(r.added[0].id)}`:r.already[0]?`/bear/brain/${encodeURIComponent(r.already[0].id)}`:`/bear/saved/${encodeURIComponent(r.dumpId)}`;
  const parts=[...(r.routed?.groups||[]).filter(x=>x.listId).map(x=>`${x.created?'Started':'Added to'} ${x.title}`),...(r.added.length?[`${r.added.length} task${r.added.length===1?'':'s'}`]:[])];
  summary=parts.join(' · ')||'Saved';
 }
 await mark(store,input.captureId,{state:'done',dest,summary},now);
 return {state:'saved',dest,summary};
}

// The document path finished for a shared photo or PDF: remember where it landed, so a retry or the confirmation opens it.
export async function finishShare(store:BearStore,id:string,dest:string|null,summary:string|null,now=new Date()){
 const seen=await shareStatus(store,id);if(seen?.state==='done')return seen;
 await mark(store,id,{state:'done',dest,summary},now);return shareStatus(store,id);
}
