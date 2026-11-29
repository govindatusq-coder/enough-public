// Establish the outcome before creating work (pure; no store). What does she want: something remembered, interpreted,
// arranged...? Is it a new responsibility, an update to one, information Bear should keep, or a notice needing nothing?
// Only shapes Bear can carry end to end are recognised here; everything else returns null and is read exactly as before.
import {addDays,parseAUDate} from '../domain/dates.ts';
import {sortOne} from '../services/sorter.ts';

const MONTH='(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t(?:ember)?)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)';
// An explicit day and month anywhere in the text ("16 Dec", "December 16"); a date already past this year means next year.
export function explicitDate(text:string,today:string):string|null{
 const t=text.toLowerCase().replace(/(\d)(st|nd|rd|th)\b/g,'$1');const y=+today.slice(0,4);
 const m=new RegExp(`\\b(\\d{1,2})\\s+(${MONTH})\\b|\\b(${MONTH})\\s+(\\d{1,2})\\b`).exec(t);if(!m)return null;
 const span=m[1]?`${m[1]} ${m[2]}`:`${m[4]} ${m[3]}`;const d=parseAUDate(span,y);if(!d)return null;
 return d<today?parseAUDate(span,y+1):d;
}
export function timeIn(text:string):string|null{
 const m=/\b(\d{1,2})(?:[:.](\d{2}))?\s*(am|pm)\b/i.exec(text);
 if(m){let h=+m[1]%12;if(/pm/i.test(m[3]))h+=12;return `${String(h).padStart(2,'0')}:${m[2]||'00'}`;}
 const n=/\b([01]?\d|2[0-3]):([0-5]\d)\b/.exec(text);return n?`${n[1].padStart(2,'0')}:${n[2]}`:null;
}
const dateIn=(text:string,today:string)=>explicitDate(text,today)||sortOne(text,today).deadline;

export interface PersonFact{name:string;role:string}
export type Reading=
 |{kind:'facts';people:PersonFact[];leaveFrom:string|null}
 |{kind:'reschedule';topic:string;who:string;whoIsRole:boolean;people:PersonFact[];leaveFrom:string|null}
 |{kind:'slot';date:string;time:string|null;text:string;weekdayClash:string|null}
 |{kind:'no_action';reason:string;past:boolean}
 // She chose to opt out: a note to the stated teacher, drafted; sending it is her tap.
 |{kind:'opt_out';child:string;what:string;teacher:string|null;email:string|null}
 |{kind:'venue_change';activity:string;venue:string;finishes:{group:string;time:string}[];dateStated:string|null;relative:boolean}
 // Things that must be together somewhere by a time: "at her dad's by Thursday night". Buying is only part of it.
 |{kind:'kit';event:string;items:string[];destination:string;by:string|null;byText:string}
 // Questions to take to an appointment, kept private in her own words; never advice, never shared unless she chooses.
 |{kind:'agenda';who:string;items:string[];when:string|null;append:boolean};

