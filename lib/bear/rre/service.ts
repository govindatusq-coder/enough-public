// RRE part 6: storage. One record per responsibility (the task), with Bear's plan kept on it. Drop Bear creates them,
// Lighten Load asks the engine for one action, Bear Brain shows them all. All three read the same records.
import {SHOP_FAMILIES,shopKind} from '../lists/shop.ts';
import {aiConsented} from '../ai/consent.ts';
import {areaListFor} from '../adaptive/domain.ts';
import {partsFor,partsToAsk} from './parts.ts';
import {dayLabel,waitContract,waitText,watchLine} from './monitor.ts';
import {assessRelief,LEVEL_NAMES} from '../relief/levels.ts';
import {z} from 'zod';
import {addDays,formatAU,localParts,todayISO,zonedDateTime} from '../domain/dates.ts';
import {blankStarter,notYet} from '../understand/routine-settings.ts';
import {healLists} from '../lists/heal.ts';
import {areaLabels} from '../domain/labels.ts';
import type {AIInference,Profile,Task} from '../domain/types.ts';
import {stamp,type BearStore} from '../store/store.ts';
import type {StructuredModelProvider} from '../ai/provider.ts';
import {activeDayMode,ensureProfile} from '../services/profile.ts';
import {completeSchema,completeTask} from '../services/completion.ts';
import {acceptPlan} from '../services/reminder-planning.ts';
import {listsOf,minutesFor,suggestList,type BearList} from '../board/logic.ts';
import {openTasks} from '../board/service.ts';
import type {Kind,Method} from './model.ts';
import {advance,buildPlan,currentStep,isStockMessage,realWork,RULES_VERSION,resolveWait,selectedPath,statusLabel as baseLabel,statusOf as planStatus,switchPathway,bearMayShow,type Plan,type Prepared,type RStatus} from './plan.ts';
// A habit or goal grows at her pace: never "Ready for action" or "Captured" like a job waiting to be done.
const labelFor=(s:RStatus,p:Plan)=>p.kind==='aspiration'&&(s==='captured'||s==='ready'||s==='planning')?'At your own pace':s==='waiting'?(p.dependencies.some(d=>d.status==='open'&&d.kind==='delivery')?'Waiting for delivery':'Waiting for a response'):baseLabel[s];
import {chooseMoment,nextForHer,type Candidate} from './decide.ts';
import {prepareFor} from './prepare.ts';
import {updateTask} from '../services/task-edit.ts';
import {saidDate} from '../services/sorter.ts';
import {statedDate} from '../understand/stated-date.ts';
import {aiSignUp,isSearching,isSignUpTask,isSignUpMiss,searchingPrepared,searchSignUp,searchStalled,signUpHints,signUpPrepared,signUpQuestion,SIGNUP_TITLE} from './signup.ts';
import type {Researcher} from '../services/lookup.ts';
import type {Research} from '../research/model.ts';
import {chooseShare} from './share-pick.ts';
import {judgeSignUp,judgeSignUps} from './signup-ai.ts';
import {allProgress,archiveFinished,progressFor,recentlyDone} from '../lists/progress-service.ts';
import {toDone,toItem,type ListProgress} from '../lists/progress.ts';
import {coachList,dismissStep} from '../lists/coach-ai.ts';
import {attributesOf} from '../adaptive/attributes.ts';
import {delegationFrom,learnedList,learnStrategy,mayAskFeedback,settledDays} from '../adaptive/learning.ts';
import {noteDeferred,recordRelief} from '../adaptive/relief.ts';
import {isKnownList,ruleSuggestion} from '../adaptive/lists.ts';
import {adaptiveMoment} from '../adaptive/strategy.ts';
import {conditionFor} from '../adaptive/flags.ts';
import {flags} from '../flags.ts';
import {PERSONAL_CALL} from '../board/help.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {describePreference,learn,purchasePreference} from './prefs.ts';
import {assistOn,isPurchaseHelp,NAMES_A_TRADE,purchaseHelp,readingFor} from '../purchase/assist.ts';
import {textOf} from '../purchase/service.ts';
import {asText,briefFor,missing} from './brief.ts';
import {workFromBrief} from './brief-work.ts';
import {ConfirmError} from '../services/task-inference.ts';

// A routine (the washing, the bins) is never "Ready for you to check" unless Bear really made something for it: it's just done
// each time it comes round.
function statusOf(p:Plan,taskStatus:string,today:string,t?:Pick<Task,'repeat'>):RStatus{
 const s=planStatus(p,taskStatus,today);
 return s==='awaiting_approval'&&t?.repeat&&!realWork(p.execution.prepared)?'ready':s;
}
async function ctxOf(store:BearStore,now:Date){
 const profile=await ensureProfile(store);const tz=profile.lifeRhythm.timezone||'Australia/Sydney';
 const family=[...(profile.family||[]).map(f=>({name:f.name,relation:f.relation,age:f.age})),...(profile.people||[]).filter(p=>p.name&&!['me','pet'].includes(p.role)).map(p=>({name:p.name,relation:p.role,age:null}))]
  .filter((f,i,a)=>f.name&&a.findIndex(x=>x.name.toLowerCase()===f.name.toLowerCase())===i);
 return {profile,tz,today:todayISO(tz,now),children:family.filter(f=>f.relation==='child').map(f=>f.name),family,lists:listsOf(profile)};
}
type Ctx=Awaited<ReturnType<typeof ctxOf>>;
// A sign-up read by Bear's AI changes the plan, so it's part of what the plan was built from (only when it said yes, so every
// other plan keeps the basis it had).
const basisOf=(t:Task)=>`${t.title}|${t.dueAt||''}|${t.listId||''}|${t.rreChoice||''}${aiSignUp(t)?'|sign-up':''}`;

