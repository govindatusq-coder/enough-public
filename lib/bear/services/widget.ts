// What the iPhone home-screen and lock-screen widget shows: her open jobs (resting routines left out, so a clear list reads as
// clear), soonest first, a handful at most. The phone works out "today" itself, so the widget is right after midnight too.
// Titles go to the home-screen widget only; the lock-screen ones show a count, never what the jobs are.
import type {BearStore} from '../store/store.ts';
import {openTasks} from '../board/service.ts';

export interface WidgetDigest{v:1;count:number;items:{id:string;title:string;dueAt:string|null}[];at:string}
export async function widgetDigest(store:BearStore,now=new Date()):Promise<WidgetDigest>{
 const open=(await openTasks(store,{now})).filter(t=>!t.wishlist&&t.listId!=='aspire'&&t.sharedOut?.mode!=='transfer');
 const far='9999-12-31';
 const sorted=[...open].sort((a,b)=>(a.dueAt||far).localeCompare(b.dueAt||far)||((a.rank??0)-(b.rank??0))||a.createdAt.localeCompare(b.createdAt));
 return {v:1,count:open.length,items:sorted.slice(0,6).map(t=>({id:t.id,title:String(t.title||'').slice(0,80),dueAt:t.dueAt})),at:now.toISOString()};
}
