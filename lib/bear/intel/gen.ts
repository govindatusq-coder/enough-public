// Builds fact contexts that make a condition true or false, so every compiled rule gets its six generated tests
// (positive, negative, unknown, exception, conflict, prohibited behaviour). Deterministic: the same rule gives the same
// cases. These check that each rule is well formed and behaves as written; they do not show the rule is the right rule.
import {pathsOf,evaluate,type Condition,type Fact} from './ast.ts';
import type {FieldSpec} from './policy.ts';

type Assign=Map<string,unknown>;
const ABSENT=Symbol('absent');
const NOW='2026-06-01T00:00:00.000Z';
const fact=(value:unknown,extra:Partial<Fact>={}):Fact=>({value,evidence:'user_statement',status:'observed',at:NOW,...extra});

function other(f:FieldSpec|undefined,v:unknown):unknown{
 if(typeof v==='boolean')return !v;
 if(typeof v==='number')return v+1;
 if(f?.type==='enum'&&f.values){const o=f.values.find(x=>x!==v);return o??`${String(v)}_other`;}
 if(typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v))return '1999-01-01';
 return `${String(v)}_other`;
}
function sample(f:FieldSpec|undefined):unknown{
 switch(f?.type){case 'bool':return true;case 'number':return 1;case 'enum':return f.values?.[0]??'x';case 'date':return '2026-06-02';
  case 'fact':return fact(true);case 'list':return ['x'];default:return 'x';}
}
const shift=(v:unknown,by:number)=>typeof v==='number'?v+by:typeof v==='string'&&/^\d{4}-\d{2}-\d{2}/.test(v)?new Date(Date.parse(v)+by*86400000).toISOString().slice(0,10):v;
function merge(a:Assign|null,b:Assign|null):Assign|null{
 if(!a||!b)return null;const m=new Map(a);
 for(const [k,v] of b){if(m.has(k)&&JSON.stringify(m.get(k))!==JSON.stringify(v)&&!(m.get(k)===ABSENT&&v===ABSENT))return null;m.set(k,v);}
 return m;
}
export function satisfy(c:Condition,want:boolean,fields:Record<string,FieldSpec>):Assign|null{
 switch(c.op){
  case 'not':return satisfy(c.of,!want,fields);
  case 'all':if(want){let m:Assign|null=new Map();for(const x of c.of)m=merge(m,satisfy(x,true,fields));return m;}
   for(const x of c.of){const m=satisfy(x,false,fields);if(m)return m;}return null;
  case 'any':if(want){for(const x of c.of){const m=satisfy(x,true,fields);if(m)return m;}return null;}
   {let m:Assign|null=new Map();for(const x of c.of)m=merge(m,satisfy(x,false,fields));return m;}
 }
 const f=fields[c.path];const one=(v:unknown):Assign=>new Map([[c.path,v]]);
 switch(c.op){
  case 'exists':return one(want?sample(f):ABSENT);
  case 'missing':return one(want?ABSENT:sample(f));
  case 'eq':return one(want?c.value:other(f,c.value));
  case 'neq':return one(want?other(f,c.value):c.value);
  case 'gt':return one(want?shift(c.value,1):c.value);
  case 'gte':return one(want?c.value:shift(c.value,-1));
  case 'lt':return one(want?shift(c.value,-1):c.value);
  case 'lte':return one(want?c.value:shift(c.value,1));
  case 'in':{const list=c.value as unknown[];if(want)return one(list[0]);
   const o=f?.type==='enum'?f.values?.find(x=>!list.includes(x)):`not_${String(list[0])}`;return o===undefined?null:one(o);}
  case 'contains':return one(f?.type==='list'?(want?[c.value]:[]):(want?`x ${String(c.value)} x`:'nothing'));
  case 'verified':return one(want?fact(true,{evidence:'authoritative_source',status:'confirmed'}):fact(true,{evidence:'inference',status:'inferred'}));
  case 'fresh':return one(want?fact(true,{at:NOW}):fact(true,{at:shift('2026-06-01',-((c.days??30)+30)) as string}));
  case 'authorised':return one(want?fact(true,{evidence:'permission',status:'confirmed'}):fact(false,{evidence:'permission',status:'confirmed'}));
  case 'changed':return one(want?fact('2026-06-09',{previous:'2026-06-02'}):fact('2026-06-02',{previous:'2026-06-02'}));
  default:return one(f?.type==='fact'?fact(want):want);
 }
}
export function build(a:Assign):Record<string,unknown>{
 const ctx:Record<string,unknown>={};
 for(const [path,v] of a){if(v===ABSENT)continue;const ks=path.split('.');let cur=ctx;
  for(const k of ks.slice(0,-1)){if(!cur[k]||typeof cur[k]!=='object')cur[k]={};cur=cur[k] as Record<string,unknown>;}
  cur[ks[ks.length-1]]=v;}
 return ctx;
}
export const GEN_NOW=new Date(NOW);
// A context where the condition can't be decided: take a deciding context and remove one fact it reads.
export function unknownCase(c:Condition,base:Assign):Record<string,unknown>|null{
 for(const p of [...new Set(pathsOf(c))]){const m=new Map(base);m.delete(p);const ctx=build(m);if(evaluate(c,ctx,GEN_NOW)==='unknown')return ctx;}
 return null;
}
