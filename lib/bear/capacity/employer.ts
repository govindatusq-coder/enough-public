// Employer reporting guard (future; switched OFF). Only consented, aggregate numbers ever leave, and only for groups of at least
// `minGroup` consenting people. Never: individual scores, salary, responsibilities, brain dump content, household details,
// individual impairment estimates or usage histories. Small groups are suppressed, and so is any slice whose complement in a
// report the employer already has would reveal a small group (differencing). Reports must not be used for employment decisions.
export const EMPLOYER_POLICY_VERSION='employer-agg-1';
export interface Participant{consented:boolean;group:string;cciChange:number|null;wpiChange:number|null;assessed:boolean}
export interface GroupRow{group:string;n:number;assessedRate:number;meanCciChange:number|null;meanWpiChange:number|null}
export class EmployerReportingOff extends Error{readonly status=404;}
const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
export function aggregateReport(on:boolean,people:Participant[],o:{minGroup?:number;previousTotals?:number[]}={}):{total:GroupRow|null;groups:GroupRow[];suppressed:number;policy:string}{
 if(!on)throw new EmployerReportingOff('Employer reporting is switched off.');
 const minGroup=Math.max(20,o.minGroup??20);   // never below 20, whatever is asked
 const ok=people.filter(p=>p.consented);
 const row=(group:string,ps:Participant[]):GroupRow=>({group,n:ps.length,assessedRate:ps.filter(p=>p.assessed).length/ps.length,
  meanCciChange:mean(ps.map(p=>p.cciChange).filter((x):x is number=>typeof x==='number')),meanWpiChange:mean(ps.map(p=>p.wpiChange).filter((x):x is number=>typeof x==='number'))});
 // Re-identification by subtraction: a total that differs from an earlier one by fewer than minGroup people is withheld.
 const diffRisk=(n:number)=>(o.previousTotals||[]).some(t=>t!==n&&Math.abs(t-n)<minGroup);
 const total=ok.length>=minGroup&&!diffRisk(ok.length)?row('all',ok):null;
 const by=new Map<string,Participant[]>();for(const p of ok)by.set(p.group,[...(by.get(p.group)||[]),p]);
 const groups:GroupRow[]=[];let suppressed=0;
 for(const [g,ps] of by){const rest=ok.length-ps.length;if(ps.length>=minGroup&&(rest===0||rest>=minGroup))groups.push(row(g,ps));else suppressed++;}
 return {total,groups,suppressed,policy:EMPLOYER_POLICY_VERSION};
}
