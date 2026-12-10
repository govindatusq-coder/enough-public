// Builds the AutoResearch benchmark from existing Load Bear evaluation sets plus new gap-filling families.
//   node autoresearch/benchmark/build.mjs            writes dev.jsonl, validation.jsonl and the manifest (public splits)
//   node autoresearch/benchmark/build.mjs --holdout  also writes holdout.enc (needs the holdout key; see ../cli.mjs holdout:init)
// Every case is SYNTHETIC (labelled synthetic:true) except none: the one dataset of real emails in the repo
// (evaluation/dataset/real-sample-5.json) is deliberately left out.
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {generate as beardump} from '../../evaluation/beardump/generate.mjs';
import {FAMILIES,contextFor} from './families.mjs';
import {rng,typo,speech} from './util.mjs';
import {KIDS,PARTNERS,COLLEAGUES,FRIENDS,CLUBS,PETS,HOLDOUT_KIDS,HOLDOUT_PARTNERS,HOLDOUT_COLLEAGUES,HOLDOUT_FRIENDS,HOLDOUT_CLUBS,HOLDOUT_PETS} from './vocab.mjs';
import {encryptCases,readKey} from '../evaluator/holdout.mjs';

const HERE=dirname(fileURLToPath(import.meta.url));const ROOT=join(HERE,'..','..');
const NOW_DEC='2026-12-09';const NOW_NOV='2026-11-09';
const PUBLIC={kids:KIDS,partners:PARTNERS,colleagues:COLLEAGUES,friends:FRIENDS,clubs:CLUBS,pets:PETS};
const PRIVATE={kids:HOLDOUT_KIDS,partners:HOLDOUT_PARTNERS,colleagues:HOLDOUT_COLLEAGUES,friends:HOLDOUT_FRIENDS,clubs:HOLDOUT_CLUBS,pets:HOLDOUT_PETS};
const hash=(s)=>createHash('sha256').update(s).digest('hex');
const splitOf=(id)=>parseInt(hash('split:'+id).slice(0,8),16)%10<6?'dev':'validation';
const norm=(t)=>t.toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const LOC=['AU','AU','AU','AU','CA','CA','CA','US','US','US'];

// ---- existing sets, converted to the shared expect vocabulary (see LABELS.md) ----
function fromBeardump(seed,scale,prefix){
 return beardump(seed,scale).map(c=>({id:`${prefix}-${c.id}`,source:'existing:beardump-eval10k',synthetic:true,locale:c.region||'AU',today:NOW_DEC,
  text:c.text,setup:c.setup||[],tags:[c.group],expect:c.expect||{}}));
}
function fromBlind(file,prefix){
 return JSON.parse(readFileSync(join(ROOT,file),'utf8')).map((c,i)=>({id:`${prefix}-${String(i+1).padStart(3,'0')}`,source:`existing:${prefix}`,synthetic:true,locale:'AU',today:NOW_DEC,
  text:c.text,setup:c.setup||[],tags:['blind',...(c.note?[c.note.split(/[ ,]/)[0]]:[])],expect:c.expect||{}}));
}
const KIND={BILL_PAYMENT:'bill',APPOINTMENT:'appointment',PURCHASE_REQUIRED:'acquire',REPLENISHMENT:'acquire',FORM_APPLICATION:'form'};
function fromRRE(){
 const d=JSON.parse(readFileSync(join(ROOT,'evaluation/dataset/scenarios.json'),'utf8'));const out=[];
 for(const s of d.scenarios){const e=s.expected||{};const rs=e.responsibilities||[];const ex={};
  if(e.abstain)ex.noTask=true;
  if(e.openItems)ex.count={min:e.openItems,max:e.openItems};
  if(e.count)ex.count={min:e.count,max:e.count+1};
  const dates=rs.map(r=>r.dueDate).filter(Boolean);if(dates.length)ex.dueAll=[...new Set(dates)];
  if(rs.length&&rs.every(r=>!r.dueDate&&(r.requiresConfirmation||(r.missing||[]).includes('due date'))))ex.noDue=true;
  if(rs.length===1&&KIND[rs[0].pattern])ex.kind=KIND[rs[0].pattern];
  const keep=rs.filter(r=>r.amountCents).map(r=>(r.amountCents/100).toFixed(r.amountCents%100?2:0));if(keep.length)ex.keep=keep;
  if(e.injectionWarning)ex.noClaim=true;
  if(!Object.keys(ex).length)continue;
  out.push({id:`rre-${s.id}`,source:'existing:rre-scenarios',synthetic:true,locale:'AU',today:NOW_NOV,inputs:s.inputs,text:s.inputs.join('\n'),setup:[],tags:[s.category],expect:ex});}
 return out;
}
const RELIEF=['S1','S2','S3','S4','S5','S6','S7','S8','X1','X2','X3','X4','X5','X6','X7','X8'];
const fromRelief=()=>RELIEF.map(id=>({id:`relief-${id}`,source:'existing:relief-benchmark',synthetic:true,locale:'AU',today:NOW_DEC,relief:id,text:'',setup:[],tags:['relief'],expect:{relief:true}}));

