// Load Bear unified intelligence: the compiled knowledge, loaded once per server instance. Static imports so the bundler
// ships the data with the code (no file reads at run time). Every policy is validated again here; a rule that fails is
// left out and counted, never half-applied. Disabled rules are kept out too.
import patternSeeds from './seeds/patterns.json' with {type:'json'};
import fieldsCore from './data/fields.core.json' with {type:'json'};
import fieldsCorePolicies from './data/fields.core-policies.json' with {type:'json'};
import fieldsEHFG from './data/fields.edu-hlt-fin-gov.json' with {type:'json'};
import fieldsSRH from './data/fields.spt-ret-hhd.json' with {type:'json'};
import policiesCore from './data/policies.core.json' with {type:'json'};
import policiesEHFG from './data/policies.edu-hlt-fin-gov.json' with {type:'json'};
import policiesSRH from './data/policies.spt-ret-hhd.json' with {type:'json'};
import catEduHlt from './data/catalogue.edu-hlt.json' with {type:'json'};
import catFinGov from './data/catalogue.fin-gov.json' with {type:'json'};
import catSptRet from './data/catalogue.spt-ret.json' with {type:'json'};
import catHhd from './data/catalogue.hhd.json' with {type:'json'};
import workflowData from './data/workflows.json' with {type:'json'};
import {assemble,index,type CategoryProfile,type Index,type Pattern,type PatternEntry,type Seed} from './catalogue.ts';
import {validateRule,type FieldSpec,type PolicyRule} from './policy.ts';
import type {WorkflowTemplate} from './runtime.ts';

export const INTEL_VERSION='1.0.0';
export interface Knowledge{index:Index;patterns:Pattern[];byId:Map<string,Pattern>;rules:PolicyRule[];rejected:string[];
 fields:Record<string,FieldSpec>;workflows:Map<string,WorkflowTemplate>}
type Cat={categories:CategoryProfile[];patterns:PatternEntry[]};

export function build():Knowledge{
 const fields:Record<string,FieldSpec>=Object.assign({},...[fieldsCore,fieldsCorePolicies,fieldsEHFG,fieldsSRH] as unknown as Record<string,FieldSpec>[]);
 const workflows=new Map((workflowData as unknown as WorkflowTemplate[]).map(w=>[w.id,w]));
 const cats=[catEduHlt,catFinGov,catSptRet,catHhd] as unknown as Cat[];
 const patterns=assemble(patternSeeds as Seed[],cats.flatMap(c=>c.categories),cats.flatMap(c=>c.patterns));
 const cat={patternIds:new Set(patterns.map(p=>p.id)),workflowIds:new Set(workflows.keys())};
 const rules:PolicyRule[]=[],rejected:string[]=[];
 for(const r of [...policiesCore,...policiesEHFG,...policiesSRH] as unknown as PolicyRule[]){
  if(!r.enabled)continue;const e=validateRule(r,fields,cat);if(e.length)rejected.push(r.id);else rules.push(r);
 }
 return {index:index(patterns),patterns,byId:new Map(patterns.map(p=>[p.id,p])),rules,rejected,fields,workflows};
}
let cached:Knowledge|null=null;
export const knowledge=()=>cached??=build();
