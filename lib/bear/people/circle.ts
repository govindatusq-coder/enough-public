// The people in her life, worked out quietly from what she has already told Bear: her family and household from
// onboarding and Settings, the people she shares with, people she named to Bear ("Gavin is my discipline lead"), and the
// people her jobs are about ("Buy a present for my sister Kate", "Call Mum about Sunday"). Each person has the jobs that are
// about them. Pure rules, nothing stored and nothing guessed beyond her own words: no one is contacted, nothing is shared.
import type {Profile,Task} from '../domain/types.ts';
import type {BearStore} from '../store/store.ts';
import {ensureProfile} from '../services/profile.ts';

export type CircleGroup='family'|'friends'|'work'|'other';
export interface CircleJob{id:string;title:string;done:boolean}
export interface CirclePerson{key:string;name:string;relation:string|null;group:CircleGroup;jobs:CircleJob[];doneCount:number}

// Family words, as she'd say them. "Mum" on its own is a person; "my sister Kate" is Kate, her sister.
const FAMILY=['mum','mom','mother','dad','father','nan','nana','nanna','grandma','grandpa','granny','gran','pop','poppy','aunty','auntie','aunt',
 'uncle','sister','brother','son','daughter','wife','husband','partner','hubby','fiance','fiancee','cousin','niece','nephew','stepmum','stepdad',
 'mother-in-law','father-in-law','sister-in-law','brother-in-law','in-laws','grandson','granddaughter','godson','goddaughter','kids','child'];
const FRIENDS=['friend','bestie','best friend','mate','boyfriend','girlfriend','neighbour','neighbor'];
const WORK=['boss','manager','colleague','coworker','co-worker','lead','team lead','discipline lead','supervisor','client','hr','director','head of department','principal'];
const OTHER=['teacher','coach','doctor','gp','dentist','tutor','babysitter','nanny','cleaner','plumber','landlord','agent','vet'];
// Family words said as a name ("Call Mum", "Dad's birthday"): the person is called that.
const AS_NAME=new Set(['mum','mom','dad','nan','nana','nanna','grandma','grandpa','granny','gran','pop','poppy','aunty','auntie']);
const groupOf=(rel:string|null):CircleGroup=>{if(!rel)return 'other';const r=rel.toLowerCase();
 if(FAMILY.includes(r)||['child','partner','parent','family'].includes(r))return 'family';
 if(FRIENDS.includes(r))return 'friends';if(WORK.some(w=>r===w||r.endsWith(' '+w)))return 'work';return 'other';};
// A word with its first letter either case: "Call" and "call", "My sister" and "my sister".
const ci=(alts:string)=>alts.split('|').map(w=>w.replace(/^([a-z])/,c=>`[${c}${c.toUpperCase()}]`)).join('|');
const KIN_CI=ci([...FAMILY,...FRIENDS,...WORK,...OTHER].sort((a,b)=>b.length-a.length).map(w=>w.replace(/[-]/g,'[- ]')).join('|'));
const AS_NAME_RE='mum|mom|dad|nanna|nana|nan|grandma|grandpa|granny|gran|poppy|pop|aunty|auntie';
const PERSON_SLOT='call|ring|phone|text|message|email|e-mail|ask|tell|remind|visit|see|meet|thank|invite|pick up|drop off|collect|take|with|for|to|from|about|and';

// Capitalised words that are never a person: days, months, occasions, places and services a job names.
const NOT_NAMES=new Set(('Monday Tuesday Wednesday Thursday Friday Saturday Sunday January February March April May June July August September '+
 'October November December Christmas Xmas Easter Halloween Diwali Ramadan Eid Lunar Anzac Australia Day Mother Father Valentine Black Cyber Boxing '+
 'Medicare Centrelink ATO Telstra Optus Vodafone AGL Origin Energex Ausgrid Woolies Woolworths Coles Aldi IGA Kmart Target Bunnings Officeworks '+
 'JB Hi-Fi Myer Ikea IKEA Costco Amazon eBay Uber Menulog Netflix Spotify Apple Google Dr Mr Mrs Ms Miss Council School Uni TAFE NDIS RACQ NRMA '+
 'Qantas Virgin Jetstar Westpac ANZ CBA NAB Bank Post Office Library Pharmacy Chemist Priceline Vet GP The A An I My Our Bear Load Lego Dyson '+
 'TV Wi-Fi WiFi iPad iPhone Zoom Teams Outlook Gmail Facebook Instagram PayPal Afterpay BPAY Rego Kindy Preschool Daycare Swimming Netball Footy Soccer').split(/\s+/));

