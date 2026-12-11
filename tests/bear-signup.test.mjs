// Signing up for a club, team or lessons: Bear finds the club's own sign-up page from what it already knows, or suggests
// nothing. Never a generic form checklist, never a guess.
import test from 'node:test';
import assert from 'node:assert/strict';
import {person,NOW} from '../scripts/relief-benchmark.mjs';
import {dropBear} from '../lib/bear/understand/drop.ts';
import {openTasks} from '../lib/bear/board/service.ts';
import {giveToBear,detailView,startSignUpSearch} from '../lib/bear/rre/service.ts';
import {ensureProfile} from '../lib/bear/services/profile.ts';
import {updateTask} from '../lib/bear/services/task-edit.ts';
import {prepareAhead} from '../lib/bear/services/prepare-ahead.ts';
import {isSignUp,clubIn,suburbOf,placeSaid,signUpHints,signUpQuestion,approxPlace,signedUpFor} from '../lib/bear/rre/signup.ts';
import {kindOf,understand} from '../lib/bear/rre/model.ts';

const NETBALL='Sign up for a netball club for my daughter';
const page={title:'Rebels Netball Club – Register',url:'https://www.playhq.com/netball-australia/register/rebels'};
function fakeSearch(found=true){const asked=[];const fn=async q=>{asked.push(q);return {finding:found?{answer:'Rebels Netball Club takes junior registrations online through PlayHQ.',subject:'Rebels Netball',date:null,sources:[page]}:null,usage:{inputTokens:1,outputTokens:1},searches:1,model:'m'};};fn.asked=asked;return fn;}
async function setUp(s,patch={}){const p=await ensureProfile(s);await s.update('profiles',p.id,patch);}
async function dropAndFind(s,text=NETBALL){await dropBear(s,null,{text,via:'text'},{},NOW);return (await openTasks(s)).find(t=>t.title.toLowerCase().includes('netball'));}

test('what counts as a sign-up, and the club and suburb Bear reads',()=>{
 for(const x of ['Sign my daughter up for Rebels netball','Sign the kids up for swimming'])assert.ok(isSignUp(x),x);
 for(const t of [NETBALL,'Sign Mia up for netball at Rebels','Enrol Max in swimming lessons','register for the rebels netball club','Find a dance class for Ruby','Join the under 10s footy team'])assert.ok(isSignUp(t),t);
 for(const t of ['Sign the excursion form','Renew the rego','Join the gym','Register the car','Sign Ruby’s school report'])assert.ok(!isSignUp(t),t);
 assert.equal(kindOf(NETBALL,NETBALL,null),'form');assert.equal(kindOf('Pay the netball registration fee','',null),'bill');
 assert.equal(clubIn('register for the rebels netball club','netball'),'Rebels Netball Club');
 assert.equal(clubIn('Sign up for North Mackay Netball Association','netball'),'North Mackay Netball Association');
 assert.equal(clubIn('Sign Mia up for netball at Rebels','netball',['Mia']),'Rebels');
 assert.equal(clubIn(NETBALL,'netball'),null);
 // A child's name is never a club, even when Bear doesn't know her children's names.
 assert.equal(clubIn('Sign Ava up for netball with the Rebels netball club','netball'),'Rebels Netball Club');
 assert.equal(clubIn('Sign Ava up for netball','netball'),null);
 assert.equal(clubIn('Sign up for netball for Ava','netball'),null);
 assert.equal(clubIn('Netball rego netball registration for Ava','netball'),null);
 assert.equal(clubIn('Sign up for Rebels netball','netball'),'Rebels Netball');
 assert.equal(clubIn('sign my daughter up for Rebels Netball Club in Mackay','netball'),'Rebels Netball Club');
 assert.equal(suburbOf('12 Smith St, North Mackay QLD 4740, Australia'),'North Mackay QLD 4740');
 assert.equal(suburbOf('5 High St Kew VIC 3101'),'Kew VIC 3101');
 assert.equal(placeSaid('Netball at Rebels, North Mackay'),'North Mackay');
 assert.equal(placeSaid('rebels netball club in Andergrove'),'Andergrove');
});

