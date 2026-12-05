// Searching everything Bear holds, current or completed: by keyword (her words, the title, notes, list items, the list it's in)
// and by due date (overdue, today, this week, the next 30 days, or dates she picks). Read only.
import {z} from 'zod';
import type {BearStore} from '../store/store.ts';
import type {Task} from '../domain/types.ts';
import {ensureProfile} from './profile.ts';
import {todayISO,addDays,parseISODate} from '../domain/dates.ts';
import {listsOf} from '../board/logic.ts';

export const searchQuery=z.object({
 q:z.string().trim().max(120).default(''),
 status:z.enum(['current','completed','all']).default('current'),
 due:z.enum(['any','overdue','today','week','next30','none','range']).default('any'),
 from:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),to:z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
});
export type SearchQuery=z.infer<typeof searchQuery>;
export interface SearchHit{id:string;title:string;status:'current'|'completed';dueAt:string|null;dueTime:string|null;list:{id:string;title:string;icon:string}|null;completedAt:string|null;matched:string|null}

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9$]+/g,' ').trim();
// The end of this week (Sunday), Monday-first as in Australia.
function weekEnd(today:string){const d=parseISODate(today)!;const dow=(d.getDay()+6)%7;return addDays(today,6-dow);}

export async function searchTasks(store:BearStore,q:SearchQuery,now=new Date()):Promise<{results:SearchHit[];total:number}>{
 const profile=await ensureProfile(store);const today=todayISO(profile.lifeRhythm?.timezone||'Australia/Sydney',now);
 const lists=listsOf(profile);const listOf=(id:string|null|undefined)=>lists.find(l=>l.id===id)||null;
 const statuses:Task['status'][]=q.status==='current'?['open']:q.status==='completed'?['done']:['open','done'];
 const tasks=(await store.list('tasks')).filter(t=>statuses.includes(t.status)&&!t.isDemo);
 const words=norm(q.q).split(' ').filter(Boolean);
 const inDue=(t:Task)=>{const d=t.dueAt;switch(q.due){
  case 'any':return true;case 'none':return !d;
  case 'overdue':return !!d&&d<today&&t.status==='open';
  case 'today':return d===today;
  case 'week':return !!d&&d>=today&&d<=weekEnd(today);
  case 'next30':return !!d&&d>=today&&d<=addDays(today,30);
  case 'range':return !!d&&(!q.from||d>=q.from)&&(!q.to||d<=q.to);}};
 // Every word must appear somewhere she'd recognise; the title counts most.
 const fields=(t:Task)=>[['title',t.title],['what you said',t.sorted?.originalInput||''],['notes',t.notes||''],['items',(t.items||[]).map(i=>i.name).join(' ')],['list',listOf(t.listId)?.title||'']] as const;
 const matchOf=(t:Task)=>{if(!words.length)return {ok:true,where:null as string|null,score:0};const fs=fields(t).map(([k,v])=>[k,norm(v)] as const);
  if(!words.every(w=>fs.some(([,v])=>v.includes(w))))return {ok:false,where:null,score:0};
  const inTitle=words.every(w=>fs[0][1].includes(w));const where=inTitle?null:fs.find(([,v])=>words.some(w=>v.includes(w)))?.[0]||null;
  return {ok:true,where,score:inTitle?2:1};};
 const done=q.status==='current'?new Map<string,string>():new Map((await store.list('completions').catch(()=>[])).map(c=>[c.taskId,c.completedAt] as const));
 const hits=tasks.map(t=>({t,m:matchOf(t)})).filter(x=>x.m.ok&&inDue(x.t));
 hits.sort((a,b)=>b.m.score-a.m.score||(a.t.status===b.t.status?0:a.t.status==='open'?-1:1)
  ||(a.t.status==='open'?((a.t.dueAt||'9999').localeCompare(b.t.dueAt||'9999')):((done.get(b.t.id)||b.t.updatedAt).localeCompare(done.get(a.t.id)||a.t.updatedAt))));
 const results:SearchHit[]=hits.slice(0,100).map(({t,m})=>{const l=listOf(t.listId);
  return {id:t.id,title:t.title,status:t.status==='open'?'current':'completed',dueAt:t.dueAt,dueTime:t.dueTime??null,list:l?{id:l.id,title:l.title,icon:l.icon}:null,
   completedAt:t.status==='done'?(done.get(t.id)||t.updatedAt):null,matched:m.where};});
 return {results,total:hits.length};
}
