// Routing cases the list router alone can't settle because they need what's already there (Load_Bear_Agent_Architecture,
// "Routing cases" 9, 10, 14, 16, 17, 18, 21, 22). Each returns null when it doesn't apply, so the capture carries on as before.
import {stamp,type BearStore} from '../store/store.ts';
import type {Capture,Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {completeSchema,completeTask} from '../services/completion.ts';
import {sortOne} from '../services/sorter.ts';
import {listsOf} from '../board/logic.ts';
import {createOne,openTasks} from '../board/service.ts';
import {applyRoute,type Routed} from '../lists/service.ts';

export interface ListOp{say:string;routed?:Routed|null;taskId?:string|null}
const DAYS='(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?';
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9 ]+/g,' ').replace(/\s+/g,' ').trim();
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const items=(s:string)=>s.split(/,\s*|\s+and\s+/).map(x=>x.replace(/^(?:the|a|an|some)\s+/i,'').replace(/[.!?]+$/,'').trim()).filter(Boolean);
const keep=(store:BearStore,text:string)=>store.insert('captures',stamp<Capture>(store.userId,{method:'text',status:'verified',text,documentId:null,extractionId:null,error:null,isDemo:false}));
async function inLists(store:BearStore){const p=await ensureProfile(store);const lists=listsOf(p);const open=await openTasks(store);return {p,lists,open,listed:open.filter(t=>t.listId&&lists.some(l=>l.id===t.listId))};}

