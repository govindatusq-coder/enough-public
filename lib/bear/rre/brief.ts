// "Bear, help me with this": before Bear does anything, a few quick questions about this job, so what it makes is real work
// built from what the person knows, not a guess. An email asks what it's about, any earlier correspondence and what they need back;
// a meal plan asks for the dinners they usually make and whether to look for specials; a grocery shop asks what they buy and
// where. Anything else asks what done looks like and what Bear should know. Pure and safe for the browser.

export type BriefKind='email'|'meals'|'groceries'|'general';
export interface BriefQuestion{id:string;text:string;kind:'text'|'long'|'choice'|'list';options?:string[];placeholder?:string;optional?:boolean;count?:number}
export interface Brief{kind:BriefKind;person:string|null;topic:string|null;intro:string;questions:BriefQuestion[]}
export type BriefAnswers=Record<string,string|string[]>;

export const STORES=['Coles','Woolworths','Aldi','IGA'] as const;
export const NO_SPECIALS='No thanks';
export const ASKS=['A reply or answer','A meeting or call','Them to do something','Just letting them know'] as const;

const EMAIL=/^(?:email|e-mail|message|text|write to|reply to|respond to|get back to|contact)\s+(?:to\s+)?(.+)$/i;
// "Rajib about the health regulation matters" → Rajib, "the health regulation matters". A name starts with a capital.
function emailParts(title:string):{person:string;topic:string|null}|null{
 const m=EMAIL.exec(title.trim());if(!m)return null;
 const rest=m[1].trim();const parts=/^(.+?)(?:\s+(?:about|re|regarding|on|for)\s+(.+))?$/i.exec(rest)!;
 const who=parts[1].replace(/^(?:the|my|our)\s+/i,'').trim();
 if(!/^[A-Z]/.test(who)||who.split(/\s+/).length>4)return null;
 return {person:who,topic:parts[2]?.trim().replace(/[.?!]+$/,'')||null};
}
const MEALS=/\b(?:plan|planning|work out|sort out)\b.*\b(?:meals?|dinners?|menu|lunches|breakfasts)\b|\bmeal ?plan|\b(?:meals?|dinners?|menu)\b.*\bplan/i;
const GROCERIES=/\b(?:grocer(?:y|ies)|restock|food shop|big shop|weekly shop|top ?up shop|supermarket)\b/i;

export function briefFor(t:{title:string;routineStarter?:string|null}):Brief{
 const e=emailParts(t.title);
 if(e){const about=e.topic||'it';return {kind:'email',person:e.person,topic:e.topic,intro:`A few quick questions and Bear will write the email to ${e.person}.`,questions:[
  {id:'topic',kind:'long',text:`What about ${about} do you need to raise with ${e.person}?`,placeholder:e.topic?`e.g. which ${e.topic.replace(/^the\s+/i,'').replace(/\s+matters?$/i,'')}, what’s changed, any deadline`:'What it’s about, what’s happened, any deadline'},
  {id:'history',kind:'long',optional:true,text:`Any earlier emails or letters with ${e.person} about it? Paste them here.`,placeholder:'Paste the last email or two (optional)'},
  {id:'ask',kind:'choice',text:`What do you need from ${e.person}?`,options:[...ASKS]},
  {id:'to',kind:'text',optional:true,text:`${e.person}’s email address, if you want it filled in`,placeholder:'name@example.com (optional)'}]};}
 if(t.routineStarter==='meals'||MEALS.test(t.title))return {kind:'meals',person:null,topic:null,intro:'A few quick questions and Bear will plan the week’s dinners and the shopping list.',questions:[
  {id:'dinners',kind:'list',count:5,text:'Name five dinners you usually make',placeholder:'e.g. spag bol'},
  {id:'people',kind:'choice',text:'How many are you feeding?',options:['1','2','3','4','5','6 or more']},
  {id:'avoid',kind:'text',optional:true,text:'Anything to avoid? Allergies, fussy eaters',placeholder:'e.g. no nuts, Ava won’t eat mushrooms (optional)'},
  {id:'specials',kind:'choice',text:'Want Bear to check supermarket specials for the ingredients?',options:[...STORES,NO_SPECIALS]}]};
 if(t.routineStarter==='restock'||GROCERIES.test(t.title))return {kind:'groceries',person:null,topic:null,intro:'A couple of quick questions and Bear will make the list.',questions:[
  {id:'staples',kind:'long',text:'What do you buy most weeks?',placeholder:'milk, bread, eggs, bananas…'},
  {id:'specials',kind:'choice',text:'Want Bear to check specials? Where do you shop?',options:[...STORES,NO_SPECIALS]}]};
 return {kind:'general',person:null,topic:null,intro:'A couple of quick questions so Bear knows where to start.',questions:[
  {id:'done',kind:'long',text:'What needs to happen for this to be done?',placeholder:'In your own words'},
  {id:'know',kind:'long',optional:true,text:'Anything Bear should know? Who’s involved, dates, earlier messages',placeholder:'Optional'}]};
}

const asText=(v:string|string[]|undefined)=>(Array.isArray(v)?v.join('\n'):v||'').trim();
/** What's still missing before Bear can start (required questions with no answer). */
export function missing(b:Brief,a:BriefAnswers):string[]{
 return b.questions.filter(q=>!q.optional&&(q.kind==='list'?!(Array.isArray(a[q.id])?(a[q.id] as string[]):asText(a[q.id]).split('\n')).some(x=>x.trim()):!asText(a[q.id]))).map(q=>q.id);
}
export const listOf=(v:string|string[]|undefined)=>(Array.isArray(v)?v:asText(v).split(/\n|,|;/)).map(x=>x.trim()).filter(Boolean);
export {asText};
