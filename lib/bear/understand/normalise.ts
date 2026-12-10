// Error-tolerant normalisation (LBUIT dimension G): what she typed or said, made readable for the rest of Bear without
// changing what she meant. Pure and deterministic. Her original words are always kept by the caller; this only produces the
// reading Bear works from, plus a record of each change so nothing is corrected silently where it matters.
//
// Safe changes only: known shorthand (tmrw, b4, appt), obvious misspellings of everyday words (mlk, melk), spoken fillers
// (um, uh), accidental repeats ("the the"), spoken self-corrections ("doctor no dentist", "Friday actually Thursday",
// "cancel it no actually move it"), and line breaks between the separate thoughts of an unpunctuated run-on dump.
// Names, amounts and dates are never "corrected" into different names, amounts or dates.

export interface Change{kind:'shorthand'|'spelling'|'filler'|'repeat'|'self_correction'|'retraction'|'segmented'|'reordered';from:string;to:string}
export interface Normalised{text:string;changes:Change[]}

// G13–G17: shorthand and compressed spellings with one everyday meaning.
const SHORTHAND:Record<string,string>={
 tmrw:'tomorrow',tmw:'tomorrow',tmoz:'tomorrow',tomoz:'tomorrow','2moro':'tomorrow','2morrow':'tomorrow',tomorow:'tomorrow',tommorow:'tomorrow',tommorrow:'tomorrow',tonite:'tonight',tdy:'today','2day':'today',
 wk:'week',wks:'weeks',nxt:'next',b4:'before',bfr:'before',appt:'appointment',appts:'appointments',apt:'appointment',pls:'please',plz:'please',thx:'thanks',ty:'thanks',
 msg:'message',abt:'about',ppl:'people',bday:'birthday','b-day':'birthday',hw:'homework',xmas:'Christmas',w:'with',wed:'Wednesday',tues:'Tuesday',thurs:'Thursday',
 mlk:'milk',brd:'bread',egs:'eggs',choc:'chocolate',veg:'vegetables',veggies:'vegetables',docs:'documents',info:'information',asap:'ASAP',
};
// Keep these as she wrote them: they're words already (w = with only before a word; wed only as a day).
const SHORTHAND_GUARD:Record<string,RegExp>={w:/^w\/?$/i,wed:/^wed$/i};
// G01–G05, G10: everyday words a slip of the thumb often lands near. Only tokens that are not words themselves are corrected,
// only to the one candidate one edit away, and never a capitalised word (that's a name).
const VOCAB=['milk','bread','eggs','butter','cheese','yoghurt','yogurt','bananas','apples','cereal','coffee','sugar','flour','rice','pasta','chicken','nappies','wipes','detergent','shampoo','toothpaste',
 'dentist','doctor','school','insurance','registration','appointment','birthday','tomorrow','tonight','groceries','pharmacy','chemist','uniform','homework','permission','excursion','electricity','plumber','mechanic','tomatoes','potatoes','onions','carrots','lettuce','avocado','yoghurts','biscuits','sausages','mince'];
const VOCAB_SET=new Set(VOCAB);
// Real words that sit one edit from the vocabulary: never changed.
const REAL=new Set('mild mile silk mike milo bead bred breed brad bran egg ends beds cheek better batter butler cereals cereal serial coffer coffin sugary floor flout rich ride rise pastor pastel school cool tool doctors scholl dentists cheeses ages edge'.split(' '));
function oneEdit(a:string,b:string):boolean{
 if(a===b)return false;const la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;
 if(la===lb){const diff=[...a].map((c,i)=>c!==b[i]?i:-1).filter(i=>i>=0);
  if(diff.length===1)return true;
  return diff.length===2&&diff[1]===diff[0]+1&&a[diff[0]]===b[diff[1]]&&a[diff[1]]===b[diff[0]];}   // transposition
 const [s,l]=la<lb?[a,b]:[b,a];let i=0,j=0,skip=0;while(i<s.length&&j<l.length){if(s[i]===l[j]){i++;j++;}else{if(++skip>1)return false;j++;}}return true;
}
export function spellFix(token:string):string|null{
 if(!/^[a-z]{3,}$/.test(token)||VOCAB_SET.has(token)||REAL.has(token))return null;
 const hits=VOCAB.filter(v=>v[0]===token[0]&&oneEdit(token,v));
 // One letter more or less at the end is the singular or plural of the word, not a slip (and may be a name: "Biscuit" the dog).
 if(hits.length===1&&(hits[0]===`${token}s`||`${hits[0]}s`===token))return null;
 return hits.length===1?hits[0]:null;
}

