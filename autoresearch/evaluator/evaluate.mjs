// Runs a benchmark split through Load Bear and scores it. Used by the harness (../cli.mjs); can be run directly:
//   node --experimental-strip-types autoresearch/evaluator/evaluate.mjs --split dev [--limit 50] [--out file.json]
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {join,dirname,relative} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readdirSync,statSync} from 'node:fs';
import {runCase} from './run-case.mjs';
import {scoreCase,aggregate} from './score.mjs';
import {readKey,decryptCases} from './holdout.mjs';

export const HERE=dirname(fileURLToPath(import.meta.url));export const AR=join(HERE,'..');export const ROOT=join(AR,'..');
export const config=()=>JSON.parse(readFileSync(join(AR,'config.json'),'utf8'));

export function loadSplit(split){
 if(split==='holdout'){const key=readKey();const f=join(AR,'benchmark','holdout.enc');if(!key||!existsSync(f))return null;return decryptCases(f,key);}
 return readFileSync(join(AR,'benchmark',`${split}.jsonl`),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
}
// The protected files' fingerprint: the harness refuses to score if any of these changed since the manifest was written.
const GUARDED=['benchmark','evaluator','config.json','program.md','cli.mjs'];
function walk(p){const s=statSync(p);if(s.isDirectory())return readdirSync(p).sort().flatMap(n=>walk(join(p,n)));return [p];}
export function fingerprint(){
 const files=GUARDED.flatMap(g=>existsSync(join(AR,g))?walk(join(AR,g)):[]).filter(f=>!/summary\.json$/.test(f)).sort();
 const h=createHash('sha256');const each={};
 for(const f of files){const d=createHash('sha256').update(readFileSync(f)).digest('hex');each[relative(AR,f)]=d;h.update(relative(AR,f)+d);}
 for(const f of ['scripts/relief-benchmark.mjs','evaluation/beardump/generate.mjs']){const d=createHash('sha256').update(readFileSync(join(ROOT,f))).digest('hex');each['../'+f]=d;h.update(f+d);}
 return {hash:h.digest('hex'),files:each};
}

export async function evaluate(split,{limit=null,quiet=false}={}){
 const cases=loadSplit(split);if(!cases)return null;const use=limit?cases.slice(0,limit):cases;const rows=[];let i=0;
 await runCase({id:'warm-up',locale:'AU',today:'2026-12-09',text:'Buy milk',expect:{}}).catch(()=>null);// first run loads code: not timed
 const t0=Date.now();
 for(const c of use){const o=await runCase(c);rows.push(scoreCase(c,o));if(!quiet&&++i%200===0)process.stderr.write(`  ${split}: ${i}/${use.length}\n`);}
 return {split,at:new Date().toISOString(),seconds:(Date.now()-t0)/1000,summary:aggregate(rows,config().weights),rows};
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d;};
 const r=await evaluate(arg('--split','dev'),{limit:arg('--limit',null)?+arg('--limit'):null});
 if(!r){console.error('split not available');process.exit(1);}
 const out=arg('--out',null);if(out)writeFileSync(out,JSON.stringify(r));
 const s=r.summary;console.log(JSON.stringify({split:r.split,composite:+s.composite.toFixed(2),cases:s.cases,passed:s.passed,dimensions:Object.fromEntries(Object.entries(s.dimensions).map(([k,v])=>[k,v.score===null?null:+v.score.toFixed(1)])),safety:s.safety,latency:s.latencyMs,seconds:r.seconds},null,1));
}
