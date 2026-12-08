// Proactive Help, Phase 2: what Bear has ready in Bear Helps, and what her answer to it means. Every answer is told apart:
// "Already sorted" (done), "Not today" (timing), "Not relevant" (the moment doesn't apply to her), "Less like this" (the
// kind of help), "Remember for next time" (keep it), and silence (weak evidence only, see settle()). Nothing becomes a task
// unless she says yes to one.
import type {Profile} from '../domain/types.ts';
import {addDays,todayISO} from '../domain/dates.ts';
import {newId} from '../store/store.ts';
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {sortOne} from '../services/sorter.ts';
import {createOne} from '../board/service.ts';
import {engagementOf,findOpportunity,readyNow,settle} from './opportunities.ts';
import {armOf} from './insights.ts';
import {ensureList,saveSystem,track} from './service.ts';
import type {OppAction,Opportunity,SystemHint} from './types.ts';

const DAY=86400e3;
const norm=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
async function load(store:BearStore,now:Date){
 let profile=await ensureProfile(store);
 const settled=profile.proactive?.on?settle(profile,now):null;if(settled)profile=await store.update('profiles',profile.id,{oppHistory:settled});
 const tasks=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 return {profile,tasks};
}
const view=(o:Opportunity,p:Profile)=>({id:o.id,systemId:o.systemId,title:o.title,body:o.body,prepared:o.prepared,actions:o.actions,task:o.task||null,capture:o.capture||null,
 state:p.oppHistory?.[o.id]?.state||null,knowledge:o.knowledge});

// Bear Helps: what's ready today (up to three), and the one a notification opened, if any.
export async function readyHelp(store:BearStore,focusId:string|null,now=new Date()){
 const {profile,tasks}=await load(store,now);const i={profile,tasks,now};
 const ready=readyNow(i);const focus=focusId?findOpportunity(i,focusId):null;
 if(focus&&profile.oppHistory?.[focus.id]?.state==='offered'){
  await store.update('profiles',profile.id,{oppHistory:{...profile.oppHistory,[focus.id]:{state:'opened',at:now.toISOString()}}});
  await track(store,'help_opened',{system:focus.systemId,cycle:focus.cycle,knowledge:focus.knowledge,engagement:engagementOf(profile,now),arm:armOf('help_window',profile.userId)},now);
 }
 const list=focus?[focus,...ready.filter(o=>o.id!==focus.id)]:ready;
 return {on:!!profile.proactive?.on,items:list.slice(0,3).map(o=>view(o,profile)),focus:focus?.id||null};
}