test('other everyday ways of asking: "get Ava into netball", "look into netball for Ava", "netball for Ava"',()=>{
 const yes=['Get Ava into netball','get my daughter into netball','Get the kids into swimming lessons','Get the kids started in swimming lessons','Get Ava back into dance',
  'Get Ava into the Rebels netball team','Look into netball for Ava','look into Rebels netball','Check out dance classes for Ruby','Find out about Auskick for Max',
  'Enquire about swimming lessons','netball for Ava','Netball for Ava and Mia','Swimming lessons for the kids next term','Junior footy for Max'];
 for(const t of yes){assert.ok(isSignUp(t),t);assert.equal(kindOf(t,t,null),'form',t);}
 // Gear, fees, a game, a draw or a lift is something else, and buying gear stays shopping.
 const no=['pay netball fees','netball game Saturday','buy netball shoes','Get Ava into her netball uniform','Look for netball shoes for Ava','Look at the netball draw',
  'Check out the netball photos','Look into netball fees for Ava','Netball for Saturday','Saturday netball for Ava','Netball for Term 2','Netball shoes for Ava',
  'Netball training for Ava','Get the netball bag into the car','Get Ava into the car for netball','Drive Ava to netball','Take Ava to netball','Ava has netball on Saturday'];
 for(const t of no)assert.ok(!isSignUp(t),t);
 assert.equal(kindOf('pay netball fees','pay netball fees',null),'bill');assert.equal(kindOf('netball game Saturday','netball game Saturday',null),'general');
 assert.equal(kindOf('buy netball shoes','buy netball shoes',null),'acquire');assert.equal(kindOf('Get Ava into her netball uniform','',null),'acquire');
 // "Netball for Ava" has to be all she said: given the title and what she said separately, either one can be it.
 assert.ok(isSignUp('Netball for Ava','netball for Ava'));assert.ok(!isSignUp('Drive to netball for Ava','Drive to netball for Ava'));
 // Run together, the title and what she said must never make a club out of her child's name.
 assert.equal(signUpHints({title:'Netball for Ava',sorted:{originalInput:'netball for Ava'},notes:null,location:null},{family:[],formFacts:{},places:null}).club,null);
 // What she'll have once it's done, in her words.
 assert.equal(signedUpFor('Get Ava into netball'),'netball for Ava');assert.equal(signedUpFor('Look into netball for Ava'),'netball for Ava');
 assert.equal(signedUpFor('Netball for Ava'),'netball for Ava');assert.equal(signedUpFor('get my daughter into netball'),'netball for your daughter');
 assert.equal(signedUpFor('Find out about Auskick for Max'),'Auskick for Max');assert.equal(signedUpFor(NETBALL),'a netball club for your daughter');
 assert.equal(understand({title:'Get Ava into netball',original:'Get Ava into netball',dueAt:null,listId:null,today:'2026-12-10'}).outcome,'Signed up: netball for Ava');
 // A club she names this way is still found, and a child's name is still never a club.
 assert.equal(clubIn('Get Ava into Rebels netball','netball'),'Rebels Netball');assert.equal(clubIn('Look into netball for Ava','netball'),null);
 assert.equal(clubIn('Get Ava into netball','netball'),null);
});

