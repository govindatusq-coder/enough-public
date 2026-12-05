// Lighten Load's Need a Break: one idea that fits the time, shaped by her PINS interests and her "Sounds good"s, never a
// chore; "Another idea" is really different; no interests saved still works.
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {BREAKS,chooseBreak,suggestBreak,likeBreak} from '../lib/bear/services/moment-break.ts';
import {momentSystemPrompt} from '../lib/bear/services/moment-chat.ts';
const NOW=new Date('2026-11-22T10:00:00+11:00');
const backend=new MemoryBackend();let n=0;
async function mum(pins){const s=backend.for(`f0f0f0f0-0000-4000-8000-${String(++n).padStart(12,'0')}`);const p=await ensureProfile(s);if(pins)await s.update('profiles',p.id,{pins:{...p.pins,...pins}});await saveProfile(s,{name:'Sarah',areas:['family'],onboardingComplete:true});return s;}

test('every break fits the time it is offered for, and none is a chore, an email or an errand',()=>{
 for(const m of [2,5,10,20])for(let i=0;i<20;i++){const b=chooseBreak(m,[],{},[],[],new Date(NOW.getTime()+i*86400000));assert.ok(b&&b.minutes<=m,`${m}: ${b?.id}`);}
 for(const b of BREAKS)assert.ok(!/\b(email|inbox|laundry|wash(ing)? up|dishes|clean|tidy|errand|shop|bills?|chores?|work on|reply|organis)/i.test(b.title+' '+b.line),b.id);
 assert.equal(chooseBreak(1,[],{},[],[],NOW),null,'nothing fits one minute: no invented break');
});
test('her interests shape the idea; with none saved it still works',()=>{
 assert.equal(chooseBreak(10,['Movement'],{},[],[],NOW).interests.includes('Movement'),true);
 assert.equal(chooseBreak(10,['Friends'],{},[],[],NOW).interests.includes('Friends'),true);
 assert.ok(chooseBreak(10,[],{},[],[],NOW),'no PINS: still an idea');
});
test('"Another idea" never repeats and moves to a different kind of break',()=>{
 const first=chooseBreak(10,['Quiet'],{},[],[],NOW);const second=chooseBreak(10,['Quiet'],{},[],[first.id],NOW);
 assert.notEqual(second.id,first.id);assert.notEqual(second.kind,first.kind);
 const seen=[];let b;while((b=chooseBreak(2,[],{},[],seen,NOW)))seen.push(b.id);assert.equal(new Set(seen).size,BREAKS.filter(x=>x.minutes<=2).length,'every 2-minute idea once, then none');
});
test('"Sounds good" is the only thing Bear learns from, and it shows',async()=>{
 const s=await mum({interests:[]});const before=(await suggestBreak(s,{minutes:20,exclude:[]},NOW)).idea;
 await likeBreak(s,'hobby');await likeBreak(s,'hobby');await likeBreak(s,'not-a-real-idea');
 const p=await ensureProfile(s);assert.deepEqual(p.breakPrefs.liked,{hobby:2});
 const later=new Date(NOW.getTime()+2*86400000);assert.equal((await suggestBreak(s,{minutes:20,exclude:[]},later)).idea.id,'hobby');
 assert.ok(before);
});
test('Talk It Out: listen first, short, ask before doing, never turn distress into a task',()=>{
 const p=momentSystemPrompt({today:'2026-11-22',weekday:'Sunday',name:'Sarah',children:[]});
 for(const re of [/Listen before offering solutions/,/one or two short sentences/,/Want me to remember that\?/,/Never turn distress into a task/,/Nothing is saved until she approves it/])assert.match(p,re);
});