const ROLE_WORDS='(?:discipline lead|line manager|manager|boss|supervisor|team lead|head of department|hod|principal|coach|teacher|mentor|director|dean|lead)';
const CAP='[A-Z][a-z]+(?:\\s[A-Z][a-z]+)?';
// "Gavin is my discipline lead", "my discipline lead is Gavin", "my discipline lead (Gavin)".
export function peopleIn(text:string):PersonFact[]{
 const out:PersonFact[]=[];const re=[new RegExp(`\\b(${CAP}) is my (${ROLE_WORDS})\\b`,'g'),new RegExp(`\\bmy (${ROLE_WORDS}),? (?:is |\\()?(${CAP})\\b`,'gi')];
 for(const m of text.matchAll(re[0]))out.push({name:m[1],role:m[2].toLowerCase()});
 for(const m of text.matchAll(re[1]))if(/^[A-Z]/.test(m[2])&&!/^(?:Is|The|And|But)$/.test(m[2]))out.push({name:m[2],role:m[1].toLowerCase()});
 return out.filter((p,i)=>out.findIndex(q=>q.name===p.name&&q.role===p.role)===i);
}
// "before I go on leave on 21 Dec": a boundary she'd like to meet before. A preference, never a confirmed time.
export function leaveIn(text:string,today:string):string|null{
 const m=/\b(?:go(?:ing)? on|start(?:ing)?|off on|my)\s+(?:annual |parental |maternity |long service |holiday )?leave\b[^.!?\n]{0,30}/i.exec(text);if(!m)return null;
 return explicitDate(m[0],today)||dateIn(m[0],today);
}
const MEETING='(?:meeting|conversation|catch[- ]?up|chat|call|1:1|one[- ]on[- ]one|review|check[- ]in|appointment)';
const RESCHEDULE=/\b(re-?schedul\w*|rebook\w*|find (?:a |another |a new )?time|move (?:it|this|the \w+|our \w+)|set up (?:a )?new time)\b/i;
export function interpret(text:string,today:string,ctx:{openReschedules:{id:string;who:string}[]}={openReschedules:[]}):Reading|null{
 const t=text.trim();if(!t||t.length>1500)return null;
 const people=peopleIn(t);const leaveFrom=leaveIn(t,today);
 // An opt-out-only notice: the default happens unless she objects. Interpreting it is the whole job.
 if(/\bopt(?:ing)?[- ]?out\b/i.test(t)&&/\b(automatic(?:ally)?|by default|unless|only (?:if|need to)|no (?:action|need)|don[’']t need to do anything|nothing (?:you need )?to do|will (?:take part|participate|be included))\b/i.test(t)&&!/\bi (?:want|need|would like) to opt/i.test(t))
  {// A date that has gone: archived as past, with no claim about whether anyone took part.
   const passed=(()=>{const m=/\b(\d{1,2})\s+(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)\w*\s+(\d{4})\b/i.exec(t);if(!m)return false;const d=parseAUDate(`${m[1]} ${m[2]} ${m[3]}`);return !!d&&d<today;})();
   return passed?{kind:'no_action',reason:'That date has already passed, so there’s nothing to do. I haven’t assumed whether anyone took part.',past:true}:{kind:'no_action',reason:'This only needs a reply if you want to opt out.',past:false};}
 const opt=/\b(?:i|we)(?:'d|’d| would)?\s+(?:want|like|need|have decided|'ve decided|’ve decided)\s+to\s+opt\s+([A-Z][a-z]+|him|her|them|my \w+)\s+out\s+of\s+(?:the\s+)?([^.,;!?\n]+)/i.exec(t);
 if(opt){const teach=/\b(Ms|Mr|Mrs|Miss|Dr)\.?\s+([A-Z][a-z]+)/.exec(t);const email=/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/.exec(t)?.[0]||null;
  return {kind:'opt_out',child:opt[1],what:opt[2].trim().replace(/\s+(?:and|but)\s.*$/,''),teacher:teach?`${teach[1]} ${teach[2]}`:null,email};}
 // Rescheduling a meeting she (or they) cancelled.
 const meet=new RegExp(`\\b(?:the |our |my |a )?((?:[a-z]+\\s){0,3}?${MEETING})(?:\\s+with\\s+((?:my |the |our )?(?:${ROLE_WORDS}|${CAP})))?`,'i').exec(t);
 if(meet&&(RESCHEDULE.test(t)||/\bcancel+ed\b/i.test(t)&&/\b(need|have) to\b/i.test(t))&&!/^\s*(?:did|have|has|is|was)\b/i.test(t)){
  const raw=(meet[2]||'').replace(/^(?:my|the|our)\s+/i,'');const whoIsRole=!!raw&&new RegExp(`^${ROLE_WORDS}$`,'i').test(raw);
  const words=meet[1].toLowerCase().split(/\s+/);while(words.length>1&&/^(?:the|our|my|a|i|to|need|needs|cancel+ed|re-?schedul\w*|rebook\w*|move|missed|postponed|this|that|and)$/.test(words[0]))words.shift();const topic=words.join(' ');
  return {kind:'reschedule',topic,who:raw,whoIsRole,people,leaveFrom};
 }
 // An agreed slot for an open reschedule: "Gavin says Tuesday 16 Dec at 2pm works".
 if(ctx.openReschedules.length&&/\b(works|suits|agreed|confirmed|locked in|is good|is fine|booked|sounds good|let'?s do|we'?re meeting|meeting is)\b/i.test(t)){
  const date=dateIn(t,today);const named=ctx.openReschedules.some(r=>r.who&&new RegExp(`\\b${r.who.split(' ')[0]}\\b`,'i').test(t));
  // "Tuesday 16 Dec" when the 16th is a Wednesday: never pick one silently.
  const wd=/\b(mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\b/i.exec(t)?.[1]?.slice(0,3).toLowerCase()||null;
  const actual=date?['sun','mon','tue','wed','thu','fri','sat'][new Date(date+'T12:00:00Z').getUTCDay()]:null;
  if(date&&(named||ctx.openReschedules.length===1))return {kind:'slot',date,time:timeIn(t),text:t,weekdayClash:explicitDate(t,today)&&wd&&actual&&wd!==actual?wd:null};
 }
 // A pickup or activity moving venue ("Swimming has moved to the gym. Bronze finishes 4:15pm.").
 const venue=/\b(swim(?:ming)?|training|practice|rehearsal|sport|pickup|pick-up|class)\b[^.!?\n]{0,60}?\b(?:moved?|moving|is now|will be|instead|relocated|changed)\b[^.!?\n]{0,30}?\b(?:to|at|in) (?:the )?([a-z][a-z ]{1,30}?(?:gym|hall|pool|oval|court|field|library|centre|center|room))\b/i.exec(t);
 if(venue){
  const finishes=[...t.matchAll(/\b([A-Z][a-z]+)\s+(?:squad\s+)?(?:finish(?:es)?|ends?|pick(?:-| )?up)\s+(?:at\s+)?(\d{1,2}(?:[:.]\d{2})?\s*(?:am|pm)?)/g)].map(m=>({group:m[1],time:timeIn(/[ap]m/i.test(m[2])?m[2]:m[2]+'pm')||m[2]}));
  return {kind:'venue_change',activity:venue[1].toLowerCase().replace(/^swim$/,'swimming'),venue:venue[2].trim().replace(/^the\s+/i,''),finishes,dateStated:explicitDate(t,today),relative:/\b(today|this (?:afternoon|morning|evening)|tonight|tomorrow)\b/i.test(t)};
 }
 const kit=/^(?:for (?:the |her |his |our |their )?([a-z][a-z' ]{1,30}?)[,:]?\s+)?(?:we|she|he|they|i)\s+(?:need|needs|will need)\s+(.+?)\s+(?:at|to)\s+((?:her|his|my|our|their|the)\s+[a-z]+[’']?s?(?:\s+(?:place|house))?|[A-Z][a-z]+[’']s(?:\s+(?:place|house))?)\s+by\s+([^.!?]+)[.!]?$/i.exec(t);
 if(kit){const items=kit[2].split(/,\s*|\s+and\s+/).map(x=>x.replace(/^(?:the|a|an|her|his|some)\s+/i,'').trim()).filter(Boolean);
  if(items.length)return {kind:'kit',event:(kit[1]||'').trim(),items,destination:kit[3].trim(),by:dateIn(kit[4],today),byText:kit[4].trim()};}
 const WHO='(GP|doctor|dentist|physio|psychologist|paediatrician|pediatrician|specialist|obstetrician|midwife|counsellor)';
 const ag=new RegExp(`^(?:my |the )?${WHO}\\b([^:]{0,30}):\\s*(?:ask (?:about|re|regarding|if|whether)\\s+|questions?:?\\s*)?(.+?)[.!?]?$`,'i').exec(t)
  ||new RegExp(`^(?:remember to |need to )?ask (?:my |the )?${WHO} about (.+?)[.!?]?$`,'i').exec(t);
 const also=new RegExp(`^(?:my |the )?${WHO} (?:also )?(?:needs? to know|should know|should hear) about (.+?)[.!?]?$`,'i').exec(t);
 if(ag||also){const m=ag||also!;const body=ag?(ag.length===4?ag[3]:ag[2]):also![2];const whenText=ag&&ag.length===4?ag[2]:'';
  const items=body.split(/,\s*|\s+and\s+(?:the\s+)?|\s*;\s*/).map(x=>x.replace(/^(?:about|the|my|ask about)\s+/i,'').trim()).filter(Boolean);
  const who=m[1].length<=3?m[1].toUpperCase():m[1].toLowerCase();
  return {kind:'agenda',who,items,when:whenText.trim()?dateIn(whenText,today):null,append:!!also};}
 if(people.length||leaveFrom&&/\b(probably|need|have) to meet\b/i.test(t))return {kind:'facts',people,leaveFrom};
 return null;
}
export const nextWorkday=(d:string)=>addDays(d,1);