interface Seen{name:string;relation:string|null}
const norm=(s:string)=>s.toLowerCase().replace(/[’']s$/,'').trim();
const title=(s:string)=>s.replace(/\b([a-z])/g,c=>c.toUpperCase());

// Who a job is about, from her words. Returns names (with the relation she gave, when she gave one).
export function peopleIn(text:string,known:string[]=[]):{name:string;relation:string|null}[]{
 const out:{name:string;relation:string|null}[]=[];const add=(name:string,relation:string|null)=>{if(!out.some(o=>norm(o.name)===norm(name)))out.push({name,relation});};
 const t=text.replace(/\s+/g,' ');
 // Only a capital letter makes a name, so the rules below are case-sensitive, with each word allowed a capital first letter.
 const MY='(?:[Mm]y|[Oo]ur)';
 // "my sister Kate", "our neighbour Jo", "Kate (my sister)", "Kate, my sister".
 for(const m of t.matchAll(new RegExp(`\\b${MY}\\s+(${KIN_CI})\\s+([A-Z][a-z’'-]+)\\b`,'g')))if(!NOT_NAMES.has(m[2]))add(m[2],m[1].toLowerCase());
 for(const m of t.matchAll(new RegExp(`\\b([A-Z][a-z’'-]+)\\s*(?:\\(|,)\\s*${MY}\\s+(${KIN_CI})\\b`,'g')))if(!NOT_NAMES.has(m[1]))add(m[1],m[2].toLowerCase());
 // "Mum", "my mum", "Dad's birthday", "Nan". Without "my" it must be capitalised and not start a sentence as a verb
 // ("Pop the bins out" is not Pop).
 for(const m of t.matchAll(new RegExp(`(?:\\b(${MY})\\s+)?\\b(${ci(AS_NAME_RE)})\\b(?![- ]in[- ]law)`,'g'))){
  const w=m[2].toLowerCase();
  if(!m[1]){if(!/^[A-Z]/.test(m[2]))continue;if(m.index===0&&/^\s+(?:the|a|an|it|them|up|out|in|on|off|over|down|some)\b/i.test(t.slice(m[2].length)))continue;}
  add(title(w==='mom'?'mum':w),w==='mom'?'mum':w);}
 // "my boss", "my teacher": a person without a name yet, unless she named them just above.
 for(const m of t.matchAll(new RegExp(`\\b${MY}\\s+(${KIN_CI})\\b(?!\\s+[A-Z])`,'g'))){const w=m[1].toLowerCase();
  if(AS_NAME.has(w)||w==='kids'||w==='child'||w==='in-laws'||out.some(o=>o.relation===w))continue;add(`My ${w}`,w);}
 // Names she has told Bear before, wherever they come up.
 for(const k of known)if(k&&new RegExp(`\\b${k.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}(?:[’']s)?\\b`,'i').test(t))add(k,null);
 // A new name where a person goes: "call Jo", "ask Priya", "with Tom", "for Ava", "Tom and Ali", "Ava's party".
 for(const m of t.matchAll(new RegExp(`\\b(?:${ci(PERSON_SLOT)})\\s+([A-Z][a-z’'-]{1,14})\\b(?!\\s+[A-Z])`,'g'))){
  const n=m[1].replace(/[’']s$/,'');if(n.length<2||NOT_NAMES.has(n)||out.some(o=>norm(o.name)===norm(n)))continue;add(n,null);}
 for(const m of t.matchAll(/\b([A-Z][a-z]{1,14})[’']s\s+(?:birthday|bday|party|wedding|present|gift|christening|graduation|engagement|baby shower|mum|dad|school|teacher|class|swimming|footy|netball|soccer|dance|piano|appointment|homework|lunch|uniform)\b/g)){
  if(!NOT_NAMES.has(m[1]))add(m[1],null);}
 return out;
}

export function circleOf(profile:Profile,tasks:Task[],now=new Date()):CirclePerson[]{
 const seen=new Map<string,Seen>();
 const me=norm(profile.name||'');
 const put=(name:string,relation:string|null)=>{const n=name.trim();if(!n||n.length>40)return;const k=norm(n);if(!k||k===me||k==='me')return;
  const cur=seen.get(k);if(!cur){seen.set(k,{name:n,relation});return;}
  if(!cur.relation&&relation)cur.relation=relation;};
 for(const f of profile.family||[])put(f.name,f.relation==='other'?null:f.relation);
 for(const p of profile.people||[])if(p.role!=='me'&&p.role!=='pet')put(p.name,p.role==='other'?null:p.role);
 for(const k of profile.knownPeople||[])put(k.name,k.role||null);
 for(const h of profile.household||[])put(h.name.split(/\s+/)[0],null);
 const base=new Set(seen.keys());
 // Jobs from the last three months, plus everything still open.
 const since=now.getTime()-92*86400000;
 const jobs=tasks.filter(t=>t.status==='open'||(t.status==='done'&&Date.parse(t.updatedAt||'')>=since));
 const byPerson=new Map<string,CircleJob[]>();
 for(const t of jobs){
  const found=peopleIn(`${t.title}${t.forPerson?` for ${t.forPerson}`:''}`,[...seen.values()].map(s=>s.name));
  for(const p of found){put(p.name,p.relation);const k=norm(p.name);const list=byPerson.get(k)||[];if(!list.some(j=>j.id===t.id))list.push({id:t.id,title:t.title,done:t.status==='done'});byPerson.set(k,list);}
 }
 const out:CirclePerson[]=[];
 for(const [k,s] of seen){const all=byPerson.get(k)||[];
  // Someone met only in a single finished job isn't part of her life Bear should list.
  if(!base.has(k)&&!s.relation&&!all.some(j=>!j.done)&&all.length<2)continue;
  out.push({key:k,name:s.name,relation:s.relation,group:groupOf(s.relation),jobs:all.filter(j=>!j.done).slice(0,20),doneCount:all.filter(j=>j.done).length});}
 const rank:Record<CircleGroup,number>={family:0,friends:1,work:2,other:3};
 return out.sort((a,b)=>rank[a.group]-rank[b.group]||b.jobs.length-a.jobs.length||a.name.localeCompare(b.name)).slice(0,80);
}

// ---------- service ----------
export async function peopleView(store:BearStore,now=new Date()){
 const profile=await ensureProfile(store);const hidden=new Set(profile.peopleHidden||[]);
 return {people:circleOf(profile,await store.list('tasks'),now).filter(p=>!hidden.has(p.key))};
}
// "Not a person": kept off the list for good (her answer, not Bear's guess). Nothing else changes.
export async function hidePerson(store:BearStore,key:string,now=new Date()){
 const profile=await ensureProfile(store);const k=norm(key).slice(0,60);
 if(k&&!(profile.peopleHidden||[]).includes(k))await store.update('profiles',profile.id,{peopleHidden:[...(profile.peopleHidden||[]),k].slice(-200)});
 return peopleView(store,now);
}
