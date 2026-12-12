// Signing someone up for a club, team, class or lessons ("sign up for a netball club for my daughter"). A checklist of what to
// have ready is no help here: what she needs is the right club's own sign-up page. So Bear puts together what it already knows
// (the sport or activity, a club she has named anywhere in Bear, her suburb from her saved address or places, her child's
// school, the child's age) and searches for that page. If it can't work out where to look, or the search finds nothing it can
// stand behind, Bear suggests nothing rather than something generic or someone else's club.
//
// What goes into the search: the activity, the club's name, a suburb, state and postcode, a school's name, an age and
// "girl"/"boy". Never a name of hers or her child's, never a street address.
import type {Profile,Task} from '../domain/types.ts';
import type {Prepared} from './plan.ts';
import type {Finding,Researcher} from '../services/lookup.ts';
import {DAILY_LOOKUPS} from '../services/lookup.ts';
import {webCallsLeft} from '../ai/spend.ts';
import {stamp,type BearStore} from '../store/store.ts';
import type {AIInference} from '../domain/types.ts';
import {formatAU} from '../domain/dates.ts';
import {providerName} from '../ai/models.ts';

const ACT='netball|footy|aussie rules|afl|auskick|football|soccer|futsal|rugby(?: league| union)?|league tag|cricket|blast cricket|basketball|hockey|tennis|swim(?:ming)?(?: lessons| squad| club)?|nippers|little athletics|athletics|gymnastics|calisthenics|dance|ballet|jazz ballet|hip hop|karate|taekwondo|jiu[- ]?jitsu|judo|martial arts|kung fu|boxing|scouts|cubs|joeys|girl guides|guides|cheer(?:leading)?|softball|baseball|volleyball|touch footy|touch football|oztag|water polo|surf life ?saving|rowing|sailing|cycling|bmx|skateboarding|horse riding|pony club|golf|squash|badminton|table tennis|fencing|archery|climbing|lacrosse|ultimate frisbee|music lessons|piano lessons|guitar lessons|singing lessons|drama|theatre|choir|chess club|coding club|robotics|vacation care|holiday program|holiday camp|yoga|kids yoga|pilates|parkour|ninja warrior|trampolining|tumbling|acrobatics|aerials?|circus|ice skating|roller skating|skating|rollerblading|skiing|snowboarding|surfing|bodyboarding|rock climbing|bouldering|mountain biking|tee[- ]?ball|t-ball|cross country|orienteering|triathlon|dragon boating|kayaking|canoeing|diving|life saving|equestrian|ten pin bowling|lawn bowls|netta|futsal|orchestra|string ensemble|debating|public speaking|lego club|playgroup|kindy gym|kinder gym|swim school|tutoring|kumon|oshc|outside school hours care|before school care|after school care|before and after school care';
const ACTIVITY=new RegExp(`\\b(${ACT})\\b`,'i');
const JOIN=/\b(?:sign(?:\s+\w+){0,2}\s+up|sign-?up|register|registration|enrol|enroll|enrolment|enrollment|join|try ?outs?|trials?|find (?:a|an|the|her|him|them)?\s*(?:\w+\s+){0,2}(?:club|class|classes|team|lessons|squad))\b/i;
const GROUP=/\b(?:club|team|association|academy|lessons?|classes?|squad|program(?:me)?|season|comp(?:etition)?)\b/i;
// Paperwork or a membership she already has, not finding a club: those stay ordinary forms.
const NOT=/\b(?:form|permission|excursion|newsletter|mailing list|email list|gym membership|car|rego|vote|voting|electoral|medicare|centrelink|tax)\b/i;

