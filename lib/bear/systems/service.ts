// Proactive Help on the server: whether one suggestion is shown under what she just dropped, the building sheet, saving a
// system she said yes to (idempotent, into her ordinary lists where it has one), and her Proactive Help settings.
// Deterministic throughout: no AI call is made here.
import type {Profile} from '../domain/types.ts';
import {formatAU,todayISO} from '../domain/dates.ts';
import {newId,type BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';
import {describeFact,withoutExpired} from '../memory/context.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {sortOne} from '../services/sorter.ts';
import {listsOf} from '../board/logic.ts';
import {createOne} from '../board/service.ts';
import {fill,systemById} from './catalogue.ts';
import {bestWindow,engagementOf} from './opportunities.ts';
import {matchTitles,personIn,scoreText,type MatchContext} from './match.ts';
import {CATEGORIES,HOUSEHOLD,WEEKS,WINDOWS,type BearSystem,type Fact,type HouseholdKey,type KeptItem,type ProactivePrefs,type Question,type SystemHint,type SystemInstance} from './types.ts';

const DAY=86400e3;
export const DAILY_CAP=3;          // suggestions shown in a day, at most
const BACK_OFF_AFTER=3;            // dismissed in a row → a week's rest
const MAX_LISTS=40;
// Systems kept per person that still read well without one ("your gift ideas", "your prescriptions").
const NO_PERSON_OK=new Set(['013','019','037','088','131']);
const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
export const instanceKey=(id:string,person:string|null)=>person?`${id}:${norm(person).replace(/ /g,'-')}`:id;
export const track=(store:BearStore,event:string,detail:Record<string,unknown>={},now=new Date())=>recordBehaviour(store,'proactive',{event,...detail},now).catch(()=>null);

// ---------- what Bear knows about her household (her own answers first, then what she told Bear elsewhere) ----------
export function householdOf(p:Profile):HouseholdKey[]|null{
 if(p.proactive?.household?.length)return p.proactive.household;
 const lm=p.loadMap?.household;const out=new Set<HouseholdKey>();
 const shape=lm?.shape||[];if(shape.includes('just_me'))out.add('solo');if(shape.includes('partner'))out.add('partner');if(shape.includes('dependants'))out.add('carer');
 if(lm?.pets)out.add('pets');
 for(const c of lm?.children||[])out.add(c.ageBand==='0-4'?'preschool':c.ageBand==='5-11'?'primary':c.ageBand==='12-17'?'teen':'adult_kids');
 // Children she named without ages: children, age unknown, so school-age systems stay possible.
 if(shape.includes('children')&&!(lm?.children||[]).length){out.add('primary');out.add('preschool');}
 return out.size?[...out]:null;
}
const knownNames=(p:Profile)=>[...new Set([...(p.people||[]).filter(x=>x.role!=='me').map(x=>x.name),...(p.family||[]).map(x=>x.name),...(p.knownPeople||[]).map(x=>x.name)].filter(Boolean))];
function contextOf(p:Profile,now:Date):MatchContext{
 const tz=p.lifeRhythm?.timezone||'Australia/Sydney';
 const weekday=new Intl.DateTimeFormat('en-AU',{timeZone:tz,weekday:'long'}).format(now);
 const work=p.loadMap?.workPattern?.type;
 return {known:knownNames(p),household:householdOf(p),categories:p.proactive?.categories||null,working:work==='not_working'?false:p.proactive?.week?true:null,weekday};
}

export interface Suggestion{systemId:string;name:string;line:string;build:string;mode:'build'|'ask';person:string|null;activity:string|null;day:string|null;place:string|null;taskIds:string[];built:boolean}
// Whether the system's suggestion is itself its first question ("Does swimming usually happen on Tuesdays?").
const askMode=(s:BearSystem)=>s.ask[0]?.text===s.offer;

// The one suggestion worth showing under what she just dropped, or none. Shown only with Proactive Help on, never on a day
// she said was wiped out or chaotic, never more than three a day, never a system she dismissed (14 days the first time, 60
// after), a week's rest after three dismissals in a row, and never for something she already has, unless it's a collection
// this thing could be saved into.
export async function suggestFor(store:BearStore,items:{id:string;title:string}[],now=new Date()):Promise<Suggestion|null>{
 if(!items.length)return null;
 const p=await ensureProfile(store);const pro=p.proactive;if(!pro?.on)return null;
 const tz=p.lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);
 if((p.dayMode==='wiped'||p.dayMode==='chaos')&&p.dayModeSetAt&&todayISO(tz,new Date(p.dayModeSetAt))===today)return null;
 if(pro.pausedUntil&&Date.parse(pro.pausedUntil)>now.getTime())return null;
 const shownToday=pro.today?.date===today?pro.today.n:0;if(shownToday>=DAILY_CAP)return null;
 const hints=p.systemHints||{};const built=p.systems||{};
 const tasks=await Promise.all(items.map(i=>store.get('tasks',i.id)));
 // Her own words as well as Bear's title for each thing ("Emma wants a bike…" may have been filed as "Plan the Emma wants…").
 const words=(k:number)=>[...new Set([items[k].title,tasks[k]?.sorted?.originalInput].filter((x):x is string=>!!x))];
 for(const m of matchTitles(items.flatMap((_,k)=>words(k)),contextOf(p,now))){
  const s=m.system;if(m.score<2)break;
  const h=hints[s.id];if(h?.until&&Date.parse(h.until)>now.getTime())continue;
  if(s.person&&!m.person&&!NO_PERSON_OK.has(s.id))continue;
  const inst=built[instanceKey(s.id,m.person)];
  if(inst&&s.use!=='file'&&!askMode(s))continue;   // she has it; Phase 1 doesn't repeat itself
  if(askMode(s)&&(p.facts||[]).some(f=>f.key===s.ask[0].fact&&f.subject===m.activity))continue;   // already answered
  const taskIds=items.filter((_,k)=>words(k).some(w=>scoreText(s,w).score>0)||s.id==='002').map(i=>i.id);
  const ids=taskIds.length?taskIds:items.map(i=>i.id);
  // Already filed into this system's list: nothing to offer.
  if(inst?.listId&&ids.every(id=>tasks.find(t=>t?.id===id)?.listId===inst.listId))continue;
  const v={person:m.person,activity:m.activity,day:m.day?`${m.day}s`:null};
  const sug:Suggestion={systemId:s.id,name:s.name,line:fill(s.offer,v),build:inst?'Save':fill(s.build,v),mode:askMode(s)?'ask':'build',person:m.person,activity:m.activity,day:m.day,place:m.place,taskIds:ids,built:!!inst};
  const hint:SystemHint={shown:(h?.shown||0)+1,dismissed:h?.dismissed||0,accepted:h?.accepted||0,last:now.toISOString(),until:h?.until||null};
  await store.update('profiles',p.id,{systemHints:{...hints,[s.id]:hint},proactive:{...pro,today:{date:today,n:shownToday+1}}});
  await track(store,'system_suggested',{system:s.id,score:m.score},now);
  return sug;
 }
 return null;
}

