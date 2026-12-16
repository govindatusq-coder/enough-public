// Her lists put back when they have gone missing while her jobs still belong to them. Only ever adds lists: never removes
// one, never moves or changes a job. A list comes back with the name it had: from Finished lists, Bear's starting lists, or
// the list sets she could choose from. One whose name Bear can't find is brought back as "Restored list" for her to rename.
// With no lists at all and jobs still open, her starting set comes back too.
import type {BearStore} from '../store/store.ts';
import type {Profile} from '../domain/types.ts';
import {ensureProfile} from '../services/profile.ts';
import {STARTER_LISTS,type BearList} from '../board/logic.ts';
import {LIST_SETS,listsForStyle} from '../adaptive/lists.ts';
import {recordBehaviour} from '../services/behaviour.ts';

const OTHER='other';// Bear Brain's own "Everything else": never a list of hers.
export function missingLists(profile:Pick<Profile,'lists'|'archivedLists'|'listStyle'|'family'>,listIds:string[],anyOpen=listIds.length>0):BearList[]{
 const have=profile.lists??null;const lists=have??STARTER_LISTS;const ids=new Set(lists.map(l=>l.id));
 const want=[...new Set(listIds.filter(id=>id&&id!==OTHER&&!ids.has(id)))];
 const out:BearList[]=[];let order=lists.length?Math.max(...lists.map(l=>l.order))+1:0;let unnamed=0;
 // None left at all: the set she started with (her chosen style, or Bear's originals).
 if(have&&!have.length&&anyOpen){
  const style=profile.listStyle&&profile.listStyle!=='custom'?profile.listStyle:'classic';
  for(const l of listsForStyle(style,{children:(profile.family||[]).some(f=>f.relation==='child')})){out.push({...l,order:order++});ids.add(l.id);}
 }
 for(const id of want){if(ids.has(id))continue;
  const archived=(profile.archivedLists||[]).find(a=>a.id===id);
  const known=STARTER_LISTS.find(l=>l.id===id)||LIST_SETS.flatMap(s=>s.lists).find(l=>l.id===id);
  const title=archived?.title||known?.title||(unnamed++?`Restored list ${unnamed}`:'Restored list');
  out.push({id,title,icon:archived?.icon||known?.icon||'📝',order:order++});ids.add(id);
 }
 return out;
}

export async function healLists(store:BearStore,now=new Date()):Promise<BearList[]>{
 const profile=await ensureProfile(store);
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const refs=open.flatMap(t=>[typeof t.listId==='string'?t.listId:'',...(Array.isArray(t.alsoIn)?t.alsoIn:[])]).filter(Boolean);
 const back=missingLists(profile,refs,open.length>0);
 if(!back.length)return [];
 const ids=new Set(back.map(l=>l.id));
 await store.update('profiles',profile.id,{lists:[...(profile.lists??STARTER_LISTS),...back],archivedLists:(profile.archivedLists||[]).filter(a=>!ids.has(a.id))});
 await recordBehaviour(store,'memory',{event:'lists_restored',count:back.length},now).catch(()=>null);
 return back;
}
