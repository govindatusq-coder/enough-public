// Gift ideas Bear can prepare when she asks ("Want a few ideas for each?" after she lists who's on her Christmas list).
// Common starting points by who the person is to her (teacher, Mum, a child, a friend), from what she has told Bear, never a
// claim about what someone likes. Where the web lookup is on, Bear also searches for current ideas (below), without prices.
import type {Profile} from '../domain/types.ts';
import {systemById} from './catalogue.ts';
import type {BearStore} from '../store/store.ts';
import {stamp} from '../store/store.ts';
import type {AIInference} from '../domain/types.ts';
import {todayISO,daysBetween} from '../domain/dates.ts';
import {ensureProfile} from '../services/profile.ts';
import type {PrepRequest} from './types.ts';
import {webCallsLeft} from '../ai/spend.ts';
import {providerName} from '../ai/models.ts';

const norm=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9]+/g,' ').trim();
const IDEAS:Record<string,string[]>={
 teacher:['A card the kids write themselves','A voucher for a local café','A plant or flowers','A contribution to a class group gift'],
 mum:['A framed family photo','A day out together','A hamper of her favourite treats','A plant for the garden','A massage or facial voucher'],
 dad:['A framed family photo','A day out together','A hamper of his favourite treats','A book by an author he likes','A voucher for something he enjoys'],
 grandparent:['A framed photo of the grandkids','A calendar of family photos','A visit or day out together','Something the kids made'],
 partner:['A dinner out, just the two of you','An experience to share','Something for a hobby they love','A night off, sorted'],
 child:['A book series to start','Art and craft supplies','A family board game','Something for outside (a scooter, ball or kite)','A building set'],
 other:['Something homemade (biscuits or jam)','A candle or a nice hand cream','A plant','A voucher for a local café'],
};
const ROLE:[RegExp,string][]=[
 [/\b(teacher|coach|educator|support staff|aide|tutor)\b/,'teacher'],[/\b(grandma|grandpa|nan|nanna|nana|pop|poppa|granny|grandad|grandparents?|oma|opa|nonna|nonno)\b/,'grandparent'],
 [/\b(mum|mom|mother|mama|mother in law)\b/,'mum'],[/\b(dad|father|papa|father in law)\b/,'dad'],[/\b(husband|wife|partner|hubby|boyfriend|girlfriend)\b/,'partner'],
 [/\b(son|daughter|kids?|children|baby|nephew|niece|grandson|granddaughter)\b/,'child'],
];
// Who someone is to her: the words she used first, then what she told Bear about her family.
export function whoIs(name:string,p:Pick<Profile,'people'|'family'|'knownPeople'>):string{
 const n=norm(name);for(const [re,k] of ROLE)if(re.test(n))return k;
 const has=(xs:{name:string}[]|undefined)=>(xs||[]).find(x=>norm(x.name)===n);
 const person=has(p.people as {name:string;role:string}[]) as {role:string}|undefined;const fam=has(p.family as {name:string;relation:string}[]) as {relation:string}|undefined;
 const role=person?.role||fam?.relation||(has(p.knownPeople as {name:string;role:string}[]) as {role:string}|undefined)?.role||'';
 if(/child/.test(role))return 'child';if(/partner/.test(role))return 'partner';if(/teacher|coach/.test(role))return 'teacher';
 return 'other';
}
export function giftIdeas(names:string[],p:Pick<Profile,'people'|'family'|'knownPeople'>):{name:string;who:string;ideas:string[]}[]{
 return names.map(name=>{const who=whoIs(name,p);return {name,who,ideas:(IDEAS[who]||IDEAS.other).slice(0,3)};});
}
export const TEACHER_EXTRA=systemById('127')?.items||[];

// ---------- researched ideas (a paid extra: only when she asked, within a small daily allowance) ----------
// The web search is asked about who each person is to her (a teacher, Mum, a child under 12), never about the person: names
// and anything else about her family stay here. Every link shown is a page the search really returned; an idea that names a
// price is dropped (Bear can't vouch for prices or stock). If nothing reliable comes back, the common starting points stand.

export type GiftSearch=(system:string,question:string)=>Promise<{text:string;returned:{title:string;url:string}[];usage:{inputTokens:number;outputTokens:number}|null;searches:number;model:string}>;
export const GIFT_RESEARCH_PER_DAY=3;
const DESCRIBE:Record<string,string>={teacher:'a child’s school teacher or coach',mum:'her mother',dad:'her father',grandparent:'a grandparent of her children',
 partner:'her partner',child:'a child in the family',other:'a friend or relative'};
