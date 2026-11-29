// Drop Bear's list recognition: does this capture hold a collection someone would reopen (groceries, Friday's concert, what
// everyone wants from the takeaway), and if so, which of her lists does it belong in? Pure rules, no storage and no AI, so
// every decision can be tested. The catalogue (lists/catalogue.json) is vocabulary for recognising a collection; it is never
// created as lists, shown as a picker, or used to add anything she didn't say.
//
// The order of the rules follows the brief: (1) an explicit instruction wins; (2) split a dump by shared purpose; (3) reuse a
// fitting list or create one, and when two lists fit equally, ask rather than guess; (4) loose tasks keep the normal path;
// (5) a call inside an event list can also show in Phone Calls; (6) follow-ups and corrections use the recent capture.
import catalogue from './catalogue.json' with {type:'json'};
import {saidDate} from '../services/sorter.ts';

export interface RouteList{id:string;title:string;members:string[];preference:boolean}
export interface RecentRoute{listId:string;at:string}
export interface Member{title:string;due:string|null;call:boolean}
export type Group=
 |{action:'create'|'append';listId:string|null;title:string;icon:string;members:Member[];explicit:boolean;why:string}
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
 'paper towels foil glad bin bags cat dog food biscuits kibble formula baby lunchbox fruit veg vegetables meat bread').split(/\s+/));
const groceryHits=(m:string)=>tokensOf(m).some(w=>GROCERY.has(w)||GROCERY.has(w.replace(/s$/,'')));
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
export function splitMembers(s:string):string[]{
 return s.replace(/[.!?]+$/,'').split(/\s*(?:,|;|\s&\s|\band\b|\bplus\b|\balso\b)\s*/i).map(x=>x.trim().replace(/^(?:and|also|then)\s+/i,'').replace(/^(?:some|a|an)\s+(?=\w)/i,'')).filter(Boolean);
}
const nounLike=(m:string)=>!ACTION.test(m)&&m.split(/\s+/).length<=5&&!/\b(is|are|was|were|will|should|could|would|can|has|had|it|them|before|after|until|under|over|need|needs|must|brings?|required|wants?)\b/i.test(m);
const negated=(s:string)=>/\b(don[’']?t|do not|never|no more|not any|stop|no need)\b/i.test(s);
const conditional=(s:string)=>/^\s*(if|unless|when|once|in case|whenever)\b/i.test(s);
function occasionTitle(p:string){return cap(p.trim().replace(/[.!?,;:]+$/,'').replace(/^(?:the|my|our|this|next|a)\s+/i,''));}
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

// ---------- the decision ----------
export function planCapture(text:string,lists:RouteList[],recentRoute:RecentRoute|null,today:string,now=new Date()):RouteDecision{
 const ctx:Ctx={lists,recent:recentRoute,today,now};
 // One thing per line is how many lists arrive ("milk⏎eggs⏎bread"): neighbouring short lines with no action join into one.
 const lines=text.split(/\n+/).map(l=>l.trim()).filter(Boolean);const joined:string[]=[];
 for(const l of lines){const prev=joined.length?joined[joined.length-1]:null;const item=!/[,.;:!?]/.test(l.replace(/[.!]$/,''))&&nounLike(l.replace(/[.!]$/,''))&&l.split(/\s+/).length<=4;
  if(item&&prev!==null&&prev.endsWith('\u0001'))joined[joined.length-1]=prev.slice(0,-1)+', '+l.replace(/[.!]$/,'')+'\u0001';else joined.push(item?l.replace(/[.!]$/,'')+'\u0001':l);}
 const t=joined.map(l=>l.endsWith('\u0001')?l.slice(0,-1)+'.':l).join(' ').replace(/\s+/g,' ').trim();if(!t)return {kind:'none'};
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

 // 2–3. Split by shared purpose: each sentence is a collection, part of an occasion, or a loose thing.
 const sentences=t.split(/(?<=[.!?;])\s+/).map(s=>s.trim().replace(/^(?:also|and|plus|oh and)[,\s]+/i,'')).filter(Boolean);
 const groups:Group[]=[];const loose:Loose[]=[];
 for(let i=0;i<sentences.length;i++){
  const s=sentences[i];const body=s.replace(/[.!?;]+$/,'');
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
  else if(trail&&isOccasion(trail[2])&&!/\bfor\b/i.test(trail[2])){occ=trail[2];rest=trail[1];}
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
  const ms=splitMembers(body.replace(LEAD,''));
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
 if(!groups.length)return {kind:'none'};
 // Two parts of one capture headed for the same list travel together.
 const merged:Group[]=[];
 for(const g of groups){
  if(g.action==='update'){merged.push(g);continue;}
  const same=merged.find(m=>m.action===g.action&&m.title===g.title&&(m.action==='suggest'||(m as {listId:string|null}).listId===(g as {listId:string|null}).listId));
  if(same&&same.action!=='update')same.members.push(...g.members);else merged.push(g);
 }
 return {kind:'route',groups:merged,loose};
}