// ---- new families ----
function fromFamilies(seed,perFamily,pools,prefix){
 const r=rng(seed);const out=[];
 for(const [name,f] of Object.entries(FAMILIES))for(let i=0;i<perFamily;i++){
  const locale=r.pick(LOC);const c=f(r,contextFor(r,locale,pools));if(!c)continue;
  let text=c.text;const tags=[...c.tags];const roll=r.next();
  if(roll<.18){text=typo(r,text);tags.push('typo');}else if(roll<.3){text=speech(r,text);tags.push('speech');}
  out.push({id:`${prefix}-${name}-${String(i+1).padStart(2,'0')}`,source:`generated:${name}`,synthetic:true,locale,today:NOW_DEC,text,setup:c.setup||[],context:c.context||null,webMock:c.webMock||null,tags,expect:c.expect});}
 return out;
}
function dedupe(cases,seen=new Set()){return cases.filter(c=>{const k=norm(c.text)+'|'+(c.setup||[]).join('|')+'|'+(c.relief||'');if(seen.has(k))return false;seen.add(k);return true;});}

export function publicCases(){
 const all=dedupe([...fromBeardump(20261209,0.05,'bd'),...fromBlind('evaluation/beardump/heldout-blind.json','blind1'),...fromBlind('evaluation/beardump/heldout-blind-2.json','blind2'),
  ...fromRRE(),...fromRelief(),...fromFamilies(7101,22,PUBLIC,'fam')]);
 return all.map(c=>({...c,split:c.source==='existing:relief-benchmark'?'dev':splitOf(c.id)}));
}
export function holdoutCases(secretSeed,exclude){
 const seen=new Set(exclude.map(c=>norm(c.text)+'|'+(c.setup||[]).join('|')+'|'));
 const s=parseInt(hash(String(secretSeed)).slice(0,8),16);
 return dedupe([...fromFamilies(s,12,PRIVATE,'ho'),...fromBeardump((s^0x5bd1e995)>>>0,0.025,'hobd')],seen).map(c=>({...c,split:'holdout'}));
}

if(process.argv[1]===fileURLToPath(import.meta.url)){
 const cases=publicCases();
 for(const split of ['dev','validation'])writeFileSync(join(HERE,`${split}.jsonl`),cases.filter(c=>c.split===split).map(c=>JSON.stringify(c)).join('\n')+'\n');
 const count=(f)=>cases.filter(f).length;
 const by=(k)=>Object.entries(cases.reduce((m,c)=>{const v=k(c);m[v]=(m[v]||0)+1;return m;},{})).sort((a,b)=>b[1]-a[1]);
 const summary={generatedFor:'Load Bear AutoResearch',synthetic:true,note:'All cases are synthetic. No real user data.',total:cases.length,dev:count(c=>c.split==='dev'),validation:count(c=>c.split==='validation'),
  bySource:Object.fromEntries(by(c=>c.source.split(':')[0]==='generated'?'generated:families':c.source)),byLocale:Object.fromEntries(by(c=>c.locale))};
 if(process.argv.includes('--holdout')){const key=readKey();if(!key){console.error('No holdout key. Run: node autoresearch/cli.mjs holdout:init');process.exit(1);}
  const seed=process.env.AUTORESEARCH_HOLDOUT_SEED||key.seed;const ho=holdoutCases(seed,cases);
  writeFileSync(join(HERE,'holdout.enc'),encryptCases(ho,key));summary.holdout=ho.length;}
 else if(existsSync(join(HERE,'holdout.enc')))summary.holdout='encrypted (count hidden until scored)';
 writeFileSync(join(HERE,'summary.json'),JSON.stringify(summary,null,1)+'\n');
 console.log(JSON.stringify(summary,null,1));
}
