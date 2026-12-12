// Cognitive Capacity Engine: storage and the person's own view. Answers are behaviour events of type 'capacity' (same owner-only
// table, export and delete-my-data as everything else, so no new table). Preferences live on her profile. Nothing here ever
// holds up help: every call is optional and fails quietly.
import {randomUUID} from 'node:crypto';
import {z} from 'zod';
import {localParts} from '../domain/dates.ts';
import type {BehaviourEvent,Profile} from '../domain/types.ts';
import {flags} from '../flags.ts';
import {recordBehaviour} from '../services/behaviour.ts';
import {ensureProfile} from '../services/profile.ts';
import type {BearStore} from '../store/store.ts';
import {cleanAnswers,INSTRUMENTS,score,type InstrumentId} from './instruments.ts';
import {decide,POLICY_VERSION,type Mark,type Surface} from './policy.ts';
import {interventionFrom,pairUp,type AssessmentLite,type Intervention} from './recovery.ts';

export interface AssessmentDetail{kind:'assessment';assessmentId:string;instrument:InstrumentId;version:string;scoringVersion:string;
 raw:Record<string,number|string>;score:number|null;status:'complete'|'incomplete';timezone:string;context:Surface;source:'prompted'|'self';
 pair:'pre'|'post'|null;consentScope:'operational'|'research';seconds:number|null;exactMinutes?:number|null;policy:string}
export interface MarkDetail{kind:'mark';instrument:InstrumentId;mark:'shown'|'dismissed'|'skipped';context:Surface;pair:'pre'|'post'|null}
type Detail=AssessmentDetail|MarkDetail;

export const prefsOf=(p:Profile)=>({enabled:p.measure?.enabled!==false,hideScores:!!p.measure?.hideScores,startedAt:p.measure?.startedAt||null});
const tzOf=(p:Profile)=>p.lifeRhythm?.timezone||'Australia/Sydney';
const paidWork=(p:Profile):boolean|null=>{const t=(p.loadMap as {workPattern?:{type?:string}}|undefined)?.workPattern?.type;return t==='full_time'||t==='part_time'||t==='shift'?true:t==='not_working'||t==='study'?false:null;};
const researchScope=(p:Profile)=>flags.capacityResearch()&&p.research?.consent&&!p.research.withdrawnAt?'research' as const:'operational' as const;

async function events(store:BearStore,limit=1000){
 return (await store.list('behaviour_events',{where:[{column:'type',value:'capacity'}],orderBy:{column:'at',ascending:false},limit})) as (BehaviourEvent&{detail:Detail})[];
}
const marksOf=(es:(BehaviourEvent&{detail:Detail})[]):Mark[]=>es.filter(e=>e.detail.kind==='assessment'||e.detail.kind==='mark').map(e=>e.detail.kind==='assessment'
 ?{instrument:e.detail.instrument,at:e.at,kind:e.detail.status==='complete'?'answered' as const:'skipped' as const,pair:e.detail.pair}
 :{instrument:e.detail.instrument,at:e.at,kind:e.detail.mark==='shown'?'shown' as const:e.detail.mark==='skipped'?'skipped' as const:'dismissed' as const,pair:e.detail.pair});
const assessments=(es:(BehaviourEvent&{detail:Detail})[])=>es.filter((e):e is BehaviourEvent&{detail:AssessmentDetail}=>e.detail.kind==='assessment');

