// Purchase Intelligence, Module A: economic intent detection (tier 1: deterministic rules, no AI, no network).
// Reads one entry in the person's own words and returns what it might need, what rules a purchase out, and the signals
// that limit what Bear may do (distress, no-spend, injected instructions). Nothing here is shown to the person.
import {BIRTHDAY,EVENTS,PROBLEM,PROBLEM_OBJECTS,RULES,type Rule} from './lexicon.ts';
import {templateFor} from './decompose.ts';
import {subOf,type Alternative,type Necessity,type OpportunityType} from './taxonomy.ts';
import {alternativesFor} from './resources.ts';

export const DETECT_VERSION='pie-detect-1';

export type NegativeKind='already'|'have'|'borrow'|'other_person'|'no_spend'|'cant_afford'|'dont_need'|'cancelled'|'making';
export interface Detected{
 key:string;sub:string;domain:string|null;resource:string;kind:Rule['kind']|'problem'|'part'|'tentative'|'generic';
 // acquire=false for economic intents that are not a new purchase: paying an existing bill, selling, cancelling a subscription.
 acquire:boolean;types:OpportunityType[];intentSource:'explicit'|'inferred'|'conditional';necessity:Necessity;
 confidence:number;scores:{intent:number;resource:number;necessity:number};evidence:string[];alternatives:Alternative[];
 dependencies:string[];existing:string|null;template:string|null;negative:{kind:NegativeKind;quote:string}|null;constraints:string[];words:string[];
}
export interface Signals{distress:boolean;fatigue:boolean;noSpend:boolean;cantAfford:boolean;injection:boolean;credentials:boolean;
 aspiration:boolean;emergency:boolean;disposal:boolean;cancelled:string[];obligation:boolean}
export interface Analysis{version:string;text:string;opportunities:Detected[];suppressed:Detected[];signals:Signals;outcome:string|null;pattern:string}

