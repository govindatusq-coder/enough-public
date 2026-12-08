// The 144 Bear Systems, each resolved with its group's defaults. Never shown as a catalogue and never created in bulk.
import type {BearSystem,GroupKey,SystemSeed,SystemUse} from './types.ts';
import {GROUPS,NEVER,ALWAYS_QUIET} from './groups.ts';
import {FOOD,FAMILY,PLANNING} from './data-1.ts';
import {CHILDREN,TRAVEL,HOME} from './data-2.ts';
import {MONEY,HEALTH,WORK} from './data-3.ts';
import {SHARED,LIFE} from './data-4.ts';

const BY_GROUP:[GroupKey,SystemSeed[]][]=[['food',FOOD],['family',FAMILY],['planning',PLANNING],['children',CHILDREN],['travel',TRAVEL],
 ['home',HOME],['money',MONEY],['health',HEALTH],['work',WORK],['shared',SHARED],['life',LIFE]];
const USE:Record<BearSystem['kind'],SystemUse>={collection:'file',replenishment:'keep',routine:'keep',anticipation:'keep',responsibility:'keep'};
const slug=(s:string)=>s.toLowerCase().replace(/[’']/g,'').replace(/&/g,'and').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');

function resolve(group:GroupKey,s:SystemSeed):BearSystem{
 const d=GROUPS[group];
 return {...s,group,key:slug(s.name),needs:s.needs||[],pack:s.pack??d.pack??null,person:!!s.person,use:s.use||USE[s.kind],save:s.save||'Save',
  contexts:s.contexts||d.contexts,domain:s.domain||d.domain,
  minimum:s.minimum||d.minimum,personalise:s.personalise||d.personalise,triggers:{...d.triggers,...(s.triggers||{})},
  safe:s.safe||d.safe,prohibited:[...(s.prohibited||d.prohibited),...NEVER],prep:s.prep||d.prep,can:s.can||d.can,notify:s.notify||d.notify,
  suppress:[...(s.suppress||d.suppress),...ALWAYS_QUIET],learns:s.learns||d.learns};
}
export const SYSTEMS:BearSystem[]=BY_GROUP.flatMap(([g,list])=>list.map(s=>resolve(g,s)));
const BY_ID=new Map(SYSTEMS.map(s=>[s.id,s]));
export const systemById=(id:string)=>BY_ID.get(id)||null;
export const GROUP_OF=Object.fromEntries(SYSTEMS.map(s=>[s.id,s.group]));
// "{person}'s gift ideas" → "Emma's gift ideas"; with no person, the generic wording.
export function fill(text:string,v:{person?:string|null;activity?:string|null;day?:string|null}={}){
 return text.replace(/\{person\}’s /g,v.person?`${v.person}’s `:'your ').replace(/\{person\}/g,v.person||'them').replace(/\{activity\}/g,v.activity||'it').replace(/\{day\}/g,v.day||'the same day each week')
  .replace(/^(.)/,c=>c.toUpperCase());
}
