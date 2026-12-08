// Researched gift ideas (only when she asked, names never sent, only real pages as sources, no prices) and Outlook calendar
// events as moments to prepare for (only events Bear's rules match; nothing else kept; she can turn it off).
import test from 'node:test';
import assert from 'node:assert/strict';
import {MemoryBackend} from '../lib/bear/store/memory.ts';
import {ensureProfile,saveProfile} from '../lib/bear/services/profile.ts';
import {setProactive,proactiveView} from '../lib/bear/systems/service.ts';
import {candidatesOn,calendarMatches} from '../lib/bear/systems/opportunities.ts';
import {answerHelp,readyHelp} from '../lib/bear/systems/help.ts';
import {readGiftResearch,researchGiftRequests,giftQuestion,GIFT_RESEARCH_PER_DAY} from '../lib/bear/systems/gifts.ts';
import {refreshCalendarMoments} from '../lib/bear/systems/calendar-moments.ts';
import {GraphMailer} from '../lib/bear/agent/mail.ts';
import {stamp} from '../lib/bear/store/store.ts';

const at=(d,hm='08:00')=>new Date(`${d}T${hm}:00+11:00`);
async function sarah(cats=['celebrations','school','travel']){
 const s=new MemoryBackend().for(crypto.randomUUID());await ensureProfile(s);
 await saveProfile(s,{name:'Sarah',onboardingComplete:true,country:'AU',people:[{role:'child',name:'Emma'}]});
 await setProactive(s,{on:true,categories:cats,household:['partner','primary'],week:'mon_fri',windows:['afternoon','weekend'],via:'onboarding'},at('2026-12-06'));
 return s;
}
const PAGES=[{title:'Teacher gift guide 2026',url:'https://example.com/teacher-gifts'},{title:'Gifts for mum',url:'https://shop.example.org/mum/'},{title:'Kids books',url:'https://books.example.net/kids'}];
const REPLY=JSON.stringify({groups:[
 {who:'teacher',ideas:[{idea:'A reusable coffee cup',why:'Practical for busy mornings',sourceUrl:'https://www.example.com/teacher-gifts/'},{idea:'Native plant seedlings',why:'Lasts beyond the holidays',sourceUrl:'https://made-up.example/'},{idea:'Gift card, only $20',why:'Easy',sourceUrl:null}]},
 {who:'mum',ideas:[{idea:'A photo book of the year',why:'Personal',sourceUrl:'https://shop.example.org/mum'}]},
 {who:'child',ideas:[{idea:'The first book in a series',why:'Something to keep reading',sourceUrl:'https://books.example.net/kids'}]},
 {who:'stranger',ideas:[{idea:'Should be ignored',why:'not asked',sourceUrl:null}]}]});

test('gift research: only real pages count as sources, prices are dropped, unknown groups ignored, nothing reliable = null', ()=>{
 const r=readGiftResearch('Here you go: '+REPLY,PAGES,['teacher','mum','child']);
 assert.deepEqual(Object.keys(r).sort(),['child','mum','teacher']);
 assert.deepEqual(r.teacher.map(x=>x.idea),['A reusable coffee cup','Native plant seedlings'],'the idea with a price is dropped');
 assert.equal(r.teacher[0].source.url,'https://example.com/teacher-gifts','matched to the page the search returned');
 assert.equal(r.teacher[1].source,null,'a link the search never returned is not shown');
 assert.equal(readGiftResearch(REPLY,[],['teacher','mum','child']),null,'no real page behind it: not called researched');
 assert.equal(readGiftResearch('no json here',PAGES,['mum']),null);
 assert.equal(readGiftResearch(REPLY,[{title:'x',url:'http://example.com/teacher-gifts'}],['teacher']),null,'plain http pages are not linked');
 const q=giftQuestion(['mum','child','teacher'],'015','AU');
 assert.match(q,/Christmas, bought in Australia/);assert.ok(!/Emma/.test(q),'names never leave Bear');
});

