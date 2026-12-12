// Purchase Intelligence, phase 2: what Bear prepares for a buying job when she asks it to help (Lighten Load → Let's do it,
// or Give it to Bear). Only where Bear has nothing more specific: a quote request she sends herself to a trade, what to have
// ready, the cheaper or free way to check first, and a plain map search. No supplier, price or availability is claimed,
// nothing is sent, booked or paid, and nothing here is shown unless she opened the job herself.
import type {Prepared} from '../rre/plan.ts';
import {flags} from '../flags.ts';
import {normalise} from './detect.ts';
import {PROBLEM_OBJECTS} from './lexicon.ts';
import {evaluate} from './evaluate.ts';
import type {PurchaseOpportunity,PurchaseRecord} from './model.ts';
import {permitted} from './policy.ts';
import {isRequirement} from './taxonomy.ts';

export const ASSIST_VERSION='pie-assist-1';
export const QUOTE_TITLE_PREFIX='A quote request for';
export const TUTOR_TITLE='Before paying for a tutor';
export const HIRE_TITLE_PREFIX='An enquiry for';
// She said she wants to pay someone for it ("need someone to", "book a cleaner"): a quote request, not a note to family.
export const NAMES_A_TRADE=/\b(?:needs?|get|getting|find|hire|book|organise|arrange)\s+(?:(?:a|an|the|our|my|some|two|three|a few)\s+)?(?:someone|somebody|plumber|electrician|sparky|builder|tradie|mechanic|gardener|cleaners?|handyman|carpenter|painter|locksmith|roofer|tiler|arborist|pest control|exterminator|tutor|removalists?|quotes?|window cleaner|gutter cleaner)\b/i;
// Something this module prepared (so research can be added to it rather than skipped).
export const isPurchaseHelp=(p:{title:string})=>p.title.startsWith(`${QUOTE_TITLE_PREFIX} `)||p.title.startsWith(`${HIRE_TITLE_PREFIX} `)||p.title===TUTOR_TITLE;