// Bear's plan for a task, built the first time it's needed and rebuilt when the task changes. Progress already made
// (a step done, something prepared, a delivery being waited on) is carried over, never thrown away.
// A date she said ("wife's birthday, May 5") that didn't make it onto the task when it was filed: Bear fills it in once,
// from her own words only. Never when she wasn't sure, never a past date, and never again if she later clears it.
async function withStatedDate(store:BearStore,task:Task,today:string):Promise<Task>{
 if(task.dueAt||task.dateFromWords!==undefined&&task.dateFromWords!==null||task.status!=='open')return task;
 const u=task.understood;if(u?.unsureDate||u?.tentative||u?.condition)return task;
 const said=task.sorted?.originalInput||'';if(!said)return task;
 const d=saidDate(said,today).date??statedDate(said,today);if(!d||d<today)return task;
 const next=await updateTask(store,task.id,{dueAt:d}).catch(()=>null);if(!next)return task;
 return store.update('tasks',task.id,{dateFromWords:d,...(task.timingBy!=='user'?{timing:'time_sensitive' as const}:{})});
}
export async function ensurePlan(store:BearStore,task:Task,ctx:Ctx,now:Date):Promise<Plan>{
 task=await withStatedDate(store,task,ctx.today);
 const cur=task.rre;
 if(cur&&cur.rules===RULES_VERSION&&cur.basis===basisOf(task)){
  const fresh=await freshen(store,task,cur,ctx,now);if(fresh!==cur)await store.update('tasks',task.id,{rre:fresh});return fresh;}
 const pref=purchasePreference(ctx.profile.preferences);
 let plan=buildPlan({id:task.id,title:task.title,original:task.sorted?.originalInput||task.title,dueAt:task.dueAt,listId:task.listId??null,today:ctx.today,children:ctx.children,aiSignUp:aiSignUp(task)?{activity:task.signUp?.activity??null,forWhom:task.signUp?.forWhom??null}:null,minutesGuess:minutesFor(task),prefer:{method:IN_PERSON.test(task.title)?'in_person':pref.method},chosen:task.rreChoice??cur?.selected??null},now);
 // A sign-up still holding the old generic form checklist starts again, so Bear looks for the club's page instead.
 const oldSignUp=plan.kind==='form'&&isSignUpTask(task)&&!!cur?.execution.prepared&&cur.execution.prepared.title!==SIGNUP_TITLE;
 if(cur&&!oldSignUp&&cur.kind===plan.kind&&(cur.stepIndex>0||cur.execution.prepared||cur.execution.setAside||cur.dismissed.length)&&plan.pathways.some(p=>p.id===cur.selected)){
  // Notes prepared before Bear kept their basis: worked out from the plan they were carried over from.
  const old=cur.execution.prepared,was=cur.basis?.split('|');
  const execution=old&&!old.basis&&was&&was.length>=2?{...cur.execution,prepared:{...old,basis:`${was[0]}|${was[1]}|${cur.selected}`}}:cur.execution;
  plan={...plan,selected:cur.selected,chosenBy:cur.chosenBy,stepIndex:cur.stepIndex,execution,dependencies:cur.dependencies,dismissed:cur.dismissed,deadlines:{...plan.deadlines,followUp:cur.deadlines.followUp}};
  plan=await freshen(store,task,plan,ctx,now);
 }else if(cur?.execution.prepared&&cur.kind!==plan.kind){
  // It's become a different kind of job: what Bear had ready no longer fits. Said, never silently dropped, and redone
  // straight away where Bear can do that from rules alone.
  plan={...plan,execution:{...plan.execution,log:[{at:now.toISOString(),text:`Bear set aside its ${cur.execution.prepared.title.toLowerCase()}: this is now a different kind of job`}]}};
  if(flags.prepareOnDrop()&&task.status==='open'&&PREPARE_ON_DROP.has(plan.kind)&&!(plan.kind==='call'&&PERSONAL_CALL.test(task.title))&&currentStep(plan)?.who==='bear'){
   const done=await prepareStep(store,null,task,plan,ctx,now,{only:true});if(done)plan=handBack(done,ctx.today,now);}
 }
 plan={...plan,basis:basisOf(task)};
 await store.update('tasks',task.id,{rre:plan});
 return plan;
}
// Where it shows in Bear Brain: her own choice always; otherwise Bear's best guess. Bear's guess is never written over hers.
const byKind:Record<Kind,string>={acquire:'night',gifts:'week',appointment:'calls',call:'calls',form:'night',bill:'night',followup:'followup',chore:'spare',aspiration:'aspire',general:'spare'};
// Her own words saying it's done in person ("pick up the prescription", "on the way home") beat Bear's default of ordering online.
const IN_PERSON=/\b(pick(?:ing)? up|collect|drop(?:ping)? off|on the way(?: home)?|at the shops?|in person|in store|from the (?:chemist|pharmacy|shop|bakery|butcher|post office))\b/i;
// A grocery list holds groceries: a present, a kettle or a wait-for-the-sale never lands in it by Bear's guess (it used to
// take anything "bought"). Her own moves still win.
const GROCERY_LIST=/\b(?:groceries|grocery|woolies|woolworths|coles|aldi|iga|costco|supermarket|foodworks|harris farm)\b/i;
export function categoryOf(t:Task,p:Plan,lists:BearList[],learning:Parameters<typeof suggestList>[2],adaptive?:{profile:Profile;status:RStatus}):{id:string;by:'you'|'bear'}{
 const got=categoryOf0(t,p,lists,learning,adaptive);if(got.by==='you'||!shopKind(t.title))return got;
 const l=lists.find(x=>x.id===got.id);if(!l||!GROCERY_LIST.test(l.title))return got;
 return categoryOf0(t,p,lists.filter(x=>x.id!==l.id),learning,adaptive);
}
function categoryOf0(t:Task,p:Plan,lists:BearList[],learning:Parameters<typeof suggestList>[2],adaptive?:{profile:Profile;status:RStatus}):{id:string;by:'you'|'bear'}{
 const ids=new Set(lists.map(l=>l.id));
 if(t.listId&&ids.has(t.listId))return {id:t.listId,by:'you'};
 // A suggestion saved when it was dropped is re-checked below, after what she has taught Bear and the area of life: one
 // saved from weak evidence (a single shared word like "2027") must not keep a thing in the wrong list.
 // What she has taught Bear about this kind of thing (two or more of her own moves) comes before any rule.
 const attrs=adaptive?attributesOf(t,p,{status:adaptive.status}):null;
 const learned=attrs?learnedList(adaptive!.profile.adaptive,attrs,ids):null;if(learned)return {id:learned.listId,by:'bear'};
 const sug=suggestList(t.title,lists,learning);
 if(sug?.by==='learned'&&ids.has(sug.listId))return {id:sug.listId,by:'bear'};
 // Shopping, by kind, when she has the list for it: a present in Gift ideas, a wait-for-a-sale in Wait for a sale, other
 // things to buy in Things to buy. With no such list it goes where it always did.
 const shop=shopKind(t.title);const shopList=shop?lists.find(l=>SHOP_FAMILIES[shop].listRe.test(l.title.trim())):null;if(shopList)return {id:shopList.id,by:'bear'};
 // A list of hers named for an area of life (Work, Wellbeing, Kids, Money…) takes what clearly belongs to that area,
 // before Bear's when-and-how lists: drinking more water is wellbeing, not Night Time and never Work.
 const area=areaListFor(`${t.title} ${t.sorted?.originalInput||''}`,p.kind,lists);if(area)return {id:area,by:'bear'};
 if(t.suggestion&&!t.suggestion.ignored&&ids.has(t.suggestion.listId))return {id:t.suggestion.listId,by:'bear'};
 const s=sug?.listId;
 if(s&&ids.has(s))return {id:s,by:'bear'};
 // Lists from one of the suggested sets: place by what the responsibility is (its attributes), not its wording.
 if(attrs&&lists.some(l=>isKnownList(l.id)&&!byKindIds.has(l.id))){const r=ruleSuggestion(attrs,lists,delegationFrom(adaptive!.profile.temporal?.dims.delegationAccess??.5,adaptive!.profile.adaptive),adaptive!.profile.listStyle??null);if(r)return {id:r,by:'bear'};}
 // Buying something is Night Time in Bear's originals (ordering online once the kids are in bed), unless her own words say
 // it's done in person ("pick up the prescription", "on the way home"): then it's an errand, never Night Time.
 const k=p.kind==='acquire'&&IN_PERSON.test(t.title)?'spare':byKind[p.kind];
 if(ids.has(k))return {id:k,by:'bear'};
 // Nothing fits: a general "whenever" list of hers. Never simply whichever list happens to be first (that put drinking
 // water in Work): with no general list it shows under Everything else until she moves it, and Bear learns from that.
 const general=lists.find(l=>/\b(time[- ]?permitting|when i have (?:time|capacity)|whenever|any ?time|later|to ?do|other|general|everything else|misc)/i.test(l.title));
 return {id:general?.id||OTHER_LIST,by:'bear'};
}

const byKindIds=new Set(Object.values(byKind));
// When Bear can't bring a job's plan up to date (an older record, a failed save), it still shows: with the plan it already
// had, or one worked out on the spot (not saved). A job of hers is never left off her screens because Bear's planning failed.
export function fallbackPlan(task:Task,ctx:Ctx,now:Date):Plan|null{
 const cur=task.rre;
 if(cur&&Array.isArray(cur.pathways)&&cur.pathways.length&&cur.execution&&cur.deadlines&&Array.isArray(cur.dependencies))return cur;
 try{return buildPlan({id:task.id,title:String(task.title||'Untitled'),original:String(task.title||'Untitled'),dueAt:typeof task.dueAt==='string'?task.dueAt:null,listId:typeof task.listId==='string'?task.listId:null,today:ctx.today,children:ctx.children,aiSignUp:null,minutesGuess:15,prefer:{method:null},chosen:null},now);}
 catch{return null;}
}
async function rows(store:BearStore,now:Date){
 const ctx=await ctxOf(store,now);const tasks=await openTasks(store,{now});
 const out:{task:Task;plan:Plan;status:RStatus}[]=[];
 for(const t of tasks){
  let plan:Plan|null=null;try{plan=await ensurePlan(store,t,ctx,now);}catch(e){console.error('[bear] plan failed',t.id,(e as Error)?.message);plan=fallbackPlan(t,ctx,now);}
  if(!plan)continue;
  let status:RStatus='ready';try{status=statusOf(plan,t.status,ctx.today,t);}catch{/* shown as ready */}
  out.push({task:t,plan,status});
 }
 return {ctx,rows:out};
}

// Where each thing she just dropped now sits in Bear Brain (the same list Bear Brain shows it in), for Drop Bear's "Done".
export async function placedIn(store:BearStore,ids:string[],now=new Date()):Promise<Record<string,{listId:string;title:string;icon:string}>>{
 const out:Record<string,{listId:string;title:string;icon:string}>={};if(!ids.length)return out;
 const ctx=await ctxOf(store,now);
 for(const id of ids){
  try{const t=await store.get('tasks',id);if(!t||t.status!=='open')continue;
   let plan:Plan|null=null;try{plan=await ensurePlan(store,t,ctx,now);}catch{plan=fallbackPlan(t,ctx,now);}if(!plan)continue;
   const cat=categoryOf(t,plan,ctx.lists,ctx.profile.listLearning,{profile:ctx.profile,status:statusOf(plan,t.status,ctx.today,t)});
   const l=ctx.lists.find(x=>x.id===cat.id);out[id]=l?{listId:l.id,title:l.title,icon:l.icon}:{listId:OTHER_LIST,title:'Everything else',icon:'📋'};
  }catch{/* said without its list */}
 }
 return out;
}

