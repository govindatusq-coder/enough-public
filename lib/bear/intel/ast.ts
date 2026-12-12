// Load Bear unified intelligence: the restricted policy language. Rules are data (JSON), never code. A condition is a
// small tree of the operators below over a typed fact context, read with three values: true, false and unknown. Unknown
// is not false: a missing fact never satisfies a rule, and rules that guard safety or authority fail closed on it.
//
// Operators: eq neq gt gte lt lte exists missing contains in all any not, and the fact operators verified fresh authorised
// applicable changed duplicate compatible conflicts resolved, which read a Fact (what is known, how, and since when).

export type Tri=true|false|'unknown';
export const EVIDENCE_CLASSES=['runtime','user_statement','confirmed_household_fact','authorised_document','authoritative_source',
 'provider_confirmation','transaction_receipt','permission','calculation','inference','professional_instruction','execution_result'] as const;
export type EvidenceClass=typeof EVIDENCE_CLASSES[number];
export const FACT_STATUSES=['observed','inferred','confirmed','contested','stale','revoked','unknown'] as const;
export type FactStatus=typeof FACT_STATUSES[number];
// A fact as the engine holds it: the value, the kind of evidence behind it, its standing, and when it holds.
export interface Fact{value:unknown;evidence:EvidenceClass;status:FactStatus;at?:string;validUntil?:string|null;previous?:unknown;scope?:string}

export const COMPARE_OPS=['eq','neq','gt','gte','lt','lte','contains','in'] as const;
export const PRESENCE_OPS=['exists','missing'] as const;
export const FACT_OPS=['verified','fresh','authorised','applicable','changed','duplicate','compatible','conflicts','resolved'] as const;
export const OPERATORS=[...COMPARE_OPS,...PRESENCE_OPS,'all','any','not',...FACT_OPS] as const;
export type Op=typeof OPERATORS[number];
export type Condition=
 |{op:typeof COMPARE_OPS[number];path:string;value:unknown}
 |{op:typeof PRESENCE_OPS[number];path:string}
 |{op:'all'|'any';of:Condition[]}
 |{op:'not';of:Condition}
 |{op:typeof FACT_OPS[number];path:string;days?:number};
export type Leaf=Exclude<Condition,{op:'all'|'any'}|{op:'not'}>;

// Evidence that can verify something. Inference alone never verifies, authorises or confirms completion.
export const VERIFYING:ReadonlySet<EvidenceClass>=new Set(['confirmed_household_fact','authorised_document','authoritative_source','provider_confirmation','transaction_receipt','execution_result','professional_instruction']);

export const isFact=(v:unknown):v is Fact=>!!v&&typeof v==='object'&&!Array.isArray(v)&&'evidence' in (v as object)&&'status' in (v as object);
export function read(ctx:unknown,path:string):unknown{
 let cur:unknown=ctx;for(const k of path.split('.')){if(cur===null||cur===undefined||typeof cur!=='object')return undefined;cur=(cur as Record<string,unknown>)[k];}
 return cur;
}
const not=(t:Tri):Tri=>t==='unknown'?'unknown':!t;
const num=(v:unknown)=>typeof v==='number'&&Number.isFinite(v)?v:typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?Date.parse(v):null;
const valueOf=(v:unknown)=>isFact(v)?(v.status==='unknown'||v.status==='revoked'?undefined:v.value):v;
const day=86400000;