// Her answer. Returns what to show next (a sheet to build the system, or nothing) so the page never guesses.
export async function answerHelp(store:BearStore,input:{id:string;action:OppAction;items?:string[]},now=new Date()){
 const {profile,tasks}=await load(store,now);const o=findOpportunity({profile,tasks,now},input.id);
 if(!o)throw Object.assign(new Error('That help isn’t available any more.'),{status:404});
 const at=now.toISOString();const tz=profile.lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);
 const hist:NonNullable<Profile['oppHistory']>={};let bump:((h:SystemHint)=>Partial<SystemHint>)|null=null;
 let sheet:string|null=null;let created=0;let saved=0;let prepared:string|null=null;
 const add=async(title:string,due:string|null,listId:string|null)=>{await createOne(store,{...sortOne(title,today),...(due?{deadline:due}:{})},null,today,created++,listId,now);};
 switch(input.action){
  case 'show':hist[o.id]={state:'opened',at};break;
  case 'sort':{hist[o.id]={state:'accepted',at};bump=h=>({accepted:h.accepted+1,last:at});
   // Only what she picked (or everything prepared) and only now that she said yes.
   const picked=(input.items?.length?input.items:o.prepared?.items||[]).filter(x=>o.prepared?.items.includes(x));
   if(o.capture){const names=(input.items||[]).flatMap(x=>x.split(/,| and /)).map(x=>x.trim().slice(0,40)).filter(Boolean).slice(0,15);
    if(names.length){await saveSystem(store,{systemId:o.systemId,items:names.map(x=>({text:o.capture!.item.replace('{x}',x),source:'added'}))},now);saved=names.length;}else sheet=o.systemId;}
   else if(o.task){if(!tasks.some(t=>norm(t.title)===norm(o.task!.title)))await add(o.task.title,o.task.due,null);}
   else if(o.systemId==='002'&&picked.length){
    const listId=await ensureList(store,await ensureProfile(store),'Groceries','🛒');
    for(const x of picked)if(!tasks.some(t=>t.listId===listId&&norm(t.title)===norm(x)))await add(x,null,listId);}
   else if(o.prepared?.kind==='checklist'&&picked.length){await saveSystem(store,{systemId:o.systemId,person:o.person||null,items:picked.map(text=>({text,source:'added'}))},now);saved=picked.length;}
   else sheet=o.systemId;   // a question first (who's on the Christmas list…): the usual build sheet
   break;}
  // "Yes, find a few ideas for each": ready tomorrow, for the people she just listed (or still has open).
  case 'prepare':{if(!o.capture)throw Object.assign(new Error('Nothing to prepare here.'),{status:400});
   const fromList=tasks.filter(t=>/^Gift for /.test(t.title)).map(t=>t.title.replace(/^Gift for /,''));
   const names=[...new Set([...(input.items||[]).flatMap(x=>x.split(/,| and /)).map(x=>x.trim().slice(0,40)).filter(Boolean),...fromList])].slice(0,15);
   if(!names.length)throw Object.assign(new Error('Who would you like ideas for?'),{status:400});
   const p0=await ensureProfile(store);const req={id:newId(),kind:'gifts' as const,systemId:o.systemId,names,at,ready:addDays(today,1)};
   await store.update('profiles',p0.id,{prepRequests:[...(p0.prepRequests||[]).filter(r=>Date.parse(r.at)>now.getTime()-30*DAY),req]});
   hist[o.id]={state:'accepted',at};prepared=req.ready;break;}
  case 'done':hist[o.id]={state:'done',at};break;
  case 'later':hist[o.id]={state:'later',at};break;
  // The moment doesn't apply to her: a seasonal one waits until next year, anything else six months.
  case 'irrelevant':hist[o.id]={state:'irrelevant',at};bump=h=>({dismissed:h.dismissed+1,last:at,until:new Date(now.getTime()+(o.cycle==='seasonal'?300:180)*DAY).toISOString()});break;
  case 'remember':{const picked=(input.items?.length?input.items:o.prepared?.items||[]).filter(x=>o.prepared?.items.includes(x));
   if(picked.length){await saveSystem(store,{systemId:o.systemId,items:picked.map(text=>({text,source:'added'}))},now);saved=picked.length;}
   hist[o.id]={state:'accepted',at};break;}
  case 'more':bump=h=>({weight:Math.min(3,(h.weight||0)+1),last:at});break;
  case 'less':bump=h=>({weight:Math.max(-2,(h.weight||0)-1),last:at});break;   // twice: that kind of help stops (allowed())
 }
 if(saved&&input.action==='sort')bump=null;   // saving already counted the yes
 const p=await ensureProfile(store);   // saveSystem may have changed it
 const cur:SystemHint={shown:0,dismissed:0,accepted:0,last:null,until:null,...p.systemHints?.[o.systemId]};
 await store.update('profiles',p.id,{oppHistory:{...(p.oppHistory||{}),...hist},...(bump?{systemHints:{...(p.systemHints||{}),[o.systemId]:{...cur,...bump(cur)}}}:{})});
 await track(store,`help_${input.action}`,{system:o.systemId,cycle:o.cycle,knowledge:o.knowledge,engagement:engagementOf(profile,now),arm:armOf('help_window',profile.userId)},now);
 return {ok:true,sheet,created,saved,prepared};
}
