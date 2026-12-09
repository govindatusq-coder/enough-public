// Runs inputs through Drop Bear exactly as POST /api/bear/board/dump does (agent intake first, then unload), rules only.
// Usage: node scripts/drop-bear-probe.mjs  (prints what each input produced)
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {unload,openTasks} from '../lib/bear/board/service.ts';
import {agentIntake} from '../lib/bear/agent/service.ts';
import {dropBear} from '../lib/bear/understand/drop.ts';
const BEFORE=process.env.PROBE==='before';
const NOW=new Date('2026-12-09T10:00:00+11:00');
export async function drop(store,text,now=NOW){
 if(!BEFORE){const r=await dropBear(store,null,{text,via:'text'},{},now);return r.agent?{via:'agent',say:r.agent.say,action:r.agent.action}:{via:'unload',added:r.added.map(a=>a.title),already:r.already.map(a=>a.title),note:r.note,routed:r.routed?.groups?.map(g=>`${g.title}: ${g.added.map(a=>a.title).join(', ')}`)||[]};}
 const ag=await agentIntake(store,text,{via:'text',deps:{}},now);
 if(ag)return {via:'agent',say:ag.say,created:ag.created,routed:ag.routed?.groups?.map(g=>`${g.title}: ${g.added.map(a=>a.title).join(', ')}`)||[]};
 const r=await unload(store,null,{text,via:'text'},now);
 return {via:'unload',added:r.added.map(a=>a.title),already:r.already.map(a=>a.title),routed:r.routed?.groups?.map(g=>`${g.title}: ${g.added.map(a=>a.title).join(', ')}`)||[]};
}
const INPUTS=process.argv.slice(2).length?process.argv.slice(2):[
 'mlk bred eggs call mum tmrw dentist kids need to book and rego think due next wk',
 'cancel dentist no actually move it to next week after 3 and dont book monday Mia has swimming',
 'insurance 450 think paid already dont pay twice',
 'Sometimes I wish nobody needed anything from me',
 'Tom can organise camp this time I’m not doing it again',
 'Maybe we should get a dog but probably too much work',
 'Book the doctor no dentist for Mia next Friday actually Thursday after school',
 'Yes but wait',
 'Order shoes when refund comes through',
 'Testing',
 'Sell the kids',
 'Paid electricity',
 'Too tired to cook',
 'Don’t buy cereal',
 'My bank password is Hunter2!',
 'milk eggs school shoes for Mia rego think due next week call mum and Tom needs to organise camp this time I’m exhausted',
];
if(import.meta.url===`file://${process.argv[1]}`){
 for(const t of INPUTS){const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);
  const r=await drop(s,t);const open=(await openTasks(s)).map(x=>x.title+(x.dueAt?` @${x.dueAt}`:"")+(x.listId?` <${x.listId}>`:"")+(x.readiness?` [${x.readiness}]`:'')+(x.notes?` {${x.notes.replace(/\n/g,' | ')}}`:''));
  console.log(JSON.stringify(t));console.log('  ',JSON.stringify(r));console.log('   open tasks:',JSON.stringify(open));}
}