/** What, if anything, may be asked on this surface right now. Returns the instrument's own wording so screens never hard-code it. */
export async function capacityStatus(store:BearStore,surface:Surface,o:{busy?:boolean;now?:Date}={}){
 const now=o.now||new Date();
 if(!flags.capacity())return {offer:null,reason:'switched_off',prefs:null};
 const p=await ensureProfile(store);const prefs=prefsOf(p);const es=await events(store);
 const {minuteOfDay}=localParts(now,tzOf(p));const n=p.notification;
 const openPre=surface==='after_help'&&assessments(es).some(e=>e.detail.pair==='pre'&&e.detail.status==='complete'&&now.getTime()-new Date(e.at).getTime()<30*6e4)
  &&!assessments(es).some(e=>e.detail.pair==='post'&&now.getTime()-new Date(e.at).getTime()<30*6e4);
 const d=decide({now,surface,enabled:prefs.enabled,marks:marksOf(es),startedAt:prefs.startedAt||p.createdAt||null,busy:o.busy,
  quiet:n&&n.quietStartMinute!==n.quietEndMinute?{start:n.quietStartMinute,end:n.quietEndMinute,minuteNow:minuteOfDay}:null,
  paidWork:paidWork(p),weeklyItems:flags.capacityWeeklyItems(),openPre});
 const def=d.offer?INSTRUMENTS[d.offer]:null;
 return {offer:def?{id:def.id,version:def.version,items:def.items,pair:d.pair}:null,reason:d.reason,prefs};
}

export const recordSchema=z.object({instrument:z.enum(['cci3','cci1','wpi1','ati1']),version:z.string().max(20),answers:z.record(z.string().max(20),z.union([z.number(),z.string().max(20),z.null()])),
 context:z.enum(['onboarding','lighten_load','after_help','settings']),source:z.enum(['prompted','self']),pair:z.enum(['pre','post']).nullable().default(null),
 seconds:z.number().min(0).max(3600).nullable().default(null),exactMinutes:z.number().int().min(0).max(10080).nullable().default(null)}).strict();
export class CapacityError extends Error{readonly status=400;}
/** Saves one set of answers exactly as given. Any missing item makes it incomplete with no score; nothing is imputed. */
export async function recordAssessment(store:BearStore,input:z.input<typeof recordSchema>,now=new Date()){
 const i=recordSchema.parse(input);const def=INSTRUMENTS[i.instrument];
 if(i.version!==def.version)throw new CapacityError('That question has changed. Please reload.');
 if((i.instrument==='wpi1'||i.instrument==='ati1')&&!flags.capacityWeeklyItems())throw new CapacityError('Not available.');
 const p=await ensureProfile(store);const raw=cleanAnswers(i.instrument,i.answers);const s=score(i.instrument,raw);
 const detail:AssessmentDetail={kind:'assessment',assessmentId:randomUUID(),instrument:i.instrument,version:def.version,scoringVersion:def.scoringVersion,
  raw,score:s.score,status:s.status,timezone:tzOf(p),context:i.context,source:i.source,pair:s.status==='complete'?i.pair:null,consentScope:researchScope(p),
  seconds:i.seconds,...(i.instrument==='ati1'?{exactMinutes:i.exactMinutes}:{}),policy:POLICY_VERSION};
 await recordBehaviour(store,'capacity',{...detail},now);
 if(!p.measure?.startedAt)await store.update('profiles',p.id,{measure:{enabled:p.measure?.enabled!==false,hideScores:!!p.measure?.hideScores,startedAt:now.toISOString(),changedAt:now.toISOString()}});
 return {status:s.status,score:s.score,hideScores:prefsOf(p).hideScores};
}
export const markSchema=z.object({instrument:z.enum(['cci3','cci1','wpi1','ati1']),mark:z.enum(['shown','dismissed','skipped']),context:z.enum(['onboarding','lighten_load','after_help','settings']),pair:z.enum(['pre','post']).nullable().default(null)}).strict();
export async function markPrompt(store:BearStore,input:z.input<typeof markSchema>,now=new Date()){
 const i=markSchema.parse(input);await recordBehaviour(store,'capacity',{kind:'mark',...i},now);return {ok:true};
}
export const prefsSchema=z.object({enabled:z.boolean().optional(),hideScores:z.boolean().optional()}).strict();
export async function setPrefs(store:BearStore,patch:z.input<typeof prefsSchema>,now=new Date()){
 const i=prefsSchema.parse(patch);const p=await ensureProfile(store);const cur=prefsOf(p);
 const next={enabled:i.enabled??cur.enabled,hideScores:i.hideScores??cur.hideScores,startedAt:cur.startedAt,changedAt:now.toISOString()};
 await store.update('profiles',p.id,{measure:next});return next;
}
/** Deletes every headspace answer and prompt record she has. Her other data is untouched. */
export async function deleteAnswers(store:BearStore){const es=await events(store,5000);for(const e of es)await store.remove('behaviour_events',e.id);return {deleted:es.length};}

