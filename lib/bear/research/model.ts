// Research for every entry: Bear puts together what it already knows about her (her area, her children's ages and schools,
// related things she has said) and asks the AI service, with its web search, whether anything on the public web would help
// her get THIS job done: the right organisation's own page, its number or hours, a closing date, a price, stock nearby, the
// official how-to. The model decides; personal and household jobs are not searched. Only an answer backed by pages the search
// really returned is kept, and only then does Bear show anything. No generic tips, ever.
//
// This file is the pure part: what Bear sends, and reading what comes back.
import type {Profile,Task} from '../domain/types.ts';
import {UNTRUSTED_CONTENT} from '../ai/untrusted.ts';
import {placeSaid,suburbOf} from '../rre/signup.ts';
import {isValidISODate} from '../domain/dates.ts';
import {isSensitive} from '../places/errands.ts';

export interface Research{v:1;at:string;state:'running'|'found'|'nothing'|'limit'|'off'|'error';basis:string;
 answer?:string;steps?:string[];links?:{title:string;url:string}[];date?:string|null;dateWhat?:string|null;area?:string|null;areaFrom?:string|null}
export const researchBasis=(t:Pick<Task,'title'|'notes'>)=>`${t.title}|${t.notes||''}`;
export const RESEARCH_PER_DAY=30,RESEARCH_PER_RUN=4;

export interface Known{area:string|null;areaFrom:'address'|'places'|'said'|'connection'|null;children:string[];related:string[];job:string;said:string|null;due:string|null}
const esc=(s:string)=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');
const STOP=new Set(['about','after','again','also','been','before','being','book','bring','call','check','could','done','from','have','into','just','make','more','need','needs','next','once','only','order','over','pick','ring','send','should','sign','some','sort','still','take','than','that','their','them','then','there','they','this','tomorrow','today','week','what','when','with','would','your','into','back','find','well','will','were','here','where','which','while','other']);

// Names never leave Bear: her family's names in what she wrote become "my child (9)" or "my partner".
export function redact(text:string,profile:Pick<Profile,'family'|'people'|'name'>):string{
 let out=text;
 for(const f of profile.family||[])if(f.name&&f.name.length>1)out=out.replace(new RegExp(`\\b${esc(f.name)}(['’]s)?\\b`,'gi'),(_m,s)=>`${f.relation==='child'?`my child${f.age?` (${f.age})`:''}`:f.relation==='partner'?'my partner':'a family member'}${s||''}`);
 for(const p of profile.people||[])if(p.name&&p.name.length>1&&p.role!=='me')out=out.replace(new RegExp(`\\b${esc(p.name)}(['’]s)?\\b`,'gi'),(_m,s)=>`my ${p.role==='partner'?'partner':p.role==='child'?'child':'family member'}${s||''}`);
 const me=(profile.name||'').split(/\s+/)[0];if(me&&me.length>1)out=out.replace(new RegExp(`\\b${esc(me)}\\b`,'gi'),'me');
 // A street address she typed stays out too: keep only the suburb.
 return out.replace(/\b\d+[A-Za-z]?\s+(?:[A-Z][a-z]+\s+){1,3}(?:St|Street|Rd|Road|Ave|Avenue|Dr|Drive|Ct|Court|Pl|Place|Cres|Crescent|Lane|Ln|Hwy|Pde|Parade|Tce|Terrace|Way|Cl|Close|Blvd)\b\.?,?/g,'');
}