// Other everyday ways of asking for the same thing: "get Ava into netball", "get the kids started in swimming", "look into
// netball for Ava", "check out dance classes", and just "netball for Ava". Only when the activity is what follows: gear, fees,
// a game or a draw after it ("look for netball shoes", "check out the netball draw") are something else.
// The activity is put in lower case first, so a capitalised word next to it can only be a club's name ("into Rebels netball").
const ACT_ANY=new RegExp(`\\b(?:${ACT})\\b`,'gi');
const actLower=(s:string)=>s.replace(ACT_ANY,x=>x.toLowerCase());
// Not only the activities above: anything she calls lessons, classes, a club, a team or a squad is one ("violin lessons",
// "pottery classes", "Lego club", "maths tutoring"). One or two plain words before it; never "the", "her", "Ava's" or "into".
const KIND_OF_GROUP='lessons?|classes|class|clubs?|teams?|squads?|tutoring|programs?|programmes?|academy|clinics?|workshops?|courses?';
const NOT_A_NAME='the|a|an|her|his|my|our|their|your|this|that|these|those|next|last|into|in|for|at|with|about|out|up|to|of|and|or|on|from|get|getting|look|looking|check|find|sign|join|started|back|some|any|new';
const NAMED_GROUP=`(?:(?!(?:${NOT_A_NAME})\\b)[A-Za-z-]+\\s+){1,2}?(?:${KIND_OF_GROUP})`;
const ANY_ACT=`(?:(?:${ACT})|${NAMED_GROUP})`;
const GROUP_ACTIVITY=new RegExp(`(?:^|\\s)(${NAMED_GROUP})\\b`,'i');
// The activity in what she wrote: one from the list, else what she calls lessons, classes or a club ("violin lessons").
export function activityIn(text:string):string|null{
 // The fuller of the two when one holds the other: "maths tutoring" over "tutoring", "dance classes" over "dance". But a club,
 // team or squad is for the sport itself: "a netball club" is "netball", so the club's own name can be found beside it.
 const act=ACTIVITY.exec(text)?.[1]||null;const group=GROUP_ACTIVITY.exec(text)?.[1]||null;
 const fuller=!!act&&!!group&&group.length>act.length&&group.toLowerCase().includes(act.toLowerCase())&&!/(?:clubs?|teams?|squads?)$/i.test(group);
 const a=fuller?group:act||group;
 return a?a.toLowerCase().replace(/\s+/g,' '):null;
}
const NOT_JOINING='shoes|boots|uniforms?|kit|bag|gear|togs|bathers|goggles|racquets?|rackets?|bats?|balls?|bibs?|dress|costume|leotard|mouthguard|shin ?pads|pads|socks|fees?|money|costs?|prices?|photos?|games?|match(?:es)?|draw|fixtures?|results|scores?|stats|carnival|tickets?|tournament|grand final|finals?|presentation|party|trophy|schedule|roster|duty|times|mat|helmet|wetsuit|tutu|instrument|books?|teacher|homework|concert|recital|concert|excursion';
// Between the verb and the activity: "a", "the", "junior", "girls'", or a club's name in capitals.
const BEFORE=`(?:(?:a|an|the|some)\\s+)?(?:(?:[Uu]nder[- ]?\\d+s?|[Uu]\\d+s?|junior|juniors|girls[’']?|boys[’']?|kids[’']?|local|winter|summer|after[- ]school|weekend|[A-Z][\\w’'&.-]*)\\s+){0,2}?`;
const AFTER=`\\b(?!\\s+(?:${NOT_JOINING})\\b)`;
const GET_INTO=new RegExp(`\\b[Gg]et(?:ting)?\\s+(?:[\\w’'-]+\\s+){0,3}?(?:into|back\\s+into|started\\s+(?:in|at|with|on))\\s+${BEFORE}${ANY_ACT}${AFTER}`);
const LOOK_INTO=new RegExp(`\\b(?:[Ll]ook(?:ing)?\\s+(?:into|at|for)|[Cc]heck(?:ing)?\\s+out|[Ff]ind(?:ing)?\\s+out\\s+about|[Ee]nquir(?:e|ing)\\s+about|[Ii]nquir(?:e|ing)\\s+about|[Rr]esearch(?:ing)?)\\s+${BEFORE}${ANY_ACT}${AFTER}`);
// The whole note is just the activity and who it's for: "Netball for Ava", "swimming lessons for the kids next term".
const WHO=`(?:my|our|the)\\s+(?:daughter|son|kids|children|child|girls|boys|girl|boy|twins|eldest|youngest|little one)|her|him|them|([A-Z][a-z’'-]+(?:\\s+(?:and|&)\\s+[A-Z][a-z’'-]+)?)`;
const BARE=new RegExp(`^\\s*(?:(?:[Aa]|[Aa]n|[Ss]ome|[Tt]he)\\s+)?((?:(?:[Uu]nder[- ]?\\d+s?|U\\d+s?|u\\d+s?|junior|juniors|girls[’']?|boys[’']?|kids[’']?|winter|summer|[A-Z][\\w’'&.-]*)\\s+){0,2})${ANY_ACT}(?:\\s+(?:club|team|lessons|classes|class|squad|program(?:me)?))?(?:\\s*(?:,|and|&|or)\\s*${ANY_ACT}(?:\\s+(?:club|team|lessons|classes|class|squad|program(?:me)?))?)?\\s+for\\s+(?:${WHO})(?:\\s+(?:this|next)\\s+(?:season|term|year|winter|summer))?\\s*[.!?]*\\s*$`);
const MONTHS=new Set(['January','February','March','April','May','June','July','August','September','October','November','December']);
function justForSomeone(text:string):boolean{
 const m=BARE.exec(actLower(text));if(!m)return false;
 // Not a day, a term or a month ("Netball for Saturday", "Saturday netball for Ava" is a game, not a sign-up).
 const words=[...(m[1]||'').split(/\s+/),...(m[2]||'').split(/\s+/)].filter(Boolean);
 return !words.some(w=>COMMON.has(w)||MONTHS.has(w));
}