test('not just netball: any sport, lesson, class, club or care, however she phrases it',()=>{
 // Activities Bear knows by name, and ones it doesn't but she calls lessons, classes, a club, a team or tutoring.
 const acts=['soccer','footy','Auskick','cricket','basketball','swimming lessons','tennis','little athletics','gymnastics','dance','ballet','karate','jiu jitsu',
  'scouts','nippers','surf life saving','water polo','horse riding','chess club','robotics','drama','choir','piano lessons','vacation care','yoga','parkour',
  'trampolining','ice skating','rock climbing','tee ball','debating','playgroup','swim school','OSHC','after school care','violin lessons','drum lessons',
  'art classes','pottery classes','French lessons','maths tutoring','Lego club','coding classes','a first aid course','the under 12s footy team'];
 const who=['Ava','my son','the kids','Max and Ruby'];
 const ways=[(a,w)=>`Get ${w} into ${a}`,(a,w)=>`get ${w} started in ${a}`,(a,w)=>`Look into ${a} for ${w}`,(a,w)=>`Check out ${a} for ${w}`,
  (a,w)=>`Find out about ${a} for ${w}`,(a,w)=>`${a.charAt(0).toUpperCase()}${a.slice(1)} for ${w}`,(a,w)=>`${a} for ${w} next term`];
 const missed=[];
 for(const a of acts)for(const w of who)for(const f of ways){const t=f(a,w);if(!isSignUp(t,t)||kindOf(t,t,null)!=='form')missed.push(t);}
 assert.deepEqual(missed,[]);
 assert.ok(isSignUp('Netball and swimming for Ava'));assert.ok(isSignUp('Soccer and Auskick for Max'));
 // And across the same activities, gear, fees, games, lifts and photos are never a sign-up.
 const notJoining=[a=>`Pay ${a} fees`,a=>`Buy ${a} shoes for Ava`,a=>`Get Ava into her ${a} uniform`,a=>`${a} game Saturday`,a=>`Look at the ${a} draw`,
  a=>`Check out the ${a} photos`,a=>`Look for ${a} shoes for Ava`,a=>`Take Ava to ${a}`,a=>`Pick Ava up from ${a}`,a=>`Pack the ${a} bag`,a=>`${a} for Saturday`,
  a=>`Ava has ${a} on Saturday`,a=>`Get the ${a} bag into the car`,a=>`Look into ${a} fees for Ava`,a=>`Wash Ava's ${a} gear`,a=>`Email the ${a} coach`];
 const wrong=[];
 for(const a of ['netball','soccer','swimming','dance','karate','scouts','tennis','violin','art','yoga','gymnastics','drama'])for(const f of notJoining){const t=f(a);if(isSignUp(t,t))wrong.push(t);}
 for(const t of ['Get Ava into bed by 8','Get the kids into the bath','Get Ava into a routine','Look into a new fridge','Check out the new cafe','Look for a babysitter for Friday',
  'Research holiday flights','Check out the class photos','Ask the teacher about Ava’s class','Check out Ava’s class blog','Club fees for Ava','Team photos for Ava','Birthday party for Ava',
  'Christmas presents for the kids','Lunch for Ava tomorrow','Get Ava a new school bag','Find out about the school excursion'])if(isSignUp(t,t))wrong.push(t);
 assert.deepEqual(wrong,[]);
});

test('what Bear searches for fits what she asked: a club, lessons, a team or care',()=>{
 const q=title=>signUpQuestion(signUpHints({title,notes:null,location:null},{family:[],formFacts:{address:'1 A St, Kew VIC 3101'},places:null},[])).split('.')[0];
 assert.equal(q('Get Ava into netball'),'Find out how to join a netball club near Kew VIC 3101, Australia');
 assert.equal(q('Look into violin lessons for Ruby'),'Find out how to join violin lessons near Kew VIC 3101, Australia');
 assert.equal(q('Look into maths tutoring for Max'),'Find out how to join maths tutoring near Kew VIC 3101, Australia');
 assert.equal(q('Check out after school care for Ava'),'Find out how to join after school care near Kew VIC 3101, Australia');
 assert.equal(q('Get Max into Auskick'),'Find out how to join an auskick club near Kew VIC 3101, Australia');
 assert.equal(q('Get the kids into Scouts'),'Find out how to join a scouts group near Kew VIC 3101, Australia');
 assert.equal(q('Get Ava into the under 12s footy team'),'Find out how to join a footy club near Kew VIC 3101, Australia');
 assert.match(signUpQuestion(signUpHints({title:'Get Ava into the under 12s footy team',notes:null,location:null},{family:[],formFacts:{address:'1 A St, Kew VIC 3101'},places:null})),/the local footy association/);
});