test('gift research end to end: she asks Wednesday, Bear searches by who they are (not names), Thursday shows web ideas with links', async()=>{
 const s=await sarah();const p=await ensureProfile(s);
 await s.update('profiles',p.id,{prepRequests:[{id:'r1',kind:'gifts',systemId:'015',names:['Mum','Emma','the teacher'],at:at('2026-12-09','16:01').toISOString(),ready:'2026-12-10'}]});
 const asked=[];const search=async(system,question)=>{asked.push(question);return {text:REPLY,returned:PAGES,usage:{inputTokens:1,outputTokens:1},searches:2,model:'m'};};
 assert.equal(await researchGiftRequests(s,search,at('2026-12-09','16:02')),1);
 assert.equal(asked.length,1);assert.ok(!asked[0].includes('Emma')&&!asked[0].includes('Mum,'),'searched by role only');assert.match(asked[0],/"child"/);
 assert.equal(await researchGiftRequests(s,search,at('2026-12-09','18:00')),0,'done once, not again');assert.equal(asked.length,1);
 const inf=(await s.list('ai_inferences')).filter(i=>i.service==='GiftResearch');assert.equal(inf.length,1);assert.equal(inf[0].rawOutput.found,true);
 const o=candidatesOn({profile:await ensureProfile(s),tasks:[],now:at('2026-12-10')},'2026-12-10').find(x=>x.id==='gifts-ready-r1');
 assert.deepEqual(o.prepared.items,['Mum: A photo book of the year','Emma: The first book in a series','The teacher: A reusable coffee cup; Native plant seedlings']);
 assert.deepEqual(o.prepared.links.map(l=>l.url),['https://shop.example.org/mum/','https://books.example.net/kids','https://example.com/teacher-gifts']);
 assert.match(o.prepared.note,/found on the web/);assert.match(o.prepared.note,/hasn’t checked prices or stock/);
});

test('gift research falls back honestly: no search, a failure, or the daily allowance used up', async()=>{
 const s=await sarah();const p=await ensureProfile(s);
 const reqs=[...Array(GIFT_RESEARCH_PER_DAY+1).keys()].map(k=>({id:`r${k}`,kind:'gifts',systemId:'015',names:['Mum'],at:at('2026-12-09').toISOString(),ready:'2026-12-10'}));
 await s.update('profiles',p.id,{prepRequests:reqs});
 assert.equal(await researchGiftRequests(s,null,at('2026-12-09')),0,'off: nothing happens');
 let calls=0;const failing=async()=>{calls++;throw new Error('down');};
 assert.equal(await researchGiftRequests(s,failing,at('2026-12-09','12:00')),0);assert.equal(calls,GIFT_RESEARCH_PER_DAY,'within the daily allowance');
 assert.equal(await researchGiftRequests(s,failing,at('2026-12-09','13:00')),0);assert.equal(calls,GIFT_RESEARCH_PER_DAY,'each tried once a day');
 const o=candidatesOn({profile:await ensureProfile(s),tasks:[],now:at('2026-12-10')},'2026-12-10').find(x=>x.id==='gifts-ready-r0');
 assert.match(o.prepared.items[0],/^Mum: A framed family photo/);assert.match(o.prepared.note,/not researched products or prices/);assert.ok(!o.prepared.links?.length);
});

// A stand-in for Microsoft Graph's calendarView.
function graph(events,{status=200}={}){const seen=[];
 const f=async(url,init)=>{seen.push({url,init});return new Response(JSON.stringify({value:events}),{status,headers:{'content-type':'application/json'}});};
 return {g:new GraphMailer('https://graph.test/v1.0',async()=>'tok',f),seen};}
const EVENTS=[
 {id:'AAA1',subject:'Emma school camp',start:{dateTime:'2026-12-18T09:00:00.0000000'},isAllDay:false},
 {id:'AAA2',subject:'Team meeting',start:{dateTime:'2026-12-14T10:00:00.0000000'}},
 {id:'AAA3',subject:'Flight to Bali',start:{dateTime:'2026-12-15T06:00:00.0000000'},sensitivity:'private'},
 {id:'AAA4',subject:'Moving day',start:{dateTime:'2027-01-02T00:00:00.0000000'},isCancelled:true},
 {id:'AAA5',subject:'Holiday to Noosa',start:{dateTime:'2026-12-20T00:00:00.0000000'},isAllDay:true},
];

