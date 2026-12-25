// Bear Rhythm matching: which of the 144 responsibilities a task is, by rules alone.
//
// Normalisation: lower case, punctuation and spaces tidied, Australian terms and abbreviations mapped ("appt", "tmrw",
// "chemist" → pharmacy, "tire" → tyre), lead-ins dropped ("need to", "remember to"), plurals folded, and a conservative typo
// fix (one letter wrong, missing, extra or swapped, words of five letters or more, only into the library's own words, and
// only when one word fits). Names are kept, not matched: "Wash Lily's uniforms" is uniforms, for Lily.
// Negation ("don't need to get milk", "no need to…", "skip the bins this week") and cancellation ("cancel the dentist") are
// detected: nothing is suggested for them.
//
// Evidence, strongest first (scores are rule scores, not probabilities):
//   100 the whole task is the canonical name          95 the whole task is an alternative phrase
//    90 a mapping she confirmed herself                70–90 an alternative phrase inside the task (longer = stronger)
//    60–70 a required keyword combination              fuzzy: any of the above after a typo fix, minus 15
// Below 60 is no match. If two different responsibilities score within 8 of each other (and neither is a whole-task match),
// Bear abstains: a missed suggestion is better than a wrong one. Several responsibilities in one entry ("milk and petrol")
// are reported separately and never merged. Pure: no store, no AI.
import {PATTERNS,patternById,type Pattern} from './library.ts';

export interface Match{pattern:Pattern;score:number;evidence:'canonical'|'alias'|'confirmed'|'phrase'|'keywords';fuzzy:boolean;phrase:string}
export interface Reading{
 text:string;              // normalised
 match:Match|null;         // the one responsibility, or null (unknown, ambiguous, negated)
 others:Match[];           // other responsibilities in the same entry (a compound task)
 ambiguous:boolean;negated:boolean;cancelled:boolean;
 entity:string|null;       // a named person, pet or vehicle it's for ("Lily")
 explicitRepeat:boolean;   // she said how often ("every Tuesday")
}

