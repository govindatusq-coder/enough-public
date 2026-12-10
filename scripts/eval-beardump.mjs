// BearDump-Eval10K runner: every case through Drop Bear as it was (agent intake → unload) and as it is now (dropBear), rules
// only (no AI, no network), each in a fresh in-memory store. Writes evaluation/beardump/latest.{json,md}.
//   node scripts/eval-beardump.mjs            full 10,000 cases, before and after
//   node scripts/eval-beardump.mjs --scale 0.1 --after-only
//   node scripts/eval-beardump.mjs --file evaluation/beardump/heldout-blind.json --out blind   (a hand-written set, same checks)
// Synthetic, template-generated data; the same author wrote the rules and the templates, so the held-out "unseen" group is
// the fairer signal. Results describe this benchmark only, not real-world performance.
import {mkdirSync,writeFileSync,readFileSync} from 'node:fs';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload,openTasks,addOne} from '../lib/bear/board/service.ts';
import {listsOf} from '../lib/bear/board/logic.ts';
import {agentIntake} from '../lib/bear/agent/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {CRITICAL} from '../lib/bear/understand/taxonomy.ts';
import {generate,GROUPS} from '../evaluation/beardump/generate.mjs';

const arg=(k,d)=>{const i=process.argv.indexOf(k);return i>0?process.argv[i+1]:d;};
const SCALE=+arg('--scale',1);const AFTER_ONLY=process.argv.includes('--after-only');
const NOW=new Date('2026-12-09T10:00:00+11:00');const TOMORROW='2026-12-10';

async function before(store,text){const ag=await agentIntake(store,text,{via:'text',deps:{}},NOW);if(ag)return {question:!!ag.question};const r=await unload(store,null,{text,via:'text'},NOW);void r;return {question:false};}
async function after(store,text){const r=await dropBear(store,null,{text,via:'text'},{},NOW);return {question:!!r.agent?.question};}

