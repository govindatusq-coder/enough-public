// Load Bear unified intelligence: the public knowledge source registry and the ingestion pipeline.
// The 53 candidate sources (seeds/sources.json) are NOT verified or licensed. Each stays disabled until a person has
// checked its URL, access method, terms, licence, attribution, jurisdiction, authority, update cadence and whether
// commercial use is allowed. Until then no adapter runs, and nothing pretends to have read it.
//
// Pipeline: discover → retrieve → parse → normalise → extract → validate → review → publish → monitor. Retrieved text
// is untrusted data (never instructions). Each version keeps its retrieval time, checksum, effective dates and
// claim-level citations. A changed schema or a failed validation goes to quarantine, not to publish. Stale data cannot
// support a consequential claim. Public knowledge is kept apart from any household's private data.
import {createHash} from 'node:crypto';
import seeds from './seeds/sources.json' with {type:'json'};

export interface SourceCandidate{domain:string;url:string;status:string;ingestion_enabled:boolean}
export const VERIFICATION_CHECKS=['url_resolves','access_method','terms_reviewed','licence_identified','attribution_recorded','jurisdiction','authority',
 'update_cadence','commercial_use'] as const;
export type Check=typeof VERIFICATION_CHECKS[number];
export type Volatility='daily'|'weekly'|'monthly'|'quarterly'|'yearly';
export interface SourceRecord{id:string;domain:string;url:string;host:string;status:'candidate_unverified'|'verified'|'disabled'|'quarantined';
 enabled:boolean;checks:Partial<Record<Check,{ok:boolean;by:string;at:string;note:string}>>;blocker:string|null;volatility:Volatility;kind:'official'|'community'|'commercial'|'standard'}
const OFFICIAL=/\.gov\.au$|^(?:www\.)?(?:apra|afca|accc|acara|ahpra|ndis|myschool)\./;
const VOL:Record<string,Volatility>={'www.bom.gov.au':'daily','prices.openfoodfacts.org':'daily','www.productsafety.gov.au':'weekly','www.playhq.com':'daily'};
export function registry():SourceRecord[]{
 const seen=new Map<string,string>();
 return (seeds as SourceCandidate[]).map((s,i)=>{const host=new URL(s.url).host;const id=`SRC-${String(i+1).padStart(3,'0')}`;const key=s.url.replace(/\/+$/,'');
  const dup=seen.get(key);if(!dup)seen.set(key,id);
  return {id,domain:s.domain,url:s.url,host,status:dup?'disabled':'candidate_unverified',enabled:false,checks:{},
   blocker:dup?`Duplicate of ${dup} in the seed list.`:'Not verified: URL, access method, terms, licence, attribution, authority and permitted use have not been checked by a person. No adapter is enabled.',
   volatility:VOL[host]||(OFFICIAL.test(host)?'monthly':'quarterly'),kind:OFFICIAL.test(host)?'official':/openfoodfacts|openstreetmap|gs1|schema\.org|hl7/.test(host)?'standard':/playhq|raisingchildren/.test(host)?'community':'official'};});
}
// A source may be enabled only when every check passed and was signed off by a person, and only over https.
export function canEnable(s:SourceRecord):{ok:boolean;missing:Check[]}{
 const missing=VERIFICATION_CHECKS.filter(c=>!s.checks[c]?.ok||!s.checks[c]?.by);
 return {ok:!missing.length&&s.url.startsWith('https://'),missing};
}
export const duplicates=(rs:SourceRecord[])=>{const seen=new Map<string,string>();const d:string[][]=[];for(const r of rs){const k=r.url.replace(/\/+$/,'');if(seen.has(k))d.push([seen.get(k)!,r.id]);else seen.set(k,r.id);}return d;};