export const isPaperwork=(text:string)=>NOT.test(text);
// The wording a judgement is about: her title and her own words. Change either and Bear asks again.
export const signUpKey=(t:{title:string;sorted?:{originalInput?:string}|null})=>`${t.title}|${t.sorted?.originalInput||''}`;
type Judged={title:string;sorted?:{originalInput?:string}|null;signUp?:Task['signUp']};
// Bear's AI read this wording as a sign-up (lib/bear/rre/signup-ai.ts).
export const aiSignUp=(t:Judged)=>!!t.signUp?.is&&t.signUp.for===signUpKey(t);
// A sign-up by the rules, or by Bear's AI for the wording as it stands. Every caller that has the task uses this.
export const isSignUpTask=(t:Judged)=>isSignUp(t.title,t.sorted?.originalInput||'')||aiSignUp(t);

// Pass the title and what she originally said separately when there are both: "Netball for Ava" has to be the whole of one.
export function isSignUp(...parts:string[]):boolean{
 const text=parts.join(' ');if(NOT.test(text))return false;
 if(JOIN.test(text)&&(ACTIVITY.test(text)||GROUP.test(text)))return true;
 const t=actLower(text);return GET_INTO.test(t)||LOOK_INTO.test(t)||parts.some(justForSomeone);
}

// What she'll have once it's done, from her own words: "Get Ava into netball" and "Look into netball for Ava" -> "netball for
// Ava", "Sign up for a netball club for my daughter" -> "a netball club for your daughter".
export function signedUpFor(title:string):string{
 const c=title.replace(/\s+/g,' ').replace(/[.!?]+$/,'').trim();
 const got=/^get(?:ting)?\s+(.+?)\s+(?:into|back\s+into|started\s+(?:in|at|with|on))\s+(.+)$/i.exec(c);
 const s=got?`${got[2]} for ${got[1]}`:c.replace(/^(?:look(?:ing)?\s+(?:into|at|for)|check(?:ing)?\s+out|find(?:ing)?\s+out\s+about|enquir(?:e|ing)\s+about|inquir(?:e|ing)\s+about|research(?:ing)?)\s+/i,'')
  .replace(/^(?:sign(?:\s+\w+)?\s+up|register|enrol|enroll|join|find)\s+(?:for\s+|in\s+|to\s+|with\s+)?/i,'');
 // "Netball for Ava" reads as "netball for Ava"; a name ("Rebels", "Auskick", "Nippers") keeps its capital.
 const first=/^[A-Za-z]+/.exec(s)?.[0]||'';
 const ordinary=/^(?:a|an|the|some|junior|juniors|girls|boys|kids|local|winter|summer)$/i.test(first)||(ACTIVITY.test(first)&&!PROPER.test(first));
 return (ordinary?s.charAt(0).toLowerCase()+s.slice(1):s).replace(/\bmy\b/gi,'your');
}
const PROPER=/^(?:auskick|nippers|joeys|cubs|scouts|guides|afl)$/i;