async function interventions(store:BearStore,since:Date):Promise<Intervention[]>{
 const rows=await store.list('behaviour_events',{where:[{column:'type',value:'relief'},{column:'at',op:'gte',value:since.toISOString()}],limit:2000});
 return rows.map(r=>interventionFrom({id:r.id,at:r.at,detail:r.detail})).filter((x):x is Intervention=>!!x);
}
const lite=(e:BehaviourEvent&{detail:AssessmentDetail}):AssessmentLite=>({id:e.detail.assessmentId,instrument:e.detail.instrument,version:e.detail.version,score:e.detail.score,status:e.detail.status,at:e.at,source:e.detail.source,pair:e.detail.pair});

/** Her own history: answers (unrounded scores kept; rounded only here), her pairs, and plain feedback backed by recorded events. */
export async function capacityHistory(store:BearStore,now=new Date()){
 const p=await ensureProfile(store);const prefs=prefsOf(p);const es=assessments(await events(store,2000));
 const iv=await interventions(store,new Date(now.getTime()-400*864e5));const {pairs}=pairUp(es.map(lite),iv);
 return {prefs,
  answers:es.map(e=>({at:e.at,instrument:e.detail.instrument,version:e.detail.version,status:e.detail.status,score:prefs.hideScores||e.detail.score===null?null:Math.round(e.detail.score)})),
  pairs:prefs.hideScores?pairs.length:pairs.map(x=>({at:es.find(e=>e.detail.assessmentId===x.postId)?.at||null,change:Math.round(x.change),minutes:Math.round(x.elapsedSeconds/60),features:x.bundle.features})),
  feedback:await outcomeFeedback(store,now,es,iv)};
}
/** Lines for Bear Brain. Only what recorded events support; never hours saved or money; never a grade, ranking or warning. */
export async function outcomeFeedback(store:BearStore,now=new Date(),es?:(BehaviourEvent&{detail:AssessmentDetail})[],iv?:Intervention[]){
 const week=new Date(now.getTime()-7*864e5);
 const list=(iv||await interventions(store,week)).filter(x=>x.at>=week.toISOString());
 const n=(st:string)=>list.filter(x=>x.stage===st).length;
 const lines:string[]=[];const prepared=n('prepared'),done=n('completed'),shared=n('transferred_accepted'),kept=n('monitoring');
 if(prepared||done){const parts=[prepared?`prepare ${prepared===1?'one thing':`${prepared} things`}`:null,done?`finish ${done===1?'one responsibility':`${done} responsibilities`}`:null].filter(Boolean);lines.push(`Bear helped ${parts.join(' and ')} this week.`);}
 if(shared)lines.push(`${shared===1?'Someone':`${shared} times, someone`} took something off your plate this week.`);
 if(kept)lines.push(`Bear is keeping an eye on ${kept===1?'one thing':`${kept} things`} for you, so you don’t have to chase ${kept===1?'it':'them'}.`);
 if(lines.length&&(prepared+done+shared+kept)>=2)lines.unshift('You’ve made a little more room this week.');
 // Headspace: only when two comparable CCI-3 answers (same version) sit at least three weeks apart, and only if it went up.
 const c3=(es||assessments(await events(store,2000))).filter(e=>e.detail.instrument==='cci3'&&e.detail.status==='complete'&&e.detail.score!==null&&now.getTime()-new Date(e.at).getTime()<42*864e5).sort((a,b)=>a.at.localeCompare(b.at));
 const first=c3[0],last=c3.at(-1);
 if(first&&last&&first!==last&&first.detail.version===last.detail.version&&new Date(last.at).getTime()-new Date(first.at).getTime()>=21*864e5&&last.detail.score!>first.detail.score!)
  lines.push('Your reported headspace has improved over the past few weeks.');
 return lines;
}
