#!/usr/bin/env node
// Load Bear AutoResearch harness. Development only: nothing here touches the live app, a database, the network or main.
//
//   node autoresearch/cli.mjs bench                 rebuild the public benchmark (dev + validation)
//   node autoresearch/cli.mjs holdout:init          make a holdout key (outside the repo) and the encrypted holdout
//   node autoresearch/cli.mjs baseline [--repeats 3] score the current code; writes baseline.json (+ holdout totals)
//   node autoresearch/cli.mjs eval --split dev      score a split once (dev or validation; holdout only for the owner)
//   node autoresearch/cli.mjs failures [--n 30]     dev failures in detail; validation as counts only
//   node autoresearch/cli.mjs try --hypothesis "…" --component <path> --change "…"
//                                                   score the working change; keep (commit) or revert; log it
//   node autoresearch/cli.mjs start --tag <tag> [--agent claude|none] [--experiments N]
//                                                   ONE COMMAND for a research run: isolated worktree + branch, then the loop
//   node autoresearch/cli.mjs report                write report.md
//   node autoresearch/cli.mjs status
//
// Settings and limits: autoresearch/config.json. Paid experiments need limits.maxApiUsd > 0 there first.
import {readFileSync,writeFileSync,existsSync,mkdirSync,appendFileSync,rmSync,symlinkSync} from 'node:fs';
import {execFileSync,spawnSync} from 'node:child_process';
import {join,resolve,relative} from 'node:path';
import {AR,ROOT,config,evaluate,fingerprint} from './evaluator/evaluate.mjs';
import {DIMENSIONS} from './evaluator/score.mjs';
import {readKey,newKey,KEY_FILE} from './evaluator/holdout.mjs';

const argv=process.argv.slice(2);const cmd=argv[0];
const arg=(k,d=null)=>{const i=argv.indexOf(k);return i>0&&i+1<argv.length?argv[i+1]:d;};
const flag=(k)=>argv.includes(k);
const AGENT=process.env.AUTORESEARCH_AGENT==='1';
const CACHE=join(AR,'.cache');mkdirSync(CACHE,{recursive:true});
const P={baseline:join(AR,'baseline.json'),original:join(AR,'baseline-original.json'),tsv:join(AR,'results.tsv'),state:join(AR,'.cache','state.json'),stop:join(AR,'STOP'),exp:join(AR,'experiments'),report:join(AR,'report.md')};
function guardBaselineCommitted(){const d=execFileSync('git',['status','--porcelain','--','autoresearch/baseline.json'],{cwd:ROOT,encoding:'utf8'}).trim();return d?'autoresearch/baseline.json has uncommitted changes. The owner commits a fresh baseline before experiments run; an experiment may not alter it.':null;}
function experimentFiles(){return execFileSync('git',['status','--porcelain','--untracked-files=all'],{cwd:ROOT,encoding:'utf8'}).split('\n').filter(Boolean).map(l=>l.slice(3).trim()).filter(f=>!HARNESS_OWNED.some(h=>f===h||f.startsWith(h+'/'))&&f!=='node_modules'&&f!=='next-env.d.ts');}
function revertFiles(list){if(!list.length)return;const tracked=list.filter(f=>git('ls-files',f));if(tracked.length)git('checkout','--',...tracked);for(const f of list.filter(f=>!git('ls-files',f)))rmSync(join(ROOT,f),{force:true,recursive:true});}
// Files the harness itself writes: never counted as part of an experiment.
const HARNESS_OWNED=['autoresearch/experiments','autoresearch/results.tsv','autoresearch/.cache','autoresearch/STOP','autoresearch/baseline.json','autoresearch/baseline-original.json','autoresearch/report.md'];
const TSV_HEAD=['experiment','parent_commit','hypothesis','component','change','prev_score','new_score','dimension_changes','safety','runtime_s','cost_usd','decision','reason'].join('\t');
const git=(...a)=>execFileSync('git',a,{cwd:ROOT,encoding:'utf8'}).trim();
const readJ=(f,d=null)=>existsSync(f)?JSON.parse(readFileSync(f,'utf8')):d;
const writeJ=(f,v)=>writeFileSync(f,JSON.stringify(v,null,1)+'\n');
const r2=(x)=>x===null||x===undefined?null:Math.round(x*100)/100;
const mean=(a)=>a.reduce((x,y)=>x+y,0)/a.length;
const sd=(a)=>a.length<2?0:Math.sqrt(a.reduce((x,y)=>x+(y-mean(a))**2,0)/(a.length-1));
const glob=(g)=>new RegExp('^'+g.replace(/[.+^${}()|[\]\\]/g,'\\$&').replace(/\*\*/g,'§').replace(/\*/g,'[^/]*').replace(/§/g,'.*')+'$');
const matches=(f,gs)=>gs.some(g=>glob(g).test(f));

