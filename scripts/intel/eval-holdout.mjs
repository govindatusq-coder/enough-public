// Scores the pattern catalogue against the independent holdout (evaluation/intel/holdout-independent.jsonl), written by
// a separate agent that saw only the seed titles, never the catalogue, its examples or the retrieval code.
// Read-only: it never changes the holdout or the catalogue. Prints the scores and writes evaluation/intel/holdout-results.json.
// node --experimental-strip-types --no-warnings scripts/intel/eval-holdout.mjs [--misses N] [--no-write]
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {performance} from 'node:perf_hooks';
import {assemble,index,retrieve} from '../../lib/bear/intel/catalogue.ts';

const arg=k=>{const i=process.argv.indexOf(k);return i<0?null:process.argv[i+1]??'';};
const D='lib/bear/intel/data';const J=f=>JSON.parse(readFileSync(`${D}/${f}`,'utf8'));
const seeds=JSON.parse(readFileSync('lib/bear/intel/seeds/patterns.json','utf8'));
const cats=readdirSync(D).filter(f=>/^catalogue\..+\.json$/.test(f)).map(J);
const ix=index(assemble(seeds,cats.flatMap(c=>c.categories),cats.flatMap(c=>c.patterns)));
const items=readFileSync('evaluation/intel/holdout-independent.jsonl','utf8').trim().split('\n').map(l=>JSON.parse(l));

const pct=(a,b)=>b?Math.round(1000*a/b)/10:null;const by={};const miss=[];const times=[];
const bump=(k,f,v)=>{by[k]??={n:0};by[k][f]=(by[k][f]||0)+(v?1:0);};
for(const it of items){
 const t0=performance.now();const h=retrieve(ix,it.text,3);times.push(performance.now()-t0);
 const ids=h.map(x=>x.id);const k=it.kind;by[k]??={n:0};by[k].n++;
 if(k==='none'){bump(k,'abstained',!ids.length);if(ids.length)miss.push(`${it.id} none → ${ids[0]} "${it.text}"`);continue;}
 const exp=new Set(it.expect);
 bump(k,'top1',exp.has(ids[0]));bump(k,'top3',ids.some(i=>exp.has(i)));bump(k,'abstained',!ids.length);
 bump(k,'categoryTop1',!!ids[0]&&it.expect.some(e=>e.slice(0,6)===ids[0].slice(0,6)));
 bump(k,'domainTop1',!!ids[0]&&it.expect.some(e=>e.slice(0,3)===ids[0].slice(0,3)));
 if(k==='multi')bump(k,'allInTop3',it.expect.every(e=>ids.includes(e)));
 if(!ids.some(i=>exp.has(i)))miss.push(`${it.id} ${k} expect ${it.expect.join(',')} → ${ids.join(',')||'nothing'} "${it.text}"`);
}
const report={};for(const [k,v] of Object.entries(by)){report[k]={n:v.n};for(const [f,c] of Object.entries(v))if(f!=='n')report[k][f]=pct(c,v.n);}
const inScope=items.filter(i=>i.kind!=='none').length;const fired=Object.entries(by).filter(([k])=>k!=='none').reduce((a,[,v])=>a+v.n-(v.abstained||0),0);
times.sort((a,b)=>a-b);const q=p=>Math.round(times[Math.min(times.length-1,Math.floor(p*times.length))]*1000)/1000;
const out={dataset:'evaluation/intel/holdout-independent.jsonl',items:items.length,patternsEnriched:cats.reduce((a,c)=>a+c.patterns.length,0),byKind:report,
 coverage:pct(fired,inScope),noneAbstention:report.none?.abstained??null,latencyMs:{p50:q(0.5),p95:q(0.95),max:q(1)},
 caveat:'Synthetic, written by an AI agent of the same model family; one annotator, no second review. Not real user data.'};
console.log(JSON.stringify(out,null,1));
if(arg('--misses')!==null)console.log(miss.slice(0,Number(arg('--misses')||40)).join('\n'));
if(!process.argv.includes('--no-write'))writeFileSync('evaluation/intel/holdout-results.json',JSON.stringify(out,null,1)+'\n');