test('dropped in Bear, they become a sign-up with Bear finding the page, never shopping, and the search runs',async()=>{
 const others={'Get Max into Auskick':/auskick/,'Look into violin lessons for Ruby':/violin lessons/,'Swimming lessons for the kids next term':/swimming lessons/,
  'Check out after school care for Ava':/after school care/,'Karate for Max':/karate/,'Get Ava into the under 12s footy team':/footy/};
 for(const [text,what] of Object.entries(others)){
  const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});
  await dropBear(s,null,{text,via:'text'},{},NOW);const [t]=await openTasks(s);const v=await detailView(s,t.id,NOW);
  assert.equal(v.kind,'form',text);assert.equal(v.current.text,'Find the sign-up page',text);
  const r=fakeSearch();await giveToBear(s,null,t.id,NOW,{researcher:r});
  assert.equal(r.asked.length,1,text);assert.match(r.asked[0],what,text);assert.doesNotMatch(r.asked[0],/Max|Ruby|Ava|Budget|\$/,text);
 }
 for(const text of ['Get Ava into netball','Look into netball for Ava','netball for Ava']){
  const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});
  const t=await dropAndFind(s,text);assert.ok(t,text);
  const v=await detailView(s,t.id,NOW);
  assert.equal(v.kind,'form',text);assert.equal(v.current.text,'Find the sign-up page',text);assert.equal(v.current.who,'bear',text);
  assert.ok(!v.steps.some(x=>/order|shop|buy/i.test(x.text)),text);assert.match(v.outcome,/^Signed up: netball for Ava/,text);
  const r=fakeSearch();const d=await giveToBear(s,null,t.id,NOW,{researcher:r});
  assert.equal(r.asked.length,1,text);assert.match(r.asked[0],/netball/);assert.match(r.asked[0],/North Mackay QLD 4740/);assert.doesNotMatch(r.asked[0],/Ava/);
  assert.equal(d.prepared.title,'Where to sign up',text);assert.deepEqual(d.prepared.links.map(l=>l.url),[page.url],text);
 }
 // The ones that aren't sign-ups stay as they were.
 const plans={};
 for(const text of ['pay netball fees','netball game Saturday','buy netball shoes']){
  const s=await person();await dropBear(s,null,{text,via:'text'},{},NOW);const [t]=await openTasks(s);plans[text]=(await detailView(s,t.id,NOW)).kind;}
 assert.deepEqual(plans,{'pay netball fees':'bill','netball game Saturday':'general','buy netball shoes':'acquire'});
});

test('the search uses what Bear knows, never a name or a street address',()=>{
 const profile={family:[{name:'Mia',relation:'child',age:9,yearLevel:null,school:'Mackay North State School',allergies:null,notes:null}],formFacts:{address:'12 Smith St, North Mackay QLD 4740'},places:null};
 const h=signUpHints({title:NETBALL,notes:null,location:null},profile,['Mia has netball trials with the Rebels on Saturday']);
 assert.deepEqual([h.activity,h.club,h.place,h.placeFrom,h.age,h.gender],['netball','Rebels','North Mackay QLD 4740','address',9,'girl']);
 const q=signUpQuestion(h);assert.match(q,/join Rebels \(netball\) near North Mackay QLD 4740/);assert.match(q,/association/);assert.match(q,/Facebook page/);assert.match(q,/9-year-old girl/);
 assert.doesNotMatch(q,/Mia|Smith St|12 /);
 // Nothing to go on: no search at all.
 assert.equal(signUpQuestion(signUpHints({title:NETBALL,notes:null,location:null},{family:[],formFacts:{},places:null},[])),null);
 // Roughly where her connection is, as the last resort.
 const h2=signUpHints({title:NETBALL,notes:null,location:null},{family:[],formFacts:{},places:null},[],'Mackay QLD');
 assert.equal(h2.placeFrom,'connection');assert.match(signUpQuestion(h2),/near Mackay QLD/);
 const hdr=o=>({get:n=>o[n]??null});
 assert.equal(approxPlace(hdr({'x-vercel-ip-country':'AU','x-vercel-ip-city':'Mackay','x-vercel-ip-country-region':'QLD'})),'Mackay QLD');
 assert.equal(approxPlace(hdr({'x-vercel-ip-country':'US','x-vercel-ip-city':'Dallas'})),null);
});

test('found: the club and its real sign-up page, then it is her turn',async()=>{
 const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});
 const t=await dropAndFind(s);assert.equal(t.rre?.execution?.prepared??null,null,'nothing generic is prepared on drop');
 const r=fakeSearch();const d=await giveToBear(s,null,t.id,NOW,{researcher:r});
 assert.equal(r.asked.length,1);assert.equal(d.prepared.title,'Where to sign up');
 assert.deepEqual(d.prepared.links.map(l=>l.url),[page.url]);
 assert.ok(!d.prepared.lines.some(l=>/Have ready|Check first|Who signs/.test(l)),'no generic checklist');
 assert.equal(d.current.text,'Fill in the sign-up and pay');assert.match(d.outcome,/^Signed up: a netball club for your daughter/);
});

