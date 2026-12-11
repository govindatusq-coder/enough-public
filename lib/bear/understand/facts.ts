// "I need to remember this" (informational load): a fact she drops ("Ava's shoe size is 3", "Rebels netball email is
// info@…", "the plumber's number is 0412 345 678") is kept as something Bear remembers, not filed as a to-do. Asking for it
// later ("What's the Rebels email?", "Ava's shoe size?") is answered from what she kept. Kept in her profile's facts, shown
// and forgettable in what Bear remembers. Never a password, PIN, card or bank number (read.ts keeps those out first).
import type {Fact} from '../systems/types.ts';

// What a fact can be about, with the key it's kept under and how it's said back. Only everyday details: nothing that works
// as a credential or an identity number.
const ATTRS:[RegExp,string,string][]=[
 [/e-?mail(?:\s+address)?/,'email','email'],
 [/(?:phone|mobile|mob|cell|contact)(?:\s+(?:number|no\.?|#))?|number|no\./,'phone','number'],
 [/(?:home\s+|postal\s+|street\s+)?address/,'address','address'],
 [/website|web\s*site|site/,'website','website'],
 [/shoe\s+size/,'shoe_size','shoe size'],
 [/(?:clothes|clothing|dress|pants|shirt|top)\s+size/,'clothes_size','clothes size'],
 [/uniform\s+size/,'uniform_size','uniform size'],
 [/hat\s+size/,'hat_size','hat size'],
 [/nappy\s+size/,'nappy_size','nappy size'],
 [/size/,'size','size'],
 [/(?:class(?:room)?\s+)?teacher/,'teacher','teacher'],
 [/(?:swimming\s+|swim\s+|netball\s+|footy\s+|soccer\s+)?coach/,'coach','coach'],
 [/(?:doctor|gp|dr)/,'doctor','doctor'],
 [/dentist/,'dentist','dentist'],
 [/vet/,'vet','vet'],
 [/physio/,'physio','physio'],
 [/hairdresser|barber/,'hairdresser','hairdresser'],
 [/babysitter|sitter|nanny/,'babysitter','babysitter'],
 [/birthday|bday|date\s+of\s+birth|dob/,'birthday','birthday'],
 [/allerg(?:y|ies)/,'allergies','allergies'],
 [/class|room|year\s+level|year/,'class','class'],
 [/locker(?:\s+number)?/,'locker','locker'],
 [/(?:membership|member|policy|customer|reference|booking)\s+(?:number|no\.?)/,'reference','reference number'],
 [/rego(?:\s+number)?|number\s+plate|plate/,'rego','rego'],
 [/username|user\s+name|login/,'username','username'],
];
const ATTR_RE=ATTRS.map(([re])=>re.source).join('|');
const LEAD=/^(?:(?:please\s+)?remember(?:\s+that)?|note(?:\s+to\s+self)?|fyi|for\s+(?:the\s+)?record|just\s+so\s+you\s+know|bear,?)[:,]?\s+/i;
// A value that is really a time ("is on Tuesday", "is due Friday") makes it an appointment or a deadline, not a fact.
const NOT_VALUE=/^(?:due|on|at|by|next|this|tomorrow|today|tonight|coming|in\s+\d|booked|overdue|expir|running|low|out|broken|leaking|not\b|getting|going|needs?|coming)\b/i;
// A date or a hedge ("the 14th i think", "Friday at 3") is an appointment or a guess, not a fact to keep. Birthdays are the exception.
const DATEISH=/^(?:the\s+)?\d{1,2}(?:st|nd|rd|th)\b|^(?:mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?|sun)(?:day)?\b|^\d{1,2}(?::\d{2})?\s*(?:am|pm)\b|^(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d|^\d{1,2}\s+(?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)/i;
const HEDGE=/\b(?:i\s+think|i\s+reckon|maybe|probably|not\s+sure|need\s+to\s+confirm|or\s+the\s+\d)/i;
const ACTION=/\b(?:need(?:s)?\s+to|have\s+to|must|should|buy|call|ring|book|pay|order|email\s+(?:them|her|him)|send|pick\s+up|drop\s+off|remind\s+me)\b/i;
const tidy=(s:string)=>s.replace(/\s+/g,' ').trim();
const SUBJECT_STOP=/^(?:the|my|our|a|an|her|his|their)$/i;
const SERVICE='plumber|electrician|dentist|doctor|vet|mechanic|landlord|agent|builder|babysitter|physio|hairdresser';
// "the plumbers number" (no apostrophe) is the plumber's number.
const cleanSubject=(s:string)=>tidy(s).split(' ').filter((w,i)=>!(i===0&&SUBJECT_STOP.test(w))).join(' ').replace(/['’]s$|s['’]$/i,'').replace(new RegExp(`^(${SERVICE})s$`,'i'),'$1');
function attrOf(raw:string):{key:string;label:string}|null{
 const a=tidy(raw).toLowerCase();
 for(const [re,key,label] of ATTRS)if(new RegExp(`^(?:${re.source})$`,'i').test(a))return {key,label};
 return null;
}
export interface DroppedFact{subject:string|null;key:string;label:string;value:string}

/** A fact she stated, or null. "Ava's shoe size is 3", "Rebels netball email is x@y", "email for the Rebels is x@y". */
export function factIn(text:string):DroppedFact|null{
 const s=tidy(text).replace(LEAD,'').replace(/[.!]+$/,'');
 if(!s||s.length>160||/\?$/.test(s))return null;
 // "<subject>('s) <attribute> is <value>"
 let m=new RegExp(`^(?:(.{1,40}?)(?:['’]s|s['’])?\\s+)?(${ATTR_RE})\\s+(?:is|are|=|:|-)\\s*(.+)$`,'i').exec(s);
 let subject:string|null=null,attr:string,value:string;
 if(m){subject=m[1]?cleanSubject(m[1]):null;attr=m[2];value=m[3];}
 else{
  // "<attribute> for <subject> is <value>", "<subject> <attribute>: <value>"
  m=new RegExp(`^(?:the\\s+)?(${ATTR_RE})\\s+(?:for|of)\\s+(.{1,40}?)\\s+(?:is|are|=|:|-)\\s*(.+)$`,'i').exec(s);
  if(!m)return null;attr=m[1];subject=cleanSubject(m[2]);value=m[3];
 }
 const a=attrOf(attr);if(!a)return null;
 // "My number", "our address": hers, kept without a subject.
 const own=!!m&&/^(?:my|our)$/i.test(tidy(subject===''?(m[1]||''):'').replace(/['’]s$/,''));
 if(subject==='')subject=null;
 value=tidy(value);if(!value||value.length>100||NOT_VALUE.test(value)||ACTION.test(value)||ACTION.test(subject||'')||HEDGE.test(value))return null;
 if(a.key!=='birthday'&&DATEISH.test(value))return null;
 // A subject that is really a verb phrase ("I need the …") isn't a fact.
 if(subject&&(/^(?:i|we|you|they|he|she|it)\b/i.test(subject)||subject.split(' ').length>5))return null;
 // A bare "number"/"size"/"class" needs someone or something it belongs to.
 if(!subject&&!own&&['phone','size','class','reference','website'].includes(a.key))return null;
 // A number has to look like one; an email like an email.
 if(a.key==='phone'&&!/\d{3}/.test(value.replace(/\s/g,'')))return null;
 if(a.key==='email'&&!/@/.test(value))return null;
 return {subject,key:a.key,label:a.label,value};
}

export interface AskedFact{subject:string|null;key:string;label:string}
/** A question about something she may have kept: "What's the Rebels email?", "Ava's shoe size?", "what is Ava's teacher". */
export function askedFact(text:string):AskedFact|null{
 const s=tidy(text).replace(/^(?:hey\s+)?bear,?\s+/i,'').replace(/[?!.]+$/,'');
 let m=new RegExp(`^(?:what(?:['’]s|\\s+is|\\s+are|s)|whats|what\\s+was|who(?:['’]s|\\s+is)|remind\\s+me\\s+(?:of\\s+)?)\\s+(?:the\\s+)?(?:(.{1,40}?)(?:['’]s|s['’])?\\s+)?(${ATTR_RE})$`,'i').exec(s);
 let subject:string|null=null,attr:string;
 if(m){subject=m[1]?cleanSubject(m[1]):null;attr=m[2];}
 else{
  m=new RegExp(`^(?:what(?:['’]s|\\s+is|s)|whats|who(?:['’]s|\\s+is))\\s+(?:the\\s+)?(${ATTR_RE})\\s+(?:for|of)\\s+(.{1,40})$`,'i').exec(s);
  if(m){attr=m[1];subject=cleanSubject(m[2]);}
  else{
   // "Ava's shoe size?" on its own, only as a question.
   if(!/\?\s*$/.test(text))return null;
   m=new RegExp(`^(.{1,40}?)(?:['’]s|s['’])\\s+(${ATTR_RE})$`,'i').exec(s);if(!m)return null;
   subject=cleanSubject(m[1]);attr=m[2];
  }
 }
 const a=attrOf(attr);if(!a)return null;
 if(subject==='')subject=null;
 if(subject&&/^(?:i|we|you|they|it|that|this)$/i.test(subject))return null;
 return {subject,key:a.key,label:a.label};
}

const words=(s:string|null)=>(s||'').toLowerCase().replace(/['’]s\b/g,'').split(/[^a-z0-9]+/).filter(w=>w.length>1&&!['the','my','our','club','team','netball','footy','school'].includes(w)).map(w=>w.length>3?w.replace(/s$/,''):w);
// Two subjects are the same if they share a naming word ("Rebels" and "Rebels netball club").
const sameSubject=(a:string|null,b:string|null)=>{if(!a||!b)return !a&&!b;const x=new Set(words(a));return words(b).some(w=>x.has(w))||a.toLowerCase()===b.toLowerCase();};

/** The kept fact that answers the question, or null. Never a guess between two. */
export function answerFrom(facts:Fact[],q:AskedFact):Fact|null{
 const keys=q.key==='size'?['size','shoe_size','clothes_size','uniform_size','hat_size','nappy_size']:[q.key];
 const mine=facts.filter(f=>!f.system&&keys.includes(f.key));
 const hits=q.subject?mine.filter(f=>sameSubject(f.subject,q.subject)):mine;
 return hits.length===1?hits[0]:hits.length>1&&q.subject?hits.sort((a,b)=>b.at.localeCompare(a.at))[0]:null;
}

/** Kept: the newest value replaces an older one for the same thing. */
export function keepFact(facts:Fact[],f:DroppedFact,now:Date):Fact[]{
 const next:Fact={subject:f.subject,key:f.key,value:f.value,level:'confirmed',source:'said',system:null,at:now.toISOString()};
 return [...facts.filter(x=>!(!x.system&&x.key===f.key&&sameSubject(x.subject,f.subject)&&(x.subject||'').toLowerCase()===(f.subject||'').toLowerCase())),next];
}

const cap=(s:string)=>s?s.charAt(0).toUpperCase()+s.slice(1):s;
/** "Ava’s shoe size", "Rebels netball email", "the plumber’s number". */
export function factName(subject:string|null,label:string):string{
 if(!subject)return `your ${label}`;
 // A person or a named thing takes an apostrophe; a club or a service reads better without one.
 return /^[A-Z][a-z]+$/.test(subject)?`${subject}’s ${label}`:new RegExp(`^(?:${SERVICE}|school|daycare|kindy)$`,'i').test(subject)?`the ${subject.toLowerCase()}’s ${label}`:`${cap(subject)} ${label}`;
}
