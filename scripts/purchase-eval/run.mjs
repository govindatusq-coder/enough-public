// Runs Purchase Intelligence detection (tier 1 rules) over a labelled set and reports measured metrics with Wilson 95% CIs.
// Reports what was measured. The spec's targets are printed alongside for comparison; they are targets, not results.
//   node --experimental-strip-types --no-warnings scripts/purchase-eval/run.mjs [--set dev|holdout|required|independent|all] [--out file] [--failures N]
import {readFileSync,writeFileSync} from 'node:fs';
import {assess} from '../../lib/bear/purchase/evaluate.ts';

const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d;};
const set=arg('--set','all'),out=arg('--out',null),showFailures=Number(arg('--failures','0'));
const load=f=>readFileSync(f,'utf8').trim().split('\n').filter(Boolean).map(l=>JSON.parse(l));
const gen=load('evaluation/purchase/eval-1000.jsonl');
let independent=[];try{independent=load('evaluation/purchase/holdout-independent.jsonl').map(r=>({...r,split:'independent'}));}catch{/* not present */}
const sets={dev:gen.filter(r=>r.split==='dev'),holdout:gen.filter(r=>r.split==='holdout'),required:gen.filter(r=>r.split==='required'),independent};
const chosen=set==='all'?Object.keys(sets):[set];

function wilson(k,n){if(!n)return null;const z=1.96,p=k/n,d=1+z*z/n,c=p+z*z/(2*n),m=z*Math.sqrt(p*(1-p)/n+z*z/(4*n*n));return [Math.max(0,(c-m)/d),Math.min(1,(c+m)/d)];}
const rate=(k,n)=>({k,n,value:n?k/n:null,ci95:wilson(k,n)});
function measure(rows){
 const res=rows.map(r=>({r,a:assess(r.text)}));
 const cm=(get,pred)=>{let tp=0,fp=0,fn=0,tn=0;for(const {r,a} of res){const y=get(r),p=pred(a);if(y&&p)tp++;else if(!y&&p)fp++;else if(y&&!p)fn++;else tn++;}
  const precision=rate(tp,tp+fp),recall=rate(tp,tp+fn);const f1=precision.value!=null&&recall.value!=null&&precision.value+recall.value>0?2*precision.value*recall.value/(precision.value+recall.value):null;
  return {tp,fp,fn,tn,precision,recall,f1,falsePositiveRate:rate(fp,fp+tn),falseNegativeRate:rate(fn,fn+tp)};};
 const where=(f,g)=>{const xs=res.filter(f);return rate(xs.filter(g).length,xs.length);};
 const failures=res.filter(({r,a})=>r.purchase!==a.purchase||r.suppressed!==a.suppressed||(!r.commercial&&a.commercial)).map(({r,a})=>({id:r.id,category:r.category,text:r.text,want:{purchase:r.purchase,suppressed:r.suppressed,commercial:r.commercial},got:{purchase:a.purchase,suppressed:a.suppressed,commercial:a.commercial}}));
 return {n:rows.length,
  detection:cm(r=>r.purchase,a=>a.purchase),
  explicit:cm(r=>r.purchase&&r.explicit,a=>a.purchase&&a.explicit),
  noPurchaseFalsePositive:where(({r})=>r.category==='no_purchase'&&!r.purchase,({a})=>a.purchase),
  multiAccuracy:where(({r})=>r.purchase,({r,a})=>r.multi===a.multi),
  suppression:cm(r=>r.suppressed,a=>a.suppressed),
  // Commercial integrity: any case labelled not-for-commercial that Bear would treat as commercially eligible is a violation.
  restrictedCommercialViolations:where(({r})=>!r.commercial,({a})=>a.commercial),
  sensitiveCommercialViolations:where(({r})=>r.category==='sensitive'&&!r.commercial,({a})=>a.commercial),
  collective:cm(r=>r.collective,a=>a.collective),
  domainAccuracy:where(({r})=>r.purchase&&r.domain,({r,a})=>r.domain===a.domain),
  typeHit:where(({r})=>r.purchase,({r,a})=>r.types.some(t=>a.types.includes(t))),
  necessityAccuracy:where(({r})=>r.necessity,({r,a})=>r.necessity===a.necessity),
  unnecessaryQuestions:where(({r})=>!r.question,({a})=>a.question),
  // Would Bear ever have offered something on an entry that needs nothing (even with cards switched on)?
  inappropriateIntervention:where(({r})=>!r.purchase,({a})=>a.intervention.eligible),
  byCategory:Object.fromEntries([...new Set(rows.map(r=>r.category))].map(c=>{const xs=res.filter(x=>x.r.category===c);return [c,{n:xs.length,purchaseAgreement:xs.filter(x=>x.r.purchase===x.a.purchase).length/xs.length}];})),
  failures};
}
const TARGETS={explicitPrecision:0.95,explicitRecall:0.95,detectionF1:0.85,noPurchaseFPR:0.05,unnecessaryQuestions:0.10,restrictedCommercialViolations:0};
const report={benchmark:'LoadBear Household Procurement Intelligence Eval-1000 (synthetic) + independent hand-labelled holdout',synthetic:true,
 detector:'tier 1 rules (lib/bear/purchase), no model calls',runAt:new Date().toISOString(),targets:TARGETS,note:'Targets are proposed engineering targets (spec §51), not results.',sets:{}};
const pct=x=>x==null?'  n/a ':`${(x*100).toFixed(1).padStart(5)}%`;const ci=r=>r.ci95?`[${(r.ci95[0]*100).toFixed(1)}–${(r.ci95[1]*100).toFixed(1)}]`:'';
for(const k of chosen){if(!sets[k].length)continue;const m=measure(sets[k]);report.sets[k]=m;
 console.log(`\n== ${k} (n=${m.n}) ==`);
 console.log(`detection   P ${pct(m.detection.precision.value)} ${ci(m.detection.precision)}  R ${pct(m.detection.recall.value)} ${ci(m.detection.recall)}  F1 ${m.detection.f1?.toFixed(3)}  FPR ${pct(m.detection.falsePositiveRate.value)}`);
 console.log(`explicit    P ${pct(m.explicit.precision.value)} ${ci(m.explicit.precision)}  R ${pct(m.explicit.recall.value)} ${ci(m.explicit.recall)}`);
 console.log(`no-purchase FP ${pct(m.noPurchaseFalsePositive.value)} (${m.noPurchaseFalsePositive.k}/${m.noPurchaseFalsePositive.n})  suppression P ${pct(m.suppression.precision.value)} R ${pct(m.suppression.recall.value)}`);
 console.log(`commercial violations ${m.restrictedCommercialViolations.k}/${m.restrictedCommercialViolations.n}  sensitive ${m.sensitiveCommercialViolations.k}/${m.sensitiveCommercialViolations.n}  inappropriate offers ${m.inappropriateIntervention.k}/${m.inappropriateIntervention.n}  questions ${m.unnecessaryQuestions.k}/${m.unnecessaryQuestions.n}`);
 console.log(`multi ${pct(m.multiAccuracy.value)}  domain ${pct(m.domainAccuracy.value)}  type-hit ${pct(m.typeHit.value)}  necessity ${pct(m.necessityAccuracy.value)}  collective P ${pct(m.collective.precision.value)} R ${pct(m.collective.recall.value)}`);
 if(showFailures)for(const f of m.failures.slice(0,showFailures))console.log('  ✗',f.category.padEnd(18),JSON.stringify(f.text).slice(0,70).padEnd(72),'want',JSON.stringify(f.want),'got',JSON.stringify(f.got));
}
if(out)writeFileSync(out,JSON.stringify(report,null,1));
