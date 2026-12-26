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

// ---------- learning her best time ----------
import {bestWindow,decide} from '../lib/bear/systems/opportunities.ts';
test('best time: learned from when she answers on weekdays, only among her windows, only when clear; moves the notification', async()=>{
 const s=await sarah(['meals','celebrations','planning']);await setProactive(s,{windows:['afternoon','evening','weekend']},at('2026-12-06'));
 let p=await ensureProfile(s);const now=at('2026-12-14');
 assert.equal(bestWindow(p,now),null,'nothing to go on yet');
 // Sent at 3:30 pm, answered in the evening, three weekdays running (and one weekend answer that doesn't count).
 const hist={
  'a~2026-12-07':{state:'opened',at:'2026-12-07T09:10:00Z',sent:'2026-12-07T04:30:00Z'},   // Mon 8:10 pm Sydney
  'b~2026-12-08':{state:'accepted',at:'2026-12-08T08:45:00Z',sent:'2026-12-08T04:30:00Z'}, // Tue 7:45 pm
  'c~2026-12-13':{state:'done',at:'2026-12-12T23:00:00Z'},                                  // Sun morning: weekend, ignored
 };
 await s.update('profiles',p.id,{oppHistory:hist});p=await ensureProfile(s);
 assert.equal(bestWindow(p,now),null,'two answers is not enough');
 hist['d~2026-12-10']={state:'later',at:'2026-12-10T09:30:00Z',sent:'2026-12-10T04:30:00Z'};       // Thu 8:30 pm
 hist['e~2026-12-11']={state:'ignored',at:'2026-12-11T04:30:00Z',sent:'2026-12-11T04:30:00Z',n:1}; // Fri, let go at 3:30 pm
 await s.update('profiles',p.id,{oppHistory:hist});p=await ensureProfile(s);
 assert.deepEqual(bestWindow(p,now),{key:'evening',answers:3});
 assert.equal(proactiveView(p,now).bestTime.key,'evening');
 // The weekly plan on Sunday stays at the weekend; on Monday the next suggestion goes in her evening, if it suits evenings.
 const plan=decide({profile:p,tasks:[],now},3).filter(x=>x.date>'2026-12-14');
 assert.ok(plan.some(x=>x.slots.includes('evening')),'something that suits evenings is planned');
 for(const x of plan){const h=new Date(x.at).toLocaleTimeString('en-AU',{timeZone:'Australia/Sydney',hour:'numeric',hour12:true});
  if(x.slots.includes('evening'))assert.equal(h,'7 pm',`${x.id} goes in the evening`);else assert.equal(h,'3 pm',`${x.id} doesn't suit evenings: stays in the afternoon`);}
 // A window she didn't choose is never used, however often she answers then.
 await setProactive(s,{windows:['afternoon','lunch']},at('2026-12-14'));
 assert.equal(bestWindow(await ensureProfile(s),now),null,'evening is not one of her windows');
 // Answers spread evenly: no lean.
 await setProactive(s,{windows:['afternoon','evening']},at('2026-12-14'));
 hist['f~2026-12-09']={state:'opened',at:'2026-12-09T05:00:00Z'};hist['g~2026-12-03']={state:'opened',at:'2026-12-03T05:00:00Z'};hist['h~2026-12-02']={state:'opened',at:'2026-12-02T05:00:00Z'};
 await s.update('profiles',p.id,{oppHistory:hist});
 assert.equal(bestWindow(await ensureProfile(s),now),null,'three afternoons and three evenings: no clear lead');
});

