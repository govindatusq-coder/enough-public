// Load Bear unified intelligence: the responsibility pattern catalogue (1,008 seed slots, 84 categories, 7 domains).
// Each category carries a profile (obligations, evidence, timing, ownership, risk, verification…); each pattern carries
// its own recognition terms, intent, outcome and workflow, and inherits the rest from its category unless it overrides
// it. Only the few patterns relevant to an input are retrieved; the catalogue is never put into a prompt whole.
import {EVIDENCE_CLASSES,type EvidenceClass} from './ast.ts';

export const DOMAINS=['EDU','HLT','FIN','GOV','SPT','RET','HHD'] as const;
export type Domain=typeof DOMAINS[number];
export type NA='not_applicable';
export interface CategoryProfile{id:string;domain:Domain;category:string;terms:string[];intent:string;outcome:string;entities:string[];applicability:string;
 obligations:{mandatory:string[];optional:string[]};information:string[];evidence:EvidenceClass[];
 temporal:{deadlineType:'explicit'|'inferred_window'|'flexible'|'none'|'unknown';leadDays:number|null;note:string};
 dependencies:string[];procedure:{workflow:string};procurement:{relevant:boolean;resources:string[]}|NA;alternatives:string[]|NA;
 finance:string|NA;scheduling:string|NA;ownership:string;delegation:string;automation:{maxTier:0|1|2|3;note:string};authority:string;
 risk:'low'|'medium'|'high';monitoring:string|NA;verification:string;learning:string;elimination:string|NA}
export interface PatternEntry{id:string;title:string;recognition:{terms:string[];exclude?:string[]};intent:string;outcome:string;workflow?:string;
 overrides?:Partial<Omit<CategoryProfile,'id'|'domain'|'category'|'terms'>>;
 examples:{natural:string[];abbreviated:string[];negative:string[]}}
export interface Seed{id:string;domain:string;category:string;title:string;verification:string}
export interface Pattern extends Omit<CategoryProfile,'id'|'terms'>{id:string;categoryId:string;title:string;terms:string[];exclude:string[];categoryTerms:string[];
 examples:PatternEntry['examples'];enriched:boolean}

// ---------- Text ----------
const ABBREV:Record<string,string>={appt:'appointment',appts:'appointments',dr:'doctor',drs:'doctors',doc:'doctor',rego:'registration',reg:'registration',
 tmrw:'tomorrow',tmw:'tomorrow','2moro':'tomorrow',pls:'please',plz:'please',sch:'school',skool:'school',mtg:'meeting',bday:'birthday','b/day':'birthday',
 xmas:'christmas',info:'information',docs:'documents',ins:'insurance',insur:'insurance',elec:'electricity',vet:'vet',physio:'physiotherapy',
 meds:'medication',med:'medication',script:'prescription',scripts:'prescriptions',rx:'prescription',hosp:'hospital',subs:'subscription',sub:'subscription',
 acct:'account',acc:'account',govt:'government',gov:'government',uni:'university',kindy:'kindergarten',daycare:'childcare',oshc:'outside school hours care',
 pt:'parent teacher',ptc:'parent teacher',hw:'homework',wk:'week',wks:'weeks',mon:'monday',tues:'tuesday',wed:'wednesday',thurs:'thursday',fri:'friday',
 sat:'saturday',sun:'sunday',w:'with',b4:'before',u:'you',ur:'your',r:'are',n:'and',gp:'gp',ndis:'ndis',ato:'ato',mygov:'mygov',
 centrelink:'centrelink',medicare:'medicare',ctp:'ctp',bpay:'bpay',ph:'phone',fone:'phone',txt:'text',msg:'message',grocs:'groceries',shopping:'shopping'};
