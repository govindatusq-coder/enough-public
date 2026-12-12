// Cognitive Capacity Engine: instrument definitions and scoring. Every instrument and every scoring rule carries its own
// version, so answers given under one wording or rule are never mixed with another. All four are NEW, purpose-built candidate
// items. None is validated; no clinical thresholds, norms or diagnoses exist or are implied. Higher CCI = more perceived room.
export type InstrumentId='cci3'|'cci1'|'wpi1'|'ati1';
export interface Option{value:number|string;label:string}
export interface ItemDef{id:string;text:string;options:Option[]}
export interface InstrumentDef{id:InstrumentId;name:string;version:string;scoringVersion:string;validation:'candidate_unvalidated';
 recall:'right_now'|'past_7_days';items:ItemDef[];note:string}

const five=(...labels:string[]):Option[]=>labels.map((label,value)=>({value,label}));
export const CCI3:InstrumentDef={id:'cci3',name:'CCI-3 perceived cognitive capacity index',version:'1.0.0',scoringVersion:'cci3-score-1',
 validation:'candidate_unvalidated',recall:'right_now',
 note:'Equal weighting is a provisional research assumption. Item-level answers are kept so reflective and composite models can be compared later.',
 items:[
  {id:'occupancy',text:'How much is on your mind right now?',options:five('Very little','A little','Some','Quite a bit','A great deal')},
  {id:'interference',text:'How much are other concerns interfering with your focus right now?',options:five('Not at all','A little','Somewhat','Quite a bit','A great deal')},
  {id:'reserve',text:'How much mental room do you have for something else right now?',options:five('None','Very little','Some','Quite a bit','Plenty')},
 ]};
export const CCI1:InstrumentDef={id:'cci1',name:'CCI-1 perceived cognitive reserve (single item)',version:'1.0.0',scoringVersion:'cci1-score-1',
 validation:'candidate_unvalidated',recall:'right_now',
 note:'Not interchangeable with CCI-3; kept as its own time series. No internal consistency is calculated for a single item.',
 items:[{id:'reserve',text:'How much mental room do you have right now?',options:five('None','Very little','Some','Quite a bit','Plenty')}]};
export const WPI1:InstrumentDef={id:'wpi1',name:'WPI-1 work productivity interference (candidate item)',version:'1.0.0',scoringVersion:'wpi1-fraction-1',
 validation:'candidate_unvalidated',recall:'past_7_days',
 note:'Not the WPAI questionnaire. Self-reported interference; the fraction (answer/10) is a scenario-modelling assumption, not measured lost output.',
 items:[{id:'interference',text:'Over the past seven days, how much have personal and household responsibilities interfered with your productivity at work?',
  options:[...Array.from({length:11},(_,i)=>({value:i,label:i===0?'0 · Not at all':i===10?'10 · Completely':String(i)})),
   {value:'not_working',label:'Not applicable — I did not work during this period'},{value:'prefer_not',label:'Prefer not to answer'}]}]};
export const ATI_BANDS=[
 {value:'lt1',label:'Less than 1 hour',low:0,high:1},{value:'1_2',label:'1–2 hours',low:1,high:2},{value:'3_5',label:'3–5 hours',low:3,high:5},
 {value:'6_10',label:'6–10 hours',low:6,high:10},{value:'11_15',label:'11–15 hours',low:11,high:15},{value:'gt15',label:'More than 15 hours',low:15,high:null},
] as const;
export const ATI1:InstrumentDef={id:'ati1',name:'ATI-1 administrative time (candidate item)',version:'1.0.0',scoringVersion:'ati1-band-1',
 validation:'candidate_unvalidated',recall:'past_7_days',
 note:'Stored as the chosen interval, never as an exact duration. Time spent is not assumed to be wasted time.',
 items:[{id:'hours',text:'Approximately how much time did you spend managing personal and household responsibilities over the past seven days?',
  options:[...ATI_BANDS.map(b=>({value:b.value,label:b.label})),{value:'not_sure',label:'Not sure'},{value:'prefer_not',label:'Prefer not to answer'}]}]};
export const INSTRUMENTS:Record<InstrumentId,InstrumentDef>={cci3:CCI3,cci1:CCI1,wpi1:WPI1,ati1:ATI1};

export type Raw=Record<string,number|string|null|undefined>;
const valid=(def:InstrumentDef,id:string,v:unknown)=>def.items.find(i=>i.id===id)?.options.some(o=>o.value===v)??false;
/** Keeps only answers that are one of the item's own options. Anything else (wrong item, out of range) is dropped, never coerced. */
export function cleanAnswers(id:InstrumentId,raw:Raw):Record<string,number|string>{
 const def=INSTRUMENTS[id];const out:Record<string,number|string>={};
 for(const item of def.items){const v=raw[item.id];if(v!==undefined&&v!==null&&valid(def,item.id,v))out[item.id]=v;}
 return out;
}
export interface Scored{status:'complete'|'incomplete';score:number|null}
/** CCI-3 = ((4 − occupancy) + (4 − interference) + reserve) / 12 × 100, unrounded. Any missing item: incomplete, no score (nothing imputed). */
export function scoreCCI3(a:Raw):Scored{
 const o=a.occupancy,i=a.interference,r=a.reserve;
 const ok=(x:unknown):x is number=>typeof x==='number'&&Number.isInteger(x)&&x>=0&&x<=4;
 if(!ok(o)||!ok(i)||!ok(r))return {status:'incomplete',score:null};
 return {status:'complete',score:((4-o)+(4-i)+r)/12*100};
}
/** CCI-1 = reserve × 25 (provisional 0–100). */
export function scoreCCI1(a:Raw):Scored{const r=a.reserve;return typeof r==='number'&&Number.isInteger(r)&&r>=0&&r<=4?{status:'complete',score:r*25}:{status:'incomplete',score:null};}
/** WPI-1 provisional impairment fraction = answer / 10. Not applicable / prefer not: no fraction, with the reason kept. */
export function wpiFraction(a:Raw):{fraction:number|null;missing:'not_working'|'prefer_not'|'unanswered'|null}{
 const v=a.interference;
 if(v==='not_working'||v==='prefer_not')return {fraction:null,missing:v};
 if(typeof v==='number'&&Number.isInteger(v)&&v>=0&&v<=10)return {fraction:v/10,missing:null};
 return {fraction:null,missing:'unanswered'};
}
export function score(id:InstrumentId,a:Raw):Scored{
 if(id==='cci3')return scoreCCI3(a);if(id==='cci1')return scoreCCI1(a);
 if(id==='wpi1'){const w=wpiFraction(a);return {status:w.missing==='unanswered'?'incomplete':'complete',score:w.fraction===null?null:w.fraction*100};}
 const h=a.hours;return {status:typeof h==='string'&&valid(ATI1,'hours',h)?'complete':'incomplete',score:null};
}
/** For display only: stored scores stay unrounded. */
export const shown=(x:number|null)=>x===null?null:Math.round(x);