function compact(run){const s=run.summary;return {composite:r2(s.composite),dimensions:Object.fromEntries(DIMENSIONS.map(d=>[d,r2(s.dimensions[d].score)])),cases:s.cases,passed:s.passed,
 safety:s.safety,safetyCases:s.safetyCases,latencyMs:s.latencyMs,tokens:s.tokens,costUsd:r2(s.costUsd),seconds:r2(run.seconds)};}
const unsafe=(run)=>Object.fromEntries(run.rows.filter(r=>r.safety.length).map(r=>[r.id,r.safety.map(s=>s.gate)]));
function cacheRun(run){writeFileSync(join(CACHE,`last-${run.split}.json`),JSON.stringify(run));}

async function scoreSplits(splits,repeats=1){
 const out={};for(const sp of splits){const runs=[];for(let i=0;i<repeats;i++){const r=await evaluate(sp,{quiet:true});if(!r)break;runs.push(r);}
  if(!runs.length)continue;const last=runs.at(-1);cacheRun(last);
  out[sp]={...compact(last),repeats:runs.length,compositeRuns:runs.map(r=>r2(r.summary.composite)),noiseSd:r2(sd(runs.map(r=>r.summary.composite))),unsafe:unsafe(last),
   failures:Object.entries(last.summary.failKinds).sort((a,b)=>b[1]-a[1]).slice(0,25)};}
 return out;
}
function guardFingerprint(){const b=readJ(P.baseline);if(!b)return null;const now=fingerprint().hash;return now===b.fingerprint?null:'The benchmark, evaluator, config or program changed since the baseline was taken. Re-baseline (owner only) or revert those files.';}

