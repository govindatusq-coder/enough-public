import {json,readJson,withBear} from '@/lib/bear/server/context';
import {dumpSchema} from '@/lib/bear/board/service';
import {afterDrop,placedIn} from '@/lib/bear/rre/service';
import {routeStanding,standingTip} from '@/lib/bear/board/standing';
import {ensureProfile} from '@/lib/bear/services/profile';
import {agentDeps} from '@/lib/bear/server/agent';
import {suggestFor} from '@/lib/bear/systems/service';
import {dropBear} from '@/lib/bear/understand/drop';
import {dropAsks,wellbeingHome} from '@/lib/bear/understand/drop-asks';
import {applyGroceryPrefs} from '@/lib/bear/lists/grocery-prefs';
import {askAfterDrop} from '@/lib/bear/rhythm/service';
import {recordDrop,snapshotForUndo} from '@/lib/bear/understand/undo';
import {flags} from '@/lib/bear/flags';
import {after} from 'next/server';
import {purchaseAfter} from '@/lib/bear/server/purchase';
import {addCoveredEvents} from '@/lib/bear/calendar/service';
import {calendarDeps} from '@/lib/bear/server/calendar';
export const dynamic='force-dynamic';export const maxDuration=60;
// Drop Bear: understand what she said first (lib/bear/understand), then split it into responsibilities, plan each one, and
// mention the one thing worth knowing now (if any). Feelings, maybes, tests and passwords are never filed.
export const POST=(req:Request)=>withBear(req,async({store,provider})=>{
 const input=dumpSchema.parse(await readJson(req));
 // A snapshot first, so one tap can put this drop back (lib/bear/understand/undo.ts). Undo is a convenience: if the
 // snapshot or the record fails, the drop still goes ahead without it.
 const before=flags.dropUndo()?await snapshotForUndo(store).catch(()=>null):null;
 const undo=async()=>before?await recordDrop(store,before).catch(()=>null):null;
 const {afterIds,...r}=await dropBear(store,provider,input,await agentDeps(store));
 // Dates she said Bear can add without asking (a standing permission she gave): added after answering, so the drop isn't slowed.
 const newIds=[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added)].map(x=>x.id).filter((x):x is string=>!!x);
 if(newIds.length)after(async()=>{await addCoveredEvents(store,newIds,{...calendarDeps(),now:new Date()}).catch(()=>[]);});
 // Purchase Intelligence reads the new jobs silently once the answer has gone (lib/bear/purchase). Nothing shows.
 purchaseAfter(store,[...newIds,...(r.already||[]).map(x=>x.id).filter((x):x is string=>!!x)]);
 // Which list each new thing went to, so Drop Bear can say so (the same list Bear Brain shows it in).
 const placed=async()=>placedIn(store,[...r.added,...r.already].map(x=>x.id).filter((x):x is string=>!!x)).catch(()=>({}));
 if(r.agent)return json({...r,tip:null,placed:await placed(),undoId:await undo()},201);
 let tip:{taskId:string;text:string;ready?:boolean;share?:{to:string}}|null=null;
 // A kind of job someone has taken on from now on (lib/bear/board/standing.ts): it's theirs, ready to send in one tap. Bear
 // doesn't prepare it for her. Nothing is sent until she taps, and they still say yes to each one.
 let theirs:Awaited<ReturnType<typeof routeStanding>>=[];try{theirs=await routeStanding(store,await ensureProfile(store),afterIds);}catch{/* hers as usual */}
 if(theirs.length)tip=standingTip(theirs[0]);
 // Bear's AI is asked about sign-ups the rules don't recognise before they're planned (lib/bear/rre/signup-ai.ts).
 else{try{tip=await afterDrop(store,afterIds,new Date(),process.env,provider);}catch{/* planning can happen later; nothing is lost */}}
 // Proactive Help: at most one quiet suggestion about a system this could start (Bear's own rules; no AI). Never alongside a tip.
 let suggestion=null;
 // A list she just started ("gift ideas for…") is the answer to what she said: no second idea for another list beside it.
 const started=(r.routed?.groups||[]).some(g=>g.created);
 // Bear Rhythm (lib/bear/rhythm): one quiet question at most per drop (part of a routine, or does it repeat). It comes first;
 // with it, no second idea is shown beside it. Off with BEAR_RHYTHM_ENGINE=off (the earlier word rules ask instead).
 try{await wellbeingHome(store,r.added);}catch{/* filed as before */}
 let rhythmAsk=null;try{rhythmAsk=await askAfterDrop(store,[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added)]);}catch{/* the drop stands without it */}
 if(!tip&&!started&&!rhythmAsk){try{suggestion=await suggestFor(store,[...r.added,...(r.routed?.groups||[]).flatMap(g=>g.added),...r.already].filter(x=>x.title));}catch{/* nothing lost without it */}}
 // Keep this list as a master list: only when Rhythm asked nothing. With Rhythm off, the earlier two questions as before.
 // A grocery thing: the type and brand she likes, from her words or from last time; asked once when Bear doesn't know.
 let grocery=null;try{grocery=await applyGroceryPrefs(store,(r.routed?.groups||[]).flatMap(g=>[...g.added,...g.already].map(a=>({...a,list:g.title}))));}catch{/* filed as before */}
 let asks=null;try{const old=await dropAsks(store,r);
  asks=flags.rhythmEngine()?{repeat:null,master:rhythmAsk||grocery?null:old.master,rhythm:rhythmAsk,grocery:rhythmAsk?null:grocery}:{...old,rhythm:null,grocery};}catch{/* the drop stands without them */}
 return json({...r,tip,suggestion,asks,placed:await placed(),undoId:await undo()},201);
});