test('no sign-up form: the club’s email or Facebook page counts, with an enquiry ready to send',async()=>{
 const s=await person();await setUp(s,{name:'Jess Taylor',formFacts:{address:'3 Lime St, Brassall QLD 4305'}});
 const t=await dropAndFind(s,'Sign my daughter up for Rebels netball');
 const fb={title:'Rebels Netball Club Ipswich | Facebook',url:'https://www.facebook.com/rebelsnetballipswich'};
 const assoc={title:'Club Contacts – Ipswich Netball Association',url:'https://ipswichnetball.com.au/club-contacts'};
 const opts=[];const r=async(q,today,o)=>{opts.push(o);return {finding:{answer:'Rebels Netball Club plays at Ipswich Netball Association. Email rebelsnetball@example.com or message their Facebook page.',subject:'Rebels Netball Club',date:null,sources:[fb,assoc]},pages:opts.length>1?'':'Club contacts … Rebels: rebelsnetball@example.com',usage:{inputTokens:1,outputTokens:1},searches:1,model:'m'};};
 const d=await giveToBear(s,null,t.id,NOW,{researcher:r});
 assert.deepEqual(opts,[{read:3}],'it may open a few pages, not just read search results');
 assert.deepEqual(d.prepared.links.map(l=>l.label),['Open: Facebook page','Also: Club Contacts – Ipswich Netball Association']);
 assert.equal(d.prepared.draft.to,'rebelsnetball@example.com');assert.match(d.prepared.draft.subject,/Rebels/);
 assert.match(d.prepared.draft.body,/sign my daughter up for netball/);assert.match(d.prepared.draft.body,/Jess$/);
 assert.match(d.prepared.note,/doesn’t send/);
 assert.ok(!d.prepared.lines.some(l=>/couldn’t confirm/.test(l)),'confirmed on a page it opened');
});

test('an email address not seen on any page Bear opened is not filled in',async()=>{
 const s=await person();await setUp(s,{formFacts:{address:'3 Lime St, Brassall QLD 4305'}});const t=await dropAndFind(s,'Sign my daughter up for Rebels netball');
 const r=async()=>({finding:{answer:'Email info@rebels.example or message their Facebook page.',subject:'Rebels Netball Club',date:null,sources:[page]},pages:'',usage:{inputTokens:1,outputTokens:1},searches:1,model:'m'});
 const d=await giveToBear(s,null,t.id,NOW,{researcher:r});
 assert.equal(d.prepared.draft.to,'');assert.ok(d.prepared.lines.some(l=>/couldn’t confirm info@rebels\.example/.test(l)));
});

test('the search runs after Bear answers: "looking" first, the result when it is done, a stalled one said plainly',async()=>{
 const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});
 const t=await dropAndFind(s);const r=fakeSearch();
 let st=await startSignUpSearch(s,t.id,NOW,{researcher:r});
 assert.equal(st.start,true);assert.ok(st.detail.prepared.searching);assert.match(st.detail.prepared.note,/Bear is looking/);assert.equal(r.asked.length,0,'answers before searching');
 // A second tap while it looks doesn't start another search.
 st=await startSignUpSearch(s,t.id,new Date(NOW.getTime()+30e3),{researcher:r});assert.equal(st.start,false);assert.ok(st.detail.prepared.searching);
 // Another caller (the background, a second tap) leaves the running search alone; the one that started it finishes it.
 let d=await giveToBear(s,null,t.id,NOW,{researcher:r});assert.equal(r.asked.length,0);assert.ok(d.prepared.searching);
 d=await giveToBear(s,null,t.id,NOW,{researcher:r,resume:true});assert.equal(r.asked.length,1);assert.equal(d.prepared.searching,undefined);assert.deepEqual(d.prepared.links.map(l=>l.url),[page.url]);
 // Already found: nothing to start (Give goes the ordinary way).
 assert.equal((await startSignUpSearch(s,t.id,NOW,{researcher:r})).start,false);
 // A search the server never finished: after a few minutes it says so, and Give starts a new one.
 const s2=await person();await setUp(s2,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});const t2=await dropAndFind(s2);
 await startSignUpSearch(s2,t2.id,NOW,{researcher:r});
 const later=new Date(NOW.getTime()+6*60e3);const v=await detailView(s2,t2.id,later);
 assert.equal(v.prepared.searching,null);assert.match(v.prepared.note,/didn’t finish looking/);
 assert.equal((await startSignUpSearch(s2,t2.id,later,{researcher:r})).start,true);
 // Without web search switched on, or with nothing to go on, there is nothing to wait for.
 const s3=await person();const t3=await dropAndFind(s3);assert.equal((await startSignUpSearch(s3,t3.id,NOW,{researcher:r})).start,false);
 assert.equal((await startSignUpSearch(s2,t2.id,later,{researcher:null})).start,false);
});

