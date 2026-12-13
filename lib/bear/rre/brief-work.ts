// The work Bear does from the answers to "Bear, help me with this" (rre/brief.ts), and only from them: an email written from
// the person's own words (with AI when it's on, plainly from the answers when it isn't), a week of their own dinners with the
// shopping for them, their usual shop as a list. Specials only from the supermarket's own site, found by a web search, with the
// page to check; when Bear couldn't look, it says so and gives the store's page. Nothing is sent, bought or booked.
import type {StructuredModelProvider} from '../ai/provider.ts';
import type {Researcher} from '../services/lookup.ts';
import type {Prepared} from './plan.ts';
import {ASKS,NO_SPECIALS,asText,listOf,type Brief,type BriefAnswers} from './brief.ts';

const cap=(s:string)=>s.charAt(0).toUpperCase()+s.slice(1);
const sentence=(s:string)=>{const t=s.trim().replace(/\s+/g,' ');return t?/[.!?]$/.test(t)?cap(t):`${cap(t)}.`:'';};

// ---------- an email ----------
const ASK_LINE:Record<string,string>={
 [ASKS[0]]:'Could you let me know your thoughts when you get a chance?',
 [ASKS[1]]:'Could we find a time to talk this through? Let me know what suits you.',
 [ASKS[2]]:'Could you let me know when you’re able to look at this?',
 [ASKS[3]]:'No need to reply, I just wanted to keep you in the loop.',
};
/** Plainly from the answers, when AI isn't on. Every sentence is hers or a standard sign-off; nothing is made up. */
export function plainEmail(b:Brief,a:BriefAnswers,name:string):{to:string;subject:string;body:string}{
 const topic=b.topic?b.topic.replace(/^the\s+/i,''):'';const what=sentence(asText(a.topic));const ask=ASK_LINE[asText(a.ask)]||ASK_LINE[ASKS[0]];
 const to=/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(asText(a.to))?asText(a.to):'';
 const body=`Hi ${b.person},\n\n${topic?`I’m writing about ${topic}. `:''}${what}\n\n${ask}\n\nThanks${name?`,\n${name}`:''}`;
 return {to,subject:topic?cap(topic):cap(what.split(/[.!?]/)[0]).slice(0,80),body};
}
const EMAIL_SCHEMA={type:'object',additionalProperties:false,required:['subject','body'],properties:{subject:{type:'string'},body:{type:'string'}}};
export async function writeEmail(provider:StructuredModelProvider|null,b:Brief,a:BriefAnswers,name:string,title:string):Promise<{to:string;subject:string;body:string;ai:boolean}>{
 const plain=plainEmail(b,a,name);if(!provider)return {...plain,ai:false};
 const given=[`Task: ${title}`,`To: ${b.person}`,`What they need to raise: ${asText(a.topic)}`,`What they need back: ${asText(a.ask)||ASKS[0]}`,asText(a.history)?`Earlier correspondence:\n${asText(a.history).slice(0,6000)}`:''].filter(Boolean).join('\n\n');
 try{
  const r=await provider.extract({schema:EMAIL_SCHEMA,system:`You write a short, clear email for ${name||'a busy Australian parent'} to check and send themselves. Australian English, warm and plain, two to six sentences, with a clear subject line.
Use only facts given to you, including the earlier correspondence. Never invent names, dates, amounts, rules, reference numbers or details. If something isn't given, leave it out rather than guessing; never use placeholders in brackets.
Start "Hi ${b.person}," and ${name?`sign off with "${name}"`:'do not add a name at the end'}.`,text:given,images:[],documents:[],maxOutputTokens:1200,effort:'low',meter:'BriefEmail'});
  const o=r.output as {subject?:unknown;body?:unknown}|null;
  if(o&&typeof o.body==='string'&&o.body.trim()&&typeof o.subject==='string'&&!/\[[^\]]+\]/.test(o.body))return {to:plain.to,subject:o.subject.trim().slice(0,200),body:o.body.trim().slice(0,6000),ai:true};
 }catch{/* written plainly from the answers instead */}
 return {...plain,ai:false};
}

// ---------- specials ----------
const STORE_SITE:Record<string,{domain:string;url:string;label:string}>={
 Coles:{domain:'coles.com.au',url:'https://www.coles.com.au/on-special',label:'Coles specials'},
 Woolworths:{domain:'woolworths.com.au',url:'https://www.woolworths.com.au/shop/browse/specials',label:'Woolworths specials'},
 Aldi:{domain:'aldi.com.au',url:'https://www.aldi.com.au/',label:'Aldi'},
 IGA:{domain:'iga.com.au',url:'https://www.iga.com.au/',label:'IGA'},
};
/** This week’s specials at the chosen store for what is being bought: only what the store's own page says, with the page to check. */
export async function specials(researcher:Researcher|null,store:string,items:string[],today:string):Promise<{lines:string[];links:{label:string;url:string}[];looked:boolean}>{
 const site=STORE_SITE[store];if(!site)return {lines:[],links:[],looked:false};
 const fallback={lines:[`Bear couldn’t check ${store}’s specials just now. Their page is below.`],links:[{label:site.label,url:site.url}],looked:false};
 if(!researcher||!items.length)return fallback;
 try{
  const q=`Which of these are on special at ${store} in Australia this week: ${items.slice(0,20).join(', ')}? Use only ${site.domain}. List each item on special with its special price, and say if none are.`;
  const r=await researcher(q,today);const f=r.finding;
  const own=(f?.sources||[]).filter(s=>{try{return new URL(s.url).hostname.endsWith(site.domain);}catch{return false;}});
  if(!f||!own.length)return fallback;
  return {lines:[`${store} specials this week (from ${site.domain}, checked ${today}; prices can change, so check before you shop): ${f.answer}`],links:own.slice(0,3).map(s=>({label:(s.title||site.label).slice(0,48),url:s.url})),looked:true};
 }catch{return fallback;}
}

