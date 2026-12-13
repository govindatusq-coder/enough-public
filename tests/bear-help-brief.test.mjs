// "Bear, help me with this": a few questions first, then real work built only from the answers. An email written from what the
// person said (AI when it's on, plainly otherwise; never placeholders), a week of their own dinners and the shopping for them
// added to Grocery shopping, specials only from the supermarket's own site, and an honest line when Bear couldn't look.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {unload} from '../lib/bear/board/service.ts';
import {answerBrief} from '../lib/bear/rre/service.ts';
import {briefFor,missing} from '../lib/bear/rre/brief.ts';
import {plainEmail,specials,weekOf} from '../lib/bear/rre/brief-work.ts';
import {realWork} from '../lib/bear/rre/plan.ts';

const NOW=new Date('2026-12-13T10:00:00+10:00');
async function user(){const s=new MemoryBackend().for(globalThis.crypto.randomUUID());await ensureProfile(s);await saveProfile(s,{name:'Alex Smith',onboardingComplete:true});return s;}
async function job(s,text){const r=await unload(s,null,{text,via:'text'},NOW);const a=r.added[0]||r.routed?.groups?.[0]?.added?.[0];assert.ok(a,text);return a;}
const fake=(output,seen=[])=>({name:'fake',model:'m',supportsVision:false,async extract(i){seen.push(i);return {output:typeof output==='function'?output(i):output,raw:null,provider:'fake',model:'m',latencyMs:1};}});
const finding=(url,answer='Beef mince $9/kg (save $3)')=>async()=>({finding:{answer,subject:'specials',date:null,sources:[{title:'On special',url}]},usage:null,searches:1,model:'r'});

