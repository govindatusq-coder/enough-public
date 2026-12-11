// Lighten Load, her load at a glance: four groups, each thing in one only.
//  Still waiting  on someone or something (a reply, a wait she named, someone she asked): nothing for her to do yet
//  Ready for you  Bear has done its part (a draft, steps, a shortlist): she only checks it
//  Due now        past its date, today or tomorrow
//  Hand it off    someone else could do it (she said so, or it's theirs to do): one tap to ask them
// A wait comes first (there's nothing to do while waiting), then what Bear has ready, then what's due. Built from what Bear
// already knows about each job; nothing is sent, booked or bought from here.
import type {Task} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {openTasks} from '../board/service.ts';
import {brainView,type BrainItem} from './service.ts';
import {missedAll,type Missed} from './missed.ts';
import {ensureProfile} from '../services/profile.ts';
import {todayISO} from '../domain/dates.ts';

export type LoadGroupKey='ready'|'due'|'handoff'|'waiting';
export interface LoadItem{id:string;title:string;line:string;who:string|null;
 /** Ready for you: Bear's draft, to send from her own Mail or Messages in one tap. */
 draft?:{to:string;subject:string;body:string}|null}
export interface LoadGroup{key:LoadGroupKey;title:string;count:number;items:LoadItem[]}

export const GROUP_TITLES:Record<LoadGroupKey,string>={ready:'Ready for you',due:'Due now',handoff:'Hand it off',waiting:'Still waiting'};
const ORDER:LoadGroupKey[]=['ready','due','handoff','waiting'];
const DUE=new Set(['Past its date','Needed today','Needed tomorrow']);
const SHOWN=5;

const asked=(t:Task)=>t.sharedOut&&!['declined','done'].includes(t.sharedOut.status||'invited')?t.sharedOut.to
 :t.delegation&&['SENT','ACCEPTED'].includes(t.delegation.status)?t.delegation.to:null;  // sent and not answered no, or said yes
const hasPrepared=(t:Task)=>{const p=t.prepared?.payload;return !!p&&!!(p.email||p.sms||p.calendar_hold||p.shopping_list?.length||p.steps?.length);};
// Bear's generic "could you take care of …" message (made for any job someone else could do) is a way to hand it on, not work
// done for her to check: it never puts a job in Ready for you on its own.
const handOnDraft=(t:Task|undefined)=>/^A message (?:to hand it on|asking someone to do it)$/.test(t?.rre?.execution?.prepared?.title||'');

/** Which group a job is in, and the line that says why, or null when it's in none. Pure. */
export function groupOf(item:BrainItem,task:Task|undefined):{key:LoadGroupKey;line:string;who:string|null}|null{
 if(item.status==='completed')return null;
 const cond=task?.understood?.condition||null;const to=task?asked(task):null;
 if(item.status==='waiting'||task?.readiness==='waiting'||to)
  return {key:'waiting',line:to?`Asked ${to}`:cond?`Waiting for: ${cond}`:item.statusLabel||'Waiting',who:to};
 const handOn=handOnDraft(task);
 if((item.status==='awaiting_approval'&&!handOn)||(task&&hasPrepared(task)))return {key:'ready',line:'Bear has got this ready for you to check',who:null};
 if(item.reason&&DUE.has(item.reason))return {key:'due',line:item.reason,who:null};
 const owner=task?.understood?.owner;
 const ready=handOn?'. Bear has the message ready':'';
 if(owner&&owner.kind!=='child')return {key:'handoff',line:`${owner.who} could take this${ready}`,who:owner.who};
 if(task?.understood?.load==='coordinative')return {key:'handoff',line:`Someone else could do this${ready}`,who:null};
 return null;
}

/** The four groups, in order, from Bear Brain's items and the open jobs. Empty groups are left out. Pure. */
export function groupLoad(items:BrainItem[],tasks:Map<string,Task>):LoadGroup[]{
 const by:Record<LoadGroupKey,(LoadItem&{when:string|null;at:string})[]>={ready:[],due:[],handoff:[],waiting:[]};
 const seen=new Set<string>();
 for(const i of items){if(seen.has(i.id))continue;seen.add(i.id);
  const t=tasks.get(i.id);const g=groupOf(i,t);
  if(g)by[g.key].push({id:i.id,title:i.title,line:g.line,who:g.who,when:i.when,at:i.createdAt,draft:g.key==='ready'&&t?.rre?.execution?.prepared?.draft?.body?t.rre.execution.prepared.draft:null});}
 return ORDER.filter(k=>by[k].length).map(k=>{
  const list=by[k].sort((a,b)=>k==='due'?(a.when||'9999').localeCompare(b.when||'9999'):String(b.at).localeCompare(String(a.at)));
  return {key:k,title:GROUP_TITLES[k],count:list.length,items:list.slice(0,SHOWN).map(({id,title,line,who,draft})=>({id,title,line,who,...(draft?{draft}:{})}))};});
}

export async function loadGroups(store:BearStore,now=new Date()):Promise<LoadGroup[]>{return (await loadView(store,now)).groups;}
/** The groups, plus the routines with missed days Bear can skip in one tap (Skip missed days, lib/bear/rre/missed.ts). */
export async function loadView(store:BearStore,now=new Date()):Promise<{groups:LoadGroup[];missed:Missed[]}>{
 const [b,open,profile]=await Promise.all([brainView(store,now),openTasks(store),ensureProfile(store)]);
 const today=todayISO(profile.lifeRhythm?.timezone||'Australia/Sydney',now);
 return {groups:groupLoad(b.items,new Map(open.map(t=>[t.id,t]))),missed:missedAll(open,today)};
}