// ---------- the building sheet ----------
export interface Sheet{systemId:string;name:string;title:string;intro:string;captured:string[];suggested:string[];question:Question|null;save:string;use:BearSystem['use'];person:string|null;place:string|null}
const tidy=(t:string)=>t.replace(/^(buy|get|grab|need|more|pick up)\s+/i,'').replace(/^./,c=>c.toUpperCase()).trim();
export async function systemSheet(store:BearStore,o:{systemId:string;person?:string|null;taskIds?:string[];place?:string|null},now=new Date()):Promise<Sheet|null>{
 const s=systemById(o.systemId);if(!s)return null;
 const p=await ensureProfile(store);const person=o.person||null;
 const inst=p.systems?.[instanceKey(s.id,person)];
 const tasks=(await Promise.all((o.taskIds||[]).slice(0,40).map(id=>store.get('tasks',id)))).filter(t=>t&&t.userId===store.userId);
 // Already captured: what she just said (as she said it) and what this system already keeps.
 const said=tasks.map(t=>s.use==='file'?t!.title:tidy(t!.title));
 const captured=[...new Map([...(inst?.items||[]).map(i=>i.text),...said].map(x=>[norm(x),x])).values()];
 const have=new Set(captured.map(norm));
 const suggested=s.items.filter(i=>!have.has(norm(i))).slice(0,10);
 // The one question worth asking: the first one Bear doesn't already know the answer to.
 const facts=p.facts||[];
 const q=s.ask.find(x=>!(x.fact&&facts.some(f=>f.key===x.fact&&(f.subject||null)===(person||null)))&&!inst?.answers[x.id])||null;
 const v={person,place:o.place||null};
 await track(store,'system_build_opened',{system:s.id},now);
 return {systemId:s.id,name:s.name,title:titleFor(s,person,o.place||null),intro:s.purpose,captured,suggested,question:q?{...q,text:fill(q.text,v)}:null,save:fill(s.save,v),use:s.use,person,place:o.place||null};
}
const titleFor=(s:BearSystem,person:string|null,place:string|null)=>{const t=fill(s.title,{person});return s.use==='checklist'&&place?`${t}: ${place}`:t;};