export function tokens(text:string):string[]{
 const t=text.toLowerCase().replace(/[’']/g,'').replace(/[^a-z0-9/+&\s-]/g,' ').replace(/-/g,' ');
 const out:string[]=[];
 for(const w of t.split(/\s+/).filter(Boolean)){const x=ABBREV[w]||w;for(const y of x.split(' '))out.push(stem(y));}
 return out;
}
export function stem(w:string){
 if(w.length>4&&w.endsWith('ies'))return `${w.slice(0,-3)}y`;
 if(w.length>4&&/(?:ss|us)$/.test(w))return w;
 if(w.length>3&&w.endsWith('es')&&/(?:ch|sh|x|s|z)es$/.test(w))return w.slice(0,-2);
 if(w.length>3&&w.endsWith('s'))return w.slice(0,-1);
 return w;
}

// ---------- Build ----------
export function assemble(seeds:Seed[],categories:CategoryProfile[],entries:PatternEntry[]):Pattern[]{
 const cat=new Map(categories.map(c=>[c.id,c]));const ent=new Map(entries.map(e=>[e.id,e]));
 return seeds.map(s=>{const cid=s.id.slice(0,6);const c=cat.get(cid);const e=ent.get(s.id);
  const base=c?{...c,...(e?.overrides||{})}:null;
  return {...(base||blank(s)),id:s.id,categoryId:cid,domain:s.domain as Domain,category:s.category,title:s.title,
   intent:e?.intent||base?.intent||s.title,outcome:e?.outcome||base?.outcome||'',procedure:{workflow:e?.workflow||base?.procedure.workflow||''},
   terms:e?.recognition.terms||[],exclude:e?.recognition.exclude||[],categoryTerms:c?.terms||[],
   examples:e?.examples||{natural:[],abbreviated:[],negative:[]},enriched:!!(c&&e)} as Pattern;});
}
function blank(s:Seed):Omit<CategoryProfile,'id'|'terms'>{
 return {domain:s.domain as Domain,category:s.category,intent:s.title,outcome:'',entities:[],applicability:'',obligations:{mandatory:[],optional:[]},information:[],evidence:[],
  temporal:{deadlineType:'unknown',leadDays:null,note:''},dependencies:[],procedure:{workflow:''},procurement:'not_applicable',alternatives:'not_applicable',
  finance:'not_applicable',scheduling:'not_applicable',ownership:'',delegation:'',automation:{maxTier:1,note:''},authority:'',risk:'medium',monitoring:'not_applicable',
  verification:'',learning:'',elimination:'not_applicable'};
}

// ---------- Retrieval ----------
export interface Index{patterns:Pattern[];terms:{pattern:number;toks:string[];weight:number;cat:boolean}[]}
export function index(patterns:Pattern[]):Index{
 const terms:Index['terms']=[];
 patterns.forEach((p,i)=>{for(const t of p.terms){const toks=tokens(t);if(toks.length)terms.push({pattern:i,toks,weight:1+toks.length*0.6,cat:false});}
  for(const t of p.categoryTerms){const toks=tokens(t);if(toks.length)terms.push({pattern:i,toks,weight:0.35*toks.length,cat:true});}});
 return {patterns,terms};
}
const contiguous=(hay:string[],needle:string[])=>{outer:for(let i=0;i+needle.length<=hay.length;i++){for(let j=0;j<needle.length;j++)if(hay[i+j]!==needle[j])continue outer;return true;}return false;};
export interface Hit{id:string;score:number;title:string;domain:Domain}
// The few patterns an input is most likely about, best first. Nothing below the floor is returned.
export function retrieve(ix:Index,text:string,k=3,floor=1.2):Hit[]{
 const toks=tokens(text);if(!toks.length)return [];const bag=new Set(toks);const score=new Float64Array(ix.patterns.length);const catHit=new Float64Array(ix.patterns.length);
 for(const t of ix.terms){if(!t.toks.every(x=>bag.has(x)))continue;const w=t.weight*(t.toks.length>1&&contiguous(toks,t.toks)?1.25:1);
  if(t.cat){if(w>catHit[t.pattern])catHit[t.pattern]=w;}else if(w>score[t.pattern])score[t.pattern]=w;}
 const out:Hit[]=[];
 ix.patterns.forEach((p,i)=>{if(!score[i])return;if(p.exclude.some(x=>{const e=tokens(x);return e.length&&contiguous(toks,e);}))return;
  const s=score[i]+catHit[i];if(s>=floor)out.push({id:p.id,score:Math.round(s*100)/100,title:p.title,domain:p.domain});});
 return out.sort((a,b)=>b.score-a.score||a.id.localeCompare(b.id)).slice(0,k);
}

// ---------- Validation ----------
const DT=['explicit','inferred_window','flexible','none','unknown'];
const str=(v:unknown)=>typeof v==='string'&&v.trim().length>0;
const strs=(v:unknown)=>Array.isArray(v)&&v.every(str);
const naOr=(v:unknown,ok:(x:unknown)=>boolean)=>v==='not_applicable'||ok(v);
export function validateCategory(c:CategoryProfile,workflows:ReadonlySet<string>):string[]{
 const e:string[]=[];const at=(m:string)=>e.push(`${c?.id||'?'}: ${m}`);
 if(!/^[A-Z]{3}-\d{2}$/.test(c.id))at('id must be like EDU-05');
 if(!strs(c.terms)||c.terms.length<3)at('terms: at least 3 category keywords');
 for(const k of ['intent','outcome','applicability','ownership','delegation','authority','verification','learning'] as const)if(!str(c[k]))at(`${k} required`);
 for(const k of ['entities','information','dependencies'] as const)if(!strs(c[k]))at(`${k} must be a list of strings`);
 if(!c.obligations||!strs(c.obligations.mandatory)||!strs(c.obligations.optional))at('obligations.mandatory and .optional are lists');
 if(!Array.isArray(c.evidence)||!c.evidence.length||c.evidence.some(x=>!EVIDENCE_CLASSES.includes(x)))at('evidence: one or more evidence classes');
 if(!c.temporal||!DT.includes(c.temporal.deadlineType)||!(c.temporal.leadDays===null||typeof c.temporal.leadDays==='number')||typeof c.temporal.note!=='string')at('temporal {deadlineType, leadDays, note}');
 if(!workflows.has(c.procedure?.workflow))at(`procedure.workflow ${c.procedure?.workflow} unknown`);
 if(!naOr(c.procurement,v=>!!v&&typeof (v as {relevant:unknown}).relevant==='boolean'&&strs((v as {resources:unknown}).resources)))at('procurement {relevant, resources} or not_applicable');
 if(!naOr(c.alternatives,strs))at('alternatives list or not_applicable');
 for(const k of ['finance','scheduling','monitoring','elimination'] as const)if(!naOr(c[k],str))at(`${k} text or not_applicable`);
 if(!c.automation||![0,1,2,3].includes(c.automation.maxTier)||typeof c.automation.note!=='string')at('automation {maxTier 0-3, note}');
 if(!['low','medium','high'].includes(c.risk))at('risk low|medium|high');
 return e;
}
export function validateEntry(p:PatternEntry,seed:Seed|undefined,workflows:ReadonlySet<string>):string[]{
 const e:string[]=[];const at=(m:string)=>e.push(`${p?.id||'?'}: ${m}`);
 if(!seed)return [`${p?.id}: not a seed pattern id`];
 if(p.title!==seed.title)at(`title must stay "${seed.title}"`);
 if(!strs(p.recognition?.terms)||p.recognition.terms.length<2)at('recognition.terms: at least 2');
 if(p.recognition?.exclude!==undefined&&!strs(p.recognition.exclude))at('recognition.exclude must be strings');
 if(!str(p.intent)||!str(p.outcome))at('intent and outcome required');
 if(p.workflow!==undefined&&!workflows.has(p.workflow))at(`workflow ${p.workflow} unknown`);
 const x=p.examples;
 if(!x||!strs(x.natural)||x.natural.length!==3||!strs(x.abbreviated)||x.abbreviated.length!==1||!strs(x.negative)||x.negative.length!==1)at('examples: 3 natural, 1 abbreviated, 1 negative');
 return e;
}