// ---------- Lighten Load ----------
export const momentSchema=z.object({minutes:z.number().int().min(1).max(240),exclude:z.array(z.string().uuid()).max(50).default([]),unsure:z.boolean().optional()}).strict();
export async function recommend(store:BearStore,input:z.infer<typeof momentSchema>,now=new Date(),env:Record<string,string|undefined>=process.env){
 const {ctx,rows:r}=await rows(store,now);
 const items:Candidate[]=r.map(({task,plan})=>({taskId:task.id,title:task.title,listId:categoryOf(task,plan,ctx.lists,ctx.profile.listLearning,{profile:ctx.profile,status:statusOf(plan,task.status,ctx.today)}).id,plan,status:task.status,readiness:task.readiness??null,blockedByShare:task.sharedOut?.mode==='transfer'&&task.readiness==='waiting'}));
 // The adaptive engine: the same feasibility checks, then help suited to how her days work (if she has said), with the
 // decision kept for checking. With no answers it chooses exactly as Lighten Load always has.
 const condition=conditionFor(env,!!ctx.profile.temporal);
 const attrs=new Map(r.map(({task,plan,status})=>[task.id,attributesOf(task,plan,{status})]));
 const hourLocal=Number(new Intl.DateTimeFormat('en-AU',{timeZone:ctx.tz,hour:'numeric',hourCycle:'h23'}).format(now));
 // The Cognitive Relief Policy decides (BEAR_RELIEF_POLICY=off returns to the earlier adaptive scoring: an operations
 // switch for rollback, not an experiment). What she said about today ("wiped", "chaos") is a moment, not a trait.
 const day=activeDayMode(ctx.profile,ctx.today);const capacity=day==='chaos'?'very_low':day==='wiped'?'low':'normal';
 const policy=env.BEAR_RELIEF_POLICY==='off'?'adaptive':'relief';
 const res=adaptiveMoment(items,{minutes:input.minutes,unsure:input.unsure,now,today:ctx.today,timeZone:ctx.tz,exclude:input.exclude,last:ctx.profile.rreLast??null,
  profile:ctx.profile.temporal||null,learning:ctx.profile.adaptive||null,attrs,tasks:new Map(r.map(x=>[x.task.id,x.task])),hourLocal,condition:condition==='A'?'B':condition,
  policy,capacity,canPrepare:id=>{const row=r.find(x=>x.task.id===id);return !!row&&row.plan.kind!=='gifts';}});
 // Prepare before presenting: when Bear can do its part without AI or any outside action (a draft, a shortlist, the details),
 // it does it now, so she sees something ready to look at rather than another job.
 if(res.recommendation?.intervention==='prepare'){try{const d=await giveToBear(store,null,res.recommendation.taskId,now);
  // Only say it's ready when Bear really prepared something; with nothing specific to add, it's simply her step.
  res.recommendation=d.prepared?{...res.recommendation,needsBear:false,primary:{kind:'review',label:'Review it'},note:'Bear has got it ready. It just needs a quick look.',minutes:d.next?.minutes??res.recommendation.minutes}
   :{...res.recommendation,needsBear:false,primary:{kind:'do',label:'Let’s do it'},note:null,minutes:d.next?.minutes??res.recommendation.minutes};}catch{/* offered as it is */}}
 // The decision trace is kept (last 10) for checking how Bear decided; it is not shown in the app.
 await store.update('profiles',ctx.profile.id,{rreTrace:[res.trace,...(ctx.profile.rreTrace||[])].slice(0,10),// Browsing alternatives ("Something else") doesn't replace the main suggestion for this window.
  ...(res.recommendation&&!input.exclude.length?{rreLast:{taskId:res.recommendation.taskId,minutes:input.minutes,at:now.toISOString()}}:{})});
 return {recommendation:res.recommendation,message:res.message,suggestMinutes:res.suggestMinutes,waiting:res.waiting,alternative:res.alternative,adaptive:res.adaptive,
  // Optional feedback is offered at most once a day, and only once she has told Bear how her days work.
  // Minimum viable interaction: optional questions are never asked on a day she's said is hard.
  // Nor on a day of the week she has shown is usually busy (settled days).
  askFeedback:!!ctx.profile.temporal&&capacity==='normal'&&!settledDays(ctx.profile.adaptive).busy.includes(new Date(`${ctx.today}T12:00:00Z`).getUTCDay())&&mayAskFeedback(ctx.profile.adaptive,now)};
}
// "No time? Hand something off": one task someone else could do, or null (Bear says so honestly).
export const sharePickSchema=z.object({exclude:z.array(z.string().uuid()).max(50).default([])}).strict();
export async function recommendShare(store:BearStore,input:z.infer<typeof sharePickSchema>,now=new Date()){
 const {ctx,rows:r}=await rows(store,now);
 return {suggestion:chooseShare(r,{today:ctx.today,exclude:input.exclude})};
}
// What she did with a Lighten Load suggestion, kept so we can see whether handing off helps: did she ask someone, ask for
// another, or say not now. Only the choice and the task id are kept; never her words.
export const momentFeedbackSchema=z.object({taskId:z.string().uuid(),surface:z.enum(['finish','share']),response:z.enum(['do_it','ask_someone','another','not_now']),strategy:z.enum(['allocate','prioritise','synchronise','adapt','match','offload','protect']).optional()}).strict();
export async function momentFeedback(store:BearStore,input:z.infer<typeof momentFeedbackSchema>,now=new Date()){
 const accepted=input.response==='do_it'||input.response==='ask_someone';
 await recordBehaviour(store,accepted?'suggestion_accepted':'suggestion_rejected',{kind:`moment_${input.surface}`,response:input.response,taskId:input.taskId,strategy:input.strategy??null},now);
 // Which kinds of help she takes up (strategy learning). "Another" or "not now" is read gently: it counts, but says nothing about her.
 if(input.strategy){const p=await ensureProfile(store);await store.update('profiles',p.id,{adaptive:learnStrategy(p.adaptive,input.strategy,accepted)});}
 if(input.response==='not_now')await noteDeferred(store,now);   // settled days: a day she puts things off
 if(accepted)await recordRelief(store,{event:'decision_simplified',taskId:input.taskId,source:'got_a_moment',verified:'user_confirmed',visible:false},now);
}
// "Something's wrong" or "Dismiss" on what Bear prepared. Either way it's set aside at once (nothing is sent anywhere). A report
// also keeps what she said on the job, so the next look uses it, and is counted (the reason only, never her words) so whoever
// runs Load Bear can see what Bear gets wrong. A sign-up Bear got wrong goes back to asking which club or suburb.
export const PREPARED_REASONS=['wrong_place','wrong_details','message','not_asked','other'] as const;
export const reportPreparedSchema=z.object({action:z.enum(['wrong','dismiss']),reason:z.enum(PREPARED_REASONS).optional(),note:z.string().trim().max(300).optional()}).strict();
const REASON_WORDS:Record<typeof PREPARED_REASONS[number],string>={wrong_place:'wrong place or club',wrong_details:'details were wrong',message:'the message needs changing',not_asked:'not what I asked for',other:'something else'};
export async function reportPrepared(store:BearStore,taskId:string,input:z.infer<typeof reportPreparedSchema>,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t||!t.rre)throw new Error('not_found');const plan=t.rre;const p=plan.execution.prepared;if(!p)throw new Error('already_done');
 const ctx=await ctxOf(store,now);const at=now.toISOString();const wrong=input.action==='wrong';
 const signUp=p.title===SIGNUP_TITLE;
 const replaced:Prepared|null=wrong&&signUp?{kind:'note',title:SIGNUP_TITLE,lines:['You said this wasn’t right. Tell Bear which club, or your suburb, and it will look again.'],links:[],note:'',at}:null;
 const next:Plan={...plan,execution:{...plan.execution,prepared:replaced,state:['ready_for_review','awaiting_approval'].includes(plan.execution.state)?'not_started':plan.execution.state,setAside:wrong&&signUp?null:at,
  log:[...plan.execution.log,{at,text:wrong?`You told Bear its ${p.title.toLowerCase()} wasn’t right`:`You set aside Bear’s ${p.title.toLowerCase()}`}].slice(-30)}};
 const said=wrong?[input.reason?REASON_WORDS[input.reason]:'',input.note||''].filter(Boolean).join(': '):'';
 // Her words go on her own job (for the next look), not into the report.
 const notes=wrong&&said&&!signUp?[(t.notes||'').trim(),`Not right last time: ${said}`].filter(Boolean).join('\n').slice(-1000):t.notes??null;
 const saved=await store.update('tasks',t.id,{rre:next,notes});
 await recordBehaviour(store,'load_action',{action:wrong?'prepared_wrong':'prepared_dismissed',kind:p.kind,signUp,reason:wrong?input.reason||'other':null,taskId:t.id},now).catch(()=>null);
 return detailFrom(saved,next,ctx);
}
export async function skip(store:BearStore,taskId:string,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t)throw new Error('not_found');const ctx=await ctxOf(store,now);const plan=await ensurePlan(store,t,ctx,now);
 // A skip means "not now", not "not important": it's only held back for a day, and never if a deadline is close.
 await store.update('tasks',t.id,{rre:{...plan,dismissed:[...plan.dismissed,now.toISOString()].slice(-10)}});
 const p=await store.get('profiles',ctx.profile.id);if(p?.rreLast?.taskId===taskId)await store.update('profiles',p.id,{rreLast:null});
}

