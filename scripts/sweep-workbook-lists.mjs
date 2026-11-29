// Every list type in the architecture workbook (1,060 rows, 2,129 example members), dropped into Drop Bear the ways a
// parent says them: the items ("milk, bread"), the list with its items ("Weekly groceries: milk, bread") and the list's
// name alone ("Weekly groceries"). Each must end up IN A LIST (hers or a new one), never as loose things filed by
// guesswork into a how/when list such as Night Time.   node scripts/sweep-workbook-lists.mjs [--fail-under 100]
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload,saveLists,openTasks} from '../lib/bear/board/service.ts';
import {agentIntake} from '../lib/bear/agent/service.ts';

const tasks=JSON.parse(readFileSync(new URL('../tests/fixtures/agent/task-map.json',import.meta.url)));
const members=JSON.parse(readFileSync(new URL('../tests/fixtures/agent/member-map.json',import.meta.url)));
const by={};for(const m of members)(by[m.parentId]=by[m.parentId]||[]).push(m.title);
const ONBOARD=[{id:'night',title:'Night Time',icon:'🌙'},{id:'calls',title:'Phone Calls',icon:'📞'},{id:'time',title:'When I Have Time',icon:'✨'}];
const HOW_WHEN=new Set(['night','calls','time']);
const NOW=new Date('2026-11-30T09:00:00+11:00');
const norm=s=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
async function person(){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Sarah',onboardingComplete:true});await saveLists(s,{lists:ONBOARD.map(l=>({...l}))});return s;}
async function drop(s,text){const ag=await agentIntake(s,text,{via:'text'},NOW);if(ag)return;await unload(s,null,{text,via:'text'},NOW);}
async function check(text,items){
 const s=await person();await drop(s,text);
 const p=await ensureProfile(s);const open=await openTasks(s);const lists=p.lists||[];
 const made=lists.filter(l=>!HOW_WHEN.has(l.id));
 const inList=t=>t.listId&&!HOW_WHEN.has(t.listId);
 const loose=open.filter(t=>!inList(t)).map(t=>t.title);
 // Every item said is in a real list (not loose, not in a how/when list); a name alone starts (or is) a list.
 const ok=items.length?items.every(i=>open.some(t=>inList(t)&&norm(t.title).includes(norm(i).split(' ').slice(-1)[0])))&&loose.length===0:made.length>=1&&loose.length===0;
 return {ok,lists:made.map(l=>l.title),loose};
}
const variants={items:r=>[by[r.id].join(', '),by[r.id]],named:r=>[`${r.title}: ${by[r.id].join(', ')}`,by[r.id]],title:r=>[r.title,[]]};
const result={};const fails={};
for(const [v,f] of Object.entries(variants)){result[v]=0;fails[v]=[];
 for(const r of tasks){const [text,items]=f(r);const c=await check(text,items);if(c.ok)result[v]++;else fails[v].push({id:r.id,text,lists:c.lists,loose:c.loose});}}
const n=tasks.length;const lines=Object.entries(result).map(([v,k])=>`${v.padEnd(6)} ${k}/${n} (${(k/n*100).toFixed(1)}%)`);
console.log(lines.join('\n'));for(const [v,f] of Object.entries(fails))for(const x of f.slice(0,6))console.log(`  ✗ ${v}: “${x.text}” → lists [${x.lists.join(', ')}] loose [${x.loose.join(' | ')}]`);
mkdirSync(new URL('../evaluation/replays/',import.meta.url),{recursive:true});
writeFileSync(new URL('../evaluation/replays/workbook-lists.json',import.meta.url),JSON.stringify({n,result,fails},null,1)+'\n');
const floor=Number(process.argv[process.argv.indexOf('--fail-under')+1]||0);
if(process.argv.includes('--fail-under')&&Object.values(result).some(k=>k/n*100<floor))process.exit(1);
