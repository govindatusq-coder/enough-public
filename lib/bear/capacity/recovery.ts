// Cognitive Capacity Recovery Index (CCRI) and Outcome Attribution. A pair is one "before" and one "after" answer to the SAME
// instrument and version, with Bear's help in between. CCRI = after − before, negatives kept. What happened in between is
// recorded as a bundle; no single feature is credited with the whole change, and no pairing implies Bear caused it.
import type {InstrumentId} from './instruments.ts';

export const PAIRING_RULE_VERSION='pair-rule-1';
export interface PairConfig{preWindowMin:number;postWindowMin:number}
export const DEFAULT_PAIRING:PairConfig={preWindowMin:5,postWindowMin:5};

export interface AssessmentLite{id:string;instrument:InstrumentId;version:string;score:number|null;status:'complete'|'incomplete';at:string;source:'prompted'|'self';pair?:'pre'|'post'|null}
// The stages of carrying a responsibility, kept apart so preparing is never counted as finishing and a suggested hand-over is
// never counted as an accepted one.
export type Stage='captured'|'organised'|'prepared'|'approved'|'executed'|'completed'|'monitoring'|'transferred_accepted'|'progressed'|'rest';
export interface Intervention{id:string;at:string;feature:string;mechanism:string;stage:Stage;verification:string;taskId:string|null}
// Relief events Bear already records (lib/bear/adaptive/relief.ts) → feature, likely mechanism and stage. "Approved" and
// "executed" come from the execution layer, which is switched off, so they don't appear yet.
const MAP:Record<string,{feature:string;mechanism:string;stage:Stage}>={
 responsibility_captured:{feature:'drop_bear',mechanism:'cognitive_externalisation',stage:'captured'},
 responsibility_eliminated:{feature:'automatic_sorting',mechanism:'reduced_decision_demands',stage:'organised'},
 context_retrieved:{feature:'automatic_extraction',mechanism:'reduced_information_processing',stage:'organised'},
 progress_preserved:{feature:'bear_brain',mechanism:'reduced_prospective_memory',stage:'organised'},
 decision_simplified:{feature:'lighten_load',mechanism:'reduced_decision_demands',stage:'organised'},
 information_prepared:{feature:'lighten_load',mechanism:'reduced_preparation_demands',stage:'prepared'},
 monitoring_established:{feature:'follow_up_automation',mechanism:'reduced_monitoring_demands',stage:'monitoring'},
 dependency_resolved:{feature:'lighten_load',mechanism:'reduced_execution_demands',stage:'progressed'},
 ownership_accepted:{feature:'share_bear',mechanism:'redistribution_of_responsibility',stage:'transferred_accepted'},
 responsibility_completed:{feature:'lighten_load',mechanism:'reduced_execution_demands',stage:'completed'},
 recovery_chosen:{feature:'recharge',mechanism:'rest',stage:'rest'},
};
export function interventionFrom(e:{id:string;at:string;detail:Record<string,unknown>}):Intervention|null{
 const k=String(e.detail.event||'');const m=MAP[k];if(!m)return null;
 const verification=String(e.detail.verified||'unverified');
 // A hand-over only counts as transferred once the other person accepted it.
 if(m.stage==='transferred_accepted'&&verification!=='recipient_confirmed')return null;
 const src=String(e.detail.source||'');const feature=k==='responsibility_completed'&&src==='share_bear'?'share_bear':m.feature;
 return {id:e.id,at:e.at,feature,mechanism:m.mechanism,stage:m.stage,verification,taskId:typeof e.detail.taskId==='string'?e.detail.taskId:null};
}

export interface Pair{pairId:string;preId:string;postId:string;instrument:InstrumentId;version:string;elapsedSeconds:number;change:number;
 bundle:{features:string[];stages:Stage[];interventionIds:string[]};prompted:{pre:boolean;post:boolean};rule:string;flags:string[]}
export interface Unpaired{postId:string;reason:'no_before'|'version_mismatch'|'incomplete'|'no_help_between'|'outside_window'|'pre_used'}
const ms=(a:string,b:string)=>new Date(b).getTime()-new Date(a).getTime();

/** Pairs each "after" answer with the latest usable "before" of the same instrument and version. Unusable ones are reported, never filled in. */
export function pairUp(assessments:AssessmentLite[],interventions:Intervention[],c:PairConfig=DEFAULT_PAIRING):{pairs:Pair[];unavailable:Unpaired[]}{
 const uniq=<T extends {id:string}>(xs:T[])=>[...new Map(xs.map(x=>[x.id,x])).values()].sort((a,b)=>(a as unknown as {at:string}).at.localeCompare((b as unknown as {at:string}).at));
 const as=uniq(assessments),iv=uniq(interventions);const used=new Set<string>();const pairs:Pair[]=[];const unavailable:Unpaired[]=[];
 for(const post of as.filter(a=>a.pair==='post')){
  const before=as.filter(a=>a.pair==='pre'&&a.instrument===post.instrument&&a.at<post.at);
  const pre=before.at(-1);
  if(!pre){unavailable.push({postId:post.id,reason:'no_before'});continue;}
  if(used.has(pre.id)){unavailable.push({postId:post.id,reason:'pre_used'});continue;}
  if(pre.version!==post.version){unavailable.push({postId:post.id,reason:'version_mismatch'});continue;}
  if(pre.status!=='complete'||post.status!=='complete'||pre.score===null||post.score===null){unavailable.push({postId:post.id,reason:'incomplete'});continue;}
  const between=iv.filter(x=>x.at>pre.at&&x.at<=post.at);
  if(!between.length){unavailable.push({postId:post.id,reason:'no_help_between'});continue;}
  if(ms(pre.at,between[0].at)>c.preWindowMin*6e4||ms(between.at(-1)!.at,post.at)>c.postWindowMin*6e4){unavailable.push({postId:post.id,reason:'outside_window'});continue;}
  used.add(pre.id);
  const features=[...new Set(between.map(x=>x.feature))],stages=[...new Set(between.map(x=>x.stage))];
  const flags:string[]=[];if(features.length>1)flags.push('multiple_features');
  if(as.some(a=>a.at>pre.at&&a.at<post.at))flags.push('other_answer_between');
  if(stages.includes('rest'))flags.push('rest_in_bundle');
  if(between.some(x=>x.verification==='unverified'))flags.push('unverified_event');
  pairs.push({pairId:`${pre.id}:${post.id}`,preId:pre.id,postId:post.id,instrument:post.instrument,version:post.version,elapsedSeconds:Math.round(ms(pre.at,post.at)/1000),
   change:post.score-pre.score,bundle:{features,stages,interventionIds:between.map(x=>x.id)},prompted:{pre:pre.source==='prompted',post:post.source==='prompted'},rule:PAIRING_RULE_VERSION,flags});
 }
 return {pairs,unavailable};
}