export async function listOp(store:BearStore,text:string,today:string,now:Date):Promise<ListOp|null>{
 const t=text.trim();if(t.length>400)return null;

 // 21. A tentative reflection commits her to nothing: kept in her words, no tasks.
 const sentences=t.split(/(?<=[.?!])\s+/).filter(Boolean);
 if(sentences.length&&sentences.every(x=>/\?$|\b(wondering|maybe|not sure|thinking about|might|whether|perhaps)\b/i.test(x))&&!/\b(need to|have to|must|remind me|book|call|buy|pay|email|text|order)\b/i.test(t)&&/\b(wondering|maybe|not sure|whether|perhaps)\b/i.test(t)){
  await keep(store,t);return {say:'Noted, just as you said it. No plans made from it.'};}

 // 14. "Did I say eggs and milk already?" answers from what's there; nothing new is written.
 const ask=/^(?:did|have)\s+i\s+(?:already\s+)?(?:say|said|add|added|put|mention(?:ed)?|got)\s+(.+?)(?:\s+already)?(?:\s+on\s+(?:the\s+)?list)?\s*\??$/i.exec(t);
 if(ask){const {lists,open}=await inLists(store);const want=items(ask[1]);
  const found=want.map(w=>({w,t:open.find(x=>norm(x.title)===norm(w)||norm(x.title).includes(norm(w)))}));
  const where=(x:Task)=>lists.find(l=>l.id===x.listId)?.title||'My Brain Dump';
  const yes=found.filter(f=>f.t),no=found.filter(f=>!f.t);
  return {say:yes.length===found.length?`Yes: ${yes.map(f=>f.w).join(' and ')} ${yes.length===1?'is':'are'} already on ${[...new Set(yes.map(f=>where(f.t!)))].join(' and ')}.`
   :yes.length?`${yes.map(f=>cap(f.w)).join(' and ')} ${yes.length===1?'is':'are'} on ${where(yes[0].t!)}; ${no.map(f=>f.w).join(' and ')} ${no.length===1?'isn’t':'aren’t'} yet.`:`Not yet: ${no.map(f=>f.w).join(' and ')} ${no.length===1?'isn’t':'aren’t'} on any list.`};}

 // 9. "I already packed the hat. Still need the torch." ticks off just that member.
 const done=/\b(?:i(?:'ve|’ve| have)?\s+)?already\s+(?:packed|got|bought|sorted|have|did|done)\s+(?:the\s+)?([a-z][a-z ]*?)(?:[.,;!]|$)/i.exec(t);
 if(done){const {listed,lists}=await inLists(store);const hit=listed.filter(x=>norm(x.title)===norm(done[1]));
  if(hit.length===1){await completeTask(store,completeSchema.parse({taskId:hit[0].id,method:null}),now);await keep(store,t);
   const still=/\bstill\s+need\s+(?:the\s+)?([a-z][a-z ]*?)(?:[.,;!]|$)/i.exec(t)?.[1];const l=lists.find(x=>x.id===hit[0].listId);
   return {say:`Ticked off ${hit[0].title.toLowerCase()} in ${l?.title}.${still?` ${cap(still)} is still to do.`:''}`,taskId:hit[0].id};}}

 // 10. "Actually blue ribbon, not red." corrects the one matching member; never a second errand.
 const fix=/^actually,?\s+(.+?),?\s+not\s+(?:the\s+)?(.+?)[.!]?$/i.exec(t);
 if(fix){const {listed}=await inLists(store);const to=fix[1].trim(),from=fix[2].trim();const noun=norm(to).split(' ').slice(-1)[0];
  const hit=listed.filter(x=>norm(x.title).includes(norm(from))&&norm(x.title).includes(noun));
  if(hit.length===1){const title=cap(norm(hit[0].title).replace(norm(from),norm(to).replace(new RegExp(`\\s*${noun}$`),'')).replace(/\s+/g,' ').trim());
   const next=title.toLowerCase().includes(noun)?title:cap(to);await store.update('tasks',hit[0].id,{title:next});await keep(store,t);return {say:`Changed to “${next}”.`,taskId:hit[0].id};}}

 // 16. "Add the receipt to the claim" with two claims: the item is held and she picks; Bear never guesses.
 const add=/^(?:please\s+)?add\s+(?:the\s+|a\s+|an\s+)?(.+?)\s+to\s+(?:the|my)\s+(.+?)[.!]?$/i.exec(t);
 if(add){const {lists}=await inLists(store);const target=norm(add[2]);const fits=lists.filter(l=>norm(l.title).split(' ').some(w=>w.length>3&&target.split(' ').includes(w)));
  if(fits.length>1){const cap0=await keep(store,t);
   const routed=await applyRoute(store,{kind:'route',loose:[],groups:[{action:'suggest',options:fits.map(l=>({id:l.id,title:l.title})),title:add[2],icon:'🗂️',members:[{title:cap(add[1]),due:null,call:false}],why:'two lists fit'}]},{captureId:cap0.id,today,now,create:(x,listId,rank)=>createOne(store,x,cap0.id,today,rank,listId,now)});
   return {say:`Which ${add[2]}? I’ve kept the ${add[1]} safe until you pick.`,routed};}}

 // 17. Cover: who takes which day, tentative or accepted, kept on the cover list.
 const covers=[...t.matchAll(new RegExp(`\\b([A-Z][a-z]+)\\s+(can take|could take|can do|could do|has agreed to|agreed to|will take|is taking|said yes to|has said yes to)\\s+${DAYS}\\b([^.]*)`,'gi'))];
 if(covers.length){const {lists}=await inLists(store);const l=lists.find(x=>/\b(cover|care|childcare|minding)\b/i.test(x.title));
  if(l){const cap0=await keep(store,t);const members=covers.map(m=>{const day=cap(m[3].toLowerCase().replace(/^tues$/,'tue'));const full={mon:'Monday',tue:'Tuesday',tues:'Tuesday',wed:'Wednesday',wednes:'Wednesday',thu:'Thursday',thur:'Thursday',thurs:'Thursday',fri:'Friday',sat:'Saturday',satur:'Saturday',sun:'Sunday'}[m[3].toLowerCase()]||day;
    const tentative=/\b(if|maybe|might|could|can)\b/i.test(m[2]+m[4])&&!/\bagreed|said yes|will\b/i.test(m[2]);return {title:`${full}: ${m[1]}, ${tentative?'tentative':'accepted'}`,due:null,call:false};});
   const routed=await applyRoute(store,{kind:'route',loose:[],groups:[{action:'append',listId:l.id,title:l.title,icon:'🧸',members,explicit:true,why:'cover'}]},{captureId:cap0.id,today,now,create:(x,listId,rank)=>createOne(store,x,cap0.id,today,rank,listId,now)});
   return {say:`Added to ${l.title}: ${members.map(m=>m.title).join('; ')}. Only an accepted day counts as covered.`,routed};}}

 // 18. Constraints alone ("No peanuts, under $15, delivered by Friday") describe the thing she just told Bear about.
 const parts=t.replace(/[.!]$/,'').split(/,\s*|;\s*/).map(x=>x.trim()).filter(Boolean);
 if(parts.length>=2&&parts.every(x=>/^(no|not|without|under|less than|max(?:imum)?|at most|budget|delivered|deliver|arrive|by|before|gluten|nut|dairy|vegan|organic|size|colour|color|only)\b/i.test(x))){
  const open=(await openTasks(store)).filter(x=>Date.parse(x.createdAt)>=now.getTime()-45*60000).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  if(open[0]){const x=open[0];const notes=[x.notes||'',`Constraints: ${parts.join('; ')}`].filter(Boolean).join('\n').slice(0,1000);const due=sortOne(t,today).deadline;
   await store.update('tasks',x.id,{notes,...(due&&!x.dueAt?{dueAt:due}:{})});await keep(store,t);return {say:`Added to “${x.title}”: ${parts.join(', ')}.`,taskId:x.id};}}

 // 22. "Those three are for Nia's moon picnic: glow sticks, silver cups, star biscuits." Her words name the list.
 const named=/^(?:those|these|they)(?:\s+\w+)?\s+(?:are|is|go)\s+for\s+(.+?):\s*(.+)$/i.exec(t)||/^for\s+(.+?):\s*(.+)$/i.exec(t);
 if(named){const members=items(named[2]);if(members.length>=2){const cap0=await keep(store,t);const {lists}=await inLists(store);const title=named[1].trim().replace(/^the\s+/i,'');
  const same=lists.find(l=>norm(l.title)===norm(title));
  const routed=await applyRoute(store,{kind:'route',loose:[],groups:[{action:same?'append':'create',listId:same?.id||null,title:cap(title),icon:'🗒️',members:members.map(m=>({title:cap(m),due:null,call:false})),explicit:true,why:'named'}]},{captureId:cap0.id,today,now,create:(x,listId,rank)=>createOne(store,x,cap0.id,today,rank,listId,now)});
  return {say:'',routed};}}
 return null;
}