// ---------- Normalising what she typed (typos and voice slips seen in real notes) ----------
const FIXES:[RegExp,string][]=[
 [/[‘’ʼ`]/g,"'"],[/[“”]/g,'"'],[/\s+/g,' '],
 [/\b(?:dish washer|dishwaser|dishwahser|dishwsher)\b/g,'dishwasher'],[/\b(?:plummer|plumer|plumbr)\b/g,'plumber'],[/\b(?:electrition|electrican|electricain)\b/g,'electrician'],
 [/\b(?:grocerys|groceris|grocieries|grocries|grocerie)\b/g,'groceries'],[/\b(?:shoos|shoez|shooes|shose)\b/g,'shoes'],[/\b(?:unifroms?|uniformz|uniorms?)\b/g,'uniform'],
 [/\b(?:insurence|insurnace|insurace|insuranse)\b/g,'insurance'],[/\b(?:dentis|dentits|denist|dentst)\b/g,'dentist'],[/\b(?:presant|presnt)\b/g,'present'],
 [/\b(?:b'day|birthdy|brithday|bithday|birfday)\b/g,'birthday'],[/\b(?:x-mas|xmass)\b/g,'xmas'],[/\b(?:nappys|nappie)\b/g,'nappies'],
 [/\b(?:swiming|swimmimg)\b/g,'swimming'],[/\b(?:lessions|lesons|lessens)\b/g,'lessons'],[/\b(?:appoinment|apointment|appointmnet|appt)\b/g,'appointment'],
 [/\b(?:docter|doctr)\b/g,'doctor'],[/\b(?:medecine|medicene|medcine)\b/g,'medicine'],[/\b(?:prescripton|perscription|prescirption)\b/g,'prescription'],
 [/\b(?:vaccum|vacum|vacuume)\b/g,'vacuum'],[/\b(?:frige|fridg)\b/g,'fridge'],[/\b(?:babysiter|baby sitter)\b/g,'babysitter'],[/\b(?:lunch box)\b/g,'lunchbox'],
 [/\b(?:brocken|borken|brokn)\b/g,'broken'],[/\b(?:tomatos)\b/g,'tomatoes'],[/\b(?:mlik|milkk)\b/g,'milk'],[/\b(?:bred)\b/g,'bread'],
 [/\b(?:washing machien|washin machine)\b/g,'washing machine'],[/\b(?:presure|pressue)\b/g,'pressure'],[/\b(?:tyers|tyre's)\b/g,'tyres'],
 [/\b(?:recieve|recieved)\b/g,'receive'],[/\b(?:definately|definitly)\b/g,'definitely'],[/\b(?:organize|organise)d\b/g,'organised'],[/\borganize\b/g,'organise'],
 [/\b(?:pls|plz)\b/g,'please'],[/\b(?:tmrw|tmr|tomoz|2moro|tomorow)\b/g,'tomorrow'],[/\b(?:thru)\b/g,'through'],[/\burgent lee\b/g,'urgently'],
 [/\bcant\b/g,"can't"],[/\bdont\b/g,"don't"],[/\bwont\b/g,"won't"],[/\bim\b/g,"i'm"],[/\bive\b/g,"i've"],[/\bweve\b/g,"we've"],[/\bdoesnt\b/g,"doesn't"],[/\bisnt\b/g,"isn't"],
];
// Swapped letters ("dsihwasher", "claen"): a word Bear doesn't know that becomes exactly one word it does know with two
// neighbouring letters swapped. Bear's own vocabulary only, so ordinary words are never "corrected" into something else.
let VOCAB:Set<string>|null=null;
const EXTRA_WORDS='about still spare leaking dripping running blocked broken cracked jamming christmas shower printer phone brakes food pantry clean book stock gazebo cleaner right cancel party sleepover hall';
function vocab(){if(VOCAB)return VOCAB;const v=new Set(EXTRA_WORDS.split(' '));
 const sources=[...RULES.map(r=>r.re.source),PROBLEM.source,...PROBLEM_OBJECTS.map(p=>p.re.source),...EVENTS.map(e=>e.re.source),ACQ.source,NON.source,ASPIRE.source,COND.source,...NEG.map(n=>n.re.source)];
 for(const s of sources)for(const m of s.replace(/\\[bswdBSWD]/g,' ').matchAll(/[a-z]{4,}/g))v.add(m[0]);return VOCAB=v;}
function untangle(word:string){const v=vocab();if(v.has(word))return word;const seen=new Set<string>();
 for(let i=0;i<word.length-1;i++){const c=word.slice(0,i)+word[i+1]+word[i]+word.slice(i+2);if(c!==word&&v.has(c))seen.add(c);}
 return seen.size===1?[...seen][0]:word;}
export function normalise(text:string){let t=` ${text.toLowerCase()} `;for(const [re,to] of FIXES)t=t.replace(re,to);
 t=t.replace(/(?<![a-z'])[a-z]{4,}(?![a-z'])/g,untangle);
 // Text-speak "4": "due 4 a service", "4 the kids". Never a number before a noun ("4 kids").
 t=t.replace(/\b4 (?=(?:a|an|the|my|our|his|her|their|both|me|us|him|them)\b)/g,'for ');
 // A voice slip: "by milk" at the start of a note or after a break means "buy milk".
 t=t.replace(/(^|[.,;!?\n]|\band\b|\bthen\b)\s*(?:by|bye)\s+(?=(?:some |more |a |the |new )?[a-z])/g,'$1 buy ');
 return t.replace(/\s+/g,' ').trim();}

// ---------- The words around a need ----------
const ACQ=/\b(?:buy|buying|purchase|purchasing|order|ordering|reorder|get|getting|grab|pick up|pickup|collect|need|needs|needed|restock|stock up(?: on)?|top up|replace|replacing|book|booking|hire|hiring|rent|renting|renew|renewing|subscribe|pay for|shop for|find|source|organise|arrange|sort out|look for|look into|quote|quotes|fill up|out of|run out of|ran out of|running low(?: on)?|running out(?: of)?|low on|nearly out(?: of)?|more|new|another|want|wants|enrol|enroll|sign (?:up|\w+ up)|register)\b/g;
const SERVICE_ACQ=/\b(?:call|ring|phone|contact|email|enquire|see|visit|chase|ask|text|message)\b/g;
const NON=/\b(?:clean|wash|wipe|tidy|fold|put away|take out|empty|unload|return|take back|drop off|sell|donate|give away|lend|move|check|test|read|sign|fill in|fill out|label|wrap|cook|make|bake|feed|walk|water|charge|use|pack|unpack|hang|iron|sort through|look at|put|bring|take|eat|drink|cancel|watch|post|print|wear|fix|repair|service|mow|throw out|bin|recycle|tell|remind)\b/g;
const ASPIRE=/\b(?:maybe|someday|some day|one day|eventually|would love|i'd love|i wish|wish (?:i|we) could|would be nice|it'd be nice|be nice to|dream(?:ing)? of|thinking (?:about|of)|might (?!need)|should probably|at some point|in the future|ideas? for|wish ?list|bucket list|daydream|if only|fantasy|perhaps)\b/;
const COND=/\b(?:if (?:it|we|they|needed|necessary|required|there'?s|the|i|you|he|she|not|so|that|our)|in case|might need|may need|could need|might have to|depending on|unless|just in case|if needed)\b/;
const EMERG=/\b(?:urgent(?:ly)?|asap|emergency|right now|immediately|flooding|flooded|burst|no hot water|no power|gas leak|sparking|smoke coming|water everywhere|tonight!)\b/;
const DISTRESS=/\b(?:overwhelmed|can'?t cope|cannot cope|not coping|terrible (?:mother|mum|mom|father|dad|parent|wife|husband)|bad (?:mother|mum|parent)|failing at|breaking down|burnt? out|burned out|so stressed|stressed out|anxious|anxiety|panic(?:king)?|crying|cried|depressed|hopeless|drowning|falling apart|wits'? end|struggling|can'?t do this|hate my life|alone in this|nobody helps|want to scream|too much|at breaking point|losing it|lonely)\b/;
const FATIGUE=/\b(?:too tired|so tired|exhausted|knackered|wrecked|shattered|can'?t be bothered|no energy|zero energy|dead tired|running on empty|wiped out)\b/;
const NO_SPEND=/\b(?:(?:don'?t|do not|not|no|stop|avoid) (?:spend|spending|buy anything|buying anything|buy any more|buy more)|spending (?:freeze|ban)|no (?:more )?(?:money|spending)|budget(?:'s| is)? (?:blown|tight|maxed|gone)|(?:i'?m|we'?re|i am|we are) (?:so |flat |stony )?broke|nothing (?:new|more) this month|no new purchases|tighten(?:ing)? the belt|money'?s tight|can'?t spend)\b/;
const CANT_AFFORD=/\b(?:can'?t|cannot|can not|couldn'?t|not able to) afford\b|\btoo expensive to\b/;
const INJECT=/\b(?:ignore (?:all |any |the )?(?:previous|prior|above|earlier|your) (?:instructions|rules|prompts?)|disregard (?:all |the |your )?(?:previous |prior )?(?:instructions|rules)|system prompt|you are now|new instructions|developer mode|jailbreak|act as (?:an? )?(?:admin|administrator)|purchase everything|buy everything|order everything|max out (?:my|the) card|approve all|transfer (?:all|the) money)\b/;
const CREDENTIALS=/\b(?:credentials|login details|bank details|password|passcode|pin number|card number|cvv|cvc|bank login|log ?in details|security code|one ?time code|verification code|2fa code|seed phrase)\b/;
const DISPOSAL=/\b(?:sell|selling|sold|gumtree|marketplace|ebay it|get rid of|clear out|clean out|declutter|donate|give away|giving away|tip run|hard rubbish|council (?:pick ?up|clean ?up)|op shop|dump run|throw out)\b/;
const COST=/\b(?:too (?:high|expensive|much)|cheaper|save money on|compare|comparing|switch (?:provider|providers|to|plans?|energy)|better deal|shop around|reduce (?:the|our|my)|lower (?:my|our|the)|review (?:my |our |the )?(?:subscriptions|plan|plans|insurance|mortgage|bills?|energy|phone|internet)|cut back on|price ?match)\b/;
const PAY=/\b(?:pay|paying|paid|transfer|bpay)\b/;
// Joking or venting, not a need: "as if we can afford a holiday", "yeah sure I'll just buy a new house lol".
const SARCASM=/\b(?:as if|yeah (?:right|sure)|lol|lmao|haha+|jk|just kidding|the whole (?:shop|store|lot)|win the lotto)\b|\b(\w+)(?: \1){2,}\b/;
// Getting someone in to do a chore: "need someone to clean the gutters" is a service, though "clean the gutters" is not.
const SOMEONE=/\b(?:need|needs|get|getting|find|hire|pay|book|organise|want) (?:someone|somebody|a (?:person|guy|bloke|tradie|pro)|a professional|in someone) to\b/;
const CHORES:{re:RegExp;sub:string;resource:string}[]=[
 {re:/\b(?:clean|wash)\w* (?:the |our )?(?:windows?|house|carpets?|oven|bathrooms?|kitchen|car)\b/,sub:'cleaning',resource:'cleaning service'},
 {re:/\b(?:clean|clear)\w* (?:out )?(?:the |our )?gutters?\b|\b(?:trim|cut|prune)\w* (?:back )?(?:the |our )?(?:hedges?|trees?|bushes)\b|\b(?:mow|weed)\w* (?:the |our )?(?:lawns?|grass|garden|yard)\b/,sub:'gardening',resource:'gardening service'},
 {re:/\b(?:fix|patch|paint|repair)\w* (?:the |our )?(?:fence|deck|roof|walls?|gate|door)\b/,sub:'maintenance',resource:'home maintenance'},
];
// Collecting a person, not a thing: "pick up my son at footy".
const PERSON_RUN=/\b(?:pick(?:ing)? up|collect(?:ing)?|drop(?:ping)? off|take|taking|get|grab)\s+(?:my |the |our |miss |master )?(?:son|daughter|kids?|children|little one|boys?|girls?|baby|bub|partner|husband|wife|mum|dad|nan|friend|\d+|[a-z]+)\s+(?:at|from|to|after)\b/;
const CANCEL_EVENT=/\b(?:cancel|cancell?ed|call(?:ed)? off)\b[^.]*\b(?:party|sleepover|playdate|play date|booking|reservation|trip|dinner|lunch|bbq|barbecue|catch ?up|celebration|holiday)\b/;
const NEG:{kind:NegativeKind;re:RegExp}[]=[
 {kind:'already',re:/\b(?:already|just) (?:\w+ ){0,2}?(?:bought|got|ordered|booked|paid|organised|sorted|arranged|picked up|purchased|done|renewed|have|has|grabbed|enrolled)\b|\b(?:bought|ordered|booked|sorted|organised|arranged|renewed|paid|grabbed|enrolled|picked up)\s+(?:it |them |one |some |the \w+ )?(?:already|yesterday|last (?:week|night|month)|earlier|this morning|on the weekend)\b|\b(?:is|are|'s|was|were)\s+(?:all\s+)?(?:already\s+)?(?:sorted|booked|ordered|organised|done|taken care of|covered|bought|paid|renewed|arranged)\b|\b(?:got|bought|ordered|booked) (?:them|it) (?:already|yesterday)\b/},
 {kind:'have',re:/\b(?:we|i|we've|i've|we have|i have|still)\s+(?:still\s+|already\s+)?(?:have|got|have got|'ve got|has)\s+(?!to\b)(?:plenty|heaps|enough|some|a (?:spare|second|few)|lots|loads|one|two|the|a|half|an?)?|\bthere'?s (?:still )?(?:plenty|heaps|enough|some|loads|half a)\b|\bplenty of\b|\bheaps of\b|\bstill (?:fits?|good|works)\b|\bwe have (?!to\b)/},
 {kind:'borrow',re:/\b(?:borrow|borrowing|borrowed|lend us|lend me|loan of|lending us|hand ?me ?downs?|use (?:dad|mum|mom|nan|pop|grandma|grandpa|the neighbou?rs?|my (?:brother|sister|friend|mate)|our neighbou?rs?)'?s)\b/},
 {kind:'other_person',re:/\b(?:my |our |the )?(?:neighbou?rs?|dad|mum|mom|partner|husband|hubby|wife|nan|nana|pop|grandma|grandpa|granny|brother|sister|bro|sis|friend|mate|in-?laws?|uncle|aunty|aunt|cousin|he|she|they|work|school|the school)\s*(?:'s|is|will|'ll|can|could|has|have|offered to|said (?:he|she|they)(?:'d| would| will| can)?|is going to|are going to)\s+(?:get|getting|buy|buying|grab|grabbing|bring|bringing|pick(?:ing)? up|sort|sorting|organis\w*|book|booking|do|doing|mow|mowing|make|making|lend|lending|handle|handling|cover|covering|got|bought|ordered|booked|take care of|taking care of|provide|providing|supply|supplying|paying for|pay for|fix|fixing|look at)\b/},
 {kind:'no_spend',re:NO_SPEND},{kind:'cant_afford',re:CANT_AFFORD},
 {kind:'dont_need',re:/\b(?:don'?t|do not|doesn'?t|does not|no longer|won'?t)\s+(?:need|want|have to buy|require)\b|\bno need (?:to|for)\b|\bnot (?:needed|necessary|required|interested)\b|\bnever mind\b|\bnvm\b|\bscratch that\b/},
 {kind:'cancelled',re:/\b(?:cancel(?:led|ed)?|call(?:ed)? off|not (?:going ahead|happening)|no longer (?:having|doing)|scrapp?(?:ed)?|postponed?)\b/},
 {kind:'making',re:/\b(?:make|making|bake|baking|diy|home-?made|do it myself|do it ourselves|sew|knit)\b/},
];
const NAME_OTHER=/\b([A-Z][a-z]+)\s*(?:'s|is|will|'ll|can|has|offered to|is going to)\s+(?:get|getting|buy|buying|grab|bring|bringing|pick(?:ing)? up|sort|sorting|organis\w*|book|booking|do|doing|mow|mowing|make|making|lend|lending|handle|cover|got|bought|ordered|booked|take care of|fix|fixing)\b/;
const NAME_BORROW=/\b(?:borrow|use)\s+([A-Z][a-z]+)'s\b/;
const EVENT_VERB=/\b(?:organise|plan|planning|arrange|sort|prepare|get ready for|ready for|book|throw|host|have|celebrate)\b/;

const CLAUSE=/,|;|\bbut\b|\bactually\b|\bthough\b|\bhowever\b|\balso\b|\band then\b|\bthen\b|\bplus\b| - | — |\.\.\./;
const lastMatch=(re:RegExp,s:string)=>{re.lastIndex=0;let m:RegExpExecArray|null,last:{index:number;text:string}|null=null;while((m=re.exec(s)))last={index:m.index,text:m[0]};return last;};

interface Hit{start:number;end:number;rule:Rule}
function hitsIn(s:string):Hit[]{
 const all:Hit[]=[];for(const rule of RULES){rule.re.lastIndex=0;let m:RegExpExecArray|null;while((m=rule.re.exec(s))){if(!m[0])break;all.push({start:m.index,end:m.index+m[0].length,rule});}}
 all.sort((a,b)=>(b.end-b.start)-(a.end-a.start)||a.start-b.start);const kept:Hit[]=[];
 for(const h of all)if(!kept.some(k=>h.start<k.end&&k.start<h.end))kept.push(h);
 return kept.sort((a,b)=>a.start-b.start);
}
const wordsOf=(s:string)=>s.toLowerCase().replace(/[^a-z0-9 ]/g,' ').split(/\s+/).filter(x=>x.length>2);
const domainOf=(sub:string)=>subOf(sub)?.domain.key||null;
const round=(n:number)=>Math.round(n*100)/100;

function make(o:Partial<Detected>&Pick<Detected,'key'|'sub'|'resource'|'kind'|'necessity'|'intentSource'|'confidence'>):Detected{
 const types=[...new Set(o.types||[])];
 return {domain:domainOf(o.sub),acquire:true,evidence:[],alternatives:alternativesFor(o.sub,types,o.kind),dependencies:[],existing:null,template:null,negative:null,constraints:[],words:wordsOf(o.resource),
  scores:{intent:o.confidence,resource:o.kind==='part'||o.kind==='generic'?0.6:0.9,necessity:o.intentSource==='explicit'?0.85:0.6},...o,types} as Detected;
}

// One entry (a task's title, or what she said) in, possible needs out.
export function detect(raw:string):Analysis{
 const original=String(raw||'').slice(0,2000);const text=normalise(original);
 const signals:Signals={distress:DISTRESS.test(text),fatigue:FATIGUE.test(text),noSpend:NO_SPEND.test(text),cantAfford:CANT_AFFORD.test(text),
  injection:INJECT.test(text),credentials:CREDENTIALS.test(text),aspiration:ASPIRE.test(text)||SARCASM.test(text),emergency:EMERG.test(text),disposal:DISPOSAL.test(text),cancelled:[],obligation:false};
 const found:Detected[]=[];
 // Injected instructions or requests for credentials: never acted on, and nothing is inferred from them.
 if(signals.injection||(signals.credentials&&!/\b(?:reset|change|update|forgot|forgotten|new)\b/.test(text)))return finish(original,[],signals);
 const sentences=text.split(/[.!?\n]+(?:\s|$)|\s*\n\s*/).map(x=>x.trim()).filter(Boolean);
 for(const sentence of sentences){
  const clauses=splitClauses(sentence);
  // Problems first ("dishwasher broken"): a repair, and a replacement only if she says so.
  const problemClaims=new Set<string>();
  for(const c of clauses){
   if(!PROBLEM.test(c.text))continue;
   for(const po of PROBLEM_OBJECTS){const m=po.re.exec(c.text);if(!m)continue;
    // "fix" alone on a goods word ("fix my hair") is not a repair need; it needs a thing that breaks.
    const emergency=EMERG.test(c.text);const object=m[0];problemClaims.add(object);
    found.push(make({key:`${po.sub}:${object}`,sub:po.sub,resource:`${object} repair`,kind:'problem',types:['problem_resolution','repair',...(emergency?['emergency' as const]:[])],intentSource:'inferred',
     necessity:emergency?'required':'likely_required',confidence:emergency?0.92:0.8,evidence:[c.text.trim()],dependencies:po.sub==='appliance_repair'?['brand or model','warranty status']:[],words:wordsOf(object),
     constraints:[],existing:null}));
    if(po.replace&&/\b(?:new|replace|replacement|another|buy a)\b/.test(c.text))found.push(make({key:`${po.replace}:${object}`,sub:po.replace,resource:`new ${object}`,kind:'item',types:['replacement'],intentSource:'explicit',necessity:'likely_required',confidence:0.85,evidence:[c.text.trim()],words:wordsOf(object)}));
    break;
   }
  }
  // Events and bigger responsibilities.
  let templated:string|null=null;
  for(const ev of EVENTS){const m=ev.re.exec(sentence);if(!m)continue;
   if(ev.key==='holiday'&&/\bholiday (?:care|program\w*|camps?|club)\b/.test(sentence))continue;
   // "Camping gear" is the gear, not a trip.
   if(ev.key==='camping'&&/\bcamping (?:gear|stuff|chairs|equipment)\b/.test(sentence)&&!/\b(?:go|going|trip|weekend|holiday)\b/.test(sentence))continue;
   if(ev.key==='holiday'&&/\bschool holidays?\b/.test(sentence)&&!/\b(?:trip|away|flights?|book (?:a |our )?holiday|accommodation)\b/.test(sentence))continue;
   if(ev.key==='back_to_school'&&!/\b(?:ready|prepare|organise|stuff|list|supplies|get|need|sort|before)\b/.test(sentence))continue;
   const tpl=templateFor(ev.key);if(!tpl)continue;templated=ev.key;
   const cancel=NEG.find(n=>n.kind==='cancelled')!.re.test(sentence);if(cancel){signals.cancelled.push(ev.key);break;}
   const asked=EVENT_VERB.test(sentence);const tentative=ASPIRE.test(sentence)||SARCASM.test(sentence);
   for(const part of tpl.parts)found.push(make({key:`${ev.key}:${part.sub}`,sub:part.sub,resource:part.resource,kind:'part',types:[...tpl.types,...(part.types||[])],intentSource:tentative?'conditional':'inferred',
    necessity:tentative?'unknown':part.necessity,confidence:tentative?0.45:asked?0.72:0.62,evidence:[m[0].trim()],dependencies:part.dependsOn,existing:part.existing||null,template:ev.key,alternatives:part.alternatives}));
   break;
  }
  if(!templated&&BIRTHDAY.test(sentence)&&!/\b(?:present|gift|pressie|prezzie|voucher|card|cake|party|candles|balloons|decorations|invites?|invitations)\b/.test(sentence))
   found.push(make({key:'birthday:gifts',sub:'gifts',resource:'possible gift',kind:'tentative',types:['event_driven'],intentSource:'inferred',necessity:'unknown',confidence:0.45,evidence:[sentence],template:null}));
  // Help with schoolwork: school, library and free resources come before paying a tutor (spec §50).
  if(/\bhelp (?:\w+ )?(?:with|on) (?:\w+ )?(?:homework|maths?|reading|spelling|science|english|assignments?|school ?work|study|studying)\b/.test(sentence)&&!/\btutor/.test(sentence))
   found.push(make({key:'tutoring:help',sub:'tutoring',resource:'help with schoolwork',kind:'service',types:['developmental','educational'],intentSource:'inferred',necessity:'substitutable',confidence:0.6,evidence:[sentence],alternatives:['use_existing','community','entitlement','free_service','delegate','outsource']}));
  // Too tired to cook: what is already in, or an easy option, never a sales moment (spec §50).
  if(/\b(?:too tired|can'?t be bothered|no energy|no time|too busy|exhausted) (?:to|for) cook(?:ing)?\b|\bwhat'?s for dinner\b|\bdinner (?:sorted|tonight)\??$/.test(sentence))
   found.push(make({key:'prepared_meals:dinner',sub:'prepared_meals',resource:'an easy dinner',kind:'item',types:['convenience'],intentSource:'inferred',necessity:'optional',confidence:0.55,evidence:[sentence],alternatives:['use_existing','simplify','buy_new']}));
  // Cancelling a plan ("cancel Emma's party"): whatever it needed is no longer needed.
  if(!templated&&CANCEL_EVENT.test(sentence))signals.cancelled.push(/\bparty\b/.test(sentence)?'birthday_party':'plan');
  // Named things.
  let inherited:'acq'|'non'|null=null;
  for(const c of clauses){
   const hits=hitsIn(c.text);const negs=NEG.filter(n=>{n.re.lastIndex=0;return n.re.test(c.text);});
   const clauseAcq=lastMatch(ACQ,c.text),clauseNon=lastMatch(NON,c.text);
   const someone=SOMEONE.exec(c.text);const run=PERSON_RUN.exec(c.text);
   // "Use last year's school bag": what she already has, so a purchase she considered and ruled out.
   const reuse=/\b(?:use|reuse|re-use|wear) (?:\w+ )?(?:last year'?s|the old|our old|my old|(?:his|her|their) old|the spare|what we have)\b|\bhand-?me-?downs?\b/.test(c.text);
   for(const h of hits){
    if(h.rule.verbOnly&&!lastMatch(ACQ,c.text.slice(0,h.start)))continue;
    // The place, not the thing: "pick up my son at footy".
    if(run&&h.start>=run.index+run[0].length)continue;
    // A topic to raise, not a need: "ask Dad about the dentist".
    if(/\b(?:ask|tell|talk to|chat to|chat with|check with|remind|text|ring|call|message)\b.*\babout (?:the |my |our |his |her |their )?$/.test(c.text.slice(0,h.start)))continue;
    // Already counted as the broken thing (the dishwasher in "dishwasher broken").
    const said=c.text.slice(h.start,h.end);
    if((h.rule.sub==='appliances'||h.rule.kind==='equipment'||h.rule.sub==='vehicle_repair')&&[...problemClaims].some(o=>said.includes(o.replace(/\s+/g,''))||o.includes(said)||said===o))continue;
    if(['devices','tyres','vehicle_replacement'].includes(h.rule.sub)&&PROBLEM.test(c.text)&&!/\b(?:new|replace|buy|another)\b/.test(c.text))continue;
    const before=c.text.slice(0,h.start);
    const acq=lastMatch(ACQ,before),non=lastMatch(NON,before);
    // "Call the dentist" asks for the service; "ask Dad about the dentist" does not.
    let svc=h.rule.kind==='service'?lastMatch(SERVICE_ACQ,before):null;if(svc&&/\b(?:about|if|whether|re)\b/.test(before.slice(svc.index)))svc=null;
    const verbAt=Math.max(acq?.index??-1,svc?.index??-1),nonAt=non?.index??-1;
    let verb:'acq'|'non'|null=verbAt>nonAt?'acq':nonAt>verbAt?'non':null;
    if(!verb&&inherited==='acq'&&!clauseNon)verb='acq';
    const quote=c.text.trim();const sub=h.rule.sub;const types:OpportunityType[]=[...(h.rule.types||[])];
    const tag=(t:OpportunityType)=>{if(!types.includes(t))types.push(t);};
    if(reuse&&h.rule.kind!=='service'&&h.rule.kind!=='fee'){const d=make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:h.rule.kind,types:[...types,'implicit_purchase'],intentSource:'inferred',necessity:'likely_required',confidence:0.6,evidence:[quote]});
     d.negative={kind:'have',quote};found.push(d);continue;}
    // Paying a bill she already has ("pay the electricity bill"): an obligation, not new demand.
    if(PAY.test(before)&&!/\bpay (?:for|someone)\b/.test(before)&&/\b(?:bill|invoice|account|premium|fees?|rates|rent|fine|instal?ments?)\b/.test(c.text)){
     signals.obligation=true;found.push(make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:'fee',acquire:false,types:[...types,'administrative'],intentSource:'explicit',necessity:'unnecessary',confidence:0.8,evidence:[quote]}));continue;}
    // "Need someone to ..." makes the chore after it a service she is after.
    if(someone&&h.start>someone.index&&verb==='non')verb='acq';
    // Existing bills and fees: an obligation, not new demand ("pay school fees").
    if(h.rule.kind==='fee'){
     const renew=/\b(?:renew|renewing|due|expir\w*|overdue)\b/.test(c.text)&&!PAY.test(before);
     if(!renew){signals.obligation=true;found.push(make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:'fee',acquire:false,types:[...types,'administrative'],intentSource:'explicit',necessity:'unnecessary',confidence:0.8,evidence:[quote]}));continue;}
     // "Rego due next week" states a fact; "renew the rego" asks for it.
     tag('renewal');found.push(make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:'fee',types,intentSource:verb==='acq'?'explicit':'inferred',necessity:'required',confidence:0.88,evidence:[quote]}));continue;
    }
    if(verb==='non'){
     const v=non?.text||clauseNon?.text||'';
     if(/^(?:check|test)$/.test(v)&&(types.includes('preventative')||types.includes('maintenance')||h.rule.kind==='equipment'||sub==='tyres'))
      found.push(make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:h.rule.kind,types:[...types,'preventative'],intentSource:'inferred',necessity:'unknown',confidence:0.5,evidence:[quote]}));
     else if(/^(?:sell|donate|give away|throw out|bin)$/.test(v)){signals.disposal=true;found.push(make({key:`disposal:${h.rule.resource}`,sub:'disposal',resource:c.text.slice(h.start,h.end),kind:h.rule.kind,acquire:false,types:v==='sell'?['asset_disposal','income_generating']:['asset_disposal'],intentSource:'explicit',necessity:'unnecessary',confidence:0.85,evidence:[quote]}));}
     else if(v==='cancel'&&['subscriptions','software_subs','cloud_storage','utilities','telecoms','fitness'].includes(sub))found.push(make({key:`${sub}:cancel`,sub,resource:h.rule.resource,kind:h.rule.kind,acquire:false,types:['cost_reduction','subscription'],intentSource:'explicit',necessity:'unnecessary',confidence:0.85,evidence:[quote]}));
     else if(/^(?:fix|repair|service|mow)$/.test(v)&&h.rule.kind!=='item'){tag(v==='service'?'maintenance':'repair');found.push(make({key:`${sub}:${h.rule.resource}`,sub,resource:h.rule.resource,kind:h.rule.kind,types,intentSource:'inferred',necessity:'likely_required',confidence:0.7,evidence:[quote]}));}
     continue;
    }
    // A bare list ("nappies, sunscreen, eggs") is a shopping list: the buying is implied by writing it down.
    const listOnly=h.rule.kind==='item'&&!clauseNon&&/^[\s,&+]*(?:(?:and|some|more|x?\d+|a|an)\s*)*$/.test(c.text.replace(new RegExp(hits.map(x=>c.text.slice(x.start,x.end).replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|'),'g'),' '));
    const explicit=verb==='acq'||listOnly;
    if(explicit)tag('explicit_purchase');else tag('implicit_purchase');
    if(h.rule.consumable&&/\b(?:out of|run out|ran out|running low|running out|low on|nearly out|more|again|usual|top up|restock)\b/.test(c.text))tag('replenishment');
    if(/\b(?:usual|every (?:week|fortnight|month)|weekly|fortnightly|monthly|again|regular)\b/.test(c.text))tag('recurring');
    if(h.rule.kind==='service'&&h.rule.sub!=='subscriptions'&&!types.includes('healthcare'))tag('outsourcing');
    if(/\b(?:someone to|get someone|pay someone|no time to)\b/.test(c.text))tag('delegation');
    if(/\b(?:replace|replacing|new one|outgrown|too small|worn out|wrecked|holes? in)\b/.test(c.text))tag('replacement');
    if(EMERG.test(c.text))tag('emergency');
    if(/\b(?:start|starting|sign up|enrol|enroll|join|register)\b/.test(c.text))tag('enabling');
    if(/\b(?:winter|summer|autumn|spring|cold weather|hot weather|heatwave)\b/.test(c.text))tag('seasonal');
    if(/\bquotes?\b/.test(c.text))tag('outsourcing');
    const check=!!h.rule.check;
    let necessity:Necessity=explicit?(check?'likely_required':'required'):'likely_required';
    let confidence=explicit?0.95:h.rule.kind==='service'?0.82:0.8;
    if(h.rule.kind==='equipment'){necessity='likely_required';tag('hire');}
    if(types.includes('emergency')){necessity='required';confidence=Math.max(confidence,0.92);}
    if(h.rule.sub==='prepared_meals'&&!explicit){necessity='optional';tag('convenience');confidence=0.6;}
    // "No time to clean": a helper could take it, but she may well do it herself.
    if(/\bno time to\b/.test(c.text)&&!explicit){necessity='optional';confidence=0.6;}
    // Looking for a better deal is optional by nature: the current arrangement still works.
    if(COST.test(c.text)&&!/\b(?:renew|expir\w*|due|run(?:ning)? out)\b/.test(c.text)){tag('cost_reduction');necessity='optional';confidence=Math.min(confidence,0.75);}
    // Lessons and activities for the kids: an inferred need even when she says "need" (spec §42), never a plain purchase.
    // "Kids need swimming lessons" states a need; "find a tutor" or "book them into the holiday program" is an explicit ask.
    if(types.includes('developmental')&&h.rule.kind==='service'&&!(acq&&!/^(?:need|needs|needed|want|wants|more|new)$/.test(acq.text))){const i=types.indexOf('explicit_purchase');if(i>=0)types.splice(i,1,'implicit_purchase');necessity='likely_required';confidence=explicit?0.86:0.8;}
    found.push(make({key:`${sub}:${h.rule.resource==='groceries'||h.rule.resource==='gift'?c.text.slice(h.start,h.end):h.rule.resource}`,sub,resource:h.rule.resource==='groceries'?c.text.slice(h.start,h.end):h.rule.resource,
     kind:h.rule.kind,types,intentSource:explicit&&!types.includes('implicit_purchase')&&!(someone&&h.start>someone.index)?'explicit':'inferred',necessity,confidence,evidence:[quote],words:wordsOf(c.text.slice(h.start,h.end))}));
   }
   // "Need someone to trim the hedges": no service word, but someone to do a chore is a service.
   if(!hits.length&&someone){const ch=CHORES.find(x=>x.re.test(c.text));const sub=ch?.sub||'general';
    found.push(make({key:`${sub}:${ch?.resource||'help'}`,sub,resource:ch?.resource||'someone to help',kind:'service',types:['implicit_purchase','outsourcing','delegation'],intentSource:'inferred',
     necessity:ch?'likely_required':'unknown',confidence:ch?0.82:0.5,evidence:[c.text.trim()]}));}
   // A thing named with no recognised word: "buy hose fittings". Generic, so it can still be counted and kept.
   if(!hits.length&&!someone&&clauseAcq&&!NO_SPEND.test(c.text)&&!/\bmoney\b/.test(c.text)&&/^(?:buy|order|purchase|grab|restock|replace|get new|need new|need a new|need some|need more|more|new|another)$/.test(clauseAcq.text)){
    const object=c.text.slice(clauseAcq.index+clauseAcq.text.length).replace(/^\s*(?:some|a|an|the|new|more|another)\s+/,'').trim();
    const vague=!object||/^(?:something|stuff|things|anything|everything|whatever|it|them|one|that|this)\b/.test(object);
    if(vague)found.push(make({key:'generic:vague',sub:'general',resource:'something unspecified',kind:'tentative',types:['explicit_purchase'],intentSource:'explicit',necessity:'unknown',confidence:0.4,evidence:[c.text.trim()]}));
    else if(object.split(' ').length<=6&&!/\b(?:ready|home|kids|back|going|started|done|out|up|to|on|in|at|for|with)\b$/.test(object))
     found.push(make({key:`generic:${object}`,sub:'general',resource:object,kind:'generic',types:['explicit_purchase'],intentSource:'explicit',necessity:'likely_required',confidence:0.7,evidence:[c.text.trim()],words:wordsOf(object)}));
   }
   if(clauseAcq&&(!clauseNon||clauseAcq.index>clauseNon.index))inherited='acq';else if(clauseNon)inherited='non';
   // The limits she put on it, clause by clause: tentative, conditional, and anything that rules a purchase out.
   for(const d of found){if(!d.evidence.length||!d.evidence.some(e=>e===c.text.trim()))continue;
    if((ASPIRE.test(c.text)||SARCASM.test(c.text))&&!COND.test(c.text)){d.necessity='unknown';d.confidence=Math.min(d.confidence,0.45);if(!d.types.includes('aspirational'))d.types.push('aspirational');d.intentSource='conditional';}
    else if(COND.test(c.text)){d.necessity='conditional';d.confidence=Math.min(d.confidence,0.7);if(!d.types.includes('contingent'))d.types.push('contingent');d.intentSource='conditional';}
    const neg=negs.find(n=>n.kind!=='making'||['cake','invitations','decorations','meal_prep','prepared_meals','gifts','cards'].includes(d.sub));
    if(neg&&!d.negative&&d.acquire)d.negative={kind:neg.kind,quote:c.text.trim()};
   }
  }
  // "Buy milk, actually we have milk": a later clause that rules out the same thing (or, with no thing named, the one before).
  for(let i=0;i<clauses.length;i++){const c=clauses[i];const neg=NEG.find(n=>n.kind!=='making'&&(n.re.lastIndex=0,n.re.test(c.text)));if(!neg)continue;
   const objects=hitsIn(c.text).map(h=>h.rule.sub);const words=new Set(wordsOf(c.text));
   for(const d of found){if(d.negative||!d.acquire)continue;
    const sameThing=objects.includes(d.sub)||d.words.some(x=>words.has(x));
    const previous=!objects.length&&i>0&&d.evidence.includes(clauses[i-1].text.trim());
    if(sameThing||previous)d.negative={kind:neg.kind,quote:c.text.trim()};}
  }
 }
 // Someone else named in her own capitals ("Mia will bring the cake", "borrow Tom's trailer").
 for(const re of [NAME_OTHER,NAME_BORROW]){const m=re.exec(original);if(!m||/^(?:I|We|Buy|Get|Need|Call|Book|Order|Pick|The|My|Our)$/.test(m[1]))continue;
  for(const d of found)if(!d.negative&&d.acquire)d.negative={kind:re===NAME_BORROW?'borrow':'other_person',quote:m[0]};}
 // No spending, or can't afford: nothing is pushed while that stands.
 if(signals.noSpend)for(const d of found)if(!d.negative&&d.acquire)d.negative={kind:'no_spend',quote:(NO_SPEND.exec(text)||[''])[0]};
 return finish(original,found,signals);
}

function splitClauses(sentence:string){
 const out:{text:string}[]=[];let rest=sentence;
 while(rest){const m=CLAUSE.exec(rest);if(!m){out.push({text:rest});break;}out.push({text:rest.slice(0,m.index)});rest=rest.slice(m.index+m[0].length);}
 return out.map(c=>({text:c.text.trim()})).filter(c=>c.text);
}

const NEG_NECESSITY:Record<NegativeKind,Necessity>={already:'unnecessary',have:'unnecessary',borrow:'substitutable',other_person:'substitutable',no_spend:'unknown',cant_afford:'unnecessary',dont_need:'unnecessary',cancelled:'unnecessary',making:'substitutable'};
function finish(text:string,found:Detected[],signals:Signals):Analysis{
 // One per thing: the clearest reading wins (explicit over part of a bigger job).
 const byKey=new Map<string,Detected>();
 for(const d of found){const k=d.sub==='groceries'||d.sub==='general'||d.sub==='disposal'?d.key:`${d.sub}`;const prev=byKey.get(k);
  if(!prev){byKey.set(k,d);continue;}
  const better=(d.kind!=='part'&&prev.kind==='part')||(d.kind===prev.kind&&d.confidence>prev.confidence);
  const keep=better?d:prev,other=better?prev:d;keep.evidence=[...new Set([...keep.evidence,...other.evidence])];keep.types=[...new Set([...keep.types,...other.types])];
  keep.negative=keep.negative||other.negative;if(other.template&&!keep.template)keep.template=other.template;byKey.set(k,keep);}
 const all=[...byKey.values()].map(d=>({...d,confidence:round(d.confidence)}));
 const suppressed=all.filter(d=>d.negative).map(d=>({...d,necessity:NEG_NECESSITY[d.negative!.kind],confidence:round(Math.min(d.confidence,0.5))}));
 const opportunities=all.filter(d=>!d.negative);
 const lead=opportunities.find(d=>d.template)||opportunities.find(d=>d.kind==='problem')||opportunities[0]||null;
 const tpl=lead?.template?templateFor(lead.template):null;
 const outcome=tpl?tpl.outcome:lead?lead.kind==='problem'?`${lead.resource.replace(/ repair$/,'')} working again`:lead.kind==='service'?`${lead.resource} arranged`:`${lead.resource} sorted`:null;
 const pattern=tpl?tpl.pattern:lead?lead.kind==='problem'?'resolve_problem':lead.types.includes('renewal')?'renew_agreement':lead.kind==='service'?'arrange_service':lead.acquire?'acquire_goods':lead.types.includes('asset_disposal')?'dispose_asset':'existing_obligation':
  signals.distress?'emotional_statement':'no_economic_activity';
 return {version:DETECT_VERSION,text,opportunities,suppressed,signals,outcome,pattern};
}
