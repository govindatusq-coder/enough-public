'use client';
// Bear Brain: everything Bear is remembering, preparing, coordinating and helping resolve. Oversight, not a task system.
import {NewList} from '@/components/bear/new-list';
import {DeleteList} from '@/components/bear/delete-list';
import {MasterRefill} from '@/components/bear/drop-asks';
import {RhythmRoutines} from '@/components/bear/rhythm-routines';
import {ListIcon,listTone} from '@/components/bear/list-icon';
import {Art} from '@/components/bear/art';
import {useCallback,useEffect,useMemo,useRef,useState} from 'react';
import Link from 'next/link';
import {useRouter} from 'next/navigation';
import {apiGet,apiSend,peek} from '@/lib/bear/client';
import {formatAU} from '@/lib/bear/domain/dates';
import type {BoardTask,BoardView} from '@/lib/bear/board/service';
import type {BrainItem} from '@/lib/bear/rre/service';
import {ErrorCard,Skeleton} from '@/components/bear/ui';
import {Swipe,TaskRow,useBoardActions,type Say} from '@/components/bear/board';
import {Icon} from '@/components/bear/v2';
import {useShareBear} from '@/components/bear/share-bear';
import {BrainSearch} from '@/components/bear/brain-search';
import {DoneCard} from '@/components/bear/done-card';
import {WeekCard} from '@/components/bear/week-card';
import {PlaceAction,useNativeApp} from '@/components/bear/places';
import {needsAppUpdate} from '@/lib/bear/client-native';
import {ListProgressCard} from '@/components/bear/list-progress';
import type {ListProgress} from '@/lib/bear/lists/progress';
import {binsLine,blankStarter,routineQuestion,routineWords} from '@/lib/bear/understand/routine-settings';
import {RoutineAsk,RoutineEdit} from '@/components/bear/routine-ask';
import {Spotlight,type SpotStep} from '@/components/bear/spotlight';
import {Safe} from '@/components/bear/safe';

