// Unified intelligence: six generated tests for every compiled policy rule (lib/bear/intel/data/policies.*.json).
//  1 positive   – a context that meets the condition (and not the exception) fires the rule with its effects
//  2 negative   – a context where the condition is false does not fire it
//  3 unknown    – a missing fact never satisfies it; a fail-closed rule applies its gates instead
//  4 exception  – the exception stops it; with no exception, the reason is recorded and unrelated facts don't matter
//  5 conflict   – a gate is never lifted by a same-or-lower-priority permission (deny overrides)
//  6 prohibited – the behaviours it forbids are reported as not allowed while it fires
// These show each rule is well formed and behaves exactly as written. They do not show it is the right rule: that is
// what the scenario tests, the holdout and human review are for.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
import {evaluate} from '../lib/bear/intel/ast.ts';
import {decide,validateRule,fires,GATES,permits,allows} from '../lib/bear/intel/policy.ts';
import {satisfy,build,unknownCase,GEN_NOW} from '../lib/bear/intel/gen.ts';

const D='lib/bear/intel/data';const J=f=>JSON.parse(readFileSync(`${D}/${f}`,'utf8'));
const fields=Object.assign({},...readdirSync(D).filter(f=>/^fields\..+\.json$/.test(f)).map(J));
const rules=readdirSync(D).filter(f=>/^policies\..+\.json$/.test(f)).flatMap(J);
const seeds=new Map(JSON.parse(readFileSync('lib/bear/intel/seeds/policies.json','utf8')).map(s=>[s.id,s]));
const patternIds=new Set(JSON.parse(readFileSync('lib/bear/intel/seeds/patterns.json','utf8')).map(s=>s.id));
const workflowIds=new Set(J('workflows.json').map(w=>w.id));

test('every seed policy is compiled exactly once', ()=>{
 assert.equal(new Set(rules.map(r=>r.id)).size, rules.length);
 assert.deepEqual([...seeds.keys()].filter(id=>!rules.some(r=>r.id===id)), []);
});

const scopeOf=r=>({stage:r.stages[0],patternId:r.patterns.includes('*')?null:r.patterns[0],jurisdiction:r.jurisdiction==='*'||r.jurisdiction==='AU'?'AU-QLD':r.jurisdiction,now:GEN_NOW});
const gates=r=>r.effects.filter(e=>GATES.has(e.type)&&e.target);
const firedHere=(d,r)=>d.fired.find(f=>f.rule.id===r.id);

for(const r of rules){
 const sc=scopeOf(r);
 const posA=satisfy(r.unless?{op:'all',of:[r.when,{op:'not',of:r.unless}]}:r.when,true,fields);
 const pos=posA?build(posA):null;
 test(`${r.id} 1 positive`, ()=>{
  assert.deepEqual(validateRule(r,fields,{patternIds,workflowIds}), []);
  const s=seeds.get(r.id);assert.equal(r.seed.trigger, s.trigger);assert.equal(r.seed.decision, s.decision);
  assert.ok(pos,'a context can make it fire');
  const d=decide([r],pos,sc);const f=firedHere(d,r);assert.equal(f?.why, 'matched');
  for(const e of r.effects)assert.ok(d.effects.some(x=>x.rule===r.id&&x.effect.type===e.type&&x.effect.target===e.target),`${e.type} ${e.target||''}`);
  for(const g of gates(r))assert.equal(permits(d,g.target), false);
 });
 test(`${r.id} 2 negative`, ()=>{
  const neg=satisfy(r.when,false,fields);assert.ok(neg);const ctx=build(neg);
  assert.equal(evaluate(r.when,ctx,GEN_NOW), false);assert.equal(firedHere(decide([r],ctx,sc),r), undefined);
 });
 test(`${r.id} 3 unknown`, ()=>{
  const u=posA?unknownCase(r.when,posA):null;
  if(!u){// nothing it reads can be made unknown (e.g. it tests that something is missing): the empty context must still be decided
   const v=evaluate(r.when,{},GEN_NOW);assert.notEqual(v,'unknown');return;}
  const d=decide([r],u,sc);const f=firedHere(d,r);
  if(r.failClosed){assert.equal(f?.why,'fail_closed');for(const g of gates(r))assert.equal(permits(d,g.target), false);
   assert.ok(!d.effects.some(x=>x.rule===r.id&&!GATES.has(x.effect.type)),'only its restrictions apply when unknown');}
  else{assert.equal(f, undefined);assert.ok(d.unknown.includes(r.id));}
 });
 test(`${r.id} 4 exception`, ()=>{
  if(r.unless){const ex=satisfy({op:'all',of:[r.when,r.unless]},true,fields);assert.ok(ex);
   assert.equal(fires(r,build(ex),GEN_NOW).state, false);return;}
  assert.ok((r.noException||'').length>=12);
  assert.equal(firedHere(decide([r],{...pos,zz_unrelated:{noise:true}},sc),r)?.why, 'matched');
 });
 test(`${r.id} 5 conflict`, ()=>{
  const target=gates(r)[0]?.target||r.effects.find(e=>e.target)?.target||'task';
  const block={...r,id:'TST-901',unless:null,noException:'Synthetic gate for the conflict test.',effects:[{type:'BLOCK',target}],prohibited:[],failClosed:false};
  const allow={...r,id:'TST-902',unless:null,noException:'Synthetic permission for the conflict test.',effects:[{type:'ALLOW',target,override:true}],prohibited:[],failClosed:false};
  const d=decide(gates(r).length?[r,allow]:[r,block],pos,sc);
  assert.equal(permits(d,target), false,'a same-priority permission never lifts a gate');
 });
 test(`${r.id} 6 prohibited`, ()=>{
  const d=decide([r],pos,sc);for(const b of r.prohibited)assert.equal(allows(d,b), false, b);
  if(!r.prohibited.length)assert.equal(d.prohibited.size, 0);
 });
}
