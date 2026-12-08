// Matching what she dropped to a Bear System. Bear's own rules only (no AI, no cost): phrases in each system, the grocery
// vocabulary the list router already uses, and a few slots (whose it is, which activity, which day). Pure, so every decision
// can be tested. A match is a nomination: whether it becomes a suggestion is decided in service.ts.
import {groceryHits} from '../lists/router.ts';
import {SYSTEMS} from './catalogue.ts';
import type {BearSystem,CategoryKey,HouseholdKey,Need} from './types.ts';

export interface Match{system:BearSystem;score:number;hits:string[];person:string|null;activity:string|null;day:string|null;place:string|null}
export interface MatchContext{
 known?:string[];                 // names she has told Bear (people, family, known people)
 household?:HouseholdKey[]|null;  // what she said at home (null: not answered)
 categories?:CategoryKey[]|null;  // what she'd like help with (null: not answered)
 working?:boolean|null;           // she works (false only when she said she isn't working)
 weekday?:string;                 // today's weekday, e.g. "Tuesday"
}

export const clean=(s:string)=>' '+s.toLowerCase().replace(/[’'`]/g,'').replace(/[^a-z0-9]+/g,' ').trim()+' ';
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const PATTERNS=new Map<string,{re:RegExp;strong:boolean;word:string}[]>();
function patterns(s:BearSystem){
 let p=PATTERNS.get(s.id);if(p)return p;
 p=s.words.map(w=>{const strong=w.startsWith('!');const body=clean(w.replace(/^!/,'').replace(/\*$/,'')).trim();const star=w.endsWith('*');
  return {strong,word:body,re:new RegExp(' '+body.split(' ').map(esc).join(' ')+(star?'[a-z]*':'')+' ')};});
 PATTERNS.set(s.id,p);return p;
}
// How strongly one piece of text points at one system (each phrase counts once; strong phrases count double).
export function scoreText(s:BearSystem,text:string){
 const t=clean(text);let score=0;const hits:string[]=[];
 for(const p of patterns(s))if(p.re.test(t)){score+=p.strong?2:1;hits.push(p.word);}
 return {score,hits};
}

// Grocery-list words that aren't her own staples (pet food has its own system; "food" alone says nothing).
const NOT_STAPLES=new Set(['dog','cat','food','kibble','biscuits','formula','baby','lunchbox','frozen']);
const ACTIVITY=/\b(swimming|swim lessons?|soccer|football|footy|netball|basketball|dance|ballet|piano|guitar|violin|music lessons?|karate|taekwondo|gymnastics|tennis|cricket|rugby|hockey|athletics|nippers|scouts|cubs|guides|choir|drama|tutoring|training|rehearsal)\b/i;
const DAYS=['Sunday','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday'];
const NOT_NAMES=new Set(['I','The','A','An','My','Our','Book','Call','Buy','Get','Pack','Pick','Ring','Email','Text','Make','Take','Order','Pay','Find','Fix','Check','Send','Clean',
 'Sort','Plan','Easy','Need','Remember','School','Christmas','Easter','Xmas','Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday','January','February','March',
 'April','May','June','July','August','September','October','November','December','Bear','Save','Ask','Tell','Go','Do','Put','Write','Return','Renew','Cancel','Organise','Organize',
 'Sign','Drop','Collect','Grab','Try','Look','Start','Finish','Prepare','Prep','New','Next','This','Last','Tomorrow','Today','Tonight','Weekend','Woolies','Woolworths','Coles','Aldi',
 'Kmart','Target','Bunnings','Costco','Ikea','Netflix','Spotify','Medicare','GP','Dr','It','We','They','He','She','You','If','When','Before','After']);
const okName=(n:string)=>!NOT_NAMES.has(n)&&n.length>=2;
// Whose it is: someone she has named before, or a name used the way people talk about a person ("Emma wants…", "Ava’s party",
// "a present for Mum"). Never guessed from anything else.
export function personIn(text:string,known:string[]=[]):string|null{
 for(const k of known){if(!k)continue;if(new RegExp(`\\b${esc(k)}\\b`,'i').test(text))return k;}
 const pats=[/(?:^|[.,;:!?]\s*|\b(?:the|and|but|so)\s+)([A-Z][a-z]{1,14})\s+(?:wants|would|needs|asked|loves|is|has|turns|said|likes)\b/,/\b([A-Z][a-z]{1,14})(?:’s|'s)\s/,/\b(?:for|from|to)\s+([A-Z][a-z]{1,14})(?:’s|'s)?\b/];
 for(const re of pats){const m=re.exec(text);if(m&&okName(m[1]))return m[1];}
 return null;
}
// Where she's going ("Pack for Melbourne", "trip to Bali").
export function placeIn(text:string):string|null{
 const m=/\b(?:for|to|in)\s+([A-Z][a-z]+(?:\s[A-Z][a-z]+)?)\b/.exec(text);return m&&okName(m[1].split(' ')[0])?m[1]:null;
}
function dayIn(text:string,weekday?:string):string|null{
 const d=DAYS.find(x=>new RegExp(`\\b${x}s?\\b`,'i').test(text));if(d)return d;
 if(!weekday)return null;
 if(/\btomorrow\b/i.test(text))return DAYS[(DAYS.indexOf(weekday)+1)%7];
 return weekday;   // "tonight", or no day said: the day she's telling Bear (asked as a question, never assumed)
}

const KIDS:HouseholdKey[]=['baby','preschool','primary','teen'];
// A system for children is never offered to someone who said there are none; one for pets, never without pets; and so on.
export function fits(needs:Need[],c:MatchContext):boolean{
 const h=c.household;
 for(const n of needs){
  if(n==='work'){if(c.working===false)return false;continue;}
  if(!h||!h.length)continue;   // not answered: the words she used are the evidence (still only ever a question)
  if(n==='children'&&!h.some(x=>KIDS.includes(x)))return false;
  if(n==='school'&&!h.some(x=>x==='primary'||x==='teen'))return false;
  if(n==='young'&&!h.some(x=>x==='baby'||x==='preschool'))return false;
  if(n==='pets'&&!h.includes('pets'))return false;
  if(n==='partner'&&!h.includes('partner'))return false;
  if(n==='carer'&&!h.includes('carer'))return false;
 }
 return true;
}

// Every system the titles point at, best first. Titles are what Drop Bear made from her words (one thing per title).
export function matchTitles(titles:string[],c:MatchContext={}):Match[]{
 const all=titles.join(' . ');
 // Everyday groceries named (each word once), whether she wrote them on separate lines or in one breath.
 const groceries=new Set(clean(all).trim().split(' ').filter(w=>w.length>2&&!NOT_STAPLES.has(w)&&groceryHits(w))).size;
 const activity=ACTIVITY.exec(all)?.[1]?.toLowerCase()||null;
 const out:Match[]=[];
 for(const s of SYSTEMS){
  let {score,hits}=scoreText(s,all);
  // Two or more everyday groceries: her usual shop.
  if(s.id==='002'&&groceries>=2){score+=3;hits.push(`${groceries} groceries`);}
  // An activity on a night that needs an easy dinner: learn the activity's day first; that is what makes the dinner plannable.
  if(s.id==='042'&&activity){score+=3;hits.push(activity);}
  if(score<=0)continue;
  if(!fits(s.needs,c))continue;
  if(c.categories?.length&&s.cats.some(x=>c.categories!.includes(x)))score+=1;
  out.push({system:s,score,hits,person:s.person?personIn(all,c.known):null,activity:s.id==='042'?activity:null,day:s.id==='042'?dayIn(all,c.weekday):null,
   place:s.group==='travel'?placeIn(all):null});
 }
 return out.sort((a,b)=>b.score-a.score||b.hits.length-a.hits.length||a.system.id.localeCompare(b.system.id));
}