export interface SignUpHints{activity:string|null;club:string|null;said:string|null;place:string|null;placeFrom:'address'|'places'|'said'|'connection'|null;school:string|null;age:number|null;gender:'girl'|'boy'|null}

const STOP=new Set(['a','an','the','her','his','my','our','their','your','local','new','junior','juniors','girls','boys','kids','kid','child','children','some','any','for','to','up','at','in','with','and','or','winter','summer','spring','autumn','next','this','sign','join','register','enrol','enroll','find','u','under']);
const COMMON=new Set(['I','Mum','Dad','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','Term','Christmas','Easter','Sign','Join','Find','Register','Enrol','Get','Book','Need','Look','Check']);
const cap=(s:string)=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');

// A club she named: "Rebels netball club", "the Rebels", "netball at Rebels", "Mackay Netball Association".
// A name is only taken when its words are really capitalised and sit right beside the activity, so "Sign Ava up for netball"
// is not a club called "Ava Netball", and a child's name after "for" ("netball for Ava") is never taken for a club.
const SUFFIX='club|team|association|academy|centre|center|inc';
export function clubIn(text:string,activity:string|null,people:string[]=[]):string|null{
 const own=(w:string)=>people.some(p=>p&&w.toLowerCase().split(/\s+/).includes(p.toLowerCase()));
 const isAct=(w:string)=>new RegExp(`^(?:${ACT})$`,'i').test(w);
 const nameOk=(w:string|undefined)=>!!w&&w.length>=3&&!w.split(/\s+/).some(x=>STOP.has(x.toLowerCase())||COMMON.has(x)||isAct(x))&&!own(w);
 const act=activity?esc(activity):`(?:${ACT})`;
 // The activity and "club"/"team" written in lower case, so only the name itself is matched by its capitals.
 const t=text.replace(new RegExp(`\\b(?:${act})\\b`,'gi'),x=>x.toLowerCase()).replace(new RegExp(`\\b(?:${SUFFIX})\\b`,'gi'),x=>x.toLowerCase());
 const a=act.toLowerCase();
 // Capitalised name right before the activity: "Rebels Netball Club", "North Mackay Netball".
 for(const m of t.matchAll(new RegExp(`\\b((?:[A-Z][\\w'’&.-]+\\s+){0,2}[A-Z][\\w'’&.-]+)\\s+(${a})(?:\\s+(${SUFFIX}))?\\b`,'g'))){
  const words=m[1].split(/\s+/);while(words.length&&!nameOk(words[0]))words.shift();// "Sign Rebels netball" -> "Rebels"
  if(words.length&&nameOk(words.join(' ')))return `${words.join(' ')} ${cap(m[2])}${m[3]?` ${cap(m[3])}`:''}`;}
 // Lower case, but plainly a name because "club" or "team" follows: "rebels netball club".
 for(const m of t.matchAll(new RegExp(`\\b([A-Za-z][\\w'’-]+)\\s+(${a})\\s+(club|team|association|academy)\\b`,'g')))
  if(nameOk(m[1]))return `${cap(m[1])} ${cap(m[2])} ${cap(m[3])}`;
 // "at/with/join the Rebels".
 const m=/\b(?:at|with|join)\s+(?:the\s+)?([A-Z][\w'’&.-]+(?:\s+[A-Z][\w'’&.-]+){0,3})/.exec(text);
 if(m){const name=m[1].split(/\s+/).filter(w=>!COMMON.has(w)).join(' ');if(name&&nameOk(name))return name;}
 return null;
}

