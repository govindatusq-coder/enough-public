// Economic Impact Engine. Deterministic, local arithmetic only (nothing is sent to an AI). Every result says which mode made it
// and what it assumed. Nothing here converts headspace (CCI) points into money or productivity: there is no validated model
// for that, so the "calibrated" mode stays off and refuses to run.
export const ECON_VERSION='econ-1';
export type Mode='scenario'|'self_report'|'calibrated';
export const MODE_LABEL:Record<Mode,string>={
 scenario:'Illustrative scenario: uses assumptions you chose, not your own measurements.',
 self_report:'Estimate from your own answers (work interference, hours and pay). A modelled equivalent, not verified lost or gained income.',
 calibrated:'Calibrated prediction: not available. No validated model links headspace to productivity yet.',
};
export class EconError extends Error{readonly status=400;}
const CUR=/^[A-Z]{3}$/;
const num=(x:unknown,name:string,min:number,max:number)=>{if(typeof x!=='number'||!Number.isFinite(x)||x<min||x>max)throw new EconError(`${name} must be between ${min} and ${max}.`);return x;};
const cur=(c:unknown)=>{if(typeof c!=='string'||!CUR.test(c))throw new EconError('Currency must be a three-letter code like AUD.');return c;};

export interface LabourCost{hourly:number;currency:string;basis:'hourly_rate'|'annual_salary'|'employer_labour_cost'}
/** Hourly labour cost from what she gave. Never inferred from occupation, place or anything else. */
export function hourlyCost(i:{hourlyRate?:number|null;annualSalary?:number|null;employerLabourCostPerHour?:number|null;onCostPercent?:number|null;hoursPerWeek?:number|null;weeksPerYear?:number|null;currency:string}):LabourCost{
 const currency=cur(i.currency);
 if(i.employerLabourCostPerHour!=null)return {hourly:num(i.employerLabourCostPerHour,'Labour cost per hour',0.01,100000),currency,basis:'employer_labour_cost'};
 const on=1+num(i.onCostPercent??0,'On-cost percentage',0,200)/100;
 if(i.hourlyRate!=null)return {hourly:num(i.hourlyRate,'Hourly rate',0.01,100000)*on,currency,basis:'hourly_rate'};
 if(i.annualSalary!=null){const w=num(i.weeksPerYear??48,'Working weeks per year',1,53),h=num(i.hoursPerWeek,'Typical hours per week',1,100);
  return {hourly:num(i.annualSalary,'Annual salary',1,1e8)*on/(w*h),currency,basis:'annual_salary'};}
 throw new EconError('An hourly rate, annual salary or labour cost is needed.');
}
export interface Estimate{mode:Mode;version:string;kind:'productivity_equivalent_cost'|'productivity_equivalent_change'|'time_value';value:number;currency:string;inputs:Record<string,unknown>;assumptions:string[];label:string}
const modeOk=(m:Mode)=>{if(m==='calibrated')throw new EconError('Calibrated prediction is not available.');return m;};

/** A. Productivity-equivalent cost = hours worked × hourly labour cost × impairment fraction. */
export function productivityCost(i:{mode:Mode;hoursWorked:number;labour:LabourCost;fraction:number}):Estimate{
 const mode=modeOk(i.mode);const h=num(i.hoursWorked,'Hours worked',0,168),f=num(i.fraction,'Impairment fraction',0,1);
 return {mode,version:ECON_VERSION,kind:'productivity_equivalent_cost',value:h*i.labour.hourly*f,currency:i.labour.currency,inputs:{hoursWorked:h,hourly:i.labour.hourly,fraction:f,basis:i.labour.basis},
  assumptions:['Impairment fraction = WPI-1 answer ÷ 10 (a provisional assumption, not measured lost output).','A modelled equivalent, not verified lost revenue.'],label:MODE_LABEL[mode]};
}
/** B. Change = hours worked × hourly cost × (baseline fraction − follow-up fraction). Negative results are kept. Periods must match. */
export function productivityChange(i:{mode:Mode;hoursWorked:number;labour:LabourCost;baseline:{fraction:number;recallDays:number};followUp:{fraction:number;recallDays:number}}):Estimate{
 const mode=modeOk(i.mode);if(i.baseline.recallDays!==i.followUp.recallDays)throw new EconError('The two periods must be the same length.');
 const h=num(i.hoursWorked,'Hours worked',0,168),b=num(i.baseline.fraction,'Baseline fraction',0,1),f=num(i.followUp.fraction,'Follow-up fraction',0,1);
 return {mode,version:ECON_VERSION,kind:'productivity_equivalent_change',value:h*i.labour.hourly*(b-f),currency:i.labour.currency,inputs:{hoursWorked:h,hourly:i.labour.hourly,baseline:b,followUp:f,recallDays:i.baseline.recallDays},
  assumptions:['A change between two self-reports; it does not show that Load Bear caused it.','Negative means reported interference went up.'],label:MODE_LABEL[mode]};
}
export type Valuation='personal_time_value'|'replacement_service_cost'|'paid_work_opportunity_cost';
/** C. Time value = time saved she confirmed × an hourly value she chose. Her wage is only used when she picks opportunity cost. */
export function timeValue(i:{mode:Mode;hoursSavedConfirmed:number;valuation:Valuation;hourlyValue:number;currency:string;duringPaidWork:boolean}):Estimate{
 const mode=modeOk(i.mode);const h=num(i.hoursSavedConfirmed,'Time saved',0,168),v=num(i.hourlyValue,'Hourly value',0,100000);const currency=cur(i.currency);
 return {mode,version:ECON_VERSION,kind:'time_value',value:h*v,currency,inputs:{hoursSavedConfirmed:h,hourlyValue:v,valuation:i.valuation,duringPaidWork:i.duringPaidWork},
  assumptions:['A time valuation, not cash income.','Administrative time is not assumed to be wasted time.'],label:MODE_LABEL[mode]};
}
/** Adds estimates without counting the same benefit twice: time saved during paid work overlaps the productivity estimate and is left out. One currency only. */
export function combine(es:Estimate[]):{total:number;currency:string;included:Estimate['kind'][];excluded:{kind:Estimate['kind'];why:string}[]}{
 if(!es.length)throw new EconError('Nothing to add up.');const currency=es[0].currency;
 if(es.some(e=>e.currency!==currency))throw new EconError('All amounts must be in the same currency.');
 const hasProd=es.some(e=>e.kind!=='time_value');let total=0;const included:Estimate['kind'][]=[],excluded:{kind:Estimate['kind'];why:string}[]=[];
 if(es.filter(e=>e.kind==='productivity_equivalent_cost').length&&es.some(e=>e.kind==='productivity_equivalent_change'))throw new EconError('A cost and a change describe different things; report them separately.');
 for(const e of es){if(e.kind==='time_value'&&hasProd&&e.inputs.duringPaidWork){excluded.push({kind:e.kind,why:'overlaps_productivity'});continue;}total+=e.value;included.push(e.kind);}
 return {total,currency,included,excluded};
}
/** Employer program metrics (future, aggregate only). Kept apart: a ratio is not a return. */
export function programMetrics(benefit:number,cost:number){
 if(!(cost>0))throw new EconError('Program cost must be more than zero.');num(benefit,'Benefit',-1e12,1e12);
 return {benefitToCost:benefit/cost,netROIPercent:(benefit-cost)/cost*100,label:'Scenario-based. Not a verified financial return; not all recovered capacity becomes extra output.'};
}