// ---------- the owner's summary ----------
import {ownerSummary,EXPERIMENT_MIN} from '../lib/bear/systems/insights.ts';
test('owner summary: counts and rates only, by kind of help, and an honest timing-test readout', ()=>{
 const ev=(userId,event,o={})=>({userId,detail:{event,system:'004',cycle:'daily',knowledge:'general',engagement:'new',arm:'control',...o}});
 const people=[{userId:'a',on:true,notify:'daily',engagement:'new',learnedTime:true,outlook:'on'},{userId:'b',on:true,notify:'fewer',engagement:'first',learnedTime:false,outlook:'off'},{userId:'c',on:false,notify:'daily',engagement:null,learnedTime:false,outlook:null}];
 const events=[ev('a','help_planned'),ev('a','help_opened'),ev('a','help_remember'),ev('b','help_planned',{system:'015'}),ev('b','help_irrelevant',{system:'015'}),ev('b','help_prepare',{system:'015'}),ev('b','calendar_read_off')];
 const s=ownerSummary({people,events,gifts:[{ok:true,found:true,inputTokens:1000,outputTokens:200},{ok:false,found:false,inputTokens:0,outputTokens:0}],names:{'004':'Easy dinners','015':'Christmas'},from:'f',to:'t'});
 assert.deepEqual(s.people,{total:3,proactiveOn:2,notify:{daily:1,fewer:1},engagement:{new:1,first:1},learnedTime:1,outlookReading:1,outlookOff:1});
 assert.equal(s.funnel.planned,2);assert.equal(s.funnel.helpRate,0.5);assert.equal(s.funnel.annoyRate,0.5);
 assert.deepEqual(s.bySystem.map(b=>[b.name,b.planned,b.helped,b.annoyed]),[['Easy dinners',1,1,0],['Christmas',1,0,1]]);
 assert.equal(s.gifts.asked,1);assert.equal(s.gifts.found,1);assert.equal(s.gifts.failed,1);assert.equal(s.changes.calendarOff,1);
 assert.match(s.experiment.readout,/test is off/);
 assert.ok(!JSON.stringify(s).includes('"a"'),'no one is identified');
 // The timing test: too early, then no clear difference, then a real one.
 const run=(n,h1,h2)=>{const es=[];for(let k=0;k<n;k++){es.push(ev('c'+k,'help_planned'),ev('l'+k,'help_planned',{arm:'later'}));if(k<h1)es.push(ev('c'+k,'help_sort'));if(k<h2)es.push(ev('l'+k,'help_sort',{arm:'later'}));}
  return ownerSummary({people:[],events:es,gifts:[],from:'f',to:'t'}).experiment;};
 assert.match(run(20,5,8).readout,/Too early to tell: 20 and 20/);
 assert.match(run(EXPERIMENT_MIN,30,34).readout,/No clear difference yet \(helped 30% at the usual time, 34% an hour later\)/);
 const real=run(200,40,80);assert.match(real.readout,/An hour later helps more: 40% vs 20%/);assert.equal(real.arms[1].people,200);
});

// ---------- Google Calendar (read only) ----------
import {googleConfig,googleAuthorizeUrl,completeGoogle,googleTokenGetter,googleReader,revokeGoogle,GOOGLE_SCOPES} from '../lib/bear/calendar/google.ts';
import {isConnected,disconnect,loadTokens} from '../lib/bear/calendar/accounts.ts';
const KEY=Buffer.alloc(32,7).toString('base64');
const GENV={BEAR_GOOGLE_CLIENT_ID:'cid',BEAR_GOOGLE_CLIENT_SECRET:'secret',BEAR_TOKEN_KEY:KEY,BEAR_GOOGLE_AUTH_URL:'https://g.test/auth',BEAR_GOOGLE_TOKEN_URL:'https://g.test/token',BEAR_GOOGLE_REVOKE_URL:'https://g.test/revoke',BEAR_GOOGLE_API_BASE:'https://g.test/cal/'};
function google({scope=GOOGLE_SCOPES[0],items=[]}={}){const calls=[];let n=0;
 const f=async(url,init={})=>{calls.push({url,init});
  if(url==='https://g.test/token'){const b=new URLSearchParams(init.body);n++;
   return Response.json(b.get('grant_type')==='authorization_code'?{access_token:'a1',refresh_token:'r1',expires_in:3600,scope}:{access_token:'a'+(n),expires_in:3600});}
  if(url.startsWith('https://g.test/revoke'))return new Response('',{status:200});
  if(url.startsWith('https://g.test/cal/calendars/primary/events'))return Response.json({items});
  return new Response('',{status:404});};
 return {f,calls};}