// "12 Smith St, North Mackay QLD 4740, Australia" -> "North Mackay QLD 4740". Only ever the suburb, state and postcode.
const STATES='NSW|VIC|QLD|SA|WA|TAS|NT|ACT|New South Wales|Victoria|Queensland|South Australia|Western Australia|Tasmania|Northern Territory|Australian Capital Territory';
export function suburbOf(address:string|null|undefined):string|null{
 if(!address)return null;
 const m=new RegExp(`(?:^|,)\\s*([A-Za-z][A-Za-z' -]{1,40}?)\\s+(${STATES})\\b\\.?\\s*(\\d{4})?`,'i').exec(address);
 const street=new RegExp(`\\b(?:st|street|rd|road|ave|avenue|dr|drive|ct|court|pl|place|cres|crescent|lane|ln|hwy|highway|pde|parade|tce|terrace|way|cl|close|blvd)\\.?\\s+([A-Za-z][A-Za-z' -]{1,40}?)\\s+(${STATES})\\b\\.?\\s*(\\d{4})?`,'i');
 const m2=m&&!/\d/.test(m[1])?m:street.exec(address)||m;
 if(!m2)return null;return finish(m2);
}
function finish(m:RegExpExecArray):string|null{
 const suburb=m[1].trim().replace(/^\d+\s+/,'');
 if(/\b(?:st|street|rd|road|ave|avenue|dr|drive|ct|court|pl|place|cres|crescent|lane|ln|hwy|highway|pde|parade|tce|terrace|way|cl|close|blvd)$/i.test(suburb))return null;
 return `${suburb} ${m[2].toUpperCase().length<=3?m[2].toUpperCase():m[2]}${m[3]?` ${m[3]}`:''}`;
}

export function signUpHints(task:Pick<Task,'title'|'notes'|'location'>&{sorted?:{originalInput?:string}|null;signUp?:Task['signUp']},profile:Pick<Profile,'family'|'formFacts'|'places'>,otherText:string[]=[],approx:string|null=null):SignUpHints{
 // Kept as separate sentences: run together, "Netball for Ava" + "netball for Ava" would read as a club called "Ava Netball".
 const own=[task.title,task.sorted?.originalInput,task.notes].filter(Boolean).join('; ');
 // The activity in her words, else what Bear's AI read it as ("Ava wants to try kendo" -> kendo).
 const activity=activityIn(own)||(aiSignUp(task)?task.signUp?.activity||null:null);
 const fam=profile.family||[];const names=fam.map(f=>f.name);
 // The club: named in this job first, then anywhere else she mentioned the same activity.
 let club=clubIn(own,activity,names);
 if(!club&&activity)for(const t of otherText){if(new RegExp(`\\b${esc(activity)}\\b`,'i').test(t)){club=clubIn(t,activity,names);if(club)break;}}
 // Where: her saved address, then the suburb most of her saved places are in, then a place on the job itself.
 const subs=(profile.places?.places||[]).map(p=>suburbOf(p.address)).filter((s):s is string=>!!s);
 const most=subs.sort((a,b)=>subs.filter(x=>x===b).length-subs.filter(x=>x===a).length)[0]||null;
 // Then a suburb she said alongside the activity ("Rebels netball, North Mackay"), then roughly where her connection is.
 const said=[own,...otherText.filter(t=>activity&&new RegExp(`\\b${esc(activity)}\\b`,'i').test(t))].map(placeSaid).find(Boolean)||suburbOf(task.location)||null;
 const fromAddr=suburbOf(profile.formFacts?.address);
 const place=fromAddr||most||said||approx||null;
 const placeFrom=fromAddr?'address':most?'places':said?'said':approx?'connection':null;
 // Who it's for: a child named in the job, else the only child (or the only one of the right age group, if said).
 const kids=fam.filter(f=>f.relation==='child');
 const named=kids.find(k=>k.name&&new RegExp(`\\b${esc(k.name)}\\b`,'i').test(own));
 const child=named||(kids.length===1?kids[0]:null);
 const gender=/\b(?:daughter|girls?|her)\b/i.test(own)?'girl':/\b(?:son|boys?|his)\b/i.test(own)?'boy':null;
 const school=child?.school||(kids.length&&kids.every(k=>k.school===kids[0].school)?kids[0].school:null)||null;
 // What she typed when Bear asked which club or suburb: used as she wrote it.
 const told=(task.notes||'').replace(/\s+/g,' ').trim().slice(0,120)||null;
 return {activity,club,said:told,place,placeFrom,school,age:child?.age??null,gender};
}