const OCCASION:Record<string,string>={'015':'Christmas','014':'a birthday','016':'the end of the school year','017':'Mother’s Day','018':'Father’s Day'};
export function giftQuestion(whos:string[],systemId:string,country:string|null){
 const where=country==='US'?'the United States':country==='CA'?'Canada':country==='NZ'?'New Zealand':country==='GB'?'the United Kingdom':'Australia';
 return `Suggest gift ideas for ${OCCASION[systemId]||'a gift'}, bought in ${where}, for each of these people (described only by who they are to a busy parent):\n`
  +whos.map(w=>`- "${w}": ${DESCRIBE[w]||DESCRIBE.other}`).join('\n');
}
export function giftSystemPrompt(today:string){
 return `Today is ${today}. You help a busy parent with gift ideas. Search the web (at most three searches) for current, popular, sensible ideas for each person described.
Rules: give 3 specific ideas for each person (a kind of thing, a well-known product or a local-shop style idea), each under 70 characters, with a short reason under 90 characters.
Never mention prices, discounts, stock or delivery times. Never claim anything about what a particular person likes. Never search for or invent names.
For each idea, give the address of the page you found it on (only a page the search returned), or null.
Reply with ONLY a JSON object, no other text: {"groups":[{"who":"<the key given>","ideas":[{"idea":"...","why":"...","sourceUrl":"https://..." or null}]}]}`;
}
const PRICE=/[$£€]\s?\d|\b\d+\s?(dollars|aud|usd)\b|\bon sale\b|\bin stock\b|\bfree shipping\b/i;
const key=(u:string)=>u.replace(/^https?:\/\/(www\.)?/,'').replace(/[/#?]+$/,'').toLowerCase();
export function readGiftResearch(text:string,returned:{title:string;url:string}[],whos:string[]):Record<string,{idea:string;why:string;source:{title:string;url:string}|null}[]>|null{
 const m=/\{[\s\S]*\}/.exec(text);if(!m)return null;let raw:unknown;try{raw=JSON.parse(m[0]);}catch{return null;}
 const groups=(raw as {groups?:unknown}).groups;if(!Array.isArray(groups))return null;
 const pages=new Map(returned.filter(s=>/^https:\/\//.test(s.url)).map(s=>[key(s.url),s]));const out:Record<string,{idea:string;why:string;source:{title:string;url:string}|null}[]>={};
 for(const g of groups as {who?:unknown;ideas?:unknown}[]){
  if(typeof g?.who!=='string'||!whos.includes(g.who)||!Array.isArray(g.ideas))continue;
  const ideas=(g.ideas as {idea?:unknown;why?:unknown;sourceUrl?:unknown}[]).filter(x=>typeof x?.idea==='string'&&x.idea.trim()&&!PRICE.test(String(x.idea)+' '+String(x.why||'')))
   .map(x=>{const page=typeof x.sourceUrl==='string'?pages.get(key(x.sourceUrl)):undefined;
    return {idea:String(x.idea).trim().replace(/\s+/g,' ').slice(0,80),why:typeof x.why==='string'?x.why.trim().slice(0,100):'',source:page?{title:page.title.slice(0,120),url:page.url}:null};})
   .filter((x,i,a)=>a.findIndex(y=>norm(y.idea)===norm(x.idea))===i).slice(0,3);
  if(ideas.length)out[g.who]=ideas;
 }
 // Called "found on the web" only when real pages stand behind it.
 if(!Object.keys(out).length||!Object.values(out).flat().some(x=>x.source))return null;
 return out;
}
// Runs in the background after she asks ("Find a few ideas for each"): each request is tried once a day until its ideas are
// due, within the daily allowance. Never throws.
export async function researchGiftRequests(store:BearStore,search:GiftSearch|null,now=new Date()):Promise<number>{
 if(!search)return 0;
 const p=await ensureProfile(store);const today=todayISO(p.lifeRhythm?.timezone||'Australia/Sydney',now);
 const todo=(p.prepRequests||[]).filter(r=>r.kind==='gifts'&&!r.research&&r.tried!==today&&(daysBetween(r.ready,today)??0)<=6);
 if(!todo.length)return 0;
 const since=now.getTime()-24*3600e3;
 let used=(await store.list('ai_inferences',{where:[{column:'service',value:'GiftResearch'}]})).filter(i=>Date.parse(i.createdAt)>=since).length;
 let done=0;
 for(const r of todo){
  if(used>=GIFT_RESEARCH_PER_DAY||await webCallsLeft(store,now)<1)break;used++;
  // Marked as tried before the search, so two background runs at once can't both pay for it.
  const mark=async(patch:Partial<PrepRequest>)=>{const fresh=await ensureProfile(store);
   await store.update('profiles',fresh.id,{prepRequests:(fresh.prepRequests||[]).map((x:PrepRequest)=>x.id!==r.id?x:{...x,...patch})});};
  await mark({tried:today});
  const whos=[...new Set(giftIdeas(r.names,p).map(x=>x.who))];
  const started=Date.now();let byWho:ReturnType<typeof readGiftResearch>=null;let model='';let usage=null;let searches=0;let error:string|null=null;
  try{const res=await Promise.race([search(giftSystemPrompt(today),giftQuestion(whos,r.systemId,p.country||null)),new Promise<null>(ok=>setTimeout(()=>ok(null),60000))]);
   if(res){byWho=readGiftResearch(res.text,res.returned,whos);model=res.model;usage=res.usage;searches=res.searches;}else error='timeout';}
  catch{error='failed';}
  await store.insert('ai_inferences',stamp<AIInference>(store.userId,{captureId:null,service:'GiftResearch',provider:providerName(),model,promptHash:'gift-research-1',
   rawOutput:{found:!!byWho,searches},latencyMs:Date.now()-started,ok:!error,error,usage:usage||undefined})).catch(()=>null);
  if(byWho)await mark({research:{at:now.toISOString(),byWho}});
  if(byWho)done++;
 }
 return done;
}