// G32: spoken fillers carry no meaning. "Like" and "so" are left alone (they often do).
const FILLERS=/\b(?:um+|uh+|erm+|er|ah+|hmm+)\b[,]?\s*/gi;
const LEAD_FILLER=/^(?:(?:so|ok|okay|right|well|oh)\b[,]?\s+)+(?=\S)/i;
const WAKE=/^(?:hey|ok|okay)\s+(?:siri|google)[,]?\s+|^alexa[,]?\s+/i;
// Only between words, so "my period" or "a comma" in a sentence stays: dictation leaves these as bare words mid-sentence.
const SPOKEN_PUNCT=/(?<=[a-z0-9'’])\s+(comma|full stop|(?<!\b(?:my|her|the|a|this|that|grace|trial|free|waiting|school|first|second|last)\s)period|question mark|new line|next line|new paragraph)(?=\s+[a-z]|[\s.]*$)/gi;
// Things that can correct each other when said back to back: two of the same kind.
const DAY='monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thur?s?|fri|sat|sun|today|tomorrow|tonight';
const PROVIDER='doctor|dentist|gp|physio|vet|optometrist|chemist|pharmacy|hairdresser|mechanic|plumber|electrician|orthodontist|paediatrician|pediatrician|swimming|soccer|netball|ballet|footy|piano';
const TIMEW='\\d{1,2}(?:[:.]\\d{2})?\\s*(?:am|pm)';
const FAMILY='mum|mom|dad|nan|nana|nanna|grandma|grandpa|pop';
const KINDS=[DAY,PROVIDER,TIMEW,FAMILY,'[A-Z][a-z]{2,}'];
const MARK='(?:,?\\s*(?:no(?:,)?\\s+(?:sorry,?\\s+)?|actually,?\\s+|sorry,?\\s+|i mean,?\\s+|no wait,?\\s+|or rather,?\\s+))';
// "the doctor no dentist", "next Friday actually Thursday", "3pm sorry 4pm": the second one stands.
function selfCorrections(text:string,changes:Change[]):string{
 let t=text;
 for(const k of KINDS){
  const flags=k.startsWith('[A-Z]')?'g':'gi';
  const re=new RegExp(`\\b(${k})${MARK}(?:the\\s+|a\\s+)?(${k})\\b`,flags);
  t=t.replace(re,(m,a:string,b:string)=>{
   if(a.toLowerCase()===b.toLowerCase())return m;
   // Two names in a row are often two people ("Sarah no Mia's coming"): only a "no, Name" correction between capitalised words
   // that aren't sentence starts counts, and "actually Name" never does.
   if(flags==='g'&&!/\bno\b/i.test(m))return m;
   if(flags==='g'&&/^(?:I|The|And|But|No|Actually|Sorry|Mum|Dad)$/.test(b))return m;
   changes.push({kind:'self_correction',from:m,to:b});return b;});
 }
 return t;
}
// G25/G33: "cancel dentist no actually move it to next week": the first instruction is taken back; "it" in the second means
// what the first was about.
const VERB='(?:call|ring|phone|text|email|message|buy|get|book|rebook|reschedule|move|change|cancel|pay|renew|order|send|pick up|drop off|return|organise|organize|arrange|ask|tell|make|fix|check|find)';
const RETRACT=new RegExp(`^(.*?)\\b(${VERB})\\s+(?:the\\s+|my\\s+|our\\s+)?([a-z][a-z' ]{1,40}?)[,]?\\s+(?:no,?\\s+actually|actually,?\\s+no|no\\s+wait|no,?\\s+scratch that|scratch that|no,?\\s+i mean|on second thoughts?),?\\s+(${VERB})\\b(.*)$`,'i');
function retractions(text:string,changes:Change[]):string{
 const m=RETRACT.exec(text);if(!m)return text;
 const [,before,v1,obj,v2,rest]=m;
 const restFixed=/\b(?:it|that|them)\b/i.test(rest)?rest.replace(/\b(?:it|that|them)\b/i,obj.trim()):` ${obj.trim()}${rest}`;
 const out=`${before}${v2}${restFixed}`.replace(/\s+/g,' ').trim();
 changes.push({kind:'retraction',from:`${v1} ${obj}`.trim(),to:`${v2} ${obj}`.trim()});
 return out;
}

// G33: a trailing correction of the thing, not the action: "call the bank. no wait the credit union" → "call the credit
// union"; "order the cake from Woolies for Saturday, actually make that Coles" → "…from Coles for Saturday". Only a "the …"
// phrase replaces the last "the …" phrase, and only a capitalised name replaces the last capitalised name (days and months
// aren't names); anything else is left as she said it.
const CORR_TAIL=/[.,;]?\s+(?:no,?\s+wait|no,?\s+sorry|actually,?\s+make (?:that|it)|make (?:that|it)|no,?\s+i mean|i mean|no,?\s+actually)[,]?\s+((?:the\s+)?[\w'’]+(?:\s+[\w'’]+){0,2})[.!]?$/i;
const NOT_NAME=/^(?:I|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|January|February|March|April|May|June|July|August|September|October|November|December|Christmas|Easter)$/;
function replaceCorrection(line:string,changes:Change[]):string{
 const m=CORR_TAIL.exec(line);if(!m)return line;
 const head=line.slice(0,m.index),repl=m[1];
 if(/^the\s/i.test(repl)){
  const words=repl.split(/\s+/).length;const re=new RegExp(`\\bthe\\s+[\\w'’]+(?:\\s+[\\w'’]+){0,${Math.max(0,words-2)}}(?![\\s\\S]*\\bthe\\s)`,'i');
  if(!re.test(head))return line;const out=head.replace(re,repl);changes.push({kind:'self_correction',from:line,to:out});return out;}
 if(/^[A-Z]/.test(repl)&&repl.split(/\s+/).length<=2){
  const names=[...head.matchAll(/\b[A-Z][\w'’]+(?:\s+[A-Z][\w'’]+)*\b/g)].filter(x=>x.index!>0&&!NOT_NAME.test(x[0]));const last=names[names.length-1];
  if(!last)return line;const out=head.slice(0,last.index)+repl+head.slice(last.index!+last[0].length);changes.push({kind:'self_correction',from:line,to:out});return out;}
 return line;
}

