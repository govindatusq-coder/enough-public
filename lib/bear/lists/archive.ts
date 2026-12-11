// A list of related jobs puts itself away once everything on it is done, so finished work stops taking up room. If Bear is
// still suggesting what usually comes next (put the training times in the calendar), the list waits two days so she can
// add it or say it isn't needed. A put-away list is kept under Finished lists in Bear Brain, with Bring back; ticking a job
// back to not done, or new jobs with the same name, bring it back with its history.
//
// Only lists that track progress are ever put away: never a shopping list, a view like Night Time, or an empty list.
import type {Profile} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {listsOf,type BearList} from '../board/logic.ts';
import type {ListProgress} from './progress.ts';

export const SUGGESTION_GRACE_DAYS=2;
const KEEP=30;// the most finished lists kept to bring back
type Archived=NonNullable<Profile['archivedLists']>[number];

// Is this list finished and ready to put away now?
export function readyToArchive(p:ListProgress,now:Date):boolean{
 if(!p.tracks||!p.allDone||!p.done.length)return false;
 if(!p.suggest.length)return true;
 const last=p.done.reduce((m,d)=>d.at>m?d.at:m,'');
 return !!last&&now.getTime()-Date.parse(last)>=SUGGESTION_GRACE_DAYS*86400000;
}

// Put these lists away (from her lists to Finished lists). Returns the ones put away.
export async function archiveLists(store:BearStore,finished:{list:BearList;done:number}[],now:Date):Promise<{id:string;title:string}[]>{
 if(!finished.length)return [];
 const profile=await ensureProfile(store);const ids=new Set(finished.map(f=>f.list.id));
 const lists=listsOf(profile);if(!lists.some(l=>ids.has(l.id)))return [];
 const put:Archived[]=finished.filter(f=>lists.some(l=>l.id===f.list.id)).map(f=>({id:f.list.id,title:f.list.title,icon:f.list.icon,archivedAt:now.toISOString(),done:f.done}));
 const archivedLists=[...put,...(profile.archivedLists||[]).filter(a=>!ids.has(a.id))].slice(0,KEEP);
 // Advice about a finished list is no longer needed; what she dismissed for it is kept in case it comes back.
 const coach={...(profile.listCoach||{})};for(const id of ids)if(coach[id])coach[id]={...coach[id],advice:null};
 await store.update('profiles',profile.id,{lists:lists.filter(l=>!ids.has(l.id)),archivedLists,listCoach:coach,
  ...(profile.lastRoute&&ids.has(profile.lastRoute.listId)?{lastRoute:null}:{})});
 return put.map(a=>({id:a.id,title:a.title}));
}

// Bring a finished list back, as it was, at the end of her lists. Returns it, or null if there's no such finished list.
export async function restoreList(store:BearStore,listId:string):Promise<BearList|null>{
 const profile=await ensureProfile(store);const a=(profile.archivedLists||[]).find(x=>x.id===listId);if(!a)return null;
 const lists=listsOf(profile);if(lists.some(l=>l.id===listId))return lists.find(l=>l.id===listId)!;
 const back:BearList={id:a.id,title:a.title,icon:a.icon,order:(lists.length?Math.max(...lists.map(l=>l.order)):0)+1};
 await store.update('profiles',profile.id,{lists:[...lists,back],archivedLists:(profile.archivedLists||[]).filter(x=>x.id!==listId)});
 return back;
}
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
// A finished list with this name, if she has one (new netball jobs reopen Netball rather than starting a second one).
export const finishedNamed=(profile:Pick<Profile,'archivedLists'>,title:string)=>(profile.archivedLists||[]).find(a=>norm(a.title)===norm(title))||null;