test('Google: off unless set up; sign-in asks for read-only calendar with PKCE and offline access; nothing saved without calendar access', async()=>{
 assert.equal(googleConfig({}).ready,false);assert.deepEqual(googleConfig({}).missing,['BEAR_GOOGLE_CLIENT_ID','BEAR_GOOGLE_CLIENT_SECRET','BEAR_TOKEN_KEY']);
 const c=googleConfig(GENV);assert.equal(c.ready,true);
 const u=new URL(googleAuthorizeUrl(c,{redirectUri:'https://app.test/api/bear/google/callback',state:'st',challenge:'ch'}));
 assert.equal(u.searchParams.get('scope'),'https://www.googleapis.com/auth/calendar.events.readonly');
 assert.equal(u.searchParams.get('code_challenge_method'),'S256');assert.equal(u.searchParams.get('access_type'),'offline');assert.equal(u.searchParams.get('state'),'st');
 const s=await sarah();const denied=google({scope:'openid'});
 await assert.rejects(completeGoogle(s,c,{code:'x',redirectUri:'r',verifier:'v'},denied.f),/scope_not_granted/);
 assert.equal(await isConnected(s,'google'),false,'unticked on Google’s screen: nothing saved');
 const ok=google();await completeGoogle(s,c,{code:'x',redirectUri:'r',verifier:'v'},ok.f,at('2026-12-08'));
 assert.equal(await isConnected(s,'google'),true);assert.equal(await isConnected(s),false,'Outlook is separate');
 const body=new URLSearchParams(ok.calls[0].init.body);assert.equal(body.get('code_verifier'),'v');assert.equal(body.get('client_secret'),'secret');
 const row=(await s.list('connected_accounts'))[0];assert.equal(row.provider,'google');assert.ok(!/\\?"r1\\?"/.test(JSON.stringify(row)),'tokens stored encrypted');// as a value, plain or in stored JSON: random ciphertext can hold a bare "r1" by chance
 assert.equal((await loadTokens(s,KEY,'google')).refreshToken,'r1');
});

test('Google: reads her calendar in her time zone, refreshes the token when needed, and feeds the same moments as Outlook', async()=>{
 const s=await sarah();const c=googleConfig(GENV);
 const items=[{id:'e1',summary:'Holiday to Noosa',status:'confirmed',start:{date:'2026-12-20'}},{id:'e2',summary:'Work drinks',start:{dateTime:'2026-12-12T18:00:00+11:00'}},
  {id:'e3',summary:'Emma school camp',status:'cancelled',start:{date:'2026-12-18'}},{id:'e4',summary:'Moving day',visibility:'private',start:{date:'2027-01-02'}},
  {id:'e5',summary:'Lily’s birthday party',start:{dateTime:'2026-12-19T10:00:00+11:00'}}];
 const g=google({items});await completeGoogle(s,c,{code:'x',redirectUri:'r',verifier:'v'},g.f,at('2026-12-01'));
 const later=()=>at('2026-12-08');   // the token from a week ago has expired: refreshed first
 const read=googleReader(c,googleTokenGetter(s,c,g.f,later),g.f);
 const got=await read(at('2026-12-08'),35,'Australia/Sydney');
 assert.deepEqual(got.map(e=>[e.id,e.date]),[['g-e1','2026-12-20'],['g-e2','2026-12-12'],['g-e5','2026-12-19']],'cancelled and private skipped');
 const ev=g.calls.find(x=>x.url.includes('/events?'));const q=new URL(ev.url).searchParams;
 assert.equal(q.get('timeZone'),'Australia/Sydney');assert.equal(q.get('singleEvents'),'true');assert.equal(ev.init.headers.Authorization,'Bearer a2','refreshed token used');
 // Both calendars: Outlook and Google together, the same event once, matched events only.
 const {g:outlook}=graph(EVENTS);
 const n=await refreshCalendarMoments(s,[{source:'outlook',read:(a,b,c2)=>outlook.upcomingEvents(a,b,c2)},{source:'google',read}],at('2026-12-08'));
 const kept=(await ensureProfile(s)).calendarMoments.events;
 assert.deepEqual(kept.map(e=>e.title).sort(),['Emma school camp','Holiday to Noosa','Lily’s birthday party'],'Noosa is in both: kept once; work drinks not kept');assert.equal(n,3);
 const party=candidatesOn({profile:await ensureProfile(s),tasks:[],now:at('2026-12-08')},'2026-12-08').find(o=>o.id==='event-048-cal-g-e5');
 assert.ok(party,'a party, offered from Google eleven days before (two weeks ahead, within its window)');assert.match(party.body,/^From your Google calendar\./);
 // Google down later: what came from it is kept; Outlook's is refreshed.
 const down=async()=>'unavailable';
 await refreshCalendarMoments(s,[{source:'outlook',read:async()=>[]},{source:'google',read:down}],at('2026-12-08','20:00'));
 assert.deepEqual((await ensureProfile(s)).calendarMoments.events.map(e=>e.id).sort(),['g-e5'],'Google’s own kept (Noosa was stored once, from Outlook); Outlook now has nothing');
 // Disconnect: Google is asked to revoke, and the tokens are deleted.
 await revokeGoogle(s,c,g.f);await disconnect(s,'google');
 assert.ok(g.calls.some(x=>x.url.startsWith('https://g.test/revoke?token=r1')));assert.equal(await isConnected(s,'google'),false);
});