// ---------- Give it to Bear ----------
export const DAILY_GIFT_IDEAS=10;
async function giftIdeas(store:BearStore,provider:StructuredModelProvider|null,family:Ctx['family'],now:Date):Promise<Record<string,string[]>|null>{
 if(!provider||!family.length)return null;
 const since=now.getTime()-24*3600000;const used=(await store.list('ai_inferences',{where:[{column:'service',value:'GiftIdeas'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;if(used>=DAILY_GIFT_IDEAS)return null;
 const schema={type:'object',additionalProperties:false,required:['people'],properties:{people:{type:'array',items:{type:'object',additionalProperties:false,required:['name','ideas'],properties:{name:{type:'string'},ideas:{type:'array',items:{type:'string'}}}}}}};
 const started=Date.now();
 try{
  const r=await provider.extract({schema,system:'You suggest Christmas gift ideas for an Australian family. Give two or three short, general gift ideas per person (types of gift, not specific products, brands, prices or shops). Use only the details given. Australian English.',text:family.map(f=>`${f.name} (${f.relation}${f.age?`, age ${f.age}`:''})`).join('\n'),images:[],documents:[],maxOutputTokens:800,effort:'low'});
  const out=r.output as {people?:{name:string;ideas:string[]}[]};const names=new Set(family.map(f=>f.name));
  const ideas=Object.fromEntries((out.people||[]).filter(p=>names.has(p.name)&&Array.isArray(p.ideas)).map(p=>[p.name,p.ideas.filter(x=>typeof x==='string').map(x=>x.slice(0,60)).slice(0,3)]));
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'GiftIdeas',provider:r.provider,model:r.model,promptHash:'gifts-1',rawOutput:null,latencyMs:r.latencyMs,usage:r.usage??null,ok:true,error:null}));
  return Object.keys(ideas).length?ideas:null;
 }catch(e){await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'GiftIdeas',provider:provider.name,model:provider.model,promptHash:'gifts-1',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:String((e as Error)?.message||e).slice(0,200)})).catch(()=>null);return null;}
}
// What Bear prepares for the current step, with the facts it needs. `only` limits it to real preparation (call notes, a
// draft, a checklist), not a generic list of steps, so preparing early never stands in for something better later.
// What Bear's preparation is based on: if any of these change, what it wrote may no longer fit.
export const contentBasis=(t:Pick<Task,'title'|'dueAt'>,plan:Pick<Plan,'selected'>)=>`${t.title}|${t.dueAt||''}|${plan.selected}`;
export const PREPARED_STALE_DAYS=14;
/** Why prepared material no longer fits this job, in her terms, or null if it still does. Older records (no basis) are left be. */
export function staleReason(p:Prepared,t:Pick<Task,'title'|'dueAt'>,plan:Pick<Plan,'selected'>,now:Date):string|null{
 if(!p.basis)return null;
 const [title,due,sel]=p.basis.split('|');
 if(sel!==plan.selected)return 'you chose another way to do it';
 if(due!==(t.dueAt||''))return 'the date changed';
 if(title!==t.title)return 'you changed what it says';
 if(p.kind!=='shortlist'&&now.getTime()-Date.parse(p.at)>PREPARED_STALE_DAYS*864e5)return 'it was a while ago';
 return null;
}
// Her own gift-ideas list for this occasion ("Gift ideas for wife’s birthday" for "Wife’s birthday"): what she's jotted there.
const IDEA_LIST=/\b(?:gift|present|pressie)\s+ideas\b|^ideas\s+for\b/i;
const FILLER=new Set(['gift','gifts','present','presents','pressie','ideas','idea','for','the','a','my','our','plan','buy','get','on','by','and']);
const words=(x:string)=>new Set(x.toLowerCase().replace(/[’']s\b/g,'').split(/[^a-z0-9]+/).filter(w=>w&&!FILLER.has(w)));
async function ideasFromLists(store:BearStore,t:Task,lists:BearList[]):Promise<{title:string;ideas:string[]}|null>{
 const mine=words(t.title);const hit=lists.filter(l=>IDEA_LIST.test(l.title)).map(l=>({l,n:[...words(l.title)].filter(w=>mine.has(w)).length})).filter(x=>x.n>0).sort((a,b)=>b.n-a.n)[0];
 if(!hit)return null;
 const open=(await store.list('tasks',{where:[{column:'status',value:'open'}]})).filter(x=>x.listId===hit.l.id).sort((a,b)=>(a.rank??0)-(b.rank??0));
 return {title:hit.l.title,ideas:open.map(x=>x.title).slice(0,12)};
}
const SMALL_STEPS_SCHEMA={type:'object',additionalProperties:false,required:['steps'],properties:{steps:{type:'array',items:{type:'string'}}}} as const;
const smallStepsOut=z.object({steps:z.array(z.string().trim().min(3).max(140)).min(2).max(6)});
const SMALL_STEPS_PROMPT=`Someone wrote down a goal they want to work towards at their own pace. Suggest 3 to 5 small, concrete first steps that fit this exact goal, each doable in 10 to 20 minutes, written as short plain Australian English instructions in order. For a money goal: working out the gap, what they could offer or charge for, one real option to look into. No guarantees, no specific products, brands, companies or prices, no investment, tax or legal advice, no deadlines or pressure. Use only what you were told.`;
async function smallSteps(provider:StructuredModelProvider,t:Task):Promise<string[]|null>{
 const r=await provider.extract({schema:SMALL_STEPS_SCHEMA as unknown as Record<string,unknown>,system:SMALL_STEPS_PROMPT,text:[t.title,t.sorted?.originalInput&&t.sorted.originalInput!==t.title?t.sorted.originalInput:'',t.notes||''].filter(Boolean).join('\n').slice(0,800),images:[],documents:[],maxOutputTokens:800,meter:'SmallSteps'});
 const p=smallStepsOut.safeParse(r.output);return p.success?p.data.steps.slice(0,5):null;
}
// Without AI: a money goal still gets real first steps (general ones, true for anyone). Other goals get nothing invented.
function moneySteps(title:string):string[]|null{
 if(!/\b(?:make|earn|save|bring in|income|money|side hustle)\b|\$\s?\d/i.test(title))return null;
 return ['Write down what comes in and goes out each fortnight now, so you know the gap','List three things you’re good at or could charge for','Look into one option: more hours, a side job, or selling things you don’t use','Pick the one that suits you best and take one step on it this week'];
}
async function makePrepared(store:BearStore,provider:StructuredModelProvider|null,t:Task,plan:Plan,ctx:Ctx,now:Date,openTasks?:Task[],researcher?:Researcher|null,approx?:string|null):Promise<Prepared|null>{
 if(plan.kind==='form'&&isSignUpTask(t))return {...await signUpFor(store,t,ctx,now,researcher??null,approx??null),basis:contentBasis(t,plan)};
 // What Bear found on the web for this job takes the place of a rules-made starter.
 if(t.research?.state==='found'&&RESEARCH_KINDS.has(plan.kind))return {...researchPrepared(t.research,plan.kind,now),basis:contentBasis(t,plan)};
 // Something she's working towards: a few concrete small steps for this goal (AI when it's on), never "take a step".
 if(plan.kind==='aspiration'){const ai=provider?await smallSteps(provider,t).catch(()=>null):null;
  const lines=ai||moneySteps(t.title);if(!lines)return null;
  return {kind:'steps',title:'Small steps to start',at:now.toISOString(),lines,links:[],note:ai?'Ideas from Bear’s AI, for this goal. Pick any one; there’s no deadline. Check anything about money with someone you trust before acting on it.':'Pick any one; there’s no deadline.',basis:contentBasis(t,plan)};}
 const bill=(await store.list('bills',{where:[{column:'task_id',value:t.id}]}))[0]||null;
 const ideas=plan.kind==='gifts'?await giftIdeas(store,provider,ctx.family,now):null;
 const listIdeas=plan.kind==='gifts'?await ideasFromLists(store,t,ctx.lists):null;
 // Her whole message, when it became just this one thing: the budget or "no extra trips" she said beside it belongs to it.
 const cap=t.dumpId?await store.get('captures',t.dumpId):null;
 const open=cap?.text?openTasks||await store.list('tasks',{where:[{column:'status',value:'open'}]}):[];
 const said=cap?.text&&open.filter(x=>x.dumpId===t.dumpId).length<=1?cap.text:null;
 const made=prepareFor(plan,t,bill,{name:(ctx.profile.name||'').split(/\s+/)[0]||'',family:ctx.family,giftIdeas:ideas,listIdeas,said,today:ctx.today},now);
 return made?{...made,basis:contentBasis(t,plan)}:null;
}
// ---------- What Bear found on the web (lib/bear/research) ----------
const RESEARCH_KINDS=new Set(['form','call','appointment','general','followup','chore']);
export const FOUND_TITLE='What Bear found';
function researchPrepared(r:Research,kind:string,now:Date):Prepared{
 const date=r.date?`${r.dateWhat?`${r.dateWhat.charAt(0).toUpperCase()}${r.dateWhat.slice(1)}`:'Date'}: ${formatAU(r.date,'weekday')} ${formatAU(r.date,'short')} (check the page)`:'';
 return {kind:kind==='form'?'form':kind==='call'||kind==='appointment'?'call':'steps',title:FOUND_TITLE,at:now.toISOString(),
  lines:[r.answer||'',...(r.steps||[]),date].filter(Boolean),links:(r.links||[]).map((l,i)=>({label:`${i===0?'Open':'Also'}: ${l.title.slice(0,48)}`,url:l.url})),
  note:`Bear found this online${r.areaFrom==='connection'&&r.area?` near ${r.area} (worked out roughly from your internet connection)`:''} and hasn’t checked it’s right for you. Bear doesn’t send, book or pay for anything.`};
}
// Purchase Intelligence, phase 2 (lib/bear/purchase/assist.ts): a job that needs a trade, a repair or a tutor gets a quote
// request she can send herself, only once she has asked Bear to help with it, and only where Bear has nothing more specific.
// What Bear found online stays first; the draft and its check-first lines go with it rather than replacing it.
function withPurchaseHelp(t:Task,plan:Plan,ctx:Ctx,now:Date,base:Prepared|null):Prepared|null{
 if(!assistOn())return base;
 const text=textOf(t);
 // Bear's note handing it on to family gives way when she said she wants to pay someone ("book a cleaner").
 if(base?.title==='A message to hand it on'&&NAMES_A_TRADE.test(text))base=null;
 if(base&&base.title!==FOUND_TITLE||base?.draft)return base;
 const help=purchaseHelp({title:t.title,text,record:readingFor(t,text,now),name:(ctx.profile.name||'').split(/\s+/)[0]||'',now});
 if(!help)return base;
 return {...(base?mergeHelp(base,help):help),basis:contentBasis(t,plan)};
}
const mergeHelp=(found:Prepared,help:Prepared):Prepared=>({...found,kind:'draft',draft:help.draft,
 lines:[...found.lines,...help.lines.filter(l=>/^(?:Have ready|Check first|Renting\?|If )/.test(l))].slice(0,10),
 links:[...found.links,...help.links].slice(0,6),note:`${found.note} The message is for you to send, if you want to.`});
// Research came back after Bear had already made a rules-only starter: the starter gives way to what was found.
export async function applyResearch(store:BearStore,t:Task,now:Date):Promise<void>{
 const plan=t.rre;const p=plan?.execution.prepared;if(!plan||t.research?.state!=='found'||!RESEARCH_KINDS.has(plan.kind))return;
 // With nothing prepared yet, what Bear found becomes the thing to check; a real draft or sign-up search is kept.
 // A quote request Bear made earlier keeps its draft, with what was found put in front of it.
 const help=p&&isPurchaseHelp(p)?p:null;
 if(!help&&p&&(p.title===SIGNUP_TITLE||p.title===FOUND_TITLE&&p.at>=t.research.at||p.draft))return;
 if(!help&&p&&!['form','call','steps','note'].includes(p.kind))return;
 const found=researchPrepared(t.research,plan.kind,now);const next=help?mergeHelp(found,help):found;
 await store.update('tasks',t.id,{rre:{...plan,execution:{...plan.execution,prepared:{...next,basis:contentBasis(t,plan)},log:[...plan.execution.log,{at:now.toISOString(),text:'Bear looked this up online'}].slice(-30)}}});
}
// A sign-up: what Bear knows about where to look, then one web search for the club's own sign-up page. Nothing generic.
async function signUpFor(store:BearStore,t:Task,ctx:Ctx,now:Date,researcher:Researcher|null,approx:string|null=null):Promise<Prepared>{
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const caps=(await store.list('captures',{limit:200})).map(c=>c.text||'').filter(Boolean);
 const other=[...open.filter(x=>x.id!==t.id).map(x=>`${x.title} ${x.notes||''}`),...caps];
 const h=signUpHints(t,ctx.profile,other,approx);const q=signUpQuestion(h);
 return signUpPrepared(h,q?await searchSignUp(store,researcher,q,ctx.today,now):null,now.toISOString(),(ctx.profile.name||'').split(/\s+/)[0]||'');
}
async function prepareStep(store:BearStore,provider:StructuredModelProvider|null,t:Task,plan:Plan,ctx:Ctx,now:Date,opts:{openTasks?:Task[];only?:boolean;researcher?:Researcher|null;approx?:string|null}={}):Promise<Plan|null>{
 // Dropped in: a sign-up waits for a search (in the background, or when she gives it to Bear), never a rules-only guess.
 if(opts.only&&plan.kind==='form'&&isSignUpTask(t))return null;
 let prepared=await makePrepared(store,provider,t,plan,ctx,now,opts.openTasks,opts.researcher,opts.approx);
 // Never while she's just dropping things in: only when she asks Bear to help with this one.
 if(!opts.only)prepared=withPurchaseHelp(t,plan,ctx,now,prepared);
 if(!prepared||opts.only&&(prepared.kind==='steps'||prepared.kind==='note'))return null;
 if(prepared.kind!=='steps'&&prepared.kind!=='note')await recordRelief(store,{event:'information_prepared',taskId:t.id,source:'bear',verified:'system_record',visible:true},now);
 return {...plan,execution:{...plan.execution,state:'preparing',prepared,key:`${t.id}:${plan.selected}:${plan.stepIndex}`,log:[...plan.execution.log,{at:now.toISOString(),text:`Bear prepared: ${prepared.title}`}]}};
}
// Keeps what Bear prepared true to the job. Rules-made notes are redone quietly (her own edits live elsewhere and are never
// touched) and say why; gift ideas, which came from AI, are kept and marked for her to check rather than redone.
async function freshen(store:BearStore,t:Task,plan:Plan,ctx:Ctx,now:Date):Promise<Plan>{
 let p=plan.execution.prepared;if(!p||t.status!=='open')return plan;
 // A shortlist from her own ideas list shows what's on the list now (ideas she's added since), no AI needed.
 if(p.kind==='shortlist'&&p.note.startsWith('From your “')){const li=await ideasFromLists(store,t,ctx.lists).catch(()=>null);
  const re=li?prepareFor(plan,t,null,{name:'',family:[],listIdeas:li,today:ctx.today},now):null;
  if(re&&JSON.stringify(re.lines)!==JSON.stringify(p.lines)){p={...p,lines:re.lines};plan={...plan,execution:{...plan.execution,prepared:p}};}}
 const why=staleReason(p,t,plan,now);if(!why||p.stale?.reason===why)return plan;
 const log=(text:string)=>[...plan.execution.log,{at:now.toISOString(),text}].slice(-30);
 if(p.kind==='shortlist'||p.title===SIGNUP_TITLE)return {...plan,execution:{...plan.execution,prepared:{...p,stale:{at:now.toISOString(),reason:why}},log:log(`Bear’s ${p.title.toLowerCase()} may need a check: ${why}`)}};
 const at=+(plan.execution.key||'').split(':').pop()!;const step=Number.isFinite(at)?at:plan.stepIndex;
 const redone=await makePrepared(store,null,t,{...plan,stepIndex:step},ctx,now);
 // Nothing specific to offer any more: what was there is taken away rather than left out of date.
 if(!redone)return {...plan,execution:{...plan.execution,prepared:null,log:log(`Bear took away its ${p.title.toLowerCase()}: ${why}`)}};
 return {...plan,execution:{...plan.execution,prepared:{...redone,updated:{at:now.toISOString(),reason:why},stale:null},log:log(`Bear updated its ${p.title.toLowerCase()}: ${why}`)}};
}
const handBack=(plan:Plan,today:string,now:Date):Plan=>{const p=advance(plan,now,today,'Ready for you');return {...p,execution:{...p.execution,state:'ready_for_review'}};};
// Bear does its part of the current step (prepares), then it's her turn. Tapping twice never prepares twice.
// Give it to Bear on a sign-up that needs a web search: the search can take a couple of minutes, longer than a phone will
// wait on one request. So Bear marks it as looking and answers straight away; the caller runs giveToBear after answering
// and the page checks back. 'running' means a search is already under way (a second tap doesn't start another).
// Asks Bear's AI whether a job the rules don't see as a sign-up is one, if it hasn't been asked about this wording yet.
async function judged(store:BearStore,provider:StructuredModelProvider|null|undefined,t:Task,ctx:Ctx,now:Date):Promise<Task>{
 return (await judgeSignUp(store,provider??null,t,now,{children:ctx.children,names:ctx.family.map(f=>f.name)}))||t;
}
/** She asked Bear to work on this job: what Bear prepares or finds for it is shown from now on (lib/bear/rre/plan.ts bearMayShow). */
async function markAsked(store:BearStore,taskId:string,now:Date){const t=await store.get('tasks',taskId).catch(()=>null);
 if(t&&t.status==='open'&&!t.bearAsked)await store.update('tasks',taskId,{bearAsked:now.toISOString()}).catch(()=>null);}
export async function startSignUpSearch(store:BearStore,taskId:string,now=new Date(),deps:{researcher?:Researcher|null;approx?:string|null;provider?:StructuredModelProvider|null}={}):Promise<{start:boolean;detail:ReturnType<typeof detailFrom>|null}>{
 await markAsked(store,taskId,now);
 let t=await store.get('tasks',taskId);if(!t||t.status!=='open'||!deps.researcher)return {start:false,detail:null};
 const ctx=await ctxOf(store,now);t=await judged(store,deps.provider,t,ctx,now);const plan=await ensurePlan(store,t,ctx,now);
 if(plan.kind!=='form'||!isSignUpTask(t))return {start:false,detail:null};
 const p=plan.execution.prepared;
 if(isSearching(p,now))return {start:false,detail:detailFrom(t,plan,ctx)};
 const wouldSearch=isSignUpMiss(p)||!p&&currentStep(plan)?.who==='bear';
 if(!wouldSearch)return {start:false,detail:null};
 // Nothing to go on (no club, no area): no search, so nothing to wait for.
 const open=await store.list('tasks',{where:[{column:'status',value:'open'}]});
 const caps=(await store.list('captures',{limit:200})).map(c=>c.text||'').filter(Boolean);
 const other=[...open.filter(x=>x.id!==t.id).map(x=>`${x.title} ${x.notes||''}`),...caps];
 if(!signUpQuestion(signUpHints(t,ctx.profile,other,deps.approx??null)))return {start:false,detail:null};
 const next={...plan,execution:{...plan.execution,prepared:{...searchingPrepared(now.toISOString()),basis:contentBasis(t,plan)}}};
 await store.update('tasks',t.id,{rre:next});return {start:true,detail:detailFrom(t,next,ctx)};
}
// `resume`: this call is the one that marked the search as running (the give route, after answering). Any other caller
// (a second tap, the background) leaves a running search alone rather than paying for the same search twice.
export async function giveToBear(store:BearStore,provider:StructuredModelProvider|null,taskId:string,now=new Date(),deps:{researcher?:Researcher|null;approx?:string|null;resume?:boolean}={}){
 await markAsked(store,taskId,now);
 if(!deps.resume){const s=await startSignUpSearch(store,taskId,now,{...deps,provider});if(s.detail&&!s.start)return s.detail;}
 let t=await store.get('tasks',taskId);if(!t||t.status!=='open')throw new Error('not_found');
 const ctx=await ctxOf(store,now);t=await judged(store,provider,t,ctx,now);let plan=await ensurePlan(store,t,ctx,now);
 // A sign-up Bear couldn't find last time: look again (she may have added the club or her suburb since).
 if(isSignUpMiss(plan.execution.prepared)){
  const p=await makePrepared(store,provider,t,plan,ctx,now,undefined,deps.researcher,deps.approx);
  plan={...plan,execution:{...plan.execution,prepared:p,log:[...plan.execution.log,{at:now.toISOString(),text:p?.links.length?'Bear found the sign-up page':'Bear looked again for the sign-up page'}].slice(-30)}};
  // Found it: Bear's part is done and it's her turn (joining is hers to do).
  if(p&&!isSignUpMiss(p)&&currentStep(plan)?.who==='bear'){plan=handBack(plan,ctx.today,now);await recordRelief(store,{event:'information_prepared',taskId:t.id,source:'bear',verified:'system_record',visible:true},now);}
  await store.update('tasks',t.id,{rre:plan});return detailFrom(t,plan,ctx);
 }
 const s=currentStep(plan);
 // A goal whose small steps Bear never filled in ("Take the first small step" with nothing beside it): Bear does it now.
 if(s&&s.who==='you'&&plan.kind==='aspiration'&&!plan.execution.prepared){
  const p=await makePrepared(store,provider,t,plan,ctx,now);
  if(p){plan={...plan,execution:{...plan.execution,prepared:p,log:[...plan.execution.log,{at:now.toISOString(),text:`Bear prepared: ${p.title}`}].slice(-30)}};await store.update('tasks',t.id,{rre:plan});}
  return detailFrom(t,plan,ctx);
 }
 // Her step, and nothing ready for it: if it needs a trade or a tutor, Bear writes the quote request for her to send.
 if(s&&s.who==='you'&&!plan.execution.prepared){
  const p=withPurchaseHelp(t,plan,ctx,now,null);
  if(p){plan={...plan,execution:{...plan.execution,prepared:p,log:[...plan.execution.log,{at:now.toISOString(),text:`Bear prepared: ${p.title}`}].slice(-30)}};
   await recordRelief(store,{event:'information_prepared',taskId:t.id,source:'bear',verified:'system_record',visible:true},now);await store.update('tasks',t.id,{rre:plan});}
  return detailFrom(t,plan,ctx);
 }
 if(s&&s.who==='bear'){
  if(!plan.execution.prepared)plan=(await prepareStep(store,provider,t,plan,ctx,now,{researcher:deps.researcher,approx:deps.approx}))||plan;
  // Nothing found for a sign-up: it stays Bear's step, so giving it to Bear again looks again.
  if(plan.execution.prepared&&!isSignUpMiss(plan.execution.prepared))plan=handBack(plan,ctx.today,now);
  // Nothing specific Bear could add: no filler, it's simply her step now.
  // Nothing to check, so it isn't "ready for you to check": it's simply her step.
  else if(!plan.execution.prepared){plan=advance(plan,now,ctx.today,'Nothing specific for Bear to add');if(plan.execution.state==='ready_for_review')plan={...plan,execution:{...plan.execution,state:'not_started'}};}
  await store.update('tasks',t.id,{rre:plan});
 }
 return detailFrom(t,plan,ctx);
}
// Kinds Bear can prepare well from rules alone. Gifts wait for "Give it to Bear", where ideas can be added.
const PREPARE_ON_DROP=new Set(['appointment','call','form','bill','followup']);
export const PREPARE_ON_DROP_MAX=5;

// ---------- Her steps ----------
// How long after a one-tap send "I didn't send it" can still put things back.
const UNDO_MS=6*3600000;
export const stepSchema=z.object({action:z.enum(['done','arrived','not_arrived','replied','switch','sent','unsend']),pathway:z.string().max(40).optional(),explicit:z.boolean().optional()}).strict();
export async function stepAction(store:BearStore,taskId:string,input:z.infer<typeof stepSchema>,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t||t.status!=='open')throw new Error('not_found');
 const ctx=await ctxOf(store,now);
 // "Didn't send it": back to just before the one-tap send, within a few hours of it, and Bear stops checking back for a reply.
 if(input.action==='unsend'){
  const u=t.rreUndo;if(!u||now.getTime()-Date.parse(u.at)>UNDO_MS)throw new Error('already_done');
  for(const r of await store.list('reminders',{where:[{column:'task_id',value:t.id},{column:'status',op:'in',value:['scheduled','snoozed']}]}))
   if(r.createdAt>=u.at&&r.plan?.label==='Bear checks back')await store.update('reminders',r.id,{status:'cancelled'});
  await store.update('tasks',t.id,{rre:u.plan,rreUndo:null});
  const {replanReminder}=await import('../reminders/service.ts');await replanReminder(store,t.id).catch(()=>null);
  const fresh=(await store.get('tasks',t.id))||t;return detailFrom(fresh,u.plan,ctx);
 }
 let plan=await ensurePlan(store,t,ctx,now);const s=currentStep(plan);
 // One-tap send: she sent Bear's draft from her own Mail or Messages. Only for a draft Bear has ready; kept so she can undo it.
 const sentDraft=input.action==='sent'?plan.execution.prepared?.draft||null:null;
 if(input.action==='sent'&&(!sentDraft||!s))throw new Error('already_done');
 if(input.action==='sent')await store.update('tasks',t.id,{rreUndo:{plan,at:now.toISOString()}});
 if(input.action==='switch'){
  if(!input.pathway)throw new Error('not_found');const target=plan.pathways.find(p=>p.id===input.pathway);if(!target||target.feasibility==='infeasible')throw new Error('not_found');
  plan=switchPathway(plan,input.pathway,now,`You chose: ${target.label}`,'you');
  // Her choice is remembered for this responsibility, and (for buying things) as a preference: explicit if she said so.
  await store.update('tasks',t.id,{rreChoice:input.pathway});
  if(plan.kind==='acquire'&&['online','in_person'].includes(target.method))await store.update('profiles',ctx.profile.id,{preferences:learn(ctx.profile.preferences,'purchase_method',target.method,input.explicit?'explicit':'observed',now)});
 }else if(input.action==='not_arrived'){
  // The pathway failed. Keep the responsibility, record why, and move to the next feasible way.
  const alt=plan.pathways.filter(p=>p.id!==plan.selected&&p.feasibility!=='infeasible')[0];
  plan=alt?switchPathway({...plan,execution:{...plan.execution,state:'failed'}},alt.id,now,`It didn’t arrive. Next: ${alt.label.toLowerCase()}`,'bear'):{...plan,execution:{...plan.execution,state:'failed',log:[...plan.execution.log,{at:now.toISOString(),text:'It didn’t arrive, and there’s no other way left that works in time'}]}};
 }else if(input.action==='arrived'||input.action==='replied'){
  plan=resolveWait(plan,now,ctx.today,input.action==='arrived'?'It arrived':'They replied');
  await recordRelief(store,{event:'dependency_resolved',taskId:t.id,source:'user',verified:'user_confirmed',visible:true},now);
  // For a delivery, "it arrived" is the outcome itself, so it needs no second confirmation.
  if(input.action==='arrived'&&currentStep(plan)?.kind==='confirm')plan=advance(plan,now,ctx.today,'Outcome confirmed');
 }else{
  if(!s)throw new Error('already_done');
  plan=advance(plan,now,ctx.today,sentDraft?`Sent from your phone${sentDraft.to?` to ${sentDraft.to}`:''}`:`Done: ${s.text}`);
  const nxt=currentStep(plan);
  // Waiting on a delivery or a reply: a real reminder (the durable reminder job) brings it back on the expected day.
  if(nxt?.kind==='wait'&&plan.deadlines.followUp)await recordRelief(store,{event:'monitoring_established',taskId:t.id,source:'bear',verified:'system_record',visible:true},now);
  if(nxt?.kind==='wait'&&plan.deadlines.followUp){try{await acceptPlan(store,{taskId:t.id,when:zonedDateTime(plan.deadlines.followUp,9*60,ctx.tz),label:'Bear checks back',rationale:nxt.text,key:'custom',followUpIfUnpaid:false},now);}catch{/* still shown in Bear Brain on the day */}}
 }
 // Anything else she does after a send ends its undo: it would put back more than the send.
 await store.update('tasks',t.id,{rre:plan,...(input.action!=='sent'&&t.rreUndo?{rreUndo:null}:{})});
 // Only when the outcome itself is confirmed is the responsibility complete (an order placed isn't "it's here").
 if(!currentStep(plan)){await completeTask(store,completeSchema.parse({taskId:t.id,method:null}),now);}
 const fresh=(await store.get('tasks',t.id))||t;return detailFrom(fresh,plan,ctx);
}

// ---------- Bear, help me with this ----------
// A few answers first (lib/bear/rre/brief.ts), then Bear does real work from them: the email written, the week's dinners and
// the shopping for them, the usual shop as a list. Anything else: the answers go on the job's notes and Bear does its part.
export const briefSchema=z.object({answers:z.record(z.string().max(20),z.union([z.string().max(8000),z.array(z.string().max(120)).max(60)]))}).strict();
const GROCERY_TITLE=/\b(?:grocer(?:y|ies)|restock|food shop|big shop|weekly shop|supermarket)\b/i;
async function addItems(store:BearStore,target:Task,names:string[]):Promise<number>{
 const have=new Set((target.items||[]).map(i=>i.name.toLowerCase()));
 const add=names.map(n=>n.trim().slice(0,80)).filter(n=>n&&!have.has(n.toLowerCase())&&(have.add(n.toLowerCase()),true));
 const room=Math.max(0,60-(target.items||[]).length);const take=add.slice(0,room);if(!take.length)return 0;
 await updateTask(store,target.id,{items:[...(target.items||[]).map(i=>({id:i.id,name:i.name,quantity:i.quantity,estimatedCents:i.estimatedCents,done:i.done})),...take.map(name=>({name,quantity:null,estimatedCents:null,done:false}))]});
 return take.length;
}
export async function answerBrief(store:BearStore,provider:StructuredModelProvider|null,researcher:Researcher|null,taskId:string,input:z.infer<typeof briefSchema>,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t||t.status!=='open')throw new Error('not_found');
 const b=briefFor(t);const a=input.answers;
 if(missing(b,a).length)throw new ConfirmError('Bear needs a couple more answers first.',400,'missing_answers');
 const at=now.toISOString();await store.update('tasks',t.id,{helpBrief:{kind:b.kind,answers:a,at}});
 if(b.kind==='general'){
  const said=[`Done when: ${asText(a.done)}`,asText(a.know)?`Good to know: ${asText(a.know)}`:''].filter(Boolean).join('\n');
  await store.update('tasks',t.id,{notes:[t.notes||'',said].filter(Boolean).join('\n').slice(-1000)});
  return giveToBear(store,provider,t.id,now,{researcher});
 }
 const ctx=await ctxOf(store,now);let plan=await ensurePlan(store,t,ctx,now);
 const name=(ctx.profile.name||'').split(/\s+/)[0]||'';
 const work=await workFromBrief(b,a,{provider,researcher,name,title:t.title,today:ctx.today,at});
 if(!work)return detailFrom(t,plan,ctx);
 let p=work.prepared;
 if(work.items.length){
  // The shopping goes on the Grocery shopping list when there is one, so it's all in one place; otherwise on this job.
  const open=b.kind==='groceries'?[]:await openTasks(store);
  const grocery=open.find(x=>x.id!==t.id&&(x.routineStarter==='restock'||GROCERY_TITLE.test(x.title)))||t;
  const fresh=(await store.get('tasks',grocery.id))||grocery;const n=await addItems(store,fresh,work.items);
  p={...p,lines:[...p.lines,n?`Added ${n} thing${n===1?'':'s'} to “${fresh.title}” to tick off.`:`Everything was already on “${fresh.title}”.`]};
 }
 plan={...plan,execution:{...plan.execution,prepared:p,state:'ready_for_review',log:[...plan.execution.log,{at,text:`Bear prepared from your answers: ${p.title}`}].slice(-30)}};
 if(currentStep(plan)?.who==='bear')plan=handBack(plan,ctx.today,now);
 await store.update('tasks',t.id,{rre:plan});
 await recordRelief(store,{event:'information_prepared',taskId:t.id,source:'bear',verified:'system_record',visible:true},now);
 return detailFrom((await store.get('tasks',t.id))||t,plan,ctx);
}

// ---------- Views ----------
const hideReady=(s:RStatus,shown:boolean):RStatus=>s==='awaiting_approval'&&!shown?'in_progress':s;
function detailFrom(t:Task,plan:Plan,ctx:Ctx){
 const shown=bearMayShow({...t,rre:plan},aiConsented(ctx.profile));
 const status=hideReady(statusOf(plan,t.status,ctx.today,t),shown);const cat=categoryOf(t,plan,ctx.lists,ctx.profile.listLearning,{profile:ctx.profile,status});const list=ctx.lists.find(l=>l.id===cat.id)||null;
 const n=nextForHer(plan);const path=selectedPath(plan);
 return {id:t.id,title:t.title,original:t.sorted?.originalInput||null,pref:t.pref??null,routineStarter:t.routineStarter??null,repeat:t.repeat??null,routine:t.routine??null,briefAnswered:t.helpBrief?.at??null,outcome:plan.outcome,kind:plan.kind,status,statusLabel:labelFor(status,plan),
  deadlines:plan.deadlines,deadlineSource:plan.deadlineSource,category:list?{id:list.id,title:list.title,icon:list.icon,by:cat.by}:null,
  pathway:{id:path.id,label:path.label,description:path.description,minutes:path.userMinutes,feasibility:path.feasibility,why:path.why,evidence:path.evidence,chosenBy:plan.chosenBy},
  steps:path.steps.map((s,i)=>({...s,state:i<plan.stepIndex?'done':i===plan.stepIndex?'now':'later'})),
  next:n?{text:n.step.text,minutes:n.step.userMinutes,needsBear:n.needsBear}:null,current:currentStep(plan),
  bearShown:shown,
  prepared:!shown?null:isStockMessage(plan.execution.prepared)&&!(t.understood?.owner&&t.understood.owner.kind!=='child')&&plan.selected!=='ask'&&currentStep(plan)?.id!=='ask-draft'?null:plan.execution.prepared,log:plan.execution.log,
  // What Bear found on the web, when real pages stand behind it. Nothing otherwise.
  found:shown&&t.research?.state==='found'?{answer:t.research.answer||'',steps:t.research.steps||[],links:t.research.links||[],date:t.research.date||null,dateWhat:t.research.dateWhat||null,area:t.research.area||null,areaFrom:t.research.areaFrom||null}:null,dependencies:plan.dependencies,opportunities:plan.opportunities,
  alternatives:plan.pathways.filter(p=>p.id!==path.id).map(p=>({id:p.id,label:p.label,description:p.description,minutes:p.userMinutes,feasibility:p.feasibility,why:p.why})),
  executionState:plan.execution.state,taskStatus:t.status,dueAt:t.dueAt||null,dueTime:t.dueTime||null,location:t.location||null,delegation:t.delegation||null,
  // A parcel or order to pick up: whether it's ready, where, and until when (for "It's ready to collect" and location reminders).
  collection:t.collection??null,listId:t.listId??null,
  // A broad thing broken into parts: her checklist, and what Bear asks when nothing is added yet (lib/bear/rre/parts.ts).
  items:(t.items||[]).map(i=>({id:i.id,name:i.name,quantity:i.quantity,done:i.done})),parts:partsFor(t.title,plan.kind),askParts:!!partsToAsk(t,plan.kind),
  // Who she's waiting to hear from (for a nudge), and her first name to sign it.
  waitingFor:t.agent?.waitingFor&&t.agent.waitingFor!=='a reply'?t.agent.waitingFor:null,signOff:(ctx.profile.name||'').split(/\s+/)[0]||null,
  // Who is carrying each part (noticing, finding options, deciding, doing, keeping track), and the latest useful moment to act.
  carrying:(()=>{const a=attributesOf(t,plan,{status});return {labour:a.labour,latestUsefulActionAt:a.latestUsefulActionAt,humanMinutes:a.humanMinutes,executionMode:a.executionMode};})(),
  // What Bear is watching for while it waits (a delivery or reply), and what it will suggest if it doesn't come.
  watch:(()=>{const c=waitContract({...t,rre:plan},ctx.today);return c?{state:c.state,line:watchLine(c,dayLabel),now:waitText(c,dayLabel)}:null;})(),
  // How much of it Bear has taken off her on the relief ladder, and honestly why it can't go further today.
  relief:(()=>{const r=assessRelief({...t,rre:plan},{kind:plan.kind});return {achieved:r.achieved,feasible:r.feasible,target:r.target,label:LEVEL_NAMES[r.achieved],feasibleLabel:LEVEL_NAMES[r.feasible],limit:r.limits[0]?.reason||null,remaining:r.remaining};})()};
}
export async function detailView(store:BearStore,taskId:string,now=new Date()){
 const t=await store.get('tasks',taskId);if(!t)throw new Error('not_found');const ctx=await ctxOf(store,now);
 let plan=await ensurePlan(store,t,ctx,now);
 // A sign-up search that never came back: said plainly, and giving it to Bear again starts a new one.
 const p=plan.execution.prepared;
 if(p?.searching&&!isSearching(p,now)){plan={...plan,execution:{...plan.execution,prepared:searchStalled(p,now.toISOString())}};await store.update('tasks',t.id,{rre:plan});}
 return detailFrom(t,plan,ctx);
}
/** Bear Brain's own section for jobs that fit none of her lists (never a list of hers: moving a job here means no list). */
export const OTHER_LIST='other';
export interface BrainItem{/** Broad and nothing added yet: the prompt on her list. */parts?:string|null;/** Her checklist so far. */tally?:{done:number;total:number}|null;id:string;title:string;category:string;categoryBy:'you'|'bear';domain:string;when:string|null;dot:'red'|'amber'|'green'|'grey';status:RStatus;statusLabel:string;reason:string|null;minutes:number|null;rank:number;createdAt:string}
export async function brainView(store:BearStore,now=new Date()){
 // Lists whose jobs are all done put themselves away first, so what she sees is what's still going.
 // Lists gone missing while her jobs still belong to them come back first (lib/bear/lists/heal.ts).
 await healLists(store,now).catch(()=>[]);
 await archiveFinished(store,now).catch(()=>[]);
 const {ctx,rows:r}=await rows(store,now);const aiOn=aiConsented(ctx.profile);let nowMinute=0;try{nowMinute=localParts(now,ctx.tz).minuteOfDay;}catch{/* the start of the day */}
 const projects=new Map((await store.list('projects')).map(p=>[p.id,p.areaKey]));
 // A routine she only tapped in onboarding, with nothing said about it yet, isn't a task to show (Bear Brain invites her to say when).
 const safe=(f:()=>boolean)=>{try{return f();}catch{return false;}};
 const fallbackList=ctx.lists.find(l=>!['night','calls','aspire','waiting','followup'].includes(l.id))?.id||ctx.lists[0]?.id||'spare';
 const items:BrainItem[]=r.filter(x=>!safe(()=>x.task.sharedOut?.mode==='transfer'&&x.task.readiness==='waiting')&&!safe(()=>blankStarter(x.task))).map(({task,plan,status:st})=>{try{
  const status=hideReady(st,bearMayShow({...task,rre:plan},aiOn));
  const cat=categoryOf(task,plan,ctx.lists,ctx.profile.listLearning,{profile:ctx.profile,status:statusOf(plan,task.status,ctx.today)});
  const d=plan.deadlines.opportunity&&plan.deadlines.opportunity>=ctx.today?plan.deadlines.opportunity:plan.deadlines.outcome;
  const left=d?Math.round((Date.parse(d)-Date.parse(ctx.today))/86400000):null;
  const dep=plan.dependencies.find(x=>x.status==='open');
  const opp=plan.opportunities.find(o=>o.status==='expiring'&&(o.id!=='order-online'||plan.selected==='online'));
  // Why it needs attention, if it does: a real deadline, a closing opportunity, something ready to check, an overdue reply.
  // A routine with a time of day (the bins, Monday evening) isn't due until a little before then on the day.
  const later=notYet(task,left,nowMinute);
  const reason=plan.kind==='aspiration'?null:left!==null&&left<=1&&!later?(left<0?'Past its date':left===0?'Needed today':'Needed tomorrow'):opp?'Opportunity closing':status==='awaiting_approval'?'Ready for you to check':dep&&dep.expectedBy&&dep.expectedBy<ctx.today?'No answer yet: check in':left!==null&&left<=3&&!later?'Coming up':null;
  return {id:task.id,title:task.title,category:cat.id,categoryBy:cat.by,domain:areaLabels[projects.get(task.projectId)||'']||'Me',when:d,dot:reason?(left!==null&&left<=1&&!later?'red':'amber'):status==='waiting'?'grey':'green',status,parts:partsToAsk(task,plan.kind)?.short??null,tally:task.items?.length?{done:task.items.filter(x=>x.done).length,total:task.items.length}:null,statusLabel:labelFor(status,plan),reason,minutes:nextForHer(plan)?.step.userMinutes??null,rank:task.listId?task.rank??0:Number.MAX_SAFE_INTEGER,createdAt:task.createdAt};
  }catch(e){
   // One odd record is still shown, plainly, in her own list (or a general one): never left off.
   console.error('[bear] brain item failed',task.id,(e as Error)?.message);
   const own=typeof task.listId==='string'&&ctx.lists.some(l=>l.id===task.listId)?task.listId:fallbackList;
   return {id:task.id,title:String(task.title||'Untitled'),category:own,categoryBy:own===task.listId?'you':'bear',domain:'Me',when:typeof task.dueAt==='string'?task.dueAt:null,dot:'green',status:'ready',statusLabel:baseLabel.ready,reason:null,minutes:null,rank:typeof task.rank==='number'?task.rank:Number.MAX_SAFE_INTEGER,createdAt:String(task.createdAt||'')};
  }
 });
 // The same task can also show in another list (a call inside an event list shows in Phone Calls too): one task, one tick.
 const also=new Map(r.map(({task})=>[task.id,Array.isArray(task.alsoIn)?task.alsoIn:[]]));
 const rank=(i:BrainItem)=>(i.dot==='red'?0:1)+(i.when?0:0.5);
 const priority=items.filter(i=>i.reason).sort((a,b)=>rank(a)-rank(b)||(a.when||'9999').localeCompare(b.when||'9999'));
 // A list of related jobs keeps track: what's done, what's left, and the one thing to do next.
 const progress=await allProgress(store,ctx.lists,r.map(({task,status})=>({task,waiting:status==='waiting'})),ctx.profile,ctx.today,now).catch(()=>({} as Record<string,ListProgress>));
 const byRank=(a:BrainItem,b:BrainItem)=>(a.rank-b.rank)||String(a.createdAt).localeCompare(String(b.createdAt));
 const categories:{id:string;title:string;icon:string;items:BrainItem[];progress:ListProgress|null;regulars?:number}[]=ctx.lists.map(l=>({id:l.id,title:l.title,icon:l.icon,...(l.master&&l.regulars?.length?{regulars:l.regulars.length}:{}),items:items.filter(i=>i.category===l.id||(also.get(i.id)?.includes(l.id)??false)).sort(byRank),progress:progress[l.id]??null}));
 // A job whose list is gone (deleted, or put away as finished) or that fits none of her lists is never left out: it shows here.
 const listIds=new Set(ctx.lists.map(l=>l.id));const stray=items.filter(i=>!listIds.has(i.category)&&!(also.get(i.id)||[]).some(id=>listIds.has(id)));
 if(stray.length)categories.push({id:OTHER_LIST,title:'Everything else',icon:'📋',items:stray.sort(byRank),progress:null});
 return {total:items.length,waiting:items.filter(i=>i.status==='waiting').length,priority,items,categories,lists:ctx.lists,
  finished:(ctx.profile.archivedLists||[]).slice(0,10).map(a=>({id:a.id,title:a.title,icon:a.icon,archivedAt:a.archivedAt,done:a.done})),
  // Bear Brain → Contacts: how many she has saved (null when Contacts is switched off).
  contacts:flags.contacts()?{saved:(ctx.profile.contacts||[]).length}:null};
}

// ---------- A list of related jobs, looked over ----------
async function listRows(store:BearStore,ctx:Awaited<ReturnType<typeof ctxOf>>,now:Date,listId:string|null){
 const out:{task:Task;waiting:boolean}[]=[];
 for(const t of (await openTasks(store)).filter(t=>t.listId&&(listId===null||t.listId===listId))){
  try{const plan=await ensurePlan(store,t,ctx,now);out.push({task:t,waiting:statusOf(plan,t.status,ctx.today)==='waiting'});}catch{/* one odd record never stops the rest */}}
 return out;
}
export const coachSchema=z.object({listId:z.string().min(1).max(60),dismiss:z.string().trim().min(1).max(120).optional()}).strict();
// One list's progress, with Bear's AI asked to look it over when the list has changed since it last did (at most 12 seconds:
// she's looking at it; if it's slower, the rules' answer stands). "Not needed" on a suggestion is remembered for that list.
export async function coachView(store:BearStore,provider:StructuredModelProvider|null,input:z.infer<typeof coachSchema>,now=new Date()):Promise<ListProgress|null>{
 const ctx=await ctxOf(store,now);const list=ctx.lists.find(l=>l.id===input.listId);if(!list)return null;
 if(input.dismiss)await dismissStep(store,list.id,input.dismiss);
 const open=await listRows(store,ctx,now,list.id);const done=(await recentlyDone(store,now)).filter(t=>t.listId===list.id);
 let profile=await ensureProfile(store);let p=progressFor(list,open,done,profile,ctx.today);
 if(p.tracks&&!p.fresh&&provider&&!input.dismiss){
  const a=await coachList(store,provider,list,open.map(o=>toItem(o.task,o.waiting)),done.map(toDone),now,{timeoutMs:12000,profile}).catch(()=>null);
  if(a){profile=await ensureProfile(store);p=progressFor(list,open,done,profile,ctx.today);}}
 return p;
}
// In the background (Prepare ahead): the lists that changed since Bear last looked them over, a few at a time.
export async function coachLists(store:BearStore,provider:StructuredModelProvider|null,now=new Date(),max=3):Promise<number>{
 if(!provider)return 0;const ctx=await ctxOf(store,now);const rows=await listRows(store,ctx,now,null);const done=await recentlyDone(store,now);
 let asked=0;
 for(const l of ctx.lists){if(asked>=max)break;const profile=await ensureProfile(store);const p=progressFor(l,rows,done,profile,ctx.today);
  if(!p.tracks||p.fresh||p.allDone&&!p.suggest.length&&!done.some(t=>t.listId===l.id))continue;
  asked++;await coachList(store,provider,l,rows.filter(r=>r.task.listId===l.id).map(r=>toItem(r.task,r.waiting)),done.filter(t=>t.listId===l.id).map(toDone),now,{profile}).catch(()=>null);}
 return asked;
}

// ---------- What Bear has learned ----------
export async function preferencesView(store:BearStore){const p=await ensureProfile(store);return (p.preferences||[]).map(x=>({...x,text:describePreference(x)}));}
export async function removePreference(store:BearStore,id:string){const p=await ensureProfile(store);await store.update('profiles',p.id,{preferences:(p.preferences||[]).filter(x=>x.id!==id)});}
export const preferenceSchema=z.object({dimension:z.enum(['purchase_method']),value:z.enum(['online','in_person'])}).strict();
export async function setPreference(store:BearStore,input:z.infer<typeof preferenceSchema>,now=new Date()){const p=await ensureProfile(store);await store.update('profiles',p.id,{preferences:learn(p.preferences,input.dimension,input.value as Method,'explicit',now)});}
// After Drop Bear: plans for what was just added, and the one thing worth knowing straight away (if anything).
export async function afterDrop(store:BearStore,ids:string[],now=new Date(),env:Record<string,string|undefined>=process.env,provider:StructuredModelProvider|null=null){
 const ctx=await ctxOf(store,now);
 // Before planning: sign-ups the rules don't recognise, asked about side by side so the wait is one answer long.
 if(provider){const fresh=(await Promise.all(ids.map(id=>store.get('tasks',id)))).filter((t):t is Task=>!!t);
  // At most 10 seconds: she's waiting. If it's slower, the rules stand and Bear asks again at Give it to Bear.
  await judgeSignUps(store,provider,fresh,now,{children:ctx.children,names:ctx.family.map(f=>f.name),timeoutMs:10000}).catch(()=>0);}let tip:{taskId:string;text:string;ready?:boolean}|null=null;
 const early=flags.prepareOnDrop(env);let open:Task[]|undefined;const ready:{t:Task;what:string}[]=[];
 for(const id of ids){const t=await store.get('tasks',id);if(!t)continue;let plan=await ensurePlan(store,t,ctx,now);
  // Prepare before presenting: Bear's own first step done now, so what she opens is ready (rules only; nothing sent).
  if(early&&ready.length<PREPARE_ON_DROP_MAX&&t.status==='open'&&PREPARE_ON_DROP.has(plan.kind)&&!(plan.kind==='call'&&PERSONAL_CALL.test(t.title))&&!plan.execution.prepared&&currentStep(plan)?.who==='bear'){
   open??=await store.list('tasks',{where:[{column:'status',value:'open'}]});
   const done=await prepareStep(store,null,t,plan,ctx,now,{openTasks:open,only:true});
   if(done){plan=handBack(done,ctx.today,now);await store.update('tasks',t.id,{rre:plan});ready.push({t,what:(done.execution.prepared?.title||'').toLowerCase()});}}
  // Only something genuinely time-sensitive is worth mentioning straight away: an opportunity closing within three days.
  const soon=(u:string|null)=>!!u&&u<=addDays(ctx.today,3);
  const o=plan.opportunities.find(x=>(x.status==='available'||x.status==='expiring')&&x.avoids&&soon(x.until)&&(x.id!=='order-online'||plan.selected==='online'));
  if(o&&!tip){const what=plan.item?`${plan.people[0]?`${plan.people[0]}’s `:''}${plan.item.replace(/^(a|an|some) /,'')}`:t.title.toLowerCase();
   tip={taskId:t.id,text:o.id==='order-online'?`One thing worth knowing: ordering ${what} today could save you a shopping trip.`:`One thing worth knowing: ${o.description.charAt(0).toLowerCase()}${o.description.slice(1)}`};}}
 // Said once, quietly: what is already waiting for her. Never a question.
 if(!tip&&ready.length)tip={taskId:ready[0].t.id,text:ready.length===1?`I’ve already got “${ready[0].t.title}” ready for you to look at${ready[0].what?` (${ready[0].what})`:''}. Nothing has been sent or booked.`:`I’ve already got ${ready.length} of these ready for you to check. Nothing has been sent or booked.`,ready:true};
 return tip;
}
// After a brain dump: which of the new things Bear can get ready itself (its own step comes first on the plan). Only a count
// and the ids; nothing is prepared or sent here.
export const readySchema=z.object({taskIds:z.array(z.string().uuid()).max(40)}).strict();
export async function readyAmong(store:BearStore,input:z.infer<typeof readySchema>,now=new Date()){
 const ctx=await ctxOf(store,now);const ready:string[]=[];
 for(const id of input.taskIds){const t=await store.get('tasks',id);if(!t||t.status!=='open')continue;
  const plan=await ensurePlan(store,t,ctx,now);if(nextForHer(plan)?.needsBear)ready.push(id);}
 return {ready};
}