// ---------- saying yes ----------
export interface SaveInput{systemId:string;person?:string|null;activity?:string|null;place?:string|null;items?:{text:string;source:'captured'|'template'|'added'}[];taskIds?:string[];answer?:{id:string;value:string}|null}
function upsertFact(facts:Fact[],f:Fact){return [...facts.filter(x=>!(x.key===f.key&&(x.subject||null)===(f.subject||null))),f].slice(-300);}
// Find her list by title, or start it (her ordinary Bear Brain list). Same title, same list: saving twice never makes two.
export async function ensureList(store:BearStore,p:Profile,title:string,icon:string):Promise<string|null>{
 const lists=listsOf(p);const same=lists.find(l=>norm(l.title)===norm(title));if(same)return same.id;
 if(lists.length>=MAX_LISTS)return null;
 const id=newId();await store.update('profiles',p.id,{lists:[...lists,{id,title:title.slice(0,40),icon,order:(lists.length?Math.max(...lists.map(l=>l.order)):0)+1}]});return id;
}
const ICON:Record<string,string>={food:'🥫',family:'🎁',planning:'🗓️',children:'🎒',travel:'🧳',home:'🏠',money:'💳',health:'🩺',work:'💼',shared:'🤝',life:'📌'};
// A list's own icon where its group's would mislead (a wishlist isn't a health matter).
const iconOf=(s:{title:string;group:string})=>/\b(?:wish|gift|present)/i.test(s.title)?'🎁':/\bbooks?\b/i.test(s.title)?'📚':ICON[s.group];

export async function saveSystem(store:BearStore,input:SaveInput,now=new Date()){
 const s=systemById(input.systemId);if(!s)throw Object.assign(new Error('Unknown system'),{status:404});
 let p=await ensureProfile(store);const person=input.person?.trim().slice(0,40)||null;const at=now.toISOString();
 const key=instanceKey(s.id,person);const prev=p.systems?.[key];const isNew=!prev;
 const items:KeptItem[]=[...(prev?.items||[])];
 for(const it of input.items||[]){const text=it.text.trim().slice(0,80);if(!text||items.some(x=>norm(x.text)===norm(text)))continue;
  items.push({text,level:it.source==='captured'?'observed':'confirmed',source:it.source==='captured'?'task':'said',at});}
 const answers={...(prev?.answers||{})};let facts=p.facts||[];
 if(input.answer&&input.answer.value.trim()){
  const q=s.ask.find(x=>x.id===input.answer!.id);
  if(q){const value=input.answer.value.trim().slice(0,80);answers[q.id]={value,level:'confirmed',source:'answer',at};
   if(q.fact)facts=upsertFact(facts,{subject:askMode(s)?(input.activity?.trim().toLowerCase().slice(0,40)||null):person,key:q.fact,value,level:'confirmed',source:'answer',system:s.id,at});
   await track(store,'question_answered',{system:s.id,question:q.id},now);}
 }
 const title=titleFor(s,person,input.place||null);let listId=prev?.listId||null;
 const taskIds=(input.taskIds||[]).slice(0,40);
 if(s.use==='file'&&taskIds.length){
  listId=listId&&listsOf(p).some(l=>l.id===listId)?listId:await ensureList(store,p,title,iconOf({title,group:s.group}));
  if(listId)for(const id of taskIds){const t=await store.get('tasks',id);if(t&&t.userId===store.userId&&t.status==='open'&&t.listId!==listId)await store.update('tasks',id,{listId});}
 }
 if(s.use==='checklist'){
  // The chosen items become a short checklist for this occasion (ordinary tasks in one list); the template is kept for next time.
  p=await ensureProfile(store);listId=await ensureList(store,p,title,iconOf({title,group:s.group}));
  if(listId){const tz=p.lifeRhythm?.timezone||'Australia/Sydney';const today=todayISO(tz,now);
   const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});let rank=0;
   for(const it of items){if(open.some(t=>t.listId===listId&&norm(t.title)===norm(it.text)))continue;await createOne(store,sortOne(it.text,today),null,today,rank++,listId,now);}}
 }
 p=await ensureProfile(store);
 const inst:SystemInstance={id:s.id,person,title,listId,place:input.place||prev?.place||null,items,answers,from:[...new Set([...(prev?.from||[]),...taskIds])].slice(-50),createdAt:prev?.createdAt||at,updatedAt:at};
 const h=p.systemHints?.[s.id];
 await store.update('profiles',p.id,{systems:{...(p.systems||{}),[key]:inst},facts,
  systemHints:{...(p.systemHints||{}),[s.id]:{shown:h?.shown||0,dismissed:h?.dismissed||0,accepted:(h?.accepted||0)+1,last:at,until:null}},
  ...(p.proactive?{proactive:{...p.proactive,streak:0}}:{})});
 await track(store,isNew?'system_built':'system_enriched',{system:s.id,items:items.length,answered:!!input.answer},now);
 return {key,instance:inst};
}

