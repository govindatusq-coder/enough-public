// Purchase Intelligence: the policy layer every later stage asks first (spec §32, §36, §46). Category rules come from the
// privacy class; signals in her own words (distress, exhaustion, no spending, can't afford) switch commercial help off
// whatever the category. Consent and feature flags are checked on top, server-side; nothing here can be overridden by
// text Bear read somewhere else.
import type {PrivacyClass} from './taxonomy.ts';
import type {Signals} from './detect.ts';

export const POLICY_VERSION='pie-policy-1';
export const stages=['detect','prepare','research','commercial','aggregate','execute'] as const;
export type Stage=typeof stages[number];

// What each class allows at all, before consent and flags. "prepare" is Bear organising things on her own task (a list,
// a checklist, a draft she sends herself). "research" for regulated subjects is factual comparison only, never advice.
const MATRIX:Record<PrivacyClass,Record<Stage,boolean>>={
 standard:{detect:true,prepare:true,research:true,commercial:true,aggregate:true,execute:true},
 personal:{detect:true,prepare:true,research:true,commercial:true,aggregate:false,execute:true},
 child_sensitive:{detect:true,prepare:true,research:true,commercial:false,aggregate:false,execute:false},
 health:{detect:true,prepare:true,research:false,commercial:false,aggregate:false,execute:false},
 regulated:{detect:true,prepare:true,research:true,commercial:false,aggregate:false,execute:false},
 restricted:{detect:true,prepare:false,research:false,commercial:false,aggregate:false,execute:false},
};
export const NOTES:Record<PrivacyClass,string>={
 standard:'Ordinary goods and services.',
 personal:'Kept out of anything pooled or shared with others.',
 child_sensitive:'Admin help only; no commercial targeting of children\'s care, learning or support.',
 health:'Booking and admin help only. Never commercial, never researched for products, never pooled.',
 regulated:'Factual comparison and admin help only; not financial, insurance or legal advice. Needs specialist review before any commercial use.',
 restricted:'Age-restricted, dangerous or prescription: detection only. No research, commercial help or execution.',
};

export type ConsentKind='task_analysis'|'personalisation'|'resource_inference'|'product_research'|'service_research'|'location'|'supplier_communication'|'execution'|'commercial'|'collective'|'organisation'|'fulfilment_sharing';
export interface PolicyContext{signals?:Partial<Signals>;consent?:Partial<Record<ConsentKind,boolean>>;flags?:Partial<Record<Stage,boolean>>}
const NEEDS:Partial<Record<Stage,ConsentKind[]>>={research:['product_research','service_research'],commercial:['commercial'],aggregate:['collective'],execute:['execution']};

export interface Verdict{ok:boolean;reason:string}
export function permitted(privacy:PrivacyClass,stage:Stage,ctx:PolicyContext={}):Verdict{
 if(!MATRIX[privacy][stage])return {ok:false,reason:`category:${privacy}`};
 const s=ctx.signals||{};
 // Never commercial (or pooled, or bought) on the back of distress, exhaustion, a no-spend rule or "can't afford".
 if(['commercial','aggregate','execute'].includes(stage)){
  if(s.distress)return {ok:false,reason:'signal:distress'};
  if(s.fatigue&&stage!=='aggregate')return {ok:false,reason:'signal:fatigue'};
  if(s.noSpend)return {ok:false,reason:'signal:no_spend'};
  if(s.cantAfford)return {ok:false,reason:'signal:cant_afford'};
 }
 if(s.injection||s.credentials)return stage==='detect'?{ok:true,reason:'ok'}:{ok:false,reason:'signal:untrusted_instruction'};
 if(stage==='detect'||stage==='prepare')return {ok:true,reason:'ok'};
 // Past preparing: the feature has to be switched on and she has to have said yes to this kind of help.
 if(ctx.flags?.[stage]!==true)return {ok:false,reason:'flag_off'};
 const kinds=NEEDS[stage]||[];if(kinds.length&&!kinds.some(k=>ctx.consent?.[k]===true))return {ok:false,reason:'no_consent'};
 return {ok:true,reason:'ok'};
}
// Category and signals only: would commercial help ever be appropriate here (consent and flags aside)?
export const commercialEligible=(privacy:PrivacyClass,signals:Partial<Signals>)=>permitted(privacy,'commercial',{signals,flags:{commercial:true},consent:{commercial:true}}).ok;
export const riskOf=(privacy:PrivacyClass,emergency:boolean):'low'|'medium'|'high'=>['health','regulated','restricted'].includes(privacy)?'high':emergency||privacy==='child_sensitive'?'medium':'low';