// ---------- run-on dumps (A16, G24, G26) ----------
// "mlk bred eggs call mum tmrw dentist kids need to book and rego think due next wk" has five thoughts and no punctuation.
// A new thought starts at an action, at a new subject ("Tom needs…", "I'm exhausted"), at a different kind of thing after
// a run of shopping items, or at a topic word after a time word. Only used when she wrote no punctuation or line breaks.
const ACTION=/^(?:call|ring|phone|text|email|message|book|rebook|reschedule|pay|renew|buy|order|pick|drop|return|send|post|cancel|move|organise|organize|arrange|fix|clean|pack|sign|fill|submit|lodge|check|find|ask|tell|make|cook|collect|register|enrol|enroll|apply|print|write|finish|sort|tidy|mow|water|feed|visit|confirm|reply|chase|remember|remind|grab|get)$/i;
const GROCERY=new Set('milk bread eggs butter cheese yoghurt yogurt bananas apples oranges cereal coffee tea sugar flour rice pasta chicken mince sausages nappies wipes detergent shampoo conditioner toothpaste toilet paper towel liquid oil olive sour baby orange apple tomatoes potatoes onions carrots lettuce avocado avocados biscuits juice water ham bacon salmon fish tuna oats honey jam vegemite peanut crackers chips spinach broccoli cucumber capsicum garlic lemons limes berries strawberries blueberries grapes watermelon yogurts icecream ice cream cream soap dishwashing bin bags batteries'.split(' '));
const TOPIC=/^(?:rego|registration|dentist|doctor|gp|physio|insurance|electricity|gas|water bill|internet|phone bill|rent|rates|tax|car|school|camp|excursion|swimming|uniform|homework|permission|birthday|vet|haircut|bills?)$/i;
const TIME_WORD=/^(?:today|tomorrow|tonight|monday|tuesday|wednesday|thursday|friday|saturday|sunday|week|weekend|month|morning|afternoon|arvo|evening|later|soon)$/i;
const SUBJECT=/^(?:i'?m|i’m|im|i)$/i;
const AUX=/^(?:needs?|has|have|can|could|will|should|is|wants?|said|must|might|feel|feeling|am)$/i;
const NOT_BEFORE_ACTION=/^(?:a|an|the|my|our|your|her|his|their|some|of|for|with|new|more|that|this|to|will|can|could|should|would|must|might|and|or|please|i|we|you|they|he|she|let|lets|let's|just|also|then|not|don't|dont|didn't|didnt|never|already|i'll|ill|we'll)$/i;
const PAIRS=new Set(['toilet paper','ice cream','peanut butter','bin bags','dishwashing liquid','orange juice','apple juice','cream cheese','sour cream','olive oil','paper towel','baby wipes']);
function joinItems(ws:string[]):string{
 const out:string[]=[];for(let i=0;i<ws.length;i++){const w=ws[i];if(w.toLowerCase()==='and')continue;const two=`${w} ${ws[i+1]||''}`.toLowerCase();if(PAIRS.has(two)){out.push(`${w} ${ws[i+1]}`);i++;}else out.push(w);}
 return out.join(', ');
}
export function hasPunctuation(text:string):boolean{return /[.,;!?:\n]/.test(text.replace(/\d[.:]\d/g,'00'));}
export function splitRunOn(text:string):string[]{
 const words=text.trim().split(/\s+/);if(words.length<6||hasPunctuation(text))return [text.trim()];
 const segs:string[][]=[];let cur:string[]=[];let curKind:'grocery'|'other'|null=null;
 const lw=(i:number)=>(words[i]||'').toLowerCase().replace(/[’']/g,"'");
 const push=()=>{if(cur.length)segs.push(cur);cur=[];curKind=null;};
 for(let i=0;i<words.length;i++){
  const w=lw(i),prev=lw(i-1),next=lw(i+1);
  const isGro=GROCERY.has(w)&&!(w==='water'&&next==='bill')&&!(w==='toilet'&&next!=='paper');
  let boundary=false;
  if(cur.length){
   // A run of shopping items is one thing; something else after it starts another.
   if(curKind==='grocery'&&!isGro&&!(prev==='toilet'&&w==='paper')&&!(w==='and'&&GROCERY.has(next)))boundary=true;
   else if(curKind!=='grocery'&&isGro&&!/^(?:the|some|more|of|for|a|an|buy|get|grab|pick|up|and|make|cook|bake|with|no|any|of)$/.test(prev)&&GROCERY.has(next||'')&&!ACTION.test(prev))boundary=true;
   else if(ACTION.test(w)&&!NOT_BEFORE_ACTION.test(prev)&&!/^(?:need|needs|have|has|got|gotta|want|wants)$/.test(prev)&&!(w==='get'&&/^(?:to|will)$/.test(prev)))boundary=!(w==='pick'&&next!=='up')&&!(w==='drop'&&next!=='off')&&!(w==='check'&&/^(?:a|the)$/.test(prev)&&false);
   else if(w==='and'&&curKind!=='grocery'&&GROCERY.has(next)&&GROCERY.has(lw(i+2)))boundary=true;
   else if(w==='and'&&(ACTION.test(next)||TOPIC.test(next)||SUBJECT.test(next)||(/^[A-Z]/.test(words[i+1]||'')&&AUX.test(lw(i+2)))))boundary=true;
   else if(SUBJECT.test(w)&&prev!=='and'&&!(cur.length===1&&/^(?:so|ok|okay|and|then|also|oh|well)$/i.test(cur[0]))&&(AUX.test(next)||/^(?:so|really|just|exhausted|tired|done|over|not|feeling|stressed|knackered|wrecked)$/.test(next)))boundary=true;
   else if(/^[A-Z][a-z]+$/.test(words[i])&&AUX.test(next)&&prev!=='and'&&!/^(?:for|with|to|and|from|at)$/.test(prev))boundary=true;
   else if(TOPIC.test(w)&&TIME_WORD.test(prev))boundary=true;
   // "school shoes for Mia rego…": a new topic straight after a name or a finished phrase.
   else if(TOPIC.test(w)&&cur.length>=3&&/^[A-Z][a-z]+$/.test(words[i-1])&&!/['’]s$/.test(words[i-1])&&/^(?:for|with|to|from)$/i.test(lw(i-2)))boundary=true;
  }
  if(boundary)push();
  if(w==='and'&&!cur.length)continue;   // "and" opening a new thought is just a join
  cur.push(words[i]);
  if(cur.length===1)curKind=isGro?'grocery':'other';else if(curKind==='grocery'&&!isGro&&!(w==='paper'||w==='and'))curKind='other';
 }
 push();
 // A run of shopping items reads as a list ("milk, bread, eggs") so the list router files it.
 return segs.map(s=>s.length>=2&&s.every((w,j)=>GROCERY.has(w.toLowerCase())||(w.toLowerCase()==='and'&&j>0))?joinItems(s):s.join(' ')).map(s=>s.replace(/\s+and$/i,'').trim()).filter(Boolean);
}
// "dentist kids need to book" → "Book dentist for the kids": a thing she named, then what needs doing to it.
export function reorderTrailingAction(seg:string):string{
 const m=/^(?!(?:i|we|he|she|they|tom|[A-Z][a-z]+)\s+(?:need|needs|has|have)\b)(.+?)\s+(?:for\s+)?(?:(the\s+)?(kids|children|boys|girls|baby|mum|dad|[A-Z][a-z]+)\s+)?(?:need|needs|has|have)\s+to\s+(?:be\s+)?([a-z]+(?:ed)?)(?:\s+(?:in|done))?$/i.exec(seg);
 if(!m)return seg;const [,thing,the,who,verb]=m;
 if(!ACTION.test(verb.replace(/ed$/,''))&&!/^(?:booked|paid|renewed|done|sorted|fixed|cancelled|ordered)$/i.test(verb))return seg;
 const v=verb.replace(/ed$/,'').replace(/^pai$/,'pay');
 const forWho=who?` for ${/^[A-Z]/.test(who)&&!/^(?:Mum|Dad)$/.test(who)?who:`${the?'the ':/^(?:kids|children|boys|girls)$/i.test(who)?'the ':''}${who.toLowerCase()}`}`:'';
 return `${v.charAt(0).toUpperCase()+v.slice(1)} ${thing}${forWho}`;
}

// Punctuated dumps: "Email Mia's teacher about camp, and cheese, milk, pasta" and "Renew the rego. book a car service.
// chicken, rice": a shopping run or a new action after a full stop or ", and" is a new thought. Paragraphs whose sentences
// don't each start a new thing (a story, a notice) are left whole for the readers built for them.
const ACTION_START=/^(?:and\s+)?(?:remind|call|ring|phone|text|email|message|book|rebook|reschedule|pay|renew|buy|order|pick up|drop off|return|send|post|cancel|organise|organize|arrange|fix|clean|pack|sign|fill|submit|lodge|check|find|ask|tell|make|collect|register|enrol|enroll|apply|print|write|finish|sort|tidy|mow|visit|confirm|reply|chase|grab|get)\b/i;
const groceryRun=(s:string)=>{const w=s.toLowerCase().replace(/^and\s+/,'').split(/[,\s]+/).filter(x=>x&&x!=='and');return w.length>=2&&w.every(x=>GROCERY.has(x));};
export function splitPunctuated(line:string):string[]{
 if(!/[.,]/.test(line)||line.length>400)return [line];
 // A condition said first ("if the quote comes back under 2k, go ahead and book him") is one thought: read.ts keeps it whole.
 if(/^(?:once|if|when|as soon as)\s/i.test(line)&&!/[.!?]\s/.test(line))return [line];
 const sentences=line.split(/(?<=[.!?])\s+/).map(x=>x.trim()).filter(Boolean);
 const pieces=sentences.flatMap(sn=>sn.split(/,?\s+and\s+(?=(?:[a-z]+,\s*)+(?:and\s+)?[a-z]+(?:[.!]?$|,?\s+and\s))|,\s+and\s+(?=(?:call|ring|book|pay|renew|buy|order|pick up|return|send|email|text|sign|get|make|fill|submit|organise|organize|check|ask|tell|collect|register|print|confirm|reply|grab|remind)\b)|,\s+and\s+(?=(?:the|my|our)\s+(?:[a-z]+\s){0,2}?(?:dishwasher|washing machine|washer|dryer|fridge|freezer|oven|hot water|heater|air ?con|car|toilet|tap|shower)\s+(?:is|has|keeps|won|isn))|(?<=,\s*(?=\S)(?!(?:borrow|buy|get|grab|pick|order|bring|pack|make|find|take|print|sort|call|ring|book|pay|email|text|sign|check|ask|tell|collect|return|send|fill|organise|organize|clean|fix|wash)\b)[^,.]+)\s+and\s+(?=(?:remind|call|ring|book|pay|renew|email|text|sign|submit|organise|organize|ask|tell|register|confirm|reply)\b)/i));
 if(pieces.length<2)return [line];
 const appliance=(p:string)=>/^(?:the|my|our)\s+(?:[a-z]+\s){0,2}?(?:dishwasher|washing machine|washer|dryer|fridge|freezer|oven|hot water|heater|air ?con|car|toilet|tap|shower)\s+(?:is|has|keeps|won|isn)/i.test(p);
 const ok=pieces.every((p,i)=>i===0?ACTION_START.test(p)||groceryRun(p.replace(/[.!]+$/,''))||p.split(/\s+/).length<=12:ACTION_START.test(p)||groceryRun(p.replace(/[.!]+$/,''))||appliance(p));
 return ok?pieces.map(p=>p.replace(/^and\s+/i,'').replace(/[.]+$/,'').trim()):[line];
}
// Separate sentences are separate thoughts ("i feel like I'm sinking. report due friday, …"): when every sentence has a few words
// (so "Dr. Smith" or "St. Kilda" aren't cut), each is read on its own, and its commas are looked at again on their own.
const HEDGE_TAIL=/^(.*\b(?:due|on|by|back|is|are|until|till)\b.*?)\s*[?.]+\s+(?:not (?:sure|100%|100 ?percent|certain|positive)|or (?:maybe )?(?:the )?\d{1,2}(?:st|nd|rd|th)?|or (?:maybe )?(?:mon|tues|wednes|thurs|fri|satur|sun)\w*|maybe|i think|(?:i )?(?:have|need|got) to (?:check|double check)|(?:i'?ll|will) check|from memory|could be wrong|don['’]?t quote me)[.?!]*$/i;
export function splitSentences(line:string):string[]{
 if(line.length>400)return [line];
 const ss=line.split(/(?<!\b(?:[A-Z]|dr|mr|mrs|ms|st|vs|approx|eg|ie|no|mt|ave|rd)\.)(?<=[a-z0-9)’'"][.!?])\s+(?=\S)/i).map(x=>x.trim()).filter(Boolean);
 // A musing tail ("…? I don't know", "Just thinking out loud") stays with what it's about.
 const TAIL=/^(?:i don['’]?t know|i dunno|dunno|idk|who knows|not sure|just (?:thinking|wondering|a thought)(?: out loud)?|thinking out loud|just saying|anyway|hmm+|lol|haha+)[.!?]*$/i;
 for(let i=ss.length-1;i>0;i--)if(TAIL.test(ss[i]))ss.splice(i-1,2,`${ss[i-1]} ${ss[i]}`);
 if(ss.length<2||ss.some(x=>x.replace(/[.!?]+$/,'').split(/\s+/).length<2))return [line];
 // Kept whole: a later sentence that leans on an earlier one ("Camp says take a torch. Need batteries for it"), a bare
 // list after its occasion ("Camp on Friday. Torch, hat, spare socks." is for the list router), and lines with no job
 // in them at all ("Mia can take Tuesday. Jo has agreed to Friday." is an arrangement, not two tasks).
 if(ss.slice(1).some(x=>/\b(?:it|them|this|that|those|these|there)\b(?![’'])/i.test(x)))return [line];
 if(!ss.every(x=>/^[A-Za-z]{2,12}:\s/.test(x))&&ss.some(x=>/,/.test(x)&&!ACTION_START.test(x)&&!/\b(?:need|have|has|got|must)\s+to\b/i.test(x)))return [line];
 const JOB=/^(?:(?:also|and|then|plus|oh|but)\s+)?(?:(?:i|we)\s+)?(?:still\s+|also\s+)?(?:need|have|has|got|must|gotta|should)\s+to\b|^(?:don['’]?t forget|remember|remind me)\b/i;
 // Labelled items ("Mon: library bag. Tue: sport uniform.") are separate things, each with its own label.
 if(!ss.every(x=>/^[A-Za-z]{2,12}:\s/.test(x))&&!ss.some(x=>ACTION_START.test(x)||JOB.test(x)))return [line];
 return ss.map(x=>x.replace(/[.]+$/,'').trim());
}

// One thing said about several ("rego, insurance and the rates are all due this month"), two jobs sharing one verb ("get the
// filter changed and the snow blower gassed up"), a fact then a job ("printer out of ink and Ava's project is due monday"), and
// a statement joined to another by ", and the X needs…": each is its own line. A leading "note to self" is dropped.
const PAIRED=new Set(['toilet paper','olive oil','orange juice','apple juice','baby wipes','sour cream','paper towel','chicken stock','fish fingers','rice crackers','coffee beans','peanut butter','tea towel','milk powder','baby food','dish liquid','washing liquid','dishwashing liquid','oat milk','soy milk','almond milk','cheese sticks','ham slices','pasta sauce','tomato sauce']);
const DONE_PP='(?:changed|fixed|serviced|cleaned|done|checked|replaced|repaired|gassed up|filled up|filled|topped up|sorted|tuned|signed|washed|mowed|swept)';
export function splitShared(line:string):string[]{
 // "eggs renew the rego", "mlk call nan tonight": shopping typed straight before a job is shopping, then the job.
 {const w=line.trim().split(/\s+/);let i=0;while(i<w.length&&i<4&&GROCERY.has(w[i].toLowerCase().replace(/[,.]$/,'')))i++;
  const rest=w.slice(i).join(' ');
  if(i>=1&&i<w.length&&w.length-i>=2&&ACTION_START.test(rest)&&!/\band\b/i.test(rest)&&!w.slice(i+1).some(x=>ACTION.test(x))&&!/^(?:water|oil|juice|honey|jam|sugar|tea|coffee)$/i.test(w[0]))return [w.slice(0,i).join(', '),rest];}
 // "milk detergent, coffee, apples": two shopping words side by side in a list are two things, unless they make one ("olive
 // oil", "toilet paper", "orange juice").
 if(/,/.test(line)){const first=line.split(',')[0].trim();const ws=first.split(/\s+/);
  if(ws.length===2&&ws.every(x=>GROCERY.has(x.toLowerCase()))&&!PAIRED.has(first.toLowerCase()))return [`${ws[0]}, ${ws[1]}${line.slice(line.indexOf(','))}`];}
 // "Note to self: you're doing better than you think" is a message to herself and keeps its label.
 let l=/^(?:note|reminder|memo) to self\s*[,:\-–]\s*(?:you|i|i['’]m|we)\b/i.test(line)?line:line.replace(/^(?:note|reminder|memo) to self\s*[,:\-–]\s*/i,'');
 const due=/^(.+?)\s+(?:are|r)\s+(?:all\s+|both\s+)?due\s+(.+?)(?:[,.!\s]+(?:ugh+|argh+|sigh|ffs|lol|fml)[.!]*)?$/i.exec(l);
 if(due){const ms=due[1].split(/\s*,\s*(?:and\s+)?|\s+and\s+/i).map(x=>x.trim().replace(/^(?:the|my|our)\s+/i,'').replace(/^(gas|water|electricity|power|phone|internet|mobile)$/i,'$1 bill')).filter(Boolean);
  if(ms.length>=2&&ms.every(m=>m.split(/\s+/).length<=4&&!ACTION_START.test(m)))return ms.map(m=>`${m} ${/s$/i.test(m)&&!/ss$/i.test(m)?"are":"is"} due ${due[2].trim()}`);}
 const pp=new RegExp(`^((?:get|have)\\s+)((?:the|my|our)\\s+.+?\\s+${DONE_PP})\\s+and\\s+((?:the|my|our)\\s+.+?\\s+${DONE_PP})$`,'i').exec(l);
 if(pp)return [`${pp[1]}${pp[2]}`,`${pp[1].trim()} ${pp[3]}`];
 const out=/^(.{2,40}?\bout of [a-z]+)\s+and\s+(.{6,})$/i.exec(l);
 if(out&&out[2].split(/\s+/).length>=3)return [out[1],out[2]];
 const parts=l.split(/,\s+and\s+(?=(?:the|my|our|[A-Z][a-z]+['’]s)\s+[^,]{1,40}?\s+(?:needs?|has|have|is|are|goes|go|must)\s)/);
 if(parts.length>1&&parts.every(x=>x.split(/\s+/).length>=3))return parts;
 return [l];
}

export function normalise(input:string):Normalised{
 const changes:Change[]=[];
 let t=input.replace(/\r\n?/g,'\n').replace(/[ \t]+/g,' ').trim();
 // Fillers and accidental repeats.
 // Voice assistants' wake words and spoken punctuation ("email Darren comma tell him…", "full stop", "new line").
 t=t.replace(WAKE,m=>{changes.push({kind:'filler',from:m.trim(),to:''});return '';});
 t=t.replace(SPOKEN_PUNCT,(m,w:string)=>{const p=/comma/i.test(w)?',':/question/i.test(w)?'?':/line|paragraph/i.test(w)?'\n':'.';changes.push({kind:'filler',from:m.trim(),to:p.trim()||'new line'});return p==='\n'?'\n':`${p} `;});
 t=t.replace(FILLERS,m=>{changes.push({kind:'filler',from:m.trim(),to:''});return '';});
 if(LEAD_FILLER.test(t)&&t.split(/\s+/).length>3)t=t.replace(LEAD_FILLER,m=>{changes.push({kind:'filler',from:m.trim(),to:''});return '';});
 t=t.replace(/\b([a-z]+)(\s+\1\b)+/gi,(m,w:string)=>{if(/^(?:that|had|very|no|bye|ha)$/i.test(w))return m;changes.push({kind:'repeat',from:m,to:w});return w;});
 // Shorthand and misspellings, token by token; capitalised words (names) and anything with digits beyond the listed shorthand left alone.
 t=t.split('\n').map(line=>line.replace(/(?<![\w@./-])([A-Za-z0-9][A-Za-z0-9'-]*)(?![\w@/-])/g,(tok:string)=>{
  const low=tok.toLowerCase();
  if(SHORTHAND[low]&&!(/^[A-Z]/.test(tok)&&low.length>3)){
   if(low==='w'&&!SHORTHAND_GUARD.w.test(tok))return tok;
   if(low==='w')return tok;   // "w" alone is too often a typo or initial: left as is
   if(low==='wed'||low==='tues'||low==='thurs')return tok;   // a short day name already reads as the day
   if(low==='info'||low==='docs'||low==='choc'||low==='veg'||low==='veggies'||low==='asap')return tok;
   changes.push({kind:'shorthand',from:tok,to:SHORTHAND[low]});return SHORTHAND[low];}
  if(/^[A-Z]/.test(tok))return tok;
  const fix=spellFix(low);if(fix){changes.push({kind:'spelling',from:tok,to:fix});return fix;}
  return tok;})).join('\n');
 // "bred" is a word, but between shopping items it's bread.
 t=t.replace(/\bbred\b/gi,(m,off:number,s:string)=>{const around=s.slice(Math.max(0,off-20),off+25).toLowerCase();
  if([...GROCERY].some(g=>g!=='bread'&&new RegExp(`\\b${g}\\b`).test(around))){changes.push({kind:'spelling',from:m,to:'bread'});return 'bread';}return m;});
 // A hedge said after the date ("due fri? not sure", "the 14th I think? or the 16th", "end of month maybe? need to check")
 // belongs to that date: it stays as "I think" so the date is kept as unsure, instead of becoming a to-do of its own.
 t=t.split('\n').map(l=>l.replace(HEDGE_TAIL,(m,head:string)=>{changes.push({kind:'filler',from:m.slice(head.length).trim(),to:'i think'});head=head.replace(/\s+maybe$/i,'');return /\b(?:i think|maybe|probably|reckon|not sure)\b/i.test(head)?head:`${head} i think`;})).join('\n');
 t=retractions(t,changes);
 t=t.split('\n').map(l=>replaceCorrection(l,changes)).join('\n');
 t=selfCorrections(t,changes);
 t=t.replace(/[ \t]+/g,' ').replace(/\s+([,.!?])/g,'$1').trim();
 // One thought per line for unpunctuated run-ons; each line read as it always has been.
 // Not for a pasted notice or email (read whole, as before), nor a paragraph that introduces someone ("Gavin is my discipline
 // lead. Our meeting was cancelled…"), which is left whole for the agent.
 const whole=t.length>600||/\b(?:subject:|from:|dear\b|kind regards|regards,)/i.test(t)||/(?:^|[.!?]\s+)[A-Z][a-z]+\s+(?:is|was)\s+(?:my|our|her|his|their)\b/.test(t);
 const lines0=whole?t.split('\n'):t.split('\n').flatMap(l=>{const x=splitShared(l);if(x.length>1||x[0]!==l)changes.push({kind:'segmented',from:l,to:x.join(' | ')});return x;});const punct=lines0.flatMap(l=>{const p=splitPunctuated(l);if(p.length>1)return p;const ss=whole?[l]:splitSentences(l);return ss.length>1?ss.flatMap(x=>splitPunctuated(x)):[l];});
 if(punct.length>t.split('\n').length||punct.join('\n')!==t){if(punct.length>lines0.length)changes.push({kind:'segmented',from:t,to:punct.join(' | ')});t=punct.join('\n');}
 const segs0=t.includes('\n')?[t]:splitRunOn(t);
 // "once the photos come back | lodge the application": a condition said first belongs with what it's waiting for.
 const segs:string[]=[];for(const x of segs0){const prev=segs[segs.length-1];
  if(prev&&/^(?:once|if|when|as soon as)\s/i.test(prev)&&!prev.split(/\s+/).slice(1).some(w=>ACTION.test(w)))segs[segs.length-1]=`${prev}, ${x}`;
  // "grandad said he'll | fix the gate": a promise cut off at its helper word goes back with what was promised.
  else if(prev&&/(?:['’]ll|['’]d|\bwill|\bwould|\bcan|\bcould|\bgonna|\bgoing to)$/i.test(prev))segs[segs.length-1]=`${prev} ${x}`;else segs.push(x);}
 if(segs.length>1){changes.push({kind:'segmented',from:t,to:segs.join(' | ')});
  t=segs.map(s=>s.toLowerCase()==='bred'?'bread':s).map(s=>{const r=reorderTrailingAction(s);if(r!==s)changes.push({kind:'reordered',from:s,to:r});return r;}).join('\n');}
 else{const r=reorderTrailingAction(t);if(r!==t&&!t.includes('\n')){changes.push({kind:'reordered',from:t,to:r});t=r;}}
 return {text:t,changes};
}