test('Outlook calendar: only matched events are kept (title and day), private and cancelled ones skipped, read in her time zone', async()=>{
 const s=await sarah();const {g,seen}=graph(EVENTS);
 const got=await g.upcomingEvents(at('2026-12-08'),35,'Australia/Sydney');
 assert.deepEqual(got.map(e=>e.title),['Emma school camp','Team meeting','Holiday to Noosa'],'private and cancelled events skipped');
 assert.match(seen[0].url,/\/me\/calendarView\?startDateTime=/);assert.equal(seen[0].init.headers.Prefer,'outlook.timezone="Australia/Sydney"');
 assert.equal(seen[0].init.headers.Authorization,'Bearer tok');
 assert.equal(await refreshCalendarMoments(s,(n,d,tz)=>g.upcomingEvents(n,d,tz),at('2026-12-08')),2);
 const p=await ensureProfile(s);assert.deepEqual(p.calendarMoments.events.map(e=>e.title),['Emma school camp','Holiday to Noosa'],'the team meeting is not kept');
 assert.equal(await refreshCalendarMoments(s,()=>{throw new Error('should not read again so soon');},at('2026-12-08','12:00')),null,'at most every six hours');
 // A week before camp: offered from her Outlook calendar, with the list ready; the trip four days before.
 const ev=candidatesOn({profile:p,tasks:[],now:at('2026-12-11')},'2026-12-11').filter(o=>o.cycle==='event');
 assert.equal(ev.length,1);assert.equal(ev[0].title,'Emma school camp: Fri 18 Dec.');assert.match(ev[0].body,/^From your Outlook calendar\. A list is ready/);
 assert.ok(ev[0].prepared.items.includes('Sleeping bag'));assert.equal(ev[0].id,'event-125-cal-AAA1');
 assert.ok(candidatesOn({profile:p,tasks:[],now:at('2026-12-16')},'2026-12-16').some(o=>o.cycle==='event'&&o.systemId==='051'),'the holiday, four days before');
 // She says yes: the list is made, the same as for an event on her list.
 const r=await answerHelp(s,{id:ev[0].id,action:'sort',items:['Sleeping bag']},at('2026-12-11','16:00'));assert.equal(r.saved,1);
});

test('Outlook calendar: an event also on her list counts once; unavailable keeps the last read; she can turn it off (and back on)', async()=>{
 const s=await sarah();const {g}=graph(EVENTS);
 await refreshCalendarMoments(s,(n,d,tz)=>g.upcomingEvents(n,d,tz),at('2026-12-08'));
 await s.insert('tasks',stamp(s.userId,{projectId:'p',kind:'task',title:'Emma school camp',status:'open',dueAt:'2026-12-18',dueTime:null,estimatedMinutes:10,cognitiveEffort:'low',forPerson:null,isDemo:false,listId:null}));
 const ev=candidatesOn({profile:await ensureProfile(s),tasks:await s.list('tasks'),now:at('2026-12-11')},'2026-12-11').filter(o=>o.cycle==='event');
 assert.equal(ev.length,1);assert.ok(!ev[0].id.includes('cal-'),'the one on her list');assert.ok(!/Outlook/.test(ev[0].body));
 const down=graph([],{status:503});
 assert.equal(await refreshCalendarMoments(s,(n,d,tz)=>down.g.upcomingEvents(n,d,tz),at('2026-12-09')),null);
 assert.equal((await ensureProfile(s)).calendarMoments.events.length,2,'kept from last time');
 const v=proactiveView(await ensureProfile(s));assert.equal(v.outlook.count,2);
 await setProactive(s,{calendar:false},at('2026-12-09'));
 let p=await ensureProfile(s);assert.equal(p.proactive.calendar,false);assert.equal(p.calendarMoments.events.length,0,'what was kept is dropped');
 assert.equal(await refreshCalendarMoments(s,()=>{throw new Error('off');},at('2026-12-10')),null,'not read while off');
 await s.update('profiles',p.id,{calendarMoments:{at:p.calendarMoments.at,events:[{id:'X',title:'Emma school camp',date:'2026-12-18'}]}});
 assert.ok(!candidatesOn({profile:await ensureProfile(s),tasks:[],now:at('2026-12-11')},'2026-12-11').some(o=>o.cycle==='event'),'off: never used');
 await setProactive(s,{calendar:true},at('2026-12-10'));
 assert.equal(await refreshCalendarMoments(s,(n,d,tz)=>g.upcomingEvents(n,d,tz),at('2026-12-10','08:05')),2,'back on: read again straight away');
 const events=await ensureProfile(s);assert.equal(events.proactive.calendar,true);
 // Off Proactive Help entirely: the calendar isn't read.
 const off=await sarah();await setProactive(off,{on:false},at('2026-12-08'));
 assert.equal(await refreshCalendarMoments(off,()=>{throw new Error('no');},at('2026-12-08')),null);
 assert.deepEqual(calendarMatches([{id:'1',title:'Emma school camp',date:'2026-12-01'}],{profile:events,tasks:[],now:at('2026-12-08')}),[],'past events are not kept');
});