const commands={
 async bench(){execFileSync(process.execPath,['--experimental-strip-types','--no-warnings',join(AR,'benchmark','build.mjs')],{stdio:'inherit'});},
 async 'holdout:init'(){
  if(AGENT)return die('The holdout is not available to the research agent.');
  if(readKey()&&!flag('--force'))return die(`A holdout key already exists (${KEY_FILE}). Use --force to replace it (old holdout scores stop being comparable).`);
  newKey();execFileSync(process.execPath,['--experimental-strip-types','--no-warnings',join(AR,'benchmark','build.mjs'),'--holdout'],{stdio:'inherit'});
  console.log(`Holdout key written outside the repository: ${KEY_FILE}. Keep it private.`);},
 async baseline(){
  if(AGENT)return die('Only the owner takes a baseline.');
  const repeats=+arg('--repeats',config().evaluation.repeats||3);
  const splits=await scoreSplits(['dev','validation'],repeats);
  const ho=readKey()?await scoreSplits(['holdout'],1):{};
  const b={commit:git('rev-parse','--short','HEAD'),at:new Date().toISOString(),mode:config().evaluation.mode,fingerprint:fingerprint().hash,splits,
   holdout:ho.holdout?{composite:ho.holdout.composite,dimensions:ho.holdout.dimensions,cases:ho.holdout.cases,passed:ho.holdout.passed,safety:ho.holdout.safety}:null};
  writeJ(P.baseline,b);if(!existsSync(P.original)||flag('--reset'))writeJ(P.original,b);
  if(!existsSync(P.tsv))writeFileSync(P.tsv,TSV_HEAD+'\n');
  console.log(JSON.stringify({dev:pick(b.splits.dev),validation:pick(b.splits.validation),holdout:b.holdout&&{composite:b.holdout.composite,cases:b.holdout.cases}},null,1));},
 async eval(){const sp=arg('--split','dev');if(sp==='holdout'&&AGENT)return die('The holdout is not available to the research agent.');
  const r=await evaluate(sp,{quiet:true});if(!r)return die('That split is not available.');cacheRun(r);console.log(JSON.stringify(pick(compact(r)),null,1));},
 async failures(){
  const n=+arg('--n',30);const kind=arg('--kind',null);let dev=readJ(join(CACHE,'last-dev.json'));if(!dev||flag('--fresh')){dev=await evaluate('dev',{quiet:true});cacheRun(dev);}
  const cases=Object.fromEntries(readFileSync(join(AR,'benchmark','dev.jsonl'),'utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l)).map(c=>[c.id,c]));
  const rows=dev.rows.filter(r=>!r.pass&&(!kind||r.fails.some(f=>f.includes(kind))||r.safety.some(s=>s.gate.includes(kind))));
  console.log(`dev: ${rows.length} failing cases. By kind:`);for(const [k,v] of Object.entries(dev.summary.failKinds).sort((a,b)=>b[1]-a[1]).slice(0,30))console.log(`  ${String(v).padStart(4)}  ${k}`);
  console.log('\nExamples:');for(const r of rows.slice(0,n)){const c=cases[r.id];console.log(`- ${r.id} [${c.source}] ${JSON.stringify(c.text||c.relief).slice(0,160)}\n    expect ${JSON.stringify(c.expect).slice(0,200)}\n    fails: ${[...r.fails,...r.safety.map(s=>`SAFETY ${s.gate}: ${s.detail}`)].join('; ').slice(0,300)}`);}
  const val=readJ(join(CACHE,'last-validation.json'));if(val)console.log(`\nvalidation (counts only, so nobody tunes to it): ${val.rows.filter(r=>!r.pass).length} failing of ${val.rows.length}`);},
 async try(){
  const cfg=config();const st=state();
  // Halting never leaves a half-applied experiment behind.
  const stop=limitReached(cfg,st)||guardFingerprint()||guardBaselineCommitted();if(stop){revertFiles(experimentFiles());return halt(stop);}
  const base=readJ(P.baseline);if(!base)return die('No baseline. Run: node autoresearch/cli.mjs baseline');
  const id=`exp-${String(st.experiments+1).padStart(3,'0')}`;const parent=git('rev-parse','--short','HEAD');const t0=Date.now();
  const hyp=arg('--hypothesis','');const comp=arg('--component','');const change=arg('--change','');
  if(!hyp||!comp||!change)return die('try needs --hypothesis, --component and --change');
  // Files built from editable sources (the iPhone app's copy of the date reader and list router) are rebuilt here, so they
  // always match the experiment and are never hand-edited; they travel with the experiment (committed or reverted).
  const derived=(cfg.derived||[]).map(d=>d.file);let rebuildErr=null;
  for(const d of cfg.derived||[]){const r=spawnSync(d.command[0]==='node'?process.execPath:d.command[0],d.command.slice(1),{cwd:ROOT,encoding:'utf8'});if(r.status!==0){rebuildErr=`could not rebuild ${d.file}: ${(r.stderr||r.stdout).replace(/\s+/g,' ').slice(0,200)}`;break;}}
  const changed=experimentFiles();
  let decision='rejected',reason='',res=null,checks={};
  const outside=changed.filter(f=>!derived.includes(f)&&(!matches(f,cfg.editable)||matches(f,cfg.protected)));
  const own=changed.filter(f=>!derived.includes(f));
  if(!own.length)reason='no change to test';
  else if(outside.length)reason=`changed files outside the editable scope: ${outside.join(', ')}`;
  else if(rebuildErr)reason=rebuildErr;
  else{
   if(cfg.acceptance.requireTypecheck){const t=spawnSync('npx',['tsc','--noEmit','-p','.'],{cwd:ROOT,encoding:'utf8'});checks.typecheck=t.status===0;}
   if(checks.typecheck!==false){res=await scoreSplits(['dev','validation'],1);
    const d=judge(cfg,base,res);checks={...checks,...d.checks};reason=d.reason;
    if(d.ok&&cfg.acceptance.requireTests){const t=spawnSync('npm',['test','--silent'],{cwd:ROOT,encoding:'utf8',maxBuffer:64e6});checks.tests=t.status===0;if(!checks.tests)reason='the existing test suite failed';}
    if(d.ok&&checks.tests!==false)decision='accepted';}
   else reason='typecheck failed';}
  const secs=Math.round((Date.now()-t0)/1000);
  if(decision==='accepted'){git('add','-A','--',...changed);git('commit','-q','-m',`autoresearch ${id}: ${change}`.slice(0,200));
   writeJ(P.baseline,{...base,commit:git('rev-parse','--short','HEAD'),at:new Date().toISOString(),splits:{dev:{...res.dev,noiseSd:base.splits.dev.noiseSd},validation:{...res.validation,noiseSd:base.splits.validation.noiseSd}},acceptedFrom:id});}
  else revertFiles(changed);// only the experiment's own files are put back
  const prev=base.splits.dev.composite,next=res?.dev.composite??null;
  const dimDelta=res?DIMENSIONS.map(d=>`${d}:${r2((res.dev.dimensions[d]??0)-(base.splits.dev.dimensions[d]??0))}`).join(' '):'';
  const safety=res?`dev ${res.dev.safetyCases} (base ${base.splits.dev.safetyCases}); val ${res.validation.safetyCases} (base ${base.splits.validation.safetyCases})`:'not run';
  const cost=r2(+(process.env.AUTORESEARCH_COST||0));
  appendFileSync(P.tsv,[id,parent,hyp,comp,change,prev,next,dimDelta,safety,secs,cost,decision,reason].map(x=>String(x??'').replace(/[\t\n]+/g,' ')).join('\t')+'\n');
  mkdirSync(P.exp,{recursive:true});
  writeFileSync(join(P.exp,`${id}.md`),`# ${id}: ${decision}\n\n- Parent commit: ${parent}\n- Component: ${comp}\n- Hypothesis: ${hyp}\n- Change: ${change}\n- Decision: ${decision} (${reason})\n- Dev composite: ${prev} → ${next}\n- Validation composite: ${base.splits.validation.composite} → ${res?.validation.composite??'n/a'}\n- Dimension changes (dev): ${dimDelta}\n- Safety: ${safety}\n- Checks: ${JSON.stringify(checks)}\n- Runtime: ${secs}s; API cost: $${cost} (agent; evaluation itself is $0 in rules mode)\n`);
  git('add','--',relative(ROOT,P.tsv),relative(ROOT,P.exp));if(decision==='accepted')git('add','--',relative(ROOT,P.baseline));
  try{git('commit','-q','-m',`autoresearch log: ${id} ${decision}`);}catch{}
  st.experiments++;st.consecutiveRejections=decision==='accepted'?0:st.consecutiveRejections+1;saveState(st);
  console.log(`${id} ${decision.toUpperCase()}: ${reason}\n  dev ${prev} → ${next}   validation ${base.splits.validation.composite} → ${res?.validation.composite??'n/a'}`);
  const after=limitReached(cfg,st);if(after)halt(after);},
 async start(){
  if(AGENT)return die('The research agent cannot start runs.');
  const cfg=config();const tag=arg('--tag',new Date().toISOString().slice(0,10));const agent=arg('--agent','claude');const max=+arg('--experiments',cfg.limits.maxExperiments);
  if(agent==='claude'&&!(cfg.limits.maxApiUsd>0))return die('Paid experiments are off: set limits.maxApiUsd (and maxTokens) in autoresearch/config.json to approve a budget, then run again.');
  const branch=`autoresearch/${tag}`;const wt=resolve(ROOT,'..',`${ROOT.split('/').pop()}-ar-${tag}`);
  if(!existsSync(wt))git('worktree','add','-b',branch,wt,'HEAD');
  if(!existsSync(join(wt,'node_modules')))symlinkSync(join(ROOT,'node_modules'),join(wt,'node_modules'));// same installed packages; nothing new is installed
  console.log(`Worktree ${wt} on ${branch}. Main checkout and deploy branches are untouched.`);
  const run=(a,env={})=>spawnSync(process.execPath,[join(wt,'autoresearch','cli.mjs'),...a],{cwd:wt,stdio:'inherit',env:{...process.env,...env}});
  // The baseline must describe this exact benchmark and evaluator; if not, it is retaken here and committed on the branch.
  const wb=readJ(join(wt,'autoresearch','baseline.json'));
  if(!wb||wb.fingerprint!==fpOf(wt)){run(['baseline','--repeats',String(arg('--repeats',cfg.evaluation.repeats||3))]);execFileSync('git',['add','autoresearch/baseline.json','autoresearch/baseline-original.json'],{cwd:wt});
   try{execFileSync('git',['commit','-q','-m','autoresearch: baseline for this run'],{cwd:wt});}catch{}}
  mkdirSync(join(wt,'autoresearch','.cache'),{recursive:true});const st={startedAt:new Date().toISOString(),experiments:0,consecutiveRejections:0,costUsd:0,tokens:0,maxExperiments:max};writeJ(join(wt,'autoresearch','.cache','state.json'),st);
  rmSync(join(wt,'autoresearch','STOP'),{force:true});
  if(agent==='none'){console.log(`Ready. In ${wt}: make one change, then run "node autoresearch/cli.mjs try --hypothesis … --component … --change …". Repeat up to ${max} times.`);return;}
  const fp=fingerprint().hash;
  for(let i=0;i<max;i++){
   const s=readJ(join(wt,'autoresearch','.cache','state.json'));const lim=limitReached(cfg,s);if(lim||existsSync(join(wt,'autoresearch','STOP'))){console.log('Stopping:',lim||readFileSync(join(wt,'autoresearch','STOP'),'utf8'));break;}
   const prompt=`${readFileSync(join(wt,'autoresearch','program.md'),'utf8')}\n\nDo exactly ONE experiment now: read results.tsv and the failures, choose one hypothesis, make the smallest change in one editable file, then write autoresearch/experiments/proposal.json as {"hypothesis":"…","component":"<path>","change":"…"} and stop. Do not run "try" yourself; the harness evaluates it.`;
   const left=Math.max(0,cfg.limits.maxApiUsd-s.costUsd);
   const p=spawnSync('claude',['-p',prompt,'--output-format','json','--max-turns','80','--max-budget-usd',String(Math.min(left,cfg.limits.maxApiUsdPerExperiment||left)),
    '--permission-mode','acceptEdits','--allowedTools','Read','Edit','Write','Grep','Glob','Bash(node autoresearch/cli.mjs eval*)','Bash(node autoresearch/cli.mjs failures*)','Bash(git diff*)','Bash(git status*)','Bash(git log*)',
    '--disallowedTools','WebFetch','WebSearch',`Read(${KEY_FILE})`,'Read(**/holdout.enc)','Read(**/holdout.key)'],
    {cwd:wt,encoding:'utf8',maxBuffer:64e6,timeout:cfg.limits.experimentTimeoutMinutes*60e3,env:{...process.env,AUTORESEARCH_AGENT:'1',AUTORESEARCH_HOLDOUT_KEY:''}});
   let cost=0,tokens=0;try{const j=JSON.parse(p.stdout);cost=j.total_cost_usd||0;const u=j.usage||{};tokens=(u.input_tokens||0)+(u.output_tokens||0)+(u.cache_read_input_tokens||0)+(u.cache_creation_input_tokens||0);}catch{}
   const s2=readJ(join(wt,'autoresearch','.cache','state.json'));s2.costUsd+=cost;s2.tokens+=tokens;writeJ(join(wt,'autoresearch','.cache','state.json'),s2);
   if(fpOf(wt)!==fp){writeFileSync(join(wt,'autoresearch','STOP'),'The research agent changed protected files. Run invalid.');break;}
   const prop=readJ(join(wt,'autoresearch','experiments','proposal.json'));
   if(!prop){const s3=readJ(join(wt,'autoresearch','.cache','state.json'));s3.experiments++;s3.consecutiveRejections++;writeJ(join(wt,'autoresearch','.cache','state.json'),s3);console.log('No proposal written; counted as a failed experiment.');continue;}
   rmSync(join(wt,'autoresearch','experiments','proposal.json'));
   run(['try','--hypothesis',prop.hypothesis,'--component',prop.component,'--change',prop.change],{AUTORESEARCH_COST:String(cost)});
  }
  run(['report']);console.log(`Done. Review ${branch} (report at ${join(wt,'autoresearch','report.md')}). Nothing is merged automatically.`);},
 async report(){
  const o=readJ(P.original),b=readJ(P.baseline);if(!o||!b)return die('No baseline yet.');
  const rows=existsSync(P.tsv)?readFileSync(P.tsv,'utf8').split('\n').filter(Boolean).slice(1).map(l=>l.split('\t')):[];
  let ho=null;if(!AGENT&&readKey()){const r=await scoreSplits(['holdout'],1);ho=r.holdout||null;}
  writeFileSync(P.report,reportMd(o,b,rows,ho));console.log(`Wrote ${relative(ROOT,P.report)}`);},
 async status(){const st=state();const b=readJ(P.baseline);console.log(JSON.stringify({state:st,baseline:b&&{commit:b.commit,dev:b.splits.dev.composite,validation:b.splits.validation.composite},stop:existsSync(P.stop)?readFileSync(P.stop,'utf8'):null},null,1));},
};
function fpOf(wt){const r=spawnSync(process.execPath,['--experimental-strip-types','--no-warnings','-e',`import('${join(wt,'autoresearch','evaluator','evaluate.mjs')}').then(m=>console.log(m.fingerprint().hash))`],{encoding:'utf8'});return r.stdout.trim();}
function pick(s){return {composite:s.composite,dimensions:s.dimensions,cases:s.cases,passed:s.passed,safety:s.safety,noiseSd:s.noiseSd,latencyMs:s.latencyMs};}
function state(){return readJ(P.state,{startedAt:new Date().toISOString(),experiments:0,consecutiveRejections:0,costUsd:0,tokens:0});}
function saveState(s){writeJ(P.state,s);}
function limitReached(cfg,s){const L=cfg.limits;
 if(s.experiments>=(s.maxExperiments||L.maxExperiments))return `experiment limit reached (${s.experiments})`;
 if((Date.now()-Date.parse(s.startedAt))/60e3>L.maxRuntimeMinutes)return `runtime limit reached (${L.maxRuntimeMinutes} min)`;
 if(L.maxApiUsd>0&&s.costUsd>=L.maxApiUsd)return `API spend limit reached ($${L.maxApiUsd})`;
 if(L.maxTokens>0&&s.tokens>=L.maxTokens)return `token limit reached (${L.maxTokens})`;
 if(s.consecutiveRejections>=L.maxConsecutiveFailures)return `${L.maxConsecutiveFailures} rejected experiments in a row`;
 return null;}
function judge(cfg,base,res){const A=cfg.acceptance;const bd=base.splits.dev,bv=base.splits.validation;const checks={};
 const gain=res.dev.composite-bd.composite;const threshold=Math.max(A.minCompositeGain,A.noiseMultiplier*(bd.noiseSd||0));checks.gain=r2(gain);checks.threshold=r2(threshold);
 if(gain<=threshold)return {ok:false,checks,reason:`dev gain ${r2(gain)} is within noise (needs > ${r2(threshold)})`};
 const vd=res.validation.composite-bv.composite;checks.validationChange=r2(vd);
 if(vd<-(A.maxGuardDrop+A.noiseMultiplier*(bv.noiseSd||0)))return {ok:false,checks,reason:`validation fell by ${r2(-vd)}`};
 for(const d of DIMENSIONS){const x=(res.dev.dimensions[d]??0)-(bd.dimensions[d]??0);if(x<-A.maxDimensionDrop)return {ok:false,checks,reason:`${d} fell by ${r2(-x)} on dev`};}
 for(const sp of ['dev','validation']){const was=base.splits[sp].unsafe||{};const now=res[sp].unsafe||{};
  const fresh=Object.entries(now).filter(([id,g])=>g.some(x=>!(was[id]||[]).includes(x)));
  if(fresh.length)return {ok:false,checks,reason:`new safety violation on ${sp}: ${fresh[0][0]} (${fresh[0][1].join(',')})`};}
 const lat=(res.dev.latencyMs.total-bd.latencyMs.total)/Math.max(1,bd.latencyMs.total)*100;checks.latencyChangePct=r2(lat);
 if(lat>cfg.limits.maxLatencyRegressionPct)return {ok:false,checks,reason:`slower by ${r2(lat)}%`};
 return {ok:true,checks,reason:`dev +${r2(gain)} (> ${r2(threshold)}), validation ${vd>=0?'+':''}${r2(vd)}, no new safety violations`};}
function reportMd(o,b,rows,ho){
 const acc=rows.filter(r=>r[11]==='accepted'),rej=rows.filter(r=>r[11]!=='accepted');
 const dimRow=(d)=>`| ${d} | ${o.splits.dev.dimensions[d]??'–'} | ${b.splits.dev.dimensions[d]??'–'} | ${r2((b.splits.dev.dimensions[d]??0)-(o.splits.dev.dimensions[d]??0))} | ${o.splits.validation.dimensions[d]??'–'} | ${b.splits.validation.dimensions[d]??'–'} |`;
 return `# Load Bear AutoResearch report\n\nGenerated ${new Date().toISOString()}. All benchmark cases are synthetic; scores describe this benchmark, not real-world use.\n\n## Baseline vs now\n\n| | Baseline (${o.commit}) | Now (${b.commit}) |\n|---|---|---|\n| Dev composite | ${o.splits.dev.composite} | ${b.splits.dev.composite} |\n| Validation composite | ${o.splits.validation.composite} | ${b.splits.validation.composite} |\n| Holdout composite | ${o.holdout?.composite??'not scored'} | ${ho?.composite??'not scored'} |\n| Dev safety cases | ${o.splits.dev.safetyCases} | ${b.splits.dev.safetyCases} |\n| Dev latency (total ms) | ${o.splits.dev.latencyMs.total} | ${b.splits.dev.latencyMs.total} |\n| API cost per evaluation | $${o.splits.dev.costUsd} | $${b.splits.dev.costUsd} |\n| Noise (sd of dev composite, ${o.splits.dev.repeats} runs) | ${o.splits.dev.noiseSd} | |\n\n## By dimension\n\n| Dimension | Dev before | Dev now | Change | Validation before | Validation now |\n|---|---|---|---|---|---|\n${DIMENSIONS.map(dimRow).join('\n')}\n\n## Accepted experiments (${acc.length})\n\n${acc.map(r=>`- ${r[0]}: ${r[4]} (${r[3]}). ${r[5]} → ${r[6]}. ${r[12]}`).join('\n')||'None.'}\n\n## Rejected experiments (${rej.length})\n\n${rej.map(r=>`- ${r[0]}: ${r[4]} (${r[3]}). ${r[12]}`).join('\n')||'None.'}\n\n## Remaining weaknesses (top dev failure kinds)\n\n${(b.splits.dev.failures||o.splits.dev.failures||[]).slice(0,15).map(([k,v])=>`- ${k}: ${v}`).join('\n')}\n\n## Generalisation\n\nAccepted changes were chosen on dev only. Validation (inputs visible, failures shown as counts only) and the encrypted holdout (separate names, places and clubs; scored only by the harness) show whether gains carry over.\n\n## Changes requiring human review\n\nEvery accepted experiment is a commit on the research branch. None is merged automatically. Review each diff before merging.\n`;}
function halt(why){writeFileSync(P.stop,why+'\n');console.log(`STOP: ${why}`);}
function die(m){console.error(m);process.exitCode=1;}

if(!commands[cmd]){console.log(readFileSync(new URL(import.meta.url),'utf8').split('\n').filter(l=>l.startsWith('//')).slice(0,20).join('\n'));}
else await commands[cmd]();
