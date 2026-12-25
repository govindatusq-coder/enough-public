// Lighten Load, her load at a glance: four groups, each thing in one only.
//  Still waiting  on someone or something (a reply, a wait she named, someone she asked): nothing for her to do yet
//  Ready for you  Bear has done its part (a draft, steps, a shortlist): she only checks it
//  Due now        past its date, today or tomorrow
//  Hand it off    someone else could do it (she said so, or it's theirs to do): one tap to ask them
// A wait comes first (there's nothing to do while waiting), then what Bear has ready, then what's due. Built from what Bear
// already knows about each job; nothing is sent, booked or bought from here.
import {aiConsented} from '../ai/consent.ts';
import type {Task} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {openTasks} from '../board/service.ts';
import {brainView,type BrainItem} from './service.ts';
import {missedAll,type Missed} from './missed.ts';
import {ensureProfile} from '../services/profile.ts';
import {todayISO} from '../domain/dates.ts';
import {isStockMessage,realWork,bearMayShow} from './plan.ts';
import {binsLine} from '../understand/routine-settings.ts';

export type LoadGroupKey='ready'|'due'|'handoff'|'waiting';
export interface LoadItem{id:string;title:string;line:string;who:string|null;
 /** Ready for you: what Bear made can be set aside from here ("Dismiss"). */dismiss?:boolean;
 /** Ready for you: Bear's draft, to send from her own Mail or Messages in one tap. */
 draft?:{to:string;subject:string;body:string}|null}
export interface LoadGroup{key:LoadGroupKey;title:string;count:number;items:LoadItem[];/** Every job in the group (for Dismiss all). */allIds?:string[]}

export const GROUP_TITLES:Record<LoadGroupKey,string>={ready:'Ready for you',due:'Due now',handoff:'Hand it off',waiting:'Still waiting'};
const ORDER:LoadGroupKey[]=['ready','due','handoff','waiting'];
const DUE=new Set(['Past its date','Needed today','Needed tomorrow']);
const SHOWN=5;

const asked=(t:Task)=>t.sharedOut&&!['declined','done'].includes(t.sharedOut.status||'invited')?t.sharedOut.to
 :t.delegation&&['SENT','ACCEPTED'].includes(t.delegation.status)?t.delegation.to:null;  // sent and not answered no, or said yes
// Ready for you means Bear has done real work she can see on the job's page (rre/plan.ts realWork). Steps the AI suggested
// when a job was first read are never shown there, so they don't count. Bear's stock "could you take care of …" message is a
// way to hand it on, not work done for her to check.
const handOnDraft=(t:Task|undefined)=>isStockMessage(t?.rre?.execution?.prepared);

/** Which group a job is in, and the line that says why, or null when it's in none. Pure. */
export function groupOf(item:BrainItem,task:Task|undefined,aiOn=true):{key:LoadGroupKey;line:string;who:string|null}|null{
 if(item.status==='completed')return null;
 const cond=task?.understood?.condition||null;const to=task?asked(task):null;
 if(item.status==='waiting'||task?.readiness==='waiting'||to)
  return {key:'waiting',line:to?`Asked ${to}`:cond?`Waiting for: ${cond}`:item.statusLabel||'Waiting',who:to};
 const handOn=handOnDraft(task);
 // What Bear made by itself is only offered when Bear's AI is on or she asked Bear to do this job.
 const work=task&&bearMayShow(task,aiOn)?task.rre?.execution?.prepared||null:null;
 if(realWork(work)||(item.status==='awaiting_approval'&&!work))return {key:'ready',line:'Bear has got this ready for you to check',who:null};
 // The bins say which ones go out ("Needed today · Red general waste + Yellow recycling"), once Bear knows the weeks.
 if(item.reason&&DUE.has(item.reason)){const bins=task?binsLine(task):null;return {key:'due',line:bins?`${item.reason} · ${bins}`:item.reason,who:null};}
 const owner=task?.understood?.owner;
 const ready=handOn?'. Bear has the message ready':'';
 if(owner&&owner.kind!=='child')return {key:'handoff',line:`${owner.who} could take this${ready}`,who:owner.who};
 if(task?.understood?.load==='coordinative')return {key:'handoff',line:`Someone else could do this${ready}`,who:null};
 return null;
}

/** The four groups, in order, from Bear Brain's items and the open jobs. Empty groups are left out. Pure. */
export function groupLoad(items:BrainItem[],tasks:Map<string,Task>,aiOn=true):LoadGroup[]{
 const by:Record<LoadGroupKey,(LoadItem&{when:string|null;at:string})[]>={ready:[],due:[],handoff:[],waiting:[]};
 const seen=new Set<string>();
 for(const i of items){if(seen.has(i.id))continue;seen.add(i.id);
  const t=tasks.get(i.id);const g=groupOf(i,t,aiOn);
  if(g)by[g.key].push({id:i.id,title:i.title,line:g.line,who:g.who,when:i.when,at:i.createdAt,draft:g.key==='ready'&&t?.rre?.execution?.prepared?.draft?.body?t.rre.execution.prepared.draft:null,
   dismiss:g.key==='ready'&&!!t?.rre?.execution?.prepared});}
 return ORDER.filter(k=>by[k].length).map(k=>{
  const list=by[k].sort((a,b)=>k==='due'?(a.when||'9999').localeCompare(b.when||'9999'):String(b.at).localeCompare(String(a.at)));
  return {key:k,title:GROUP_TITLES[k],count:list.length,allIds:list.map(i=>i.id),items:list.slice(0,SHOWN).map(({id,title,line,who,draft,dismiss})=>({id,title,line,who,...(draft?{draft}:{}),...(dismiss?{dismiss}:{})}))};});
}

export async function loadGroups(store:BearStore,now=new Date()):Promise<LoadGroup[]>{return (await loadView(store,now)).groups;}
/** The groups, plus the routines with missed days Bear can skip in one tap (Skip missed days, lib/bear/rre/missed.ts). */
export async function loadView(store:BearStore,now=new Date()):Promise<{groups:LoadGroup[];missed:Missed[]}>{
 const [b,open,profile]=await Promise.all([brainView(store,now),openTasks(store),ensureProfile(store)]);
 const today=todayISO(profile.lifeRhythm?.timezone||'Australia/Sydney',now);
 const hidden=new Set((profile.lightenHidden||[]).map(h=>`${h.group}:${h.id}`));
 const aiOn=aiConsented(profile);
 const items=b.items.filter(i=>{const g=groupOf(i,open.find(t=>t.id===i.id),aiOn);return !g||!hidden.has(`${g.key}:${i.id}`);});
 return {groups:groupLoad(items,new Map(open.map(t=>[t.id,t])),aiOn),missed:missedAll(open,today).filter(m=>!hidden.has(`missed:${m.id}`))};
}

/** Dismiss from Lighten Load: hidden from that group (the job stays in Bear Brain); undo brings it back. The newest 300 are kept. */
export async function hideFromLoad(store:BearStore,ids:string[],group:string,undo=false,now=new Date()):Promise<void>{
 const p=await ensureProfile(store);const drop=new Set(ids.map(id=>`${group}:${id}`));
 const kept=(p.lightenHidden||[]).filter(h=>!drop.has(`${h.group}:${h.id}`));
 const next=undo?kept:[...kept,...ids.map(id=>({id,group,at:now.toISOString()}))].slice(-300);
 await store.update('profiles',p.id,{lightenHidden:next});
}
