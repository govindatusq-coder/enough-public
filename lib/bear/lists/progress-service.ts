// Progress on her lists of related jobs, from her store: open jobs, the ones ticked off lately, and what to do next.
import type {Task} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import type {BearList} from '../board/logic.ts';
import {STARTER_LISTS} from '../board/logic.ts';
import {isKnownList} from '../adaptive/lists.ts';
import {DONE_DAYS,listProgress,toDone,toItem,type ListProgress} from './progress.ts';
import type {Profile} from '../domain/types.ts';

const STARTER=new Set(STARTER_LISTS.map(l=>l.id));
// Night Time, Phone Calls, When I Have Time…: views of how and when, not a piece of work with an end.
export const isView=(id:string)=>STARTER.has(id)||isKnownList(id);

export async function recentlyDone(store:BearStore,now:Date):Promise<Task[]>{
 const since=new Date(now.getTime()-DONE_DAYS*86400000).toISOString();
 try{return (await store.list('tasks',{where:[{column:'status',value:'done'},{column:'updated_at',op:'gte',value:since}]})).filter(t=>!!t.listId&&!t.isDemo&&!t.part);}
 catch{return [];}
}
export function progressFor(list:Pick<BearList,'id'|'title'>,open:{task:Task;waiting:boolean}[],done:Task[],profile:Pick<Profile,'listCoach'>,today:string):ListProgress{
 const coach=profile.listCoach?.[list.id];
 return listProgress({title:list.title,open:open.filter(o=>o.task.listId===list.id).map(o=>toItem(o.task,o.waiting)),done:done.filter(t=>t.listId===list.id).map(toDone),today,view:isView(list.id),advice:coach?.advice??null,dismissed:coach?.dismissed});
}
export async function allProgress(store:BearStore,lists:BearList[],open:{task:Task;waiting:boolean}[],profile:Pick<Profile,'listCoach'>,today:string,now:Date):Promise<Record<string,ListProgress>>{
 const done=await recentlyDone(store,now);const out:Record<string,ListProgress>={};
 for(const l of lists){try{const p=progressFor(l,open,done,profile,today);if(p.tracks)out[l.id]=p;}catch{/* one odd list never stops the rest */}}
 return out;
}