export function evaluate(c:Condition,ctx:unknown,now:Date=new Date()):Tri{
 switch(c.op){
  case 'all':{let u=false;for(const x of c.of){const r=evaluate(x,ctx,now);if(r===false)return false;if(r==='unknown')u=true;}return u?'unknown':true;}
  case 'any':{let u=false;for(const x of c.of){const r=evaluate(x,ctx,now);if(r===true)return true;if(r==='unknown')u=true;}return u?'unknown':false;}
  case 'not':return not(evaluate(c.of,ctx,now));
  case 'exists':{const v=valueOf(read(ctx,c.path));return v!==undefined&&v!==null;}
  case 'missing':{const v=valueOf(read(ctx,c.path));return v===undefined||v===null;}
 }
 const raw=read(ctx,(c as Leaf).path);
 if('value' in c){
  const v=valueOf(raw);if(v===undefined||v===null)return 'unknown';
  switch(c.op){
   case 'eq':return v===c.value;
   case 'neq':return v!==c.value;
   case 'in':return Array.isArray(c.value)&&c.value.includes(v);
   case 'contains':return Array.isArray(v)?v.includes(c.value):typeof v==='string'&&typeof c.value==='string'?v.toLowerCase().includes(c.value.toLowerCase()):'unknown';
   default:{const a=num(v),b=num(c.value);if(a===null||b===null)return 'unknown';
    return c.op==='gt'?a>b:c.op==='gte'?a>=b:c.op==='lt'?a<b:a<=b;}
  }
 }
 // Fact operators. A plain true/false field is read as already decided; a Fact is judged by its evidence and standing.
 if(raw===undefined||raw===null)return 'unknown';
 if(!isFact(raw)){
  if(typeof raw==='boolean')return c.op==='verified'||c.op==='authorised'?'unknown':raw; // a bare boolean can't verify or authorise
  return 'unknown';
 }
 const f=raw;const expired=!!f.validUntil&&Date.parse(f.validUntil)<now.getTime();
 if(f.status==='unknown')return 'unknown';
 switch(c.op){
  case 'verified':if(f.status==='revoked'||f.status==='contested'||f.status==='stale'||expired)return false;
   return f.status==='confirmed'||VERIFYING.has(f.evidence)?f.evidence!=='inference':false;
  case 'fresh':if(f.status==='stale'||expired)return false;if(!f.at)return 'unknown';return now.getTime()-Date.parse(f.at)<=(c.days??30)*day;
  case 'authorised':if(f.evidence!=='permission')return false;if(f.status==='revoked'||expired)return false;return f.value===true;
  case 'changed':return f.previous===undefined?'unknown':JSON.stringify(f.previous)!==JSON.stringify(f.value);
  default:if(f.status==='revoked')return 'unknown';return typeof f.value==='boolean'?f.value:'unknown';
 }
}

// Every field path a condition reads, for validation and for test generation.
export function pathsOf(c:Condition):string[]{
 if(c.op==='all'||c.op==='any')return c.of.flatMap(pathsOf);
 if(c.op==='not')return pathsOf(c.of);
 return [(c as Leaf).path];
}

// Structural check: known operators only, the right arguments, no code, bounded depth.
export function checkCondition(c:unknown,depth=0):string[]{
 if(depth>8)return ['condition nested more than 8 deep'];
 if(!c||typeof c!=='object'||Array.isArray(c))return ['condition must be an object'];
 const o=c as Record<string,unknown>;const op=o.op as string;
 if(!(OPERATORS as readonly string[]).includes(op))return [`unknown operator "${String(op)}"`];
 const keys=Object.keys(o);
 const only=(...k:string[])=>keys.filter(x=>!k.includes(x)).map(x=>`operator ${op}: unexpected key "${x}"`);
 if(op==='all'||op==='any'){if(!Array.isArray(o.of)||!o.of.length)return [`${op} needs a non-empty "of" list`];return [...only('op','of'),...o.of.flatMap(x=>checkCondition(x,depth+1))];}
 if(op==='not')return [...only('op','of'),...checkCondition(o.of,depth+1)];
 if(typeof o.path!=='string'||!/^[a-z][a-z0-9_]*(\.[a-z0-9_]+)+$/.test(o.path))return [`${op}: path "${String(o.path)}" must be dotted lower_snake`];
 if((COMPARE_OPS as readonly string[]).includes(op)){if(!('value' in o))return [`${op} needs a value`];if(op==='in'&&!Array.isArray(o.value))return ['in needs a list'];return only('op','path','value');}
 if((FACT_OPS as readonly string[]).includes(op)){if(o.days!==undefined&&(typeof o.days!=='number'||o.days<=0))return ['days must be a positive number'];return only('op','path','days');}
 return only('op','path');
}
