// Drop Bear's list routing, applied: start or reuse her lists, file each member as one ordinary task, keep anything
// ambiguous safe until she picks a list, remember where this capture went (for "oh, and bananas" and for Undo), and never
// duplicate on a retry. Lists are her ordinary Bear Brain lists; members are her ordinary tasks.
import {newId,type BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {sortOne,type Sorted} from '../services/sorter.ts';
import {listsOf,STARTER_LISTS,type BearList} from '../board/logic.ts';
import {isKnownList} from '../adaptive/lists.ts';
import type {Group,RecentRoute,RouteDecision,RouteList} from './router.ts';
import {finishedNamed,restoreList} from './archive.ts';

const MAX_LISTS=40;
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const STARTER=new Set(STARTER_LISTS.map(l=>l.id));
export type Create=(s:Sorted,listId:string|null,rank:number)=>Promise<Task>;
export interface RoutedGroup{listId:string|null;title:string;created:boolean;added:{id:string;title:string}[];already:{id:string;title:string}[];
 options?:{id:string;title:string}[];updated?:{id:string;title:string}|null}
export interface Routed{captureId:string;groups:RoutedGroup[]}

async function openTasks(store:BearStore){return store.list('tasks',{where:[{column:'status',value:'open'}]});}
// Her lists as the router sees them: each with what's in it now, and whether it's a "how/when" view (Phone Calls, Night
// Time, When I Have Time...) rather than a concrete collection. Views are never chosen for a collection by inference.
export async function routingContext(store:BearStore):Promise<{lists:RouteList[];recent:RecentRoute|null}>{
 const profile=await ensureProfile(store);const open=await openTasks(store);
 const lists=listsOf(profile).map(l=>({id:l.id,title:l.title,preference:STARTER.has(l.id)||isKnownList(l.id),members:open.filter(t=>t.listId===l.id).map(t=>t.title)}));
 return {lists,recent:profile.lastRoute??null};
}

export async function applyRoute(store:BearStore,decision:Extract<RouteDecision,{kind:'route'}>,o:{captureId:string;today:string;now:Date;create:Create}):Promise<Routed>{
 const profile=await ensureProfile(store);let lists:BearList[]=listsOf(profile);
 const open=await openTasks(store);const out:RoutedGroup[]=[];const created:string[]=[],taskIds:string[]=[],pending:string[]=[];let last:string|null=null;
 const rankAfter=(listId:string|null)=>{const r=open.filter(t=>(t.listId??null)===listId).map(t=>t.rank??0);return r.length?Math.max(...r)+1:0;};
 const make=async(m:{title:string;due:string|null;call:boolean},listId:string|null,rank:number)=>{
  const s=sortOne(m.title,o.today);
  const t=await o.create({...s,title:m.title,deadline:m.due??s.deadline,deadlineSource:(m.due??s.deadline)?'stated':null},listId,rank);
  // A call inside an event list also shows in Phone Calls, as the same task.
  if(m.call&&listId&&listId!=='calls'&&lists.some(l=>l.id==='calls')){await store.update('tasks',t.id,{alsoIn:['calls']});}
  open.push({...t,listId});return t;
 };
 for(const g of decision.groups as Group[]){
  if(g.action==='update'){
   const t=open.find(x=>x.listId===g.listId&&x.title===g.match);
   if(t){await store.update('tasks',t.id,{title:g.to.slice(0,120)});last=g.listId;}
   out.push({listId:g.listId,title:lists.find(l=>l.id===g.listId)?.title||'',created:false,added:[],already:[],updated:t?{id:t.id,title:g.to}:null});continue;
  }
  if(g.action==='suggest'){
   // Two of her lists fit equally: the things are kept safe in My Brain Dump until she picks one.
   const added:RoutedGroup['added']=[];let rank=rankAfter(null);
   for(const m of g.members){const same=open.find(x=>!x.listId&&norm(x.title)===norm(m.title));if(same){added.push({id:same.id,title:same.title});pending.push(same.id);continue;}
    const t=await make(m,null,rank++);added.push({id:t.id,title:t.title});pending.push(t.id);}
   out.push({listId:null,title:g.title,created:false,added,already:[],options:g.options});continue;
  }
  let listId=g.listId;let isNew=false;
  if(g.action==='create'||!listId){
   // A retry, or the same title said again, finds the list it already made rather than starting a second one.
   const same=lists.find(l=>norm(l.title)===norm(g.title));
   // New jobs for a list that finished and put itself away bring it back, with what was done before.
   const finished=same?null:finishedNamed(await ensureProfile(store),g.title);
   const back=!same&&finished&&lists.length<MAX_LISTS?await restoreList(store,finished.id):null;
   if(same)listId=same.id;
   else if(back){listId=back.id;lists=[...lists,back];}
   else if(lists.length<MAX_LISTS){
    listId=newId();isNew=true;lists=[...lists,{id:listId,title:g.title.slice(0,40),icon:g.icon,order:(lists.length?Math.max(...lists.map(l=>l.order)):0)+1}];
    await store.update('profiles',profile.id,{lists});created.push(listId);
   }else listId=null;
  }
  // A sub-list (Gift ideas → Peter): kept on the list, so it shows even before anything is in it.
  const sub=g.sub?g.sub.trim().slice(0,40):null;
  if(sub&&listId){const l=lists.find(x=>x.id===listId);if(l&&!(l.subs||[]).some(x=>norm(x)===norm(sub))){lists=lists.map(x=>x.id===listId?{...x,subs:[...(x.subs||[]),sub]}:x);await store.update('profiles',profile.id,{lists});}}
  const subOf=(n:string|null|undefined)=>sub?(lists.find(x=>x.id===listId)?.subs||[]).find(x=>norm(x)===norm(sub))||sub:n??null;
  const added:RoutedGroup['added']=[],already:RoutedGroup['already']=[];let rank=rankAfter(listId);
  for(const m of g.members){
   // Deduplicate by list and item: a retry or a repeat while it's still on the list adds nothing. Once ticked off,
   // the same thing can be added again on another day.
   const same=open.find(x=>(x.listId??null)===listId&&norm(x.title)===norm(m.title)&&(!sub||norm(x.subList||'')===norm(sub)));
   if(same){already.push({id:same.id,title:same.title});continue;}
   const t=await make(m,listId,rank++);added.push({id:t.id,title:t.title});if(listId)taskIds.push(t.id);
   if(sub&&listId){const name=subOf(null);await store.update('tasks',t.id,{subList:name});const o=open.find(x=>x.id===t.id);if(o)o.subList=name;}
  }
  // A master list takes in what's added to it: next time, it comes back with the rest of her regulars.
  {const l=lists.find(x=>x.id===listId);if(l?.master&&added.length){const regs=[...(l.regulars||[])];for(const a of added)if(!regs.some(r=>norm(r)===norm(a.title)))regs.push(a.title);
   if(regs.length!==(l.regulars||[]).length){lists=lists.map(x=>x.id===listId?{...x,regulars:regs.slice(0,80)}:x);await store.update('profiles',profile.id,{lists});}}}
  out.push({listId,title:(lists.find(l=>l.id===listId)?.title||g.title)+(sub?`: ${subOf(null)}`:''),created:isNew,added,already});if(listId)last=listId;
 }
 await store.update('captures',o.captureId,{routing:{created,taskIds,pending}});
 if(last)await store.update('profiles',profile.id,{lastRoute:{listId:last,at:o.now.toISOString()}});
 return {captureId:o.captureId,groups:out};
}

// Undo the grouping: the things stay (back in My Brain Dump, exactly as captured); a list this capture started goes away
// only if nothing else is in it; things already on a list before this capture are never touched.
export async function undoRouting(store:BearStore,captureId:string){
 const cap=await store.get('captures',captureId);const r=cap?.routing;if(!cap||!r||r.undone)return {moved:0,removed:0};
 let moved=0;
 for(const id of [...r.taskIds,...r.pending]){const t=await store.get('tasks',id);if(t&&t.status==='open'&&(t.listId||t.alsoIn?.length)){await store.update('tasks',id,{listId:null,alsoIn:null});moved++;}}
 const profile=await ensureProfile(store);const open=await openTasks(store);let removed=0;
 const keep=listsOf(profile).filter(l=>{const gone=r.created.includes(l.id)&&!open.some(t=>t.listId===l.id);if(gone)removed++;return !gone;});
 if(removed)await store.update('profiles',profile.id,{lists:keep});
 if(profile.lastRoute&&r.created.includes(profile.lastRoute.listId))await store.update('profiles',profile.id,{lastRoute:null});
 await store.update('captures',captureId,{routing:{...r,undone:true}});
 return {moved,removed};
}

// She picked the list for things Bear wasn't sure about.
export async function chooseList(store:BearStore,captureId:string,listId:string,now=new Date()){
 const cap=await store.get('captures',captureId);const r=cap?.routing;const profile=await ensureProfile(store);
 if(!cap||!r||!listsOf(profile).some(l=>l.id===listId))return {moved:0};
 const open=await openTasks(store);let rank=Math.max(-1,...open.filter(t=>t.listId===listId).map(t=>t.rank??0))+1;let moved=0;
 for(const id of r.pending){const t=open.find(x=>x.id===id);if(!t)continue;
  if(open.some(x=>x.listId===listId&&x.id!==t.id&&norm(x.title)===norm(t.title))){continue;}
  await store.update('tasks',id,{listId,rank:rank++,suggestion:null});moved++;}
 await store.update('captures',captureId,{routing:{...r,taskIds:[...r.taskIds,...r.pending],pending:[]}});
 await store.update('profiles',profile.id,{lastRoute:{listId,at:now.toISOString()}});
 return {moved};
}
