// Drop Bear's list recognition: does this capture hold a collection someone would reopen (groceries, Friday's concert, what
// everyone wants from the takeaway), and if so, which of her lists does it belong in? Pure rules, no storage and no AI, so
// every decision can be tested. The catalogue (lists/catalogue.json) is vocabulary for recognising a collection; it is never
// created as lists, shown as a picker, or used to add anything she didn't say.
//
// The order of the rules follows the brief: (1) an explicit instruction wins; (2) split a dump by shared purpose; (3) reuse a
// fitting list or create one, and when two lists fit equally, ask rather than guess; (4) loose tasks keep the normal path;
// (5) a call inside an event list can also show in Phone Calls; (6) follow-ups and corrections use the recent capture.
import catalogue from './catalogue.json' with {type:'json'};
import extraTitles from './extra-titles.json' with {type:'json'};
import {saidDate} from '../services/sorter.ts';
import {statedDate} from '../understand/stated-date.ts';
import {SHOP_FAMILIES,shopKind} from './shop.ts';

export interface RouteList{id:string;title:string;members:string[];preference:boolean}
export interface RecentRoute{listId:string;at:string}
export interface Member{title:string;due:string|null;call:boolean}
export type Group=
 |{action:'create'|'append';listId:string|null;title:string;icon:string;members:Member[];explicit:boolean;why:string;
  /** The sub-list these go under (Gift ideas → "Peter"). */sub?:string|null}
 |{action:'suggest';options:{id:string;title:string}[];title:string;icon:string;members:Member[];why:string}
 |{action:'update';listId:string;match:string;to:string;why:string};
// A loose part goes through Bear's usual reading. listId is set only when she named the list; whole keeps it one task.
export interface Loose{text:string;listId:string|null;whole:boolean}
export type RouteDecision={kind:'none'}|{kind:'route';groups:Group[];loose:Loose[]};
interface Ctx{lists:RouteList[];recent:RecentRoute|null;today:string;now:Date}