// "in North Mackay", "near Andergrove", "…netball club, North Mackay": a place she named beside the activity.
export function placeSaid(text:string):string|null{
 // A trailing ", North Mackay" first; then "in/near/around X" ("at X" is usually the club or the courts, not the suburb).
 const m=/,\s*([A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){0,2})(?:\s+(NSW|VIC|QLD|SA|WA|TAS|NT|ACT))?(?:\s+\d{4})?\s*[.!]?\s*$/.exec(text)||/\b(?:in|near|around)\s+([A-Z][a-z'’-]+(?:\s+[A-Z][a-z'’-]+){0,2})(?:\s+(NSW|VIC|QLD|SA|WA|TAS|NT|ACT))?\b/.exec(text);
 if(!m)return null;const name=m[1].split(/\s+/).filter(w=>!COMMON.has(w)).join(' ');
 if(!name||new RegExp(`\\b(?:${ACT})\\b`,'i').test(name)||/\b(?:Club|Team|Association|Academy|School|Park|Oval|Courts?|Centre|Center)$/.test(name))return null;
 return m[2]?`${name} ${m[2]}`:name;
}
// Only worth searching when Bear knows where to look: a club's name, or an area. Otherwise it would only find someone else's.
// The goal is how to join, the way a person would find it: the club's own registration if there is one, otherwise a way to
// contact the club (often listed on the local association's club-contacts page, or the club's Facebook page).
// "violin lessons", "tutoring", "after school care" already say what to join; "netball" becomes "a netball club".
const SAYS_WHAT=new RegExp(`(?:${KIND_OF_GROUP}|care|oshc|playgroup|school|gym|kumon|camp)$`,'i');
const ONE_OF=/(?:club|team|squad|class|program|programme|course|academy|clinic|workshop)$/i;
const an=(w:string)=>/^[aeiou]/i.test(w)?`an ${w}`:`a ${w}`;
const joinable=(a:string)=>ONE_OF.test(a)?an(a):SAYS_WHAT.test(a)?a:/^(?:scouts|cubs|joeys|girl guides|guides)$/i.test(a)?an(`${a} group`):an(`${a} club`);
export function signUpQuestion(h:SignUpHints):string|null{
 if(!h.club&&!h.place&&!h.school&&!h.said)return null;
 const what=h.activity||'this activity';
 const sport=what.replace(/\s+(?:clubs?|teams?|squads?)$/i,'');// "footy team" -> the local footy association
 const near=h.place?` near ${h.place}`:h.school?` near ${h.school}`:'';
 const who=h.age?`, for a ${h.age}-year-old${h.gender?` ${h.gender}`:''}`:h.gender?`, for a ${h.gender}`:'';
 return `Find out how to join ${h.club?h.club:h.activity?joinable(what):'a local club or activity that suits'}${h.club&&h.activity&&!new RegExp(esc(h.activity),'i').test(h.club)?` (${what})`:''}${near}, Australia${who}`
  +`${h.said?` (the person said: "${h.said.replace(/"/g,"'")}")`:''}. Search the way a local parent would: the club's name and suburb, and ${!h.activity?'the local council\'s list of sport and activity clubs':SAYS_WHAT.test(sport)?`any local listing of ${what} providers`:`the local ${sport} association`}, `
  +`which usually lists its clubs with contact details. Open the most useful pages (up to three): the association's club list or contacts page, the club's own website, the club's Facebook page.\n`
  +`Best is the club's own online registration (their website, or PlayHQ, MySideline, TeamApp). If there isn't one, a direct way to contact the club counts: `
  +`the club's email, phone, or its Facebook page to message. ${h.club?'Only answer about that club.':`Only clubs in that area; give the closest one or two.`} `
  +`If you can find neither a registration page nor a way to contact the club, say found is false.\n`
  +`In "answer", in two or three plain sentences: name the club, then exactly how to join (register at their page, or email the address you found, or message their Facebook page), `
  +`and the cost, age groups and when registrations close if a page states them. Write any email address exactly as the page shows it.\n`
  +`sourceUrls: the registration page or the club's own page first (its Facebook page counts), then the page where you found the contact details. `
  +`"date": the day registrations close, only if a page states it.`;
}