export function knownFor(task:Pick<Task,'id'|'title'|'notes'|'location'|'dueAt'>&{sorted?:{originalInput?:string}|null},profile:Pick<Profile,'family'|'people'|'name'|'formFacts'|'places'>,others:string[],approx:string|null):Known{
 const own=`${task.title} ${task.sorted?.originalInput||''} ${task.notes||''}`;
 // Related: other things she said that share a telling word with this job ("netball", "Rebels", "passport").
 const words=new Set(own.toLowerCase().match(/[a-z][a-z'’-]{3,}/g)?.filter(w=>!STOP.has(w))||[]);
 const related=[...new Set(others.filter(o=>o&&o.trim()&&o.trim().toLowerCase()!==task.title.toLowerCase()&&(o.toLowerCase().match(/[a-z][a-z'’-]{3,}/g)||[]).some(w=>words.has(w))))].slice(0,5).map(o=>redact(o,profile).replace(/\s+/g,' ').trim().slice(0,160));
 const subs=(profile.places?.places||[]).map(p=>suburbOf(p.address)).filter((s):s is string=>!!s);
 const most=subs.sort((a,b)=>subs.filter(x=>x===b).length-subs.filter(x=>x===a).length)[0]||null;
 const fromAddr=suburbOf(profile.formFacts?.address);const said=placeSaid(own)||suburbOf(task.location);
 const area=fromAddr||most||said||approx||null;
 const areaFrom=fromAddr?'address':most?'places':said?'said':approx?'connection':null;
 const children=(profile.family||[]).filter(f=>f.relation==='child').map(f=>`a child${f.age?` aged ${f.age}`:''}${f.yearLevel?` in ${f.yearLevel}`:''}${f.school?` at ${f.school}`:''}`);
 const original=task.sorted?.originalInput&&task.sorted.originalInput.trim()!==task.title?redact(task.sorted.originalInput,profile).slice(0,300):null;
 return {area,areaFrom,children,related,job:redact(task.title,profile),said:original,due:task.dueAt||null};
}

export const researchSystem=(today:string)=>`You help a busy parent in Australia get things done. Today is ${today}.
You get ONE job from her list and what Bear knows about her. Decide whether information on the public web would make this job easier or quicker for her, and if so, find it.
Search when a search can find something specific to THIS job: the right organisation's own page (to sign up, book, enrol, apply, pay, order or contact), its phone number or opening hours, a closing date or event date, a price or fee, where something is in stock near her, or the official way to do it. Work out which organisation and which place from everything you're told: her area, her children's ages and schools, and related things she has said (triangulate). Prefer the organisation's own site or the platform it uses.
Don't search for personal or family things (talking to family or friends, feelings, chores around the house, everyday groceries), or when all you'd find is generic advice. Then reply helpful false straight away.
In searches never include a person's name, a street address, health details, or any account or reference number.
Reply with ONLY a JSON object, no other text:
{"helpful": boolean, "answer": string, "steps": string[], "sourceUrls": string[], "date": string|null, "dateWhat": string|null}
- helpful: true only if a page you found gives something specific to this job (which organisation, the link, the number, the date, the price). Otherwise false, with an empty answer, steps and sourceUrls. Never generic tips.
- answer: one or two plain sentences: what you found and the quickest way for her to get it done.
- steps: up to three short, concrete actions that use what you found (for example "Register on PlayHQ: Rebels Netball Club, junior winter season"). No generic steps like "gather your documents".
- sourceUrls: the pages the answer rests on, the one she should open first.
- date: YYYY-MM-DD only if a page states a deadline or date for this job (closing date, due date, event day); dateWhat says what it is. Otherwise both null.
Use Australian English.
${UNTRUSTED_CONTENT}`;

export function researchQuestion(k:Known):string{
 const lines=[`The job: "${k.job}"`];
 if(k.said)lines.push(`In her words: "${k.said}"`);
 if(k.due)lines.push(`Due: ${k.due}`);
 const known:string[]=[];
 if(k.area)known.push(`Her area: ${k.area}${k.areaFrom==='connection'?' (rough, from her internet connection)':''}`);
 if(k.children.length)known.push(`Her children: ${k.children.join('; ')}`);
 if(k.related.length)known.push(`Related things she has said:\n${k.related.map(r=>`- ${r}`).join('\n')}`);
 lines.push(known.length?`What Bear knows:\n${known.join('\n')}`:'Bear knows nothing else about her yet.');
 return lines.join('\n');
}

// What the model said, checked: an answer counts only with at least one page the search really returned behind it.
export function readResearch(text:string,returned:{title:string;url:string}[],today:string):Pick<Research,'answer'|'steps'|'links'|'date'|'dateWhat'>|null{
 const m=/\{[\s\S]*\}/.exec(text);if(!m)return null;
 let raw:Record<string,unknown>;try{raw=JSON.parse(m[0]);}catch{return null;}
 if(raw.helpful!==true||typeof raw.answer!=='string'||!raw.answer.trim())return null;
 const key=(u:string)=>u.replace(/^https?:\/\/(www\.)?/,'').replace(/[/#?]+$/,'').toLowerCase();
 const byKey=new Map(returned.map(s=>[key(s.url),s]));
 const urls=Array.isArray(raw.sourceUrls)?raw.sourceUrls.filter((u):u is string=>typeof u==='string'):[];
 const links=urls.map(u=>byKey.get(key(u))).filter((s):s is {title:string;url:string}=>!!s).filter((s,i,a)=>a.findIndex(x=>x.url===s.url)===i).slice(0,3);
 if(!links.length)return null;   // nothing real behind it: show nothing
 const steps=(Array.isArray(raw.steps)?raw.steps:[]).filter((s):s is string=>typeof s==='string'&&!!s.trim()).map(s=>s.trim().slice(0,160)).slice(0,3);
 const date=typeof raw.date==='string'&&isValidISODate(raw.date)&&raw.date>=today?raw.date:null;
 return {answer:raw.answer.trim().slice(0,500),steps,links:links.map(l=>({title:l.title.slice(0,90),url:l.url})),date,dateWhat:date&&typeof raw.dateWhat==='string'?raw.dateWhat.slice(0,80):null};
}

// Entries that never get a model call: a password or code, anything private, or a single grocery item on a list.
const SECRET=/\b(password|passcode|pin|login|log-?in details|code is|combo)\b/i;
export function worthResearching(t:Pick<Task,'title'|'status'|'kind'|'isDemo'>):boolean{
 if(t.status!=='open'||t.isDemo)return false;
 if(SECRET.test(t.title))return false;
 // Private things (health, counselling, pregnancy and the like) never go to the web.
 if(isSensitive(t.title))return false;
 if(t.kind==='shopping'&&t.title.trim().split(/\s+/).length<=3)return false;
 return true;
}
