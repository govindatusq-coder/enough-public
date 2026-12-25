// Research for every entry: Bear sends what it knows (never names or a street address), the model decides whether a search
// helps, and only answers backed by pages the search really returned are kept and shown. Nothing otherwise.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {detailView,giveToBear} from '../lib/bear/rre/service.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {updateTask} from '../lib/bear/services/task-edit.ts';
import {researchPending,needsResearch} from '../lib/bear/research/service.ts';
import {knownFor,readResearch,redact,researchQuestion,worthResearching,RESEARCH_PER_DAY} from '../lib/bear/research/model.ts';

const PAGE={title:'Passport renewal – Australian Passport Office',url:'https://www.passports.gov.au/renew'};
function agent(reply){const asked=[];const fn=async(system,question,near)=>{asked.push({system,question,near});return typeof reply==='function'?reply(question):reply;};fn.asked=asked;return fn;}
const found={text:JSON.stringify({helpful:true,answer:'Renew online with the Australian Passport Office; it takes about 6 weeks.',steps:['Start the renewal at passports.gov.au'],sourceUrls:[PAGE.url],date:null,dateWhat:null}),returned:[PAGE],usage:{inputTokens:1,outputTokens:1},searches:1,model:'m'};
const nothing={text:JSON.stringify({helpful:false,answer:'',steps:[],sourceUrls:[],date:null,dateWhat:null}),returned:[],usage:{inputTokens:1,outputTokens:1},searches:0,model:'m'};
async function family(s){const p=await ensureProfile(s);await s.update('profiles',p.id,{name:'Sarah Jones',family:[{name:'Mia',relation:'child',age:9,yearLevel:'Year 4',school:'Mackay North State School',allergies:null,notes:null}],formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});}

test('reading the answer: only real pages count',()=>{
 const r=readResearch(found.text,found.returned,'2026-12-09');assert.equal(r.links[0].url,PAGE.url);assert.equal(r.steps.length,1);
 // A link the search never returned is a made-up source: nothing is kept.
 assert.equal(readResearch(found.text,[],'2026-12-09'),null);
 assert.equal(readResearch(nothing.text,[],'2026-12-09'),null);
 assert.equal(readResearch('not json',[PAGE],'2026-12-09'),null);
 const past=JSON.stringify({helpful:true,answer:'x',steps:[],sourceUrls:[PAGE.url],date:'2020-01-01',dateWhat:'closing'});
 assert.equal(readResearch(past,[PAGE],'2026-12-09').date,null);
});

test('what goes to the search: what Bear knows, never names or a street address',()=>{
 const profile={name:'Sarah Jones',family:[{name:'Mia',relation:'child',age:9,yearLevel:'Year 4',school:'Mackay North State School'}],people:[{role:'partner',name:'Dan'}],formFacts:{address:'12 Smith St, North Mackay QLD 4740'},places:null};
 assert.equal(redact("Book Mia's dentist and ask Dan",profile),"Book my child (9)'s dentist and ask my partner");
 const k=knownFor({id:'1',title:'Sign Mia up for netball',notes:null,location:null,dueAt:null},profile,['Mia has netball trials with the Rebels on Saturday','Buy milk'],null);
 const q=researchQuestion(k);
 assert.match(q,/North Mackay QLD 4740/);assert.match(q,/aged 9 in Year 4 at Mackay North State School/);assert.match(q,/Rebels/);
 assert.doesNotMatch(q,/Mia|Dan|Sarah|Smith St|milk/);
 assert.ok(!worthResearching({title:'wifi password is fish123',status:'open',kind:'custom'}));
 assert.ok(!worthResearching({title:'Milk',status:'open',kind:'shopping'}));
 assert.ok(worthResearching({title:'Renew passport',status:'open',kind:'custom'}));
});

test('after a drop, each entry is researched; found answers replace the generic starter',async()=>{
 const s=await person();await family(s);
 await dropBear(s,null,{text:'Renew my passport and call Mum',via:'text'},{},NOW);
 const a=agent(q=>/passport/i.test(q)?found:nothing);
 const r=await researchPending(s,a,NOW);assert.equal(r.done,2);
 assert.ok(a.asked.every(x=>!/Sarah|Mia/.test(x.question)));assert.deepEqual(a.asked[0].near,{city:'North Mackay',region:'QLD'});
 const open=await openTasks(s);const pass=open.find(t=>/passport/i.test(t.title)),mum=open.find(t=>/Mum/.test(t.title));
 assert.equal(pass.research.state,'found');assert.equal(mum.research.state,'nothing');
 const d0=await detailView(s,pass.id,NOW);assert.equal(d0.found,null,'Bear’s AI is off and she hasn’t asked: nothing is offered');
 const [p0]=await s.list('profiles');await s.update('profiles',p0.id,{aiConsent:{on:true,at:NOW.toISOString()}});
 const d=await detailView(s,pass.id,NOW);assert.equal(d.found.links[0].url,PAGE.url);
 const g=await giveToBear(s,null,pass.id,NOW);assert.equal(g.prepared.title,'What Bear found');
 assert.ok(!g.prepared.lines.some(l=>/Have ready|Check first/.test(l)),'no generic checklist once Bear has found the real page');
 const dm=await detailView(s,mum.id,NOW);assert.equal(dm.found,null,'nothing found: nothing shown');
 // Done once: nothing is looked up again unless the job changes.
 assert.equal((await researchPending(s,a,NOW)).done,0);
 await updateTask(s,mum.id,{notes:'about Christmas lunch'});assert.ok(needsResearch(await s.get('tasks',mum.id),NOW));
});

test('a starter made before the research came back gives way to it',async()=>{
 const s=await person();await family(s);
 await dropBear(s,null,{text:'Fill in the passport renewal form',via:'text'},{},NOW);
 const t=(await openTasks(s))[0];await giveToBear(s,null,t.id,NOW);
 const before=(await s.get('tasks',t.id)).rre.execution.prepared;assert.equal(before??null,null,'no generic form checklist while research is pending');
 await researchPending(s,agent(found),NOW);
 const after=(await s.get('tasks',t.id)).rre.execution.prepared;assert.equal(after.title,'What Bear found');assert.equal(after.links[0].url,PAGE.url);
});

test('a daily allowance, and no research without the service',async()=>{
 const s=await person();await dropBear(s,null,{text:'Renew my passport',via:'text'},{},NOW);
 assert.equal((await researchPending(s,null,NOW)).done,0);
 for(let i=0;i<RESEARCH_PER_DAY;i++)await s.insert('ai_inferences',{id:crypto.randomUUID(),userId:s.userId,createdAt:NOW.toISOString(),updatedAt:NOW.toISOString(),captureId:null,service:'TaskResearch',provider:'anthropic',model:'',promptHash:'x',rawOutput:null,latencyMs:0,ok:true,error:null});
 const a=agent(found);assert.equal((await researchPending(s,a,NOW)).done,0);assert.equal(a.asked.length,0);
 assert.equal((await openTasks(s))[0].research.state,'limit');
});