// "Dismiss" under the suggestion, or "Not now" in the sheet.
export async function declineSystem(store:BearStore,systemId:string,how:'dismiss'|'later',now=new Date()){
 if(!systemById(systemId))throw Object.assign(new Error('Unknown system'),{status:404});
 const p=await ensureProfile(store);const h=p.systemHints?.[systemId]||{shown:0,dismissed:0,accepted:0,last:null,until:null};
 const dismissed=h.dismissed+(how==='dismiss'?1:0);
 const wait=how==='later'?7:dismissed>=2?60:14;
 const streak=(p.proactive?.streak||0)+(how==='dismiss'?1:0);
 const pro:ProactivePrefs|null=p.proactive?{...p.proactive,streak:streak>=BACK_OFF_AFTER?0:streak,...(streak>=BACK_OFF_AFTER?{pausedUntil:new Date(now.getTime()+7*DAY).toISOString()}:{})}:null;
 await store.update('profiles',p.id,{systemHints:{...(p.systemHints||{}),[systemId]:{...h,dismissed,last:now.toISOString(),until:new Date(now.getTime()+wait*DAY).toISOString()}},...(pro?{proactive:pro}:{})});
 await track(store,how==='dismiss'?'system_dismissed':'system_later',{system:systemId},now);
}

// ---------- Settings ----------
export function proactiveView(p:Profile,at=new Date()){
 const systems=Object.entries(p.systems||{}).map(([key,i])=>({key,id:i.id,name:systemById(i.id)?.name||i.id,title:i.title,items:i.items.map(x=>x.text),
  answers:Object.entries(i.answers).map(([q,a])=>({question:fill(systemById(i.id)?.ask.find(x=>x.id===q)?.text||q,{person:i.person}),value:a.value})),listId:i.listId}));
 // What she already told Bear elsewhere (the "people" and "work" screens), to start the two questions from.
 const work=p.loadMap?.workPattern?.type;const week=work==='full_time'?'mon_fri':work==='part_time'?'part_time':work==='shift'?'shifts':null;
 // One record of what Bear has learned, shared by every system (Emma's birthday serves gift ideas, the birthday reminder and the
 // week ahead), each with where it came from and when, so she can see it and correct it.
 const facts=withoutExpired(p,new Date()).facts?.map(f=>{const d=describeFact(f);
  return {key:f.key,subject:f.subject,label:d.label,value:d.value,raw:f.value,level:f.level,from:d.from,system:f.system?systemById(f.system)?.name||null:null,at:f.at};})||[];
 // Kinds of help she paused ("Not relevant", "Less like this", or dismissed), with when they come back.
 const now=Date.now();const paused=Object.entries(p.systemHints||{}).filter(([,h])=>(h.until&&Date.parse(h.until)>now)||(h.weight||0)<=-2)
  .map(([id,h])=>({id,name:systemById(id)?.name||id,until:(h.weight||0)<=-2?null:h.until}))
  .concat(Object.entries(p.oppMuted||{}).filter(([,m])=>Date.parse(m.until)>now).map(([f,m])=>({id:`m:${f}`,name:m.label,until:m.until})));
 // Her Outlook calendar, once Bear has read it: how many upcoming events it found worth preparing for (titles stay private).
 const outlook=p.calendarMoments?{at:p.calendarMoments.at,count:p.calendarMoments.events.length}:null;
 // The time she actually answers in, once Bear has seen enough to be fairly sure (never more than a lean).
 const best=p.proactive?.on?bestWindow(p,at):null;const bestTime=best?{key:best.key,label:WINDOWS.find(w=>w.key===best.key)?.label||best.key}:null;
 return {prefs:p.proactive||{on:false},systems,facts,paused,outlook,bestTime,engagement:p.proactive?.on?engagementOf(p,new Date()):null,
  derived:{household:householdOf({...p,proactive:null}),week},options:{categories:CATEGORIES,household:HOUSEHOLD,week:WEEKS,windows:WINDOWS,
   notify:[{key:'daily',label:'About once a day at most'},{key:'fewer',label:'A couple of times a week'},{key:'none',label:'No notifications (Bear Helps only)'}]}};
}
// Settings: forget something Bear learned (or correct it), or bring back a kind of help she paused.
export async function editLearned(store:BearStore,o:{forgetFact?:{key:string;subject:string|null};correct?:{key:string;subject:string|null;value:string};resume?:string},now=new Date()){
 const p=await ensureProfile(store);const at=now.toISOString();
 const same=(f:Fact,k:{key:string;subject:string|null})=>f.key===k.key&&(f.subject||null)===(k.subject||null);
 let facts=p.facts||[];const hints={...(p.systemHints||{})};
 if(o.forgetFact){facts=facts.filter(f=>!same(f,o.forgetFact!));await track(store,'fact_forgotten',{key:o.forgetFact.key},now);}
 if(o.correct){const old=facts.find(f=>same(f,o.correct!));if(old){facts=[...facts.filter(f=>!same(f,o.correct!)),{...old,value:o.correct.value.trim().slice(0,80),level:'confirmed',source:'answer',at}];
  await track(store,'fact_corrected',{key:o.correct.key,was:old.level},now);}}
 const muted={...(p.oppMuted||{})};
 if(o.resume?.startsWith('m:')){delete muted[o.resume.slice(2)];await track(store,'help_resumed',{moment:o.resume.slice(2)},now);}
 else if(o.resume&&hints[o.resume]){hints[o.resume]={...hints[o.resume],until:null,weight:0};await track(store,'help_resumed',{system:o.resume},now);}
 await store.update('profiles',p.id,{facts,systemHints:hints,oppMuted:muted});
 return proactiveView({...p,facts,systemHints:hints,oppMuted:muted});
}
export async function setProactive(store:BearStore,patch:Partial<Pick<ProactivePrefs,'on'|'categories'|'household'|'week'|'windows'|'notify'|'calendar'>>&{via?:'onboarding'|'settings'},now=new Date()){
 const p=await ensureProfile(store);const prev=p.proactive||{on:false};
 const answered=['categories','household','week','windows'].some(k=>k in patch);
 const next:ProactivePrefs={...prev,...('on' in patch?{on:!!patch.on}:{}),
  ...('categories' in patch?{categories:patch.categories?.length?patch.categories:null}:{}),...('household' in patch?{household:patch.household?.length?patch.household:null}:{}),
  ...('week' in patch?{week:patch.week||null}:{}),...('windows' in patch?{windows:patch.windows?.length?patch.windows:null}:{}),
  ...('notify' in patch?{notify:patch.notify||null}:{}),...('calendar' in patch?{calendar:patch.calendar!==false}:{}),
  ...(answered?{answeredAt:now.toISOString()}:{})};
 // Turning calendar reading off also drops what was kept from it.
 // Turning it back on reads the calendar again at the next chance.
 const calOff='calendar' in patch&&patch.calendar===false,calOn='calendar' in patch&&patch.calendar!==false&&prev.calendar===false;
 const cal=p.calendarMoments&&(calOff||calOn)?{calendarMoments:{at:calOn?new Date(0).toISOString():p.calendarMoments.at,events:[]}}:{};
 await store.update('profiles',p.id,{proactive:next,...cal});
 if('calendar' in patch&&(patch.calendar!==false)!==(prev.calendar!==false))await track(store,patch.calendar===false?'calendar_read_off':'calendar_read_on',{},now);
 if('notify' in patch&&patch.notify!==prev.notify)await track(store,'notify_changed',{to:patch.notify||'daily'},now);
 if('on' in patch&&!!patch.on!==!!prev.on)await track(store,patch.on?'proactive_on':'proactive_off',{via:patch.via||'settings'},now);
 if(answered)await track(store,'onboarding_answered',{via:patch.via||'settings',categories:next.categories?.length||0,household:next.household?.length||0,week:!!next.week,windows:next.windows?.length||0,
  skipped:['categories','household','week','windows'].filter(k=>!(next as unknown as Record<string,unknown>)[k])},now);
 return next;
}
// Settings: take an item out of a system, or forget a system entirely (its list and tasks stay; they are hers).
export async function editSystem(store:BearStore,key:string,o:{removeItem?:string;forget?:boolean},now=new Date()){
 const p=await ensureProfile(store);const inst=p.systems?.[key];if(!inst)throw Object.assign(new Error('Not found'),{status:404});
 const systems={...(p.systems||{})};
 if(o.forget){delete systems[key];await track(store,'system_forgotten',{system:inst.id},now);}
 else if(o.removeItem)systems[key]={...inst,items:inst.items.filter(i=>norm(i.text)!==norm(o.removeItem!)),updatedAt:now.toISOString()};
 await store.update('profiles',p.id,{systems});
 return proactiveView({...p,systems});
}
export {personIn};