// One search, within the same daily allowance as every other lookup, recorded (counts and token use only).
export type SearchOutcome={finding:Finding|null;why:'found'|'nothing'|'limit'|'off'|'error';detail?:string;pages?:string};
// It may open up to three pages as well, so it needs room for about three ordinary calls in today's limit.
export async function searchSignUp(store:BearStore,researcher:Researcher|null,question:string,today:string,now:Date,ms=170000):Promise<SearchOutcome>{
 if(!researcher)return {finding:null,why:'off'};
 const since=now.getTime()-24*3600e3;
 const used=(await store.list('ai_inferences',{where:[{column:'service',value:'WebLookup'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;
 if(used>=DAILY_LOOKUPS||await webCallsLeft(store,now)<3)return {finding:null,why:'limit'};
 const started=Date.now();
 try{
  let timer:ReturnType<typeof setTimeout>|undefined;
  const r=await Promise.race([researcher(question,today,{read:3}),new Promise<null>(res=>{timer=setTimeout(()=>res(null),ms);})]).finally(()=>clearTimeout(timer));
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'WebLookup',provider:providerName(),model:r?.model||'',promptHash:'signup-2',rawOutput:{found:!!r?.finding,searches:r?.searches??0},latencyMs:Date.now()-started,ok:!!r,error:r?null:'timeout',usage:r?.usage||null})).catch(()=>null);
  return r?{finding:r.finding,why:r.finding?'found':'nothing',pages:r.pages||''}:{finding:null,why:'error',detail:'it took too long'};
 }catch(e){
  // What went wrong, briefly (an error status and type, never the question or anything of hers), so she can pass it on.
  const err=e as {status?:number;name?:string;message?:string};
  const detail=(err.status?`${err.status} `:'')+(err.name||'error')+(err.message?`: ${err.message}`:'');
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'WebLookup',provider:providerName(),model:'',promptHash:'signup-2',rawOutput:null,latencyMs:Date.now()-started,ok:false,error:`lookup_failed: ${detail}`.slice(0,300)})).catch(()=>null);
  return {finding:null,why:'error',detail:err.status?`error ${err.status}`:(err.name||'error')};
 }
}