// ---------- a week of dinners ----------
const DAYS=['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
const MEALS_SCHEMA={type:'object',additionalProperties:false,required:['meals'],properties:{meals:{type:'array',items:{type:'object',additionalProperties:false,required:['dinner','ingredients'],properties:{dinner:{type:'string'},ingredients:{type:'array',items:{type:'string'}}}}}}};
export async function ingredientsFor(provider:StructuredModelProvider|null,dinners:string[],people:string,avoid:string):Promise<Map<string,string[]>|null>{
 if(!provider)return null;
 try{
  const r=await provider.extract({schema:MEALS_SCHEMA,system:`For each dinner given, list what to buy to cook it for ${people||'4'} people in Australia: everyday supermarket names with a rough amount (e.g. "500 g beef mince"). Leave out pantry basics most homes have (salt, pepper, oil, water). Keep to the usual way the dish is made.${avoid?` Avoid: ${avoid}. If a dinner needs one of those, swap in a common alternative and say so in the ingredient.`:''} Return every dinner given, in the same order, with the same name.`,text:dinners.map((d,i)=>`${i+1}. ${d}`).join('\n'),images:[],documents:[],maxOutputTokens:2000,effort:'low',meter:'BriefMeals'});
  const o=r.output as {meals?:{dinner:string;ingredients:string[]}[]}|null;if(!o?.meals?.length)return null;
  const m=new Map<string,string[]>();o.meals.forEach((x,i)=>{const d=dinners[i];if(d&&Array.isArray(x.ingredients))m.set(d,x.ingredients.map(s=>String(s).trim()).filter(Boolean).slice(0,15));});
  return m.size?m:null;
 }catch{return null;}
}
/** The five dinners across the week (two nights left free), and what to buy for them. */
export function weekOf(dinners:string[]):{day:string;dinner:string}[]{
 const five=dinners.slice(0,5);return DAYS.map((day,i)=>({day,dinner:five[i]||(i===5?'Leftovers or a night off':'Your pick, or leftovers')}));
}
export function shoppingFrom(ing:Map<string,string[]>):string[]{
 const seen=new Set<string>();const out:string[]=[];
 for(const list of ing.values())for(const x of list){const k=x.toLowerCase().replace(/^[\d.\s/]+(?:g|kg|ml|l|x)?\s+/i,'');if(seen.has(k))continue;seen.add(k);out.push(x);}
 return out;
}

export interface BriefWork{prepared:Prepared;items:string[]}
export async function workFromBrief(b:Brief,a:BriefAnswers,o:{provider:StructuredModelProvider|null;researcher:Researcher|null;name:string;title:string;today:string;at:string}):Promise<BriefWork|null>{
 if(b.kind==='email'){
  const d=await writeEmail(o.provider,b,a,o.name,o.title);
  return {items:[],prepared:{kind:'draft',title:`An email to ${b.person}`,at:o.at,lines:[],links:[],draft:{to:d.to,subject:d.subject,body:d.body},
   note:`Written from what you told Bear${d.ai?'':' (Bear’s AI is off, so it’s plain)'}. Check it, then send it from your own Mail. Bear never sends anything.`}};
 }
 const store=asText(a.specials);const wantSpecials=!!store&&store!==NO_SPECIALS;
 if(b.kind==='meals'){
  const dinners=listOf(a.dinners).slice(0,5);if(!dinners.length)return null;
  const ing=await ingredientsFor(o.provider,dinners,asText(a.people),asText(a.avoid));
  const items=ing?shoppingFrom(ing):[];
  const sp=wantSpecials?await specials(o.researcher,store,items.length?items:dinners,o.today):null;
  const lines=[...weekOf(dinners).map(w=>`${w.day}: ${w.dinner}`),
   items.length?`To buy (${items.length}): ${items.join(', ')}`:'Bear’s AI is off, so it couldn’t list the ingredients. Add what you need for each dinner to your Grocery shopping.',
   ...(sp?.lines||[])];
  return {items,prepared:{kind:'shopping',title:'This week’s dinners and shopping',at:o.at,lines,links:sp?.links||[],note:items.length?'Your dinners, and what to buy for them (amounts are rough). The list is added to Grocery shopping, to tick off as you go.':'Your dinners for the week.'}};
 }
 if(b.kind==='groceries'){
  const items=listOf(a.staples).slice(0,60);if(!items.length)return null;
  const sp=wantSpecials?await specials(o.researcher,store,items,o.today):null;
  return {items,prepared:{kind:'shopping',title:'Your shopping list',at:o.at,lines:[`To buy (${items.length}): ${items.join(', ')}`,...(sp?.lines||[])],links:sp?.links||[],note:'Added to this list to tick off as you go.'}};
 }
 return null;
}