// ---------------------------------------------------------------- After "Sounds good": one question that makes it easier
import {answerBreak,followUpFor,forgetBreakAnswer} from '../lib/bear/services/moment-break.ts';
import {FOLLOW_UPS,TOPIC_OF,helpFor,personalLine} from '../lib/bear/services/break-followup.ts';
test('every follow-up is one short question with a few taps (or a name), and every answer turns into something useful', ()=>{
 for(const [id,topic] of Object.entries(TOPIC_OF)){assert.ok(BREAKS.some(b=>b.id===id),`${id} is a real idea`);const f=FOLLOW_UPS[topic];assert.ok(f,topic);
  assert.ok(f.question.endsWith('?')&&f.question.split(' ').length<=8,`${topic}: short question`);assert.ok(f.options.length<=6);assert.ok(f.options.length>=3||f.free,`${topic}: easy to answer`);
  const answers=f.options.length?f.options:[{id:'Jess',label:'Jess'}];
  for(const o of answers){const h=helpFor(id,{choice:o.id,label:o.label,at:NOW.toISOString()});assert.ok(h&&h.line.length>10,`${id}/${o.id}`);
   assert.doesNotMatch(h.line,/undefined|  /,`${id}/${o.id}: ${h.line}`);if(h.link)assert.match(h.link.url,/^(https:\/\/|sms:|photos-redirect:)/);}}
});
test('podcast: asked once what she likes; the answer opens matching podcasts now, and words the idea her way next time', async()=>{
 const s=await mum({interests:[]});const p0=(await ensureProfile(s)).breakPrefs||{liked:{},recent:[]};
 const first=followUpFor('podcast',p0,[],NOW);assert.equal(first.ask.question,'What kind of podcasts do you like?');assert.equal(first.answer,undefined);
 const help=await answerBreak(s,'podcast',{choice:'comedy',label:'Comedy'},NOW);
 assert.match(help.line,/comedy podcasts/);assert.equal(help.link.url,'https://podcasts.apple.com/au/search?term=comedy');
 const prefs=(await ensureProfile(s)).breakPrefs;assert.equal(prefs.answers.podcast.label,'Comedy');
 const again=followUpFor('podcast',prefs,[],NOW);assert.equal(again.ask,undefined,'not asked twice');assert.match(again.help.line,/comedy podcasts/);
 assert.equal(personalLine('podcast',prefs.answers.podcast),'Put on a comedy podcast and get comfy.');
 // The idea itself comes back in her words.
 let r;for(let i=0;i<30&&r?.idea?.id!=='podcast';i++)r=await suggestBreak(s,{minutes:10,exclude:BREAKS.filter(b=>b.id!=='podcast').map(b=>b.id).slice(0,30)},NOW);
 assert.equal(r.idea.line,'Put on a comedy podcast and get comfy.');assert.equal(r.after.answer.label,'Comedy');
 // "Change" forgets it, so it's asked again.
 await forgetBreakAnswer(s,'podcast');assert.ok(followUpFor('podcast',(await ensureProfile(s)).breakPrefs,[],NOW).ask);
});
test('who lifts her up: her people are one tap away, her own name for someone works, and Skip means no more asking for a month', async()=>{
 const s=await mum({interests:[]});
 const ask=followUpFor('hello-friend',{liked:{},recent:[]},[{role:'me',name:'Sarah'},{role:'partner',name:'Sam'},{role:'pet',name:'Biscuit'},{role:'family',name:'Jess'}],NOW).ask;
 assert.deepEqual(ask.options.map(o=>o.label),['Sam','Jess']);assert.ok(ask.free);
 const help=await answerBreak(s,'hello-friend',{choice:'Aunty Lee',label:'Aunty Lee'},NOW);assert.equal(help.line,'Send Aunty Lee a quick hello. No plans to make.');assert.match(help.link.url,/^sms:/);
 assert.equal(await answerBreak(s,'podcast',{choice:'made-up',label:'Made up'},NOW),null,'only listed options for a question without free words');
 await answerBreak(s,'short-walk',null,NOW);const prefs=(await ensureProfile(s)).breakPrefs;
 assert.equal(followUpFor('long-walk',prefs,[],NOW),null,'skipped: not asked');assert.ok(followUpFor('long-walk',prefs,[],new Date(NOW.getTime()+31*864e5)).ask,'asked again after a month');
 assert.equal(followUpFor('fresh-air',prefs,[],NOW),null,'some ideas need no question');
});