test('an email job asks what it’s about, earlier correspondence, what’s needed back, and the address',()=>{
 const b=briefFor({title:'Email Rajib about the health regulation matters'});
 assert.equal(b.kind,'email');assert.equal(b.person,'Rajib');assert.equal(b.topic,'the health regulation matters');
 assert.deepEqual(b.questions.map(q=>q.id),['topic','history','ask','to']);
 assert.match(b.questions[0].text,/health regulation matters/);assert.ok(b.questions[1].optional&&b.questions[3].optional);
 assert.deepEqual(missing(b,{}),['topic','ask']);assert.deepEqual(missing(b,{topic:'x',ask:'A reply or answer'}),[]);
});
test('a dinner plan asks for five dinners, how many, anything to avoid and whether to check specials',()=>{
 const b=briefFor({title:'Plan this week’s dinners'});assert.equal(b.kind,'meals');
 assert.deepEqual(b.questions.map(q=>q.id),['dinners','people','avoid','specials']);
 assert.ok(b.questions[3].options.includes('Coles')&&b.questions[3].options.includes('No thanks'));
 assert.deepEqual(missing(b,{dinners:['','  '],people:'4',specials:'No thanks'}),['dinners']);
 assert.equal(briefFor({title:'Grocery shopping',routineStarter:'restock'}).kind,'groceries');
 assert.equal(briefFor({title:'Fix the back gate'}).kind,'general');
 assert.equal(briefFor({title:'email the school'}).kind,'general','not a person’s name: no email questions');
});
test('without AI the email is written plainly from the answers: no placeholders, signed with the first name',()=>{
 const b=briefFor({title:'Email Rajib about the health regulation matters'});
 const e=plainEmail(b,{topic:'the new food handling rules start in March and we need a certificate',ask:'A meeting or call',to:'rajib@example.com'},'Alex');
 assert.equal(e.to,'rajib@example.com');assert.equal(e.subject,'Health regulation matters');
 assert.match(e.body,/^Hi Rajib,/);assert.match(e.body,/The new food handling rules start in March/);assert.match(e.body,/find a time to talk/);assert.match(e.body,/Alex$/);
 assert.doesNotMatch(e.body,/\[[^\]]+\]/);
 assert.equal(plainEmail(b,{topic:'x',ask:'A reply or answer',to:'not an address'},'Alex').to,'');
});
test('answering the email questions: Bear writes the email and it’s honestly ready to check',async()=>{
 const s=await user();const t=await job(s,'Email Rajib about the health regulation matters');
 await assert.rejects(answerBrief(s,null,null,t.id,{answers:{topic:''}},NOW),/more answers/);
 const d=await answerBrief(s,null,null,t.id,{answers:{topic:'Which permits we need before the March inspection',history:'',ask:'A reply or answer',to:''}},NOW);
 assert.equal(d.prepared.kind,'draft');assert.equal(d.prepared.title,'An email to Rajib');assert.match(d.prepared.draft.body,/March inspection/);
 assert.ok(realWork(d.prepared));assert.equal(d.status,'awaiting_approval');assert.ok(d.briefAnswered);
 assert.match(d.prepared.note,/AI is off/);
});
test('with AI: the email uses the earlier correspondence; a draft with [placeholders] is never kept',async()=>{
 const s=await user();const t=await job(s,'Email Rajib about the health regulation matters');const seen=[];
 const d=await answerBrief(s,fake({subject:'Food safety certificate',body:'Hi Rajib,\n\nThanks for your note about the certificate. Could you confirm which form we need?\n\nAlex'},seen),null,t.id,{answers:{topic:'Certificate',history:'From Rajib: you need a food safety supervisor certificate.',ask:'A reply or answer'}},NOW);
 assert.match(seen[0].text,/food safety supervisor certificate/);assert.match(seen[0].system,/never use placeholders/);assert.equal(seen[0].meter,'BriefEmail');
 assert.equal(d.prepared.draft.subject,'Food safety certificate');assert.doesNotMatch(d.prepared.note,/AI is off/);
 const s2=await user();const t2=await job(s2,'Email Rajib about the health regulation matters');
 const d2=await answerBrief(s2,fake({subject:'Hi',body:'Hi Rajib, see you on [date].'}),null,t2.id,{answers:{topic:'Certificate',ask:'A reply or answer'}},NOW);
 assert.doesNotMatch(d2.prepared.draft.body,/\[date\]/);assert.ok(realWork(d2.prepared));
});
test('dinners: the week from her five, the shopping added to Grocery shopping, specials only from the store’s own site',async()=>{
 const s=await user();const g=await job(s,'Do the grocery shopping');const t=await job(s,'Plan this week’s dinners');
 const ai=fake(i=>({meals:i.text.split('\n').map(l=>({dinner:l.replace(/^\d+\.\s*/,''),ingredients:l.includes('Spag')?['500 g beef mince','Spaghetti','Pasta sauce']:['1 kg chicken thighs','Rice','500 g beef mince']}))}));
 const d=await answerBrief(s,ai,finding('https://www.coles.com.au/on-special/meat'),t.id,{answers:{dinners:['Spag bol','Chicken curry','Tacos','',''],people:'4',avoid:'',specials:'Coles'}},NOW);
 assert.equal(d.prepared.kind,'shopping');assert.ok(d.prepared.lines.includes('Monday: Spag bol'));assert.ok(d.prepared.lines.includes('Wednesday: Tacos'));
 const buy=d.prepared.lines.find(l=>l.startsWith('To buy'));assert.equal((buy.match(/beef mince/g)||[]).length,1,'deduped');
 assert.ok(d.prepared.lines.some(l=>/^Coles specials this week \(from coles\.com\.au.*check before you shop/.test(l)));
 assert.ok(d.prepared.links.some(l=>l.url.startsWith('https://www.coles.com.au/')));
 assert.ok(d.prepared.lines.some(l=>/^Added \d+ things to “Do the grocery shopping”/.test(l)));
 const gt=await s.get('tasks',g.id);assert.ok(gt.items.some(i=>i.name==='Spaghetti'));assert.equal(d.status,'awaiting_approval');
});
test('specials from anywhere but the store’s own site are never shown; Bear says it couldn’t check and links the store',async()=>{
 const r=await specials(finding('https://some-blog.example/coles-deals'),'Coles',['Milk'],'2026-12-13');
 assert.equal(r.looked,false);assert.match(r.lines[0],/couldn’t check Coles’s specials/);assert.equal(r.links[0].url,'https://www.coles.com.au/on-special');
 const none=await specials(null,'Woolworths',['Milk'],'2026-12-13');assert.match(none.lines[0],/couldn’t check/);assert.match(none.links[0].url,/woolworths\.com\.au/);
 assert.equal((await specials(null,'No thanks',['Milk'],'2026-12-13')).lines.length,0);
 assert.deepEqual(weekOf(['A','B']).map(w=>w.dinner),['A','B','Your pick, or leftovers','Your pick, or leftovers','Your pick, or leftovers','Leftovers or a night off','Your pick, or leftovers']);
});
test('dinners without AI: Bear says plainly it couldn’t list the ingredients, and adds nothing',async()=>{
 const s=await user();const t=await job(s,'Plan this week’s dinners');
 const d=await answerBrief(s,null,null,t.id,{answers:{dinners:['Spag bol','Curry','Tacos','Fish','Stir fry'],people:'2',specials:'No thanks'}},NOW);
 assert.ok(d.prepared.lines.includes('Friday: Stir fry'));assert.ok(d.prepared.lines.some(l=>/couldn’t list the ingredients/.test(l)));
 assert.ok(!d.prepared.lines.some(l=>/^Added/.test(l)));assert.equal(d.prepared.links.length,0);
});
test('groceries: what she buys most weeks becomes the list on that job',async()=>{
 const s=await user();const t=await job(s,'Do the grocery shopping');
 const d=await answerBrief(s,null,null,t.id,{answers:{staples:'milk, bread\neggs; bananas',specials:'No thanks'}},NOW);
 assert.ok(d.prepared.lines[0].startsWith('To buy (4): milk, bread, eggs, bananas'));
 assert.deepEqual((await s.get('tasks',t.id)).items.map(i=>i.name),['milk','bread','eggs','bananas']);
});
test('anything else: the answers go on the job’s notes and Bear does its usual part',async()=>{
 const s=await user();const t=await job(s,'Fix the back gate');
 await answerBrief(s,null,null,t.id,{answers:{done:'Gate latches properly',know:'Hinge is rusted'}},NOW);
 const x=await s.get('tasks',t.id);assert.match(x.notes,/Done when: Gate latches properly/);assert.match(x.notes,/Good to know: Hinge is rusted/);assert.equal(x.helpBrief.kind,'general');
});
