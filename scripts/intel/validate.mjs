// Validates the compiled intelligence data: fields, policies (and that each can produce its six generated cases) and the
// pattern catalogue (coverage of all 1,008 seeds, profiles, examples), then retrieves every example as a self-check.
// node --experimental-strip-types --no-warnings scripts/intel/validate.mjs [--only policies|catalogue] [--file name] [--show N]
import {readFileSync,readdirSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {validateRule,conflicts} from '../../lib/bear/intel/policy.ts';
import {satisfy,build,unknownCase,GEN_NOW} from '../../lib/bear/intel/gen.ts';
import {evaluate} from '../../lib/bear/intel/ast.ts';
import {assemble,index,retrieve,validateCategory,validateEntry} from '../../lib/bear/intel/catalogue.ts';

const arg=k=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:null;};
const only=arg('--only'),file=arg('--file'),show=Number(arg('--show')||40);
const D='lib/bear/intel/data';const S='lib/bear/intel/seeds';
const J=f=>JSON.parse(readFileSync(f,'utf8'));
const files=readdirSync(D);
const seeds=J(join(S,'patterns.json'));const seedPolicies=J(join(S,'policies.json'));const seedFlows=J(join(S,'workflows.json'));
const workflowIds=new Set(seedFlows.map(w=>w.id));const patternIds=new Set(seeds.map(s=>s.id));
let bad=0;const err=m=>{bad++;if(bad<=show)console.log('  ✗',m);};

// Fields
const fields={};const owner={};
for(const f of files.filter(f=>/^fields\..+\.json$/.test(f))){const o=J(join(D,f));
 for(const [k,v] of Object.entries(o)){if(fields[k]&&JSON.stringify(fields[k])!==JSON.stringify(v))err(`field ${k} defined differently in ${owner[k]} and ${f}`);fields[k]=v;owner[k]=f;
  if(!['bool','number','string','enum','date','fact','list'].includes(v.type))err(`field ${k}: type ${v.type}`);if(v.type==='enum'&&!(v.values||[]).length)err(`field ${k}: enum needs values`);
  if(!['shadow','gate','none'].includes(v.populatedBy))err(`field ${k}: populatedBy`);if(!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(k))err(`field ${k}: path form`);}}
console.log(`fields: ${Object.keys(fields).length}`);

if(only!=='catalogue'){
 const rules=[];const seen=new Map();
 for(const f of files.filter(f=>/^policies\..+\.json$/.test(f)&&(!file||f===file))){const list=J(join(D,f));if(!Array.isArray(list)){err(`${f} must be an array`);continue;}
  for(const r of list){if(seen.has(r.id))err(`${r.id} in both ${seen.get(r.id)} and ${f}`);seen.set(r.id,f);rules.push(r);}}
 const cat={patternIds,workflowIds};let cases=0;
 for(const r of rules){
  const seed=seedPolicies.find(s=>s.id===r.id);if(!seed)err(`${r.id}: not a seed policy id`);else if(seed.trigger!==r.seed?.trigger||seed.decision!==r.seed?.decision)err(`${r.id}: seed text changed`);
  const e=validateRule(r,fields,cat);e.forEach(err);if(e.length)continue;
  const pos=satisfy(r.unless?{op:'all',of:[r.when,{op:'not',of:r.unless}]}:r.when,true,fields);
  if(!pos){err(`${r.id}: no context can make it fire (when contradicts itself or its exception)`);continue;}
  if(evaluate(r.when,build(pos),GEN_NOW)!==true){err(`${r.id}: generated positive case does not satisfy when`);continue;}
  const neg=satisfy(r.when,false,fields);if(!neg){err(`${r.id}: no context can make it not fire (always true)`);continue;}
  if(r.unless){const ex=satisfy({op:'all',of:[r.when,r.unless]},true,fields);if(!ex){err(`${r.id}: the exception can never apply together with when`);continue;}}
  unknownCase(r.when,pos);cases+=6;
 }
 const missing=seedPolicies.filter(s=>!seen.has(s.id)&&(!file||false));
 console.log(`policies: ${rules.length} compiled${file?` in ${file}`:`, ${missing.length} of ${seedPolicies.length} seeds not compiled yet`}; generated cases ${cases}`);
 const c=conflicts(rules);console.log(`same-priority allow/restrict pairs (resolved restrict-wins, for review): ${c.length}`);
 const pop={};for(const r of rules)for(const p of JSON.stringify([r.when,r.unless]).match(/"path":"[^"]+"/g)||[]){const k=p.slice(8,-1);pop[fields[k]?.populatedBy||'?']=(pop[fields[k]?.populatedBy||'?']||0)+1;}
 console.log('condition reads by populatedBy:',JSON.stringify(pop));
}

if(only!=='policies'){
 const cats=[],ents=[];const seenC=new Map(),seenP=new Map();
 for(const f of files.filter(f=>/^catalogue\..+\.json$/.test(f)&&(!file||f===file))){const o=J(join(D,f));
  for(const c of o.categories||[]){if(seenC.has(c.id))err(`category ${c.id} in ${seenC.get(c.id)} and ${f}`);seenC.set(c.id,f);validateCategory(c,workflowIds).forEach(err);cats.push(c);}
  for(const p of o.patterns||[]){if(seenP.has(p.id))err(`pattern ${p.id} in ${seenP.get(p.id)} and ${f}`);seenP.set(p.id,f);validateEntry(p,seeds.find(s=>s.id===p.id),workflowIds).forEach(err);
   if(!seenC.has(p.id.slice(0,6))&&!cats.some(c=>c.id===p.id.slice(0,6)))err(`${p.id}: its category ${p.id.slice(0,6)} is not in the same file`);ents.push(p);}}
 console.log(`catalogue: ${cats.length}/84 categories, ${ents.length}/1008 patterns`);
 const all=assemble(seeds,cats,ents);const ix=index(all);const scope=new Set(ents.map(e=>e.id));
 let n=0,top1=0,top3=0,negOk=0,negN=0;const miss=[];
 for(const p of all.filter(p=>scope.has(p.id))){
  for(const t of [...p.examples.natural,...p.examples.abbreviated]){n++;const h=retrieve(ix,t,3);if(h[0]?.id===p.id)top1++;if(h.some(x=>x.id===p.id))top3++;else miss.push(`${p.id} "${t}" → ${h.map(x=>x.id).join(',')||'nothing'}`);}
  for(const t of p.examples.negative){negN++;if(retrieve(ix,t,1)[0]?.id!==p.id)negOk++;}
 }
 if(n)console.log(`self-check (own examples, not independent): top-1 ${(100*top1/n).toFixed(1)}% top-3 ${(100*top3/n).toFixed(1)}% of ${n}; negatives kept off top-1 ${(100*negOk/negN).toFixed(1)}% of ${negN}`);
 if(arg('--misses'))console.log(miss.slice(0,Number(arg('--misses'))).join('\n'));
}
console.log(bad?`${bad} problem(s)`:'OK: no problems');
process.exitCode=bad?1:0;
if(!existsSync(D))process.exitCode=1;