export const SIGNUP_TITLE='Where to sign up';
const EMAIL=/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
// The enquiry she can send (Bear never sends it). Who it's for is said by age and girl/boy only, never a name.
// A club's own name, fit to greet ("CYMS Ipswich Swim Club"), or null. A description of what she's after ("Ipswich swim club
// for an 11-year-old", "a local netball club") is not a name: the message then just says "Hi there".
const SMALL=new Set(['and','of','the','for','at','on','de','&']);
export function clubName(s:string|null|undefined):string|null{
 if(!s)return null;
 const c=s.replace(/\s+/g,' ').trim().replace(/\s+(?:for|near|in|around|close to|with)\b.*$/i,'').replace(/[\s.,;:!?–-]+$/,'').trim();
 if(!c||c.length>60||c.split(' ').length>7||/\d+\s*-?\s*(?:year|yr)s?\b/i.test(c)||/^(?:a|an|the|local|any|nearby|some)\b/i.test(c))return null;
 // Every main word starts with a capital (or is an initialism), as a name would.
 if(!c.split(' ').every(w=>SMALL.has(w.toLowerCase())||/^[A-Z0-9'’(]/.test(w)))return null;
 return c;
}
export function enquiryFor(h:SignUpHints,rawClub:string|null,to:string,from:string):{to:string;subject:string;body:string}{
 const club=clubName(rawClub);const act=h.activity||'the club';const kid=`${h.age?`${h.age}-year-old `:''}${h.gender==='girl'?'daughter':h.gender==='boy'?'son':'child'}`;
 return {to,subject:`Joining ${club||act}`,body:`Hi ${club||'there'},\n\nI’d like to sign my ${kid} up for ${h.activity||'the club'} this coming season. Could you let me know how to register, what age group they’d be in, the cost, and when and where training is?\n\nThanks${from?`,\n${from}`:''}`};
}
// What she sees. Found: the club, how to join (its page, or its email or Facebook page), and an enquiry ready to send.
// Not found: one honest line, no generic advice.
export function signUpPrepared(h:SignUpHints,outcome:SearchOutcome|null,at:string,from=''):Prepared{
 const found=outcome?.finding||null;
 if(found){
  const lines=[found.answer,found.date?`Registrations close: ${formatAU(found.date,'weekday')} ${formatAU(found.date,'short')} (check the page)`:''].filter(Boolean);
  const said=EMAIL.exec(found.answer)?.[0].replace(/[.]+$/,'')||'';
  // An email address is only filled in when it is on a page Bear actually opened; otherwise she's told to check it first.
  const email=said&&(outcome?.pages||'').toLowerCase().includes(said.toLowerCase())?said:'';
  if(said&&!email)lines.push(`Bear couldn’t confirm ${said} on a page it opened, so check it on the club’s page before you send.`);
  const club=h.club||found.subject||null;
  const label=(s:{title:string;url:string})=>/facebook\.com/i.test(s.url)?'Facebook page':s.title.slice(0,48);
  return {kind:'form',title:SIGNUP_TITLE,at,lines,draft:enquiryFor(h,club,email,from),
   links:found.sources.slice(0,3).map((s,i)=>({label:`${i===0?'Open':'Also'}: ${label(s)}`,url:s.url})),
   note:`Bear found this online${h.placeFrom==='connection'&&h.place?` near ${h.place} (worked out roughly from your internet connection)`:''} and hasn’t checked it’s the right club, age group or season for you. Bear doesn’t send, sign up or pay for anything.`};
 }
 const aWhat=h.activity?joinable(h.activity):'a club';const what=aWhat.replace(/^an? /,'');
 const where=`${h.club?` for ${h.club}`:''}${h.place?` near ${h.place}`:''}`;
 const note=!outcome?`Bear doesn’t know which ${what} or which area yet, so it hasn’t guessed.`
  :outcome.why==='limit'?`Bear has reached today’s limit on web searching (it keeps your costs capped), so it hasn’t searched. Give it to Bear again tomorrow.`
  :outcome.why==='off'?`Searching the web isn’t switched on, so Bear hasn’t suggested anything.`
  :outcome.why==='error'?`Bear couldn’t search just now${outcome.detail?` (${outcome.detail})`:''}, so it hasn’t suggested anything. Give it to Bear again in a little while.`
  :`Bear looked for how to join ${aWhat}${where} (a sign-up page, or the club’s email or Facebook page) but didn’t find one it could stand behind, so it hasn’t suggested anything.`;
 return {kind:'note',title:SIGNUP_TITLE,at,lines:[],links:[],note,...(outcome?.why==='limit'?{limit:true}:{})};
}
export const isSignUpMiss=(p:Prepared|null|undefined)=>!!p&&p.title===SIGNUP_TITLE&&!p.links.length;
// The search runs after Bear has answered (a phone may give up on a request that takes minutes); this marks it as running.
export const SEARCH_WINDOW_MS=5*60e3;
export const searchingPrepared=(at:string):Prepared=>({kind:'note',title:SIGNUP_TITLE,at,lines:[],links:[],searching:at,
 note:'Bear is looking for how to join: the club’s sign-up page, or its email or Facebook page. This can take a minute or two.'});
export const isSearching=(p:Prepared|null|undefined,now:Date)=>!!p?.searching&&now.getTime()-Date.parse(p.searching)<SEARCH_WINDOW_MS;
// A search that never came back (the server stopped it): said plainly, and giving it to Bear again starts a new one.
export const searchStalled=(p:Prepared,at:string):Prepared=>({...p,searching:null,at,note:'Bear didn’t finish looking (it ran out of time), so it hasn’t suggested anything. Give it to Bear again to have another go.'});

// Roughly where she is, from the headers Vercel adds to each request (worked out from her connection's IP address). Only in
// Australia, only a city and state, used for this one search and never stored.
export function approxPlace(h:{get(n:string):string|null}):string|null{
 if(h.get('x-vercel-ip-country')!=='AU')return null;
 let city=h.get('x-vercel-ip-city');const region=h.get('x-vercel-ip-country-region');
 try{city=city?decodeURIComponent(city):null;}catch{city=null;}
 if(!city||!/^[A-Za-z' .-]{2,40}$/.test(city))return null;
 return region&&/^[A-Z]{2,3}$/.test(region)?`${city} ${region}`:city;
}