interface Brain{total:number;waiting:number;priority:BrainItem[];categories:{id:string;title:string;icon:string;items:BrainItem[];progress?:ListProgress|null;regulars?:number}[];finished?:{id:string;title:string;icon:string;archivedAt:string;done:number}[];contacts?:{saved:number}|null}
const tint:Record<string,string>={night:'#ECE8FB',calls:'#E3F3EE',followup:'#FFE9DE',spare:'#FFF3D6',week:'#E3F0FB',aspire:'#E6F4E1'};
const dotColour={red:'var(--coral)',amber:'#F0A030',green:'#3FA77A',grey:'#A9B4C2'};
const whenText=(i:BrainItem)=>[i.domain,i.reason||(i.when?formatAU(i.when,'short'):null)||(i.status==='waiting'?'Waiting':null)].filter(Boolean).join(' · ');
type Filter='all'|'attention'|'waiting'|'check';
// "19:00" reads as "7 pm", "08:30" as "8:30 am".
const clock=(hhmm:string)=>{const h=+hhmm.slice(0,2),m=hhmm.slice(3,5);return `${h%12||12}${m==='00'?'':`:${m}`} ${h<12?'am':'pm'}`;};
// The first time she opens Bear Brain: what each part is for, and how to tick off, move, edit and hand a job to Bear.
const BRAIN_TOUR:SpotStep[]=[
 {target:'brain-priority',title:'Needs you',text:'Only the few things that matter now, from due dates, who’s relying on you and how big each one is. Everything else rests here until it matters.'},
 {target:'brain-all',title:'All your tasks',text:'Everything Bear is holding, in one list, when you want it. Filter it to what needs attention, what’s ready to check, or what’s waiting on someone else.'},
 {target:'brain-routines',title:'Routines',text:'Things that come round again, like bins, lunches and bills. Bear asks which days and times suit you, and school lunches can skip the holidays. Tap ✎ to change one.'},
 {target:'brain-lists',title:'Your lists',text:'My Brain Dump, groceries, calls to make and your other lists. Tap one to open it. New lists you make show here too.'},
 {target:'brain-search',title:'Search',text:'Find anything by a word or a due date, including things you’ve already finished.'},
];
// The middle of the Bear Brain walk-through works on a real task: it opens the first list that has one, points at the task,
// then opens that task's ⋯ options so each one can be seen while it's explained. Closed again when the walk-through moves on.
function taskSteps(openList:()=>void,openMenu:()=>void,closeMenu:()=>void):SpotStep[]{
 return [
  {target:'task-row',fallback:'brain-list',title:'Tick it off',text:'Tap the circle on the left to mark a task done. It’s crossed off, and Undo shows for a moment in case you didn’t mean it. Swipe left on a task to delete it.',enter:openList},
  {target:'task-detail',fallback:'brain-list',title:'Task details',text:'Tap the arrow to open a task: what’s next, when it’s due and anything Bear has got ready. Tap its name to rename it.',enter:openList},
  {target:'task-menu',fallback:'brain-list',title:'Move or edit',text:'Tap ⋯ on a task for these: edit it, move it to another list or up and down, share it, set a reminder, see its details or delete it. You can also hold the dotted handle and drag it.',enter:openMenu,opens:true},
  {target:'task-help',fallback:'brain-list',title:'Bear, help me',text:'Tap “Bear, help me with this” and Bear asks a couple of quick questions, then does its part: writes the email, plans the dinners, finds the page.',enter:openMenu,opens:true},
  {...BRAIN_TOUR[4],enter:closeMenu},
 ];
}
export default function BearBrain(){
 const router=useRouter();
 const [brain,setBrain]=useState<Brain|null>(()=>peek<Brain>('/api/bear/rre/brain'));const [board,setBoard]=useState<BoardView|null>(()=>peek<{board?:BoardView}>('/api/bear/board')?.board||null);const [err,setErr]=useState<string|null>(null);
 const [open,setOpen]=useState<Record<string,boolean>>({});const [filter,setFilter]=useState<Filter>('all');
 // Both fold away until tapped: the full list of everything, and Priority Actions.
 const [allOpen,setAllOpen]=useState(false);const [tool,setTool]=useState<null|'routines'|'shared'|'finished'>(null);const rhythmOpen=tool==='routines';const [quietOpen,setQuietOpen]=useState(false);const [nowOpen,setNowOpen]=useState(false);const [kept,setKept]=useState(0);const [toCheck,setToCheck]=useState(0);const sb=useShareBear();
 const [searching,setSearching]=useState(false);const [editing,setEditing]=useState<string|null>(null);const [inviting,setInviting]=useState<string|null>(null);const [schools,setSchools]=useState<string[]|null>(null);
 // Opened from the weekly note: the week first.
 const [week,setWeek]=useState(false);useEffect(()=>{if(new URLSearchParams(window.location.search).get('week')==='1')queueMicrotask(()=>setWeek(true));},[]);
 const [toast,setToast]=useState<{text:string;undo?:()=>void;key:number}|null>(null);const timer=useRef<ReturnType<typeof setTimeout>|null>(null);
 // Her jobs come from the board; Bear's view of them (status, priorities) is extra. If that part fails, her lists still show.
 const load=useCallback(()=>Promise.all([apiGet<Brain>('/api/bear/rre/brain').catch(e=>{if((e as {status?:number}).status===401)throw e;console.error('[bear] brain view failed',e);return null;}),apiGet<{onboarding?:boolean;board?:BoardView}>('/api/bear/board')]).then(([b,bd])=>{if(bd.onboarding){router.replace('/bear/onboarding');return;}
   setBrain(b||{total:0,waiting:0,priority:[],categories:(bd.board?.lists||[]).map(l=>({id:l.id,title:l.title,icon:l.icon,items:[]}))});setBoard(bd.board||null);
   // Opened from Drop Bear's "Created Groceries · 3 items": that list is open and in view.
   const o=new URLSearchParams(window.location.search).get('open');if(o){setOpen(x=>({...x,[o]:true}));setTimeout(()=>document.querySelector(`[data-drop="${CSS.escape(o)}"]`)?.scrollIntoView({block:'start'}),60);}setErr(null);})
  .catch(e=>{const x=e as {status?:number;message:string};if(x.status===401)router.replace('/bear/signin');else setErr(x.message);}),[router]);
 useEffect(()=>{load();},[load]);
 // Jobs on her lists that look like routines (bedtime, medication): counted on the Routines heading so she sees there's
 // something to set up. A look only; nothing is counted as shown.
 useEffect(()=>{apiGet<{maybe?:unknown[]}>('/api/bear/rhythm?peek=1').then(r=>setToCheck(r.maybe?.length||0)).catch(()=>{});},[]);
 // School names (Settings → family) help Bear guess the school type for school-day routines. Read once, when Routines opens.
 useEffect(()=>{if(!rhythmOpen||schools)return;apiGet<{profile:{family?:{school?:string|null}[]}}>('/api/bear/profile').then(r=>setSchools((r.profile.family||[]).map(f=>f.school||'').filter(Boolean))).catch(()=>setSchools([]));},[rhythmOpen,schools]);
 // My Wins: just the count, as a small link at the bottom.
 const say:Say=useCallback((text,undo)=>{if(timer.current)clearTimeout(timer.current);setToast({text,undo,key:Date.now()});timer.current=setTimeout(()=>setToast(null),undo?6000:3500);},[]);
 // A move shows in the categories at once (they come from Bear Brain's own view, which otherwise only refreshes on reload).
 const moveInBrain=useCallback((t:BoardTask,listId:string|null,index?:number)=>{
  setBrain(b=>{if(!b)return b;const from=t.listId;let item:BrainItem|null=null;
   const cats=b.categories.map(c=>{if(c.id!==from)return c;const i=c.items.findIndex(x=>x.id===t.id);if(i<0)return c;item=c.items[i];return {...c,items:c.items.filter(x=>x.id!==t.id)};});
   if(!item)item=b.categories.flatMap(c=>c.items).find(x=>x.id===t.id)||null;if(!item)return b;const it:BrainItem=item;
   return {...b,categories:cats.map(c=>{if(c.id!==listId)return c;const items=c.items.filter(x=>x.id!==t.id);items.splice(Math.min(index??items.length,items.length),0,{...it,category:c.id,categoryBy:'you'});return {...c,items};})};});
 },[]);
 const {actions,dragging}=useBoardActions(board,setBoard,load,say,moveInBrain);
 // In the iPhone app, lists you'd do at a shop offer "Remind me at my shops" (worded for what each holds).
 const native=useNativeApp();const [remind,setRemind]=useState<Record<string,string>>({});
 useEffect(()=>{if(!native&&!needsAppUpdate())return;apiGet<{lists:{id:string;label:string|null}[]}>('/api/bear/places').then(r=>setRemind(Object.fromEntries(r.lists.filter(l=>l.label).map(l=>[l.id,l.label!])))).catch(()=>{});},[native,board]);
 const byId=useMemo(()=>{const m=new Map<string,BoardTask>();if(board){for(const t of board.inbox)m.set(t.id,t);for(const l of Object.values(board.byList))for(const t of l)m.set(t.id,t);}return m;},[board]);
 // Every open job on her board shows in Bear Brain, even one Bear's view left out (an odd record, a failed plan).
 const full=useMemo(()=>{if(!brain||!board)return brain;
  const seen=new Set(brain.categories.flatMap(c=>c.items.map(i=>i.id)));
  const missing=[...byId.values()].filter(t=>!seen.has(t.id)&&!(t.repeat&&blankStarter(t)));if(!missing.length)return brain;
  const ids=new Set(brain.categories.map(c=>c.id));const general=brain.categories.find(c=>!['night','calls','aspire','waiting','followup'].includes(c.id))?.id||brain.categories[0]?.id||'other';
  const cats=ids.has(general)?brain.categories:[...brain.categories,{id:'other',title:'Everything else',icon:'📋',items:[] as BrainItem[]}];
  const add=new Map<string,BrainItem[]>();
  for(const t of missing){const cat=t.listId&&ids.has(t.listId)?t.listId:general;if(!cat)continue;
   add.set(cat,[...(add.get(cat)||[]),{id:t.id,title:t.title,category:cat,categoryBy:t.listId===cat?'you':'bear',domain:'Me',when:t.dueAt,dot:'green',status:'ready',statusLabel:'Ready for action',reason:null,minutes:null,rank:t.rank,createdAt:t.createdAt}]);}
  return {...brain,categories:cats.map(c=>add.has(c.id)?{...c,items:[...c.items,...add.get(c.id)!]}:c)};
 },[brain,board,byId]);
 // The walk-through's real task: the first one in the first list that has any.
 const tourCat=useMemo(()=>brain?.categories.find(c=>c.items.some(i=>byId.has(i.id)))?.id||null,[brain,byId]);
 // Only a sheet the walk-through opened itself is closed by it (marked on the page, not kept in React).
 const closeTourMenu=useCallback(()=>{if(!document.body.dataset.tourMenu)return;delete document.body.dataset.tourMenu;document.querySelector<HTMLElement>('.sheet-backdrop')?.click();},[]);
 const openTourList=useCallback(()=>{if(tourCat)setOpen(o=>o[tourCat]?o:{...o,[tourCat]:true});},[tourCat]);
 const openTourMenu=useCallback(()=>{openTourList();let n=0;const go=()=>{if(document.querySelector('.sheet [data-tour="task-menu"]'))return;const b=document.querySelector<HTMLElement>('[data-tour="task-more"]');
  if(b&&!document.querySelector('.sheet')){document.body.dataset.tourMenu='1';b.click();return;}if(++n<10)setTimeout(go,80);};go();},[openTourList]);
 const brainTour=useMemo<SpotStep[]>(()=>[...BRAIN_TOUR.slice(0,4),...taskSteps(openTourList,openTourMenu,closeTourMenu)],[openTourList,openTourMenu,closeTourMenu]);
 // From Lighten Load's "Tick it off": straight to her lists, once they're on the screen.
 const ready=!!(brain&&board);useEffect(()=>{if(ready&&location.hash==='#lists')document.getElementById('lists')?.scrollIntoView({block:'start'});},[ready]);
 if(err&&!brain)return <main id="main" className="bear-screen"><ErrorCard message={err} retry={load}/></main>;
 if(!brain||!board)return <main id="main" className="bear-screen"><Skeleton/></main>;
 const view=full||brain;
 const all=view.categories.flatMap(c=>c.items).filter(i=>byId.has(i.id));
 const counts={all:all.length,attention:brain.priority.filter(i=>byId.has(i.id)).length,waiting:all.filter(i=>i.status==='waiting').length,check:all.filter(i=>i.status==='awaiting_approval').length};
 const listed=filter==='attention'?brain.priority.filter(i=>byId.has(i.id)):filter==='waiting'?all.filter(i=>i.status==='waiting'):filter==='check'?all.filter(i=>i.status==='awaiting_approval'):all;
 const prio=brain.priority.filter(i=>byId.has(i.id));
 // Her routines: what comes round again, by how often.
 // One she only tapped in onboarding, with nothing said about it yet, isn't a routine until she says when it happens.
 // Resting ones (next rounds off her lists until their day) still show here, with when they come back.
 const routines=[...byId.values(),...(board.resting||[]).filter(t=>!byId.has(t.id))].filter(t=>t.repeat&&!blankStarter(t));
 const starters=[...byId.values()].filter(t=>t.repeat&&blankStarter(t));const invite=starters.find(t=>t.id===inviting)||null;
 const notForMe=async(id:string)=>{try{await apiSend(`/api/bear/tasks/${id}/drop`,{});setInviting(null);load();}catch(e){say((e as Error).message);}};
 const rhythm=([['Every day',['day','weekday']],['Every week',['week','fortnight']],['Every month',['month']],['Every year',['year']]] as const).map(([h,ks])=>({h,items:routines.filter(t=>(ks as readonly string[]).includes(t.repeat!)).sort((a,b)=>(a.dueAt||'9').localeCompare(b.dueAt||'9'))})).filter(g=>g.items.length);
 // One question at a time across her routines: the first one Bear still needs to know about.
 const asking=rhythm.flatMap(g=>g.items).find(t=>routineQuestion(t,{timeZone:board.timeZone,schools:schools||[]}))?.id||null;
 const catOf=new Map(view.categories.flatMap(c=>c.items.map(i=>[i.id,c] as const)));
 const plain=(id:string,title:string)=><li key={id}><Link href={`/bear/brain/${id}`} className="v2-prow"><span className="v2-prow-main"><strong>{title}</strong></span></Link></li>;
 const row=(i:BrainItem,withCat=false)=><Safe key={i.id} fallback={plain(i.id,i.title)}><Swipe key={i.id} label={i.title} onDelete={()=>{const t=byId.get(i.id);if(t)actions.remove(t);}}><Link href={`/bear/brain/${i.id}`} className="v2-prow"><i className="v2-dot" style={{background:dotColour[i.dot]}} aria-hidden="true"/><span className="v2-prow-main"><strong>{i.title}</strong><span>{withCat&&catOf.get(i.id)&&catOf.get(i.id)!.title!==i.domain?`${catOf.get(i.id)!.title} · `:''}{whenText(i)}</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></Link></Swipe></Safe>;
 // Bear Brain is kept calm, the way a clear mind is: only the few things that need her are out; the rest rests, grouped,
 // until it's wanted (Toyama, "The Science of Organising Thoughts": a mind works best when most of what it holds is left
 // to rest). Lists with nothing in them step back into one quiet line; the tools sit in one row, one open at a time;
 // finding something is by a word (search), not by scanning. Nothing is removed: every list, task and tool is one tap away.
 const now=prio.slice(0,3);const more=prio.length-now.length;
 const lists=view.categories.map((c,ci)=>({c,ci,items:c.items.filter(i=>byId.has(i.id))}));
 const busy=lists.filter(x=>x.items.length||open[x.c.id]);const quiet=lists.filter(x=>!x.items.length&&!open[x.c.id]);
 const shared=(sb.state?.requests||[]).filter(r=>r.status!=='CANCELLED');
 const toggle=(k:NonNullable<typeof tool>)=>setTool(t=>t===k?null:k);
 const listSection=({c,items}:{c:typeof view.categories[number];items:BrainItem[]},first:boolean)=>{const isOpen=!!open[c.id];return <section key={c.id} className="v2-cat" data-drop={c.id} data-tour={first?'brain-list':undefined} style={{['--cat' as string]:tint[c.id]||listTone(c.icon).tint}}>
    <button type="button" className="v2-cat-head" aria-expanded={isOpen} onClick={()=>setOpen(o=>({...o,[c.id]:!o[c.id]}))}>
     <span className="v2-cat-icon" aria-hidden="true"><ListIcon emoji={c.icon}/></span><span className="v2-cat-title">{c.title}</span>{items.length>0&&<span className="v2-cat-count">{items.length}</span>}<span className={`v2-chev${isOpen?' down':''}`} aria-hidden="true">{Icon.chevron()}</span>
    </button>
    {isOpen&&remind[c.id]&&<div className="v2-cat-place"><PlaceAction listId={c.id} title={c.title} label={remind[c.id]}/></div>}
    {/* A list of related jobs keeps track: done, left, the one thing next and why. */}
    {isOpen&&c.regulars?<div className="v2-cat-place"><MasterRefill listId={c.id} count={c.regulars} onDone={load} say={say}/></div>:null}
    {isOpen&&c.progress&&<ListProgressCard listId={c.id} title={c.title} progress={c.progress} openIds={items.map(i=>i.id).join(',')} onAdded={load} say={say}/>}
    {isOpen&&(()=>{
     const row=(i:BrainItem)=>{const ix=items.indexOf(i);return <Safe key={i.id} fallback={plain(i.id,i.title)}><TaskRow task={{...byId.get(i.id)!,listId:c.id==='other'?null:c.id}} index={ix} count={items.length} lists={board.lists} actions={actions} dragging={dragging===i.id} tour={c.id===tourCat&&ix===0} detailHref={`/bear/brain/${i.id}`} meta={i.status==='completed'?null:i.statusLabel+(i.categoryBy==='bear'?' · filed by Bear':'')} parts={i.status==='completed'?null:i.parts} tally={i.tally}/></Safe>;};
     // Sub-lists (Gift ideas → Peter, Mum): each under its own small heading; anything not in one comes first.
     const subs=[...(board.lists.find(l=>l.id===c.id)?.subs||[])];const subOf=(i:BrainItem)=>byId.get(i.id)?.subList||null;
     for(const i of items){const n=subOf(i);if(n&&!subs.some(x=>x.toLowerCase()===n.toLowerCase()))subs.push(n);}
     if(!subs.length)return <ul className="b-list v2-cat-list">{items.length?items.map(row):<li className="faint" style={{padding:'10px 4px'}}>Nothing here.</li>}</ul>;
     const loose=items.filter(i=>!subOf(i));
     return <ul className="b-list v2-cat-list">{loose.map(row)}{subs.map(n=>{const mine=items.filter(i=>(subOf(i)||'').toLowerCase()===n.toLowerCase());
      return <li key={'sub:'+n} className="v2-sub"><p className="v2-sub-h">{n}<span>{mine.length}</span></p><ul className="b-list">{mine.length?mine.map(row):<li className="faint v2-sub-empty">Nothing yet. Tell Drop Bear “gift ideas for {n}: …”</li>}</ul></li>;})}</ul>;})()}
    {isOpen&&board.lists.some(l=>l.id===c.id)&&<DeleteList key={'del:'+c.id} listId={c.id} title={c.title} count={items.length} onDone={load} say={say}/>}
   </section>;};
 return <main id="main" className="bear-screen v2-screen brain-screen brain-calm">
  <header className="v2-brain-head">
   <span className="v2-brain-icon art" aria-hidden="true"><Art file="tour-bear-brain" className="v2-brain-art"/></span>
   <div className="v2-brain-titles"><h1>Bear Brain</h1><p>What needs you is here. The rest is resting.</p></div>
   <Link href="/bear/me" className="v2-icon-btn" aria-label="Settings and categories">{Icon.sliders()}</Link>
  </header>
  {/* Finding is by a word: a word and/or a due date, across current or completed tasks (searched on the server). */}
  <button type="button" className="brain-find" data-tour="brain-search" aria-expanded={searching} onClick={()=>setSearching(s=>!s)}>{Icon.search(18)}<span>{searching?'Close search':'Find anything'}</span></button>
  {searching?<BrainSearch/>:<>
   {week&&<WeekCard/>}
   <DoneCard say={say} onChanged={load}/>
   {/* Attention: only what needs her now (at most three). Everything else is one tap away, not on show. */}
   <section className="v2-card brain-now" aria-labelledby="now-h" data-tour="brain-priority">
    {now.length?<button type="button" className="brain-now-head" aria-expanded={nowOpen} onClick={()=>setNowOpen(o=>!o)}><h2 id="now-h" className="brain-label">Needs you</h2><span className="brain-now-n">{prio.length}</span><span className={`v2-chev${nowOpen?' down':''}`} aria-hidden="true">{Icon.chevron()}</span></button>
     :<><h2 id="now-h" className="brain-label">Needs you</h2><p className="brain-rest">Nothing needs you right now.</p></>}
    {nowOpen&&now.length>0&&<ul className="v2-plist">{now.map(i=>row(i))}</ul>}
    <div className="brain-now-foot">
     {nowOpen&&more>0&&!allOpen&&<button type="button" className="link-btn small" onClick={()=>{setFilter('attention');setAllOpen(true);}}>{more} more</button>}
     <button type="button" className="link-btn small" data-tour="brain-all" aria-expanded={allOpen} onClick={()=>{setAllOpen(o=>!o);if(allOpen)setFilter('all');}}>{allOpen?'Hide all tasks':`All tasks (${counts.all})`}</button>
    </div>
    {allOpen&&<>
     <div className="v2-filters" role="radiogroup" aria-label="Show">{([['all',`All (${counts.all})`],['attention',`Needs attention (${counts.attention})`],['check',`Ready to check (${counts.check})`],['waiting',`Waiting (${counts.waiting})`]] as [Filter,string][]).map(([k,l])=><button key={k} type="button" role="radio" aria-checked={filter===k} className={`chip${filter===k?' on':''}`} onClick={()=>setFilter(k)}>{l}</button>)}</div>
     {listed.length?<ul className="v2-plist">{listed.map(i=>row(i,true))}</ul>:<p className="faint" style={{padding:'8px 4px 12px'}}>Nothing here right now.</p>}
    </>}
   </section>
   {/* Her lists, grouped: the ones holding something, then one quiet line for the empty ones. */}
   <h2 id="lists" className="brain-label brain-label-out" data-tour="brain-lists">Lists</h2>
   <div className="brain-lists">
    {busy.map((x,i)=>listSection(x,i===0))}
    {quiet.length>0&&(quietOpen?quiet.map(x=>listSection(x,!busy.length&&x===quiet[0])):<button type="button" className="brain-quiet" aria-expanded={false} onClick={()=>setQuietOpen(true)}>
     <span className="brain-quiet-t">{quiet.length} empty: {quiet.map(x=>x.c.title).join(', ')}</span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></button>)}
    {quietOpen&&quiet.length>0&&<button type="button" className="link-btn small brain-quiet-hide" onClick={()=>setQuietOpen(false)}>Hide empty lists</button>}
    <NewList have={board.lists.map(l=>l.title)} say={say} onAdded={id=>{setOpen(o=>({...o,[id]:true}));void load().then(()=>setTimeout(()=>document.querySelector(`[data-drop="${CSS.escape(id)}"]`)?.scrollIntoView({block:'center',behavior:'smooth'}),80));}}/>
   </div>
   {/* The tools, in one row; one opens at a time, under the row. */}
   <nav className="brain-tools" aria-label="More in Bear Brain">
    <button type="button" className="chip" aria-pressed={tool==='routines'} data-tour="brain-routines" onClick={()=>toggle('routines')}>{Icon.repeat(16)}<span>Routines{routines.length?` ${routines.length}`:''}</span>{toCheck>0&&tool!=='routines'&&<i className="brain-dot" aria-label={`${toCheck} to set up`}/>}</button>
    {brain.contacts&&<Link href="/bear/brain/contacts" className="chip">{Icon.phone(16)}<span>Contacts{brain.contacts.saved?` ${brain.contacts.saved}`:''}</span></Link>}
    {shared.length>0&&<button type="button" className="chip" aria-pressed={tool==='shared'} onClick={()=>toggle('shared')}>{Icon.people(16)}<span>Shared {shared.length}</span></button>}
    {!!brain.finished?.length&&<button type="button" className="chip" aria-pressed={tool==='finished'} onClick={()=>toggle('finished')}>{Icon.archive(16)}<span>Finished {brain.finished.length}</span></button>}
   </nav>
   {tool==='routines'&&<section className="v2-card brain-panel" aria-label="Routines">
    {<RhythmRoutines say={say} onCount={setKept} onChanged={()=>{setToCheck(n=>Math.max(0,n-1));void load();}}/>}
    {(rhythm.length?rhythm.map(g=><div key={g.h} className="v2-rhythm"><h3 className="small muted" style={{margin:'8px 4px 2px'}}>{g.h}</h3><ul className="v2-plist">{g.items.map(t=><Safe key={t.id} fallback={plain(t.id,t.title)}><li><div className="routine-row"><Link href={`/bear/brain/${t.id}`} className="v2-prow"><i className="v2-dot" style={{background:dotColour.green}} aria-hidden="true"/><span className="v2-prow-main"><strong>{t.title}</strong><span>{routineWords(t)}{t.dueAt?` · next ${formatAU(t.dueAt,'short')}${t.dueTime?`, ${clock(t.dueTime)}`:''}`:''}{t.backOn?` · back on your list ${formatAU(t.backOn,'short')}`:''}{binsLine(t)?` · ${binsLine(t)}`:''}</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></Link>
      <button type="button" className="routine-edit" aria-label={`Change when: ${t.title}`} aria-expanded={editing===t.id} onClick={()=>setEditing(e=>e===t.id?null:t.id)}>✎</button></div>
      {editing===t.id?<RoutineEdit task={t} timeZone={board.timeZone} onSaved={load} onClose={()=>setEditing(null)} say={say}/>:asking===t.id&&schools!==null&&<RoutineAsk key={JSON.stringify(t.routine||{})+(t.dueAt||'')+(t.dueTime||'')} task={t} timeZone={board.timeZone} schools={schools} onSaved={load} say={say}/>}</li></Safe>)}</ul></div>)
     :!starters.length&&!kept&&<p className="faint" style={{padding:'4px 4px 12px'}}>Nothing repeats yet. Tell Drop Bear things like “bins go out every Tuesday” and they’ll come round by themselves.</p>)}
    {starters.length>0&&<div className="routine-invite">
     <p className="small">You {routines.length?'also ':''}said these come round. Tell Bear when, and they’ll go in your routines:</p>
     <div className="routine-chips">{starters.map(t=><button key={t.id} type="button" className={`chip${inviting===t.id?' on':''}`} aria-expanded={inviting===t.id} onClick={()=>setInviting(i=>i===t.id?null:t.id)}>{t.title}</button>)}</div>
     {invite&&schools!==null&&<><RoutineAsk key={invite.id+JSON.stringify(invite.routine||{})} task={{...invite,routine:{...(invite.routine||{}),asked:[]}}} timeZone={board.timeZone} schools={schools} onSaved={load} say={say} onSkip={()=>setInviting(null)}/>
      <button type="button" className="link-btn small" onClick={()=>notForMe(invite.id)}>Not for me, remove it</button></>}
    </div>}
   </section>}
   {tool==='shared'&&shared.length>0&&<section className="v2-card brain-panel" aria-label="Shared with others">
    {<ul className="v2-plist">{shared.map(r=><li key={r.id}><Link href={`/bear/brain/${r.taskId}`} className="v2-prow"><i className="v2-dot" style={{background:r.status==='ACCEPTED'?'#3FA77A':r.status==='COMPLETED'?'#A9B4C2':['DECLINED','UNABLE_TO_COMPLETE','EXPIRED','SEND_FAILED'].includes(r.status)?'var(--coral)':'#F0A030'}} aria-hidden="true"/><span className="v2-prow-main"><strong>{r.to}</strong><span>{r.title} · {['DECLINED','UNABLE_TO_COMPLETE','EXPIRED','SEND_FAILED'].includes(r.status)?'Needs attention':r.label}</span></span><span className="v2-chev" aria-hidden="true">{Icon.chevron()}</span></Link></li>)}</ul>}
   </section>}
   {tool==='finished'&&!!brain.finished?.length&&<section className="v2-card brain-panel" aria-label="Finished lists">
    {<ul className="v2-plist">{brain.finished.map(f=><li key={f.id} className="lp-finished"><span aria-hidden="true"><ListIcon emoji={f.icon} size={18}/></span><span className="lp-finished-title"><b>{f.title}</b><span className="faint">{f.done} done · archived {formatAU(f.archivedAt.slice(0,10),'short')}</span></span>
     <button type="button" className="lp-btn ghost" onClick={()=>apiSend('/api/bear/lists/restore',{listId:f.id}).then(()=>{say(`${f.title} is back in your lists.`);load();}).catch(e=>say((e as Error).message))}>Bring back</button></li>)}</ul>}
   </section>}
  </>}
  {!searching&&<Spotlight id="bear-brain" steps={brainTour} onDone={closeTourMenu}/>}
  {toast&&<div key={toast.key} className="undo-toast glass-strong" role="status"><span>{toast.text}</span>{toast.undo&&<button type="button" onClick={()=>{toast.undo!();setToast(null);}}>Undo</button>}</div>}
 </main>;
}