// ---------- normalisation ----------
const PHRASES:[RegExp,string|((m:string)=>string)][]=[
 [/\bappts?\b/g,'appointment'],[/\bapt\b/g,'appointment'],[/\bdr\b/g,'doctor'],[/\bdocs\b(?=\s+(?:appointment|visit))/g,'doctor'],
 [/\brx\b/g,'prescription'],[/\btmrw\b|\btmr\b|\btomoz\b|\btomorow\b/g,'tomorrow'],[/\barvo\b/g,'afternoon'],[/\bw\/e\b|\bweekend\b/g,'weekend'],
 [/\bchemist\b/g,'pharmacy'],[/\btires?\b/g,(m:string)=>m.endsWith('s')?'tyres':'tyre'],[/\blicense\b/g,'licence'],[/\bimmuniz/g,'immunis'],
 [/\borganiz/g,'organis'],[/\bwoolworths\b/g,'woolies'],[/\bsuper market\b/g,'supermarket'],[/\bgrocerys\b/g,'groceries'],
 [/\bpetrol station\b|\bgas station\b/g,'servo'],[/\bveg\b/g,'veg'],[/\bvegetable\b/g,'vegetables'],[/\bxmas\b|\bchrissy\b/g,'christmas'],
 [/\bbday\b|\bb day\b/g,'birthday'],[/\bpressie\b|\bprezzie\b/g,'present'],[/\bhrs\b/g,'hours'],[/\bmins\b/g,'minutes'],
 [/\bbub\b/g,'baby'],[/\bkindy\b|\bkinder\b/g,'kindergarten'],[/\bmeds\b/g,'meds'],[/\bdunny\b/g,'toilet'],[/\bloo\b(?! roll| paper)/g,'toilet'],
 [/\bservice station\b/g,'servo'],[/\bhoovering\b/g,'vacuuming'],
];
// Lead-ins and tails that don't change what the job is.
const LEAD=/^(?:(?:i|we)\s+)?(?:(?:need|have|got|must|should|gotta|gonna|want)\s+to\s+|remember\s+to\s+|don ?t\s+forget\s+(?:to\s+)?|reminder\s+(?:to\s+)?|remind\s+me\s+to\s+|must\s+|todo\s+|to\s+do\s+|pls\s+|please\s+)+/;
const TAIL=/\s+(?:today|tonight|tomorrow|this (?:week|weekend|arvo|afternoon|morning|evening)|next week|asap|on (?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day)?|(?:mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(?:day)?|again|first thing|later)+$/;
const NEGATION=/\b(?:don ?t|do not|doesn ?t|didn ?t|no need to|not|never|no longer|stop|skip|without)\b/;
const CANCEL=/\b(?:cancel(?:led|ling)?|call off|postpone|reschedul\w*|move the)\b/;
const REPEAT_WORDS=/\b(?:every|each|weekly|fortnightly|monthly|daily|nightly|yearly|annually|once a (?:week|month|year|fortnight))\b/;

export const normText=(s:string)=>s.toLowerCase().replace(/[’']/g,' ').replace(/&/g,' and ').replace(/[^a-z0-9/ ]+/g,' ').replace(/\s+/g,' ').trim();
// Plural and simple verb endings folded, for comparison only ("uniforms" = "uniform", "sheets" = "sheet").
const STEM_KEEP=new Set(['bus','gas','glass','dress','grass','class','address','pass','less','yes','this','his','its','lens','christmas','series','species','scissors','physics','news','groceries','supplies','sunnies','veggies','vegies','meds','kids','tyres','bins','lawns','weeds','rates','oshc']);
export function stem(w:string){
 if(w.length<=3||STEM_KEEP.has(w))return w;
 if(w.endsWith('ies')&&w.length>4)return w.slice(0,-3)+'y';
 if(/(?:ss|us|is)$/.test(w))return w;
 if(w.endsWith('es')&&/(?:sh|ch|x|z)es$/.test(w))return w.slice(0,-2);
 if(w.endsWith('s'))return w.slice(0,-1);
 return w;
}
const toks=(s:string)=>s.split(' ').filter(Boolean).map(stem);

/** Names it's for: "Lily's", "for Lily", "with Max". Capitals in her own words, before lower-casing. */
let NOT_NAMES:Set<string>=new Set();
export function entityIn(raw:string):string|null{
 // "Rego's due", "Car's due for a service": a library word, not a name.
 const pos=/\b([A-Z][a-z]{1,15})(?:’|')s\b/.exec(raw);if(pos&&!NOT_NAMES.has(pos[1].toLowerCase())&&!/^(?:Mum|Dad|Today|Tomorrow|Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|Woolies|Coles|Aldi|Bunnings|Kmart|Target|Specsavers)$/.test(pos[1]))return pos[1];
 const f=/\bfor\s+([A-Z][a-z]{1,15})\b/.exec(raw);if(f&&!/^(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday|Christmas|School|Work)$/.test(f[1]))return f[1];
 return null;
}

export function normalise(raw:string):{text:string;core:string;negated:boolean;cancelled:boolean;entity:string|null;explicitRepeat:boolean}{
 const entity=entityIn(raw);
 let t=normText(raw);
 for(const [re,to] of PHRASES)t=typeof to==='string'?t.replace(re,to):t.replace(re,to);
 const explicitRepeat=REPEAT_WORDS.test(t);
 // Her names are kept aside: "wash lily s uniforms" reads as "wash uniforms".
 let core=t;if(entity){const e=entity.toLowerCase();core=core.replace(new RegExp(`\\b${e}\\s+s\\b|\\bfor\\s+${e}\\b|\\b${e}\\b`,'g'),' ').replace(/\s+/g,' ').trim();}
 core=core.replace(LEAD,'').replace(TAIL,'').replace(/^(?:the|a|an|some|more)\s+/,'').trim();
 const negated=NEGATION.test(core.split(' ').slice(0,6).join(' '));
 const cancelled=CANCEL.test(core);
 return {text:t,core,negated,cancelled,entity,explicitRepeat};
}

// ---------- the index ----------
interface Entry{p:Pattern;phrase:string;toks:string[];canonical:boolean}
const ENTRIES:Entry[]=PATTERNS.flatMap(p=>p.aliases.map(a=>({p,phrase:a,toks:toks(a),canonical:a===normText(p.label)})));
// Typos are fixed on her words as written (before plurals are folded), against the library's own words.
const VOCAB=new Set(PATTERNS.flatMap(p=>p.aliases.flatMap(a=>a.split(' '))).concat(PATTERNS.flatMap(p=>p.keys.flat())));
const VOCAB_LIST=[...VOCAB].filter(w=>w.length>=4);
NOT_NAMES=new Set([...VOCAB,'it','that','this','there','what','who','tank','car','ute','van']);
// Everyday words never "corrected" into library words: real words one letter from a library word ("beach" is not "bleach",
// "garage" is not "garbage"). Found by checking the app's own text against the library; extend when one turns up.
const REAL_NEAR='prevent message width brand glass chose looks clock block broad plain stuck paste meant break score leaving feels means picking sending greet rated being thank spend replay launch breach upload shifts compose stand stock drawn blush quite stick lined changing render hover clamp leading marker contract partly timed serve codes lacks mapping prints leads failing sweep slower fired binds gross clearing healthy denial parsing plates sister garage filler firing cancer story sporty boots sweet lapse batter stove fixing slack spots stray horse beach waking resent scrap pants pacing wedding freeze needle grams earns later boost bread sheep shell spray steer stair sleet treat tread trial tribe'.split(' ');
const COMMON=new Set([...REAL_NEAR,'about','after','again','before','check','could','email','great','house','maybe','never','other','order','phone','place','please','really','right','should','something','still','their','there','these','thing','things','think','those','today','tomorrow','where','which','while','would','write','book','call','send','sort','pick','drop','make','take','with','from','this','that','what','when','have','need','work','week','school','buy','get','new','first','month','monday','tuesday','wednesday','thursday','friday','saturday','sunday']);

function oneEdit(a:string,b:string){
 if(a===b)return false;const la=a.length,lb=b.length;if(Math.abs(la-lb)>1)return false;
 if(la===lb){const d:number[]=[];for(let i=0;i<la;i++)if(a[i]!==b[i])d.push(i);
  return d.length===1||(d.length===2&&d[1]===d[0]+1&&a[d[0]]===b[d[1]]&&a[d[1]]===b[d[0]]);}
 const [s,l]=la<lb?[a,b]:[b,a];let i=0,j=0,skip=0;while(i<s.length&&j<l.length){if(s[i]===l[j]){i++;j++;}else{if(++skip>1)return false;j++;}}return true;
}
/** The conservative typo fix: only words of 5+ letters, only into library words, only when exactly one fits. */
export function fixTypos(tokens:string[]):{tokens:string[];fixed:boolean}{
 let fixed=false;
 const out=tokens.map(w=>{if(w.length<5||VOCAB.has(w)||COMMON.has(w)||/\d/.test(w))return w;
  const hits=VOCAB_LIST.filter(v=>v[0]===w[0]&&oneEdit(w,v));if(hits.length!==1)return w;fixed=true;return hits[0];});
 return {tokens:out,fixed};
}

const containsSeq=(hay:string[],needle:string[])=>{if(!needle.length||needle.length>hay.length)return -1;
 outer:for(let i=0;i<=hay.length-needle.length;i++){for(let j=0;j<needle.length;j++)if(hay[i+j]!==needle[j])continue outer;return i;}return -1;};
const has=(hay:string[],w:string)=>hay.some(h=>h===w||(w.length>=5&&h.startsWith(w)));

function score(tokens:string[],core:string,fuzzy:boolean,confirmed:Record<string,string>):Match[]{
 const out=new Map<string,Match>();const joined=tokens.join(' ');
 const put=(m:Match)=>{const o=out.get(m.pattern.id);if(!o||m.score>o.score)out.set(m.pattern.id,m);};
 const minus=fuzzy?15:0;
 const conf=confirmed[core];if(conf&&patternById(conf))put({pattern:patternById(conf)!,score:90,evidence:'confirmed',fuzzy:false,phrase:core});
 for(const e of ENTRIES){
  if(e.p.excludes.some(x=>(' '+core+' ').includes(' '+x+' ')||(' '+core).includes(' '+x+' ')))continue;
  if(e.toks.join(' ')===joined){put({pattern:e.p,score:(e.canonical?100:95)-minus,evidence:e.canonical?'canonical':'alias',fuzzy,phrase:e.phrase});continue;}
  if(containsSeq(tokens,e.toks)>=0)put({pattern:e.p,score:Math.min(90,70+e.toks.length*5)-minus+(e.toks.length===1&&e.toks[0].length<=3?-12:0),evidence:'phrase',fuzzy,phrase:e.phrase});
 }
 for(const p of PATTERNS){if(!p.keys.length||p.excludes.some(x=>(' '+core+' ').includes(' '+x+' ')))continue;
  for(const set of p.keys)if(set.every(w=>has(tokens,stem(w))))put({pattern:p,score:60+(set.length-1)*5-minus,evidence:'keywords',fuzzy,phrase:set.join(' ')});}
 return [...out.values()].sort((a,b)=>b.score-a.score||b.phrase.length-a.phrase.length);
}

const THRESHOLD=60,MARGIN=8;
/** Read one task. `confirmed` maps her own normalised wordings to responsibilities she confirmed before. */
export function read(raw:string,confirmed:Record<string,string>={}):Reading{
 const n=normalise(raw);
 const base={text:n.text,negated:n.negated,cancelled:n.cancelled,entity:n.entity,explicitRepeat:n.explicitRepeat};
 if(!n.core)return {...base,match:null,others:[],ambiguous:false};
 // A compound entry: each part on its own ("milk and petrol", "bins, recycling").
 const parts=n.core.split(/\s*(?:,|;|\band then\b|\bthen\b|\balso\b|\bplus\b|\band\b)\s*/).filter(x=>x.split(' ').length>=1&&x.length>1);
 // A fixed word only counts if the phrase it completes explains the whole job (apart from little words), or is several words
 // long: "vaccum the house" yes, "pack for the beach weekend" never becomes bleach.
 const LITTLE=new Set(['do','the','a','an','my','our','some','get','go','to','up','out','in','on','for','of','and','put','take','buy','pick','book','restock','refill','order','pay','check','make','clean','wash','renew','need','more','new']);
 const explains=(m:Match,fx:string)=>m.phrase.split(' ').length>=2||toks(fx).filter(w=>!LITTLE.has(w)).every(w=>toks(m.phrase).includes(w));
 const readPart=(s:string)=>{const t=toks(s);let ms=score(t,s,false,confirmed);
  // A typo fix is tried unless the words already match outright; the fixed reading is used only if it scores higher
  // (after its 15-point penalty).
  if(!ms.length||ms[0].score<95){const f=fixTypos(s.split(' ').filter(Boolean));if(f.fixed){const fx=f.tokens.join(' ');const fm=score(toks(fx),fx,true,confirmed).filter(m=>explains(m,fx));if(fm.length&&(!ms.length||fm[0].score>ms[0].score))ms=fm;}}
  return ms;};
 let ms=readPart(n.core);
 if(parts.length>1){
  const each=parts.map(readPart).map(x=>x[0]).filter((m):m is Match=>!!m&&m.score>=THRESHOLD);
  const ids=new Set(each.map(m=>m.pattern.id));
  // A phrase that itself has "and" in it ("fruit and veg", "meat and fish") is one thing.
  const whole=ms[0]&&ms[0].score>=THRESHOLD&&/\band\b/.test(ms[0].phrase);
  if(ids.size>1&&!whole){const sorted=each.sort((a,b)=>b.score-a.score);return {...base,match:null,others:dedupe(sorted),ambiguous:false};}
 }
 ms=ms.filter(m=>m.score>=THRESHOLD);
 if(!ms.length)return {...base,match:null,others:[],ambiguous:false};
 const [top,next]=ms;
 const ambiguous=!!next&&next.pattern.id!==top.pattern.id&&top.score<95&&top.score-next.score<MARGIN&&!sameFamily(top,next);
 if(ambiguous)return {...base,match:null,others:ms.slice(0,3),ambiguous:true};
 return {...base,match:top,others:[],ambiguous:false};
}
// Two readings that are really one ("pick up script" is both collection and renewal-ish): the longer phrase already won.
function sameFamily(a:Match,b:Match){return a.phrase.includes(b.phrase)&&a.phrase!==b.phrase;}
function dedupe(ms:Match[]){const seen=new Set<string>();return ms.filter(m=>!seen.has(m.pattern.id)&&!!seen.add(m.pattern.id));}

/** The responsibility, if Bear is sure enough and it isn't negated or cancelled. */
// Responsibilities that ARE a cancellation or a stop: "cancel the appointment", "cancel Netflix".
const CANCELLING=new Set(['LB141','LB082']);
// Readings are kept (by her exact words) so reading a long history again is quick; a wording she confirmed is checked on top.
const CACHE=new Map<string,Reading>();
function cached(raw:string):Reading{let r=CACHE.get(raw);if(!r){r=read(raw);if(CACHE.size>20000)CACHE.clear();CACHE.set(raw,r);}return r;}
export function matchTask(raw:string,confirmed:Record<string,string>={}):Match|null{
 const r=cached(raw);
 const conf=Object.keys(confirmed).length?confirmed[normalise(raw).core]:undefined;
 const mine=conf&&patternById(conf)&&(!r.match||r.match.score<95)?{pattern:patternById(conf)!,score:90,evidence:'confirmed' as const,fuzzy:false,phrase:normalise(raw).core}:null;
 const m=mine||r.match;if(!m)return null;
 if(r.cancelled&&!CANCELLING.has(m.pattern.id))return null;
 if(r.negated&&!(CANCELLING.has(m.pattern.id)&&!/\b(?:don ?t|do not|no need|not|never)\b/.test(r.text)))return null;
 return m;
}
