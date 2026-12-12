// Founder analytics for the headspace questions: aggregate counts, distributions and uncertainty only, never anyone's answers.
// Everything is observational. Nothing here is causal, nothing feeds pricing, and test/developer accounts are left out
// (BEAR_ANALYTICS_EXCLUDE: comma-separated user ids).
import {interventionFrom,pairUp,type AssessmentLite,type Intervention} from './recovery.ts';
import type {InstrumentId} from './instruments.ts';

export interface Row{userId:string;at:string;detail:Record<string,unknown>}
const mean=(xs:number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const sd=(xs:number[])=>{if(xs.length<2)return null;const m=mean(xs)!;return Math.sqrt(xs.reduce((a,x)=>a+(x-m)**2,0)/(xs.length-1));};
const median=(xs:number[])=>{if(!xs.length)return null;const s=[...xs].sort((a,b)=>a-b),k=s.length>>1;return s.length%2?s[k]:(s[k-1]+s[k])/2;};
/** Mean with a normal-approximation 95% interval (null under 5 values: too few to say). */
export function describe(xs:number[]){const m=mean(xs),s=sd(xs);const ci=m!==null&&s!==null&&xs.length>=5?[m-1.96*s/Math.sqrt(xs.length),m+1.96*s/Math.sqrt(xs.length)]:null;
 return {n:xs.length,mean:m,sd:s,median:median(xs),ci95:ci,min:xs.length?Math.min(...xs):null,max:xs.length?Math.max(...xs):null};}
const pearson=(xy:[number,number][])=>{if(xy.length<10)return null;const mx=mean(xy.map(p=>p[0]))!,my=mean(xy.map(p=>p[1]))!;let a=0,b=0,c=0;
 for(const [x,y] of xy){a+=(x-mx)*(y-my);b+=(x-mx)**2;c+=(y-my)**2;}return b&&c?a/Math.sqrt(b*c):null;};
export const excluded=(env:Record<string,string|undefined>=process.env)=>new Set((env.BEAR_ANALYTICS_EXCLUDE||'').split(',').map(s=>s.trim()).filter(Boolean));

export function capacityAnalytics(capacity:Row[],relief:Row[],skip:Set<string>=new Set()){
 const cap=capacity.filter(r=>!skip.has(r.userId)),rel=relief.filter(r=>!skip.has(r.userId));
 const A=cap.filter(r=>r.detail.kind==='assessment'),M=cap.filter(r=>r.detail.kind==='mark');
 const ids:InstrumentId[]=['cci3','cci1','wpi1','ati1'];
 const funnel=Object.fromEntries(ids.map(id=>{const a=A.filter(r=>r.detail.instrument===id),m=M.filter(r=>r.detail.instrument===id);
  const complete=a.filter(r=>r.detail.status==='complete').length,incomplete=a.length-complete,skipped=m.filter(r=>r.detail.mark==='skipped').length,dismissed=m.filter(r=>r.detail.mark==='dismissed').length;
  const asked=complete+incomplete+skipped+dismissed;
  return [id,{people:new Set([...a,...m].map(r=>r.userId)).size,shown:m.filter(r=>r.detail.mark==='shown').length,complete,incomplete,skipped,dismissed,
   completionRate:asked?complete/asked:null,dismissalRate:asked?dismissed/asked:null,denominator:asked,
   medianSeconds:median(a.map(r=>r.detail.seconds).filter((x):x is number=>typeof x==='number'))}];}));
 const scores=(id:InstrumentId)=>A.filter(r=>r.detail.instrument===id&&r.detail.status==='complete'&&typeof r.detail.score==='number');
 // CCI-3 incomplete answers: which item was left out.
 const missing={occupancy:0,interference:0,reserve:0};
 for(const r of A.filter(r=>r.detail.instrument==='cci3'&&r.detail.status==='incomplete')){const raw=(r.detail.raw||{}) as Record<string,unknown>;for(const k of Object.keys(missing) as (keyof typeof missing)[])if(raw[k]===undefined)missing[k]++;}
 const bins=(xs:number[])=>{const b=Array(5).fill(0);for(const x of xs)b[Math.min(4,Math.floor(x/20))]++;return {'0–19':b[0],'20–39':b[1],'40–59':b[2],'60–79':b[3],'80–100':b[4]};};
 const dist=(id:InstrumentId)=>{const xs=scores(id).map(r=>r.detail.score as number);return {...describe(xs),bins:bins(xs),floor:xs.filter(x=>x===0).length,ceiling:xs.filter(x=>x===100).length};};
 // Within-person variability (CCI-1, people with 3+ answers) and the same-day CCI-1 ~ CCI-3 association.
 const byUser=<T extends Row>(rs:T[])=>{const m=new Map<string,T[]>();for(const r of rs)m.set(r.userId,[...(m.get(r.userId)||[]),r]);return m;};
 const within=[...byUser(scores('cci1'))].map(([,rs])=>rs.map(r=>r.detail.score as number)).filter(xs=>xs.length>=3).map(xs=>sd(xs)!);
 const xy:[number,number][]=[];
 for(const [u,rs] of byUser(scores('cci3')))for(const r of rs){const same=scores('cci1').find(x=>x.userId===u&&x.at.slice(0,10)===r.at.slice(0,10));if(same)xy.push([r.detail.score as number,same.detail.score as number]);}
 // Paired changes, per person, then pooled. Single-feature pairs are shown by feature; bundles stay bundles.
 const changes:number[]=[];const byFeature:Record<string,number[]>={};let bundles=0;const unavailable:Record<string,number>={};
 const relBy=byUser(rel);
 for(const [u,rs] of byUser(A)){
  const lite:AssessmentLite[]=rs.map(r=>({id:String(r.detail.assessmentId),instrument:r.detail.instrument as InstrumentId,version:String(r.detail.version),score:typeof r.detail.score==='number'?r.detail.score:null,status:r.detail.status==='complete'?'complete':'incomplete',at:r.at,source:r.detail.source==='self'?'self':'prompted',pair:(r.detail.pair as 'pre'|'post'|null)??null}));
  const iv=(relBy.get(u)||[]).map((r,i)=>interventionFrom({id:`${u}:${i}:${r.at}`,at:r.at,detail:r.detail})).filter((x):x is Intervention=>!!x);
  const {pairs,unavailable:un}=pairUp(lite,iv);for(const x of un)unavailable[x.reason]=(unavailable[x.reason]||0)+1;
  for(const p of pairs){changes.push(p.change);if(p.bundle.features.length===1)(byFeature[p.bundle.features[0]]||=[]).push(p.change);else bundles++;}
 }
 const wpi=A.filter(r=>r.detail.instrument==='wpi1'),ati=A.filter(r=>r.detail.instrument==='ati1');
 const count=(rs:Row[],k:string)=>rs.reduce((o,r)=>{const v=String(((r.detail.raw||{}) as Record<string,unknown>)[k]??'unanswered');o[v]=(o[v]||0)+1;return o;},{} as Record<string,number>);
 return {
  note:'Observational, self-reported and unvalidated. No association here shows that Load Bear caused a change.',
  people:new Set(cap.map(r=>r.userId)).size,funnel,missingItems:missing,
  cci3:dist('cci3'),cci1:dist('cci1'),
  withinPersonSdCci1:{people:within.length,...describe(within)},
  cci1VsCci3SameDay:{n:xy.length,r:pearson(xy),note:xy.length<10?'Fewer than 10 same-day pairs: not calculated.':null},
  pairedChange:{...describe(changes),negative:changes.filter(x=>x<0).length,zero:changes.filter(x=>x===0).length,unavailable,
   byFeature:Object.fromEntries(Object.entries(byFeature).map(([k,v])=>[k,describe(v)])),multiFeatureBundles:bundles},
  wpi1:count(wpi,'interference'),ati1:count(ati,'hours'),
  notCalculated:['Retention and subscription associations: no subscription data exists in Load Bear, and retention needs a defined measure first.'],
 };
}