const RECENT_MS=45*60000;
const squash=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,'');
const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const STOP=new Set(['the','and','for','with','some','more','list','lists','things','stuff','my','our','your','this','that','next','new','a','an','to','of','on','in','at','it','is','be','get','buy','need','want','order','orders','items','item','time','when','have','organise','organize','permitting','follow','up']);
const tokens=(s:string)=>[...new Set(s.toLowerCase().replace(/[’']s\b/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>2&&!STOP.has(w)))];
const DAYS=/^(monday|tuesday|wednesday|thursday|friday|saturday|sunday|today|tomorrow|tonight|weekend)$/;

// ---------- vocabulary ----------
// Everyday groceries, in local words, so "milk, eggs, bread" is recognised even though the catalogue only lists examples.
const GROCERY=new Set(('milk eggs egg bread butter cheese yoghurt yogurt cream sugar flour rice pasta noodles cereal oats muesli coffee tea '+
 'bananas banana apples apple oranges pears grapes berries strawberries blueberries lemons limes avocado avocados tomatoes tomato potatoes '+
 'onions onion garlic carrots carrot lettuce spinach broccoli cucumber capsicum zucchini mushrooms corn peas beans chicken mince beef lamb '+
 'pork sausages bacon ham salmon tuna prawns fish tofu juice water softdrink soda chips biscuits crackers chocolate snacks jam honey vegemite '+
 'peanut nuts almonds sauce ketchup mayo mayonnaise oil vinegar salt pepper spices cumin paprika stock tins tinned soup wraps rolls tortillas '+
 'loaf sourdough muffins bagels pizza icecream frozen nappies wipes toothpaste shampoo soap detergent dishwashing toilet tissues '+
 'paper towels foil glad bin bags cat dog food biscuits kibble formula baby lunchbox fruit veg vegetables meat bread '+
 'lasagne lasagna spaghetti penne fettuccine linguine gnocchi ravioli tortellini macaroni couscous quinoa lentils chickpeas hummus '+
 'pesto passata parmesan mozzarella ricotta feta haloumi halloumi cheddar brie custard jelly scones crumpets pastry yeast cocoa '+
 'milo weetbix cornflakes granola sultanas raisins dates lettuce celery pumpkin kale beetroot leeks herbs coriander parsley basil '+
 'mint ginger chilli steak schnitzel drumsticks thighs fillets nuggets dumplings stirfry curry paste coconut mangoes mango '+
 'kiwi watermelon peaches plums nectarines cherries pineapple').split(/\s+/));
// One grocery thing on its own ("buy fresh lasagne sheets", "get my wife to pick up milk"). The last word is the thing, so
// "printer paper" or "bed sheets" aren't groceries; words that are only grocery in company are left out.
const ALONE_NOT=new Set(['paper','stock','toilet','dog','cat','baby','glad','frozen','bags','tins','water','oil','salt','pepper','sauce','food','formula','soap','dates','mint','pastry']);
const GROCERY_PAIR=/\b(?:lasagne|lasagna|pasta|filo|puff)\s+sheets\b|\b(?:cat|dog)\s+food\b|\btoilet\s+paper\b|\bolive\s+oil\b|\bsoy\s+sauce\b|\btomato\s+sauce\b|\bpuff\s+pastry\b/i;
export function groceryOne(t:string):string|null{
 if(/[,;\n]/.test(t))return null;
 const body=t.trim().replace(/[.!]+$/,'')
  .replace(/^(?:[Pp]lease\s+)?(?:(?:[Aa]sk|[Gg]et|[Hh]ave|[Tt]ell)\s+(?:my\s+|the\s+)?(?:partner|husband|wife|hubby|missus|other half|(?!Them\b|Him\b|Her\b|Someone\b|Everyone\b)[A-Z][a-z]+)\s+(?:to|too)\s+)/,'')
  .replace(/^(?:(?:i|we)\s+)?(?:(?:need|have|got)\s+to\s+|must\s+|gotta\s+)?/i,'');
 const m=/^(?:buy|get|grab|pick\s+up|need|order)\s+(?:some\s+|more\s+|a\s+|an\s+|the\s+)?([a-z][a-z'’ -]*)$/i.exec(body);if(!m)return null;
 const thing=m[1].trim();const words=thing.toLowerCase().split(/\s+/);
 if(words.length>4||words.some(w=>/^(?:for|from|at|to|on|by|before|after|tomorrow|today|tonight|this|next|and|or|with)$/.test(w)))return null;
 const last=words[words.length-1];
 if(!GROCERY_PAIR.test(thing)&&(!(GROCERY.has(last)||GROCERY.has(last.replace(/s$/,'')))||ALONE_NOT.has(last)))return null;
 return cap(thing);
}
export const groceryHits=(m:string)=>tokensOf(m).some(w=>GROCERY.has(w)||GROCERY.has(w.replace(/s$/,'')));
const tokensOf=(m:string)=>m.toLowerCase().replace(/[’']s\b/g,'').split(/[^a-z]+/).filter(Boolean);
type CatType={id:string;ctx:string;title:string;m:string[]};
const TYPES=(catalogue as {types:CatType[]}).types;
let INDEX:Map<string,Set<number>>|null=null;
function index(){
 if(INDEX)return INDEX;INDEX=new Map();
 TYPES.forEach((t,i)=>{for(const m of t.m)for(const w of tokens(m)){if(!INDEX!.has(w))INDEX!.set(w,new Set());INDEX!.get(w)!.add(i);}});
 return INDEX;
}
// The catalogue type that two or more of these members point at, if any. Similarity nominates a type; it never adds members.
// Exact examples: when two or more things she said are word-for-word examples of the same list type, that is clear evidence
// they belong together, whether they're things ("phone case, charging cable") or jobs on a checklist.
let EXAMPLES:Map<string,Set<number>>|null=null;
const exNorm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
function examples(){if(EXAMPLES)return EXAMPLES;EXAMPLES=new Map();TYPES.forEach((t,i)=>{for(const m of t.m){const k=exNorm(m);if(!EXAMPLES!.has(k))EXAMPLES!.set(k,new Set());EXAMPLES!.get(k)!.add(i);}});return EXAMPLES;}
export const isExample=(m:string)=>examples().has(exNorm(m));
export function exactType(members:string[]):CatType|null{
 if(members.length<2)return null;const score=new Map<number,number>();
 for(const m of members)for(const i of examples().get(exNorm(m))||[])score.set(i,(score.get(i)||0)+1);
 const best=[...score].sort((a,b)=>b[1]-a[1])[0];return best&&best[1]>=2&&best[1]>=Math.ceil(members.length*0.6)?TYPES[best[0]]:null;
}
export function catalogueType(members:string[]):CatType|null{
 const idx=index();const score=new Map<number,number>();
 for(const m of members){const hit=new Set<number>();for(const w of tokens(m))for(const i of idx.get(w)||[])hit.add(i);for(const i of hit)score.set(i,(score.get(i)||0)+1);}
 const best=[...score].sort((a,b)=>b[1]-a[1])[0];
 return best&&best[1]>=2?TYPES[best[0]]:null;
}

// ---------- families: the kind of collection, and how an existing list is recognised as one ----------
interface Family{key:string;title:string;icon:string;listRe:RegExp;isMember:(m:string)=>boolean}
const GROCERIES:Family={key:'groceries',title:'Groceries',icon:'🛒',
 listRe:/\b(groceries|grocery|shopping|shop|woolies|woolworths|coles|aldi|iga|costco|supermarket|foodworks|harris farm|market|deli|butcher)\b/i,isMember:groceryHits};
const TAKEAWAY:Family={key:'takeaway',title:'Takeaway order',icon:'🥡',
 listRe:/\b(takeaway|take-away|take away|uber ?eats|menulog|doordash|dinner order|food order|everyone wants)\b/i,isMember:()=>false};
function familyOfList(l:RouteList,f:Family){
 if(f.listRe.test(l.title))return true;
 const m=l.members.filter(f.isMember).length;return l.members.length>=2&&m>=Math.ceil(l.members.length*0.6);
}

// ---------- reading the words ----------
const ACTION=/^(buy|get|grab|pick up|borrow|ring|call|phone|email|e-mail|text|message|book|order|pay|ask|return|take|bring|pack|send|make|find|check|organise|organize|sort|clean|fix|wash|drop off|drop|collect|post|print|sign|fill|renew|cancel|remind|tell|see|visit|confirm|chase)\b/i;
const CALL=/^(ring|call|phone)\b/i;
const LEAD=/^(?:(?:i|we)\s+(?:also\s+)?(?:need|want)(?:\s+to\s+(?:get|buy|grab|pick up))?|(?:need|got)\s+to\s+(?:get|buy|grab|pick up)|need|get|buy|grab|pick up|we(?:’|')?re out of|out of|running low on|low on|shopping list|shopping|groceries)\s*[:\-–]?\s+/i;
const EVENT=/\b(camp|camping|concert|party|picnic|trip|holiday|holidays|visit|wedding|excursion|performance|recital|sleepover|birthday|costume|book week|carnival|fete|bbq|barbecue|christening|funeral|move|moving|weekend away|footy|game|match|show|festival|play ?date|playdate|reunion|retreat|launch|presentation|interview|exam|school play|swimming|sports day|formal|graduation|baby shower|hens|bucks|dinner|lunch|brunch|morning tea)\b/i;
const POSSESSIVE=/\b[A-Z][a-z]+[’']s\b/;
// The names of the list types Bear knows (the catalogue, plus the workbook's extensions), so a list said by name is a list.
const LIST_NAMES=new Set([...(catalogue as {types:{title:string}[]}).types.map(x=>squash(x.title)),...(extraTitles as string[]).map(squash)]);
export const isListName=(s:string)=>s.split(/\s+/).length<=14&&LIST_NAMES.has(squash(s));
// A head before a colon that names a list, not a label: "To do:", "Reminder:", "Note:", a day or time, or a person's name.
function namedListHead(h:string){const x=h.trim();
 if(/^(?:can|could|would|will|please|need|i|we|have|remind|don[’']?t|do|make sure|just)\b/i.test(x)||/[?!]/.test(x))return false;
 if(/^(?:to ?do|todo|tasks?|reminders?|notes?|fyi|ps|p\.s|update|urgent|important|re|subject|from|to|date|time|when|where|why|how|what|who|note to self|today|tonight|tomorrow|this week|next week|this weekend|weekend|morning|afternoon|evening|asap)$/i.test(x))return false;
 if(/^(?:mon|tues|wednes|thurs|fri|satur|sun)day\b/i.test(x)||/^\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?$/i.test(x)||/^\d/.test(x))return false;
 if(/^[A-Z][a-z]+$/.test(x)&&!isListName(x)&&!GROCERIES.listRe.test(x))return false;   // "Jo: tofu laksa" is an order, not a list called Jo
 return x.split(/\s+/).length<=12;}
// "Groceries", "do the grocery shop", "weekly shop", "pick up groceries on the way home", "order groceries for Thursday".
// Only when that is the whole capture (plus when or how): anything more is read the usual way.
const SHOP_NOUN='(?:the\\s+)?(?:(?:weekly|big|online|grocery|food|supermarket)\\s+)?(?:groceries|grocery\\s+shop(?:ping)?|food\\s+shop(?:ping)?|weekly\\s+shop|supermarket\\s+(?:run|shop)|grocery\\s+(?:run|order|delivery)|shop)';
const SHOP_RE=new RegExp(`^(?:(?:i|we)\\s+)?(?:(?:need|have|got)\\s+to\\s+|must\\s+|gotta\\s+|should\\s+)?(?:(do|get|buy|grab|pick\\s+up|collect|order|book|sort(?:\\s+out)?|go\\s+to)\\s+)?(?:some\\s+)?(${SHOP_NOUN})(\\s+(?:on\\s+the\\s+way\\s+home|after\\s+work|after\\s+school\\s+pick-?up|online|in\\s+person|at\\s+(?:the\\s+)?[a-z]+|for\\s+[a-z]+(?:\\s+night)?|(?:on\\s+|by\\s+|this\\s+|next\\s+)?(?:mon|tues|wednes|thurs|fri|satur|sun)day|today|tonight|tomorrow|this\\s+(?:week|weekend|afternoon|evening|morning)|before\\s+[a-z0-9: ]+))*\\s*[.!]?$`,'i');
export function groceryShop(t:string):string|null{
 const s=t.trim();const m=SHOP_RE.exec(s);if(!m)return null;
 // "Shop" alone is too vague (a shop for what?): it must say groceries/food/supermarket, or be "the weekly shop".
 if(/^(?:the\s+)?shop$/i.test(m[2].trim())&&!/weekly|grocer|food|supermarket/i.test(s))return null;
 const noun=m[2].trim().replace(/^the\s+/i,'').toLowerCase();
 return m[1]?cap(s.replace(/[.!]+$/,'')):`Do the ${noun==='groceries'?'grocery shop':noun}`+(m[3]?m[3].replace(/[.!]+$/,''):'');
}
// Grocery words strung together without commas: every word an everyday grocery, at least two of them.
const COMPOUND=new Set(['cat food','dog food','peanut butter','toilet paper','paper towels','bin bags','ice cream','baby formula','baby wipes','soy sauce','tomato sauce','olive oil','coconut milk','almond milk','oat milk','sour cream','cream cheese','ice cream','frozen peas','frozen veg','chicken stock','beef stock','orange juice','apple juice','dishwashing liquid','bread rolls','lunchbox snacks','dog biscuits','cat biscuits','garlic bread','fish fingers','spring onions','sweet potato','sweet potatoes','green beans','baked beans','tinned tomatoes','corn chips','potato chips','rice crackers']);
export function groceryRun(t:string):string[]|null{
 if(/[,;\n]/.test(t))return null;
 const body=t.trim().replace(/[.!?]+$/,'').replace(/^(?:(?:i|we)\s+)?(?:(?:need|have|got)\s+to\s+(?:get|buy|grab|pick\s+up)|need|get|buy|grab|pick\s+up|we(?:’|')?re\s+out\s+of|out\s+of|running\s+low\s+on|low\s+on)\s+/i,'');
 const raw=body.split(/\s+/).filter(w=>!/^(?:and|&|plus|some|more)$/i.test(w)).map(w=>w.toLowerCase());
 if(raw.length<2||raw.length>12)return null;
 if(!raw.every(w=>GROCERY.has(w)||GROCERY.has(w.replace(/s$/,''))))return null;
 // Two-word things stay one thing: "cat food" is not cat and food.
 const items:string[]=[];for(let i=0;i<raw.length;i++){const two=raw[i]+' '+(raw[i+1]||'');if(COMPOUND.has(two)){items.push(two);i++;}else items.push(raw[i]);}
 return items.length>=2?items.map(w=>cap(w)):null;
}
// "Tuesday and Thursday" is one when, never two things.
const DAY_PAIR=/\b((?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?)\s+(?:and|&)\s+(?=(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?s?\b)/gi;
export function splitMembers(s:string):string[]{
 return s.replace(/[.!?]+$/,'').replace(DAY_PAIR,'$1\u0002').split(/\s*(?:,|;|\s&\s|\band\b|\bplus\b|\balso\b)\s*/i).map(x=>x.trim().replace(/^(?:and|also|then)\s+/i,'').replace(/^(?:some|a|an)\s+(?=\w)/i,'')).map(x=>x.replace(/\u0002/g,' and ')).filter(Boolean);
}
// Something that comes round again ("bins go out every Tuesday") is a job with a rhythm, not a thing on a list.
const RHYTHMIC=/\b(?:every|each)\s+(?:other\s+)?(?:day|week|fortnight|month|year|morning|night|evening|(?:mon|tues|wednes|thurs|fri|satur|sun)day)\b/i;
const nounLike=(m:string)=>isExample(m)||!ACTION.test(m)&&!RHYTHMIC.test(m)&&m.split(/\s+/).length<=5&&!/\b(is|are|was|were|will|should|could|would|can|has|had|it|them|before|after|until|under|over|need|needs|must|brings?|required|wants?)\b/i.test(m);
// "Stop" is a negation only as the instruction ("stop buying juice"), not a noun ("highway stop", "meal stop").
const negated=(s:string)=>/\b(don[’']?t|do not|never|no more|not any|no need)\b/i.test(s)||/(?:^|[,;]\s*)stop\s+(?!\s*$)\w+ing\b/i.test(s);
// "For Friday's concert, buy ribbon…": the occasion in front, if any.
const lead0=(s:string)=>/^for\s+(.+?)\s*[,:–-]\s*/i.exec(s)?.[1]||null;
const conditional=(s:string)=>/^\s*(if|unless|when|once|in case|whenever)\b/i.test(s);
function occasionTitle(p:string){return cap(p.trim().replace(/[.!?,;:]+$/,'').replace(/^(?:the|my|our|this|next|a)\s+/i,''));}
// "bananas, something for dinner": the occasion names the vague last thing, not the whole list.
const VAGUE=/^(?:something|anything|stuff|whatever|bits|bits and pieces|things)$/i;
const isOccasion=(p:string)=>p.split(/\s+/).length<=6&&(EVENT.test(p)||POSSESSIVE.test(p));
function member(text:string,today:string,due:string|null=null):Member{
 const t=cap(text.trim().replace(/[.!?]+$/,''));return {title:t.slice(0,120),due:due??saidDate(t,today).date,call:CALL.test(t)};
}
function iconFor(title:string){
 const t=title.toLowerCase();
 return /camp|pack|trip|holiday|away/.test(t)?'🎒':/party|birthday|gift|present|christmas/.test(t)?'🎁':/takeaway|dinner|lunch|food|cake|bake|meal/.test(t)?'🍽️':/concert|show|performance|play|costume|book week/.test(t)?'⭐':/visit|house|home|place/.test(t)?'🏠':'📝';
}

// ---------- matching her lists ----------
// A named list: her own spelling ("Nighttime" for Night Time), then a clear word match. Shop words mean her grocery list.
export function listNamed(phrase:string,lists:RouteList[]):RouteList|null{
 const p=squash(phrase.replace(/\blist\b/i,''));if(!p)return null;
 const exact=lists.find(l=>squash(l.title)===p);if(exact)return exact;
 const pt=tokens(phrase);if(!pt.length)return null;
 const hits=lists.filter(l=>{const lt=tokens(l.title);return lt.length>0&&pt.every(w=>lt.includes(w));});
 return hits.length===1?hits[0]:null;
}
// The occasion's own list, if one exists: the same people and the same event, never a different child's camp.
function occasionList(title:string,lists:RouteList[]):RouteList|null{
 const ot=tokens(title).filter(w=>!DAYS.test(w));if(!ot.length)return null;
 const hits=lists.filter(l=>!l.preference).filter(l=>{const lt=tokens(l.title).filter(w=>!DAYS.test(w));return lt.length>0&&(lt.every(w=>ot.includes(w))||ot.every(w=>lt.includes(w)));});
 return hits.length===1?hits[0]:null;
}
// "Milk for the cake": the thing it's for, if one of her own lists is about exactly that.
function scopedList(s:string,lists:RouteList[],recent:RouteList|null):RouteList|null{
 const words=[...s.matchAll(/\bfor\s+(?:the\s+|my\s+|our\s+|a\s+|an\s+)?([a-z][\w’' -]{1,30}?)(?=\s*(?:,|\band\b|\.|$))/gi)].flatMap(m=>tokens(m[1]));
 if(!words.length)return null;
 const fit=(l:RouteList)=>!l.preference&&tokens(l.title).some(w=>words.includes(w));
 if(recent&&fit(recent))return recent;
 const hits=lists.filter(fit);return hits.length===1?hits[0]:null;
}
function forFamily(f:Family,members:Member[],ctx:Ctx,recent:RouteList|null,why:string):Group{
 const fits=ctx.lists.filter(l=>!l.preference&&familyOfList(l,f));
 if(fits.length===1)return {action:'append',listId:fits[0].id,title:fits[0].title,icon:f.icon,members,explicit:false,why};
 if(fits.length>1){
  // Several of her lists fit. Only the one she was just adding to settles it; otherwise she chooses.
  if(recent&&fits.some(l=>l.id===recent.id))return {action:'append',listId:recent.id,title:recent.title,icon:f.icon,members,explicit:false,why:`${why}; the list you were just adding to`};
  return {action:'suggest',options:fits.map(l=>({id:l.id,title:l.title})),title:f.title,icon:f.icon,members,why:`${why}; more than one of your lists fits`};
 }
 return {action:'create',listId:null,title:f.title,icon:f.icon,members,explicit:false,why};
}

// ---------- related jobs ----------
// Doing words a job starts with: the ones above, and signing up, finding out and arranging.
const JOB_VERBS='buy|get|grab|pick up|borrow|ring|call|phone|email|e-mail|text|message|book|order|pay|ask|return|take|bring|pack|send|make|find out|find|check|organise|organize|sort out|sort|clean|fix|paint|repair|replace|install|plant|build|assemble|wash|drop off|drop|collect|post|print|sign\\s+(?:[\\w’\'-]+\\s+){0,2}up|sign|fill in|fill|renew|cancel|remind|tell|see|visit|confirm|chase|register|enrol|enroll|join|look into|look at|look for|look up|research|arrange|plan|choose|decide|work out|follow up|apply|label|iron|mend|practise|practice|enquire|inquire|google|investigate|read|reply|respond|write|update|change|swap|try|get in touch with|contact|organise for|pick|compare|measure|hire|install|download|prepare|cook|bake|wrap|get quotes for|quote|ring around|shop for|ask about|talk to|speak to|let\\s+\\w+\\s+know';
const JOB=new RegExp(`^(?:${JOB_VERBS})\\b`,'i');
// "I need to", "also", "then" before the doing word.
const JOB_LEAD=/^(?:(?:and|also|then|plus)\s+)*(?:(?:i|we)\s+(?:also\s+)?)?(?:(?:need|have|got|must|should|want)\s+to\s+|must\s+|gotta\s+|remember\s+to\s+|don[’']?t forget to\s+)?/i;
// Split only where a new job starts ("…for netball; and sign up…", "…netball and ask…"), so "shoes, socks and a bag" stays whole.
const JOB_SPLIT=new RegExp(`\\s*(?:[,;]\\s*(?:(?:and|then|also|plus)\\s+)*|\\s+(?:and|then|plus)\\s+(?:(?:also|then)\\s+)?)(?=(?:(?:i|we)\\s+(?:also\\s+)?(?:need|have|got|must|should)\\s+to\\s+)?(?:${JOB_VERBS})\\b)`,'i');
// Words that don't make two jobs about the same thing: people, pronouns, time, and the doing words themselves.
const NOT_A_SUBJECT=new Set(('mum mums mother dad dads father parent parents nan nana grandma grandpa pop aunty auntie uncle kids kid children child son '+
 'daughter boy boys girl girls baby she he her him his hers them they their its who what when where which whether how about sure '+
 'time times day days week weeks today tomorrow tonight morning afternoon evening night weekend month year term thing things something '+
 'anything everything stuff details info information question questions back again soon later first last next one two '+
 // The kind of job, not what it's about: two bills or two forms aren't one thing.
 'number bill form appointment payment invoice email call booking order list note reminder quote present gift card guy lady people person'+
 ' '+JOB_VERBS.replace(/\\[swS]\S*|[()?:{}0-9,\\]/g,' ').replace(/\|/g,' ')).split(/\s+/).filter(Boolean));
const stem=(w:string)=>w.length>4&&/s$/.test(w)&&!/ss$/.test(w)?w.slice(0,-1):w;
function subjectWords(job:string):Set<string>{
 // A word she capitalised mid-sentence is a name ("Tess"): never what the jobs are about.
 const names=new Set(job.split(/\s+/).slice(1).filter(w=>/^[A-Z][a-z’'-]+/.test(w)).map(w=>w.toLowerCase().replace(/[’']s$/,'').replace(/[^a-z]/g,'')));
 return new Set(tokens(job.replace(JOB_LEAD,'').replace(JOB,'')).filter(w=>!NOT_A_SUBJECT.has(w)&&!names.has(w)&&!DAYS.test(w)&&!/^\d/.test(w)).map(stem));
}
// Is this a job (something to do), rather than a thing (milk, a tent)?
export const isJob=(title:string)=>JOB.test(title.trim().replace(JOB_LEAD,''));
export function splitJobs(text:string):string[]{
 return text.replace(/[.!?]+$/,'').split(JOB_SPLIT).map(x=>x.trim().replace(JOB_LEAD,'').replace(/[.;,]+$/,'')).filter(Boolean);
}
// What they're about, as she wrote it: the shared word, with its neighbour when that's shared too ("little athletics").
function subjectTitle(job:string,shared:Set<string>):string{
 const words=job.split(/\s+/);const key=(w:string)=>stem(w.toLowerCase().replace(/[’']s$/,'').replace(/[^a-z0-9]/g,''));
 const i=words.findIndex(w=>shared.has(key(w)));if(i<0)return '';
 let a=i,b=i;while(a>0&&shared.has(key(words[a-1])))a--;while(b<words.length-1&&shared.has(key(words[b+1])))b++;
 return cap(words.slice(a,b+1).join(' ').replace(/[^\w’' -]+$/,'').toLowerCase());
}
export function relatedJobs(texts:string[],lists:RouteList[],today:string):{group:Group;rest:string[]}|null{
 const jobs=texts.flatMap(splitJobs);
 const doing=jobs.filter(j=>JOB.test(j));if(doing.length<2)return null;
 const words=doing.map(subjectWords);
 // The word the most jobs share (two at least); the first said wins a tie.
 const count=new Map<string,number>();for(const ws of words)for(const w of ws)count.set(w,(count.get(w)||0)+1);
 const best=[...count.entries()].filter(([,n])=>n>=2).sort((a,b)=>b[1]-a[1])[0];if(!best)return null;
 const members=doing.filter((_,i)=>words[i].has(best[0]));
 // Different jobs (buy, sign up, ask), not the same one over and over ("ring plumber 1, ring plumber 2…").
 if(new Set(members.map(m=>(JOB.exec(m)?.[0]||'').toLowerCase().split(/\s+/)[0])).size<2)return null;
 // Its neighbours count when every one of these jobs has them too.
 const shared=new Set([...count.keys()].filter(w=>members.every(m=>subjectWords(m).has(w))));
 const title=(subjectTitle(members[0],shared)||cap(best[0])).slice(0,40);
 const own=occasionList(title,lists);const ms=members.map(m=>member(m,today));
 const group:Group=own?{action:'append',listId:own.id,title:own.title,icon:iconFor(own.title),members:ms,explicit:false,why:`all about ${title.toLowerCase()}`}
  :{action:'create',listId:null,title,icon:iconFor(title),members:ms,explicit:false,why:`all about ${title.toLowerCase()}`};
 return {group,rest:jobs.filter(j=>!members.includes(j))};
}

const MONTH_RE='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
const DATE_WORDS=new RegExp(`\\s*(?:\\b(?:in|on|by|for|due)\\s+)?(?:(?:the\\s+)?\\d{1,2}(?:st|nd|rd|th)?\\s+(?:of\\s+)?${MONTH_RE}|${MONTH_RE}\\s+\\d{1,2}(?:st|nd|rd|th)?)\\b(?:,?\\s*(?:in\\s+)?\\d{4})?|\\s+in\\s+\\d{4}\\b`,'gi');
const OCCASION=/\b(birthdays?|bday|christmas|xmas|anniversary|wedding|mother[’']?s day|father[’']?s day|valentine[’']?s|graduation|baby shower|housewarming|retirement|\d{1,3}(?:st|nd|rd|th))\b/i;
// "Need to track ideas for wife birthday in May 5 in 2027" -> a list "Gift ideas for wife's birthday", and "Get wife's birthday
// present by 5 May 2027" as the dated job (its shortlist is what she puts on the list). Only when she says she wants to keep or track ideas, or names gift/present ideas.
export function ideasList(text:string,today:string):{title:string;day:string|null;sub?:string|null;items?:string[]}|null{
 // "Gift ideas for Peter: board games, puzzles": the ideas come after the colon; the list is named from what's before it.
 const colon=/^([^:]{3,80}?)\s*[:\-–]\s+(.+)$/.exec(text.trim());
 if(colon&&(/\b(?:gift|present|pressie)s?\b.*\bideas?\b|\bideas?\b.*\b(?:gift|present|pressie)s?\b/i.test(colon[1])||/^(?:gift|present|pressie)s?\s+for\s+/i.test(colon[1]))){
  const head=ideasList(colon[1],today);if(head)return {...head,items:splitMembers(colon[2].replace(/[.!]+$/,''))};}
 const one=personGifts(text);if(one)return one;
 const m=/^(?:(?:i\s+)?(?:need|want|have|got)\s+to\s+|please\s+|can you\s+|i[’']?d like to\s+)?(?:(track|keep track of|keep|collect|jot down|jot|gather|note down|note|start|save|write down|think of|come up with|brainstorm)\s+(?:a\s+list\s+of\s+|some\s+|a\s+few\s+|my\s+)?)?((?:gift|present|pressie)\s+)?ideas?\s+(?:for|about)\s+(.+?)\s*[.!]?$/i.exec(text.trim());
 // "Christmas gift ideas", "Ava's birthday present ideas": the list's name on its own.
 const bare=/^(?:(?:my|our|the)\s+)?(.{2,40}?)\s+(?:gift|present|pressie)\s+ideas$/i.exec(text.trim().replace(/[.!]+$/,''));
 if(bare&&!/\b(?:need|want|buy|get|order)\b/i.test(bare[1]))return {title:cap(`${bare[1]} gift ideas`).slice(0,40),day:null};
 // "A list of ideas of things for Christmas that I can send to my wife": the list, named for what it's for and who gets it.
 const of=/^(?:(?:i\s+)?(?:need|want)\s+(?:to\s+(?:make|start|keep)\s+)?|(?:make|start|keep)\s+(?:me\s+)?)?(?:a\s+|my\s+)?list\s+of\s+((?:gift|present)\s+)?ideas(?:\s+(?:of|for)\s+(?:things|stuff|presents|gifts))?\s+for\s+(.+?)\s*[.!]?$/i.exec(text.trim());
 if(of){const cut=/^(.+?)\s+(?:that|which|so)\s+(.+)$/i.exec(of[2])||/^(.+?)\s+(to\s+(?:send|share|give)\b.+)$/i.exec(of[2]);const head=cut?cut[1]:of[2],tail=cut?cut[2]:'';
  const to=/\bsend\s+(?:it\s+|them\s+|this\s+)?to\s+(?:me|my|our)\s+([a-z]+)/i.exec(tail)||/\b(?:share|give)\s+(?:it\s+|them\s+)?(?:with|to)\s+(?:me|my|our)\s+([a-z]+)/i.exec(tail);
  const what=head.replace(DATE_WORDS,'').replace(/^(?:my|our)\s+/i,'').trim();if(!what||what.split(/\s+/).length>6)return null;
  const kind=of[1]?'gift ideas':'ideas';const name=OCCASION.test(what)?`${what} ${kind}`:`${kind} for ${what}`;
  return {title:cap(`${name}${to?` to send to my ${to[1].toLowerCase()}`:''}`).slice(0,40),day:null};}
 if(!m||(!m[1]&&!m[2]))return null;
 const raw=m[3];const gift=!!m[2]||OCCASION.test(raw);
 const occasion=raw.replace(DATE_WORDS,'').replace(/\b(wife|husband|partner|mum|mom|dad|sister|brother|son|daughter|nan|nana|grandma|grandpa|pop|boss|friend)\s+(birthday|bday|anniversary)\b/gi,'$1’s $2').replace(/\s+/g,' ').replace(/[\s,.;:]+$/,'').trim();
 if(!occasion||occasion.split(/\s+/).length>8)return null;
 const title=cap(`${gift?'Gift ideas':'Ideas'} for ${occasion}`).slice(0,40);
 const flat=raw.replace(/(\w)[’']s\b/g,'$1');const due=saidDate(flat,today).date??statedDate(flat,today);
 const day=due&&OCCASION.test(occasion)?`Get ${occasion} ${/\b(christmas|xmas)\b/i.test(occasion)?'presents':'present'} by ${new Date(due+'T00:00:00Z').toLocaleDateString('en-AU',{day:'numeric',month:'long',year:'numeric',timeZone:'UTC'})}`:null;
 return {title,day};
}

// Gift ideas for one person ("gift ideas for Peter", "Peter gift ideas", "present ideas for Mum"): one Gift ideas list, with a
// sub-list for each person. An occasion ("Christmas gift ideas", "wife's birthday") keeps its own list, with its dated job.
const NOT_A_PERSON=/\b(?:christmas|xmas|birthdays?|bday|anniversary|wedding|day|shower|party|graduation|housewarming|retirement|the|a|an|kids|family|everyone|teachers?|him|her|them)\b|\d/i;
function personGifts(text:string):{title:string;day:null;sub:string}|null{
 const t=text.trim().replace(/[.!]+$/,'');
 const m=/^(?:(?:i\s+)?(?:need|want)\s+(?:to\s+)?(?:track|keep|collect|start)?\s*(?:a\s+list\s+of\s+)?|(?:track|keep|collect|start)\s+(?:a\s+list\s+of\s+)?)?(?:gift|present|pressie)s?\s+(?:ideas\s+)?for\s+(?:my\s+)?([a-z][a-z’' -]{0,30})$/i.exec(t)
  ||/^(?:my\s+)?([a-z][a-z’' -]{0,30}?)(?:[’']s)?\s+(?:gift|present|pressie)\s+ideas$/i.exec(t);
 if(!m)return null;const who=m[1].trim().replace(/[’']s$/,'');
 if(!who||who.split(/\s+/).length>3||NOT_A_PERSON.test(who)||OCCASION.test(who))return null;
 return {title:'Gift ideas',day:null,sub:who.replace(/\b([a-z])/g,c=>c.toUpperCase())};
}

// ---------- the decision ----------
export function planCapture(text:string,lists:RouteList[],recentRoute:RecentRoute|null,today:string,now=new Date()):RouteDecision{
 const ctx:Ctx={lists,recent:recentRoute,today,now};
 // One thing per line is how many lists arrive ("milk⏎eggs⏎bread"): neighbouring short lines with no action join into one.
 const lines=text.split(/\n+/).map(l=>l.trim()).filter(Boolean);const joined:string[]=[];
 for(const l of lines){const prev=joined.length?joined[joined.length-1]:null;const item=!/[,.;:!?]/.test(l.replace(/[.!]$/,''))&&nounLike(l.replace(/[.!]$/,''))&&l.split(/\s+/).length<=4;
  if(item&&prev!==null&&prev.endsWith('\u0001'))joined[joined.length-1]=prev.slice(0,-1)+', '+l.replace(/[.!]$/,'')+'\u0001';else joined.push(item?l.replace(/[.!]$/,'')+'\u0001':l);}
 // A line break ends a thought: "Milk, eggs, bread⏎Call the dentist" is a list and a call, never "Bread Call the dentist".
 const t=joined.map((l,ix)=>l.endsWith('\u0001')?l.slice(0,-1)+'.':ix<joined.length-1&&!/[.!?;:,]$/.test(l)?l+'.':l).join(' ').replace(/\s+/g,' ').trim();if(!t)return {kind:'none'};
 const recent=recentRoute&&now.getTime()-Date.parse(recentRoute.at)<RECENT_MS?lists.find(l=>l.id===recentRoute.listId)||null:null;

 // A pasted notice (a school letter, an email) keeps Bear's ordinary reading: its gear list belongs to the notice, and
 // nothing is filled in from the catalogue.
 const sentenceCount=t.split(/(?<=[.!?])\s+/).filter(Boolean).length;
 if(sentenceCount>=3&&/\b(due|payment|reference|permission|consent|students?|parents|notice|term|enrol\w*|excursion|please return)\b/i.test(t)&&!/^(?:please\s+)?(?:put|add|start|create|make)\b/i.test(t))return {kind:'none'};
 // 1. Explicit instructions.
 const noList=/\b(?:don[’']?t|do not|no need to)\s+(?:make|create|start|add)\s+(?:a\s+|any\s+)?lists?\b[\s;,:.\-–]*(?:just\s+)?(.*)$/i.exec(t);
 if(noList)return {kind:'route',groups:[],loose:[{text:noList[1].trim()||t,listId:null,whole:true}]};
 const start=/^(?:please\s+)?(?:can you\s+)?(?:start|create|make|begin|open)\s+(?:me\s+)?(?:a\s+)?(?:new\s+)?list\s+(?:called|named|for)\s+["“'‘]?(.+?)["”'’]?\s*(?:[:\-–]\s*(.+?))?\s*[.!]?$/i.exec(t);
 if(start){
  const title=cap(start[1].trim()).slice(0,40);const existing=lists.find(l=>squash(l.title)===squash(title));
  const members=start[2]?splitMembers(start[2]).map(m=>member(m,today)):[];
  return {kind:'route',groups:[{action:existing?'append':'create',listId:existing?.id??null,title:existing?.title??title,icon:iconFor(title),members,explicit:true,why:'you asked for this list'}],loose:[]};
 }
 const put=/^(?:please\s+)?(?:can you\s+)?(?:put|add|pop|file|stick|chuck)\s+(.+?)\s+(?:in|into|to|on|onto|under)\s+(?:my\s+|the\s+|our\s+)?(.+?)(?:\s+list)?\s*[.!]?$/i.exec(t);
 if(put&&put[2].split(/\s+/).length<=5){
  const content=put[1].trim().replace(/^["“'‘](.+)["”'’]$/,'$1');const target=put[2].trim();
  const named=listNamed(target,lists);
  const shop=/\b(usual shop|the shop|shopping|groceries|grocery|food shop)\b/i.test(target);
  if(named&&named.preference)return {kind:'route',groups:[],loose:[{text:content,listId:named.id,whole:true}]};
  const members=(/^["“'‘]/.test(put[1].trim())?[content]:splitMembers(content)).map(m=>member(m,today));
  if(named)return {kind:'route',groups:[{action:'append',listId:named.id,title:named.title,icon:iconFor(named.title),members,explicit:true,why:'you named the list'}],loose:[]};
  if(shop)return {kind:'route',groups:[forFamily(GROCERIES,members,ctx,recent,'you asked for the shopping list')],loose:[]};
  // A list she names that doesn't exist yet is started only when she says "list" ("add the tent to my camping list").
  if(/\blist\b/i.test(t))return {kind:'route',groups:[{action:'create',listId:null,title:occasionTitle(target).slice(0,40),icon:iconFor(target),members,explicit:true,why:'you named a new list'}],loose:[]};
 }

 // "Track ideas for wife's birthday", "gift ideas for Mum's 60th", "keep a list of present ideas for Ava": a place to collect
 // ideas, not a job to buy something today. The ideas get their own list; the day itself, if she gave one, stays a dated job.
 const ideas=ideasList(t,today);
 // A person's gift ideas go only into a list called Gift ideas, never one that merely looks like it.
 if(ideas){const mine=ideas.sub?lists.find(l=>squash(l.title)===squash(ideas.title))||null:listNamed(ideas.title,lists);
  const ms=(ideas.items||[]).map(m=>member(m,today));const sub=ideas.sub??null;
  const group:Group=mine&&!mine.preference?{action:'append',listId:mine.id,title:mine.title,icon:iconFor(mine.title),members:ms,explicit:true,why:'your ideas list',sub}
   :{action:'create',listId:null,title:ideas.title,icon:/\b(gift|present|christmas|xmas|birthday)\b/i.test(ideas.title)||OCCASION.test(ideas.title)?'🎁':iconFor(ideas.title),members:ms,explicit:true,why:'a list to collect ideas',sub};
  return {kind:'route',groups:[group],loose:ideas.day?[{text:ideas.day,listId:null,whole:true}]:[]};}

 // 6. Follow-ups and corrections lean on the list she was just adding to.
 if(recent){
  const fix=/^(?:actually|sorry|oops|no wait|make that|correction)[,:\s]+(.+?)(?:,?\s+not\s+(.+?))?\s*[.!]?$/i.exec(t);
  if(fix){
   const to=fix[1].trim();const head=tokensOf(to).pop()||'';
   const hit=recent.members.find(m=>tokensOf(m).includes(head));
   if(hit){
    const old=fix[2]?.trim();
    const next=old&&new RegExp(`\\b${old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i').test(hit)?hit.replace(new RegExp(`\\b${old.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}\\b`,'i'),to.replace(new RegExp(`\\s*\\b${head}\\b`,'i'),'')||to)
     :hit.replace(new RegExp(`\\b(?:(?:red|blue|green|yellow|black|white|pink|purple|orange|gold|silver|brown|grey|gray|small|large|big|little)\\s+)?${head}\\b`,'i'),to);
    return {kind:'route',groups:[{action:'update',listId:recent.id,match:hit,to:cap(next),why:'a correction to what you just added'}],loose:[]};
   }
  }
  const more=/^(?:oh|ah|um|oops)?[,\s]*(?:and|also|plus|oh and)\s+(?:also\s+)?(.+)$/i.exec(t)||/^oh[,\s]+(.+)$/i.exec(t);
  if(more&&!ACTION.test(more[1])&&!conditional(more[1])&&!negated(more[1])){
   const ms=splitMembers(more[1]);
   if(ms.length&&ms.every(nounLike)&&!ms.some(m=>/\b(rego|bill|form|appointment|payment|invoice|email|meeting|tax|insurance)\b/i.test(m)))return {kind:'route',groups:[{action:'append',listId:recent.id,title:recent.title,icon:iconFor(recent.title),members:ms.map(m=>member(m,today)),explicit:false,why:'added to the list you were just using'}],loose:[]};
  }
 }

 // A list's name on its own ("Things to donate", "Butcher order", her own "Woolies") starts that list, or is that list.
 const bareName=t.replace(/[.!]+$/,'').trim();
 const own=lists.find(l=>squash(l.title)===squash(bareName));
 if(own&&!own.preference)return {kind:'route',groups:[{action:'append',listId:own.id,title:own.title,icon:iconFor(own.title),members:[],explicit:true,why:'that’s your list'}],loose:[]};
 if(!own&&isListName(bareName)&&!groceryShop(bareName))return {kind:'route',groups:[{action:'create',listId:null,title:cap(bareName).slice(0,40),icon:iconFor(bareName),members:[],explicit:true,why:'a list name'}],loose:[]};
 // "Need to buy: a kettle, runners, printer ink": things to buy, in Things to buy (Groceries when they're mostly food).
 const toBuy=/^(?:(?:i|we)\s+)?(?:(?:need|have|got|want)\s+to\s+)?(?:buy|get|order|pick\s+up|purchase)\s*:\s*(.+)$/i.exec(t);
 if(toBuy){const ms=splitMembers(toBuy[1].replace(/[.!]+$/,''));
  if(ms.length>=2&&ms.every(nounLike)){const members=ms.map(m=>member(m,today));
   if(ms.filter(groceryHits).length>=Math.ceil(ms.length*0.6))return {kind:'route',groups:[forFamily(GROCERIES,members,ctx,recent,'groceries')],loose:[]};
   const f=SHOP_FAMILIES.buy;return {kind:'route',groups:[forFamily({key:'shop-buy',title:f.title,icon:f.icon,listRe:f.listRe,isMember:()=>false},members,ctx,recent,'things to buy')],loose:[]};}}
 // "Weekly groceries: milk, bread" / "Click and collect changes: swap the yoghurt, remove the juice": she named the list.
 // The colon must be a heading's colon: not a time ("9:00"), and the head a name, not a request ("Can you…", "Need to…").
 const named=/^([^:\n]{2,60}?)(?<!\d):(?!\d)\s*(.+)$/.exec(t);
 // One of her own lists by name always counts, even a single word that could be a person ("Uni: pay fees").
 if(named&&(namedListHead(named[1])||!!lists.find(l=>!l.preference&&squash(l.title)===squash(named[1])))){const ms=splitMembers(named[2]);const head=named[1].trim();
  const mine=listNamed(head,lists);const known=isListName(head)||/\blist\b/i.test(head);
  if(ms.length>=2||(ms.length===1&&(known||mine))){const due=saidDate(head.replace(/(\w)[’']s\b/g,'$1'),today).date;const members=ms.map(m=>member(m,today,due));
   if(mine&&!mine.preference)return {kind:'route',groups:[{action:'append',listId:mine.id,title:mine.title,icon:iconFor(mine.title),members,explicit:true,why:'you named the list'}],loose:[]};
   if(!mine&&GROCERIES.listRe.test(head)&&ms.filter(groceryHits).length>=Math.ceil(ms.length/2))return {kind:'route',groups:[forFamily(GROCERIES,members,ctx,recent,'groceries')],loose:[]};
   if(!mine)return {kind:'route',groups:[{action:'create',listId:null,title:cap(head.replace(/\s+list$/i,'')).slice(0,40),icon:iconFor(head),members,explicit:true,why:'you named the list'}],loose:[]};}}
 // The grocery shop itself ("groceries", "do the weekly shop", "pick up groceries on the way home") belongs in her grocery
 // list, started if she has none: never filed by guesswork somewhere else. Her own words stay as the task.
 const shopTask=groceryShop(t);
 if(shopTask)return {kind:'route',groups:[forFamily(GROCERIES,[member(shopTask,today)],ctx,recent,'the grocery shop')],loose:[]};
 // Grocery things said without commas ("milk eggs bread", "need milk eggs and bread") are still a grocery list.
 const bare=groceryRun(t);
 if(bare)return {kind:'route',groups:[forFamily(GROCERIES,bare.map(m=>member(m,today)),ctx,recent,'groceries')],loose:[]};
 const one=groceryOne(t);
 if(one)return {kind:'route',groups:[forFamily(GROCERIES,[member(one,today)],ctx,recent,'groceries')],loose:[]};
 // 2–3. Split by shared purpose: each sentence is a collection, part of an occasion, or a loose thing.
 const sentences=t.split(/(?<=[.!?;])\s+/).map(s=>s.trim().replace(/^(?:also|and|plus|oh and)[,\s]+/i,'')).filter(Boolean);
 const groups:Group[]=[];const loose:Loose[]=[];
 for(let i=0;i<sentences.length;i++){
  const s=sentences[i];const body=s.replace(/[.!?;]+$/,'');
  // Something to wait for a sale on ("buy a vacuum when it goes on sale") isn't a job for now: it goes in Wait for a sale.
  // A present or another thing to buy stays a job, so Bear's help with it (ideas, delivery watching) still comes; Bear Brain
  // shows it in her Gift ideas or Things to buy list if she has one (rre/service.ts). Groceries were taken above.
  const sk0=negated(body)?null:shopKind(body);const sk=sk0==='sale'?sk0:null;const sc=sk?scopedList(body,lists,recent):null;
  // Several things for one occasion ("buy ribbon, shoes and a hat for Friday's concert") stay that occasion's list.
  const forOcc=/^(.+?)\s+for\s+(.+)$/.exec(body);const occBound=(lead0(body)&&isOccasion(lead0(body)!))||(!!forOcc&&isOccasion(forOcc[2])&&splitMembers(forOcc[1]).length>=2);
  if(sk&&(!sc||SHOP_FAMILIES[sk].listRe.test(sc.title))&&!occBound){
   const f=SHOP_FAMILIES[sk];const fam:Family={key:'shop-'+sk,title:f.title,icon:f.icon,listRe:f.listRe,isMember:()=>false};
   groups.push(forFamily(fam,[member(body,today)],ctx,recent,'waiting for a sale'));continue;
  }
  if(conditional(body)||negated(body)){loose.push({text:s,listId:null,whole:true});continue;}
  // "Jo wants tofu laksa, I want noodles and Lee wants rice": one order, each person's choice kept.
  const orders=[...body.matchAll(/(?:^|,|\band\b)\s*([A-Z][a-z]+|I|we|We)\s+(?:wants?|would like|will have|’ll have|'ll have|is having|are having|am having)\s+([^,]+?)(?=\s*(?:,|\band\b\s+(?:[A-Z][a-z]+|I|we)\s+(?:wants?|would like|will have|’ll have|'ll have|is having|are having|am having)|$))/g)];
  if(orders.length>=2){
   const ms=orders.map(o=>member(`${/^(i|we)$/i.test(o[1])?'Me':o[1]}: ${o[2].trim()}`,today));
   groups.push(forFamily(TAKEAWAY,ms,ctx,recent,'everyone’s order'));continue;
  }
  // An occasion binds different actions: "For Friday's concert, borrow shoes, buy ribbon and ring Mum."
  const lead=/^for\s+(.+?)\s*[,:–-]\s*(.+)$/i.exec(body);const trail=/^(.+?)\s+for\s+(.+)$/.exec(body);const head=/^([^:]{2,40}):\s*(.+)$/.exec(body);
  let occ:string|null=null,rest:string|null=null;
  if(lead&&isOccasion(lead[1])){occ=lead[1];rest=lead[2];}
  else if(trail&&isOccasion(trail[2])&&!/\bfor\b/i.test(trail[2])&&!VAGUE.test(splitMembers(trail[1]).pop()||'')){occ=trail[2];rest=trail[1];}
  else if(head&&isOccasion(head[1])){occ=head[1];rest=head[2];}
  else if(i+1<sentences.length&&isOccasion(body)&&body.split(/\s+/).length<=5){const nx=splitMembers(sentences[i+1].replace(LEAD,''));if(nx.length>=2&&nx.every(nounLike)){occ=body;rest=sentences[i+1];i++;}}
  if(occ&&rest){
   const ms=splitMembers(rest.replace(LEAD,''));
   // Separate things (hat, torch) or separate actions (borrow, buy, ring). One verb shared by two objects ("buying gifts
   // and cards") or a request to Bear is one responsibility, not a list.
   if(ms.length>=2&&(ms.every(nounLike)||ms.every(m=>ACTION.test(m)))){
    const due=saidDate(occ.replace(/(\w)[’']s\b/g,'$1'),today).date;const title=occasionTitle(occ).slice(0,40);
    const members=ms.map(m=>member(m,today,due));const own=occasionList(title,lists);
    groups.push(own?{action:'append',listId:own.id,title:own.title,icon:iconFor(own.title),members,explicit:false,why:`for ${title}`}
     :{action:'create',listId:null,title,icon:iconFor(title),members,explicit:false,why:`for ${title}`});
    continue;
   }
  }
  // A plain collection: "Milk, eggs, bread." Two or more things, no action of their own, one kind of list.
  let ms=splitMembers(body.replace(LEAD,''));
  // "Milk, bread and bins go out every Tuesday": the bins are a job of their own with a rhythm, the rest is the list.
  const timed=ms.length>=2?ms.filter(m=>RHYTHMIC.test(m)):[];
  if(timed.length&&timed.length<ms.length){for(const m of timed)loose.push({text:cap(m),listId:null,whole:true});ms=ms.filter(m=>!timed.includes(m));}
  const exact=exactType(ms);
  // Groceries are her grocery list (Groceries, Woolies…), whatever catalogue type they also happen to be examples of.
  const groc=ms.filter(groceryHits).length;
  if(exact&&(GROCERIES.listRe.test(exact.title)||groc>=2&&groc>=Math.ceil(ms.length*0.6))&&!scopedList(body,lists,recent)){groups.push(forFamily(GROCERIES,ms.map(m=>member(m,today)),ctx,recent,'groceries'));continue;}
  if(exact&&!scopedList(body,lists,recent)){const fam:Family={key:exact.id,title:exact.title,icon:iconFor(exact.title),listRe:new RegExp(`^${exact.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`,'i'),isMember:m=>isExample(m)};
   groups.push(forFamily(fam,ms.map(m=>member(m,today)),ctx,recent,exact.title.toLowerCase()));continue;}
  if(ms.length>=2&&ms.every(nounLike)){
   const members=ms.map(m=>member(m,today));
   // What it's for decides first: milk and batteries for the cake stay with the cake.
   const scoped=scopedList(body,lists,recent);
   if(scoped){groups.push({action:'append',listId:scoped.id,title:scoped.title,icon:iconFor(scoped.title),members,explicit:false,why:`for ${scoped.title}`});continue;}
   const grocery=ms.filter(groceryHits).length;
   if(grocery>=2&&grocery>=Math.ceil(ms.length*0.6)){groups.push(forFamily(GROCERIES,members,ctx,recent,'groceries'));continue;}
   const type=catalogueType(ms);
   if(type){
    const fam:Family={key:type.id,title:type.title,icon:iconFor(type.title),listRe:new RegExp(`^${type.title.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}$`,'i'),isMember:m=>tokens(m).some(w=>tokens(type.m.join(' ')).includes(w))};
    groups.push(forFamily(fam,members,ctx,recent,type.title.toLowerCase()));continue;
   }
  }
  loose.push({text:s,listId:null,whole:false});
 }
 // 7. Related jobs: two or more things to do about the same thing ("buy the netball uniform, sign up for netball and ask Tess's
 // mum if she's in the team") become a list of their own, named for it, or join her list for it if she has one. Anything
 // else she said stays loose.
 const open=loose.filter(l=>!l.whole);
 if(open.length){const related=relatedJobs(open.map(l=>l.text),lists,today);
  if(related){groups.push(related.group);loose.splice(0,loose.length,...loose.filter(l=>l.whole),...related.rest.map(text=>({text,listId:null,whole:false})));}}
 if(!groups.length)return {kind:'none'};
 // Two parts of one capture headed for the same list travel together.
 const merged:Group[]=[];
 for(const g of groups){
  if(g.action==='update'){merged.push(g);continue;}
  const same=merged.find(m=>m.action===g.action&&m.title===g.title&&(m.action==='suggest'||(m as {listId:string|null}).listId===(g as {listId:string|null}).listId)&&((m as {sub?:string|null}).sub??null)===((g as {sub?:string|null}).sub??null));
  if(same&&same.action!=='update')same.members.push(...g.members);else merged.push(g);
 }
 return {kind:'route',groups:merged,loose};
}