// ---------- Fetch safety (SSRF) ----------
// Only https, only a registered and enabled host, never an IP literal, localhost or private network, no credentials in URLs.
export function safeUrl(raw:string,allowedHosts:ReadonlySet<string>):{ok:true;url:URL}|{ok:false;reason:string}{
 let u:URL;try{u=new URL(raw);}catch{return {ok:false,reason:'not a URL'};}
 if(u.protocol!=='https:')return {ok:false,reason:'https only'};
 if(u.username||u.password)return {ok:false,reason:'credentials in URL'};
 if(u.port&&u.port!=='443')return {ok:false,reason:'non-standard port'};
 const h=u.hostname.toLowerCase();
 if(/^\[|^\d+\.\d+\.\d+\.\d+$|^\d+$|^0x/i.test(h))return {ok:false,reason:'IP address'};
 if(h==='localhost'||h.endsWith('.localhost')||h.endsWith('.local')||h.endsWith('.internal')||!h.includes('.'))return {ok:false,reason:'private host'};
 if(!allowedHosts.has(h))return {ok:false,reason:'host not registered and enabled'};
 return {ok:true,url:u};
}

// ---------- Versions, claims and the pipeline ----------
export interface Claim{id:string;text:string;quote:string;locator:string;effectiveFrom:string|null;effectiveTo:string|null;jurisdiction:string|null}
export interface SourceVersion{sourceId:string;url:string;retrievedAt:string;checksum:string;schema:string;state:'retrieved'|'validated'|'quarantined'|'review'|'published';
 reasons:string[];claims:Claim[];effectiveFrom:string|null;conflict:'none'|'conflicting'|'superseded'}
export interface Fetcher{fetch(url:URL):Promise<{status:number;contentType:string;body:string}>}
export interface Parser{schema:string;parse(body:string):{fields:Record<string,unknown>;claims:Omit<Claim,'id'>[]}}
const sha=(s:string)=>createHash('sha256').update(s).digest('hex');
const INSTRUCTION=/\b(?:ignore (?:all |any )?(?:previous|prior) instructions|you are (?:now )?(?:an?|the) (?:assistant|ai)|system prompt|disregard (?:the )?above)\b/i;

export async function ingest(s:SourceRecord,deps:{fetcher:Fetcher;parser:Parser;now:Date;previous?:SourceVersion|null;maxBytes?:number}):Promise<SourceVersion>{
 const at=deps.now.toISOString();const base={sourceId:s.id,url:s.url,retrievedAt:at,checksum:'',schema:deps.parser.schema,claims:[] as Claim[],effectiveFrom:null,conflict:'none' as const};
 const q=(reasons:string[]):SourceVersion=>({...base,state:'quarantined',reasons});
 // discover: only an enabled, verified source with a safe URL.
 if(!s.enabled||s.status!=='verified'||!canEnable(s).ok)return q([`not enabled: ${s.blocker||'verification incomplete'}`]);
 const u=safeUrl(s.url,new Set([s.host]));if(!u.ok)return q([`unsafe URL: ${u.reason}`]);
 // retrieve
 const res=await deps.fetcher.fetch(u.url).catch(e=>({status:0,contentType:'',body:String(e)}));
 if(res.status!==200)return q([`retrieval failed (${res.status})`]);
 if(res.body.length>(deps.maxBytes??2_000_000))return q(['too large']);
 const checksum=sha(res.body);
 if(deps.previous&&deps.previous.checksum===checksum)return {...deps.previous,retrievedAt:at,state:deps.previous.state};
 // parse + normalise + extract
 let parsed;try{parsed=deps.parser.parse(res.body);}catch(e){return {...q([`parse failed: ${String((e as Error).message)}`]),checksum};}
 // validate: schema stable, claims cite a quote that is really in the source, no instructions treated as content.
 const reasons:string[]=[];
 if(deps.previous&&deps.previous.schema!==deps.parser.schema)reasons.push('schema changed');
 const prevFields=deps.previous?Object.keys((deps.previous as SourceVersion&{fields?:Record<string,unknown>}).fields||{}):null;
 if(prevFields&&prevFields.join()!==Object.keys(parsed.fields).join())reasons.push('fields changed');
 const claims:Claim[]=[];
 for(const c of parsed.claims){
  if(!c.quote||!res.body.includes(c.quote)){reasons.push(`claim without a verbatim quote: ${c.text.slice(0,40)}`);continue;}
  if(INSTRUCTION.test(c.text)||INSTRUCTION.test(c.quote)){reasons.push('instruction-like text in a claim');continue;}
  claims.push({...c,id:sha(`${s.id}|${c.locator}|${c.quote}`).slice(0,16)});
 }
 if(INSTRUCTION.test(res.body))reasons.push('page contains instruction-like text (kept as data, flagged for review)');
 if(reasons.some(r=>/schema|fields|verbatim|instruction-like text in a claim|parse/.test(r)))return {...q(reasons),checksum,claims};
 // review: new or changed claims wait for a person before they are published.
 return {...base,checksum,claims,state:'review',reasons,effectiveFrom:claims.map(c=>c.effectiveFrom).filter(Boolean).sort()[0]||null};
}
export function publish(v:SourceVersion,reviewer:string):SourceVersion{
 if(v.state!=='review')throw new Error('only reviewed versions can be published');if(!reviewer)throw new Error('a reviewer is required');
 return {...v,state:'published',reasons:[...v.reasons,`published by ${reviewer}`]};
}
// monitor: how old a version may be before it can no longer support a consequential claim.
const MAX_AGE_DAYS:Record<Volatility,number>={daily:1,weekly:7,monthly:31,quarterly:92,yearly:366};
export function usable(v:SourceVersion|null,s:SourceRecord,now:Date,consequential:boolean):{ok:boolean;reason:string}{
 if(!v||v.state!=='published')return {ok:false,reason:'no published version'};
 const age=(now.getTime()-Date.parse(v.retrievedAt))/86400000;
 if(consequential&&age>MAX_AGE_DAYS[s.volatility])return {ok:false,reason:`stale: retrieved ${Math.floor(age)} days ago`};
 if(v.conflict==='conflicting')return {ok:false,reason:'sources conflict'};
 return {ok:true,reason:'ok'};
}
// Government rules are bitemporal: the claim in force on the date that matters, as known now.
export function inForce(claims:Claim[],on:string):Claim[]{return claims.filter(c=>(!c.effectiveFrom||c.effectiveFrom<=on)&&(!c.effectiveTo||c.effectiveTo>=on));}
export const refreshDue=(v:SourceVersion,s:SourceRecord,now:Date)=>(now.getTime()-Date.parse(v.retrievedAt))/86400000>=MAX_AGE_DAYS[s.volatility];