// Who does it, and what to search for. Only trades and hire, where asking for a quote is the usual next step.
const TRADES:Record<string,{who:string;search:string}>={
 plumbing:{who:'a plumber',search:'plumbers'},electrical:{who:'an electrician',search:'electricians'},
 appliance_repair:{who:'an appliance repairer',search:'appliance repairs'},gardening:{who:'a gardener',search:'gardeners'},
 cleaning:{who:'a cleaner',search:'cleaners'},pest_control:{who:'a pest controller',search:'pest control'},
 vehicle_repair:{who:'a mechanic',search:'mechanics'},vehicle_service:{who:'a mechanic',search:'mechanics'},
 tech_support:{who:'a repair shop',search:'phone and computer repairs'},maintenance:{who:'a handyman',search:'handyman services'},
 renovation:{who:'a builder',search:'builders'},equipment_hire:{who:'a hire shop',search:'equipment hire'},
};
// What she sees as the problem, in a sentence a tradie would understand.
const STATES:[RegExp,string][]=[
 [/\bno hot water\b/,'has no hot water'],[/\bno power\b/,'has no power'],
 [/\bwon'?t (start|turn on|work|drain|spin|heat|cool|flush|close|open|charge)\b/,"won't $1"],
 [/\bkeeps (running|dripping|leaking|jamming|crashing|freezing|dropping out|beeping|tripping|overflowing)\b/,'keeps $1'],
 [/\b(?:leak(?:ing|s|y)?)\b/,'is leaking'],[/\b(?:dripping|drips)\b/,'is dripping'],[/\b(?:blocked|clogged)\b/,'is blocked'],
 [/\bcracked\b/,'is cracked'],[/\bburst\b/,'has burst'],[/\bsparking\b/,'is sparking'],[/\bflood(?:ing|ed)\b/,'is flooding'],[/\btripping\b/,'keeps tripping'],[/\bjamm\w*\b/,'keeps jamming'],
 [/\bmaking (?:an? )?(?:\w+ )?noises?\b|\bsqueak\w*|\bsqueal\w*|\brattl\w*|\bgrinding\b/,'is making a noise'],
 [/\b(?:playing up|on the blink|faulty|on its last legs|giving up)\b/,'is playing up'],
 [/\b(?:broken|broke|busted|stuffed|kaput|dead|died|not working|stopped working|isn'?t working|packed it in|carked it)\b/,'has stopped working'],
];
const PLACES=/\b(kitchen|bathroom|laundry|ensuite|outdoor|garden|front|back|garage|downstairs|upstairs)\s+$/;

/** Is purchase help on? It shows only when she opens a job and asks Bear to help. */
export const assistOn=(env:Record<string,string|undefined>=process.env)=>flags.purchaseIntelligence(env)&&env.BEAR_PURCHASE_ASSIST!=='off';

function lead(r:PurchaseRecord,subs:(s:string)=>boolean):PurchaseOpportunity|null{
 const open=r.opportunities.filter(o=>o.acquire&&isRequirement(o.necessity)&&!['cancelled','declined','deferred','fulfilled','expired'].includes(o.state)&&subs(o.subcategory)
  &&permitted(o.privacyClassification,'prepare',{signals:r.signals}).ok);
 return open.sort((a,b)=>b.confidence-a.confidence)[0]||null;
}

/** Her own reading of this job when it has one (her corrections included), or a fresh one from her words. */
export function readingFor(task:{id:string;title:string;purchase?:PurchaseRecord|null},text:string,now:Date):PurchaseRecord{
 return task.purchase||{...evaluate(text,{taskId:task.id,now}),basis:''} as PurchaseRecord;
}

/** What Bear can prepare for this buying job, or null when there's nothing specific to add. Pure. */
export function purchaseHelp(input:{title:string;text:string;record:PurchaseRecord;name:string;now:Date}):Prepared|null{
 const {record:r}=input;if(r.signals.injection||r.signals.credentials)return null;
 const at=input.now.toISOString();
 const trade=lead(r,s=>s in TRADES);
 if(trade)return quoteRequest(trade,input,at);
 const tutor=lead(r,s=>s==='tutoring');
 if(tutor)return tutorFirst(input,at);
 return null;
}

// A more exact trade when her words say which job it is.
const EXACT:[RegExp,{who:string;search:string}][]=[
 [/\bgutters?\b/,{who:'a gutter cleaner',search:'gutter cleaning'}],[/\bwindows?\b/,{who:'a window cleaner',search:'window cleaners'}],
 [/\bcarpets?\b/,{who:'a carpet cleaner',search:'carpet cleaners'}],[/\b(?:lawns?|mow\w*|grass)\b/,{who:'a lawn mowing service',search:'lawn mowing'}],
 [/\btrees?\b|\blopp\w*/,{who:'an arborist',search:'arborists'}],[/\b(?:end of lease|bond) clean/,{who:'an end-of-lease cleaner',search:'end of lease cleaning'}],
];
// What she wants done, when it isn't something broken.
const SERVICE:Record<string,string>={cleaning:'I’m looking for a cleaner.',vehicle_service:'I’d like to book the car in for a service.',gardening:'I’m looking for help with the garden.',
 plumbing:'I need a plumber.',electrical:'I need an electrician.',maintenance:'I need a few repairs done around the house.',pest_control:'I’m after a pest inspection and treatment.',
 renovation:'I’m looking for a builder.',tech_support:'I need something repaired.',appliance_repair:'I need an appliance repaired.',vehicle_repair:'I need the car looked at.'};

// "Our kitchen tap is leaking", "Our hot water system has burst": the thing and what's wrong with it, in her words.
function problemSentence(said:string):{what:string;phrase:string}|null{
 const state=STATES.find(([re])=>re.test(said));if(!state)return null;
 for(const po of PROBLEM_OBJECTS){const m=po.re.exec(said);if(!m)continue;
  let what=m[0];const after=said.slice(m.index+what.length);const unit=/^\s+(system|unit|heater|screen)\b/.exec(after);if(unit)what+=` ${unit[1]}`;
  const place=PLACES.exec(said.slice(0,m.index))?.[1];if(place&&place!==what)what=`${place} ${what}`;
  return {what,phrase:said.match(state[0])![0].replace(state[0],state[1])};}
 return null;
}

function quoteRequest(o:PurchaseOpportunity,input:{title:string;text:string;record:PurchaseRecord;name:string},at:string):Prepared{
 const said=normalise(input.text);const t=EXACT.find(([re])=>re.test(said))?.[1]||TRADES[o.subcategory];
 const urgent=o.opportunityTypes.includes('emergency')||/\b(?:urgent\w*|asap|emergency)\b/.test(said);
 const hire=o.subcategory==='equipment_hire'?/\b(?:hire|rent)\s+(.{3,60}?)\s*$/i.exec((input.text.split(/(?<=[.!?])\s+/).reverse().find(x=>/\b(?:hire|rent)\b/i.test(x))||input.text).trim().replace(/[.!?]+$/,''))?.[1]:null;
 const p=problemSentence(said);
 let sentence:string,short:string,ask='When could you do it, and roughly what would it cost?';
 if(hire){sentence=`I’d like to hire ${hire}.`;short=`${hire.replace(/^(?:a|an|the) /,'').replace(/\s+(?:for|on|this|next)\b.*$/,'')} hire`;ask='Is it available, and what would it cost?';}
 else if(p){sentence=`our ${p.what} ${p.phrase}. Could you come and take a look?`;short=`${p.what} ${p.phrase.replace(/^(?:is|has|keeps) /,'')}`;}
 else{
  // "Need someone to clean the gutters" → "clean the gutters".
  const job=/\b(?:need|needs|get|getting|book|find|hire|organise|arrange|want)\s+(?:someone|somebody|a (?:person|guy|tradie|pro))\s+to\s+(.{3,80}?)[.!?]*$/.exec(said)?.[1];
  const exact=EXACT.some(([re])=>re.test(said));
  sentence=job?`I’m after someone to ${job}.`:exact?`I’m looking for ${t.who}.`:SERVICE[o.subcategory]||`I’m after ${t.who}.`;short=job||t.search;
 }
 const lines:string[]=[];
 if(urgent&&o.subcategory==='plumbing')lines.push('If water is going everywhere, turn it off at the mains tap first.');
 if(urgent&&o.subcategory==='electrical')lines.push('If anything is sparking or smoking, keep away and switch off at the switchboard only if it’s safe to.');
 if(o.subcategory==='appliance_repair')lines.push('Have ready: the brand and model (usually on a sticker inside the door or on the back).','Check first: if it’s still under warranty, the shop or maker may fix it for free.');
 if(o.subcategory==='vehicle_service')lines.push('Have ready: the make, model and rego. The logbook says which service is due.');
 if(o.subcategory==='vehicle_repair')lines.push('Have ready: the make, model and rego, and any warning light that’s on.');
 if(o.subcategory==='tech_support')lines.push('Check first: it may still be under warranty with the shop or maker.');
 if(['plumbing','electrical','maintenance','pest_control'].includes(o.subcategory)||o.subcategory==='appliance_repair'&&/\b(?:oven|stove|cook ?top|hot water|air ?con|split system)\b/.test(said))
  lines.push('Renting? Your landlord or agent usually arranges repairs, so tell them first.');
 if(/\b(?:new one|replace\w*|another one)\b/.test(said)||r(input.record).some(x=>x.opportunityTypes.includes('replacement')))lines.push('Repair or replace? A quote first helps you decide.');
 lines.push(hire?'Asking two or three places helps you compare.':'Asking two or three for a quote helps you compare.');
 const body=`Hi, ${sentence}${urgent?' It’s urgent.':''} ${ask} Thanks${input.name?`, ${input.name}`:''}`;
 return {kind:'draft',title:`${hire?HIRE_TITLE_PREFIX:QUOTE_TITLE_PREFIX} ${t.who}`,at,lines,
  links:[{label:`Search for ${hire?short:t.search} near you`,url:`https://www.google.com/maps/search/${encodeURIComponent(`${hire?short:t.search} near me`)}`}],
  draft:{to:'',subject:`${hire?'Hire enquiry':'Quote request'}: ${short}`.slice(0,80),body},
  note:`Send it to ${t.who.replace(/^an? /,'a ').replace(/^a ([aeiou])/,'an $1')} you trust, or to a few to compare. Bear hasn’t contacted anyone or checked prices, and it won’t book or pay for anything.`};
}
const r=(rec:PurchaseRecord)=>rec.opportunities.filter(o=>o.acquire&&!['cancelled','declined'].includes(o.state));

// Help with schoolwork: the school and library before paying anyone (spec §50), then an enquiry if she still wants a tutor.
function tutorFirst(input:{title:string;text:string;name:string},at:string):Prepared{
 const child=/\bfor\s+([A-Z][a-z]+)\b/.exec(input.title)?.[1];const who=child&&!/^(?:The|My|Our|Him|Her|Them|Year|Maths|English|Science)$/.test(child)?child:null;
 const rel=/\b(son|daughter)\b/i.exec(input.text)?.[1]?.toLowerCase();
 return {kind:'draft',title:TUTOR_TITLE,at,
  lines:[`Ask ${who?`${who}’s`:'the'} teacher first: they can say what would help most, and whether the school runs a homework club.`,'Your local library may run free homework help.'],
  links:[],draft:{to:'',subject:'Tutoring enquiry',body:`Hi, I’m looking for a tutor for my ${rel||'child'}${who?`, ${who}`:''}. Could you tell me what you offer, your availability and your rates? Thanks${input.name?`, ${input.name}`:''}`},
  note:'If you’d still like a tutor, send this to one or two near you. Bear hasn’t contacted anyone.'};
}

/** For tests and the benchmark: the help Bear would prepare for one entry on its own. */
export function helpForText(text:string,name='',now=new Date('2026-01-01T00:00:00Z')):Prepared|null{
 const record={...evaluate(text,{taskId:'x',now}),basis:''} as PurchaseRecord;
 return purchaseHelp({title:text,text,record,name,now});
}