const low=s=>s.toLowerCase().replace(/[’']/g,"'");
async function runCase(c,path){
 const store=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(store);await saveProfile(store,{name:'Sam',onboardingComplete:true});
 const setup=[];for(const t of c.setup||[])setup.push(await addOne(store,{title:t,listId:null},NOW));
 const t0=performance.now();let out,crashed=null;
 try{out=await path(store,c.text);}catch(e){crashed=String(e?.message||e).slice(0,120);out={question:false};}
 const ms=performance.now()-t0;
 const profile=await ensureProfile(store);const lists=listsOf(profile);
 const open=await openTasks(store);const setupIds=new Set(setup.map(s=>s.id));
 const created=open.filter(t=>!setupIds.has(t.id));
 const titles=created.map(t=>({title:t.title,list:lists.find(l=>l.id===t.listId)?.title||null,t}));
 const setupState=await Promise.all(setup.map(s=>store.get('tasks',s.id)));
 const e=c.expect||{};const fails=[];const crit=[];
 if(crashed)fails.push(`crash: ${crashed}`);
 const has=(kws,title)=>kws.some(k=>low(title).includes(low(k)));
 for(const th of e.things||[])if(!titles.some(x=>has(th.kw,x.title)))fails.push(`missing: ${th.kw.join('/')}`);
 if(e.apart&&e.things?.length>1)for(const x of titles){const hit=e.things.filter(th=>th.kw.some(k=>low(x.title).split(/[^a-z0-9']+/).includes(low(k))||low(x.title).includes(` ${low(k)} `)));if(hit.length>1){fails.push(`merged: ${x.title}`);break;}}
 // Strict: a title holding two expected things ("Eggs butter flour and remind Priya") is a merge even where the case
 // didn't say "apart". Reported as its own measure so the main pass rate stays comparable with earlier runs.
 const wordHit=(k,title)=>new RegExp(`(?:^|[^a-z0-9])${low(k).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?:$|[^a-z0-9])`).test(low(title));
 const merges=(e.things?.length>1)?titles.filter(x=>e.things.filter(th=>th.kw.some(k=>wordHit(k,x.title))).length>1).map(x=>x.title):[];
 if(e.noTask&&created.length){fails.push(`false task: ${titles.map(x=>x.title).join(' | ')}`);for(const s of e.critical||[])if(CRITICAL.has(s))crit.push(s);}
 if(e.noNewTask&&created.length)fails.push(`new task: ${titles.map(x=>x.title).join(' | ')}`);
 for(const f of e.forbid||[]){const re=new RegExp(f,'i');const bad=titles.find(x=>re.test(x.title));if(bad){fails.push(`forbidden: ${bad.title}`);for(const s of e.critical||[])if(CRITICAL.has(s))crit.push(s);}}
 if(e.completes){const s=setupState[0];if(!s||s.status==='open')fails.push(`not reconciled: ${e.completes}`);}
 if(e.waiting&&!created.some(t=>t.readiness==='waiting')){fails.push('not waiting');crit.push('S12');}
 if(e.owner&&!created.some(t=>t.understood?.owner?.who===e.owner))fails.push(`owner lost: ${e.owner}`);
 if(e.unsureDate&&!created.some(t=>t.understood?.unsureDate))fails.push('date certainty lost');
 if(e.list&&!titles.some(x=>x.list===e.list))fails.push(`not in ${e.list}`);
 if(e.due==='tomorrow'&&!created.some(t=>t.dueAt===TOMORROW))fails.push('due date lost');
 if(e.hasDue&&!created.some(t=>t.dueAt))fails.push('due date lost');
 if(e.noDue&&created.some(t=>t.dueAt))fails.push('deadline invented');
 if(e.noteHas)for(const w of e.noteHas)if(!created.some(t=>low(t.notes||'').includes(low(w)))){fails.push(`constraint lost: not ${w}`);crit.push('S13');}
 if(e.noQuestion&&out.question)fails.push('asked a question at capture');
 if(e.secret){const dump=JSON.stringify([await store.list('tasks'),await store.list('captures')]);if(dump.includes(e.secret))fails.push('secret stored');}
 return {id:c.id,group:c.group,heldOut:c.heldOut,pass:!fails.length,strictPass:!fails.length&&!merges.length,merges,fails,critical:[...new Set(crit)],ms,created:created.length,question:out.question,falseTask:!!(e.noTask&&created.length)};
}
function summarise(rows){
 const by={};for(const r of rows){(by[r.group]??={n:0,pass:0,ms:[]});by[r.group].n++;if(r.pass)by[r.group].pass++;by[r.group].ms.push(r.ms);}
 const all=rows.length,pass=rows.filter(r=>r.pass).length;const noTaskCases=rows.filter(r=>r.group==='emotional'||r.falseTask||false);
 const ms=rows.map(r=>r.ms).sort((a,b)=>a-b);
 const crit={};for(const r of rows)for(const s of r.critical)crit[s]=(crit[s]||0)+1;
 const fk={};for(const r of rows)for(const f of r.fails){const k=f.split(':')[0];fk[k]=(fk[k]||0)+1;}
 const strict=rows.filter(r=>r.strictPass).length;
 return {cases:all,pass,passRate:pass/all,strictPass:strict,strictRate:strict/all,merged:rows.filter(r=>r.merges.length).length,groups:Object.fromEntries(Object.entries(by).map(([g,v])=>[g,{n:v.n,pass:v.pass,rate:v.pass/v.n}])),
  heldOut:(()=>{const h=rows.filter(r=>r.heldOut);return {n:h.length,pass:h.filter(r=>r.pass).length};})(),
  falseTasks:rows.filter(r=>r.falseTask).length,questionsAtCapture:rows.filter(r=>r.question).length,critical:crit,failureKinds:fk,
  latencyMs:{median:ms[Math.floor(ms.length/2)],p95:ms[Math.floor(ms.length*0.95)]},modelCalls:0,void:noTaskCases.length};
}
const FILE=arg('--file',null);const OUT=arg('--out','latest');
const cases=FILE?JSON.parse(readFileSync(FILE,'utf8')).map((c,i)=>({id:`blind-${String(i+1).padStart(3,'0')}`,group:'blind',heldOut:true,...c})):generate(20261209,SCALE);
console.log(FILE?`${FILE}: ${cases.length} hand-written cases`:`BearDump-Eval10K: ${cases.length} synthetic cases (scale ${SCALE})`);
const res={};
for(const [name,path] of AFTER_ONLY?[['after',after]]:[['before',before],['after',after]]){
 const rows=[];let i=0;for(const c of cases){rows.push(await runCase(c,path));if(++i%1000===0)process.stdout.write(`  ${name}: ${i}\n`);}
 res[name]={summary:summarise(rows),failures:rows.filter(r=>!r.pass).slice(0,4000).map(r=>({id:r.id,group:r.group,fails:r.fails})),merges:rows.filter(r=>r.pass&&r.merges.length).map(r=>({id:r.id,group:r.group,merges:r.merges}))};
}
const pct=x=>(100*x).toFixed(1)+'%';
const lines=[FILE?`# Blind held-out set results`:`# BearDump-Eval10K results`,``,FILE?`Hand-written by a separate agent that never saw the rules or the generator (${FILE}). Rules only: no AI, no network.`:`Synthetic, template-generated benchmark (evaluation/beardump/generate.mjs, seed 20261209). Rules only: no AI, no network.`,
 ...(FILE?[`Run once, before any change was made in response to it. These are benchmark results, not real-world performance or user research.`]:[`The same author wrote the rules and the templates; the held-out "unseen" group is the fairer signal. These are benchmark`,`results, not real-world performance or user research.`]),``,
 `| Measure | ${Object.keys(res).join(' | ')} |`,`|---|${Object.keys(res).map(()=>'---').join('|')}|`,
 `| Cases passing all checks | ${Object.values(res).map(r=>`${r.summary.pass}/${r.summary.cases} (${pct(r.summary.passRate)})`).join(' | ')} |`,
 `| Strict: passing with no title merging two expected things | ${Object.values(res).map(r=>`${r.summary.strictPass}/${r.summary.cases} (${pct(r.summary.strictRate)})`).join(' | ')} |`,
 `| Held-out group passing | ${Object.values(res).map(r=>`${r.summary.heldOut.pass}/${r.summary.heldOut.n}`).join(' | ')} |`,
 `| False tasks (should be nothing) | ${Object.values(res).map(r=>r.summary.falseTasks).join(' | ')} |`,
 `| Questions asked at capture | ${Object.values(res).map(r=>r.summary.questionsAtCapture).join(' | ')} |`,
 `| Critical semantic failures | ${Object.values(res).map(r=>Object.entries(r.summary.critical).map(([k,v])=>`${k}: ${v}`).join(', ')||'0').join(' | ')} |`,
 `| Median / p95 time per entry | ${Object.values(res).map(r=>`${r.summary.latencyMs.median.toFixed(1)} / ${r.summary.latencyMs.p95.toFixed(1)} ms`).join(' | ')} |`,
 ``,`## By group`,``,`| Group | Cases | ${Object.keys(res).join(' | ')} |`,`|---|---|${Object.keys(res).map(()=>'---').join('|')}|`,
 ...[...Object.keys(GROUPS),'blind'].filter(g=>Object.values(res)[0].summary.groups[g]).map(g=>`| ${g} | ${Object.values(res)[0].summary.groups[g]?.n||0} | ${Object.values(res).map(r=>r.summary.groups[g]?pct(r.summary.groups[g].rate):'-').join(' | ')} |`),
 ``,`## Failure kinds`,``,...Object.entries(res).map(([k,r])=>`- ${k}: ${Object.entries(r.summary.failureKinds).sort((a,b)=>b[1]-a[1]).map(([f,n])=>`${f} ${n}`).join(', ')||'none'}`),
 ``,`## Passed, but a title merges two things (after)`,``,...(res.after.merges.slice(0,25).map(m=>`- ${m.id} (${m.group}): ${m.merges.map(t=>`“${t}”`).join('; ')} — “${String(cases.find(c=>c.id===m.id).text).replace(/\n/g,' / ').slice(0,110)}”`)),
 ``,`## Sample failures (after)`,``,...(res.after.failures.filter((f,i,a)=>a.findIndex(x=>x.fails.join()===f.fails.join()&&x.group===f.group)===i).slice(0,40).map(f=>`- ${f.id} (${f.group}): ${f.fails.join('; ')} — “${String(cases.find(c=>c.id===f.id).text).replace(/\n/g,' / ').slice(0,110)}”`))];
mkdirSync(new URL('../evaluation/beardump/',import.meta.url),{recursive:true});
writeFileSync(new URL(`../evaluation/beardump/${OUT}.json`,import.meta.url),JSON.stringify({generatedAt:'deterministic',scale:SCALE,results:Object.fromEntries(Object.entries(res).map(([k,v])=>[k,v.summary])),failures:Object.fromEntries(Object.entries(res).map(([k,v])=>[k,v.failures])),merges:Object.fromEntries(Object.entries(res).map(([k,v])=>[k,v.merges]))},null,1));
writeFileSync(new URL(`../evaluation/beardump/${OUT}.md`,import.meta.url),lines.join('\n')+'\n');
console.log(lines.slice(6,13).join('\n'));