test('a failed search says why, briefly',async()=>{
 const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});const t=await dropAndFind(s);
 const bad=async()=>{const e=new Error('boom');e.status=400;e.name='BadRequestError';throw e;};
 const d=await giveToBear(s,null,t.id,NOW,{researcher:bad});assert.match(d.prepared.note,/couldn’t search just now \(error 400\)/);
});

test('nothing to go on, or nothing found: no suggestion, and she can say which club',async()=>{
 const s=await person();const t=await dropAndFind(s);const r=fakeSearch();
 let d=await giveToBear(s,null,t.id,NOW,{researcher:r});
 assert.equal(r.asked.length,0,'no search without a club or an area');
 assert.deepEqual([d.prepared.lines,d.prepared.links],[[],[]]);assert.match(d.prepared.note,/hasn’t guessed/);
 assert.equal(d.current.text,'Find the sign-up page','still Bear’s step');
 // She answers "Which club, or your suburb?"; Bear looks again with that.
 await updateTask(s,t.id,{notes:'Rebels, North Mackay'});
 const none=fakeSearch(false);d=await giveToBear(s,null,t.id,NOW,{researcher:none});
 assert.equal(none.asked.length,1);assert.match(none.asked[0],/Rebels/);assert.match(none.asked[0],/North Mackay/);
 assert.deepEqual(d.prepared.links,[]);assert.match(d.prepared.note,/didn’t find one it could stand behind/);
 d=await giveToBear(s,null,t.id,NOW,{researcher:r});assert.deepEqual(d.prepared.links.map(l=>l.url),[page.url]);
});

test('a sign-up planned under the old rules loses its generic checklist',async()=>{
 const s=await person();await setUp(s,{formFacts:{address:'12 Smith St, North Mackay QLD 4740'}});
 const t=await dropAndFind(s);await detailView(s,t.id,NOW);const cur=(await s.get('tasks',t.id)).rre;
 await s.update('tasks',t.id,{rre:{...cur,rules:'rre-3',stepIndex:1,execution:{...cur.execution,state:'ready_for_review',prepared:{kind:'form',title:'Form checklist',at:NOW.toISOString(),lines:['Have ready: the child’s name'],links:[],note:'Bear hasn’t seen the form.'}}}});
 let d=await detailView(s,t.id,NOW);assert.equal(d.prepared,null);assert.equal(d.current.text,'Find the sign-up page');
 d=await giveToBear(s,null,t.id,NOW,{researcher:fakeSearch()});assert.equal(d.prepared.title,'Where to sign up');
});

test('the background gets a sign-up ready without a due date',async()=>{
 const s=await person();await setUp(s,{places:{places:[{id:'p1',name:'Woolworths',kind:'supermarket',lat:-21.1,lng:149.1,radiusM:150,address:'1 Main Rd, Andergrove QLD 4740'}]}});
 const t=await dropAndFind(s);const r=fakeSearch();
 await prepareAhead(s,{provider:null,researcher:r},NOW);
 assert.equal(r.asked.length,1);assert.match(r.asked[0],/near Andergrove QLD 4740/);
 assert.equal((await s.get('tasks',t.id)).rre.execution.prepared.links[0].url,page.url);
});
